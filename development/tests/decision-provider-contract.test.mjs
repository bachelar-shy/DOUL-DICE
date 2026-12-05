import {test} from 'node:test';import assert from 'node:assert/strict';
import {workDecisionRequest,interpretDecisionAnswers,evaluateProviderFixture,workQuestions} from '../services/decision-engine/provider-contract.mjs';
const req=workDecisionRequest({text:'Synthetic review note',language:'en',now:'2026-12-06T10:00:00+07:00'});
test('provider request carries the stable registry and only explicit manual note',()=>{
 assert.deepEqual(req.questions,workQuestions());assert.equal(req.questions.length,8);
 assert.deepEqual(Object.keys(JSON.parse(req.input)),['perspective','source','language','local_time','note']);
 assert.throws(()=>workDecisionRequest({text:'',language:'en',now:'bad'}),TypeError);
});
test('partial and refused answers remain unavailable; no negative inference',()=>{
 const r=evaluateProviderFixture({request:req,response:{answers:[{type:'predicate',name:'new_work',probability:.96},{type:'refusal',name:'own_action'}]}});
 assert.equal(r.answers.new_work.state,'likely');assert.equal(r.answers.own_action.state,'unavailable');assert.equal(r.answers.followup.state,'unavailable');assert.equal(r.provider_verified,false);assert.equal(r.may_mutate,false)
});
test('duplicate, invalid or unexpected answers fail validation',()=>{
 const a={type:'predicate',name:'new_work',probability:.9};
 for(const x of [[a,a],[{...a,name:'unknown'}],[{...a,probability:2}],[{...a,type:'choice'}],null])assert.throws(()=>interpretDecisionAnswers(x),TypeError);
});
