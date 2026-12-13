import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV8} from './v8-common.mjs';
import {createExecutionPhases} from './phases.mjs';
import {actorId,uuid,ver,date,exact,digest,bad,missing,conflict,denied,unavailable,one,str,hex,writeConflict,fail} from './v4-common.mjs';
import {phaseEstimate,csvRows,ratio,cumulativePerformance} from './management-math.mjs';
import {contractSource,extractContract} from './contract-intake.mjs';
const schema='dice_project_execution',table=schema+'.management_versions',cols='project_id,kind,record_id,revision,payload,actor_id,recorded_at';
const dto=r=>({...r,revision:Number(r.revision),recorded_at:new Date(r.recorded_at).toISOString()});
const nullable=(v,f)=>v===null?null:f(v);
const units=v=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(v))throw bad();return v};
const currency=v=>{if(typeof v!=='string'||!/^[A-Z]{3}$/.test(v))throw bad();return v};
const scale=v=>{if(!Number.isInteger(v)||v<0||v>6)throw bad();return v};
const text=(v,n)=>nullable(v,x=>str(x,n));
const enumValue=(v,vs)=>{if(!vs.includes(v))throw bad();return v};
const sameBasis=(a,b)=>a.currency===b.currency&&a.scale===b.scale;
const subOp=(op,k)=>{const h=createHash('sha256').update('management/v1/'+op+'/'+k).digest('hex');return h.slice(0,8)+'-'+h.slice(8,12)+'-4'+h.slice(13,16)+'-8'+h.slice(17,20)+'-'+h.slice(20,32)};
function budget(raw){exact(raw,['currency','scale','budget_minor','bill_rate_minor','cost_rate_minor','source','reason']);return {currency:currency(raw.currency),scale:scale(raw.scale),budget_minor:units(raw.budget_minor),bill_rate_minor:nullable(raw.bill_rate_minor,units),cost_rate_minor:nullable(raw.cost_rate_minor,units),source:str(raw.source,240),reason:str(raw.reason,500)}}
function party(raw){exact(raw,['role','name','contact','email','phone','note','active']);if(typeof raw.active!=='boolean')throw bad();return {role:enumValue(raw.role,['client','consultant']),name:str(raw.name,200),contact:text(raw.contact,160),email:text(raw.email,200),phone:text(raw.phone,80),note:text(raw.note,500),active:raw.active}}
function expense(raw){exact(raw,['date','category','description','amount_minor','currency','scale','source_sha256','source_locator','status','reason']);const d=date(raw.date);if(!d)throw bad();return {date:d,category:str(raw.category,100),description:str(raw.description,240),amount_minor:units(raw.amount_minor),currency:currency(raw.currency),scale:scale(raw.scale),source_sha256:hex(raw.source_sha256),source_locator:str(raw.source_locator,240),status:enumValue(raw.status,['reported','void']),reason:str(raw.reason,500)}}
async function access(c,actor,project,{write=false,financial=false,manager=false}={}){
 const p=await accessV8(c,actor,project,{write,manager});
 if(!(await one(c,"SELECT to_regclass('dice_project_execution.management_versions') IS NOT NULL AS ready")).ready)throw unavailable();
 if(financial){const g=await one(c,'SELECT capability FROM '+schema+'.finance_grants WHERE project_id=$1 AND user_id=$2',[p.id,actor]);if(!g||write&&g.capability!=='drafter')throw denied();p.finance_write=g.capability==='drafter'&&!p.archived_at}
 return p
}
async function latest(c,p,kind){const {rows}=await c.query('SELECT DISTINCT ON(record_id) '+cols+' FROM '+table+' WHERE project_id=$1 AND kind=$2 ORDER BY record_id,revision DESC LIMIT 1001',[p,kind]);if(rows.length>1000)throw fail(422,'Management record bound exceeded');return rows.map(dto)}
async function current(c,p,k,id){return one(c,'SELECT '+cols+' FROM '+table+' WHERE project_id=$1 AND kind=$2 AND record_id=$3 ORDER BY revision DESC LIMIT 1',[p,k,id])}
async function replay(c,p,actor,operation,hash){const old=await one(c,'SELECT '+cols+',request_hash FROM '+table+' WHERE actor_id=$1 AND operation_id=$2',[actor,operation]);if(old){if(old.project_id!==p||old.request_hash!==hash)throw conflict();const {request_hash,...r}=old;return dto(r)}return null}
async function append(c,p,k,id,rev,payload,actor,op,hash){return dto(await one(c,'INSERT INTO '+table+'(project_id,kind,record_id,revision,payload,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+cols,[p,k,id,rev,JSON.stringify(payload),actor,op,hash]))}
const total=(rows,key)=>rows.some(r=>r[key]===null)?null:rows.reduce((n,r)=>n+BigInt(r[key]),0n).toString();
export function createExecutionManagement(pool,{transaction=null}={}){
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5})),write=async fn=>{try{return await writeConflict(tx,fn)}catch(e){if(e.code==='23514')throw fail(422,'Budget conflicts with declared fee plan');throw e}};
 return Object.freeze({
  financeAccess:(actor,project)=>tx(async c=>{const p=await access(c,actor,project,{financial:true});return {can_write:p.finance_write}}),
  parties:(actor,project)=>tx(async c=>{const p=await access(c,actor,project);return {items:await latest(c,p.id,'party'),can_write:p.role==='manager'&&!p.archived_at,scope:'project_only'}}),
  records:(actor,project,kind)=>tx(async c=>{if(!['budget','expense','import_preview'].includes(kind))throw bad();const p=await access(c,actor,project,{financial:true});return {items:await latest(c,p.id,kind),can_write:p.finance_write}}),
  save:async(actor,project,kind,id,raw,operation)=>{
   if(!['party','budget','expense'].includes(kind))throw bad();const key=uuid(id),op=uuid(operation);exact(raw,['expected_revision','value']);const rev=ver(raw.expected_revision,0),payload=({party,budget,expense}[kind])(raw.value);
   return write(async c=>{
    const p=await access(c,actor,project,{write:true,financial:kind!=='party',manager:kind==='party'}),hash=digest({project:p.id,kind,key,rev,payload}),old=await replay(c,p.id,actor,op,hash);if(old)return old;
    const previous=await current(c,p.id,kind,key);if(Number(previous?.revision??0)!==rev)throw conflict();
    if(kind==='budget'){if(!await one(c,'SELECT id FROM '+schema+'.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p.id,key]))throw missing();const budgets=await latest(c,p.id,'budget');if(budgets.some(r=>r.record_id!==key&&!sameBasis(r.payload,payload)))throw fail(422,'Phase budget currency or scale mismatch')}
    if(kind==='expense'&&previous&&previous.payload.status==='void')throw conflict();
    return append(c,p.id,kind,key,rev+1,payload,actor,op,hash)
   })
  },
  summary:(actor,project)=>tx(async c=>{
   const p=await access(c,actor,project,{financial:true}),budgets=await latest(c,p.id,'budget'),expenses=await latest(c,p.id,'expense'),map=new Map(budgets.map(r=>[r.record_id,r.payload]));
   const phases=(await c.query('SELECT id,name,forecast_start::text,forecast_finish::text,state FROM '+schema+'.phases WHERE project_id=$1 AND state<>\'retired\' ORDER BY forecast_start NULLS LAST,name,id LIMIT 201',[p.id])).rows;if(phases.length>200)throw fail(422,'Phase bound exceeded');
   const hours=(await c.query("SELECT r.phase_id,COALESCE(sum(v.minutes) FILTER(WHERE r.kind='actual' AND v.state='approved'),0)::int AS approved_minutes,COALESCE(sum(v.minutes) FILTER(WHERE r.kind='allocation' AND v.state='planned'),0)::int AS planned_minutes FROM "+schema+".work_records r JOIN LATERAL(SELECT minutes,state FROM "+schema+".work_versions w WHERE w.project_id=r.project_id AND w.record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true WHERE r.project_id=$1 GROUP BY r.phase_id",[p.id])).rows;
   const rows=phases.map(ph=>({...ph,...phaseEstimate({budget:map.get(ph.id),...hours.find(r=>r.phase_id===ph.id)}),budget:map.get(ph.id)??null}));
   const basis=budgets[0]?.payload??null,active=expenses.filter(r=>r.payload.status==='reported'),consistent=basis!==null&&budgets.every(r=>sameBasis(r.payload,basis))&&active.every(r=>sameBasis(r.payload,basis));
   const groups=(await c.query("SELECT h.id,h.direction,h.contract_code,h.counterparty_label,v.amount_minor,v.currency,v.amount_scale,v.tax_basis,v.revision FROM "+schema+".contract_drafts h JOIN LATERAL(SELECT amount_minor,currency,amount_scale,tax_basis,revision FROM "+schema+".contract_draft_versions v WHERE v.project_id=h.project_id AND v.contract_id=h.id ORDER BY revision DESC LIMIT 1) v ON true WHERE h.project_id=$1 ORDER BY h.contract_code LIMIT 101",[p.id])).rows;
   if(groups.length>100)throw fail(422,'Contract bound exceeded');
   const ledgers=(await c.query("SELECT contract_id,event_kind,sum(amount_minor)::text AS amount FROM "+schema+".finance_reports WHERE project_id=$1 GROUP BY contract_id,event_kind",[p.id])).rows;
   const contracts=groups.map(h=>{const sum=k=>BigInt(ledgers.find(r=>r.contract_id===h.id&&r.event_kind===k)?.amount??'0');const certified=sum('certification'),held=sum('retention_hold')-sum('retention_release'),net=certified-sum('advance_recovery')-held-sum('deduction'),invoiced=sum('invoice')-sum('credit'),applied=sum('allocation')-sum('allocation_reversal');
    return {...h,claimed_minor:String(sum('claim')),certified_minor:String(certified),retained_minor:String(held),net_due_minor:String(net),unbilled_minor:String(net-invoiced),outstanding_minor:String(invoiced-applied),unallocated_minor:String(sum('cash')-applied),advance_balance_minor:String(sum('advance')-sum('advance_recovery')),revision:Number(h.revision),has_invoice:ledgers.some(r=>r.contract_id===h.id&&r.event_kind==='invoice'),net_invoiced_minor:String(invoiced),allocated_cash_minor:String(applied),status:'unverified_report'}});
   const fees=consistent?total(rows,'budget_minor'):null,logged=consistent?total(rows,'logged_value_minor'):null,labor=consistent?total(rows,'estimated_labor_cost_minor'):null,expenseTotal=consistent?active.reduce((n,r)=>n+BigInt(r.payload.amount_minor),0n).toString():null;
   const matchingContracts=consistent&&contracts.length>0&&contracts.every(x=>x.currency===basis.currency&&x.amount_scale===basis.scale&&x.tax_basis==='net'),receivables=contracts.filter(x=>x.direction==='receivable'),payables=contracts.filter(x=>x.direction==='payable');
   const revenue=matchingContracts&&receivables.length&&receivables.every(x=>x.has_invoice)?total(receivables,'net_invoiced_minor'):null,consultant=matchingContracts&&payables.every(x=>x.has_invoice)?total(payables,'net_invoiced_minor'):null;
   const billedProfit=revenue===null||consultant===null||labor===null||expenseTotal===null?null:(BigInt(revenue)-BigInt(consultant)-BigInt(labor)-BigInt(expenseTotal)).toString();
   return {basis:basis?{currency:basis.currency,scale:basis.scale,tax_basis:'declared_net_budget_and_expenses'}:null,can_write:p.finance_write,phases:rows,contracts,expenses:active,totals:{budget_minor:fees,logged_value_minor:logged,estimated_labor_cost_minor:labor,reported_expense_minor:expenseTotal,reported_billed_revenue_minor:revenue,reported_payable_invoices_minor:consultant,estimated_billed_profit_minor:billedProfit,estimated_billed_margin_percent:ratio(billedProfit,revenue),estimated_contribution_minor:logged===null||labor===null||expenseTotal===null?null:(BigInt(logged)-BigInt(labor)-BigInt(expenseTotal)).toString()},status:'scenario_not_accounting_profit',coverage:{phases:phases.length,budgeted:budgets.length,matching_currency:consistent},note:'Approved recorded project time at declared current blended rates; expenses are reported net amounts. Missing inputs are unknown. No actual payroll, earned revenue, invoice issuance or payment authority.'}
  }),
  performance:(actor,project,{phaseId=null,billableOnly=false,feeType=null}={})=>tx(async c=>{
   const p=await access(c,actor,project,{financial:true});
   const budgets=await latest(c,p.id,'budget');
   const phases=(await c.query('SELECT id,name,forecast_start::text,forecast_finish::text FROM '+schema+'.phases WHERE project_id=$1 AND state<>\'retired\' ORDER BY id LIMIT 201',[p.id])).rows;
   if(phases.length>200)throw fail(422,'Phase bound exceeded');
   if(phaseId!==null){phaseId=uuid(phaseId);if(!phases.some(ph=>ph.id===phaseId))throw missing()}
   if(typeof billableOnly!=='boolean'||![null,'fixed','hourly'].includes(feeType))throw bad();
   // Aggregate only the latest approved revision. A named activity with no
   // declared billing flag remains unclassified. No personal rates leave this scope.
   const work=(await c.query(`
    SELECT r.phase_id,to_char(r.work_date,'YYYY-MM') AS month,
     COALESCE(sum(v.minutes) FILTER(WHERE r.kind='actual'),0)::text AS approved_minutes,
     COALESCE(sum(v.minutes) FILTER(WHERE r.kind='allocation'),0)::text AS planned_minutes,
     COALESCE(sum(v.minutes) FILTER(WHERE r.kind='actual' AND v.category IS DISTINCT FROM 'overhead' AND (v.activity IS NULL OR v.billable='true')),0)::text AS eligible,
     COALESCE(sum(v.minutes) FILTER(WHERE r.kind='actual' AND (v.category='overhead' OR (v.activity IS NOT NULL AND v.billable IS NULL))),0)::text AS unclassified
    FROM dice_project_execution.work_records r JOIN LATERAL(
     SELECT minutes,state,to_jsonb(w)->>'work_category' AS category,to_jsonb(w)->>'activity' AS activity,to_jsonb(w)->>'activity_billable' AS billable
     FROM dice_project_execution.work_versions w WHERE w.project_id=r.project_id AND w.record_id=r.id ORDER BY revision DESC LIMIT 1
    ) v ON true WHERE r.project_id=$1 AND ((r.kind='actual' AND v.state='approved') OR (r.kind='allocation' AND v.state='planned'))
    GROUP BY r.phase_id,month ORDER BY month,r.phase_id LIMIT 24001`,[p.id])).rows;
   if(work.length>24000)throw fail(422,'Performance work bound exceeded');
   const receivables=(await c.query("SELECT h.id,v.currency,v.amount_scale AS scale,v.tax_basis,EXISTS(SELECT 1 FROM "+schema+".finance_reports r WHERE r.project_id=h.project_id AND r.contract_id=h.id AND r.event_kind='invoice') AS has_invoice FROM "+schema+".contract_drafts h JOIN LATERAL(SELECT currency,amount_scale,tax_basis FROM "+schema+".contract_draft_versions v WHERE v.project_id=h.project_id AND v.contract_id=h.id ORDER BY revision DESC LIMIT 1) v ON true WHERE h.project_id=$1 AND h.direction='receivable' LIMIT 101",[p.id])).rows;
   if(receivables.length>100)throw fail(422,'Performance contract bound exceeded');
   const invoices=(await c.query("SELECT to_char(r.event_date,'YYYY-MM') AS month,v.currency,v.amount_scale AS scale,v.tax_basis,sum(CASE WHEN r.event_kind='credit' THEN -r.amount_minor ELSE r.amount_minor END)::text AS net_minor FROM "+schema+".finance_reports r JOIN "+schema+".contract_drafts h ON h.project_id=r.project_id AND h.id=r.contract_id JOIN "+schema+".contract_draft_versions v ON v.project_id=r.project_id AND v.contract_id=r.contract_id AND v.revision=r.contract_revision WHERE r.project_id=$1 AND h.direction='receivable' AND r.event_kind IN ('invoice','credit') GROUP BY month,v.currency,v.amount_scale,v.tax_basis ORDER BY month LIMIT 24001",[p.id])).rows;
   if(invoices.length>24000)throw fail(422,'Performance invoice bound exceeded');
   const basis=budgets[0]?.payload;
   // Old deployments may not have either additive table yet. Do not report missing
   // plans as zero, nor return person-level rates or historical identifiers.
   const ready=await one(c,"SELECT to_regclass('dice_project_execution.phase_team_plan_versions') IS NOT NULL AS team, to_regclass('dice_project_execution.project_intake_versions') IS NOT NULL AS intake");
   const teamPlans=ready.team?(await c.query('SELECT DISTINCT ON(phase_id) phase_id,budget_revision,items FROM '+schema+'.phase_team_plan_versions WHERE project_id=$1 ORDER BY phase_id,revision DESC LIMIT 201',[p.id])).rows:null;
   const intake=ready.intake?await one(c,'SELECT billable FROM '+schema+'.project_intake_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p.id]):null;
   const candidates=phases.filter(ph=>!phaseId||ph.id===phaseId);
   let selected=candidates,filterStatus=null,emptyHoursContext=false;
   if(feeType){
    // Homogeneous plans constrain every phase. Hybrid plans need an explicit declaration.
    const tables=await one(c,"SELECT to_regclass('dice_project_execution.project_fee_versions') IS NOT NULL AND to_regclass('dice_project_execution.phase_fee_versions') IS NOT NULL AS ready");
    const plan=tables.ready?await one(c,'SELECT fee_type FROM '+schema+'.project_fee_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p.id]):null;
    emptyHoursContext=plan?.fee_type==='fixed'&&feeType==='hourly';
    const types=new Map();
    if(plan?.fee_type==='hybrid'){
     const {rows}=await c.query('SELECT DISTINCT ON(phase_id) phase_id,fee_type FROM '+schema+'.phase_fee_versions WHERE project_id=$1 AND phase_id=ANY($2::uuid[]) ORDER BY phase_id,revision DESC',[p.id,candidates.map(ph=>ph.id)]);
     for(const row of rows)types.set(row.phase_id,row.fee_type);
    }
    const typeOf=ph=>plan?.fee_type==='hybrid'?types.get(ph.id):plan?.fee_type;
    if(candidates.some(ph=>!['fixed','hourly'].includes(typeOf(ph)))){
     selected=[];filterStatus='unclassified';
    }else{
     selected=candidates.filter(ph=>typeOf(ph)===feeType);
     filterStatus=selected.length?'matched':candidates.length?'no_match':'absent';
    }
   }
   const context=filterStatus==='no_match'?candidates:selected;
   const completion=context.length&&context.every(ph=>ph.forecast_finish)?context.map(ph=>ph.forecast_finish).sort().at(-1):null;
   const wholeProject=!phaseId&&(!feeType||filterStatus==='matched'&&selected.length===phases.length);
   const billable=intake?.billable??null;
   function projectSeries(list,includeInvoices){
    const scope=new Set(list.map(x=>x.id));
    const entries=work.filter(x=>scope.has(x.phase_id));
    const approved=entries.map(x=>({...x,approved_minutes:billableOnly?(billable===true?x.eligible:'0'):x.approved_minutes}));
    const series=cumulativePerformance({
     phases:list,budgets:budgets.filter(x=>scope.has(x.record_id)),work:approved,
     // Project-wide invoices cannot be apportioned to phases without a ledger link.
     invoices:includeInvoices?invoices:[],teamPlans,projectBillable:billable,
     invoiceCoverage:includeInvoices&&receivables.length>0&&receivables.every(r=>r.has_invoice&&basis&&r.currency===basis.currency&&r.scale===basis.scale&&r.tax_basis==='net')
    });
    return {series,entries}
   }
   const {series,entries}=projectSeries(selected,wholeProject);
   const unclassified=entries.reduce((sum,x)=>sum+BigInt(billable===false?0:billable===null?x.approved_minutes:x.unclassified),0n);
   // Retain even invoice-only months from the authorized domain, never the excluded values.
   let contextMonths=[];
   if(filterStatus==='no_match'){
    const underlying=projectSeries(candidates,!phaseId);
    contextMonths=underlying.series.points.map(r=>r.month);
    emptyHoursContext=emptyHoursContext&&!phaseId&&underlying.entries.length>0;
    if(!contextMonths.length){filterStatus='absent';series.status=underlying.series.status}
   }
   return {...series,fee_type:feeType,fee_filter_status:filterStatus,empty_hours_context:filterStatus==='no_match'&&emptyHoursContext,context_months:contextMonths,planned_completion:completion,
    phase_id:phaseId,phases:phases.map(({id,name})=>({id,name})),billable_only:billableOnly,unclassified_minutes:unclassified.toString()}
  }),
  preview:async(actor,project,raw,operation)=>{
   const op=uuid(operation);
   // Authorize before local parsing; reauthorize and persist under the project lock.
   await tx(c=>access(c,actor,project,{write:true,manager:true,financial:true}));
   const source=await contractSource(raw),payload=extractContract(source);
   return write(async c=>{const p=await access(c,actor,project,{write:true,manager:true,financial:true}),hash=digest({project:p.id,kind:'import_preview',payload}),old=await replay(c,p.id,actor,op,hash);if(old)return old;return append(c,p.id,'import_preview',op,1,payload,actor,op,hash)})
  },
  apply:async(actor,project,id,raw,operation)=>{
   const preview=uuid(id),op=uuid(operation);exact(raw,['source_sha256','phases','confirmed']);if(raw.confirmed!==true)throw bad();const hashSource=hex(raw.source_sha256);
   if(!Array.isArray(raw.phases)||!raw.phases.length||raw.phases.length>40)throw bad();
   const names=new Set(),items=raw.phases.map(v=>{exact(v,['name','start','finish','budget']);const name=str(v.name,200),start=date(v.start),finish=date(v.finish);if(names.has(name.toLowerCase())||start&&finish&&start>finish)throw bad();names.add(name.toLowerCase());return {name,start,finish,budget:nullable(v.budget,budget)}});
   const b=items.find(v=>v.budget)?.budget;if(b&&items.some(v=>v.budget&&!sameBasis(v.budget,b)))throw bad();
   return write(async c=>{
    const p=await access(c,actor,project,{write:true,manager:true,financial:true}),hash=digest({project:p.id,preview,hashSource,items}),old=await replay(c,p.id,actor,op,hash);if(old)return old;
    const r=await current(c,p.id,'import_preview',preview);if(!r||r.payload.source_sha256!==hashSource)throw missing();
    if(await current(c,p.id,'import_applied',preview)||await one(c,'SELECT id FROM '+schema+'.phases WHERE project_id=$1 LIMIT 1',[p.id]))throw conflict();
    const phases=createExecutionPhases(pool,{transaction:f=>f(c)}),result=[];
    for(let i=0;i<items.length;i++){const x=items[i],created=await phases.create(actor,p.id,{name:x.name,forecast_start:x.start,forecast_finish:x.finish,reason:'Reviewed contract source '+hashSource.slice(0,12)},subOp(op,'phase'+i));result.push(created.id);if(x.budget){const o=subOp(op,'budget'+i);await append(c,p.id,'budget',created.id,1,x.budget,actor,o,digest({project:p.id,source:hashSource,phase:created.id,budget:x.budget}))}}
    return append(c,p.id,'import_applied',preview,1,{source_sha256:hashSource,phase_ids:result,reviewed:true},actor,op,hash)
   })
  },
  export:(actor,project)=>tx(async c=>{
   // One reauthorized serializable snapshot; source amounts use their exact term revision.
   const p=await access(c,actor,project,{financial:true}),exp=await latest(c,p.id,'expense');
   const rows=[['kind','record_id','contract_code','direction','date','amount_minor','currency','scale','tax_basis','source_sha256','source_locator','status','parent_id','second_parent_id','revision','project_id','contract_id','reference_code']];
   for(const e of exp.filter(r=>r.payload.status==='reported')){const v=e.payload;rows.push(['expense',e.record_id,'','payable',v.date,v.amount_minor,v.currency,v.scale,'net',v.source_sha256,v.source_locator,'reported','','',e.revision,p.id,'',''])}
   const ledger=(await c.query("SELECT r.id,r.contract_id,r.reference_code,r.event_kind,r.event_date::text,r.amount_minor::text,r.evidence_sha256,r.evidence_locator,r.parent_id,r.second_parent_id,r.contract_revision,h.contract_code,h.direction,v.currency,v.amount_scale,v.tax_basis FROM "+schema+".finance_reports r JOIN "+schema+".contract_drafts h ON h.project_id=r.project_id AND h.id=r.contract_id JOIN "+schema+".contract_draft_versions v ON v.project_id=r.project_id AND v.contract_id=r.contract_id AND v.revision=r.contract_revision WHERE r.project_id=$1 ORDER BY r.recorded_at,r.id LIMIT 5001",[p.id])).rows;
   if(ledger.length+rows.length>5001)throw fail(422,'Export bound exceeded');
   for(const x of ledger)rows.push([x.event_kind,x.id,x.contract_code,x.direction,x.event_date,x.amount_minor,x.currency,x.amount_scale,x.tax_basis,x.evidence_sha256,x.evidence_locator,'unverified_report',x.parent_id,x.second_parent_id,x.contract_revision,p.id,x.contract_id,x.reference_code]);
   return {csv:csvRows(rows),records:rows.length-1,status:'review_export_not_posted'}
  })
 })
}
export async function executionManagementRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/management\/([^/]+)(?:\/([^/]+))?(?:\/(apply))?$/);if(!m)throw missing();const [,p,k,id,a]=m;
 if(method==='GET'&&!id){if(k==='finance-access')return service.financeAccess(actor,p);if(k==='party')return service.parties(actor,p);if(k==='summary')return service.summary(actor,p);if(k==='performance'){
   const q=url.searchParams;
   if([...q.keys()].some(k=>!['phaseId','billableOnly','feeType'].includes(k)||q.getAll(k).length!==1)||![null,'fixed','hourly'].includes(q.get('feeType'))||!['0','1'].includes(q.get('billableOnly')??'0'))throw bad();
   return service.performance(actor,p,{phaseId:q.get('phaseId'),billableOnly:q.get('billableOnly')==='1',...(q.has('feeType')?{feeType:q.get('feeType')}:{})})
  }if(k==='export')return service.export(actor,p);if(['budget','expense','import_preview'].includes(k))return service.records(actor,p,k)}
 if(method==='POST'&&k==='import_preview'&&!id)return service.preview(actor,p,await body(),operationId);
 if(method==='POST'&&k==='import_preview'&&id&&a)return service.apply(actor,p,id,await body(),operationId);
 if(method==='POST'&&id&&!a&&['party','budget','expense'].includes(k))return service.save(actor,p,k,id,await body(),operationId);
 throw missing()
}
