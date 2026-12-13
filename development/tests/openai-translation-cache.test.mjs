import test from 'node:test';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createTranslation} from '../services/translation.mjs';
const api=fn=>Object.assign(fn,{providerName:'openai',cacheNamespace:'fixture-v1'});
test('concurrent message translation is shared across members and cached by version, not caller',async()=>{
 let calls=0,rev=0;const denied=new Set();
 const provider=api(async()=>{calls++;await delay(30);return {text:'도면 확인 '+rev,source:'vi'}});
 const readMessage=async(room,user,id)=>{if(denied.has(user))throw Object.assign(Error('Not a member'),{status:403});return {text:'Kiểm tra bản vẽ '+rev,revision:rev,membership_epoch:'epoch-'+user}};
 const s=createTranslation({provider,readMessage}),auth=async()=>{};
 const request=(u,target='ko',retry=false)=>s.message('r',u,'m',{target,retry},auth);
 const rs=await Promise.all(Array.from({length:8},(_,i)=>request('u'+i)));
 assert.equal(calls,1);assert.equal(s.ready().coalesced,7);assert.ok(rs.every(x=>x.text===rs[0].text));
 await request('u9');assert.equal(calls,1);
 denied.add('u9');await assert.rejects(request('u9'),{status:403});assert.equal(calls,1);
 rev++;await request('u0');assert.equal(calls,2);
 await request('u0','ko',true);assert.equal(calls,3)
});
test('waiters verify their own membership after API result, revoked initiating caller does not grant authority',async()=>{
 let resolve;const started=Promise.withResolvers(),finish=Promise.withResolvers(),members=new Set(['a','b']);
 const provider=api(async()=>{started.resolve();await finish.promise;return {text:'확인',source:'vi'}});
 const readMessage=async(room,user,id)=>{if(!members.has(user))throw Object.assign(Error('Revoked'),{status:403});return {text:'Kiểm tra',revision:0,membership_epoch:user}};
 const svc=createTranslation({provider,readMessage});
 const a=svc.message('r','a','m',{target:'ko'},async()=>{});
 await started.promise;
 const b=svc.message('r','b','m',{target:'ko'},async()=>{});
 const rejected=assert.rejects(a,{status:403});await delay(5);members.delete('a');finish.resolve();
 await rejected;assert.equal((await b).text,'확인');assert.equal(svc.ready().requests,1);
});
test('API accepts bounded four unrelated calls concurrently; fifth does not invoke provider',async()=>{
 let calls=0;const finish=Promise.withResolvers();
 const provider=api(async()=>{calls++;await finish.promise;return {text:'확인',source:'vi'}});
 const svc=createTranslation({provider});
 const runs=Array.from({length:4},(_,i)=>svc.draft('u'+i,{target:'ko',text:'Kiểm tra '+i},async()=>{}));
 await assert.rejects(svc.draft('u5',{target:'ko',text:'Kiểm tra'},async()=>{}),{status:429});assert.equal(calls,4);
 finish.resolve();await Promise.all(runs);assert.equal(svc.ready().requests,4)
});
test('same-language messages cache unchanged marker; drafts are never shared or persisted',async()=>{
 let calls=0,gets=0,sets=0;
 const provider=api(async(text)=>{calls++;return {text,source:'ko'}});
 const s=createTranslation({provider,readMessage:async()=>({text:'확인',revision:0,membership_epoch:'epoch'}),persistentCache:{get:async()=>{gets++;return null},set:async()=>{sets++}}});
 await s.message('r','a','m',{target:'ko'},async()=>{});await s.message('r','b','m',{target:'ko'},async()=>{});
 assert.equal(calls,1);assert.equal(gets,1);assert.equal(sets,1);
 await s.draft('a',{text:'확인',target:'ko'},async()=>{});await s.draft('a',{text:'확인',target:'ko'},async()=>{});
 assert.equal(calls,3);assert.equal(sets,1)
});
