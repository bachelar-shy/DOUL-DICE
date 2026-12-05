import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createTaskDraftAnalyzer} from '../services/tasks/task-drafts.mjs';
const now=new Date('2026-12-06T03:00Z'),clock=()=>now;
const categories=[{id:'general',name:'General',project_id:null}];
const draft={title:'Fixture draft',task_type:'action',category:'general',due:'2026-12-07T15:00'};
const note={text:'Synthetic manual note',language:'en'};
test('draft analysis is opt-in, scoped and never an executable task command',async()=>{
 assert.equal(createTaskDraftAnalyzer(),null);
 const analyze=createTaskDraftAnalyzer({clock,catalog:async()=>({categories}),provider:async input=>{
  assert.deepEqual(input.own,[]);assert.equal(input.text,note.text);assert.equal(input.now,'2026-12-06T10:00:00+07:00');
  return {drafts:[draft],operations:[{target_id:'ignored',intent:'complete'}]}
 }});
 const result=await analyze('fixture-a',note);
 assert.equal(result.drafts[0].requires_confirmation,true);assert.equal(result.other_operations,1);
 assert.equal(result.operations,undefined);assert.equal(result.drafts[0].due,'2026-12-07T15:00');
 await assert.rejects(analyze('fixture-a',{...note,language:'unknown'}),{status:400})
});
test('draft analysis rejects revoked categories and leaves malformed due for review',async()=>{
 let n=0;
 const revoked=createTaskDraftAnalyzer({clock,catalog:async()=>({categories:++n===1?categories:[]}),provider:async()=>({drafts:[draft],operations:[]})});
 await assert.rejects(revoked('fixture-a',note),{status:503});
 const invalidDate=createTaskDraftAnalyzer({clock,catalog:async()=>({categories}),provider:async()=>({drafts:[{...draft,due:'2026-02-30T15:00'}],operations:[]})});
 assert.equal((await invalidDate('fixture-a',note)).drafts[0].due,null);
});
test('simultaneous draft calls are bounded before catalog resolution',async()=>{
 let release;const wait=new Promise(r=>{release=r});
 const analyze=createTaskDraftAnalyzer({clock,catalog:async()=>{await wait;return {categories}},provider:async()=>({drafts:[draft],operations:[]})});
 const first=analyze('fixture-a',note);await assert.rejects(analyze('fixture-a',note),{status:429});release();assert.equal((await first).drafts.length,1)
});
