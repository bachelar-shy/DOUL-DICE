// Restricted, append-only reported finance ledger, opt-in only. Not a certification,
// invoice issuer, cash execution or authenticated accounting ledger.
import {randomUUID} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV8} from './v8-common.mjs';
import {actorId,uuid,ver,date,hex,str,exact,digest,bad,missing,conflict,denied,unavailable,one,writeConflict,page,readLimit,fail} from './v4-common.mjs';
const fields='id,project_id,contract_id,contract_revision,event_kind,reference_code,event_date::text AS event_date,due_date::text AS due_date,period_start::text AS period_start,period_end_exclusive::text AS period_end_exclusive,amount_minor::text AS amount_minor,parent_id,second_parent_id,evidence_sha256,evidence_locator,actor_id,recorded_at';
const dto=r=>({...r,contract_revision:Number(r.contract_revision),recorded_at:new Date(r.recorded_at).toISOString(),status:'unverified_report',approval_authorized:false,payment_authorized:false});
const kinds={claim:[],certification:['claim'],invoice:['certification'],credit:['invoice'],cash:[],allocation:['invoice','cash'],allocation_reversal:['allocation'],advance:[],advance_recovery:['certification','advance'],retention_hold:['certification'],retention_release:['certification','retention_hold'],deduction:['certification']};
const units=v=>{if(typeof v!=='string'||!/^[1-9][0-9]{0,29}$/.test(v))throw bad();return v};
const b=v=>BigInt(v);
const sum=(rows,filter)=>rows.filter(filter).reduce((n,r)=>n+b(r.amount_minor),0n);
const type=(r,k)=>r.event_kind===k;
const linked=(r,k,id)=>type(r,k)&&r.parent_id===id;
const check=(cond,msg)=>{if(!cond)throw fail(422,msg)};
const basis=v=>JSON.stringify([v.currency,v.amount_scale,v.tax_basis]);
async function access(c,actor,project,write=false){
 const p=await accessV8(c,actor,project,{write});
 const g=await one(c,'SELECT capability FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[p.id,actor]);
 if(!g||write&&g.capability!=='drafter')throw denied();
 return {...p,can_write:g.capability==='drafter'&&!p.archived_at}
}
async function context(c,p,id){
 const h=await one(c,'SELECT id,direction,contract_code,counterparty_label FROM dice_project_execution.contract_drafts WHERE project_id=$1 AND id=$2',[p,id]);if(!h)throw missing();
 const v=await one(c,'SELECT revision,amount_minor,currency,amount_scale,tax_basis,source_sha256,clause_locator,effective_date::text AS effective_date FROM dice_project_execution.contract_draft_versions WHERE project_id=$1 AND contract_id=$2 ORDER BY revision DESC LIMIT 1',[p,id]);if(!v)throw unavailable();
 return {h,v}
}
async function ledger(c,p,id){
 const {rows}=await c.query('SELECT '+fields+' FROM dice_project_execution.finance_reports WHERE project_id=$1 AND contract_id=$2 ORDER BY recorded_at,id LIMIT 2001',[p,id]);
 if(rows.length>2000)throw fail(422,'Report ledger exceeds review bounds');return rows
}
function input(raw){
 exact(raw,['contract_revision','event_kind','reference_code','event_date','due_date','period_start','period_end_exclusive','amount_minor','parent_id','second_parent_id','evidence_sha256','evidence_locator']);
 const kind=raw.event_kind;if(!Object.hasOwn(kinds,kind))throw bad();
 const x={contract_revision:ver(raw.contract_revision),event_kind:kind,reference_code:str(raw.reference_code,120),event_date:date(raw.event_date),due_date:date(raw.due_date),period_start:date(raw.period_start),period_end_exclusive:date(raw.period_end_exclusive),amount_minor:units(raw.amount_minor),parent_id:raw.parent_id===null?null:uuid(raw.parent_id),second_parent_id:raw.second_parent_id===null?null:uuid(raw.second_parent_id),evidence_sha256:hex(raw.evidence_sha256),evidence_locator:str(raw.evidence_locator,240)};
 if(!x.event_date||(x.period_start===null)!==(x.period_end_exclusive===null)||x.period_start!==null&&(kind!=='claim'||x.period_start>=x.period_end_exclusive||x.period_end_exclusive>x.event_date)||(x.parent_id!==null)!==(kinds[kind].length>=1)||(x.second_parent_id!==null)!==(kinds[kind].length===2))throw bad();
 return x
}
function checkGraph(rows,limit){
 const byId=new Map(rows.map(r=>[r.id,r]));
 const amounts=k=>sum(rows,r=>type(r,k));
 for(const r of rows){
  const expected=kinds[r.event_kind];
  for(const [i,id] of [r.parent_id,r.second_parent_id].entries())if(expected[i]){
   const parent=byId.get(id);check(parent&&parent.event_kind===expected[i]&&parent.event_date<=r.event_date,'Invalid source record or chronology')
  }
  if(type(r,'claim')){
   check(sum(rows,x=>linked(x,'certification',r.id))<=b(r.amount_minor),'Reported certification exceeds claim');
   if(r.period_start!==null)check(!rows.some(x=>x.id!==r.id&&type(x,'claim')&&x.period_start!==null&&x.period_start<r.period_end_exclusive&&r.period_start<x.period_end_exclusive),'Overlapping claim periods')
  }
  if(type(r,'certification')){
   const deducted=sum(rows,x=>x.parent_id===r.id&&['advance_recovery','retention_hold','deduction'].includes(x.event_kind)),released=sum(rows,x=>linked(x,'retention_release',r.id));
   check(deducted<=b(r.amount_minor),'Deductions exceed certification');
   check(sum(rows,x=>linked(x,'invoice',r.id))<=b(r.amount_minor)-deducted+released,'Invoices exceed reported net due')
  }
  if(type(r,'advance'))check(sum(rows,x=>type(x,'advance_recovery')&&x.second_parent_id===r.id)<=b(r.amount_minor),'Advance recovery exceeds recorded advance');
  if(type(r,'retention_hold'))check(sum(rows,x=>type(x,'retention_release')&&x.second_parent_id===r.id)<=b(r.amount_minor),'Release exceeds recorded retention');
  if(type(r,'allocation'))check(sum(rows,x=>linked(x,'allocation_reversal',r.id))<=b(r.amount_minor),'Reversal exceeds allocation');
 }
 const effective=r=>b(r.amount_minor)-sum(rows,x=>linked(x,'allocation_reversal',r.id));
 const allocations=rows.filter(r=>type(r,'allocation'));
 for(const r of rows){
  if(type(r,'invoice')){
   const credit=sum(rows,x=>linked(x,'credit',r.id)),allocated=allocations.filter(x=>x.parent_id===r.id).reduce((n,x)=>n+effective(x),0n);
   check(credit+allocated<=b(r.amount_minor),'Invoice over-allocated or over-credited')
  }
  if(type(r,'cash'))check(allocations.filter(x=>x.second_parent_id===r.id).reduce((n,x)=>n+effective(x),0n)<=b(r.amount_minor),'Cash over-allocated')
 }
 check(amounts('certification')<=limit,'Reported certification exceeds declared contract amount');
}
// An allocation reversal releases funds on its event date, never retroactively.
// Check only the proposed write's affected balances, keeping legacy reports readable.
function checkSettlementDates(rows,proposal){
 if(!type(proposal,'credit')&&!type(proposal,'allocation'))return;
 const byId=new Map(rows.map(r=>[r.id,r]));
 function checkBalance(id,side){
  const limit=b(byId.get(id).amount_minor),daily=new Map();
  for(const row of rows){
   const reversal=type(row,'allocation_reversal');
   const source=reversal?byId.get(row.parent_id):row;
   if(source[side]!==id||(!type(source,'allocation')&&!type(source,'credit')))continue;
   daily.set(row.event_date,(daily.get(row.event_date)??0n)+(reversal?-1n:1n)*b(row.amount_minor));
  }
  let used=0n;
  for(const day of [...daily.keys()].sort()){
   used+=daily.get(day);
   if(day>=proposal.event_date)check(used<=limit,'Settlement exceeds balance on '+day);
  }
 }
 checkBalance(proposal.parent_id,'parent_id');
 if(type(proposal,'allocation'))checkBalance(proposal.second_parent_id,'second_parent_id');
}
function summarize(rows,v,direction){
 const n=k=>sum(rows,r=>type(r,k)),claimed=n('claim'),cert=n('certification'),advance=n('advance'),recover=n('advance_recovery'),held=n('retention_hold'),release=n('retention_release'),deduct=n('deduction'),invoice=n('invoice'),credit=n('credit'),cash=n('cash'),allocated=n('allocation')-n('allocation_reversal');
 const amounts={claimed,certified:cert,uncertified:claimed-cert,advance_reported:advance,advance_unrecovered:advance-recover,retention_balance:held-release,deductions:deduct,net_due:cert-recover-held+release-deduct,invoice_reported:invoice,credit_reported:credit,net_invoiced:invoice-credit,cash_reported:cash,total_reported_cash:cash+advance,allocated,invoice_outstanding:invoice-credit-allocated,unallocated_cash:cash-allocated,unbilled_due:cert-recover-held+release-deduct-invoice+credit,contract_remaining:v.amount_minor===null?null:b(v.amount_minor)-cert};
 return {direction,currency:v.currency,amount_scale:v.amount_scale,tax_basis:v.tax_basis,contract_revision:Number(v.revision),amounts:Object.fromEntries(Object.entries(amounts).map(([k,x])=>[k,x===null?null:x.toString()])),status:'unverified_report_totals',payment_authorized:false,profit_status:'not_computable_without_complete_costs'}
}
async function sameTerms(c,p,id,rows,v){
 if(rows.length&&(!v.currency||v.amount_scale===null||!v.tax_basis||v.amount_minor===null))throw conflict();
 const versions=(await c.query('SELECT revision,currency,amount_scale,tax_basis FROM dice_project_execution.contract_draft_versions WHERE project_id=$1 AND contract_id=$2',[p,id])).rows;
 const map=new Map(versions.map(x=>[Number(x.revision),basis(x)]));
 if(rows.some(r=>map.get(Number(r.contract_revision))!==basis(v)))throw conflict();
}
export function createExecutionFinanceReports(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  record:async(actor,project,contract,raw,operation)=>{
   const id=uuid(contract),x=input(raw),op=uuid(operation);
   return writeConflict(tx,async c=>{
    const p=await access(c,actor,project,true),{v}=await context(c,p.id,id),hash=digest({project:p.id,contract:id,input:x});
    const old=await one(c,'SELECT '+fields+',request_hash FROM dice_project_execution.finance_reports WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();const {request_hash,...r}=old;return dto(r)}
    if(Number(v.revision)!==x.contract_revision)throw conflict();
    check(v.amount_minor!==null&&v.currency!==null&&v.tax_basis!==null&&v.amount_scale!==null&&v.source_sha256&&v.clause_locator&&v.effective_date,'Explicit declared contract basis and source required');
    check(x.event_date>=v.effective_date,'Record predates selected terms');
    const rows=await ledger(c,p.id,id);check(rows.length<2000,'Ledger exceeds review bounds');
    await sameTerms(c,p.id,id,rows,v);
    // Validate proposed graph before inserting; same-project write lock serializes concurrent additions.
    const provisional={...x,id:randomUUID()};const proposed=[...rows,provisional];
    checkGraph(proposed,b(v.amount_minor));
    checkSettlementDates(proposed,provisional);
    const r=await one(c,'INSERT INTO dice_project_execution.finance_reports(project_id,contract_id,contract_revision,event_kind,reference_code,event_date,due_date,period_start,period_end_exclusive,amount_minor,parent_id,second_parent_id,evidence_sha256,evidence_locator,actor_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17) RETURNING '+fields,[p.id,id,x.contract_revision,x.event_kind,x.reference_code,x.event_date,x.due_date,x.period_start,x.period_end_exclusive,x.amount_minor,x.parent_id,x.second_parent_id,x.evidence_sha256,x.evidence_locator,actor,op,hash]);
    return dto(r)
   })
  },
  list:(actor,project,contract,opts)=>tx(async c=>{
   const p=await access(c,actor,project),id=uuid(contract),{h,v}=await context(c,p.id,id),{limit,after}=page(opts);
   const rows=await ledger(c,p.id,id);await sameTerms(c,p.id,id,rows,v);
   if(rows.length)checkGraph(rows,b(v.amount_minor));
   const sorted=rows.filter(r=>!after||r.id>after).sort((a,b)=>a.id.localeCompare(b.id));
   const items=sorted.slice(0,limit).map(dto);return {items,next_cursor:sorted.length>limit?items.at(-1).id:null,summary:summarize(rows,v,h.direction),can_write:p.can_write}
  })
 })
}
export async function executionFinanceReportRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/contract-drafts\/([^/]+)\/reports$/);if(!m)throw missing();
 if(method==='GET')return service.list(actor,m[1],m[2],readLimit(url.searchParams));
 if(method==='POST')return service.record(actor,m[1],m[2],await body(),operationId);
 throw missing()
}
