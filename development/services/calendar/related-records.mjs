import {withPgTransaction} from '../postgres-workspace.mjs';
import {authorizeTaskSource} from '../postgres-messages.mjs';
import {assertProjectAccess,bumpProjectUsers} from '../projects/registry.mjs';
import {loadEvent} from './postgres-calendar.mjs';
import {bad,conflict,denied,fail,missing,object,uuid,rev,string,fingerprint} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const tables=Object.freeze({messenger:['event_message_links','event_message_link_history','source_link_id'],meetings:['event_meeting_links','event_meeting_link_history','meeting_id']});
const unavailable=e=>[403,404,409].includes(e.status);
export function createCalendarRelatedRecords(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function ready(c){if(!(await one(c,"SELECT to_regclass('dice_calendar.event_message_links') IS NOT NULL AND to_regclass('dice_calendar.event_meeting_links') IS NOT NULL AS ok")).ok)throw fail(503,'Related records unavailable')}
 async function scope(c,actor,eventId,projectId,{write=false}={}){
  await assertProjectAccess(c,projectId,actor,{write});const e=await loadEvent(c,eventId,actor,write);
  if(!e.detail||e.r.state!=='confirmed')throw missing();
  if(write&&(!e.edit||![e.r.organizer_id,e.cal.owner_id].includes(actor)))throw denied();
  if(e.cal.project_id!==projectId&&!await one(c,'SELECT 1 FROM dice_calendar.event_project_links WHERE event_id=$1 AND project_id=$2 AND active',[eventId,projectId]))throw missing();
  return e;
 }
 async function source(c,actor,kind,id,projectId,{write=false}={}){
  if(kind==='messenger'){
   const m=await one(c,"SELECT l.id,l.room_id,l.message_id,l.revision,l.source_revision,r.name FROM dice_projects.messenger_links l JOIN public.rooms r ON r.id=l.room_id WHERE l.id=$1 AND l.project_id=$2 AND l.kind='message' AND l.active",[id,projectId]);
   if(!m)throw missing();
   const current=await authorizeTaskSource(c,m.room_id,actor,m.message_id);
   if(write&&current!==Number(m.source_revision))throw conflict();
   return {module:kind,object_id:m.message_id,room_id:m.room_id,source_id:id,source_link_revision:Number(m.revision),current_revision:current,title:m.name,native_ref:{module:kind,roomId:m.room_id,messageId:m.message_id}};
  }
  const m=await one(c,`SELECT m.id,m.title,m.version,m.host_id,mm.role FROM public.dice_meetings m JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$2
  JOIN public.member_epochs ep ON ep.room_id=m.room_id AND ep.user_id=$2 AND ep.epoch=mm.membership_epoch
  JOIN public.members mem ON mem.room_id=m.room_id AND mem.user_id=$2
  WHERE m.id=$1 AND mm.state NOT IN ('removed','denied') AND m.state<>'cancelled'
  AND NOT EXISTS(SELECT 1 FROM public.group_policies g WHERE g.room_id=m.room_id AND g.restrict_sharing=1)`,[id,actor]);
  if(!m)throw missing();if(write&&m.host_id!==actor&&!['host','cohost'].includes(m.role))throw denied();
  return {module:kind,object_id:m.id,source_id:m.id,current_revision:Number(m.version),title:m.title,native_ref:{module:kind,meetingId:m.id}};
 }
 function projection(r,s,kind){return {id:r.id,project_id:r.project_id,event_revision:Number(r.event_revision),revision:Number(r.revision),active:r.active,source_revision:Number(r.source_revision),source_changed:Number(r.source_revision)!==s.current_revision,...s}}
 async function list(actor,eventId){return tx(async c=>{
  await ready(c);await assertProjectAccess(c,null,actor);eventId=uuid(eventId);const e=await loadEvent(c,eventId,actor);if(!e.detail||e.r.state!=='confirmed')throw missing();
  const out=[];for(const [kind,[table,,key]] of Object.entries(tables)){
   const {rows}=await c.query('SELECT l.* FROM dice_calendar.'+table+' l JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id=$2 WHERE l.event_id=$1 AND l.active ORDER BY l.id LIMIT 201',[eventId,actor]);
   for(const r of rows.slice(0,200)){try{await scope(c,actor,eventId,r.project_id);const s=await source(c,actor,kind,r[key],r.project_id);out.push(projection(r,s,kind))}catch(e){if(!unavailable(e))throw e}}
  }return {items:out,available:true,deliverables_available:false}
 })}
 async function candidates(actor,eventId,projectId,kind){return tx(async c=>{
  await ready(c);eventId=uuid(eventId);projectId=uuid(projectId);if(!Object.hasOwn(tables,kind))throw bad();await scope(c,actor,eventId,projectId,{write:true});
  const [table,,key]=tables[kind];
  const q=kind==='messenger'?"SELECT id FROM dice_projects.messenger_links l WHERE project_id=$1 AND kind='message' AND active ORDER BY id LIMIT 201":"SELECT m.id FROM public.dice_meetings m JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$1 WHERE mm.role IN ('host','cohost') AND mm.state NOT IN ('removed','denied') ORDER BY m.created_at DESC,m.id LIMIT 201";
  const {rows}=await c.query(q,[kind==='messenger'?projectId:actor]);const items=[];
  for(const r of rows.slice(0,200)){try{
   const s=await source(c,actor,kind,r.id,projectId,{write:true}),l=await one(c,'SELECT * FROM dice_calendar.'+table+' WHERE event_id=$1 AND project_id=$2 AND '+key+'=$3',[eventId,projectId,r.id]);
   items.push({...s,link:l?projection(l,s,kind):null})
  }catch(e){if(!unavailable(e))throw e}}
  return {items};
 })}
 async function change(actor,eventId,raw,op){return tx(async c=>{
  await ready(c);eventId=uuid(eventId);op=uuid(op);const d=object(raw),projectId=uuid(d.project_id),sid=uuid(d.source_id),kind=d.kind;
  if(!Object.hasOwn(tables,kind)||typeof d.active!=='boolean')throw bad();const [table,history,key]=tables[kind],expected=rev(d.expected_revision,0),sourceRev=rev(d.source_revision,kind==='messenger'?0:1),eventRev=rev(d.event_revision),reason=string(d.reason,500);
  const e=await scope(c,actor,eventId,projectId,{write:true});if(Number(e.r.revision)!==eventRev)throw conflict();
  const s=await source(c,actor,kind,sid,projectId,{write:d.active||kind==='meetings'});if(s.current_revision!==sourceRev)throw conflict();
  await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['cal-related:'+actor+':'+op]);
  const fp=fingerprint([eventId,d]),receipt=await one(c,'SELECT fingerprint,result FROM dice_calendar.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
  const old=await one(c,'SELECT * FROM dice_calendar.'+table+' WHERE event_id=$1 AND project_id=$2 AND '+key+'=$3 FOR UPDATE',[eventId,projectId,sid]);
  if(receipt){if(receipt.fingerprint!==fp||old?.id!==receipt.result.id)throw conflict();return {...projection(old,s,kind),replayed:true}}
  if(Number(old?.revision??0)!==expected||!old&&!d.active||old&&old.active===d.active&&Number(old.source_revision)===sourceRev&&Number(old.event_revision)===eventRev)throw conflict();
  let next;
  if(kind==='messenger'){
   next=await one(c,`INSERT INTO dice_calendar.event_message_links(event_id,project_id,source_link_id,room_id,message_id,event_revision,source_revision,source_link_revision,revision,active,actor_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,1,$9,$10) ON CONFLICT(event_id,project_id,source_link_id) DO UPDATE SET event_revision=EXCLUDED.event_revision,source_revision=EXCLUDED.source_revision,source_link_revision=EXCLUDED.source_link_revision,active=EXCLUDED.active,actor_id=EXCLUDED.actor_id,revision=dice_calendar.event_message_links.revision+1 RETURNING *`,[eventId,projectId,sid,s.room_id,s.object_id,eventRev,sourceRev,s.source_link_revision,d.active,actor]);
  }else next=await one(c,`INSERT INTO dice_calendar.event_meeting_links(event_id,project_id,meeting_id,event_revision,source_revision,revision,active,actor_id) VALUES($1,$2,$3,$4,$5,1,$6,$7)
   ON CONFLICT(event_id,project_id,meeting_id) DO UPDATE SET event_revision=EXCLUDED.event_revision,source_revision=EXCLUDED.source_revision,active=EXCLUDED.active,actor_id=EXCLUDED.actor_id,revision=dice_calendar.event_meeting_links.revision+1 RETURNING *`,[eventId,projectId,sid,eventRev,sourceRev,d.active,actor]);
  await c.query('INSERT INTO dice_calendar.'+history+'(link_id,revision,actor_id,operation_id,reason,snapshot) VALUES($1,$2,$3,$4,$5,$6)',[next.id,next.revision,actor,op,reason,JSON.stringify({event_revision:eventRev,source_revision:sourceRev,active:d.active})]);
  await c.query('INSERT INTO dice_calendar.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify({id:next.id})]);await bumpProjectUsers(c,[actor]);
  return projection(next,s,kind);
 })}
 return Object.freeze({ready:async()=>{try{await ready(pool);return true}catch(e){if(e.status===503)return false;throw e}},list,candidates,change})
}
export async function calendarRelatedRoute(service,{actor,method,url,body,idempotencyKey}){
 const m=url.pathname.match(/^\/api\/phase2\/v1\/calendar\/events\/([^/]+)\/related(?:\/(candidates))?$/);if(!m)throw missing();
 if(method==='GET'&&m[2])return service.candidates(actor,m[1],url.searchParams.get('projectId'),url.searchParams.get('kind'));
 if(method==='GET'&&!m[2])return service.list(actor,m[1]);
 if(method==='POST'&&!m[2])return service.change(actor,m[1],await body(),idempotencyKey);
 throw missing()
}
