import assert from 'node:assert/strict';
import test from 'node:test';
import {createCoreRoutes} from '../services/postgres-core-routes.mjs';
import {createIdentity} from '../services/identity.mjs';
import {bearer,fixture} from './pc-release-audit-fixture.mjs';

await fixture(5,2,async({db,accounts})=>{
 const actor=accounts.at(-1);
 const linkProof={member:actor.id};
 // A trusted, already-resolved binding from the isolated synthetic provider.
 const registry={verifyProof(proof){assert.equal(proof.member,actor.id);return {diceId:actor.id}}};
 const identity=createIdentity(db,'pilot',{nativeOidcRegistry:registry});
 const start=Date.UTC(2026,11,13,1);
 const policy=300;
 function waitHarness({req,onWake}){
  let revision=0,reads=0;
  const core={
   authorize:async id=>assert.equal(id,actor.id),
   notificationVersion:()=>revision,
   update:async id=>{assert.equal(id,actor.id);return {epoch:'fixture',revision}},
   waitForChange:async()=>{reads++;onWake();revision++},
   domainAdmin:{sessionSeconds:async()=>policy}
  };
  const output=[];
  const run=()=>createCoreRoutes(core,{sessionAdmin:true})({req,res:{destroyed:false},
   url:new URL('http://127.0.0.1/api/updates?epoch=fixture&after=0'),actor:actor.id,method:'GET',
   identity,json:(_res,status,result)=>output.push({status,result})});
  return {run,output,reads:()=>reads}
 }

 await test('native OIDC poll keeps a valid shorter provider session inside organization age',async t=>{
  let now=start;t.mock.method(Date,'now',()=>now);
  const session=identity.issueNativeOidc({diceId:actor.id,expiresAt:start+20*60000,linkProof});
  const req=bearer(session.token);
  assert.deepEqual(identity.sessionInfo(req),{id:actor.id,expires_at:start+20*60000,issued_at:start});
  const h=waitHarness({req,onWake:()=>{now+=1000}});
  await h.run();
  assert.equal(h.reads(),1);
  assert.deepEqual(h.output,[{status:200,result:{epoch:'fixture',revision:1}}]);
  assert.equal(identity.user(req),actor.id)
 });

 await test('native OIDC poll at the exact organization age boundary revokes the session',async t=>{
  let now=start;t.mock.method(Date,'now',()=>now);
  const req=bearer(identity.issueNativeOidc({diceId:actor.id,expiresAt:start+20*60000,linkProof}).token);
  now=start+policy*1000-1;
  const h=waitHarness({req,onWake:()=>{now++}});
  await assert.rejects(h.run(),{status:401});
  assert.equal(h.reads(),1);assert.deepEqual(h.output,[]);
  assert.throws(()=>identity.user(req),{status:401})
 });

 await test('password session without issued_at keeps the legacy cutoff before and after a wait',async t=>{
  let now=start;t.mock.method(Date,'now',()=>now);
  const session=await identity.login({user:actor.id,password:actor.password}),req=bearer(session.token);
  assert.equal('issued_at' in identity.sessionInfo(req),false);
  now=start+policy*1000-2;
  const allowed=waitHarness({req,onWake:()=>{now++}});
  await allowed.run();
  assert.deepEqual(allowed.output,[{status:200,result:{epoch:'fixture',revision:1}}]);
  const closed=waitHarness({req,onWake:()=>{now++}});
  await assert.rejects(closed.run(),{status:401});
  assert.deepEqual(closed.output,[]);assert.throws(()=>identity.user(req),{status:401})
 });

 await test('provider expiry during the poll still returns no payload',async t=>{
  let now=start;t.mock.method(Date,'now',()=>now);
  const req=bearer(identity.issueNativeOidc({diceId:actor.id,expiresAt:start+1000,linkProof}).token);
  const h=waitHarness({req,onWake:()=>{now+=1000}});
  await assert.rejects(h.run(),{status:401});
  assert.equal(h.reads(),1);assert.deepEqual(h.output,[])
 });
});
