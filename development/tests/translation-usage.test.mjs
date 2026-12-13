import test from 'node:test';
import assert from 'node:assert/strict';
import {translationUsage,createTranslationUsageMeter} from '../services/translation-usage.mjs';
import {makeOpenAITranslationProvider} from '../services/openai-translation.mjs';
const response=(u,more={})=>({status:'completed',model:'gpt-6-luna',service_tier:'default',usage:u,...more});
const tokens={input_tokens:1000,input_tokens_details:{cached_tokens:200},output_tokens:250,output_tokens_details:{reasoning_tokens:100}};
test('standard Luna estimate uses exact nano dollars; reasoning included once, cached input discounted',()=>{
 const u=translationUsage(response(tokens));
 assert.deepEqual(u,{input_tokens:1000,cached_input_tokens:200,output_tokens:250,estimated_nano_usd:207000n});
 assert.equal(translationUsage(response({...tokens,input_tokens_details:undefined})).estimated_nano_usd,225000n);
 assert.equal(translationUsage(response({input_tokens:0,output_tokens:0})).estimated_nano_usd,0n);
});
test('missing, malformed, and unsupported usage cannot masquerade as free',()=>{
 for(const u of [undefined,{input_tokens:-1,output_tokens:1},{input_tokens:1,output_tokens:1,input_tokens_details:{cached_tokens:2}},{input_tokens:'10',output_tokens:1}])assert.equal(translationUsage(response(u)),null);
 for(const more of [{model:'other'},{service_tier:'priority'},{service_tier:'flex'}])assert.equal(translationUsage(response(tokens,more)).estimated_nano_usd,null);
 assert.equal(translationUsage(response({...tokens,input_tokens_details:{cached_tokens:100,cache_write_tokens:200}})).estimated_nano_usd,null);
});
test('usage meter cannot turn neutral text or rejected input into a billable call',async()=>{
 let n=0,recorded=0;
 const p=makeOpenAITranslationProvider({client:{responses:{create:async()=>{n++;return response(tokens,{output_text:JSON.stringify({units:[{index:0,source:'ko',text:'Vui lòng xem bản vẽ.'}]})})}}},usageMeter:{track:async call=>{recorded++;return call()}}});
 await p('35%','vi');await assert.rejects(p('','vi'));
 assert.equal(n,0);assert.equal(recorded,0);
 await p('도면을 확인하세요.','vi');assert.equal(n,1);assert.equal(recorded,1);
});
test('missing metering migration does not disrupt translation and is explicitly unavailable',async()=>{
 const meter=createTranslationUsageMeter({query:async()=>({rows:[{ready:false}]})},{onError:()=>{}});
 assert.equal(await meter.start(),false);
 const out=await meter.track(async()=>response(tokens));
 assert.equal(out.usage,tokens);
 assert.deepEqual(await meter.status(),{available:false,tracking_errors:0,unrecorded_attempts:1});
});
