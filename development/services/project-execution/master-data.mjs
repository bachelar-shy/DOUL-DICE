// Typed, immutable master data; independent implementation from the observed workflow.
// Global directory/rates: super-admin. Project directory: membership only.
// Project fee plan: existing explicit finance grant, never payroll or actual contract approval.
import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {projectAccount} from '../projects/registry.mjs';
import {accessV8} from './v8-common.mjs';
import {createExecutionManagement} from './management.mjs';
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
export function createMasterData(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 const write=async fn=>{try{return await writeConflict(tx,fn)}catch(e){if(['23514','23503'].includes(e.code))throw fail(422,'Master data constraints not satisfied');throw e}};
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
   const phases=await bounded(c,'SELECT h.id,h.name,h.forecast_start::text,h.forecast_finish::text,h.state,v.revision AS fee_revision,v.phase_type,v.fee_type,v.linked_phase_id,b.revision AS budget_revision,b.payload AS budget FROM '+S+'phases h LEFT JOIN LATERAL(SELECT revision,phase_type,fee_type,linked_phase_id FROM '+S+'phase_fee_versions WHERE project_id=h.project_id AND phase_id=h.id ORDER BY revision DESC LIMIT 1)v ON true LEFT JOIN LATERAL(SELECT revision,payload FROM '+S+"management_versions WHERE project_id=h.project_id AND record_id=h.id AND kind='budget' ORDER BY revision DESC LIMIT 1)b ON true WHERE h.project_id=$1 ORDER BY h.forecast_start NULLS LAST,h.name,h.id LIMIT 1001",[project.id]);
   const allocated=plan?phases.reduce((a,r)=>a+BigInt(r.budget?.budget_minor??'0'),0n):null,services=plan?BigInt(plan.services_minor):null;
   return {plan,phases,can_write:project.can_write,totals:plan?{total_planned_minor:(services+BigInt(plan.consultants_minor)+BigInt(plan.direct_minor)).toString(),allocated_minor:allocated.toString(),unallocated_minor:(services-allocated).toString(),budgeted_phases:phases.filter(r=>r.budget).length}:null,basis:'declared_net_fee_plan_not_contract'}
  }),
  saveFeePlan:(actor,p,raw,operation)=>{const op=uuid(operation),expected=inputRevision(raw),v=raw.value;exact(v,['fee_type','currency','scale','services_minor','consultants_minor','direct_minor','source','reason']);const values={fee_type:choice(v.fee_type,['fixed','hourly','hybrid']),...basis(v),services_minor:money(v.services_minor),consultants_minor:money(v.consultants_minor),direct_minor:money(v.direct_minor),source:str(v.source,240),reason:str(v.reason,500)};
   return write(async c=>{const project=await finance(c,actor,p,true),hash=digest({p:project.id,expected,values}),old=await replay(c,'project_fee_versions',actor,op,hash);if(old)return old;revision(await latest(c,'project_fee_versions','project_id=$1',[project.id]),expected);
    return insert(c,'project_fee_versions',{project_id:project.id,revision:expected+1,...values,actor_id:actor,operation_id:op,request_hash:hash})})},
  savePhaseFee:(actor,p,id,raw,operation)=>{id=uuid(id);const op=uuid(operation);exact(raw,['expected_revision','expected_budget_revision','value']);const expected=ver(raw.expected_revision,0),budgetRev=ver(raw.expected_budget_revision,0),v=raw.value;exact(v,['phase_type','fee_type','linked_phase_id','budget_minor','bill_rate_minor','cost_rate_minor','source','reason']);
   const meta={phase_type:str(v.phase_type,100),fee_type:choice(v.fee_type,['fixed','hourly']),linked_phase_id:nullable(v.linked_phase_id,uuid),reason:str(v.reason,500)},budget={budget_minor:money(v.budget_minor),bill_rate_minor:nullable(v.bill_rate_minor,money),cost_rate_minor:nullable(v.cost_rate_minor,money),source:str(v.source,240),reason:meta.reason};
   return write(async c=>{const project=await finance(c,actor,p,true),hash=digest({p:project.id,id,expected,budgetRev,meta,budget}),old=await replay(c,'phase_fee_versions',actor,op,hash);if(old)return old;
    if(!await one(c,'SELECT id FROM '+S+'phases WHERE project_id=$1 AND id=$2',[project.id,id]))throw missing();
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
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/master-data\/(parties|fee-plan|phases)(?:\/([^/]+))?$/);if(!m)throw missing();const [,p,k,id]=m;
 if(method==='GET'&&!id){if(k==='parties')return service.projectParties(actor,p);if(k==='fee-plan')return service.feePlan(actor,p)}
 if(method==='POST'){uuid(operationId);if(k==='parties'&&id)return service.linkParty(actor,p,id,await body(),operationId);if(k==='fee-plan'&&!id)return service.saveFeePlan(actor,p,await body(),operationId);if(k==='phases'&&id)return service.savePhaseFee(actor,p,id,await body(),operationId)}
 throw missing()
}
