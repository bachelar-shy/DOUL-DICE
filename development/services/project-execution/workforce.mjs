// Cross-project workload aggregate. Separate explicit per-person planner grant;
// no implicit manager/admin permission, no hidden project metadata.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV8} from './v8-common.mjs';
import {actorId,uuid,ver,date,exact,digest,bad,missing,conflict,denied,one,writeConflict,fail} from './v4-common.mjs';
import {bumpProjectUsers} from '../projects/registry.mjs';
import {weeklyUtilization} from './management-math.mjs';
const cols='person_id,work_date::text AS work_date,revision,capacity_minutes,leave_minutes,recorded_at';
const dto=r=>({...r,revision:Number(r.revision),recorded_at:new Date(r.recorded_at).toISOString()});
const bounded=v=>v===null||Number.isInteger(v)&&v>=0&&v<=1440;
const daysFrom=start=>Array.from({length:7},(_,i)=>{const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+i);return date(d.toISOString().slice(0,10))});
export function createExecutionWorkforce(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  save:async(actor,project,raw,operation)=>{
   exact(raw,['work_date','expected_revision','capacity_minutes','leave_minutes']);
   const d=date(raw.work_date),rev=ver(raw.expected_revision,0),cap=raw.capacity_minutes,leave=raw.leave_minutes,op=uuid(operation);
   if(!d||!bounded(cap)||!bounded(leave)||leave!==null&&(cap===null||leave>cap))throw bad();
   return writeConflict(tx,async c=>{
    await accessV8(c,actor,project,{write:true});
    const hash=digest({actor,project,day:d,rev,cap,leave}),old=await one(c,'SELECT '+cols+',request_hash FROM dice_project_execution.workforce_day_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.request_hash!==hash)throw conflict();const {request_hash,...v}=old;return dto(v)}
    const current=await one(c,'SELECT revision FROM dice_project_execution.workforce_day_versions WHERE person_id=$1 AND work_date=$2 ORDER BY revision DESC LIMIT 1',[actor,d]);
    if(Number(current?.revision??0)!==rev)throw conflict();
    const row=await one(c,'INSERT INTO dice_project_execution.workforce_day_versions(person_id,work_date,revision,capacity_minutes,leave_minutes,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$1,$6,$7) RETURNING '+cols,[actor,d,rev+1,cap,leave,op,hash]);
    await bumpProjectUsers(c,[actor]);return dto(row)
   })
  },
  weekly:(actor,project,start,scope='own')=>tx(async c=>{
   await accessV8(c,actor,project);if(!['own','granted'].includes(scope))throw bad();start=date(start);if(!start)throw bad();
   const days=daysFrom(start),end=days.at(-1),roster=(await c.query("SELECT u.id,u.name FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id AND e.enabled=1 WHERE u.id=$1 OR ($2='granted' AND EXISTS(SELECT 1 FROM dice_project_execution.workforce_grants g WHERE g.planner_id=$1 AND g.person_id=u.id)) ORDER BY u.name,u.id LIMIT 202",[actor,scope])).rows;
   if(roster.length>201)throw fail(422,'Workforce scope exceeds initial bound');
   if(scope==='granted'&&roster.length===1)throw denied();
   const ids=roster.map(r=>r.id);
   const versions=(await c.query('SELECT DISTINCT ON(person_id,work_date) person_id,work_date::text AS work_date,revision,capacity_minutes,leave_minutes FROM dice_project_execution.workforce_day_versions WHERE person_id=ANY($1::text[]) AND work_date BETWEEN $2 AND $3 ORDER BY person_id,work_date,revision DESC',[ids,start,end])).rows;
   // All *active* project allocations for these explicitly authorized people.
   // Project names and work records are returned only for the requesting actor.
   const {rows}=await c.query("SELECT r.person_id,r.work_date::text AS work_date,r.project_id,p.code,p.name,sum(v.minutes)::int AS minutes FROM dice_project_execution.work_records r JOIN dice_tasks.projects p ON p.id=r.project_id AND p.archived_at IS NULL JOIN dice_tasks.project_members m ON m.project_id=r.project_id AND m.user_id=r.person_id JOIN LATERAL(SELECT minutes,state FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.person_id=ANY($1::text[]) AND r.work_date BETWEEN $2 AND $3 AND r.kind='allocation' AND v.state='planned' GROUP BY r.person_id,r.work_date,r.project_id,p.code,p.name",[ids,start,end]);
   const actual=(await c.query("SELECT r.person_id,r.work_date::text AS work_date,sum(v.minutes)::int AS minutes FROM dice_project_execution.work_records r JOIN dice_tasks.projects p ON p.id=r.project_id AND p.archived_at IS NULL JOIN dice_tasks.project_members m ON m.project_id=r.project_id AND m.user_id=r.person_id JOIN LATERAL(SELECT minutes,state FROM dice_project_execution.work_versions w WHERE w.project_id=r.project_id AND w.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.person_id=ANY($1::text[]) AND r.work_date BETWEEN $2 AND $3 AND r.kind='actual' AND v.state='approved' GROUP BY r.person_id,r.work_date",[ids,start,end])).rows;
   return {scope,start_date:start,basis:'self_declared_capacity_and_active_project_allocations',leave_status:'declared_not_hr_approved',items:roster.map(person=>{const daily=days.map(day=>{
    const v=versions.find(r=>r.person_id===person.id&&r.work_date===day),allocations=rows.filter(r=>r.person_id===person.id&&r.work_date===day);
    const cap=v?.capacity_minutes??null,leave=v?.leave_minutes??null,available=cap===null||leave===null?null:cap-leave,planned=allocations.length?allocations.reduce((n,r)=>n+r.minutes,0):null;
    return {date:day,revision:Number(v?.revision??0),capacity_minutes:cap,leave_minutes:leave,available_minutes:available,planned_minutes:planned,multiple_projects:allocations.length>1,approved_minutes:actual.find(r=>r.person_id===person.id&&r.work_date===day)?.minutes??0,excess_minutes:available===null||planned===null?null:Math.max(0,planned-available),...(person.id===actor?{own_allocations:allocations.map(({project_id,code,name,minutes})=>({project_id,code,name,minutes}))}:{})}
   });return {person_id:person.id,name:person.name,days:daily,utilization:weeklyUtilization(daily)}})}
  })
 })
}
export async function executionWorkforceRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/workforce$/);if(!m)throw missing();
 if(method==='GET')return service.weekly(actor,m[1],url.searchParams.get('startDate'),url.searchParams.get('scope')??'own');
 if(method==='POST')return service.save(actor,m[1],await body(),operationId);
 throw missing()
}
