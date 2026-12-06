// Optional external correspondence evidence log. Native Mail authority is mandatory.
// A source-linked report is not independently verified dispatch, receipt or acceptance.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV7} from './peer-review.mjs';
import {uuid,actorId,ver,date,hex,exact,digest,bad,missing,conflict,one,writeConflict} from './v4-common.mjs';
const cols='id,project_id,packet_id,event_kind,event_date::text AS event_date,message_id,source_version,relation_id,relation_revision,manifest_hash,recorded_by,recorded_at';
const dto=r=>({...r,source_version:Number(r.source_version),relation_revision:Number(r.relation_revision),recorded_at:new Date(r.recorded_at).toISOString(),status:'source_linked_report',external_event_verified:false,release_authorized:false,contract_acceptance_authorized:false});
export function createExecutionCorrespondence(pool,mailLinks){
 if(typeof mailLinks?.assertLinkedSource!=='function')throw TypeError('Native Mail source authority required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 async function observe(c,actor,p,x){
  const l=await mailLinks.assertLinkedSource(c,actor,x.message_id,p,Number(x.source_version));
  if(l.id!==x.relation_id||l.revision!==Number(x.relation_revision))throw missing()
 }
 async function packet(c,p,id,hash){
  const r=await one(c,'SELECT manifest,manifest_hash FROM dice_project_execution.review_packets WHERE project_id=$1 AND id=$2',[p,id]);
  if(!r)throw missing();if(r.manifest_hash!==hash||digest(r.manifest)!==hash)throw conflict()
 }
 return Object.freeze({
  record:async(actor,project,packetId,raw,operation)=>{
   exact(raw,['event_kind','event_date','message_id','source_version','relation_id','relation_revision','manifest_hash']);
   const x={event_kind:raw.event_kind,event_date:date(raw.event_date),message_id:uuid(raw.message_id),source_version:ver(raw.source_version),relation_id:uuid(raw.relation_id),relation_revision:ver(raw.relation_revision),manifest_hash:hex(raw.manifest_hash)},id=uuid(packetId),op=uuid(operation);
   if(!['reported_sent','reported_received','reported_accepted','reported_rejected'].includes(x.event_kind)||!x.event_date)throw bad();
   return writeConflict(tx,async c=>{
    const p=await accessV7(c,actor,project,{write:true,manager:true});await packet(c,p.id,id,x.manifest_hash);await observe(c,actor,p.id,x);
    const hash=digest({project:p.id,packet:id,input:x}),old=await one(c,'SELECT '+cols+',request_hash FROM dice_project_execution.correspondence_reports WHERE recorded_by=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();const {request_hash,...v}=old;return dto(v)}
    const r=await one(c,'INSERT INTO dice_project_execution.correspondence_reports(project_id,packet_id,event_kind,event_date,message_id,source_version,relation_id,relation_revision,manifest_hash,recorded_by,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING '+cols,[p.id,id,x.event_kind,x.event_date,x.message_id,x.source_version,x.relation_id,x.relation_revision,x.manifest_hash,actor,op,hash]);
    return dto(r)
   })
  },
  list:(actor,project,packetId)=>tx(async c=>{
   const p=await accessV7(c,actor,project),id=uuid(packetId);
   if(!await one(c,'SELECT 1 FROM dice_project_execution.review_packets WHERE project_id=$1 AND id=$2',[p.id,id]))throw missing();
   const {rows}=await c.query('SELECT '+cols+' FROM dice_project_execution.correspondence_reports WHERE project_id=$1 AND packet_id=$2 ORDER BY event_date,id LIMIT 101',[p.id,id]);
   // Bound applies to stored reports; do not expose hidden totals/cursors.
   // If the scope is too large, no reports are returned (explicit unavailable).
   if(rows.length>100)throw missing();
   const items=[];for(const r of rows)try{await observe(c,actor,p.id,r);await packet(c,p.id,id,r.manifest_hash);items.push(dto(r))}catch(e){if(![403,404,409].includes(e.status))throw e}
   return {items,next_cursor:null}
  })
 })
}
export async function executionCorrespondenceRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/review-packets\/([^/]+)\/correspondence$/);if(!m)throw missing();
 if(method==='GET')return service.list(actor,m[1],m[2]);
 if(method==='POST')return service.record(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
