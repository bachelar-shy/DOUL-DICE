// Read models from K-owned project-visible metadata only.
// No hidden source totals, utilization, attendance or contractual progress.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV6} from './configuration.mjs';
import {actorId,date,bad,missing,one,fail} from './v4-common.mjs';
const groups=(rows,keys)=>Object.fromEntries(keys.map(k=>[k,Number(rows.find(x=>x.state===k)?.n??0)]));
const byState=async(c,table,p)=> (await c.query('SELECT state,count(*)::int AS n FROM dice_project_execution.'+table+' WHERE project_id=$1 GROUP BY state',[p])).rows;
export function createExecutionOverview(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  summary:(actor,project,asOf)=>tx(async c=>{
   const p=await accessV6(c,actor,project),day=date(asOf);if(!day)throw bad();
   const phase=groups(await byState(c,'phases',p.id),['planned','active','on_hold','complete']);
   const nodes=groups(await byState(c,'plan_nodes',p.id),['planned','active','on_hold','complete']);
   const milestones=await one(c,"SELECT count(*) FILTER(WHERE forecast_finish<$2::date AND state<>'complete')::int AS past_forecast,count(*) FILTER(WHERE forecast_finish IS NULL)::int AS undated FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND kind='milestone'",[p.id,day]);
   const deliverables=groups((await c.query("SELECT CASE WHEN r.id IS NULL THEN 'not_registered' WHEN q.id IS NULL THEN 'pending' ELSE q.outcome END AS state,count(*)::int AS n FROM dice_project_execution.deliverables d LEFT JOIN LATERAL(SELECT id FROM dice_project_execution.deliverable_revisions r WHERE r.project_id=d.project_id AND r.deliverable_id=d.id ORDER BY revision_no DESC LIMIT 1) r ON true LEFT JOIN LATERAL(SELECT id,outcome FROM dice_project_execution.deliverable_reviews q WHERE q.project_id=d.project_id AND q.revision_id=r.id ORDER BY decision_no DESC LIMIT 1) q ON true WHERE d.project_id=$1 GROUP BY 1",[p.id])).rows,['not_registered','pending','pass','rework','reject']);
   const issueRows=(await c.query("SELECT v.state,count(*)::int AS n,count(*) FILTER(WHERE v.due_date<$2::date AND v.state NOT IN ('verified','cancelled'))::int AS past_due FROM dice_project_execution.issues i JOIN LATERAL(SELECT state,due_date FROM dice_project_execution.issue_versions v WHERE v.project_id=i.project_id AND v.issue_id=i.id ORDER BY revision DESC LIMIT 1) v ON true WHERE i.project_id=$1 GROUP BY v.state",[p.id,day])).rows;
   const baseline=await one(c,'SELECT max(version)::text AS version FROM dice_project_execution.plan_baselines WHERE project_id=$1',[p.id]);
   return {project_id:p.id,as_of:day,basis:'project_operational_records_only',phases:phase,plan_nodes:nodes,milestones,deliverables,issues:groups(issueRows,['open','in_progress','resolved','verified','cancelled']),issues_past_due:issueRows.reduce((n,r)=>n+r.past_due,0),latest_baseline_version:baseline.version===null?null:Number(baseline.version),external_release_status:'unavailable',financial_status:'unavailable',native_source_status:'not_included'}
  }),
  weekly:(actor,project,startDate)=>tx(async c=>{
   const p=await accessV6(c,actor,project),start=date(startDate);if(!start)throw bad();
   const d=new Date(start+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+7);const end=d.toISOString().slice(0,10);date(end);
   // Active project roster only; historical work for inactive people remains in
   // the existing work-record history endpoint, not silently in this planner.
   const roster=(await c.query("SELECT u.id,u.name FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id AND e.enabled=1 JOIN public.users u ON u.id=m.user_id WHERE m.project_id=$1 AND ($2::boolean OR m.user_id=$3) ORDER BY u.name,u.id LIMIT 202",[p.id,p.role==='manager',actor])).rows;
   if(roster.length>201)throw fail(422,'Weekly roster exceeds bounds');
   const {rows}=await c.query("SELECT r.person_id,r.work_date::text AS work_date,sum(v.minutes) FILTER(WHERE r.kind='allocation' AND v.state='planned')::int AS planned_minutes,sum(v.minutes) FILTER(WHERE r.kind='actual' AND v.state='approved')::int AS approved_minutes,sum(v.minutes) FILTER(WHERE r.kind='actual' AND v.state='submitted')::int AS submitted_minutes FROM dice_project_execution.work_records r JOIN LATERAL(SELECT minutes,state FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.project_id=$1 AND r.person_id=ANY($2::text[]) AND r.work_date>=$3::date AND r.work_date<$4::date AND (r.kind='allocation' AND v.state='planned' OR r.kind='actual' AND v.state IN ('approved','submitted')) GROUP BY r.person_id,r.work_date",[p.id,roster.map(x=>x.id),start,end]);
   const values=new Map(rows.map(r=>[JSON.stringify([r.person_id,r.work_date]),r]));
   const days=Array.from({length:7},(_,i)=>{const x=new Date(start+'T00:00:00Z');x.setUTCDate(x.getUTCDate()+i);return x.toISOString().slice(0,10)});
   const ready=(await one(c,"SELECT to_regclass('dice_project_execution.availability_versions') IS NOT NULL AS ready")).ready;
   const avail=ready?(await c.query('SELECT DISTINCT ON(person_id,work_date) person_id,work_date::text AS work_date,available_minutes,revision FROM dice_project_execution.availability_versions WHERE project_id=$1 AND person_id=ANY($2::text[]) AND work_date>=$3::date AND work_date<$4::date ORDER BY person_id,work_date,revision DESC',[p.id,roster.map(x=>x.id),start,end])).rows:[];
   const availability=new Map(avail.map(r=>[JSON.stringify([r.person_id,r.work_date]),r]));
   const items=roster.map(person=>({person_id:person.id,name:person.name,days:days.map(day=>{
    const r=values.get(JSON.stringify([person.id,day]));
    const a=availability.get(JSON.stringify([person.id,day]));
    return {date:day,planned_minutes:r?.planned_minutes??null,approved_minutes:r?.approved_minutes??null,submitted_minutes:r?.submitted_minutes??null,available_minutes:a?.available_minutes??null,...(ready?{availability_revision:Number(a?.revision??0),project_plan_excess_minutes:a?.available_minutes!=null&&r?.planned_minutes!=null?Math.max(0,r.planned_minutes-a.available_minutes):null}:{})}
   })}));
   return {project_id:p.id,start_date:start,end_date_exclusive:end,scope:p.role==='manager'?'active_project_members':'own',basis:'recorded_project_minutes_only',availability_status:avail.some(x=>x.available_minutes!==null)?'project_self_declared':'not_recorded',items}
  })
 })
}
export async function executionOverviewRoute(service,{actor,method,url}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(dashboard|weekly-staffing)$/);if(!m||method!=='GET')throw missing();
 return m[2]==='dashboard'?service.summary(actor,m[1],url.searchParams.get('asOf')):service.weekly(actor,m[1],url.searchParams.get('startDate'))
}
