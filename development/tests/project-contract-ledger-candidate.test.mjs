import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateRecurring,selectEffectiveTerms,simulateDeductions,reconcileInvoiceAllocations} from './fixtures/project-contract-ledger-candidate.mjs';
import {simulateClaim} from './fixtures/project-contract-calculation-candidate.mjs';
const base={project_id:'P',contract_id:'C',counterparty_id:'counterparty',clause_id:'clause',direction:'payable',basis:{currency:'VND',scale:0,tax_basis:'net'}};
const terms={...base,confirmed:true,contract_version:'V1',document_hash:'a'.repeat(64),effective_date:'2026-01-01',amount_minor:'1000',approval_state:'approved'};
const ev={...base,confirmed:true,contract_version:'V1',evidence_id:'fixture-evidence'};
const unresolved={code:'UNRESOLVED_TERMS'},invalid={code:'INVALID_FIXTURE'};
test('C03 candidate: explicit recurring unit denominator, period acceptance and overlap rejection',()=>{
 const t={...terms,method:'recurring',proration_unit:'explicit_contract_units',contract_units:20,rounding:'exact'};
 const e={...ev,kind:'accepted_period',period_start:'2026-02-01',period_end_exclusive:'2026-03-01',evidence_date:'2026-03-01',accepted_units:10,contract_units:20};
 const input={terms:t,evidence:e,previous_periods:[],as_of:'2026-03-02'};
 assert.equal(simulateRecurring(input).earned_minor,'500');
 assert.throws(()=>simulateRecurring({...input,evidence:{...e,contract_units:30}}),unresolved);
 assert.throws(()=>simulateRecurring({...input,previous_periods:[{...e,evidence_id:'prior',period_start:'2026-02-15',period_end_exclusive:'2026-03-01'}]}),unresolved);
 assert.throws(()=>simulateRecurring({...input,evidence:{...e,confirmed:false}}),unresolved)
});
test('C04 candidate: approved effective versions only; historical reproduction and ambiguity',()=>{
 const v2={...terms,contract_version:'V2',effective_date:'2026-03-01',amount_minor:'1200',document_hash:'b'.repeat(64)};
 const pending={...terms,contract_version:'V3',effective_date:'2026-04-01',amount_minor:'1500',approval_state:'pending',confirmed:false};
 const input={versions:[terms,v2,pending],scope:base};
 assert.equal(selectEffectiveTerms({...input,at:'2026-02-01'}).amount_minor,'1000');
 assert.equal(selectEffectiveTerms({...input,at:'2026-05-01'}).amount_minor,'1200');
 assert.throws(()=>selectEffectiveTerms({...input,at:'2026-05-01',versions:[terms,v2,{...v2,contract_version:'V4'}]}),unresolved)
});
test('C07 candidate: explicit advance recovery, retention and release without double-counted earned value',()=>{
 const input={terms,earned_minor:'800',advance_paid_before_minor:'200',advance_recovered_before_minor:'50',retention_held_before_minor:'100',retention_released_before_minor:'20',recover_now_minor:'100',retain_now_minor:'80',release_now_minor:'30',other_deduction_minor:'10',evidence:{...ev,kind:'certified_adjustments'}};
 const r=simulateDeductions(input);
 assert.deepEqual(r,{earned_minor:'800',current_due_minor:'640',advance_unrecovered_minor:'50',retention_balance_minor:'130',payment_authorized:false});
 assert.throws(()=>simulateDeductions({...input,recover_now_minor:'151'}),unresolved);
 assert.throws(()=>simulateDeductions({...input,release_now_minor:'81'}),unresolved)
});
test('C07/C11 candidate: credit, many-to-many payment allocation, reversal and exact reconciliation',()=>{
 const row=(id,amount_minor,other={})=>({...ev,id,amount_minor,...other});
 const input={terms,invoices:[row('i1','100'),row('i2','80')],credits:[row('c1','10',{invoice_id:'i1'})],settlements:[row('s1','70'),row('s2','40')],allocations:[row('a1','60',{invoice_id:'i1',settlement_id:'s1'}),row('a2','10',{invoice_id:'i2',settlement_id:'s1'}),row('a3','30',{invoice_id:'i2',settlement_id:'s2'})],reversals:[row('r1','5',{allocation_id:'a3'})]};
 assert.deepEqual(reconcileInvoiceAllocations(input),{invoiced_minor:'180',credits_minor:'10',net_invoiced_minor:'170',allocated_minor:'95',outstanding_minor:'75',recorded_settlement_minor:'110',unallocated_settlement_minor:'15',payment_authorized:false});
 assert.throws(()=>reconcileInvoiceAllocations({...input,reversals:[row('r2','31',{allocation_id:'a3'})]}),unresolved);
 assert.throws(()=>reconcileInvoiceAllocations({...input,allocations:[...input.allocations,input.allocations[0]]}),invalid);
 assert.throws(()=>reconcileInvoiceAllocations({...input,settlements:[row('s1','70',{basis:{...base.basis,currency:'USD'}}),input.settlements[1]]}),unresolved)
});
test('C12 candidate: derive next claim from exact supplied schedule/evidence and previous certification, no input mutation',()=>{
 const selected=selectEffectiveTerms({versions:[{...terms,method:'cumulative_percent',rounding:'exact'}],at:'2026-03-01',scope:base});
 const evidence={...ev,kind:'certified_progress',evidence_date:'2026-03-01',certified_bps:6500};
 const prior=[{...ev,kind:'certified_amount',evidence_date:'2026-02-01',amount_minor:'400',certification_id:'cert1'}];
 const input={terms:selected,evidence,prior,as_of:'2026-03-01'},before=JSON.stringify(input);
 assert.equal(simulateClaim(input).incremental_minor,'250');assert.equal(JSON.stringify(input),before);
 assert.throws(()=>simulateClaim({...input,evidence:null}),unresolved)
});
