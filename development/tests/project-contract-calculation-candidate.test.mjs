import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateClaim,simulateSettlement} from './fixtures/project-contract-calculation-candidate.mjs';
const basis={currency:'VND',scale:0,tax_basis:'net'};
const terms={confirmed:true,document_hash:'a'.repeat(64),project_id:'synthetic-P',contract_id:'synthetic-C',counterparty_id:'synthetic-owner',contract_version:'V1',clause_id:'clause-1',effective_date:'2026-01-01',direction:'receivable',basis,amount_minor:'100000',method:'cumulative_percent',rounding:'exact'};
const evidence={confirmed:true,project_id:terms.project_id,contract_id:terms.contract_id,counterparty_id:terms.counterparty_id,contract_version:terms.contract_version,clause_id:terms.clause_id,evidence_id:'synthetic-evidence',evidence_date:'2026-03-01',kind:'certified_progress',certified_bps:4000};
const prior={...evidence,kind:'certified_amount',certification_id:'synthetic-cert-1',basis,amount_minor:'40000'};
const claim=(patch={})=>simulateClaim({terms,evidence,prior:[],as_of:'2026-04-01',...patch});
const unconfirmed={code:'UNRESOLVED_TERMS'},invalid={code:'INVALID_FIXTURE'};
test('C01 candidate: explicit fixed milestone trigger and confirmed document reference',()=>{
 const fixed={...terms,method:'fixed_milestone',trigger:'acceptance'};
 assert.throws(()=>claim({terms:fixed,evidence:{...evidence,kind:'submission'}}),unconfirmed);
 assert.equal(claim({terms:fixed,evidence:{...evidence,kind:'acceptance'}}).incremental_minor,'100000');
 assert.throws(()=>claim({terms:{...fixed,confirmed:false},evidence:{...evidence,kind:'acceptance'}}),unconfirmed);
 assert.throws(()=>claim({terms:{...fixed,document_hash:null},evidence:{...evidence,kind:'acceptance'}}),unconfirmed)
});
test('C02 candidate: cumulative 40 then 65 percent less prior certified, not receipts',()=>{
 assert.equal(claim().incremental_minor,'40000');
 const result=claim({evidence:{...evidence,certified_bps:6500},prior:[prior]});
 assert.equal(result.cumulative_minor,'65000');assert.equal(result.incremental_minor,'25000');assert.equal(result.payment_authorized,false);
 assert.throws(()=>claim({prior:[{...prior,kind:'receipt'}]}),unconfirmed);
 assert.throws(()=>claim({evidence:{...evidence,certified_bps:3500},prior:[prior]}),unconfirmed)
});
test('C04/C08 partial candidate: version/date/counterparty scope and duplicate certification',()=>{
 assert.throws(()=>claim({evidence:{...evidence,contract_version:'pending-V2'}}),unconfirmed);
 assert.throws(()=>claim({evidence:{...evidence,counterparty_id:'other'}}),unconfirmed);
 assert.throws(()=>claim({evidence:{...evidence,project_id:'other'}}),unconfirmed);
 assert.throws(()=>claim({evidence:{...evidence,evidence_date:'2025-12-31'}}),unconfirmed);
 assert.throws(()=>claim({terms:{...terms,effective_date:'2026-05-01'}}),unconfirmed);
 assert.throws(()=>claim({evidence:{...evidence,certified_bps:10000},prior:[prior,prior]}),invalid);
 assert.throws(()=>claim({prior:undefined}),unconfirmed)
});
const settlement={terms:{...terms,direction:'payable',contract_id:'synthetic-supplier',counterparty_id:'synthetic-subcontractor'},requested_minor:'100',certified_minor:'80',invoiced_minor:'80',settled_minor:'50',basis,due_date:'2026-05-20',client_receipt_dependency:false};
test('C05 candidate: supplier requested 100, certified 80, recorded paid 50',()=>{
 const r=simulateSettlement(settlement);assert.equal(r.direction,'payable');assert.equal(r.disputed_or_unapproved_minor,'20');assert.equal(r.outstanding_invoice_minor,'30');assert.equal(r.certified_unsettled_minor,'30');assert.equal(r.payment_authorized,false);
 const partial=simulateSettlement({...settlement,invoiced_minor:'60'});assert.equal(partial.unbilled_minor,'20');assert.equal(partial.outstanding_invoice_minor,'10');assert.equal(partial.certified_unsettled_minor,'30');
 assert.throws(()=>simulateSettlement({...settlement,settled_minor:'90'}),unconfirmed)
});
test('C06 candidate: explicit independent receivable and payable dates, unsupported dependency blocked',()=>{
 const client=simulateSettlement({...settlement,terms,due_date:'2026-06-15',settled_minor:'0'});
 const supplier=simulateSettlement(settlement);assert.equal(client.direction,'receivable');assert.equal(client.due_date,'2026-06-15');assert.equal(supplier.due_date,'2026-05-20');
 assert.throws(()=>simulateSettlement({...settlement,client_receipt_dependency:true}),unconfirmed);
 assert.throws(()=>simulateSettlement({...settlement,client_receipt_dependency:undefined}),unconfirmed)
});
test('C10 candidate: basis mismatch, missing rounding rule, exact arithmetic above JS safe range',()=>{
 for(const b of [{...basis,currency:'USD'},{...basis,tax_basis:'gross'},{...basis,scale:2}])assert.throws(()=>simulateSettlement({...settlement,basis:b}),unconfirmed);
 assert.throws(()=>claim({terms:{...terms,rounding:undefined}}),unconfirmed);
 assert.throws(()=>claim({terms:{...terms,amount_minor:'1'},evidence:{...evidence,certified_bps:5000}}),unconfirmed);
 const r=claim({terms:{...terms,amount_minor:'99999999999999999999999999',rounding:'half_up'},evidence:{...evidence,certified_bps:5000}});
 assert.equal(r.cumulative_minor,'50000000000000000000000000');
 assert.throws(()=>simulateSettlement({...settlement,settled_minor:'1.1'}),invalid)
});
