import test from 'node:test';
import assert from 'node:assert/strict';
import {linkedChanges} from '../services/project-execution/linked-schedule.mjs';
const phases=['A','B','C','D'].map(id=>({id,state:'planned',revision:1,forecast_start:'2028-02-23',forecast_finish:'2028-02-28'}));
const nodes=['A','B','C','D'].map(phase_id=>({id:phase_id+'-gate',phase_id,kind:'milestone',forecast_finish:'2028-02-28'}));
const links=[{phase_id:'B',linked_phase_id:'A'},{phase_id:'C',linked_phase_id:'B'}];
const edit={expected_revision:1,forecast_finish:'2028-03-01'};
test('Linked phases preserve offsets across leap day, chained once, unrelated and interior milestones fixed',()=>{
 const data={phases,nodes:[...nodes,{...nodes[0],id:'early',forecast_finish:'2028-02-25'},{...nodes[1],id:'done',state:'complete'}]};
 const r=linkedChanges(data,links,'A',edit);
 assert.equal(r.days,2);assert.deepEqual(r.changes.map(x=>x.item.id),['A-gate','B','B-gate','C','C-gate']);
 assert.ok(r.changes.every(x=>x.finish==='2028-03-01'));
 assert.equal(r.changes[1].start,'2028-02-25');
 assert.equal(data.nodes[0].forecast_finish,'2028-02-28')
});
test('Linked phases can move back, pauses stop their downstream chain',()=>{
 const r=linkedChanges({phases:phases.map(x=>x.id==='C'?{...x,state:'on_hold'}:x),nodes},links,'A',{...edit,forecast_finish:'2028-02-25'});
 assert.equal(r.days,-3);assert.deepEqual(r.changes.map(x=>x.item.id),['A-gate','B','B-gate']);assert.equal(r.changes[1].start,'2028-02-20')
});
test('Reject stale roots, cycles, overflow and absent dates',()=>{
 const f=(p=phases,l=links,e=edit)=>()=>linkedChanges({phases:p,nodes},l,'A',e);
 assert.throws(f(undefined,undefined,{...edit,expected_revision:2}),{status:409});
 assert.throws(f(undefined,[...links,{phase_id:'A',linked_phase_id:'C'}]),{status:422});
 for(const forecast_finish of [null,'9999-12-31'])assert.throws(f(phases.map(x=>x.id==='C'?{...x,forecast_finish}:x)),{status:422})
});
