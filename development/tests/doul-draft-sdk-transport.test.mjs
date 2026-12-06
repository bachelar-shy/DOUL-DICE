import {test} from 'node:test';
import assert from 'node:assert/strict';
import OpenAI from 'openai';
import {createDoulDraftProvider} from '../services/decision-engine/draft-provider.mjs';
// Real installed SDK serialization/parser, synthetic fetch only. The invalid
// origin and explicit fixture fetch prevent external inference or paid use.
test('installed SDK Responses and Decisions wire shapes, no external request',async()=>{
 const calls=[],records=[],reserve=[];
 const extracted={drafts:[{title:'Synthetic drawing review',task_type:'action',category:null,due:null,actor:null,requested_due:null,promise_due:null}],operations:[]};
 const client=new OpenAI({apiKey:'fixture-not-live',baseURL:'https://fixture.invalid/v1',maxRetries:0,fetch:async(url,init)=>{
  const u=new URL(typeof url==='string'||url instanceof URL?url:url.url),body=JSON.parse(init.body);
  assert.equal(u.origin,'https://fixture.invalid');assert.equal(init.method,'POST');
  calls.push(u.pathname);
  assert.ok(!JSON.stringify(body).includes('PRIVATE_TASK_FIXTURE'));
  if(u.pathname==='/v1/responses'){
   assert.equal(body.store,false);assert.equal(body.text.format.strict,true);
   assert.equal(body.model,'fixture-responses-model');
   return Response.json({id:'resp_fixture',object:'response',status:'completed',model:'fixture-responses-model',output:[{id:'msg_fixture',type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:JSON.stringify(extracted),annotations:[]}]}],usage:{input_tokens:42,output_tokens:18,total_tokens:60}})
  }
  assert.equal(u.pathname,'/v1/decisions');assert.equal(body.model,'gpt-6-luna');assert.equal(body.questions.length,8);assert.ok(!body.input.includes('categories'));
  return Response.json({id:'decision_fixture',model:'gpt-6-luna',answers:[{type:'predicate',name:'own_action',probability:.96}]})
 }});
 const provider=createDoulDraftProvider({client,model:'fixture-responses-model',allowShadow:true,reserve:async x=>{reserve.push(x);return true},record:r=>records.push(r)});
 const result=await provider({text:'Synthetic review drawing tomorrow',language:'en',now:'2026-12-06T10:00:00+07:00',categories:[],own:[{title:'PRIVATE_TASK_FIXTURE'}]});
 assert.deepEqual(calls,['/v1/responses','/v1/decisions']);assert.equal(reserve.length,2);assert.equal(records.length,2);
 assert.equal(records[0].usage.input_tokens,42);
 assert.deepEqual(result.drafts,extracted.drafts);
 assert.equal(result.decision_advisory.answers.own_action.state,'likely');assert.equal(result.decision_advisory.may_mutate,false)
});
