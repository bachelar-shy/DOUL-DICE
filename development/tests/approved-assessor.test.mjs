import test from 'node:test';
import assert from 'node:assert/strict';
import {createApprovedWorkAssessor} from '../services/decision-engine/approved-assessor.mjs';
import {workDecisionRequest} from '../services/decision-engine/provider-contract.mjs';
const request=workDecisionRequest({text:'Please review the calculations.',language:'en',now:'2026-12-06T07:00:00+07:00'}),context={actor:'fixture',operationId:'fixture-operation'};
test('approved Responses transport uses no storage and validates estimates',async()=>{
 let called=0;const records=[];const assess=createApprovedWorkAssessor({model:'fixture-model',reserve:async r=>{assert.equal(r.kind,'responses');return true},record:async r=>records.push(r),client:{responses:{create:async body=>{called++;assert.equal(body.store,false);assert.equal(body.text.format.strict,true);return {model:'fixture-model',status:'completed',output_text:JSON.stringify({answers:[{name:'new_work',type:'predicate',probability:.9}]})}}}}});
 const v=await assess(request,context);assert.equal(called,1);assert.equal(v.model_version,'fixture-model');assert.equal(records[0].status,'received');assert.equal(records[0].kind,'responses');assert.ok(!JSON.stringify(records).includes('calculations'))
});
test('quota denial does not call provider and invalid output fails closed',async()=>{
 let calls=0;const client={responses:{create:async()=>{calls++;return {status:'completed',output_text:'{"answers":[{"name":"unknown","type":"predicate","probability":1}]}'}}}};
 await assert.rejects(createApprovedWorkAssessor({client,model:'fixture',reserve:async()=>false})(request,context),{status:429});assert.equal(calls,0);
 await assert.rejects(createApprovedWorkAssessor({client,model:'fixture',reserve:async()=>true})(request,context),{status:503});assert.equal(calls,1)
});
