import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {extractContract} from '../services/project-execution/contract-intake.mjs';
import {createExecutionFinanceReports} from '../services/project-execution/finance-reports.mjs';

test('contract intake never guesses a partial fee or a date pair among contradictory dates',()=>{
 for(const fee of ['VND 1 000 000','USD 20 or EUR 30','VND 1\u00a0000','USD 500 + VAT']){
  const text='Phase: Scope | 2026-01-01 | 2026-02-30 | 2026-03-01 | '+fee;
  const [p]=extractContract({text}).candidates;
  assert.equal(p.amount_major,null);assert.equal(p.currency,null);
  assert.equal(p.start,null);assert.equal(p.finish,null);assert.equal(p.evidence,text);
 }
});
test('contract intake accepts a whole fee and rejects either invalid endpoint',()=>{
 for(const pair of ['2026-02-30 | 2026-03-01','2026-03-01 | 2026-02-30']){
  const [p]=extractContract({text:'단계: 설계 | '+pair+' | VND 999999999999999999'}).candidates;
  assert.equal(p.amount_major,'999999999999999999');assert.equal(p.start,null);assert.equal(p.finish,null);
 }
});

// Exercise the real report service against an in-memory query fixture, never a live pool.
function settlement(){
 const project=randomUUID(),contract=randomUUID(),rows=[];
 const v={revision:1,amount_minor:'200',currency:'VND',amount_scale:0,tax_basis:'net',source_sha256:'a'.repeat(64),clause_locator:'Fixture',effective_date:'2026-01-01'};
 const input=(event_kind,event_date,parent_id=null,second_parent_id=null)=>({event_kind,event_date,parent_id,second_parent_id,contract_revision:1,reference_code:randomUUID(),amount_minor:'100',period_start:null,period_end_exclusive:null,due_date:null,evidence_sha256:'a'.repeat(64),evidence_locator:'fixture'});
 function seed(kind,day,parent,second){
  const r={...input(kind,day,parent,second),id:randomUUID()};
  rows.push(r);return r.id;
 }
 const day='2026-01-01',claim=seed('claim',day),cert=seed('certification',day,claim);
 const invoice=seed('invoice',day,cert),cash=seed('cash',day);
 const allocation=seed('allocation','2026-01-02',invoice,cash);
 seed('allocation_reversal','2026-01-10',allocation);
 const query=async sql=>{
  if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql)||sql.includes('operation_id=$2'))return {rows:[]};
  if(sql.includes('public.users'))return {rows:[{id:'tester'}]};
  if(sql.includes('dice_tasks.projects'))return {rows:[{id:project}]};
  if(sql.includes('to_regclass'))return {rows:[{ready:true}]};
  if(sql.includes('schema_version'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.includes('finance_grants'))return {rows:[{capability:'drafter'}]};
  if(sql.includes('contract_drafts'))return {rows:[{id:contract}]};
  if(sql.includes('contract_draft_versions'))return {rows:[v]};
  if(sql.startsWith('INSERT INTO dice_project_execution.finance_reports'))return {rows:[{recorded_at:'2026-01-20',contract_revision:1}]};
  if(sql.includes('finance_reports'))return {rows};
  throw Error(sql);
 };
 const service=createExecutionFinanceReports({connect:async()=>({query,release(){}})});
 return {seed,invoice,cash,record:(...args)=>service.record('tester',project,contract,input(...args),randomUUID())};
}
test('invoice credit cannot spend a future reversal',async()=>{
 const {record,invoice}=settlement();
 await assert.rejects(record('credit','2026-01-05',invoice),{status:422});
});
test('allocation cannot spend future cash availability on another invoice',async()=>{
 const {record,seed,cash}=settlement(),day='2026-01-01';
 const invoice=seed('invoice',day,seed('certification',day,seed('claim',day)));
 await assert.rejects(record('allocation','2026-01-05',invoice,cash),{status:422});
});
test('same-day reversal can free both sides, with no payment authority',async()=>{
 const {record,invoice,cash}=settlement();
 assert.equal((await record('allocation','2026-01-10',invoice,cash)).payment_authorized,false);
});
