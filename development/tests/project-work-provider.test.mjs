import test from 'node:test';
import assert from 'node:assert/strict';
import {createProjectWorkProvider as create} from '../services/decision-engine/project-work-provider.mjs';
const args={actor:'fixture',decisionId:'decision',decisionRevision:2,projectId:'project',language:'en',now:'2026-12-06T06:00:00Z',taskRefs:[],operationId:'10000000-0000-4000-8000-000000000001'};
const context={text:'Fixture review',decision_id:'decision',decision_revision:2,project_id:'project',project_revision:1,source:{module:'mail',object_id:'source',revision:1},source_hash:'fixture-hash'};
function fixture({value=context,allowed=true,result={model_version:'fixture-v1',answers:[{type:'predicate',name:'new_work',probability:.9}]}}={}){
 const events=[];
 const service={prepareWorkEvidence:async()=>{events.push('source');return value},claimWorkAssessment:async()=>{events.push('claim');return {replayed:false,fingerprint:'fixture-receipt'}},recordWorkAdvisory:async(...v)=>{events.push('journal');return v[4]}};
 const provider=create({service,authorize:async()=>{events.push('authorize');return allowed},assess:async request=>{events.push('assess');assert.ok(request.questions.length);return result}});
 return {provider,events}
}
test('provider authorization occurs before assessment; no default transport',async()=>{const {provider,events}=fixture({allowed:false});await assert.rejects(provider.propose(args),{status:403});assert.deepEqual(events,['source','authorize']);assert.throws(()=>create({}))});
test('invalid operation and oversized evidence do not reach provider',async()=>{const x=fixture();await assert.rejects(x.provider.propose({...args,operationId:'invalid'}),{status:400});assert.deepEqual(x.events,[]);const y=fixture({value:{...context,text:'x'.repeat(1501)}});await assert.rejects(y.provider.propose(args),{status:422});assert.deepEqual(y.events,['source'])});
test('malformed model answers never enter evidence journal',async()=>{const x=fixture({result:{model_version:'fixture',answers:[{type:'predicate',name:'invalid',probability:.9}]}});await assert.rejects(x.provider.propose(args),TypeError);assert.deepEqual(x.events,['source','authorize','claim','assess'])});
test('valid evidence bound to exact source, reviewed project and model version',async()=>{const x=fixture(),r=await x.provider.propose(args);assert.deepEqual(x.events,['source','authorize','claim','assess','journal']);assert.equal(r.source_hash,context.source_hash);assert.equal(r.project_decision_revision,2);assert.equal(r.project_revision,1);assert.equal(r.model_version,'fixture-v1')});

test('completed command replay returns current advisory without provider call',async()=>{let calls=0;const service={prepareWorkEvidence:async()=>context,claimWorkAssessment:async()=>({replayed:true,advisory:{id:'existing'}}),recordWorkAdvisory:async()=>{throw Error('Unexpected write')}};const provider=create({service,authorize:async()=>true,assess:async()=>{calls++;throw Error('Unexpected call')}});assert.deepEqual(await provider.propose(args),{id:'existing'});assert.equal(calls,0)});
