import test from 'node:test';import assert from 'node:assert/strict';
import {createProviderReader} from '../services/phase2/provider-reader.mjs';
const base={actor:'synthetic-actor',connectionId:'synthetic-connection',kind:'gmail-history',scope:{startHistoryId:'9007199254740992'}};
test('authorized real endpoint shape, opaque cursor, no remote mutation or persisted checkpoint',async()=>{
 let calls=0;const reader=createProviderReader({authorize:async req=>req.connectionId===base.connectionId,resolveAccessToken:async()=> 'synthetic-token',request:async(url,opts)=>{calls++;const u=new URL(url);assert.equal(u.origin,'https://gmail.googleapis.com');assert.equal(u.pathname,'/gmail/v1/users/me/history');assert.equal(u.searchParams.get('startHistoryId'),base.scope.startHistoryId);assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');return new Response(JSON.stringify({historyId:'9007199254740993'}),{status:200})}});
 const v=await reader.page(base);assert.equal(calls,1);assert.equal(v.page.checkpoint,'9007199254740993');assert.equal(v.checkpointCommitted,false);
 await assert.rejects(reader.page({...base,connectionId:'other'}),{status:403});assert.equal(calls,1)
});
test('Graph continuation does not reach arbitrary hosts or a different collection',async()=>{
 let calls=0;const reader=createProviderReader({authorize:async()=>true,resolveAccessToken:async()=> 'synthetic-token',request:async()=>{calls++}});
 await assert.rejects(reader.page({...base,kind:'graph-mail',scope:{folderId:'inbox'},cursor:{link:'https://evil.invalid/v1.0/me/mailFolders/inbox/messages/delta'}}));assert.equal(calls,0)
});
test('expired cursor and oversized body fail without destructive change',async()=>{
 const make=response=>createProviderReader({authorize:async()=>true,resolveAccessToken:async()=> 'synthetic-token',maxBytes:1024,request:async()=>response});
 const v=await make(new Response('',{status:404})).page(base);assert.equal(v.status,'full_reconciliation_required');assert.equal(v.checkpointCommitted,false);
 await assert.rejects(make(new Response('x'.repeat(2000))).page(base),{status:413})
});
