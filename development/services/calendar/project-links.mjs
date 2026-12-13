import {withPgTransaction} from '../postgres-workspace.mjs';
import {loadEvent} from './postgres-calendar.mjs';
import {bad,denied,missing,conflict,fail,object,uuid,rev,string,fingerprint} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const dto=r=>({id:r.id,event_id:r.event_id,project_id:r.project_id,source_revision:Number(r.source_revision),active:r.active,revision:Number(r.revision)});
function page({limit=20,after=null}={}){if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();return [limit,after==null?null:uuid(after)]}
// This predicate mirrors the existing loadEvent/detail gate and is used before
// LIMIT. The native service is rechecked in the same transaction as a defense.
const nativeVisible=`
 cal.archived_at IS NULL
 AND (cal.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members pm WHERE pm.project_id=cal.project_id AND pm.user_id=$1))
 AND (cal.owner_id=$1 OR EXISTS(SELECT 1 FROM dice_calendar.calendar_grants g WHERE g.calendar_id=cal.id AND g.user_id=$1 AND g.revoked_at IS NULL)
 OR EXISTS(SELECT 1 FROM dice_calendar.attendees a WHERE a.event_id=e.id AND a.user_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL))
 AND (cal.owner_id=$1 OR e.organizer_id=$1 OR EXISTS(SELECT 1 FROM dice_calendar.attendees a WHERE a.event_id=e.id AND a.user_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL)
 OR (e.visibility<>'private' AND EXISTS(SELECT 1 FROM dice_calendar.calendar_grants g WHERE g.calendar_id=cal.id AND g.user_id=$1 AND g.revoked_at IS NULL AND g.permission IN ('detail','edit'))))
 AND (e.state='confirmed' OR e.organizer_id=$1 OR cal.owner_id=$1)`;
