// Explicit per-person/day/phase plans and self-entered work. No financial or attendance inference.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV4,uuid,actorId,ver,str,date,exact,digest,invalidate,bad,missing,conflict,denied,fail,one,page,readLimit,writeConflict} from './v4-common.mjs';
const cols='id,project_id,phase_id,person_id,work_date::text AS work_date,kind,created_by';
const versionCols='revision,minutes,state,note,reason,actor_id,recorded_at';
const dto=(r,v)=>({...(Object.hasOwn(v,'activity')?{activity:v.activity,work_category:v.work_category}:{}),id:r.id,project_id:r.project_id,phase_id:r.phase_id,person_id:r.person_id,work_date:r.work_date,kind:r.kind,revision:ver(Number(v.revision)),minutes:v.minutes,state:v.state,note:v.note,reason:v.reason,actor_id:v.actor_id,recorded_at:new Date(v.recorded_at).toISOString()});
const activityReady=async c=>Boolean((await one(c,"SELECT count(*)=2 AS ready FROM pg_attribute WHERE attrelid=to_regclass('dice_project_execution.work_versions') AND attname IN ('activity','work_category') AND NOT attisdropped"))?.ready);
const selectVersion=ready=>versionCols+(ready?',activity,work_category':'');
function optionalActivity(raw,keys){
 const extra=['activity','work_category',...(keys.includes('phase_id')?['additional_activity']:[])].filter(k=>Object.hasOwn(raw??{},k));exact(raw,[...keys,...extra]);
 const out={};
 if(extra.includes('additional_activity')){if(raw.additional_activity!==true)throw bad();out.additional_activity=true}
 if(extra.includes('activity'))out.activity=raw.activity===null?null:str(raw.activity,120);
 if(extra.includes('work_category')){if(raw.work_category!==null&&!['project','overhead'].includes(raw.work_category))throw bad();out.work_category=raw.work_category}
 return out
}
async function validateActivity(c,r,v,old,actor,ready){
 const supplied=Object.hasOwn(v,'activity')||Object.hasOwn(v,'work_category');
 if(supplied&&!ready)throw fail(503,'Work classification unavailable');
 const value={activity:Object.hasOwn(v,'activity')?v.activity:old?.activity??null,work_category:Object.hasOwn(v,'work_category')?v.work_category:old?.work_category??null};
 if(r.kind!=='actual'&&(value.activity!==null||value.work_category!==null))throw bad();
 if(old&&r.person_id!==actor&&(value.activity!==(old.activity??null)||value.work_category!==(old.work_category??null)))throw conflict();
 if(value.work_category==='overhead'){
  if(!value.activity)throw bad();
  if(!['returned','void'].includes(v.state)){
   const row=await one(c,'SELECT billable FROM dice_project_execution.project_intake_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[r.project_id]);
   if(row?.billable!==false)throw fail(422,'Overhead requires an explicitly non-billable project')
  }
 }
 return value
}
const positive=v=>{if(!Number.isInteger(v)||v<1||v>1440)throw bad();return v};
async function access(c,actor,project,write=false){
 const p=await accessV4(c,actor,project,{write});
 if(!['1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes((await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',')))throw fail(503,'People and time unavailable');
 return p
}
async function active(c,p,id){if(!await one(c,'SELECT 1 FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND m.user_id=$2 AND e.enabled=1',[p,id]))throw missing()}
async function root(c,p,id){const r=await one(c,'SELECT '+cols+' FROM dice_project_execution.work_records WHERE project_id=$1 AND id=$2',[p,id]);if(!r)throw missing();return r}
async function latest(c,p,id,ready=false){const r=await one(c,'SELECT '+selectVersion(ready)+' FROM dice_project_execution.work_versions WHERE project_id=$1 AND record_id=$2 ORDER BY revision DESC LIMIT 1',[p,id]);if(!r)throw fail(503,'Work history unavailable');return r}
const canRead=(p,actor,r,v)=>r.person_id===actor||(p.role==='manager'&&(r.kind==='allocation'||!['draft','void'].includes(v.state)));
async function checkTotal(c,r,v){
 if(r.kind!=='actual'||v.state==='void')return;
 // Cross-project own total is checked only as an input bound, never returned.
 // Serializable retries prevent concurrent inserts from exceeding a day.
 const other=await one(c,"SELECT COALESCE(sum(v.minutes),0)::int AS total FROM dice_project_execution.work_records r JOIN LATERAL (SELECT minutes,state FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.person_id=$1 AND r.work_date=$2 AND r.kind='actual' AND r.id<>$3 AND v.state<>'void'",[r.person_id,r.work_date,r.id]);
 if(other.total+v.minutes>1440)throw fail(422,'Actual work exceeds daily input bound')
}
async function append(c,r,actor,rev,v,op,hash,ready=false,metadata={}){
 await checkTotal(c,r,v);
 const saved=await one(c,'INSERT INTO dice_project_execution.work_versions(project_id,record_id,revision,minutes,state,note,reason,actor_id,operation_id,request_hash'+(ready?',activity,work_category':'')+') VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10'+(ready?',$11,$12':'')+') RETURNING '+selectVersion(ready),[r.project_id,r.id,rev,v.minutes,v.state,v.note,v.reason,actor,op,hash,...(ready?[metadata.activity??null,metadata.work_category??null]:[])]);
 // Draft data and changes are private; no project-wide stream for timesheets.
 const audience=['draft','void'].includes(v.state)?[r.person_id]:[r.person_id,...(await c.query("SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1 AND role='manager'",[r.project_id])).rows.map(x=>x.user_id)];
 await invalidate(c,r.project_id,audience);return dto(r,saved)
}
async function receipt(c,actor,p,op,hash,ready=false){
 const v=await one(c,'SELECT record_id,project_id,request_hash,'+selectVersion(ready)+' FROM dice_project_execution.work_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(!v)return null;if(v.project_id!==p||v.request_hash!==hash)throw conflict();return {r:await root(c,p,v.record_id),v}
}
function changePolicy(p,actor,r,old,v){
 if(r.kind==='allocation'){
  if(p.role!=='manager')throw denied();
  if(!['planned','cancelled'].includes(v.state))throw bad();return
 }
 const self=r.person_id===actor;
 if(self){
  if(!['draft','returned'].includes(old.state)||!['draft','submitted','void'].includes(v.state))throw denied();
 }else{
  if(p.role!=='manager'||!['submitted','approved'].includes(old.state)||!['approved','returned'].includes(v.state)||old.state==='approved'&&v.state==='approved')throw denied();
  if(v.minutes!==old.minutes||v.note!==old.note)throw conflict()
 }
}
export function createExecutionPeople(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  roster:(actor,project)=>tx(async c=>{
   const p=await access(c,actor,project);if(p.role!=='manager')throw denied();
   const {rows}=await c.query('SELECT u.id,u.name FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id JOIN public.users u ON u.id=m.user_id WHERE m.project_id=$1 AND e.enabled=1 ORDER BY u.name,u.id LIMIT 202',[p.id]);
   if(rows.length>201)throw fail(422,'Roster exceeds initial bounds');return {items:rows}
  }),
  create:async(actor,project,raw,operation)=>{
   const metadata=optionalActivity(raw,['phase_id','person_id','work_date','kind','minutes','note','reason']);
   const v={phase_id:uuid(raw.phase_id),person_id:str(raw.person_id,200),work_date:date(raw.work_date),kind:raw.kind,minutes:positive(raw.minutes),note:str(raw.note,500,true),reason:str(raw.reason,500),...metadata},op=uuid(operation);
   if(!v.work_date||!['allocation','actual'].includes(v.kind)||v.additional_activity&&(v.kind!=='actual'||!v.activity))throw bad();
   return write(async c=>{
    const p=await access(c,actor,project,true);
    if(v.kind==='allocation'?p.role!=='manager':v.person_id!==actor)throw denied();
    await active(c,p.id,v.person_id);
    if(!await one(c,'SELECT 1 FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p.id,v.phase_id]))throw missing();
    const ready=await activityReady(c),hash=digest({project:p.id,input:v}),old=await receipt(c,actor,p.id,op,hash,ready);
    if(old){if(!canRead(p,actor,old.r,old.v))throw denied();return dto(old.r,old.v)}
    if(v.additional_activity&&!await one(c,"SELECT 1 FROM pg_attribute WHERE attrelid='dice_project_execution.work_records'::regclass AND attname='activity_slot' AND NOT attisdropped"))throw fail(503,'Multiple activities unavailable');
    const r=await one(c,'INSERT INTO dice_project_execution.work_records(project_id,phase_id,person_id,work_date,kind,created_by'+(v.additional_activity?',activity_slot':'')+') VALUES($1,$2,$3,$4,$5,$6'+(v.additional_activity?',$7':'')+') RETURNING '+cols,[p.id,v.phase_id,v.person_id,v.work_date,v.kind,actor,...(v.additional_activity?[op]:[])]);
    const initial={...v,state:v.kind==='allocation'?'planned':'draft'};return append(c,r,actor,1,initial,op,hash,ready,await validateActivity(c,r,initial,null,actor,ready))
   })
  },
  update:async(actor,project,id,raw,operation)=>{
   const metadata=optionalActivity(raw,['expected_revision','minutes','note','state','reason']);
   const v={expected_revision:ver(raw.expected_revision),minutes:positive(raw.minutes),note:str(raw.note,500,true),state:raw.state,reason:str(raw.reason,500),...metadata},op=uuid(operation),record=uuid(id);
   return write(async c=>{
    const p=await access(c,actor,project,true),ready=await activityReady(c),r=await root(c,p.id,record),old=await latest(c,p.id,record,ready);
    if(!canRead(p,actor,r,old))throw missing();
    const hash=digest({project:p.id,record,input:v}),prior=await receipt(c,actor,p.id,op,hash,ready);
    if(prior){
     // Reauthorize role and current visibility even for historical receipts.
     if(!canRead(p,actor,prior.r,old)||(r.kind==='allocation'&&p.role!=='manager')||(r.kind==='actual'&&r.person_id!==actor&&p.role!=='manager'))throw denied();
     return dto(prior.r,prior.v)
    }
    if(Number(old.revision)!==v.expected_revision)throw conflict();
    await active(c,p.id,r.person_id);changePolicy(p,actor,r,old,v);
    return append(c,r,actor,v.expected_revision+1,v,op,hash,ready,await validateActivity(c,r,v,old,actor,ready))
   })
  },
  move:async(actor,project,id,raw,operation)=>{
   exact(raw,['expected_revision','work_date','reason']);const rev=ver(raw.expected_revision),day=date(raw.work_date),why=str(raw.reason,500),op=uuid(operation),record=uuid(id);
   if(!day)throw bad();
   const hex=createHash('sha256').update('dice-allocation-move-target/'+op).digest('hex').slice(0,32),targetOp=hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-a'+hex.slice(17,20)+'-'+hex.slice(20);
   return write(async c=>{
    const p=await access(c,actor,project,true);if(p.role!=='manager')throw denied();
    const r=await root(c,p.id,record),ready=await activityReady(c),old=await latest(c,p.id,record,ready);
    if(r.kind!=='allocation'||r.work_date===day)throw bad();await active(c,p.id,r.person_id);
    const hash=digest({project:p.id,record,day,rev,why,kind:'move'}),prior=await receipt(c,actor,p.id,op,hash,ready);
    if(prior){const target=await receipt(c,actor,p.id,targetOp,hash,ready);if(!target)throw conflict();return {source:dto(prior.r,prior.v),target:dto(target.r,target.v)}}
    if(old.state!=='planned'||Number(old.revision)!==rev)throw conflict();
    const phase=await one(c,"SELECT state,forecast_start::text,forecast_finish::text FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2",[p.id,r.phase_id]);
    if(!phase||!['planned','active'].includes(phase.state)||phase.forecast_start&&day<phase.forecast_start||phase.forecast_finish&&day>phase.forecast_finish)throw fail(422,'Target outside eligible phase dates');
    let dst=await one(c,'SELECT '+cols+' FROM dice_project_execution.work_records WHERE project_id=$1 AND phase_id=$2 AND person_id=$3 AND work_date=$4 AND kind=\'allocation\'',[p.id,r.phase_id,r.person_id,day]),dstRev=0;
    if(dst){const prior=await latest(c,p.id,dst.id,ready);if(prior.state!=='cancelled')throw conflict();dstRev=Number(prior.revision)}
    else dst=await one(c,"INSERT INTO dice_project_execution.work_records(project_id,phase_id,person_id,work_date,kind,created_by) VALUES($1,$2,$3,$4,'allocation',$5) RETURNING "+cols,[p.id,r.phase_id,r.person_id,day,actor]);
    const source=await append(c,r,actor,rev+1,{minutes:old.minutes,note:old.note,state:'cancelled',reason:why},op,hash,ready);
    const target=await append(c,dst,actor,dstRev+1,{minutes:old.minutes,note:old.note,state:'planned',reason:why},targetOp,hash,ready);
    return {source,target}
   })
  },
  list:(actor,project,opts={})=>tx(async c=>{
   const p=await access(c,actor,project),{limit,after}=page(opts),start=date(opts.startDate),end=date(opts.endDateExclusive);
   if(!start||!end||end<=start||(Date.parse(end)-Date.parse(start))/86400000>31)throw bad();
   const ready=await activityReady(c);const {rows}=await c.query("SELECT r.id,r.project_id,r.phase_id,r.person_id,r.work_date::text AS work_date,r.kind,r.created_by,v.revision,v.minutes,v.state,v.note,v.reason,v.actor_id,v.recorded_at"+(ready?',v.activity,v.work_category':'')+" FROM dice_project_execution.work_records r JOIN LATERAL (SELECT "+selectVersion(ready)+" FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.project_id=$1 AND r.work_date>=$2 AND r.work_date<$3 AND ($4::uuid IS NULL OR r.id>$4) AND (r.person_id=$5 OR ($6::boolean AND (r.kind='allocation' OR v.state NOT IN ('draft','void')))) ORDER BY r.id LIMIT $7",[p.id,start,end,after,actor,p.role==='manager',limit+1]);
   const items=rows.slice(0,limit).map(r=>dto(r,r));return {items,next_cursor:rows.length>limit?items[limit-1].id:null,scope:p.role==='manager'?'manager_visible':'own',basis:'explicit_minutes_no_capacity_or_finance'}
  }),
  history:(actor,project,id,{limit=20,before=null}={})=>tx(async c=>{
   const p=await access(c,actor,project),ready=await activityReady(c),r=await root(c,p.id,uuid(id)),v=await latest(c,p.id,r.id,ready);
   if(!canRead(p,actor,r,v))throw missing();if(!Number.isInteger(limit)||limit<1||limit>50)throw bad();if(before!==null)ver(before);
   const {rows}=await c.query("SELECT "+selectVersion(ready)+" FROM dice_project_execution.work_versions WHERE project_id=$1 AND record_id=$2 AND ($3::bigint IS NULL OR revision<$3) AND ($4::boolean OR state NOT IN ('draft','void')) ORDER BY revision DESC LIMIT $5",[p.id,r.id,before,r.person_id===actor||r.kind==='allocation',limit+1]);
   const items=rows.slice(0,limit).map(v=>dto(r,v));return {items,next_cursor:rows.length>limit?String(items[limit-1].revision):null}
  })
 })
}
export async function executionPeopleRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(people|work-records)(?:\/([^/]+))?(?:\/(history|move))?$/);if(!m)throw missing();
 const [,p,kind,id,h]=m;
 if(kind==='people'&&!id&&method==='GET')return service.roster(actor,p);
 if(kind==='work-records'){
  if(!id&&method==='GET')return service.list(actor,p,{...readLimit(url.searchParams),startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive')});
  if(!id&&method==='POST')return service.create(actor,p,await body(),operationId);
  if(id&&!h&&method==='PATCH')return service.update(actor,p,id,await body(),operationId);
  if(id&&h==='move'&&method==='POST')return service.move(actor,p,id,await body(),operationId);
  if(id&&h==='history'&&method==='GET'){const {limit}=readLimit(url.searchParams),b=url.searchParams.get('before');if(b!==null&&!/^[1-9][0-9]*$/.test(b))throw bad();return service.history(actor,p,id,{limit,before:b===null?null:ver(Number(b))})}
 }throw missing()
}
