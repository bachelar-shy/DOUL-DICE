// Self-declared time available for this project, not attendance or whole-company capacity.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV7} from './peer-review.mjs';
import {uuid,actorId,ver,date,exact,digest,invalidate,bad,missing,conflict,one,writeConflict} from './v4-common.mjs';
const cols='project_id,person_id,work_date::text AS work_date,revision,available_minutes,recorded_at';
const dto=r=>({...r,revision:ver(Number(r.revision)),recorded_at:new Date(r.recorded_at).toISOString()});
export function createExecutionAvailability(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  save:async(actor,project,raw,operation)=>{
   exact(raw,['work_date','expected_revision','available_minutes']);
   const d=date(raw.work_date),version=ver(raw.expected_revision,0),minutes=raw.available_minutes,op=uuid(operation);
   if(!d||minutes!==null&&(!Number.isInteger(minutes)||minutes<0||minutes>1440))throw bad();
   return writeConflict(tx,async c=>{
    const p=await accessV7(c,actor,project,{write:true}),hash=digest({project:p.id,day:d,version,minutes});
    const old=await one(c,'SELECT '+cols+',request_hash FROM dice_project_execution.availability_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();const {request_hash,...v}=old;return dto(v)}
    const current=await one(c,'SELECT revision FROM dice_project_execution.availability_versions WHERE project_id=$1 AND person_id=$2 AND work_date=$3 ORDER BY revision DESC LIMIT 1',[p.id,actor,d]);
    if(Number(current?.revision??0)!==version)throw conflict();
    const v=await one(c,'INSERT INTO dice_project_execution.availability_versions(project_id,person_id,work_date,revision,available_minutes,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$2,$6,$7) RETURNING '+cols,[p.id,actor,d,version+1,minutes,op,hash]);
    const managers=(await c.query("SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1 AND role='manager'",[p.id])).rows.map(x=>x.user_id);
    await invalidate(c,p.id,[actor,...managers]);return dto(v)
   })
  }
 })
}
export async function executionAvailabilityRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/availability$/);if(!m||method!=='POST')throw missing();
 return service.save(actor,m[1],await body(),operationId)
}
