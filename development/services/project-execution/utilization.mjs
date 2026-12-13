// Own or explicitly granted workforce aggregate. No inferred firm-wide access.
// Other employees' charge classification and project identities stay private.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV8} from './v8-common.mjs';
import {actorId,bad,missing,denied,fail} from './v4-common.mjs';
import {monthRange,monthlyUtilization,personalLoggedUtilization} from './utilization-math.mjs';
export function createUtilizationReport(pool){
 return {read:async(actor,project,month,count,scope="own")=>{
  if(!["own","granted","organization"].includes(scope))throw bad();
  let range;
  try{range=monthRange(month,count)}catch{throw bad()}
  return withPgTransaction(pool,async c=>{
   await accessV8(c,actor,project);
   const roster=(await c.query("SELECT e.user_id AS id FROM public.employee_profiles e WHERE e.enabled=1 AND (e.user_id=$1 OR ($2 IN ('granted','organization') AND EXISTS(SELECT 1 FROM dice_project_execution.workforce_grants g WHERE g.planner_id=$1 AND g.person_id=e.user_id))) ORDER BY e.user_id LIMIT 202",[actor,scope])).rows;
   if(!roster.length||scope==='granted'&&roster.length<2)throw denied();
   if(scope==='organization'){const {rows:[count]}=await c.query('SELECT count(*)::int AS n FROM public.employee_profiles WHERE enabled=1');if(count.n!==roster.length)throw denied()}
   if(roster.length>201)throw fail(422,'Workforce scope exceeds initial bound');
   const params=[actor,range.start_date,range.end_date_exclusive,roster.map(x=>x.id)];
   // Always filter identity and current active membership before aggregation.
   // Latest declaration is classification context, not evidence of past billing.
   const work=(await c.query(`SELECT to_char(r.work_date,'YYYY-MM') AS month,
      COALESCE(sum(v.minutes) FILTER (WHERE v.state='approved' AND r.person_id=$1 AND flags.chargeable IS TRUE),0) AS billable_minutes,
      COALESCE(sum(v.minutes) FILTER (WHERE v.state='approved' AND r.person_id=$1 AND flags.chargeable IS FALSE),0) AS nonbillable_minutes,
      COALESCE(sum(v.minutes) FILTER (WHERE v.state='approved' AND (r.person_id<>$1 OR flags.chargeable IS NULL)),0) AS unknown_minutes,
      sum(v.minutes) AS logged_minutes,
      COALESCE(sum(v.minutes) FILTER (WHERE flags.chargeable IS TRUE),0) AS logged_billable_minutes,
      COALESCE(sum(v.minutes) FILTER (WHERE flags.excluded IS TRUE),0) AS logged_excluded_minutes,
      COALESCE(sum(v.minutes) FILTER (WHERE flags.excluded IS NULL OR (NOT flags.excluded AND flags.chargeable IS NULL)),0) AS logged_unclassified_minutes
    FROM dice_project_execution.work_records r
    JOIN dice_tasks.projects p ON p.id=r.project_id AND p.archived_at IS NULL
    JOIN dice_tasks.project_members m ON m.project_id=r.project_id AND m.user_id=r.person_id
    JOIN LATERAL (SELECT minutes,state,to_jsonb(v)->>'work_category' AS category,to_jsonb(v)->>'activity' AS activity,
      (to_jsonb(v)->>'activity_billable')::boolean AS charge_flag, (to_jsonb(v)->>'exclude_leave')::boolean AS leave_flag FROM dice_project_execution.work_versions v WHERE v.project_id=r.project_id AND v.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true
    LEFT JOIN LATERAL (SELECT billable FROM dice_project_execution.project_intake_versions i WHERE i.project_id=r.project_id ORDER BY revision DESC LIMIT 1) i ON true
    CROSS JOIN LATERAL (SELECT
      CASE WHEN i.billable IS FALSE THEN false
           WHEN i.billable IS NULL OR v.category='overhead' THEN NULL
           WHEN v.activity IS NULL THEN true ELSE v.charge_flag END AS chargeable,
      CASE WHEN v.category='overhead' THEN v.leave_flag ELSE false END AS excluded
    ) flags
    WHERE r.person_id=ANY($4::text[]) AND r.work_date >= $2 AND r.work_date < $3 AND r.kind='actual' AND (v.state='approved' OR ($5::boolean AND r.person_id=$1 AND v.state IN ('draft','submitted','returned')))
    GROUP BY 1 ORDER BY 1`,[...params,scope==='own'])).rows;
   const capacity=(await c.query(`SELECT to_char(work_date,'YYYY-MM') AS month,
     count(*) FILTER(WHERE capacity_minutes IS NOT NULL AND leave_minutes IS NOT NULL) AS coverage_days,
     COALESCE(sum(capacity_minutes-leave_minutes) FILTER(WHERE capacity_minutes IS NOT NULL AND leave_minutes IS NOT NULL),0) AS available_minutes
    FROM (SELECT DISTINCT ON(person_id,work_date) person_id,work_date,capacity_minutes,leave_minutes FROM dice_project_execution.workforce_day_versions WHERE person_id=ANY($3::text[]) AND work_date >= $1 AND work_date < $2 ORDER BY person_id,work_date,revision DESC) d GROUP BY 1 ORDER BY 1`,[range.start_date,range.end_date_exclusive,roster.map(x=>x.id)])).rows;
   return {...(scope==='own'?{personal_logged:personalLoggedUtilization(range,work)}:{}),scope:scope==='own'?'own_active_accessible_projects':scope==='organization'?'organization_active_project_aggregate':'granted_active_project_aggregate',authorized_people:roster.length,classification_basis:scope==='own'?'current_project_declaration_not_billing':'own_current_declaration_others_unclassified',utilization_basis:'approved_project_minutes_over_fully_declared_available_minutes',start_date:range.start_date,end_date_exclusive:range.end_date_exclusive,...monthlyUtilization(range,work,capacity,roster.length)}
  },{isolation:'SERIALIZABLE',maxAttempts:3})
 }}
}
export async function utilizationRoute(service,{actor,method,url}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/utilization$/);if(!m||method!=='GET')throw missing();
 const q=url.searchParams,n=q.get('months');
 if([...q.keys()].some(k=>!['startMonth','months','scope'].includes(k))||q.getAll('startMonth').length!==1||q.getAll('months').length!==1||q.getAll('scope').length>1||!/^([1-9]|1[0-2])$/.test(n??''))throw bad();
 return service.read(actor,m[1],q.get('startMonth'),Number(n),q.get('scope')??'own')
}
