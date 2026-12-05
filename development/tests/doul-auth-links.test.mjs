import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createIdentityLinks} from '../services/doul-auth-links.mjs';
const issuer = 'https://identity.example.invalid/realms/test';
const link = (overrides = {}) => ({issuer, subject:'synthetic-sub-1', diceId:'alpha', taskId:'task-alpha', enabled:true, taskEnabled:true, ...overrides});
const claims = (sub='synthetic-sub-1', iss=issuer) => ({iss,sub,email:'ignored@example.invalid',preferred_username:'alpha'});
const denied = fn => assert.throws(fn, {status:403, message:'Account link unavailable'});
test('exact issuer and subject preserve distinct legacy identifiers',()=>{
  const r=createIdentityLinks({issuer, rows:[link()]});
  assert.deepEqual(r.resolve(claims(),{requireTask:true}),{diceId:'alpha',taskId:'task-alpha'});
  denied(()=>r.resolve(claims('other')));
  denied(()=>r.resolve(claims('synthetic-sub-1',issuer+'/')));
  denied(()=>r.resolve({iss:issuer,preferred_username:'alpha'}));
  denied(()=>r.resolve(null));
});
test('disabled and unprovisioned links fail closed for scoped access',()=>{
  const r=createIdentityLinks({issuer,rows:[link({enabled:false}),link({subject:'sub-2',diceId:'bravo',taskId:null,taskEnabled:false}),link({subject:'sub-3',diceId:'charlie',taskId:'task-charlie',taskEnabled:false})]});
  denied(()=>r.resolve(claims()));
  assert.deepEqual(r.resolve(claims('sub-2')),{diceId:'bravo',taskId:null});
  denied(()=>r.resolve(claims('sub-2'),{requireTask:true}));
  denied(()=>r.resolve(claims('sub-3'),{requireTask:true}));
});
test('duplicate subject or either domain ID rejects the entire registry',()=>{
  for(const row of [link({diceId:'bravo',taskId:'task-bravo'}),link({subject:'sub-2',taskId:'task-bravo'}),link({subject:'sub-2',diceId:'bravo'})]) assert.throws(()=>createIdentityLinks({issuer,rows:[link(),row]}),/Ambiguous/);
});
test('invalid issuer and malformed links cannot be loaded',()=>{
  for(const bad of ['http://example.invalid','https://example.invalid/?x=1','https://user@example.invalid'])assert.throws(()=>createIdentityLinks({issuer:bad,rows:[]}));
  for(const row of [link({issuer:issuer+'/other'}),link({subject:' '}),link({taskId:null}),link({enabled:'true'}),link({diceId:'Alpha'})])assert.throws(()=>createIdentityLinks({issuer,rows:[row]}));
});
test('registry is copied and cannot be changed through caller mutations',()=>{
  const row=link(); const r=createIdentityLinks({issuer,rows:[row]}); row.diceId='bravo'; row.enabled=false;
  const result=r.resolve(claims()); assert.equal(result.diceId,'alpha'); assert.throws(()=>{result.diceId='bravo'},TypeError);
});
