// Independent K execution planning, not contract progress or an approved baseline.
import {createHash} from 'node:crypto';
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
 const {rows}=await c.query('SELECT '+columns+' FROM dice_project_execution.phases WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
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
  if(!old)throw missing();
  before=dto(old);if(before.revision!==input.expected_revision)throw conflict();
  ({rows:[next]}=await c.query('UPDATE dice_project_execution.phases SET name=$3,state=$4,forecast_start=$5,forecast_finish=$6,revision=revision+1,updated_by=$7,updated_at=clock_timestamp() WHERE project_id=$1 AND id=$2 RETURNING '+columns,[p.id,phaseId,input.name,input.state,input.forecast_start,input.forecast_finish,actor]))
 }
 const after=dto(next);
 await c.query('INSERT INTO dice_project_execution.phase_events(project_id,phase_id,revision,actor_id,operation_id,request_hash,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[p.id,after.id,after.revision,actor,opId,hash,before?JSON.stringify(before):null,JSON.stringify(after),input.reason]);
 const {rows:members}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND e.enabled=1',[p.id]);
 await bumpProjectUsers(c,members.map(x=>x.user_id));
 return after
}
export function createExecutionPhases(pool,{transaction=null}={}){
 if(!pool||typeof pool.connect!=='function')throw TypeError('PostgreSQL pool required');
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}));
 // A concurrent operation ID collision across different project locks is a
 // conflict, not a successful replay. No data from the other project returned.
 const write=async fn=>{try{return await tx(fn)}catch(e){if(e.code==='23505'&&e.constraint==='phase_events_actor_id_operation_id_key')throw conflict();throw e}};
 return Object.freeze({
  list:(actor,projectId,options)=>tx(c=>list(c,actor,projectId,options)),
  create:(actor,projectId,data,opId)=>write(c=>mutate(c,actor,projectId,null,payload(data,false),uuid(opId))),
  update:(actor,projectId,phaseId,data,opId)=>write(c=>mutate(c,actor,projectId,uuid(phaseId),payload(data,true),uuid(opId))),
  // Trusted, server-injected common adapter; caller must use same transaction.
  async listProject(c,actor,projectId,options){
   const r=await list(c,actor,projectId,options);
   return {items:r.items.map(x=>({module:'execution',object_id:x.id,project_id:x.project_id,revision:x.revision,kind:'phase',title:x.name,state:x.state,forecast_start:x.forecast_start,forecast_finish:x.forecast_finish})),next_cursor:r.next_cursor}
  }
 })
}
export async function executionPhaseRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);
 const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/phases(?:\/([^/]+))?$/);
 if(!m)throw missing();
 if(method==='GET'&&!m[2]){
  const l=url.searchParams.get('limit');
  if(l!==null&&!/^[1-9][0-9]?$/.test(l))throw bad();
  return service.list(actor,m[1],{limit:l===null?20:Number(l),after:url.searchParams.get('after')})
 }
 if(method==='POST'&&!m[2])return service.create(actor,m[1],await body(),operationId);
 if(method==='PATCH'&&m[2])return service.update(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
