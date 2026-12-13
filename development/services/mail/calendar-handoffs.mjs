import {withPgTransaction} from '../postgres-workspace.mjs';
import {mailHandoffStoreReady} from './handoff-readiness.mjs';
import {bad,conflict,denied,fail,missing,object,uuid,rev,str,hash} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
// Host supplies the existing common-transaction Calendar service and Mail
// project policy adapter. No new project registry and no source-body copying.
export function createMailCalendarHandoffs(pool,{calendar,mailLinks,assertProjectAccess,authorizeEventSource}={}){
 if(typeof calendar?.createReviewedEvent!=='function'||typeof mailLinks?.assertLinkedSource!=='function'||typeof assertProjectAccess!=='function'||typeof authorizeEventSource!=='function')throw TypeError('Approved common transaction adapters required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const storeReady=c=>mailHandoffStoreReady(c,'dice_mail.calendar_handoffs');
 async function ready(c){if(!await storeReady(c))throw fail(503,'Mail calendar handoff unavailable')}
 async function create(actor,messageId,projectId,raw,operationId){
  const m=uuid(messageId),p=uuid(projectId),op=uuid(operationId),d=object(raw);
  if(d.confirm!==true||d.attendees!==undefined||d.description!==undefined||d.location!==undefined||d.visibility!==undefined)throw bad();
  const sourceVersion=rev(d.source_version),relationRevision=rev(d.relation_revision),projectRevision=rev(d.project_revision),calendarId=uuid(d.calendar_id),title=str(d.title,300);
  const eventData={title,time:object(d.time),visibility:'private'};
  const fingerprint=hash([m,p,sourceVersion,relationRevision,projectRevision,calendarId,eventData]);
  return calendar.createReviewedEvent(actor,calendarId,eventData,op,{
   fingerprint,
   async before(c,{calendar:cal,permission}){
    await ready(c);const project=await assertProjectAccess(c,p,actor,{write:true});
    if(Number(project.revision)!==projectRevision||cal.project_id!==p||cal.owner_id!==actor||permission!=='manage')throw conflict();
    const link=await mailLinks.assertLinkedSource(c,actor,m,p,sourceVersion,{write:true});
    if(link.revision!==relationRevision)throw conflict();
   },
   async after(c,{event,replayed}){
    const link=await mailLinks.assertLinkedSource(c,actor,m,p,sourceVersion,{write:true});
    const prior=await one(c,'SELECT * FROM dice_mail.calendar_handoffs WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(replayed){if(!prior||prior.event_id!==event.id||prior.fingerprint!==fingerprint)throw conflict();return}
    if(prior)throw conflict();
    await c.query('INSERT INTO dice_mail.calendar_handoffs(actor_id,operation_id,project_id,project_revision,link_id,relation_revision,message_id,source_version,event_id,event_revision,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[actor,op,p,projectRevision,link.id,relationRevision,m,sourceVersion,event.id,event.revision,fingerprint]);
   }
  })
 }
 async function get(actor,eventId){return tx(async c=>{
  await ready(c);await assertProjectAccess(c,null,actor);const r=await one(c,'SELECT * FROM dice_mail.calendar_handoffs WHERE event_id=$1 AND actor_id=$2',[uuid(eventId),actor]);if(!r)throw missing();
  await assertProjectAccess(c,r.project_id,actor);
  await authorizeEventSource(c,actor,r.event_id);
  const link=await mailLinks.assertLinkedSource(c,actor,r.message_id,r.project_id,Number(r.source_version));
  if(link.id!==r.link_id)throw missing();
  return {eventId:r.event_id,eventRevision:Number(r.event_revision),projectId:r.project_id,source:{module:'mail',object_id:r.message_id,revision:Number(r.source_version)},relationRevision:Number(r.relation_revision)}
 })}
 return Object.freeze({ready:()=>storeReady(pool),create,get})
}
export async function mailCalendarHandoffRoute(service,{actor,method,url,body,idempotencyKey}){
 const create=url.pathname.match(/^\/api\/phase2\/v1\/mail\/messages\/([^/]+)\/projects\/([^/]+)\/calendar-events$/);
 if(create&&method==='POST')return service.create(actor,create[1],create[2],await body(),idempotencyKey);
 const get=url.pathname.match(/^\/api\/phase2\/v1\/mail\/calendar-handoffs\/([^/]+)$/);
 if(get&&method==='GET')return service.get(actor,get[1]);
 throw missing()
}
