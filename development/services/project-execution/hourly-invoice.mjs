// Finance-only internal monthly drafts. Ledger events must still follow the
// existing contract certification and reported invoice procedures.
import {bad,fail,conflict,missing,unavailable,digest,uuid,one,exact,ver,hex} from './v4-common.mjs';
const S='dice_project_execution.';
function period(month){
 if(typeof month!=='string'||!/^(19\d\d|[2-9]\d{3})-(0[1-9]|1[0-2])$/.test(month))throw bad();
 return month+'-01'
}
// One line per person and effective rate. Round to the nearest minor unit once
// per line. A pending line never produces a partial "total".
export function hourlyLines({team,work,currency,scale,billable}){
 const order=new Map(team.map((x,i)=>[x.person_id,i])),lines=new Map();
 let excluded=0,pending=0,minutes=0;
 for(const r of work){
  const n=Number(r.minutes);
  if(!Number.isInteger(n)||n<=0||n>1440)throw bad();
  if(billable===false||r.category==='overhead'||r.activity!=null&&r.activity_billable===false){excluded+=n;continue}
  if(billable!==true||r.activity!=null&&r.activity_billable!==true||!order.has(r.person_id)||!r.role_id||
   r.currency!==currency||r.scale!==scale||!r.billing_minor||BigInt(r.billing_minor)<=0n){pending+=n;continue}
  const k=JSON.stringify([r.person_id,r.role_id,r.assignment_date,r.rate_date]);
  if(!lines.has(k))lines.set(k,{person_id:r.person_id,name:team[order.get(r.person_id)].name,role_id:r.role_id,
   role:r.role_name,assignment_date:r.assignment_date,rate_date:r.rate_date,rate_minor:r.billing_minor,minutes:0,records:[]});
  const line=lines.get(k);line.minutes+=n;minutes+=n;
  line.records.push({id:r.id,revision:Number(r.revision),date:r.work_date,minutes:n})
 }
 const rows=[...lines.values()].sort((a,b)=>order.get(a.person_id)-order.get(b.person_id)||a.rate_date.localeCompare(b.rate_date));
 let total=0n;
 for(const row of rows){const amount=(BigInt(row.rate_minor)*BigInt(row.minutes)+30n)/60n;row.amount_minor=amount.toString();total+=amount}
 return {lines:rows,currency,scale,minutes,excluded_minutes:excluded,unresolved_minutes:pending,total_minor:pending?null:total.toString()}
}
async function ready(c){
 const r=await one(c,"SELECT to_regclass('dice_project_execution.hourly_invoice_drafts') IS NOT NULL AND to_regclass('dice_project_execution.project_intake_versions') IS NOT NULL AS ok");
 if(!r?.ok)throw unavailable()
}
async function calculate(c,project,phase,month){
 const p=project.id,start=period(month);
 const basis=await one(c,`SELECT t.items,t.revision,t.budget_revision,b.revision AS current_budget,b.payload,
 f.fee_type,f.revision AS fee_revision,i.billable,i.revision AS intake_revision
 FROM dice_project_execution.phases h
 JOIN LATERAL (SELECT * FROM dice_project_execution.phase_fee_versions WHERE project_id=h.project_id AND phase_id=h.id ORDER BY revision DESC LIMIT 1) f ON true
 JOIN LATERAL (SELECT revision,payload FROM dice_project_execution.management_versions WHERE project_id=h.project_id AND kind='budget' AND record_id=h.id ORDER BY revision DESC LIMIT 1) b ON true
 JOIN LATERAL (SELECT * FROM dice_project_execution.phase_team_plan_versions WHERE project_id=h.project_id AND phase_id=h.id ORDER BY revision DESC LIMIT 1) t ON true
 LEFT JOIN LATERAL (SELECT billable,revision FROM dice_project_execution.project_intake_versions WHERE project_id=h.project_id ORDER BY revision DESC LIMIT 1) i ON true
 WHERE h.project_id=$1 AND h.id=$2 AND h.state<>'retired'`,[p,phase]);
 if(!basis||basis.fee_type!=='hourly')throw missing();
 if(basis.budget_revision!==basis.current_budget)throw conflict();
 const work=(await c.query(`SELECT r.id,r.person_id,r.work_date::text,v.revision,v.minutes,
 to_jsonb(v)->>'work_category' AS category,to_jsonb(v)->>'activity' AS activity,(to_jsonb(v)->>'activity_billable')::boolean AS activity_billable,
 a.role_id,a.effective_from::text AS assignment_date,n.display_name AS role_name,
 b.billing_minor::text,b.currency,b.scale,b.effective_from::text AS rate_date
 FROM dice_project_execution.work_records r
 JOIN LATERAL (SELECT * FROM dice_project_execution.work_versions WHERE project_id=r.project_id AND record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true
 LEFT JOIN LATERAL (SELECT role_id,effective_from FROM dice_project_execution.firm_employee_roles WHERE person_id=r.person_id AND effective_from<=r.work_date ORDER BY effective_from DESC LIMIT 1) a ON true
 LEFT JOIN LATERAL (SELECT display_name FROM dice_project_execution.firm_role_versions WHERE role_id=a.role_id ORDER BY revision DESC LIMIT 1) n ON true
 LEFT JOIN LATERAL (SELECT billing_minor,currency,scale,effective_from FROM dice_project_execution.firm_role_rates WHERE role_id=a.role_id AND effective_from<=r.work_date ORDER BY effective_from DESC LIMIT 1) b ON true
 WHERE r.project_id=$1 AND r.phase_id=$2 AND r.kind='actual' AND v.state='approved' AND r.work_date>=$3::date AND r.work_date<$3::date+interval '1 month'
 ORDER BY r.work_date,r.id LIMIT 10001`,[p,phase,start])).rows;
 if(work.length>10000)throw fail(422,'Monthly work bound exceeded');
 const current=await one(c,'SELECT max(revision) AS revision FROM '+S+'hourly_invoice_drafts WHERE project_id=$1 AND phase_id=$2 AND period=$3',[p,phase,start]);
 const snapshot={project_id:p,phase_id:phase,month,team_revision:Number(basis.revision),budget_revision:Number(basis.budget_revision),
  fee_revision:Number(basis.fee_revision),intake_revision:Number(basis.intake_revision??0),
  ...hourlyLines({team:basis.items,work,billable:basis.billable,currency:basis.payload.currency,scale:basis.payload.scale})};
 const revision=Number(current.revision??0);
 return {snapshot,revision,can_save:project.can_write&&snapshot.unresolved_minutes===0&&snapshot.minutes>0,preview_hash:digest({snapshot,revision})}
}
export function hourlyMethods({finance,tx,write,lock,replay,insert}){
 return {
  hourlyInvoice:(actor,p,id,month,revision=null)=>tx(async c=>{
   const project=await finance(c,actor,p),phase=uuid(id),start=period(month);
   await ready(c);
   if(revision===null)return calculate(c,project,phase,month);
   const saved=await one(c,'SELECT revision,snapshot,recorded_at FROM '+S+'hourly_invoice_drafts WHERE project_id=$1 AND phase_id=$2 AND period=$3 AND revision=$4',[project.id,phase,start,ver(revision)]);
   if(!saved)throw missing();
   return saved
  }),
  saveHourlyInvoice:(actor,p,id,raw,operation)=>{
   exact(raw,['month','preview_hash']);const phase=uuid(id),op=uuid(operation),start=period(raw.month),hash=hex(raw.preview_hash);
   return write(async c=>{
    const project=await finance(c,actor,p,true);
    await ready(c);
    await lock(c,'hourly/'+project.id+'/'+phase+'/'+start);
    const requestHash=digest({project:project.id,phase,start,hash});
    const old=await replay(c,'hourly_invoice_drafts',actor,op,requestHash);if(old)return old;
    const preview=await calculate(c,project,phase,raw.month);
    if(preview.preview_hash!==hash)throw conflict();
    if(!preview.can_save)throw fail(422,'Review eligible hours and effective rates first');
    return insert(c,'hourly_invoice_drafts',{project_id:project.id,phase_id:phase,period:start,revision:preview.revision+1,team_revision:preview.snapshot.team_revision,
     snapshot:JSON.stringify(preview.snapshot),actor_id:actor,operation_id:op,request_hash:requestHash})
   })
  }
 }
}
