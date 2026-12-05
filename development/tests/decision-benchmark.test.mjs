import {test} from 'node:test';import assert from 'node:assert/strict';
import {evaluateBenchmark} from '../services/decision-engine/benchmark.mjs';
const rows=[
 {id:'ko-1',language:'ko',expected:{new_work:true,own_action:true},scores:{new_work:.99,own_action:.95}},
 {id:'vi-1',language:'vi',expected:{new_work:true,own_action:false},scores:{new_work:.05,own_action:.9,information_only:.99}},
 {id:'en-1',language:'en',expected:{new_work:true,own_action:null},scores:{new_work:.5}},
 {id:'en-2',language:'en',expected:{new_work:false},scores:{new_work:.01}}
];
test('metrics count abstention against recall and do not treat unknown reference as negative',()=>{
 const r=evaluateBenchmark(rows);
 assert.equal(r.cases,4);assert.deepEqual(r.languages,{ko:1,vi:1,en:2});
 const w=r.labels.new_work;
 assert.equal(w.tp,1);assert.equal(w.fn,1);assert.equal(w.tn,1);assert.equal(w.abstain_positive,1);assert.equal(w.recall,1/3);assert.equal(w.coverage,.75);
 assert.equal(r.labels.own_action.fp,1);assert.equal(r.labels.own_action.unknown,2);
 assert.deepEqual(r.hypothetical_false_suppression,{count:1,positive_work:3,rate:1/3});
 assert.equal(r.labels.followup.precision,null);
});
test('duplicates, unknown labels and invalid truth values fail closed',()=>{
 assert.throws(()=>evaluateBenchmark([rows[0],rows[0]]),TypeError);
 assert.throws(()=>evaluateBenchmark([{...rows[0],expected:{unknown:true}}]),TypeError);
 assert.throws(()=>evaluateBenchmark([{...rows[0],expected:{new_work:'true'}}]),TypeError);
});
