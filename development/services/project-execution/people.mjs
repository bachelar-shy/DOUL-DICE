// Explicit per-person/day/phase plans and self-entered work. No financial or attendance inference.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV4,uuid,actorId,ver,str,date,exact,digest,invalidate,bad,missing,conflict,denied,fail,one,page,readLimit,writeConflict} from './v4-common.mjs';
const cols='id,project_id,phase_id,person_id,work_date::text AS work_date,kind,created_by';
const versionCols='revision,minutes,state,note,reason,actor_id,recorded_at';
const addDays=(iso,n)=>{const d=new Date(iso+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const derivedCopyOp=(op,i)=>{if(i===0)return op;const hex=createHash('sha256').update('dice-allocation-copy-week/'+op+'/'+i).digest('hex').slice(0,32);return hex.slice(0,8)+'-'+hex.slice(8,12)+'-4'+hex.slice(13,16)+'-a'+hex.slice(17,20)+'-'+hex.slice(20)};
export function planCopyWeekTargets(sourceWeekStart,targetWeekStarts,sources,phase){
 const sourceWeek=date(sourceWeekStart);
 if(!sourceWeek||!Array.isArray(targetWeekStarts)||targetWeekStarts.length<1||targetWeekStarts.length>12)throw bad();
 const weeks=targetWeekStarts.map(w=>{const v=date(w);if(!v)throw bad();return v});
 if(new Set(weeks).size!==weeks.length)throw bad();
 weeks.sort();
 const sourceMs=Date.parse(sourceWeek+'T00:00:00Z');
 for(const w of weeks){
  const diffDays=(Date.parse(w+'T00:00:00Z')-sourceMs)/86400000;
  if(!Number.isInteger(diffDays)||diffDays<7||diffDays%7!==0||diffDays>52*7)throw bad();
 }
 if(!phase||!['planned','active'].includes(phase.state))throw fail(422,'Phase is not eligible for planned allocations');
 const ordered=[...sources].sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.id.localeCompare(b.id));
 const planned=[];
 for(const tw of weeks){
  for(const src of ordered){
   const offset=(Date.parse(src.work_date+'T00:00:00Z')-sourceMs)/86400000;
   if(!Number.isInteger(offset)||offset<0||offset>6)throw conflict();
   const targetDate=date(addDays(tw,offset));
   if(!targetDate)throw bad();
   if(phase.forecast_start&&targetDate<phase.forecast_start||phase.forecast_finish&&targetDate>phase.forecast_finish)throw fail(422,'Target outside eligible phase dates');
   planned.push({source:src,target_week_start:tw,work_date:targetDate,minutes:src.minutes,note:src.note})
  }
 }
 return {source_week_start:sourceWeek,target_week_starts:weeks,planned}
}
const dto=(r,v)=>({...(Object.hasOwn(v,'activity_billable')?{activity_billable:v.activity_billable,exclude_leave:v.exclude_leave}:{}),...(Object.hasOwn(v,'activity')?{activity:v.activity,work_category:v.work_category}:{}),id:r.id,project_id:r.project_id,phase_id:r.phase_id,person_id:r.person_id,work_date:r.work_date,kind:r.kind,revision:ver(Number(v.revision)),minutes:v.minutes,state:v.state,note:v.note,reason:v.reason,actor_id:v.actor_id,recorded_at:new Date(v.recorded_at).toISOString()});
// Older schemas may have neither activity metadata nor the optional flags.
const activityReady=async c=>{
 const {base,flags}=await one(c,`SELECT
  count(*) FILTER (WHERE attname IN ('activity','work_category')) AS base,
  count(*) FILTER (WHERE attname IN ('activity_billable','exclude_leave')) AS flags
  FROM pg_attribute WHERE attrelid=to_regclass('dice_project_execution.work_versions') AND NOT attisdropped`);
 if(Number(flags)===1)throw fail(503,'Incomplete classification schema');
 return Number(base)===2?(Number(flags)===2?2:1):0;
};
const selectVersion=ready=>versionCols+(ready?',activity,work_category':'')+(ready===2?',activity_billable,exclude_leave':'');
const flags=['activity_billable','exclude_leave'];
function optionalActivity(raw,keys){
 const extra=['activity','work_category',...flags,...(keys.includes('phase_id')?['additional_activity']:[])].filter(k=>Object.hasOwn(raw??{},k));exact(raw,[...keys,...extra]);
 const out={};
 for(const k of flags)if(extra.includes(k)){
  if(raw[k]!==null&&typeof raw[k]!=='boolean')throw bad();
  out[k]=raw[k];
 }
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
 // Only the author may classify drafts. Approvals and returns copy the submitted flags.
 const changed=value.activity!==(old?.activity??null)||value.work_category!==(old?.work_category??null);
 for(const k of flags){
  if(Object.hasOwn(v,k)&&ready!==2)throw fail(503,'Activity settings unavailable');
  value[k]=Object.hasOwn(v,k)?v[k]:changed?null:old?.[k]??null;
  if(old&&r.person_id!==actor&&value[k]!==old[k]&&ready===2)throw conflict();
  if(value[k]!==null&&(!value.activity||r.kind!=='actual'||(k==='exclude_leave')!==(value.work_category==='overhead')))throw bad();
 }
 if(value.activity_billable===true&&!['returned','void'].includes(v.state)){
  const intake=await one(c,'SELECT billable FROM dice_project_execution.project_intake_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[r.project_id]);
  if(intake?.billable!==true)throw fail(422,'Chargeable activity requires a billable project');
 }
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
 const saved=await one(c,'INSERT INTO dice_project_execution.work_versions(project_id,record_id,revision,minutes,state,note,reason,actor_id,operation_id,request_hash'+(ready?',activity,work_category':'')+(ready===2?',activity_billable,exclude_leave':'')+') VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10'+(ready?',$11,$12':'')+(ready===2?',$13,$14':'')+') RETURNING '+selectVersion(ready),[r.project_id,r.id,rev,v.minutes,v.state,v.note,v.reason,actor,op,hash,...(ready?[metadata.activity??null,metadata.work_category??null]:[]),...(ready===2?[metadata.activity_billable??null,metadata.exclude_leave??null]:[])]);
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
  copyWeek:async(actor,project,raw,operation)=>{
   exact(raw,['phase_id','person_id','source_week_start','target_week_starts','expected_sources','reason']);
   const phaseId=uuid(raw.phase_id),personId=str(raw.person_id,200),sourceWeek=date(raw.source_week_start),why=str(raw.reason,500),op=uuid(operation);
   if(!sourceWeek||!Array.isArray(raw.target_week_starts)||raw.target_week_starts.length<1||raw.target_week_starts.length>12)throw bad();
   const targetWeeks=raw.target_week_starts.map(w=>{const v=date(w);if(!v)throw bad();return v});
   if(new Set(targetWeeks).size!==targetWeeks.length)throw bad();
   targetWeeks.sort();
   const sourceMs=Date.parse(sourceWeek+'T00:00:00Z');
   for(const w of targetWeeks){
    const diffDays=(Date.parse(w+'T00:00:00Z')-sourceMs)/86400000;
    if(!Number.isInteger(diffDays)||diffDays<7||diffDays%7!==0||diffDays>52*7)throw bad();
   }
   if(!Array.isArray(raw.expected_sources)||raw.expected_sources.length<1||raw.expected_sources.length>7)throw bad();
   const expectedSources=raw.expected_sources.map(item=>{exact(item,['id','expected_revision']);return {id:uuid(item.id),expected_revision:ver(item.expected_revision)}});
   if(new Set(expectedSources.map(x=>x.id)).size!==expectedSources.length)throw bad();
   expectedSources.sort((a,b)=>a.id.localeCompare(b.id));
   const sourceEnd=date(addDays(sourceWeek,7));if(!sourceEnd)throw bad();
   return write(async c=>{
    const p=await access(c,actor,project,true);if(p.role!=='manager')throw denied();
    await active(c,p.id,personId);
    const ready=await activityReady(c);
    const hash=digest({kind:'copy_week',project:p.id,phase_id:phaseId,person_id:personId,source_week_start:sourceWeek,target_week_starts:targetWeeks,expected_sources:expectedSources,reason:why});
    const totalCount=expectedSources.length*targetWeeks.length;
    const firstReceipt=await receipt(c,actor,p.id,op,hash,ready);
    if(firstReceipt){
     const replayed=[dto(firstReceipt.r,firstReceipt.v)];
     for(let i=1;i<totalCount;i++){
      const item=await receipt(c,actor,p.id,derivedCopyOp(op,i),hash,ready);
      if(!item)throw conflict();
      replayed.push(dto(item.r,item.v));
     }
     return {phase_id:phaseId,person_id:personId,source_week_start:sourceWeek,target_week_starts:targetWeeks,targets:replayed}
    }
    const phase=await one(c,'SELECT id,state,forecast_start::text,forecast_finish::text FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2',[p.id,phaseId]);
    if(!phase)throw missing();
    const {rows:liveSources}=await c.query("SELECT r.id,r.project_id,r.phase_id,r.person_id,r.work_date::text AS work_date,r.kind,r.created_by,v.revision,v.minutes,v.state,v.note,v.reason,v.actor_id,v.recorded_at FROM dice_project_execution.work_records r JOIN LATERAL (SELECT "+versionCols+" FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.project_id=$1 AND r.phase_id=$2 AND r.person_id=$3 AND r.kind='allocation' AND r.work_date>=$4 AND r.work_date<$5 AND v.state='planned' ORDER BY r.work_date,r.id",[p.id,phaseId,personId,sourceWeek,sourceEnd]);
    if(liveSources.length!==expectedSources.length)throw conflict();
    const liveById=new Map(liveSources.map(s=>[s.id,s]));
    for(const exp of expectedSources){
     const live=liveById.get(exp.id);
     if(!live||Number(live.revision)!==exp.expected_revision)throw conflict();
    }
    const {planned}=planCopyWeekTargets(sourceWeek,targetWeeks,liveSources,phase);
    const resolvedTargets=[];
    for(const item of planned){
     const dst=await one(c,"SELECT "+cols+" FROM dice_project_execution.work_records WHERE project_id=$1 AND phase_id=$2 AND person_id=$3 AND work_date=$4 AND kind='allocation'",[p.id,phaseId,personId,item.work_date]);
     let dstRev=0;
     if(dst){
      const prior=await latest(c,p.id,dst.id,ready);
      if(prior.state!=='cancelled')throw conflict();
      dstRev=Number(prior.revision);
     }
     resolvedTargets.push({...item,dst,dstRev});
    }
    const targets=[];
    for(let i=0;i<resolvedTargets.length;i++){
     const item=resolvedTargets[i];
     const dst=item.dst??await one(c,"INSERT INTO dice_project_execution.work_records(project_id,phase_id,person_id,work_date,kind,created_by) VALUES($1,$2,$3,$4,'allocation',$5) RETURNING "+cols,[p.id,phaseId,personId,item.work_date,actor]);
     const saved=await one(c,'INSERT INTO dice_project_execution.work_versions(project_id,record_id,revision,minutes,state,note,reason,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+selectVersion(ready),[p.id,dst.id,item.dstRev+1,item.minutes,'planned',item.note,why,actor,derivedCopyOp(op,i),hash]);
     targets.push(dto(dst,saved));
    }
    const audience=[personId,...(await c.query("SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1 AND role='manager'",[p.id])).rows.map(x=>x.user_id)];
    await invalidate(c,p.id,audience);
    return {phase_id:phaseId,person_id:personId,source_week_start:sourceWeek,target_week_starts:targetWeeks,targets}
   })
  },
  list:(actor,project,opts={})=>tx(async c=>{
   const p=await access(c,actor,project),{limit,after}=page(opts),start=date(opts.startDate),end=date(opts.endDateExclusive);
   if(!start||!end||end<=start||(Date.parse(end)-Date.parse(start))/86400000>31)throw bad();
   const ready=await activityReady(c);const {rows}=await c.query("SELECT r.id,r.project_id,r.phase_id,r.person_id,r.work_date::text AS work_date,r.kind,r.created_by,v.revision,v.minutes,v.state,v.note,v.reason,v.actor_id,v.recorded_at"+(ready?',v.activity,v.work_category':'')+(ready===2?',v.activity_billable,v.exclude_leave':'')+" FROM dice_project_execution.work_records r JOIN LATERAL (SELECT "+selectVersion(ready)+" FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.project_id=$1 AND r.work_date>=$2 AND r.work_date<$3 AND ($4::uuid IS NULL OR r.id>$4) AND (r.person_id=$5 OR ($6::boolean AND (r.kind='allocation' OR v.state NOT IN ('draft','void')))) ORDER BY r.id LIMIT $7",[p.id,start,end,after,actor,p.role==='manager',limit+1]);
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
  if(id&&!h&&method==='POST'&&id==='copy-week')return service.copyWeek(actor,p,await body(),operationId);
  if(id&&!h&&method==='PATCH')return service.update(actor,p,id,await body(),operationId);
  if(id&&h==='move'&&method==='POST')return service.move(actor,p,id,await body(),operationId);
  if(id&&h==='history'&&method==='GET'){const {limit}=readLimit(url.searchParams),b=url.searchParams.get('before');if(b!==null&&!/^[1-9][0-9]*$/.test(b))throw bad();return service.history(actor,p,id,{limit,before:b===null?null:ver(Number(b))})}
 }throw missing()
}
