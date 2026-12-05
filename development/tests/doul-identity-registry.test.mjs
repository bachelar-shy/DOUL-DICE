import {test} from 'node:test';import assert from 'node:assert/strict';import {DatabaseSync} from 'node:sqlite';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createIdentityRegistry} from '../services/task-integration/identity-registry.mjs';
const issuer='https://id.example.invalid/realms/test',record={issuer,subject:'fixture-1',diceId:'alpha',taskId:'task-alpha',enabled:true,taskEnabled:true};
test('reviewed identity links persist, deny duplicates, and revoke old proofs when permissions change',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-link-registry-'));let db=new DatabaseSync(join(dir,'links.sqlite')),active=true;
 const build=()=>createIdentityRegistry({db,issuer,authorizeAdmin:a=>a==='review-admin',checkAccounts:(r,{requireTask})=>active&&(!requireTask||!!r.taskId)});
 try{
  let registry=build();const claims={iss:issuer,sub:record.subject};
  assert.throws(()=>registry.approve({actor:'employee',record,expectedRevision:0}),{status:403});assert.throws(()=>registry.resolve(claims),{status:403});
  const registered=registry.approve({actor:'review-admin',record,expectedRevision:0});assert.equal(registered.revision,1);const proof=registry.resolveProof(claims,{requireTask:true});
  assert.equal(proof.taskId,record.taskId);assert.equal(registry.verifyProof(proof,{requireTask:true}).diceId,'alpha');
  assert.throws(()=>registry.approve({actor:'review-admin',record:{...record,subject:'fixture-2'},expectedRevision:0}),{status:409});
  assert.throws(()=>registry.approve({actor:'review-admin',record:{...record,taskId:'new-task'},expectedRevision:1}),{status:409});
  db.close();db=new DatabaseSync(join(dir,'links.sqlite'));registry=build();assert.equal(registry.verifyProof(proof).linkRevision,1);
  registry.approve({actor:'review-admin',record:{...record,taskEnabled:false},expectedRevision:1});assert.throws(()=>registry.verifyProof(proof),{status:403});assert.throws(()=>registry.resolveProof(claims,{requireTask:true}),{status:403});assert.equal(registry.resolve(claims).taskId,null);
  assert.throws(()=>registry.approve({actor:'review-admin',record,expectedRevision:1}),{status:409});registry.approve({actor:'review-admin',record,expectedRevision:2});
  const renewed=registry.resolveProof(claims,{requireTask:true});active=false;assert.throws(()=>registry.verifyProof(renewed),{status:403});active=true;
  registry.approve({actor:'review-admin',record:{...record,enabled:false,taskEnabled:false},expectedRevision:3});assert.throws(()=>registry.resolve(claims),{status:403});
  assert.equal(db.prepare('SELECT count(*) n FROM doul_identity_audit').get().n,4);
 }finally{db.close();await rm(dir,{recursive:true,force:true})}
});
test('link approval refuses unavailable domain accounts and keeps DICE-only identity separate',()=>{
 const db=new DatabaseSync(':memory:');try{const registry=createIdentityRegistry({db,issuer,authorizeAdmin:a=>a==='review-admin',checkAccounts:(r,{requireTask})=>!requireTask});assert.throws(()=>registry.approve({actor:'review-admin',record,expectedRevision:0}),{status:403});registry.approve({actor:'review-admin',record:{...record,taskId:null,taskEnabled:false},expectedRevision:0});assert.equal(registry.resolve({iss:issuer,sub:record.subject}).taskId,null);assert.throws(()=>registry.resolve({iss:issuer,sub:record.subject},{requireTask:true}),{status:403})}finally{db.close()}
});
