import {test} from 'node:test';import assert from 'node:assert/strict';
import {duplicateDraftHints} from '../services/tasks/draft-duplicates.mjs';
test('normalized matches are advisory and restricted to category/type',()=>{
 const d={title:'Review  DRAWING!',category:'c',task_type:'action'};
 const rows=[{id:'1',title:'review drawing',category:'c',task_type:'action',due:'2026-12-07'},{id:'2',title:'review drawing',category:'other',task_type:'action'},{id:'3',title:'review drawing',category:'c',task_type:'followup'}];
 const result=duplicateDraftHints([d],rows);assert.equal(result.length,1);assert.deepEqual(result[0].possible_duplicates,[{id:'1',due:'2026-12-07'}]);assert.equal(result[0].requires_confirmation,true);
});
