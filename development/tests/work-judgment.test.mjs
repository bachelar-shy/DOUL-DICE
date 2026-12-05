import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluateWorkJudgments,WORK_CRITERIA,RULESET_VERSION} from '../services/decision-engine/work-judgment.mjs';
test('stable versioned registry has eight independent criteria',()=>{
 assert.equal(WORK_CRITERIA.length,8);
 assert.equal(new Set(WORK_CRITERIA.map(x=>x.id)).size,8);
 assert.ok(WORK_CRITERIA.every(x=>x.criterion&&x.counterexample&&Object.isFrozen(x)));
});
test('mixed execution and followup obligations are both preserved',()=>{
 const r=evaluateWorkJudgments({new_work:.99,own_action:.96,followup:.95,multiple_obligations:.97,information_only:.01});
 assert.equal(r.ruleset,RULESET_VERSION);
 assert.equal(r.answers.own_action.state,'likely');
 assert.equal(r.answers.followup.state,'likely');
 assert.equal(r.answers.missing_information.state,'unavailable');
 assert.equal(r.requires_review,true);
 assert.equal(r.may_mutate,false);
 assert.equal(r.may_suppress_drafts,false);
});
test('missing or uncertain evidence is not a negative classification',()=>{
 const r=evaluateWorkJudgments({new_work:.5,own_action:null,followup:0.02});
 assert.equal(r.answers.new_work.state,'uncertain');
 assert.equal(r.answers.own_action.state,'unavailable');
 assert.equal(r.answers.followup.state,'unlikely');
 assert.ok(r.review_reasons.includes('incomplete_or_uncertain_judgment'));
});
test('contradictory information and work remains reviewable',()=>{
 const r=evaluateWorkJudgments({information_only:.99,new_work:.99});
 assert.deepEqual(r.contradictions,['information_with_obligation']);
 assert.equal(r.may_suppress_drafts,false);
});
test('existing task change does not claim identity or authority',()=>{
 const r=evaluateWorkJudgments({existing_task_change:.99,new_work:.01});
 assert.ok(r.review_reasons.includes('existing_task_identity_unconfirmed'));
 assert.equal(r.may_mutate,false);
});
test('malformed judgments and invalid threshold rejected',()=>{
 for(const input of [{new_work:'0.9'},{new_work:NaN},{new_work:1.01},{unexpected:0.9},{new_work:undefined},null,[]])assert.throws(()=>evaluateWorkJudgments(input),TypeError);
 assert.throws(()=>evaluateWorkJudgments({},{threshold:.5}),TypeError);
});
