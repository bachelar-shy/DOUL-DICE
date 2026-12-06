// Additional synthetic calculation obligations. No runtime imports or approvals.
const err=(code,m)=>Object.assign(Error(m),{code});
const bad=m=>{throw err('INVALID_FIXTURE',m)},unresolved=m=>{throw err('UNRESOLVED_TERMS',m)};
const id=x=>{if(typeof x!=='string'||!x.trim()||x.length>200)bad('Explicit ID required');return x};
const units=x=>{if(typeof x!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(x))bad('Explicit integer minor units required');return BigInt(x)};
const day=x=>{if(typeof x!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x))bad('Invalid date');const d=new Date(x+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==x)bad('Invalid date');return x};
const basis=x=>{if(!x||!/^[A-Z]{3}$/.test(x.currency)||!Number.isInteger(x.scale)||x.scale<0||x.scale>6||!['net','gross'].includes(x.tax_basis))unresolved('Explicit currency, scale and tax basis required');return [x.currency,x.scale,x.tax_basis].join(':')};
const same=(a,b)=>{if(basis(a)!==basis(b))unresolved('No implicit conversion')};
const scope=(t,x)=>{for(const k of ['project_id','contract_id','counterparty_id','clause_id'])if(id(t[k])!==id(x[k]))unresolved('Scope mismatch');if(t.direction!==x.direction)unresolved('Direction mismatch');same(t.basis,x.basis)};
function confirmed(t){if(!t||t.confirmed!==true||!(/^[0-9a-f]{64}$/.test(t.document_hash??''))||!['receivable','payable'].includes(t.direction))unresolved('Confirmed source fixture required');id(t.contract_version);day(t.effective_date);scope(t,t);units(t.amount_minor);return t}
const unique=(set,key)=>{id(key);if(set.has(key))bad('Duplicate identity');set.add(key)};
const ratio=(amount,n,d,rounding)=>{if(!Number.isSafeInteger(n)||!Number.isSafeInteger(d)||n<0||d<1||n>d)bad('Invalid explicit units');if(!['floor','half_up','exact'].includes(rounding))unresolved('Explicit rounding required');const num=amount*BigInt(n),den=BigInt(d),q=num/den,r=num%den;if(rounding==='exact'&&r!==0n)unresolved('Nonintegral minor unit');return q+(rounding==='half_up'&&2n*r>=den?1n:0n)};
export function simulateRecurring({terms,evidence,previous_periods,as_of}){
 const t=confirmed(terms),at=day(as_of);if(t.method!=='recurring'||!Array.isArray(previous_periods)||t.proration_unit!=='explicit_contract_units')unresolved('Explicit recurring terms and prior periods required');
 if(evidence?.confirmed!==true||evidence.kind!=='accepted_period')unresolved('Accepted period evidence required');
 scope(t,evidence);if(evidence.contract_version!==t.contract_version)unresolved('Term version mismatch');id(evidence.evidence_id);
 const start=day(evidence.period_start),end=day(evidence.period_end_exclusive);if(start>=end||start<t.effective_date||end>at||day(evidence.evidence_date)<end||evidence.evidence_date>at)unresolved('Period or evidence outside accepted range');
 const seen=new Set([evidence.evidence_id]);for(const p of previous_periods){scope(t,p);if(p.confirmed!==true)unresolved('Unconfirmed prior period');unique(seen,p.evidence_id);const a=day(p.period_start),b=day(p.period_end_exclusive);if(a>=b||b>at||a<end&&start<b)unresolved('Overlapping or invalid period')}
 const earned=ratio(units(t.amount_minor),evidence.accepted_units,evidence.contract_units,t.rounding);
 if(evidence.contract_units!==t.contract_units)unresolved('Denominator must be confirmed contractual basis');
 return {period_start:start,period_end_exclusive:end,earned_minor:earned.toString(),payment_authorized:false}
}
export function selectEffectiveTerms({versions,at,scope:expected}){
 if(!Array.isArray(versions)||!versions.length)unresolved('Explicit version ledger required');const date=day(at),ids=new Set(),active=[];
 for(const x of versions){scope(expected,x);unique(ids,x.contract_version);day(x.effective_date);
  if(!['approved','pending','rejected'].includes(x.approval_state))unresolved('Explicit amendment state required');
  if(x.approval_state==='approved'){confirmed(x);if(x.effective_date<=date)active.push(x)}
 }
 active.sort((a,b)=>b.effective_date.localeCompare(a.effective_date));if(!active.length||active.length>1&&active[0].effective_date===active[1].effective_date)unresolved('No unambiguous effective approved version');
 return {...active[0],payment_authorized:false}
}
export function simulateDeductions({terms,earned_minor,advance_paid_before_minor,advance_recovered_before_minor,retention_held_before_minor,retention_released_before_minor,recover_now_minor,retain_now_minor,release_now_minor,other_deduction_minor,evidence}){
 const t=confirmed(terms);if(evidence?.confirmed!==true||evidence.kind!=='certified_adjustments')unresolved('Confirmed explicit adjustment evidence required');scope(t,evidence);if(evidence.contract_version!==t.contract_version)unresolved('Version mismatch');id(evidence.evidence_id);
 const earned=units(earned_minor),paid=units(advance_paid_before_minor),recovered=units(advance_recovered_before_minor),held=units(retention_held_before_minor),released=units(retention_released_before_minor),rec=units(recover_now_minor),retain=units(retain_now_minor),rel=units(release_now_minor),deduct=units(other_deduction_minor);
 if(earned>units(t.amount_minor)||recovered>paid||rec>paid-recovered||released>held||rel>held-released||rec+retain+deduct>earned)unresolved('Adjustment exceeds eligible balance; correction requires review');
 return {earned_minor:earned.toString(),current_due_minor:(earned-rec-retain-deduct+rel).toString(),advance_unrecovered_minor:(paid-recovered-rec).toString(),retention_balance_minor:(held-released+retain-rel).toString(),payment_authorized:false}
}
// Invoice allocation ledger: only authorized synthetic source facts, one basis,
// explicit credits and reversals. Not general accounting or cash authorization.
export function reconcileInvoiceAllocations({terms,invoices,credits,settlements,allocations,reversals}){
 const t=confirmed(terms);for(const a of [invoices,credits,settlements,allocations,reversals])if(!Array.isArray(a))unresolved('Complete explicit fixture ledger required');
 const seen=new Set(),inv=new Map(),cash=new Map(),al=new Map();
 function verify(x){scope(t,x);if(x.confirmed!==true)unresolved('Unconfirmed ledger evidence');id(x.evidence_id)}
 for(const x of invoices){verify(x);unique(seen,x.id);inv.set(x.id,{amount:units(x.amount_minor),credits:0n,applied:0n})}
 for(const x of credits){verify(x);unique(seen,x.id);const r=inv.get(x.invoice_id);if(!r)unresolved('Unknown invoice');r.credits+=units(x.amount_minor);if(r.credits>r.amount)unresolved('Credit exceeds invoice')}
 for(const x of settlements){verify(x);unique(seen,x.id);cash.set(x.id,{amount:units(x.amount_minor),applied:0n})}
 for(const x of allocations){verify(x);unique(seen,x.id);const i=inv.get(x.invoice_id),s=cash.get(x.settlement_id),n=units(x.amount_minor);if(!i||!s||n===0n)unresolved('Missing allocation source');i.applied+=n;s.applied+=n;al.set(x.id,{i,s,n,reversed:0n})}
 for(const x of reversals){verify(x);unique(seen,x.id);const a=al.get(x.allocation_id),n=units(x.amount_minor);if(!a||n===0n||a.reversed+n>a.n)unresolved('Invalid reversal');a.reversed+=n;a.i.applied-=n;a.s.applied-=n}
 let invoiced=0n,credited=0n,applied=0n,settled=0n;
 for(const x of inv.values()){if(x.applied>x.amount-x.credits)unresolved('Invoice over-allocation');invoiced+=x.amount;credited+=x.credits;applied+=x.applied}
 for(const x of cash.values()){if(x.applied>x.amount)unresolved('Settlement over-allocation');settled+=x.amount}
 if(invoiced-credited>units(t.amount_minor))unresolved('Net invoice total exceeds fixture contract');
 return {invoiced_minor:invoiced.toString(),credits_minor:credited.toString(),net_invoiced_minor:(invoiced-credited).toString(),allocated_minor:applied.toString(),outstanding_minor:(invoiced-credited-applied).toString(),recorded_settlement_minor:settled.toString(),unallocated_settlement_minor:(settled-applied).toString(),payment_authorized:false}
}
