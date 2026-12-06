import test from 'node:test';
import assert from 'node:assert/strict';
import {rankExistingWork as rank,deadlineEvidence as deadline} from '../services/decision-engine/existing-work-evidence.mjs';
const rows=[{task_id:'a',revision:3,title:'ALPHA-01 steel calculation'},{task_id:'b',revision:1,title:'ALPHA-01 waterproofing'}];
test('shared project code alone cannot match an existing task',()=>{assert.deepEqual(rank('ALPHA-01 steel calculation revision',rows).map(x=>x.task_id),['a']);assert.deepEqual(rank('ALPHA-01',rows),[])});
test('Vietnamese and Korean normalized evidence; no raw matched terms',()=>{const result=rank('Kiểm tra bản vẽ kết cấu. 철골 계산 수정', [{task_id:'v',revision:2,title:'bản vẽ kết cấu'},{task_id:'k',revision:1,title:'철골 계산'}]);assert.equal(result.length,2);assert.ok(result.every(x=>!x.identity_confirmed));assert.ok(!JSON.stringify(result).includes('철골'))});
test('only outstanding deadlines, no confirmed project risk',()=>{const t={task_id:'a',revision:2,status:'hold',due_at:'2026-12-05T00:00:00Z'};assert.equal(deadline(t,'2026-12-06T00:00:00Z').confirmed_risk,false);assert.equal(deadline({...t,status:'done'},'2026-12-06T00:00:00Z'),null);assert.equal(deadline(t,'2026-12-04T00:00:00Z'),null);assert.throws(()=>deadline(t,'2026-12-06'))});