export function createCalendarProjectLinks(pool,{assertProjectAccess}={}){
 if(typeof assertProjectAccess!=='function')throw new TypeError('Common Project Contract adapter required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const access=(c,p,a,write=false)=>assertProjectAccess(c,p,a,{write});
 async function native(c,id,actor,write=false){const x=await loadEvent(c,id,actor,write);if(!x.detail||x.r.state==='cancelled'&&x.r.organizer_id!==actor&&x.cal.owner_id!==actor)throw missing();return x}
 async function getLinks(c,actor,id){
  await access(c,null,actor);const x=await native(c,uuid(id),actor);const out=[];
  if(x.cal.project_id){await access(c,x.cal.project_id,actor);out.push({project_id:x.cal.project_id,inherited:true,active:true,source_revision:Number(x.r.revision)})}
  const {rows}=await c.query('SELECT l.* FROM dice_calendar.event_project_links l JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id=$2 WHERE l.event_id=$1 ORDER BY l.project_id',[id,actor]);
  for(const l of rows){await access(c,l.project_id,actor);out.push({...dto(l),inherited:false,current_revision:Number(x.r.revision)})}
  return {links:out}
 }
 async function list(c,actor,projectId,options={}){
  projectId=uuid(projectId);await access(c,projectId,actor);const [limit,after]=page(options);
  // Only visible native objects are considered for cursor calculation.
  const {rows}=await c.query(`SELECT e.id,e.title,e.revision,e.state,cal.project_id AS inherited_project,l.source_revision,l.revision AS link_revision,l.id AS link_id
   FROM dice_calendar.events e JOIN dice_calendar.calendars cal ON cal.id=e.calendar_id
   LEFT JOIN dice_calendar.event_project_links l ON l.event_id=e.id AND l.project_id=$2 AND l.active
   WHERE (cal.project_id=$2 OR l.id IS NOT NULL) AND ($3::uuid IS NULL OR e.id>$3::uuid) AND ${nativeVisible}
   ORDER BY e.id LIMIT $4`,[actor,projectId,after,limit+1]);
  const items=[];for(const r of rows.slice(0,limit)){await native(c,r.id,actor);items.push({module:'calendar',object_id:r.id,project_id:projectId,revision:Number(r.revision),source_revision:Number(r.inherited_project===projectId?r.revision:r.source_revision),relation_id:r.inherited_project===projectId?null:r.link_id,relation_revision:r.link_revision==null?null:Number(r.link_revision),inherited:r.inherited_project===projectId,title:r.title,state:r.state,native_ref:{event_id:r.id}})}
  return {items,next_cursor:rows.length>limit?items.at(-1).object_id:null}
 }
 async function set(c,actor,id,projectId,input,op){
  id=uuid(id);projectId=uuid(projectId);op=uuid(op);const data=object(input),expected=rev(data.expected_revision,0),reason=string(data.reason,500);
  if(typeof data.active!=='boolean')throw bad();
  await access(c,projectId,actor,true);const x=await native(c,id,actor,true);
  // Conservative v1: source organizer or calendar owner, not just a project manager.
  if(!x.edit||![x.r.organizer_id,x.cal.owner_id].includes(actor))throw denied();
  if(x.cal.project_id===projectId)throw fail(422,'Calendar project is inherited; no duplicate link');
  const key='calendar-project:'+actor+':'+op,fp=fingerprint([id,projectId,data]);
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',[key]);
  const receipt=await one(c,'SELECT fingerprint,result FROM dice_calendar.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
  const old=await one(c,'SELECT * FROM dice_calendar.event_project_links WHERE event_id=$1 AND project_id=$2 FOR UPDATE',[id,projectId]);
  if(receipt){if(receipt.fingerprint!==fp||!old||old.id!==receipt.result.id)throw conflict();return {...dto(old),current_revision:Number(x.r.revision),replayed:true}}
  if(Number(old?.revision??0)!==expected||!old&&!data.active)throw conflict();
  if(data.active&&(x.r.state!=='confirmed'||rev(data.source_revision)!==Number(x.r.revision)))throw conflict();
  if(!data.active&&!old.active)throw conflict();
  const source=data.active?Number(x.r.revision):Number(old.source_revision);
  if(old&&old.active===data.active&&Number(old.source_revision)==source)throw conflict();
  const next=await one(c,`INSERT INTO dice_calendar.event_project_links(event_id,project_id,source_revision,active,created_by,updated_by)
    VALUES($1,$2,$3,$4,$5,$5) ON CONFLICT(event_id,project_id) DO UPDATE SET source_revision=EXCLUDED.source_revision,active=EXCLUDED.active,updated_by=EXCLUDED.updated_by,updated_at=now(),revision=dice_calendar.event_project_links.revision+1 RETURNING *`,[id,projectId,source,data.active,actor]);
  await c.query('INSERT INTO dice_calendar.project_link_events(link_id,revision,actor_id,operation_id,reason,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6,$7)',[next.id,next.revision,actor,op,reason,old?JSON.stringify(dto(old)):null,JSON.stringify(dto(next))]);
  await c.query('INSERT INTO dice_calendar.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify({id:next.id})]);
  // Invalidate only current project members who can see the native event.
  const {rows:members}=await c.query(`SELECT pm.user_id FROM dice_tasks.project_members pm JOIN public.employee_profiles ep ON ep.user_id=pm.user_id AND ep.enabled=1 WHERE pm.project_id=$1 AND EXISTS(SELECT 1 FROM dice_calendar.events e JOIN dice_calendar.calendars cal ON cal.id=e.calendar_id WHERE e.id=$2 AND ${nativeVisible.replaceAll('$1','pm.user_id')}) ORDER BY pm.user_id`,[projectId,id]);
  for(const m of members)await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[m.user_id]);
  return {...dto(next),current_revision:Number(x.r.revision)}
 }
 return Object.freeze({async decisionSource(c,actor,ref){await access(c,null,actor);const x=await native(c,ref.object_id,actor);if(Number(x.r.revision)!==ref.revision)throw conflict();return {module:'calendar',object_id:x.r.id,revision:Number(x.r.revision),text:[x.r.title,x.r.description,x.r.location].join('\n')}},ready:async()=>{try{return !!await one(pool,'SELECT 1 FROM dice_calendar.project_link_schema_version WHERE version=1')}catch(e){if(['42P01','3F000'].includes(e.code))return false;throw e}},list,listProject:(actor,p,opts)=>tx(c=>list(c,actor,p,opts)),getLinks:(actor,id)=>tx(c=>getLinks(c,actor,id)),setLink:(actor,id,p,data,op)=>tx(c=>set(c,actor,id,p,data,op))})
}
// Module-owned routes. Common DICE authenticated host mounts only after readiness.
export async function calendarProjectRoute(service,{actor,method,url,body,idempotencyKey}){
 const m=url.pathname.match(/^\/api\/phase2\/v1\/calendar\/events\/([^/]+)\/projects(?:\/([^/]+))?$/);
 if(!m)throw fail(404,'Not found');
 if(method==='GET'&&!m[2])return service.getLinks(actor,m[1]);
 if(method==='POST'&&m[2])return service.setLink(actor,m[1],m[2],await body(),idempotencyKey);
 throw fail(404,'Not found')
}
