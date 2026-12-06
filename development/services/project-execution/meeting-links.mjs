// Candidate meeting-owned link adapter. Native participant and epoch checks
// precede project projection. No recording, transcript, roster or attendance.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {executionProjectAccess} from './project-access.mjs';
import {actorId,uuid,ver,reason,exact,digest,bad,missing,conflict,denied,unavailable,one,writeConflict,page,readLimit} from './v4-common.mjs';
import {bumpProjectUsers} from '../projects/registry.mjs';
const columns='l.id,l.project_id,l.meeting_id,v.revision,v.active,v.source_version,v.actor_id,v.actor_epoch';
const response=r=>({id:r.id,project_id:r.project_id,meeting_id:r.meeting_id,revision:Number(r.revision),active:r.active,source_version:Number(r.source_version)});
async function ready(c){if(!(await one(c,"SELECT to_regclass('public.dice_meeting_project_links') IS NOT NULL AND to_regclass('public.dice_meeting_project_link_versions') IS NOT NULL AS ready")).ready)throw unavailable()}
async function authority(c,actor,id,manage=false){
 const r=await one(c,"SELECT m.id,m.title,m.version,m.host_id,mm.role,mm.state,e.epoch FROM public.dice_meetings m JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$2 JOIN public.members mem ON mem.room_id=m.room_id AND mem.user_id=mm.user_id JOIN public.member_epochs e ON e.room_id=mem.room_id AND e.user_id=mem.user_id AND e.epoch=mm.membership_epoch JOIN public.employee_profiles ep ON ep.user_id=mm.user_id AND ep.enabled=1 WHERE m.id=$1 AND m.kind='meeting' AND mm.state IN ('admitted','left') AND NOT EXISTS(SELECT 1 FROM public.group_policies g WHERE g.room_id=m.room_id AND g.restrict_sharing=1)",[id,actor]);
 if(!r||manage&&(r.host_id!==actor||r.role!=='host'))throw missing();
 return r
}
const currentSql="SELECT "+columns+" FROM public.dice_meeting_project_links l JOIN LATERAL(SELECT * FROM public.dice_meeting_project_link_versions v WHERE v.project_id=l.project_id AND v.link_id=l.id ORDER BY revision DESC LIMIT 1) v ON true";
async function current(c,p,id){return one(c,currentSql+' WHERE l.project_id=$1 AND l.meeting_id=$2',[p,id])}
export function createExecutionMeetingLinks(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 async function list(c,actor,project,{limit,after}){
  await executionProjectAccess(c,project,actor);await ready(c);if(after!==null)uuid(after);
  const {rows}=await c.query(currentSql+" JOIN public.dice_meetings m ON m.id=l.meeting_id AND m.version=v.source_version AND m.kind='meeting' JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$2 AND mm.state IN ('admitted','left') JOIN public.members mem ON mem.room_id=m.room_id AND mem.user_id=mm.user_id JOIN public.member_epochs e ON e.room_id=mem.room_id AND e.user_id=mem.user_id AND e.epoch=mm.membership_epoch JOIN public.dice_meeting_members host ON host.meeting_id=m.id AND host.user_id=v.actor_id AND host.state IN ('admitted','left') AND host.role='host' JOIN public.members hm ON hm.room_id=m.room_id AND hm.user_id=host.user_id JOIN public.member_epochs he ON he.room_id=hm.room_id AND he.user_id=hm.user_id AND he.epoch=host.membership_epoch AND he.epoch=v.actor_epoch JOIN public.employee_profiles ep ON ep.user_id=host.user_id AND ep.enabled=1 JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id=host.user_id WHERE l.project_id=$1 AND v.active AND m.host_id=v.actor_id AND ($3::uuid IS NULL OR l.id>$3) AND NOT EXISTS(SELECT 1 FROM public.group_policies g WHERE g.room_id=m.room_id AND g.restrict_sharing=1) ORDER BY l.id LIMIT $4",[project,actor,after,limit+1]);
  const items=[];
  for(const r of rows.slice(0,limit)){
   const m=await authority(c,actor,r.meeting_id);
   items.push({module:'meetings',object_id:r.meeting_id,project_id:project,revision:Number(r.revision),source_version:Number(r.source_version),relation_id:r.id,title:m.title})
  }
  return {items,next_cursor:rows.length>limit?rows[limit-1].id:null}
 }
 return Object.freeze({
  list,
  listOwn:(actor,project,opts)=>tx(c=>list(c,actor,uuid(project),page(opts))),
  candidates:(actor,project,opts)=>tx(async c=>{
   const p=await executionProjectAccess(c,uuid(project),actor);await ready(c);const {limit,after}=page(opts);
   const {rows}=await c.query("SELECT m.id,m.title,m.version,v.revision,v.active,v.source_version,v.actor_epoch,e.epoch FROM public.dice_meetings m JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$2 AND mm.role='host' AND mm.state IN ('admitted','left') JOIN public.members mem ON mem.room_id=m.room_id AND mem.user_id=mm.user_id JOIN public.member_epochs e ON e.room_id=mem.room_id AND e.user_id=mem.user_id AND e.epoch=mm.membership_epoch JOIN public.employee_profiles ep ON ep.user_id=mm.user_id AND ep.enabled=1 LEFT JOIN public.dice_meeting_project_links l ON l.project_id=$1 AND l.meeting_id=m.id LEFT JOIN LATERAL(SELECT revision,active,source_version,actor_epoch FROM public.dice_meeting_project_link_versions v WHERE v.project_id=l.project_id AND v.link_id=l.id ORDER BY revision DESC LIMIT 1) v ON true WHERE m.kind='meeting' AND m.host_id=$2 AND ($3::uuid IS NULL OR m.id>$3) AND NOT EXISTS(SELECT 1 FROM public.group_policies g WHERE g.room_id=m.room_id AND g.restrict_sharing=1) ORDER BY m.id LIMIT $4",[p.id,actor,after,limit+1]);
   const items=rows.slice(0,limit).map(r=>({meeting_id:r.id,title:r.title,source_version:Number(r.version),revision:Number(r.revision??0),active:r.active??false,current:r.active===true&&Number(r.source_version)===Number(r.version)&&r.actor_epoch===r.epoch}));
   return {items,next_cursor:rows.length>limit?items.at(-1).meeting_id:null,can_write:!p.archived_at}
  }),
  change:async(actor,project,id,raw,operation)=>{
   exact(raw,['expected_revision','active','source_version','reason']);const p=uuid(project),m=uuid(id),x={expected_revision:ver(raw.expected_revision,0),active:raw.active,source_version:ver(raw.source_version),reason:reason(raw.reason)},op=uuid(operation);
   if(typeof x.active!=='boolean')throw bad();
   return writeConflict(tx,async c=>{
    await executionProjectAccess(c,p,actor,{write:true});await ready(c);const native=await authority(c,actor,m,true);if(Number(native.version)!==x.source_version)throw conflict();
    const hash=digest({project:p,meeting:m,input:x}),prior=await one(c,'SELECT l.id,l.project_id,l.meeting_id,v.revision,v.active,v.source_version,v.request_hash,v.actor_epoch FROM public.dice_meeting_project_link_versions v JOIN public.dice_meeting_project_links l ON l.project_id=v.project_id AND l.id=v.link_id WHERE v.actor_id=$1 AND v.operation_id=$2',[actor,op]);
    if(prior){if(prior.request_hash!==hash||prior.actor_epoch!==native.epoch)throw conflict();return response(prior)}
    const old=await current(c,p,m);if(Number(old?.revision??0)!==x.expected_revision||!old&&!x.active||old&&old.active===x.active&&Number(old.source_version)===x.source_version&&old.actor_epoch===native.epoch)throw conflict();
    const h=old??await one(c,'INSERT INTO public.dice_meeting_project_links(project_id,meeting_id) VALUES($1,$2) RETURNING id',[p,m]);
    const v=await one(c,'INSERT INTO public.dice_meeting_project_link_versions(project_id,link_id,revision,active,source_version,actor_id,actor_epoch,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING revision,active,source_version',[p,h.id,x.expected_revision+1,x.active,x.source_version,actor,native.epoch,x.reason,op,hash]);
    await bumpProjectUsers(c,[actor]);return response({...v,id:h.id,project_id:p,meeting_id:m})
   })
  }
 })
}
export async function executionMeetingLinkRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/meeting-links(?:\/([^/]+))?$/);if(!m)throw missing();
 if(method==='GET'&&!m[2])return service.listOwn(actor,m[1],readLimit(url.searchParams));
 if(method==='GET'&&m[2]==='candidates')return service.candidates(actor,m[1],readLimit(url.searchParams));
 if(method==='PATCH'&&m[2])return service.change(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
