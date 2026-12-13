import test from 'node:test';
import assert from 'node:assert/strict';
import {createTranslation} from '../services/translation.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
test('cache-only restoration never invokes provider on miss, honors revision, membership and persisted result',async()=>{
 let calls=0,rev=0,allowed=true,stored=null,verify=0;
 const provider=Object.assign(async()=>{calls++;return {text:'도면을 확인하세요.',source:'vi'}},{providerName:'openai',cacheNamespace:'fixture'});
 const make=()=>createTranslation({provider,readMessage:async()=>{if(!allowed)throw fail(403,'Revoked');return {text:'Kiểm tra bản vẽ '+rev,revision:rev,membership_epoch:'epoch'}},persistentCache:{
  get:async c=>stored?.revision===c.revision?stored.result:null,
  set:async(c,result)=>{stored={revision:c.revision,result}}
 }});
 let s=make();
 const call=data=>s.message('general','minh','msg',{target:'ko',...data},async()=>{verify++});
 assert.deepEqual(await call({cache_only:true}),{cached:false});assert.equal(calls,0);
 const original=await call({});assert.equal(calls,1);
 assert.deepEqual(await call({cache_only:true,retry:true}),original);assert.equal(calls,1);
 s=make();assert.deepEqual(await call({cache_only:true}),original);assert.equal(calls,1);assert.equal(s.ready().persistent_hits,1);
 rev++;assert.deepEqual(await call({cache_only:true}),{cached:false});assert.equal(calls,1);
 allowed=false;await assert.rejects(call({cache_only:true}),{status:403});assert.equal(calls,1);assert.equal(verify,5);
});
test('cache-only restoration has no fallback for disabled or failed storage',async()=>{
 let calls=0;
 const provider=Object.assign(async()=>{calls++;return {text:'확인',source:'vi'}},{providerName:'openai',cacheNamespace:'fixture'});
 const readMessage=async()=>({text:'Kiểm tra',revision:0,membership_epoch:'epoch'});
 const s=createTranslation({provider,readMessage,persistentCache:{get:async()=>{throw Error('storage unavailable')}}});
 await assert.rejects(s.message('r','u','m',{target:'ko',cache_only:true},async()=>{}),{status:503});assert.equal(calls,0);
 const off=createTranslation({readMessage});await assert.rejects(off.message('r','u','m',{target:'ko',cache_only:true},async()=>{}),{status:503});
});
