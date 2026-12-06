import {test} from 'node:test';import assert from 'node:assert/strict';
import {createTaskDraftAnalyzer} from '../services/tasks/task-drafts.mjs';
const p='00000000-0000-4000-8000-000000000005',q='00000000-0000-4000-8000-000000000006';
const categories=[{id:'a',name:'A',project_id:p},{id:'b',name:'B',project_id:q},{id:'g',name:'General',project_id:null}];
const note={text:'Fixture manual note',language:'en',project_id:p};
test('project context scopes candidates locally, preserves UUID and never sends project registry',async()=>{
 const analyze=createTaskDraftAnalyzer({catalog:async()=>({projects:[{id:p,name:'Hidden registry metadata',archived_at:null},{id:q,archived_at:null}],categories}),provider:async input=>{
  assert.deepEqual(input.categories.map(c=>c.id),['a']);assert.ok(!JSON.stringify(input).includes(p));assert.ok(!JSON.stringify(input).includes('Hidden registry metadata'));
  return {drafts:[{title:'Fixture',task_type:'action',category:'a'}],operations:[]}
 }});
 assert.equal((await analyze('fixture',note)).drafts[0].project_id,p)
});
test('missing, archived or revoked selected project denied before proposal',async()=>{
 let n=0,calls=0;
 const analyze=createTaskDraftAnalyzer({catalog:async()=>({projects:++n===1?[{id:p,archived_at:null}]:[],categories}),provider:async()=>{calls++;return {drafts:[{title:'Fixture',task_type:'action',category:'a'}],operations:[]}}});
 await assert.rejects(analyze('fixture',note),{status:403});assert.equal(calls,1);
 await assert.rejects(analyze('fixture',note),{status:403});assert.equal(calls,1);
});
test('explicit null project limits candidates to unassigned; no invented association',async()=>{
 const analyze=createTaskDraftAnalyzer({catalog:async()=>({projects:[{id:p}],categories}),provider:async input=>{
  assert.deepEqual(input.categories.map(c=>c.id),['g']);return {drafts:[{title:'Fixture',task_type:'action',category:'g'}],operations:[]}
 }});
 assert.equal((await analyze('fixture',{...note,project_id:null})).drafts[0].project_id,null);
});
