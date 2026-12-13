// Independent K execution planning, not contract progress or an approved baseline.
import {createHash,randomUUID} from 'node:crypto';
import {createExecutionPlan} from './plan.mjs';
import {schedulePreview} from './linked-schedule.mjs';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {bumpProjectUsers} from '../projects/registry.mjs';
import {executionProjectAccess} from './project-access.mjs';

const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid execution phase request');
const deny=()=>fail(403,'Project execution access unavailable');
const conflict=()=>fail(409,'Execution phase changed; refresh and retry');
const missing=()=>fail(404,'Execution phase not found');
const unavailable=()=>fail(503,'Project execution unavailable');
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuid=v=>{if(typeof v!=='string'||!UUID.test(v))throw bad();return v.toLowerCase()};
const actorId=v=>{if(typeof v!=='string'||!v.trim())throw deny();return v};
const string=(v,max)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>max||v.includes('\0'))throw bad();return v.trim()};
const revision=v=>{if(!Number.isSafeInteger(v)||v<1)throw bad();return v};
const date=v=>{
 if(v===null)return null;
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01')throw bad();
 const t=new Date(v+'T00:00:00Z');
 if(Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==v)throw bad();
 return v
};
const states=['planned','active','on_hold','complete'];
const fields=['name','state','forecast_start','forecast_finish','reason'];
function payload(data,edit){
 if(!data||typeof data!=='object'||Array.isArray(data)||Object.keys(data).some(k=>!fields.includes(k)&&!(edit&&k==='expected_revision')))throw bad();
 if(edit&&!['name','state','forecast_start','forecast_finish','expected_revision'].every(k=>Object.hasOwn(data,k)))throw bad();
 const name=string(data.name,200),state=data.state===undefined?'planned':data.state;
 if(!states.includes(state))throw bad();
 const forecast_start=date(data.forecast_start===undefined?null:data.forecast_start),forecast_finish=date(data.forecast_finish===undefined?null:data.forecast_finish);
 if(forecast_start&&forecast_finish&&forecast_start>forecast_finish)throw bad();
 return {name,state,forecast_start,forecast_finish,reason:data.reason===undefined?(edit?'Plan updated':'Phase created'):string(data.reason,500),...(edit?{expected_revision:revision(data.expected_revision)}:{})}
}
const columns='id,project_id,name,state,forecast_start::text AS forecast_start,forecast_finish::text AS forecast_finish,revision';
const dto=r=>({id:r.id,project_id:r.project_id,name:r.name,state:r.state,forecast_start:r.forecast_start,forecast_finish:r.forecast_finish,revision:revision(Number(r.revision))});
async function ready(c){
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_project_execution.schema_version') IS NOT NULL AS present");
 if(!r?.present)throw unavailable();
 const {rows}=await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version');
 if(!['1','1,2','1,2,3','1,2,3,4','1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes(rows.map(x=>Number(x.version)).join(',')))throw unavailable()
}
async function access(c,actor,projectId,write=false){
 const p=await executionProjectAccess(c,uuid(projectId),actorId(actor),{write});
 if(!p||(write&&p.role!=='manager'))throw deny();
 await ready(c);
 return p
}
function page(options={}){
 const limit=options.limit??20,after=options.after??null;
 if(!Number.isInteger(limit)||limit<1||limit>50)throw bad();
 return {limit,after:after===null?null:uuid(after)}
}
async function list(c,actor,projectId,options={}){
 const {limit,after}=page(options);
 const p=await access(c,actor,projectId);
 const {rows}=await c.query('SELECT '+columns+' FROM dice_project_execution.phases WHERE project_id=$1 AND state<>\'retired\' AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
 const more=rows.length>limit;
 const items=rows.slice(0,limit).map(dto);
 return {items,next_cursor:more?items[limit-1].id:null}
}
async function mutate(c,actor,projectId,phaseId,input,opId){
 const p=await access(c,actor,projectId,true);
 const hash=createHash('sha256').update(JSON.stringify({project_id:p.id,phase_id:phaseId,input})).digest('hex');
 const {rows:[prior]}=await c.query('SELECT project_id,request_hash,after_state FROM dice_project_execution.phase_events WHERE actor_id=$1 AND operation_id=$2',[actor,opId]);
 if(prior){if(prior.project_id!==p.id||prior.request_hash!==hash)throw conflict();return prior.after_state}
 let before=null,next;
 if(phaseId===null){
  ({rows:[next]}=await c.query('INSERT INTO dice_project_execution.phases(project_id,name,state,forecast_start,forecast_finish,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$6) RETURNING '+columns,[p.id,input.name,input.state,input.forecast_start,input.forecast_finish,actor]))
 }else{
  const {rows:[old]}=await c.query('SELECT '+columns+' FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 FOR UPDATE',[p.id,phaseId]);
  if(!old||old.state==='retired')throw missing();
  before=dto(old);if(before.revision!==input.expected_revision)throw conflict();
  ({rows:[next]}=await c.query('UPDATE dice_project_execution.phases SET name=$3,state=$4,forecast_start=$5,forecast_finish=$6,revision=revision+1,updated_by=$7,updated_at=clock_timestamp() WHERE project_id=$1 AND id=$2 RETURNING '+columns,[p.id,phaseId,input.name,input.state,input.forecast_start,input.forecast_finish,actor]))
 }
 const after=dto(next);
 await c.query('INSERT INTO dice_project_execution.phase_events(project_id,phase_id,revision,actor_id,operation_id,request_hash,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[p.id,after.id,after.revision,actor,opId,hash,before?JSON.stringify(before):null,JSON.stringify(after),input.reason]);
 const {rows:members}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND e.enabled=1',[p.id]);
 await bumpProjectUsers(c,members.map(x=>x.user_id));
 return after
}
async function orderReady(c){return (await c.query("SELECT to_regclass('dice_project_execution.phase_order_versions') IS NOT NULL AS ready")).rows[0].ready}
async function ordered(c,p){
 const {rows}=await c.query("SELECT id FROM dice_project_execution.phases WHERE project_id=$1 AND state<>'retired' ORDER BY forecast_start NULLS LAST,created_at,id LIMIT 201",[p.id]);
 if(rows.length>200)throw fail(422,'Phase bound exceeded');
 const ids=rows.map(x=>x.id),ready=await orderReady(c);
 let prior=null,template=[];
 if(ready)prior=(await c.query('SELECT revision,phase_ids FROM dice_project_execution.phase_order_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p.id])).rows[0];
 if(!prior&&(await c.query("SELECT to_regclass('dice_project_execution.setup_receipts') IS NOT NULL AS ready")).rows[0].ready){
  const r=(await c.query('SELECT result FROM dice_project_execution.setup_receipts WHERE project_id=$1 LIMIT 1',[p.id])).rows[0];template=Array.isArray(r?.result?.phase_order)?r.result.phase_order:[]
 }
 const initial=prior?.phase_ids??template,active=new Set(ids);
 return {revision:Number(prior?.revision??0),phase_ids:[...initial.filter(id=>active.has(id)),...ids.filter(id=>!initial.includes(id))],can_write:ready&&p.role==='manager'&&!p.archived_at}
}
async function invalidateOrder(c,p){
 const {rows}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND e.enabled=1',[p.id]);await bumpProjectUsers(c,rows.map(x=>x.user_id))
}
export function createExecutionPhases(pool,{transaction=null}={}){
 if(!pool||typeof pool.connect!=='function')throw TypeError('PostgreSQL pool required');
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}));
 // A concurrent operation ID collision across different project locks is a
 // conflict, not a successful replay. No data from the other project returned.
 const write=async fn=>{try{return await tx(fn)}catch(e){if(e.code==='23505'&&e.constraint==='phase_events_actor_id_operation_id_key')throw conflict();throw e}};
 // A concurrent commit can win either unique key after the serializable snapshot.
 // Reauthorize and recheck the operation hash and expected revision once after rollback.
 async function writeOrder(fn){
  const collision=e=>e.code==='23505'&&['phase_order_versions_pkey','phase_order_versions_actor_id_operation_id_key'].includes(e.constraint);
  try{return await write(fn)}catch(e){
   if(!collision(e))throw e;
   if(transaction)throw conflict(); // caller owns the aborted transaction
   try{return await write(fn)}catch(retry){if(collision(retry))throw conflict();throw retry}
  }
 }
 return Object.freeze({
  list:(actor,projectId,options)=>tx(c=>list(c,actor,projectId,options)),
  order:(actor,projectId)=>tx(async c=>ordered(c,await access(c,actor,projectId))),
  reorder:(actor,projectId,raw,operation)=>writeOrder(async c=>{
   const p=await access(c,actor,projectId,true),op=uuid(operation);
   if(!await orderReady(c))throw unavailable();
   if(!raw||Object.keys(raw).sort().join(',')!=='expected_revision,phase_ids,reason'||!Number.isSafeInteger(raw.expected_revision)||raw.expected_revision<0||!Array.isArray(raw.phase_ids)||raw.phase_ids.length>200)throw bad();
   const ids=raw.phase_ids.map(uuid),why=string(raw.reason,500);if(new Set(ids).size!==ids.length)throw bad();
   const hash=createHash('sha256').update(JSON.stringify({p:p.id,ids,why,revision:raw.expected_revision})).digest('hex');
   const prior=(await c.query('SELECT project_id,revision,phase_ids,request_hash FROM dice_project_execution.phase_order_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op])).rows[0];
   if(prior){if(prior.project_id!==p.id||prior.request_hash!==hash)throw conflict();return {revision:Number(prior.revision),phase_ids:prior.phase_ids,can_write:true}}
   const current=await ordered(c,p);if(current.revision!==raw.expected_revision||ids.length!==current.phase_ids.length||ids.some(id=>!current.phase_ids.includes(id)))throw conflict();
   await c.query('INSERT INTO dice_project_execution.phase_order_versions(project_id,revision,phase_ids,reason,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7)',[p.id,current.revision+1,ids,why,actor,op,hash]);
   await invalidateOrder(c,p);return {revision:current.revision+1,phase_ids:ids,can_write:true}
  }),
  retire:(actor,projectId,phaseId,raw,operation)=>write(async c=>{
   const p=await access(c,actor,projectId,true),id=uuid(phaseId),op=uuid(operation);
   if(!await orderReady(c))throw unavailable();
   if(!raw||Object.keys(raw).sort().join(',')!=='expected_revision,reason')throw bad();
   const expected=revision(raw.expected_revision),why=string(raw.reason,500);
   const old=(await c.query('SELECT '+columns+' FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 FOR UPDATE',[p.id,id])).rows[0];
   if(!old)throw missing();
   // Reconstruct an exact same-operation replay from immutable before/after.
   const existing=(await c.query('SELECT before_state,after_state,reason FROM dice_project_execution.phase_events WHERE actor_id=$1 AND operation_id=$2 AND project_id=$3 AND phase_id=$4',[actor,op,p.id,id])).rows[0];
   if(existing){if(existing.after_state.state!=='retired'||existing.before_state?.revision!==expected||existing.reason!==why)throw conflict();return existing.after_state}
   if(old.state==='retired'||Number(old.revision)!==expected)throw conflict();
   if(old.state!=='planned')throw fail(422,'Only unused planned phases may be retired');
   // No dependent time, budget, fee, deliverable, node or baseline may be hidden.
   const dependency=(await c.query(`SELECT
    EXISTS(SELECT 1 FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND phase_id=$2)
    OR EXISTS(SELECT 1 FROM dice_project_execution.deliverables WHERE project_id=$1 AND phase_id=$2)
    OR EXISTS(SELECT 1 FROM dice_project_execution.work_records WHERE project_id=$1 AND phase_id=$2)
    OR EXISTS(SELECT 1 FROM dice_project_execution.management_versions WHERE project_id=$1 AND kind='budget' AND record_id=$2)
    OR EXISTS(SELECT 1 FROM dice_project_execution.project_fee_versions f WHERE project_id=$1 AND to_jsonb(f)->'allocations' @> jsonb_build_array(jsonb_build_object('phase_id',$2::text)))
    OR EXISTS(SELECT 1 FROM dice_project_execution.phase_fee_versions WHERE project_id=$1 AND (phase_id=$2 OR linked_phase_id=$2))
    OR EXISTS(SELECT 1 FROM dice_project_execution.plan_baselines WHERE project_id=$1 AND snapshot->'phases' @> jsonb_build_array(jsonb_build_object('id',$2::text))) AS used`,[p.id,id])).rows[0];
   if(dependency.used)throw fail(422,'Phase has historical or active dependencies');
   return mutate(c,actor,p.id,id,{name:old.name,state:'retired',forecast_start:old.forecast_start,forecast_finish:old.forecast_finish,expected_revision:expected,reason:why},op)
  }),
  create:(actor,projectId,data,opId)=>write(c=>mutate(c,actor,projectId,null,payload(data,false),uuid(opId))),
  previewShift:(actor,projectId,phaseId,data)=>tx(async c=>{
   const p=await access(c,actor,projectId,true);
   return (await schedulePreview(c,actor,p.id,uuid(phaseId),payload(data,true))).preview
  }),
  update:(actor,projectId,phaseId,data,opId)=>write(async c=>{
   const id=uuid(phaseId),op=uuid(opId);
   if(!data||!Object.hasOwn(data,'schedule_hash'))return mutate(c,actor,projectId,id,payload(data,true),op);
   const {schedule_hash,...rest}=data;
   if(typeof schedule_hash!=='string'||!/^[0-9a-f]{64}$/.test(schedule_hash))throw bad();
   const input=payload(rest,true),p=await access(c,actor,projectId,true);
   const prior=await c.query('SELECT 1 FROM dice_project_execution.phase_events WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(prior.rowCount){
    if(!(await c.query('SELECT 1 FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[p.id,actor])).rowCount)throw deny();
    return mutate(c,actor,p.id,id,{...input,schedule_hash},op)
   }
   const {preview,changes}=await schedulePreview(c,actor,p.id,id,input);
   if(preview.hash!==schedule_hash)throw conflict();
   const result=await mutate(c,actor,p.id,id,{...input,schedule_hash},op);
   const nodes=createExecutionPlan(pool,{transaction:fn=>fn(c)});
   for(const {kind,item,start,finish} of changes){
    const body={expected_revision:item.revision,name:item.name,state:item.state,forecast_start:start,forecast_finish:finish,reason:input.reason};
    if(kind==='phase')await mutate(c,actor,p.id,item.id,body,randomUUID());
    else await nodes.update(actor,p.id,item.id,{...body,parent_id:item.parent_id,predecessor_ids:item.predecessor_ids},randomUUID())
   }
   return result
  }),
  // Trusted, server-injected common adapter; caller must use same transaction.
  async listProject(c,actor,projectId,options){
   const r=await list(c,actor,projectId,options);
   return {items:r.items.map(x=>({module:'execution',object_id:x.id,project_id:x.project_id,revision:x.revision,kind:'phase',title:x.name,state:x.state,forecast_start:x.forecast_start,forecast_finish:x.forecast_finish})),next_cursor:r.next_cursor}
  }
 })
}
export async function executionPhaseRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);
 const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/phases(?:\/([^/]+))?(?:\/(retire|preview-shift))?$/);
 if(!m)throw missing();
 if(m[2]==='order'&&!m[3]){if(method==='GET')return service.order(actor,m[1]);if(method==='POST')return service.reorder(actor,m[1],await body(),operationId);throw missing()}
 if(method==='POST'&&m[2]&&m[3]==='preview-shift')return service.previewShift(actor,m[1],m[2],await body());
 if(method==='POST'&&m[2]&&m[3]==='retire')return service.retire(actor,m[1],m[2],await body(),operationId);
 if(method==='GET'&&!m[2]){
  const l=url.searchParams.get('limit');
  if(l!==null&&!/^[1-9][0-9]?$/.test(l))throw bad();
  return service.list(actor,m[1],{limit:l===null?20:Number(l),after:url.searchParams.get('after')})
 }
 if(method==='POST'&&!m[2])return service.create(actor,m[1],await body(),operationId);
 if(method==='PATCH'&&m[2]&&!m[3])return service.update(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
