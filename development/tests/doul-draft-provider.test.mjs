import {test} from 'node:test';import assert from 'node:assert/strict';
import {createDoulDraftProvider} from '../services/decision-engine/draft-provider.mjs';
const input={text:'Review fixture drawing tomorrow',language:'en',now:'2026-12-06T10:00:00+07:00',categories:[{id:'fixture',name:'Fixture',kind:'general'}],own:[{title:'private existing record'}]};
const draft={drafts:[{title:'Review fixture drawing',task_type:'action',category:'fixture',due:null,actor:null,requested_due:null,promise_due:null}],operations:[]};
const reply={status:'completed',output_text:JSON.stringify(draft),usage:{input_tokens:10,output_tokens:20}};
test('Responses structured extraction and optional Decisions use the actual SDK method contract',async()=>{
 const calls=[],metrics=[];
 const client={responses:{async create(request,options){calls.push('responses');assert.equal(request.store,false);assert.equal(request.text.format.strict,true);assert.ok(!request.input.includes('private existing record'));assert.equal(options.maxRetries,0);return reply}},decisions:{async create(request,options){calls.push('decisions');assert.equal(request.model,'gpt-6-luna');assert.equal(request.questions.length,8);assert.ok(!request.input.includes('categories'));return {model:'gpt-6-luna',answers:[{type:'predicate',name:'own_action',probability:.99}]}}}};
 const provider=createDoulDraftProvider({client,model:'fixture-model',allowShadow:true,reserve:async()=>true,record:r=>metrics.push(r)});
 const r=await provider(input);assert.deepEqual(calls,['responses','decisions']);assert.deepEqual(r.drafts,draft.drafts);assert.equal(r.decision_advisory.answers.own_action.state,'likely');assert.equal(r.decision_advisory.may_mutate,false);assert.equal(metrics.length,2);assert.ok(!JSON.stringify(metrics).includes(input.text));
});
test('shadow failure, refusal or quota never removes the baseline; disabled shadow does not call Decisions',async()=>{
 const client={responses:{create:async()=>reply},decisions:{create:async()=>{throw Error('fixture unavailable')}}};
 const p=createDoulDraftProvider({client,model:'fixture',allowShadow:true,reserve:async()=>true});
 assert.deepEqual((await p(input)).drafts,draft.drafts);assert.equal((await p(input)).decision_advisory,null);
 const q=createDoulDraftProvider({client,model:'fixture',allowShadow:true,reserve:async({kind})=>kind==='responses'});
 assert.deepEqual((await q(input)).drafts,draft.drafts);
 const disabled=createDoulDraftProvider({client:{responses:client.responses},model:'fixture',reserve:async()=>true});
 assert.deepEqual((await disabled(input)).drafts,draft.drafts);
});
test('quota refusal blocks external calls and incomplete/malformed output cannot be applied',async()=>{
 let n=0;
 const p=createDoulDraftProvider({client:{responses:{create:async()=>{n++;return reply}}},model:'fixture',reserve:async()=>false});
 await assert.rejects(p(input),{status:429});assert.equal(n,0);
 for(const response of [{...reply,status:'incomplete'},{...reply,output_text:'invalid'},{...reply,output_text:'{"drafts":[]}'}]){
  const q=createDoulDraftProvider({client:{responses:{create:async()=>response}},model:'fixture',reserve:async()=>true});
  await assert.rejects(q(input),{status:503})
 }
});
