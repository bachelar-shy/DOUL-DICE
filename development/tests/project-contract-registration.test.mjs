import test from 'node:test';
import assert from 'node:assert/strict';
import {contractSource,extractRegistration} from '../services/project-execution/contract-intake.mjs';
test('contract registration extraction stays explicit, multilingual, and ambiguous values excluded',async()=>{
 const source=await contractSource({format:'text',name:'Synthetic contract',text:'프로젝트명: 검토용 프로젝트\nMã dự án: QA-01\nProject Code: QA-02\n착수일: 2026-02-30\nFee: VND 1000'});
 const r=extractRegistration(source);
 assert.deepEqual(r.candidates.map(x=>[x.field,x.value]),[['name','검토용 프로젝트']]);assert.deepEqual(r.ambiguous,['code']);assert.equal(r.requires_review,true);assert.match(r.source_sha256,/^[a-f0-9]{64}$/)
});
test('explicit ISO date and identical repeated labels are safe candidates',async()=>{
 const source=await contractSource({format:'text',name:'Synthetic contract',text:'Project name: QA\nProject name: QA\nCommencement date: 2028-02-29'});
 assert.deepEqual(extractRegistration(source).candidates.map(x=>[x.field,x.value]),[['name','QA'],['start_date','2028-02-29']])
});
