// Pure calculation candidates for synthetic contract fixtures only.
// Deliberately not imported by runtime routes, no DB, authority, invoice or payment operations.
// Exact integer minor units supplied by caller; no implied taxes, FX, currency scales or rounding.
const invalid=m=>Object.assign(Error(m),{code:'INVALID_FIXTURE'});
const unresolved=m=>Object.assign(Error(m),{code:'UNRESOLVED_TERMS'});
const text=(v,n=200)=>{if(typeof v!=='string'||!v.trim()||v.length>n)throw invalid('Missing explicit identifier');return v};
const units=v=>{if(typeof v!=='string'||!/^(0|[1-9][0-9]{0,29})$/.test(v))throw invalid('Expected nonnegative integer minor units');return BigInt(v)};
const decimalInt=(v,max)=>{if(!Number.isSafeInteger(v)||v<0||v>max)throw invalid('Invalid explicit fraction or scale');return v};
const date=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))throw invalid('Invalid date');const d=new Date(v+'T00:00:00Z');if(Number.isNaN(d.getTime())||d.toISOString().slice(0,10)!==v)throw invalid('Invalid date');return v};
function basis(v){
 if(!v||typeof v!=='object'||!/^[A-Z]{3}$/.test(v.currency)||!['net','gross'].includes(v.tax_basis))throw unresolved('Explicit currency and tax basis required');
 return {currency:v.currency,scale:decimalInt(v.scale,6),tax_basis:v.tax_basis}
}
function sameBasis(a,b){const x=basis(a),y=basis(b);if(x.currency!==y.currency||x.scale!==y.scale||x.tax_basis!==y.tax_basis)throw unresolved('Basis mismatch; no implicit FX or tax conversion')}
function contract(raw){
 if(!raw||raw.confirmed!==true||typeof raw.document_hash!=='string'||!/^[0-9a-f]{64}$/.test(raw.document_hash))throw unresolved('Confirmed signed-source reference required');
 if(!['receivable','payable'].includes(raw.direction))throw invalid('Explicit direction required');
 return {project_id:text(raw.project_id),contract_id:text(raw.contract_id),counterparty_id:text(raw.counterparty_id),contract_version:text(raw.contract_version),clause_id:text(raw.clause_id),effective_date:date(raw.effective_date),direction:raw.direction,basis:basis(raw.basis),amount:units(raw.amount_minor)}
}
function qualifies(c,e,asOf){
 if(!e||e.confirmed!==true||e.project_id!==c.project_id||e.contract_id!==c.contract_id||e.counterparty_id!==c.counterparty_id||e.contract_version!==c.contract_version||e.clause_id!==c.clause_id)throw unresolved('Exact contract and evidence scope required');
 text(e.evidence_id);const observed=date(e.evidence_date);if(observed<c.effective_date||observed>asOf)throw unresolved('Evidence outside applicable term period')
}
function calculatePercent(amount,bps,rounding){
 const n=amount*BigInt(decimalInt(bps,10000)),q=n/10000n,r=n%10000n;
 if(!['floor','half_up','exact'].includes(rounding))throw unresolved('Explicit rounding rule required');
 if(rounding==='exact'&&r)throw unresolved('Fractional minor unit under exact rounding');
 return q+(rounding==='half_up'&&r>=5000n?1n:0n)
}
export function simulateClaim({terms,evidence,prior,as_of}){
 const c=contract(terms),at=date(as_of);if(at<c.effective_date)throw unresolved('Term not effective');
 qualifies(c,evidence,at);
 let earned;
 if(terms.method==='fixed_milestone'){
  if(!['submission','acceptance'].includes(terms.trigger)||evidence.kind!==terms.trigger)throw unresolved('Required milestone trigger not confirmed');
  earned=c.amount
 }else if(terms.method==='cumulative_percent'){
  if(evidence.kind!=='certified_progress')throw unresolved('Certification required');
  earned=calculatePercent(c.amount,evidence.certified_bps,terms.rounding)
 }else throw unresolved('Method not validated in this candidate');
 if(!Array.isArray(prior))throw unresolved('Explicit prior certification ledger required');
 const seen=new Set();let previous=0n;
 for(const p of prior){
  qualifies(c,p,at);sameBasis(c.basis,p.basis);
  const id=text(p.certification_id);if(seen.has(id))throw invalid('Duplicate certification');seen.add(id);
  if(p.kind!=='certified_amount')throw unresolved('Prior receipts or invoices are not certification');
  previous+=units(p.amount_minor)
 }
 if(previous>earned)throw unresolved('Correction or reversal requires separately validated workflow');
 return {direction:c.direction,basis:c.basis,cumulative_minor:earned.toString(),prior_certified_minor:previous.toString(),incremental_minor:(earned-previous).toString(),payment_authorized:false}
}
export function simulateSettlement({terms,requested_minor,certified_minor,invoiced_minor,settled_minor,basis:reportedBasis,due_date,client_receipt_dependency}){
 const c=contract(terms);sameBasis(c.basis,reportedBasis);
 if(client_receipt_dependency!==false)throw unresolved('Only explicitly independent payment conditions tested');
 const requested=units(requested_minor),certified=units(certified_minor),invoiced=units(invoiced_minor),settled=units(settled_minor);
 if(certified>requested||certified>c.amount||invoiced>certified||settled>invoiced)throw unresolved('Unsupported adjustment or settlement ordering');
 return {direction:c.direction,basis:c.basis,due_date:date(due_date),requested_minor:requested.toString(),certified_minor:certified.toString(),disputed_or_unapproved_minor:(requested-certified).toString(),unbilled_minor:(certified-invoiced).toString(),outstanding_invoice_minor:(invoiced-settled).toString(),certified_unsettled_minor:(certified-settled).toString(),settled_minor:settled.toString(),payment_authorized:false}
}
