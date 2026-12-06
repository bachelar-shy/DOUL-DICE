// K2 operational plan: not a Task, Calendar event, contractual milestone or approved baseline.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {bumpProjectUsers} from '../projects/registry.mjs';
import {executionProjectAccess} from './project-access.mjs';
const err=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>err(400,'Invalid plan request'),denied=()=>err(403,'Project execution access unavailable'),missing=()=>err(404,'Plan reference unavailable'),conflict=()=>err(409,'Plan changed; refresh and retry'),invalid=()=>err(422,'Plan relationship invalid'),unavailable=()=>err(503,'Execution plan unavailable');
const uuid=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw bad();return v.toLowerCase()};
const actorId=v=>{if(typeof v!=='string'||!v.trim())throw denied();return v};
const str=(v,n)=>{if(typeof v!=='string'||!v.trim()||v.trim().length>n||v.includes('\0'))throw bad();return v.trim()};
const rev=v=>{if(!Number.isSafeInteger(v)||v<1)throw bad();return v};
const date=v=>{if(v===null)return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01')throw bad();const t=new Date(v+'T00:00:00Z');if(Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==v)throw bad();return v};
const kinds=['work_package','milestone'],states=['planned','active','on_hold','complete'];
function input(d,edit){
 const common=['name','state','parent_id','forecast_start','forecast_finish','predecessor_ids','reason'];
 const allowed=edit?[...common,'expected_revision']:[...common,'phase_id','kind'];
 if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).some(k=>!allowed.includes(k)))throw bad();
 if(edit&&!['name','state','parent_id','forecast_start','forecast_finish','predecessor_ids','expected_revision'].every(k=>Object.hasOwn(d,k)))throw bad();
 const name=str(d.name,200),state=d.state===undefined?'planned':d.state,parent_id=d.parent_id==null?null:uuid(d.parent_id);
 if(!states.includes(state))throw bad();
 const forecast_start=date(d.forecast_start??null),forecast_finish=date(d.forecast_finish??null);
 if(forecast_start&&forecast_finish&&forecast_start>forecast_finish)throw bad();
 const raw=d.predecessor_ids===undefined?[]:d.predecessor_ids;
 if(!Array.isArray(raw)||raw.length>20)throw bad();
 const predecessor_ids=raw.map(uuid).sort();if(new Set(predecessor_ids).size!==predecessor_ids.length)throw bad();
 const out={name,state,parent_id,forecast_start,forecast_finish,predecessor_ids,reason:d.reason===undefined?(edit?'Plan updated':'Plan node created'):str(d.reason,500)};
 if(edit)return {...out,expected_revision:rev(d.expected_revision)};
 if(!kinds.includes(d.kind))throw bad();return {...out,phase_id:uuid(d.phase_id),kind:d.kind}
}
const select="n.id,n.project_id,n.phase_id,n.kind,n.parent_id,n.name,n.state,n.forecast_start::text AS forecast_start,n.forecast_finish::text AS forecast_finish,n.revision,ARRAY(SELECT d.predecessor_id::text FROM dice_project_execution.plan_dependencies d WHERE d.project_id=n.project_id AND d.node_id=n.id ORDER BY d.predecessor_id) AS predecessor_ids";
const dto=r=>({id:r.id,project_id:r.project_id,phase_id:r.phase_id,kind:r.kind,parent_id:r.parent_id,name:r.name,state:r.state,forecast_start:r.forecast_start,forecast_finish:r.forecast_finish,revision:rev(Number(r.revision)),predecessor_ids:r.predecessor_ids});
async function access(c,actor,project,write=false){
 const p=await executionProjectAccess(c,uuid(project),actorId(actor),{write});
 if(!p||(write&&p.role!=='manager'))throw denied();
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_project_execution.schema_version') IS NOT NULL AS ready");
 if(!r?.ready)throw unavailable();
 const versions=(await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',');
 if(!['1,2','1,2,3','1,2,3,4','1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes(versions))throw unavailable();
 return p
}
async function relationships(c,p,id,phase,kind,d){
 if(kind==='milestone'&&d.forecast_start!==null)throw bad();
 if(!(await c.query('SELECT 1 FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p,phase])).rowCount)throw missing();
 if(d.parent_id!==null){
  if(d.parent_id===id)throw invalid();
  const {rows:[parent]}=await c.query('SELECT kind FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND phase_id=$2 AND id=$3',[p,phase,d.parent_id]);
  if(!parent)throw missing();if(parent.kind!=='work_package')throw invalid();
  const {rows:[r]}=await c.query("WITH RECURSIVE ancestors(id) AS (SELECT $3::uuid UNION SELECT n.parent_id FROM dice_project_execution.plan_nodes n JOIN ancestors a ON n.id=a.id WHERE n.project_id=$1 AND n.parent_id IS NOT NULL) SELECT EXISTS(SELECT 1 FROM ancestors WHERE id=$2) AS cycle",[p,id,d.parent_id]);
  if(r.cycle)throw invalid();
 }
 if(d.predecessor_ids.length){
  if(id&&d.predecessor_ids.includes(id))throw invalid();
  const {rows:[r]}=await c.query('SELECT count(*)::int AS n FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=ANY($2::uuid[])',[p,d.predecessor_ids]);
  if(r.n!==d.predecessor_ids.length)throw missing();
  const {rows:[v]}=await c.query("WITH RECURSIVE reachable(id) AS (SELECT unnest($3::uuid[]) UNION SELECT d.predecessor_id FROM dice_project_execution.plan_dependencies d JOIN reachable r ON d.node_id=r.id WHERE d.project_id=$1) SELECT EXISTS(SELECT 1 FROM reachable WHERE id=$2) AS cycle",[p,id,d.predecessor_ids]);
  if(v.cycle)throw invalid();
 }
}
async function mutate(c,actor,project,id,d,operation){
 const p=await access(c,actor,project,true),hash=createHash('sha256').update(JSON.stringify({project:p.id,id,input:d})).digest('hex');
 const {rows:[prior]}=await c.query('SELECT project_id,request_hash,after_state FROM dice_project_execution.plan_events WHERE actor_id=$1 AND operation_id=$2',[actor,operation]);
 if(prior){if(prior.project_id!==p.id||prior.request_hash!==hash)throw conflict();return prior.after_state}
 let before=null,phase=d.phase_id,kind=d.kind;
 if(id!==null){const {rows:[r]}=await c.query('SELECT '+select+' FROM dice_project_execution.plan_nodes n WHERE n.project_id=$1 AND n.id=$2 FOR UPDATE OF n',[p.id,id]);if(!r)throw missing();before=dto(r);if(before.revision!==d.expected_revision)throw conflict();phase=before.phase_id;kind=before.kind}
 await relationships(c,p.id,id,phase,kind,d);
 let saved;
 if(id===null){({rows:[saved]}=await c.query('INSERT INTO dice_project_execution.plan_nodes(project_id,phase_id,kind,parent_id,name,state,forecast_start,forecast_finish,created_by,updated_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$9) RETURNING id',[p.id,phase,kind,d.parent_id,d.name,d.state,d.forecast_start,d.forecast_finish,actor]));id=saved.id}
 else await c.query('UPDATE dice_project_execution.plan_nodes SET parent_id=$3,name=$4,state=$5,forecast_start=$6,forecast_finish=$7,revision=revision+1,updated_by=$8,updated_at=clock_timestamp() WHERE project_id=$1 AND id=$2',[p.id,id,d.parent_id,d.name,d.state,d.forecast_start,d.forecast_finish,actor]);
 await c.query('DELETE FROM dice_project_execution.plan_dependencies WHERE project_id=$1 AND node_id=$2',[p.id,id]);
 if(d.predecessor_ids.length)await c.query('INSERT INTO dice_project_execution.plan_dependencies(project_id,node_id,predecessor_id) SELECT $1,$2,unnest($3::uuid[])',[p.id,id,d.predecessor_ids]);
 const {rows:[r]}=await c.query('SELECT '+select+' FROM dice_project_execution.plan_nodes n WHERE n.project_id=$1 AND n.id=$2',[p.id,id]),after=dto(r);
 await c.query('INSERT INTO dice_project_execution.plan_events(project_id,node_id,revision,actor_id,operation_id,request_hash,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[p.id,id,after.revision,actor,operation,hash,before?JSON.stringify(before):null,JSON.stringify(after),d.reason]);
 const {rows:members}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND e.enabled=1',[p.id]);await bumpProjectUsers(c,members.map(x=>x.user_id));return after
}
async function page(c,actor,project,options={},milestones=false){
 const p=await access(c,actor,project),limit=options.limit??20,after=options.after==null?null:uuid(options.after);
 if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();
 const phase=options.phase_id==null?null:uuid(options.phase_id);
 if(phase&&!(await c.query('SELECT 1 FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p.id,phase])).rowCount)throw missing();
 let start=null,end=null;
 if(milestones){start=date(options.startDate);end=date(options.endDateExclusive);if(!start||!end||end<=start||(Date.parse(end)-Date.parse(start))/86400000>366)throw bad()}
 const {rows}=await c.query('SELECT '+select+" FROM dice_project_execution.plan_nodes n WHERE n.project_id=$1 AND ($2::uuid IS NULL OR n.id>$2) AND ($3::uuid IS NULL OR n.phase_id=$3) AND ($4::date IS NULL OR (n.kind='milestone' AND n.forecast_finish>=$4 AND n.forecast_finish<$5::date)) ORDER BY n.id LIMIT $6",[p.id,after,phase,start,end,limit+1]);
 const items=rows.slice(0,limit).map(dto);return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
}
export function createExecutionPlan(pool,{transaction=null}={}){
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}));
 const write=async fn=>{try{return await tx(fn)}catch(e){if(e.code==='23505'&&e.constraint==='plan_events_actor_id_operation_id_key')throw conflict();throw e}};
 return Object.freeze({
  list:(actor,project,options)=>tx(c=>page(c,actor,project,options)),
  create:(actor,project,d,op)=>write(c=>mutate(c,actor,project,null,input(d,false),uuid(op))),
  update:(actor,project,id,d,op)=>write(c=>mutate(c,actor,project,uuid(id),input(d,true),uuid(op))),
  // Date-only projection for future Calendar integration. No event ID, time zone
  // conversion, generated Tasks, or duplicated deadlines.
  async listMilestones(actor,project,options){return tx(async c=>{
   const r=await page(c,actor,project,options,true);
   return {items:r.items.map(x=>({module:'execution',object_id:x.id,project_id:x.project_id,revision:x.revision,title:x.name,state:x.state,date:x.forecast_finish,precision:'date',readOnly:true,projectionKey:'execution:'+x.id+':forecast'})),next_cursor:r.next_cursor}
  })}
 })
}
export async function executionPlanRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);
 const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(plan-nodes|milestones)(?:\/([^/]+))?$/);if(!m)throw missing();
 if(method==='GET'&&!m[3]){
  const raw=url.searchParams.get('limit');if(raw!==null&&!/^[1-9][0-9]?$/.test(raw))throw bad();
  const opts={limit:raw===null?20:Number(raw),after:url.searchParams.get('after'),phase_id:url.searchParams.get('phase_id')};
  return m[2]==='milestones'?service.listMilestones(actor,m[1],{...opts,startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive')}):service.list(actor,m[1],opts)
 }
 if(m[2]==='plan-nodes'&&method==='POST'&&!m[3])return service.create(actor,m[1],await body(),operationId);
 if(m[2]==='plan-nodes'&&method==='PATCH'&&m[3])return service.update(actor,m[1],m[3],await body(),operationId);
 throw missing()
}
