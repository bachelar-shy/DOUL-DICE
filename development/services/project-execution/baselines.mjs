// Immutable operational planning references. No contract, fee or source-task data.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV3,uuid,ver,hex,reason,exact,digest,invalidate,bad,missing,conflict,fail,actorId} from './v3-common.mjs';
const normalize=r=>({...r,revision:ver(Number(r.revision))});
export async function snapshot(c,project){
 const phases=(await c.query("SELECT id,name,state,forecast_start::text AS forecast_start,forecast_finish::text AS forecast_finish,revision FROM dice_project_execution.phases WHERE project_id=$1 AND state<>'retired' ORDER BY id LIMIT 201",[project])).rows;
 const nodes=(await c.query("SELECT n.id,n.phase_id,n.kind,n.parent_id,n.name,n.state,n.forecast_start::text AS forecast_start,n.forecast_finish::text AS forecast_finish,n.revision,ARRAY(SELECT d.predecessor_id::text FROM dice_project_execution.plan_dependencies d WHERE d.project_id=n.project_id AND d.node_id=n.id ORDER BY d.predecessor_id) AS predecessor_ids FROM dice_project_execution.plan_nodes n WHERE n.project_id=$1 ORDER BY n.id LIMIT 2001",[project])).rows;
 if(phases.length>200||nodes.length>2000)throw fail(422,'Plan exceeds initial snapshot bounds');
 const result={format:1,project_id:project,phases:phases.map(normalize),nodes:nodes.map(normalize)};
 if(Buffer.byteLength(JSON.stringify(result))>2*1024*1024)throw fail(422,'Plan exceeds initial snapshot bounds');
 return result
}
async function latest(c,p){return Number((await c.query('SELECT COALESCE(max(version),0)::text AS version FROM dice_project_execution.plan_baselines WHERE project_id=$1',[p])).rows[0].version)}
const summary=r=>({id:r.id,project_id:r.project_id,version:ver(Number(r.version)),snapshot_hash:r.snapshot_hash,confirmed_by:r.confirmed_by,reason:r.reason,confirmed_at:new Date(r.confirmed_at).toISOString(),purpose:'operational_reference'});
const cols='id,project_id,version,snapshot_hash,confirmed_by,reason,confirmed_at';
async function stored(c,p,v){
 const {rows:[r]}=await c.query('SELECT '+cols+',snapshot FROM dice_project_execution.plan_baselines WHERE project_id=$1 AND version=$2',[p,v]);
 if(!r)throw missing();
 if(digest(r.snapshot)!==r.snapshot_hash)throw fail(503,'Baseline integrity unavailable');
 return r
}
function delta(base,now){
 if(!base||!now)return null;
 return (Date.parse(now+'T00:00:00Z')-Date.parse(base+'T00:00:00Z'))/86400000
}
function compare(old,current){
 const oldMap=new Map(old.map(r=>[r.id,r]));
 return current.map(r=>{const b=oldMap.get(r.id);return {id:r.id,kind:r.kind??'phase',name:r.name,baseline_revision:b?.revision??null,current_revision:r.revision,baseline_finish:b?.forecast_finish??null,forecast_finish:r.forecast_finish,finish_variance_days:b?delta(b.forecast_finish,r.forecast_finish):null,status:b?'in_baseline':'added_after_baseline'}})
}
export function createExecutionBaselines(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  preview:(actor,project)=>tx(async c=>{const p=await accessV3(c,actor,project);const plan=await snapshot(c,p.id);return {project_id:p.id,latest_version:await latest(c,p.id),snapshot_hash:digest(plan),snapshot:plan,purpose:'operational_reference'}}),
  confirm:async(actor,project,raw,operation)=>{
   const d=exact(raw,['expected_latest_version','expected_snapshot_hash','reason']),version=ver(d.expected_latest_version,0),hash=hex(d.expected_snapshot_hash),why=reason(d.reason),op=uuid(operation);
   try{return await tx(async c=>{
    const p=await accessV3(c,actor,project,true),fp=digest({project:p.id,version,hash,why});
    const {rows:[old]}=await c.query('SELECT '+cols+',request_hash FROM dice_project_execution.plan_baselines WHERE confirmed_by=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==fp)throw conflict();return summary(old)}
    const plan=await snapshot(c,p.id);
    if(!plan.phases.length)throw fail(422,'An execution phase is required');
    if(await latest(c,p.id)!==version||digest(plan)!==hash)throw conflict();
    const {rows:[r]}=await c.query('INSERT INTO dice_project_execution.plan_baselines(project_id,version,snapshot,snapshot_hash,confirmed_by,operation_id,request_hash,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+cols,[p.id,version+1,JSON.stringify(plan),hash,actor,op,fp,why]);
    await invalidate(c,p.id);return summary(r)
   })}catch(e){if(e.code==='23505')throw conflict();throw e}
  },
  list:(actor,project,{limit=20,before=null}={})=>tx(async c=>{
   const p=await accessV3(c,actor,project);if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();if(before!==null)ver(before);
   const {rows}=await c.query('SELECT '+cols+' FROM dice_project_execution.plan_baselines WHERE project_id=$1 AND ($2::bigint IS NULL OR version<$2) ORDER BY version DESC LIMIT $3',[p.id,before,limit+1]);const items=rows.slice(0,limit).map(summary);
   return {items,next_cursor:rows.length>limit?String(items[limit-1].version):null}
  }),
  get:(actor,project,version)=>tx(async c=>{const p=await accessV3(c,actor,project),r=await stored(c,p.id,ver(version));return {...summary(r),snapshot:r.snapshot}}),
  variance:(actor,project,version)=>tx(async c=>{
   const p=await accessV3(c,actor,project),b=await stored(c,p.id,ver(version)),current=await snapshot(c,p.id);
   return {project_id:p.id,baseline_version:ver(Number(b.version)),basis:'calendar_days_forecast_finish_minus_reference_finish',phases:compare(b.snapshot.phases,current.phases),nodes:compare(b.snapshot.nodes,current.nodes)}
  })
 })
}
export async function executionBaselineRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/baselines(?:\/(preview|[1-9][0-9]*)(\/variance)?)?$/);if(!m)throw missing();
 if(method==='POST'&&!m[2])return service.confirm(actor,m[1],await body(),operationId);
 if(method!=='GET')throw missing();
 if(!m[2]){
  const num=(key,defaultValue)=>{const v=url.searchParams.get(key);if(v===null)return defaultValue;if(!/^[1-9][0-9]*$/.test(v))throw bad();return ver(Number(v))};
  return service.list(actor,m[1],{limit:num('limit',20),before:num('before',null)})
 }
 if(m[2]==='preview'&&!m[3])return service.preview(actor,m[1]);
 if(m[2]==='preview')throw missing();
 return m[3]?service.variance(actor,m[1],ver(Number(m[2]))):service.get(actor,m[1],ver(Number(m[2])))
}
