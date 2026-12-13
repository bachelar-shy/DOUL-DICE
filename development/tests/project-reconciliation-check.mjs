import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {createExecutionFinanceDrafts} from '../services/project-execution/finance-drafts.mjs';
import {createExecutionFinanceReports} from '../services/project-execution/finance-reports.mjs';
import {reconcileAccounting} from '../apps/web/project-execution/management-ui.js';

export async function checkReconciliation({runtimePool,manager,member,R,service}){
 const finance=createExecutionFinanceDrafts(runtimePool),ledger=createExecutionFinanceReports(runtimePool);
 for(const direction of ['receivable','payable']){
  const terms={expected_revision:0,amount_minor:'1000',currency:'VND',amount_scale:0,tax_basis:'net',source_sha256:'c'.repeat(64),clause_locator:'Fixture only',effective_date:'2026-12-01',terms_note:'Review',reason:'Synthetic'};
  const {id}=await finance.create(manager,R,{direction,contract_code:'ACC-'+direction,counterparty_label:'Sample',version:terms},op());
  const add=async(kind,n,a=null,b=null)=>ledger.record(manager,R,id,{contract_revision:1,event_kind:kind,reference_code:'ACC-'+kind,event_date:'2026-12-10',due_date:null,period_start:null,period_end_exclusive:null,amount_minor:String(n),parent_id:a,second_parent_id:b,evidence_sha256:'d'.repeat(64),evidence_locator:'A, "B"'},op());
  const claim=await add('claim',900),cert=await add('certification',800,claim.id),adv=await add('advance',100);
  await add('advance_recovery',50,cert.id,adv.id);
  const hold=await add('retention_hold',50,cert.id);await add('retention_release',10,cert.id,hold.id);
  await add('deduction',10,cert.id);
  const inv=await add('invoice',650,cert.id),cash=await add('cash',400),alloc=await add('allocation',350,inv.id,cash.id);
  await add('allocation_reversal',30,alloc.id);await add('credit',20,inv.id);
  await assert.rejects(add('allocation',81,inv.id,cash.id),{status:422});
  const x=(await service.summary(manager,R)).contracts.find(c=>c.id===id);
  assert.equal(x.direction,direction);
  assert.deepEqual(['claimed','certified','advance_balance','retained','net_due','unbilled','net_invoiced','allocated_cash','outstanding','unallocated'].map(k=>x[k+'_minor']),['900','800','50','40','700','70','630','320','310','80']);
  const a=(await ledger.list(manager,R,id,{limit:1})).summary.amounts;
  assert.equal(x.outstanding_minor,a.invoice_outstanding);assert.equal(x.net_due_minor,a.net_due);
 }
 const {csv,records}=await service.export(manager,R);
 assert.equal(records,24);assert.equal(reconcileAccounting(csv,'\uFEFF'+csv,R).matched,24);
 assert.equal(reconcileAccounting(csv,csv.replace('"650"','"651"'),R).differences[0].delta_minor,'1');
 await assert.rejects(service.export(member,R),{status:403});
 assert.equal((await service.export(manager,R)).csv,csv);
 console.log('PASS P2 DICE CSV 24 events AR/AP, claim, release, recovery, credit, reversal, allocation and exact outstanding balances; no posting');
}
