import {hourlyMethods} from './hourly-invoice.mjs';
// Typed, immutable master data; independent implementation from the observed workflow.
// Global directory/rates: super-admin. Project directory: membership only.
// Project fee plan: existing explicit finance grant, never payroll or actual contract approval.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {projectAccount} from '../projects/registry.mjs';
import {accessV8} from './v8-common.mjs';
import {createExecutionManagement} from './management.mjs';
import {normalizeAllocations,allocationColumn,allocationTotals,linkedConsultants} from './fee-allocations.mjs';
import {plannedTeamItem} from './team-plan-math.mjs';
import {actorId,uuid,ver,date,exact,digest,bad,missing,conflict,denied,one,str,writeConflict,fail} from './v4-common.mjs';
const S='dice_project_execution.';
const bool=v=>{if(typeof v!=='boolean')throw bad();return v};
const choice=(v,values)=>{if(!values.includes(v))throw bad();return v};
const nullable=(v,f)=>v===null?null:f(v);
const text=(v,n)=>nullable(v,x=>str(x,n));
const money=v=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(v))throw bad();return v};
const basis=v=>{if(typeof v.currency!=='string'||!/^[A-Z]{3}$/.test(v.currency)||!Number.isInteger(v.scale)||v.scale<0||v.scale>6)throw bad();return {currency:v.currency,scale:v.scale}};
const requiredDate=v=>{const d=date(v);if(!d)throw bad();return d};
const dto=r=>{if(!r)return null;const {request_hash,operation_id,...v}=r;return {...v,...(Object.hasOwn(v,'revision')?{revision:Number(v.revision)}:{})}};
const subOp=op=>{const h=createHash('sha256').update('master/v1/phase-budget/'+op).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)};
const admin=async(c,actor)=>{if((await projectAccount(c,actor)).role!=='super_admin')throw denied()};
const lock=async(c,key)=>c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['dice-master-v1/'+key]);
const latest=(c,table,condition,params)=>one(c,'SELECT * FROM '+S+table+' WHERE '+condition+' ORDER BY revision DESC LIMIT 1',params);
async function bounded(c,sql,args=[]){const {rows}=await c.query(sql,args);if(rows.length>1000)throw fail(422,'Master data bound exceeded');return rows.map(dto)}
async function replay(c,table,actor,op,hash){const r=await one(c,'SELECT * FROM '+S+table+' WHERE actor_id=$1 AND operation_id=$2',[actor,op]);if(r&&r.request_hash!==hash)throw conflict();return r?dto(r):null}
async function insert(c,table,values){const entries=Object.entries(values);return dto(await one(c,'INSERT INTO '+S+table+'('+entries.map(([k])=>k).join(',')+') VALUES('+entries.map((_,i)=>'$'+(i+1)).join(',')+') RETURNING *',entries.map(([,v])=>v)))}
async function currentParties(c){return bounded(c,'SELECT p.id,p.code,v.* FROM '+S+'firm_parties p JOIN LATERAL(SELECT * FROM '+S+'firm_party_versions WHERE party_id=p.id ORDER BY revision DESC LIMIT 1)v ON true ORDER BY p.code LIMIT 1001')}
async function currentContacts(c){return bounded(c,'SELECT p.id,p.party_id,v.* FROM '+S+'firm_contacts p JOIN LATERAL(SELECT * FROM '+S+'firm_contact_versions WHERE contact_id=p.id ORDER BY revision DESC LIMIT 1)v ON true ORDER BY p.party_id,v.display_name,p.id LIMIT 1001')}
async function currentRoles(c){return bounded(c,'SELECT p.id,p.code,v.* FROM '+S+'firm_roles p JOIN LATERAL(SELECT * FROM '+S+'firm_role_versions WHERE role_id=p.id ORDER BY revision DESC LIMIT 1)v ON true ORDER BY p.code LIMIT 1001')}
async function finance(c,actor,p,write=false){const project=await accessV8(c,actor,p,{write}),g=await one(c,'SELECT capability FROM '+S+'finance_grants WHERE project_id=$1 AND user_id=$2',[project.id,actor]);if(!g||write&&g.capability!=='drafter')throw denied();return {...project,can_write:g.capability==='drafter'&&!project.archived_at}}
function revision(r,expected){if(Number(r?.revision??0)!==expected)throw conflict()}
const inputRevision=raw=>{exact(raw,['expected_revision','value']);return ver(raw.expected_revision,0)};
async function saveIdentity(c,actor,id,raw,op,{head,versions,foreign,values}){
 const expected=inputRevision(raw),hash=digest({table:head,id,expected,values});await lock(c,head+'/'+id);
 const old=await replay(c,versions,actor,op,hash);if(old)return old;
 const h=await one(c,'SELECT * FROM '+S+head+' WHERE id=$1',[id]),prior=await latest(c,versions,foreign+'=$1',[id]);
 revision(prior,expected);
 if(h&&h.code!==values.code)throw conflict();
 if(!h){if(expected!==0)throw conflict();await insert(c,head,{id,code:values.code,created_by:actor})}
 const {code,...v}=values;return insert(c,versions,{[foreign]:id,revision:expected+1,...v,actor_id:actor,operation_id:op,request_hash:hash})
}
export function createMasterData(pool,{transaction=null}={}){
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}));
 const write=async fn=>{try{return await writeConflict(tx,fn)}catch(e){if(['23514','23503'].includes(e.code))throw fail(422,'Master data constraints not satisfied');throw e}};
 // The roster is scoped to the current project, and only finance drafters
 // can obtain selectable current rates. All saved records retain a snapshot.
 async function teamBasis(c,project,id){
  const ph=await one(c,'SELECT id,name FROM '+S+'phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[project.id,id]);if(!ph)throw missing();
  const b=await latest(c,'management_versions',"project_id=$1 AND kind='budget' AND record_id=$2",[project.id,id]);
  if(!b)throw fail(422,'Declare phase budget first');
  return {phase:ph,budget_revision:Number(b.revision),budget:b.payload}
 }
 async function teamCandidates(c,project,asOf,budget){
  const candidates=await bounded(c,'SELECT u.id AS person_id,u.name,ar.role_id,rv.display_name AS role_name,rv.active AS role_active,rr.billing_minor::text,rr.currency,rr.scale,rr.effective_from::text AS rate_effective_from,ar.effective_from::text AS assignment_effective_from FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id AND e.enabled=1 JOIN public.users u ON u.id=m.user_id LEFT JOIN LATERAL(SELECT role_id,effective_from FROM '+S+'firm_employee_roles WHERE person_id=u.id AND effective_from<=$2 ORDER BY effective_from DESC LIMIT 1) ar ON true LEFT JOIN LATERAL(SELECT display_name,active FROM '+S+'firm_role_versions WHERE role_id=ar.role_id ORDER BY revision DESC LIMIT 1) rv ON true LEFT JOIN LATERAL(SELECT billing_minor,currency,scale,effective_from FROM '+S+'firm_role_rates WHERE role_id=ar.role_id AND effective_from<=$2 ORDER BY effective_from DESC LIMIT 1) rr ON true WHERE m.project_id=$1 ORDER BY u.name,u.id LIMIT 202',[project.id,asOf]);
  if(candidates.length>201)throw fail(422,'Team roster bound exceeded');
  return candidates.map(x=>({...x,eligible:!!x.role_id&&x.role_active===true&&x.billing_minor!=null&&BigInt(x.billing_minor)>0n&&x.currency===budget.currency&&Number(x.scale)===budget.scale}))
 }

 // Copy calculation is deliberately independent: source-observed copy control,
 // but no assumption about the original vendor's undocumented rounding.
 async function copyPreview(c,project,targetId,sourceId,asOf,mode){
  if(targetId===sourceId)throw bad('Choose another phase');
  const [from,to]=await Promise.all([teamBasis(c,project,sourceId),teamBasis(c,project,targetId)]);
  const source=await latest(c,'phase_team_plan_versions','project_id=$1 AND phase_id=$2',[project.id,sourceId]),target=await latest(c,'phase_team_plan_versions','project_id=$1 AND phase_id=$2',[project.id,targetId]);
  if(!source?.items?.length||Number(source.budget_revision)!==from.budget_revision)throw fail(422,'Review the source team plan first');
  const rates=new Map((await teamCandidates(c,project,asOf,to.budget)).map(r=>[r.person_id,r])),items=[];
  let total=0n;
  for(const v of source.items){
   const r=rates.get(v.person_id);if(!r?.eligible)throw fail(422,'A copied member has no compatible positive rate');
   let amount;
   if(mode==='minutes')amount=v.planned_minutes;
   else if(v.mode==='basis_points')amount=v.amount;
   else {const budget=BigInt(from.budget.budget_minor);if(budget===0n)throw fail(422,'Source budget has no percentage basis');amount=Number((BigInt(v.budget_minor)*10000n+budget/2n)/budget)}
   if(!Number.isSafeInteger(amount)||amount<=0)throw fail(422,'Copied amount rounds to zero');
   let item;try{item=plannedTeamItem({person_id:v.person_id,mode,amount,rate:r.billing_minor,budget:to.budget.budget_minor})}catch{throw fail(422,'Copied allocation exceeds destination bounds')}
   total+=BigInt(item.budget_minor);if(total>BigInt(to.budget.budget_minor))throw fail(422,'Copied allocations exceed destination budget');
   items.push({...item,name:r.name,role_id:r.role_id,role_name:r.role_name,billing_minor:r.billing_minor,currency:r.currency,scale:r.scale,rate_effective_from:r.rate_effective_from,assignment_effective_from:r.assignment_effective_from});
  }
  const preview={project_id:project.id,source_phase_id:sourceId,source_phase_name:from.phase.name,source_revision:Number(source.revision),source_budget_revision:from.budget_revision,target_phase_id:targetId,target_phase_name:to.phase.name,target_revision:Number(target?.revision??0),target_budget_revision:to.budget_revision,target_existing_count:target?.items?.length??0,rate_as_of:asOf,mode,currency:to.budget.currency,scale:to.budget.scale,target_budget_minor:to.budget.budget_minor,allocated_minor:total.toString(),remaining_minor:(BigInt(to.budget.budget_minor)-total).toString(),items};
  return {...preview,preview_hash:digest(preview)}
 }
 return Object.freeze({
  parties:actor=>tx(async c=>{await admin(c,actor);return {parties:await currentParties(c),contacts:await currentContacts(c),scope:'organization_admin'}}),
  saveParty:(actor,id,raw,operation)=>{id=uuid(id);const op=uuid(operation);inputRevision(raw);const v=raw.value;exact(v,['code','display_name','party_type','is_client','is_consultant','active','note','reason']);
   const values={code:str(v.code,80),display_name:str(v.display_name,200),party_type:choice(v.party_type,['company','person']),is_client:bool(v.is_client),is_consultant:bool(v.is_consultant),active:bool(v.active),note:text(v.note,500),reason:str(v.reason,500)};
   if(!values.is_client&&!values.is_consultant)throw bad();
   return write(async c=>{await admin(c,actor);return saveIdentity(c,actor,id,raw,op,{head:'firm_parties',versions:'firm_party_versions',foreign:'party_id',values})})
  },
  saveContact:(actor,id,raw,operation)=>{id=uuid(id);const op=uuid(operation),expected=inputRevision(raw),v=raw.value;exact(v,['party_id','first_name','last_name','display_name','email','phone','active','reason']);
   const party=uuid(v.party_id),values={first_name:text(v.first_name,100),last_name:text(v.last_name,100),display_name:str(v.display_name,200),email:text(v.email,200),phone:text(v.phone,80),active:bool(v.active),reason:str(v.reason,500)};
   return write(async c=>{await admin(c,actor);const hash=digest({id,party,expected,values});await lock(c,'firm_contacts/'+id);const old=await replay(c,'firm_contact_versions',actor,op,hash);if(old)return old;
    const p=await latest(c,'firm_party_versions','party_id=$1',[party]);if(!p)throw missing();if(!p.active&&values.active)throw conflict();
    const h=await one(c,'SELECT * FROM '+S+'firm_contacts WHERE id=$1',[id]),prior=await latest(c,'firm_contact_versions','contact_id=$1',[id]);revision(prior,expected);
    if(h&&h.party_id!==party)throw conflict();if(!h)await insert(c,'firm_contacts',{id,party_id:party,created_by:actor});
    return insert(c,'firm_contact_versions',{contact_id:id,revision:expected+1,...values,actor_id:actor,operation_id:op,request_hash:hash})
   })
  },
  roles:(actor,asOf)=>{const day=requiredDate(asOf);return tx(async c=>{await admin(c,actor);
   const roles=await currentRoles(c),rates=await bounded(c,'SELECT role_id,effective_from::text,currency,scale,billing_minor::text,reason,recorded_at FROM '+S+'firm_role_rates ORDER BY role_id,effective_from DESC LIMIT 1001'),
    assignments=await bounded(c,'SELECT person_id,effective_from::text,role_id,reason,recorded_at FROM '+S+'firm_employee_roles ORDER BY person_id,effective_from DESC LIMIT 1001'),
    people=await bounded(c,'SELECT u.id,u.name FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id AND e.enabled=1 ORDER BY u.name,u.id LIMIT 1001');
   return {as_of:day,roles:roles.map(r=>({...r,current_rate:rates.find(x=>x.role_id===r.id&&x.effective_from<=day)??null})),rates,assignments,people:people.map(p=>({...p,role_id:assignments.find(x=>x.person_id===p.id&&x.effective_from<=day)?.role_id??null})),basis:'declared_billing_rates_not_payroll'}
  })},
  saveRole:(actor,id,raw,operation)=>{id=uuid(id);const op=uuid(operation);inputRevision(raw);const v=raw.value;exact(v,['code','display_name','active','reason']);const values={code:str(v.code,80),display_name:str(v.display_name,160),active:bool(v.active),reason:str(v.reason,500)};
   return write(async c=>{await admin(c,actor);return saveIdentity(c,actor,id,raw,op,{head:'firm_roles',versions:'firm_role_versions',foreign:'role_id',values})})},
  saveRate:(actor,id,raw,operation)=>{id=uuid(id);const op=uuid(operation);exact(raw,['effective_from','currency','scale','billing_minor','reason']);const values={effective_from:requiredDate(raw.effective_from),...basis(raw),billing_minor:money(raw.billing_minor),reason:str(raw.reason,500)};
   return write(async c=>{await admin(c,actor);const hash=digest({id,values});await lock(c,'firm_roles/'+id);const old=await replay(c,'firm_role_rates',actor,op,hash);if(old)return old;
    const r=await latest(c,'firm_role_versions','role_id=$1',[id]);if(!r)throw missing();if(!r.active)throw conflict();
    return insert(c,'firm_role_rates',{role_id:id,...values,actor_id:actor,operation_id:op,request_hash:hash})})},
  assignRole:(actor,raw,operation)=>{const op=uuid(operation);exact(raw,['person_id','effective_from','role_id','reason']);const values={person_id:str(raw.person_id,200),effective_from:requiredDate(raw.effective_from),role_id:nullable(raw.role_id,uuid),reason:str(raw.reason,500)};
   return write(async c=>{await admin(c,actor);const hash=digest(values);await lock(c,'firm_employee_roles/'+values.person_id);const old=await replay(c,'firm_employee_roles',actor,op,hash);if(old)return old;await projectAccount(c,values.person_id);
    if(values.role_id){const r=await latest(c,'firm_role_versions','role_id=$1',[values.role_id]);if(!r?.active)throw conflict()}
    return insert(c,'firm_employee_roles',{...values,actor_id:actor,operation_id:op,request_hash:hash})})},
  projectParties:(actor,p)=>tx(async c=>{const project=await accessV8(c,actor,p);
   const rows=await bounded(c,'SELECT x.*,h.code,v.display_name,v.active AS party_active,v.is_client,v.is_consultant,co.display_name AS contact_name,co.email,co.phone,co.active AS contact_active FROM (SELECT DISTINCT ON(party_id,party_role) * FROM '+S+'project_party_versions WHERE project_id=$1 ORDER BY party_id,party_role,revision DESC)x JOIN '+S+'firm_parties h ON h.id=x.party_id JOIN LATERAL(SELECT * FROM '+S+'firm_party_versions WHERE party_id=x.party_id ORDER BY revision DESC LIMIT 1)v ON true LEFT JOIN LATERAL(SELECT * FROM '+S+'firm_contact_versions WHERE contact_id=x.contact_id ORDER BY revision DESC LIMIT 1)co ON true ORDER BY x.party_role,h.code LIMIT 1001',[project.id]);
   const me=await projectAccount(c,actor),canLink=me.role==='super_admin'&&project.role==='manager'&&!project.archived_at;const visible=canLink?rows:rows.filter(r=>r.active&&r.party_active&&r[r.party_role==='client'?'is_client':'is_consultant']).map(r=>r.contact_active===true?r:{...r,contact_name:null,email:null,phone:null});return {items:visible,can_link:canLink,scope:'linked_parties_only'}
  }),
  linkParty:(actor,p,id,raw,operation)=>{id=uuid(id);const op=uuid(operation),expected=inputRevision(raw),v=raw.value;exact(v,['party_role','contact_id','active','reason']);const values={party_role:choice(v.party_role,['client','consultant']),contact_id:nullable(v.contact_id,uuid),active:bool(v.active),reason:str(v.reason,500)};
   return write(async c=>{const project=await accessV8(c,actor,p,{write:true,manager:true});await admin(c,actor);const hash=digest({p:project.id,id,expected,values}),old=await replay(c,'project_party_versions',actor,op,hash);if(old)return old;
    const prior=await latest(c,'project_party_versions','project_id=$1 AND party_id=$2 AND party_role=$3',[project.id,id,values.party_role]);revision(prior,expected);
    const party=await latest(c,'firm_party_versions','party_id=$1',[id]);if(!party)throw missing();
    if(values.active&&(!party.active||!party[values.party_role==='client'?'is_client':'is_consultant']))throw conflict();
    if(values.contact_id){const contact=await one(c,'SELECT h.party_id,v.active FROM '+S+'firm_contacts h JOIN LATERAL(SELECT active FROM '+S+'firm_contact_versions WHERE contact_id=h.id ORDER BY revision DESC LIMIT 1)v ON true WHERE h.id=$1',[values.contact_id]);if(!contact||contact.party_id!==id||values.active&&!contact.active)throw bad()}
    return insert(c,'project_party_versions',{project_id:project.id,party_id:id,revision:expected+1,...values,actor_id:actor,operation_id:op,request_hash:hash})})},
  feePlan:(actor,p)=>tx(async c=>{const project=await finance(c,actor,p),plan=dto(await latest(c,'project_fee_versions','project_id=$1',[project.id]));
   const phases=await bounded(c,'SELECT h.id,h.name,h.forecast_start::text,h.forecast_finish::text,h.state,h.revision AS phase_revision,v.revision AS fee_revision,v.phase_type,v.fee_type,v.linked_phase_id,b.revision AS budget_revision,b.payload AS budget,COALESCE((SELECT jsonb_array_length(t.items) FROM '+S+'phase_team_plan_versions t WHERE t.project_id=h.project_id AND t.phase_id=h.id ORDER BY t.revision DESC LIMIT 1),0) AS team_count FROM '+S+'phases h LEFT JOIN LATERAL(SELECT revision,phase_type,fee_type,linked_phase_id FROM '+S+'phase_fee_versions WHERE project_id=h.project_id AND phase_id=h.id ORDER BY revision DESC LIMIT 1)v ON true LEFT JOIN LATERAL(SELECT revision,payload FROM '+S+"management_versions WHERE project_id=h.project_id AND record_id=h.id AND kind='budget' ORDER BY revision DESC LIMIT 1)b ON true WHERE h.project_id=$1 AND h.state<>\'retired\' ORDER BY h.forecast_start NULLS LAST,h.name,h.id LIMIT 1001",[project.id]);
   const allocated=plan?phases.reduce((a,r)=>a+BigInt(r.budget?.budget_minor??'0'),0n):null,services=plan?BigInt(plan.services_minor):null;
   const breakdown=plan?.allocations?{allocation_totals:allocationTotals(plan),consultants:await linkedConsultants(c,project.id)}:{};
   return {plan,phases,...breakdown,can_write:project.can_write,totals:plan?{total_planned_minor:(services+BigInt(plan.consultants_minor)+BigInt(plan.direct_minor)).toString(),allocated_minor:allocated.toString(),unallocated_minor:(services-allocated).toString(),budgeted_phases:phases.filter(r=>r.budget).length}:null,basis:'declared_net_fee_plan_not_contract'}
  }),
  teamPlan:(actor,p,id,asOf)=>tx(async c=>{
   const project=await finance(c,actor,p),basis=await teamBasis(c,project,uuid(id)),prior=dto(await one(c,'SELECT *,rate_as_of::text AS rate_as_of FROM '+S+'phase_team_plan_versions WHERE project_id=$1 AND phase_id=$2 ORDER BY revision DESC LIMIT 1',[project.id,id]));
   const day=requiredDate(asOf);return {...basis,plan:prior,can_write:project.can_write,stale:!!prior&&Number(prior.budget_revision)!==basis.budget_revision,candidates:project.can_write?await teamCandidates(c,project,day,basis.budget):[],rate_as_of:day}
  }),
  // A pure reorder takes its entire financial snapshot from the database.
  // No role, date, rate, minutes or amount from a client is accepted.
  reorderTeam:async(actor,p,id,raw,operation)=>{
   id=uuid(id);const op=uuid(operation);exact(raw,['expected_revision','expected_budget_revision','order','reason']);
   if(!Array.isArray(raw.order)||raw.order.length<2||raw.order.length>201)throw bad();
   const order=raw.order.map(x=>str(x,200)),expected=ver(raw.expected_revision),budget=ver(raw.expected_budget_revision),reason=str(raw.reason,500);
   if(new Set(order).size!==order.length)throw bad();
   return write(async c=>{
    const project=await finance(c,actor,p,true),hash=digest({kind:'order',project:project.id,id,expected,budget,order,reason});
    await lock(c,'phase_team_plan/'+project.id+'/'+id);
    const old=await replay(c,'phase_team_plan_versions',actor,op,hash);if(old)return old;
    const basis=await teamBasis(c,project,id),prior=await one(c,'SELECT revision,budget_revision,items,rate_as_of::text FROM '+S+'phase_team_plan_versions WHERE project_id=$1 AND phase_id=$2 ORDER BY revision DESC LIMIT 1',[project.id,id]);
    revision(prior,expected);
    if(basis.budget_revision!==budget||Number(prior.budget_revision)!==budget)throw conflict();
    const saved=new Map(prior.items.map(x=>[x.person_id,x]));
    if(saved.size!==order.length||order.some(x=>!saved.has(x)))throw bad();
    return insert(c,'phase_team_plan_versions',{project_id:project.id,phase_id:id,revision:expected+1,budget_revision:budget,rate_as_of:prior.rate_as_of,items:JSON.stringify(order.map(x=>saved.get(x))),reason,actor_id:actor,operation_id:op,request_hash:hash})
   })
  },
  saveTeamPlan:async(actor,p,id,raw,operation)=>{
   id=uuid(id);const op=uuid(operation);exact(raw,['expected_revision','expected_budget_revision','rate_as_of','items','reason']);
   const expected=ver(raw.expected_revision,0),expectedBudget=ver(raw.expected_budget_revision),asOf=requiredDate(raw.rate_as_of),reason=str(raw.reason,500);
   if(!Array.isArray(raw.items)||raw.items.length>201)throw bad();
   const inputs=raw.items.map(r=>{exact(r,['person_id','mode','amount','expected_rate_minor','expected_rate_effective_from','expected_assignment_effective_from','expected_role_id']);return {person_id:str(r.person_id,200),mode:choice(r.mode,['minutes','basis_points']),amount:r.amount,expected_rate_minor:money(r.expected_rate_minor),expected_rate_effective_from:requiredDate(r.expected_rate_effective_from),expected_assignment_effective_from:requiredDate(r.expected_assignment_effective_from),expected_role_id:uuid(r.expected_role_id)}});
   if(new Set(inputs.map(r=>r.person_id)).size!==inputs.length||inputs.some(r=>!Number.isSafeInteger(r.amount)||r.amount<=0))throw bad();
   return write(async c=>{
    const project=await finance(c,actor,p,true),hash=digest({p:project.id,id,expected,expectedBudget,asOf,reason,inputs});
    await lock(c,'phase_team_plan/'+project.id+'/'+id);
    const old=await replay(c,'phase_team_plan_versions',actor,op,hash);if(old)return old;
    const basis=await teamBasis(c,project,id);if(basis.budget_revision!==expectedBudget)throw conflict();
    revision(await latest(c,'phase_team_plan_versions','project_id=$1 AND phase_id=$2',[project.id,id]),expected);
    const rates=new Map((await teamCandidates(c,project,asOf,basis.budget)).map(r=>[r.person_id,r]));
    let total=0n;const items=[];
    for(const input of inputs){const r=rates.get(input.person_id);if(!r?.eligible)throw fail(422,'Eligible project team member and compatible positive billing rate required');
     if(r.role_id!==input.expected_role_id||r.billing_minor!==input.expected_rate_minor||r.rate_effective_from!==input.expected_rate_effective_from||r.assignment_effective_from!==input.expected_assignment_effective_from)throw conflict();
     let v;try{v=plannedTeamItem({...input,rate:r.billing_minor,budget:basis.budget.budget_minor})}catch{throw fail(422,'Team allocation exceeds phase budget or input bound')}
     total+=BigInt(v.budget_minor);if(total>BigInt(basis.budget.budget_minor))throw fail(422,'Team allocations exceed phase budget');
     items.push({...v,name:r.name,role_id:r.role_id,role_name:r.role_name,billing_minor:r.billing_minor,currency:r.currency,scale:r.scale,rate_effective_from:r.rate_effective_from,assignment_effective_from:r.assignment_effective_from})
    }
    return insert(c,'phase_team_plan_versions',{project_id:project.id,phase_id:id,revision:expected+1,budget_revision:expectedBudget,rate_as_of:asOf,items:JSON.stringify(items),reason,actor_id:actor,operation_id:op,request_hash:hash})
   })
  },
  previewTeamCopy:(actor,p,target,source,asOf,mode)=>tx(async c=>{
   const project=await finance(c,actor,p);if(!project.can_write)throw denied();
   return copyPreview(c,project,uuid(target),uuid(source),requiredDate(asOf),choice(mode,['minutes','basis_points']))
  }),
  copyTeamPlan:async(actor,p,target,raw,operation)=>{
   target=uuid(target);const op=uuid(operation);exact(raw,['source_phase_id','rate_as_of','mode','preview_hash','confirm_replace','reason']);
   const source=uuid(raw.source_phase_id),asOf=requiredDate(raw.rate_as_of),mode=choice(raw.mode,['minutes','basis_points']),why=str(raw.reason,500),replace=bool(raw.confirm_replace),previewHash=raw.preview_hash;
   if(typeof previewHash!=='string'||!/^[a-f0-9]{64}$/.test(previewHash))throw bad();
   return write(async c=>{
    const project=await finance(c,actor,p,true),hash=digest({kind:'team-copy',p:project.id,target,source,asOf,mode,why,replace,previewHash});
    await lock(c,'phase_team_plan/'+project.id+'/'+target);
    const old=await replay(c,'phase_team_plan_versions',actor,op,hash);if(old)return old;
    const preview=await copyPreview(c,project,target,source,asOf,mode);
    if(preview.preview_hash!==previewHash||preview.target_revision>0&&!replace)throw conflict();
    return insert(c,'phase_team_plan_versions',{project_id:project.id,phase_id:target,revision:preview.target_revision+1,budget_revision:preview.target_budget_revision,rate_as_of:asOf,items:JSON.stringify(preview.items),reason:why,copied_from_phase_id:source,copied_from_revision:preview.source_revision,copy_basis:mode,actor_id:actor,operation_id:op,request_hash:hash})
   })
  },
  ...hourlyMethods({finance,tx,write,lock,replay,insert}),
  staffingPlan: (actor,p)=>tx(async c=>{
   const project=await accessV8(c,actor,p,{manager:true});
   // An operational projection: hours and active roster only, never rates,
   // currency, fee amounts or finance history.
   const plans=await bounded(c,'SELECT DISTINCT ON(phase_id) phase_id,revision,budget_revision,items FROM '+S+'phase_team_plan_versions WHERE project_id=$1 ORDER BY phase_id,revision DESC LIMIT 1001',[project.id]);
   const members=new Set((await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id AND e.enabled=1 WHERE m.project_id=$1',[project.id])).rows.map(r=>r.user_id));
   const budgets=new Map((await c.query("SELECT DISTINCT ON(record_id) record_id,revision FROM "+S+"management_versions WHERE project_id=$1 AND kind='budget' ORDER BY record_id,revision DESC",[project.id])).rows.map(r=>[r.record_id,Number(r.revision)]));
   const allocations=(await c.query("SELECT r.phase_id,r.person_id,sum(v.minutes)::text AS minutes FROM "+S+"work_records r JOIN LATERAL(SELECT minutes,state FROM "+S+"work_versions w WHERE w.project_id=r.project_id AND w.record_id=r.id ORDER BY revision DESC LIMIT 1)v ON true WHERE r.project_id=$1 AND r.kind='allocation' AND v.state='planned' GROUP BY r.phase_id,r.person_id",[project.id])).rows;
   const scheduled=new Map(allocations.map(r=>[r.phase_id+':'+r.person_id,Number(r.minutes)]));
   const items=plans.map(r=>({phase_id:r.phase_id,revision:r.revision,stale:Number(r.budget_revision)!==budgets.get(r.phase_id),people:r.items.filter(v=>members.has(v.person_id)).map(v=>({person_id:v.person_id,planned_minutes:v.planned_minutes,scheduled_minutes:scheduled.get(r.phase_id+':'+v.person_id)??0}))}));
   return {items,basis:'declared_team_plan_vs_dated_allocations',scope:'active_project_members'}
  }),
  saveFeePlan:(actor,p,raw,operation)=>{const op=uuid(operation),expected=inputRevision(raw),v=raw.value,detail=v!=null&&Object.hasOwn(v,'allocations');exact(v,['fee_type','currency','scale','services_minor','consultants_minor','direct_minor','source','reason',...(detail?['allocations']:[])]);const values={...(detail?{allocations:normalizeAllocations(v.allocations)}:{}),fee_type:choice(v.fee_type,['fixed','hourly','hybrid']),...basis(v),services_minor:money(v.services_minor),consultants_minor:money(v.consultants_minor),direct_minor:money(v.direct_minor),source:str(v.source,240),reason:str(v.reason,500)};
   return write(async c=>{const project=await finance(c,actor,p,true),hash=digest({p:project.id,expected,values}),old=await replay(c,'project_fee_versions',actor,op,hash);if(old)return old;const prior=await latest(c,'project_fee_versions','project_id=$1',[project.id]);revision(prior,expected);
    const {allocations,...core}=values,details=await allocationColumn(c,project.id,values,prior);
    return insert(c,'project_fee_versions',{project_id:project.id,revision:expected+1,...core,...details,actor_id:actor,operation_id:op,request_hash:hash})})},
  savePhaseFee:(actor,p,id,raw,operation)=>{id=uuid(id);const op=uuid(operation);exact(raw,['expected_revision','expected_budget_revision','value']);const expected=ver(raw.expected_revision,0),budgetRev=ver(raw.expected_budget_revision,0),v=raw.value;exact(v,['phase_type','fee_type','linked_phase_id','budget_minor','bill_rate_minor','cost_rate_minor','source','reason']);
   const meta={phase_type:str(v.phase_type,100),fee_type:choice(v.fee_type,['fixed','hourly']),linked_phase_id:nullable(v.linked_phase_id,uuid),reason:str(v.reason,500)},budget={budget_minor:money(v.budget_minor),bill_rate_minor:nullable(v.bill_rate_minor,money),cost_rate_minor:nullable(v.cost_rate_minor,money),source:str(v.source,240),reason:meta.reason};
   return write(async c=>{const project=await finance(c,actor,p,true),hash=digest({p:project.id,id,expected,budgetRev,meta,budget}),old=await replay(c,'phase_fee_versions',actor,op,hash);if(old)return old;
    if(!await one(c,'SELECT id FROM '+S+'phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[project.id,id]))throw missing();
    if(meta.linked_phase_id&&!await one(c,"SELECT id FROM "+S+"phases WHERE project_id=$1 AND id=$2 AND state<>'retired'",[project.id,meta.linked_phase_id]))throw fail(422,'Invalid linked phase');
    const plan=await latest(c,'project_fee_versions','project_id=$1',[project.id]);if(!plan)throw conflict();revision(await latest(c,'phase_fee_versions','project_id=$1 AND phase_id=$2',[project.id,id]),expected);
    const row=await insert(c,'phase_fee_versions',{project_id:project.id,phase_id:id,revision:expected+1,...meta,actor_id:actor,operation_id:op,request_hash:hash});
    // One transaction; existing phase budget is the only amount record.
    const service=createExecutionManagement(pool,{transaction:f=>f(c)});
    await service.save(actor,project.id,'budget',id,{expected_revision:budgetRev,value:{currency:plan.currency,scale:plan.scale,...budget}},subOp(op));return row
   })},
 })
}
export async function firmMasterRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/admin\/projects\/master-data\/(parties|contacts|roles|rates|assignments)(?:\/([^/]+))?$/);if(!m)throw missing();const [,kind,id]=m;
 if(method==='GET'&&!id){if(kind==='parties')return service.parties(actor);if(kind==='roles')return service.roles(actor,url.searchParams.get('asOf'))}
 if(method==='POST'){uuid(operationId);const raw=await body();if(kind==='assignments'&&!id)return service.assignRole(actor,raw,operationId);if(!id)throw missing();const save={parties:service.saveParty,contacts:service.saveContact,roles:service.saveRole,rates:service.saveRate}[kind];if(save)return save(actor,id,raw,operationId)}
 throw missing()
}
export async function projectMasterRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/master-data\/(parties|fee-plan|phases|hourly-invoice|team-order|team-plan|team-copy|staffing-plan)(?:\/([^/]+))?$/);if(!m)throw missing();const [,p,k,id]=m;
 if(id&&k==='hourly-invoice'){
  const q=url.searchParams;
  if(method==='GET'){
   if([...q.keys()].some(x=>!['month','revision'].includes(x))||q.getAll('month').length!==1||q.getAll('revision').length>1||q.has('revision')&&!/^[1-9][0-9]{0,8}$/.test(q.get('revision')))throw bad();
   return service.hourlyInvoice(actor,p,id,q.get('month'),q.has('revision')?Number(q.get('revision')):null)
  }
  if(method==='POST'&&q.size===0)return service.saveHourlyInvoice(actor,p,id,await body(),operationId)
 }
 if(method==='GET'&&id&&k==='team-copy')return service.previewTeamCopy(actor,p,id,url.searchParams.get('sourcePhase'),url.searchParams.get('asOf'),url.searchParams.get('mode'));
 if(method==='GET'&&!id&&k==='staffing-plan')return service.staffingPlan(actor,p);
 if(method==='GET'&&id&&k==='team-plan')return service.teamPlan(actor,p,id,url.searchParams.get('asOf'));
 if(method==='GET'&&!id){if(k==='parties')return service.projectParties(actor,p);if(k==='fee-plan')return service.feePlan(actor,p)}
 if(method==='POST'){uuid(operationId);if(k==='parties'&&id)return service.linkParty(actor,p,id,await body(),operationId);if(k==='fee-plan'&&!id)return service.saveFeePlan(actor,p,await body(),operationId);if(k==='phases'&&id)return service.savePhaseFee(actor,p,id,await body(),operationId);if(k==='team-order'&&id)return service.reorderTeam(actor,p,id,await body(),operationId);if(k==='team-plan'&&id)return service.saveTeamPlan(actor,p,id,await body(),operationId);if(k==='team-copy'&&id)return service.copyTeamPlan(actor,p,id,await body(),operationId)}
 throw missing()
}
