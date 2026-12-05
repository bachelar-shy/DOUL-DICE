import {test} from 'node:test';import assert from 'node:assert/strict';
import {createNativeIdentityContract} from '../services/task-integration/native-identity-contract.mjs';
const issuer='https://id.fixture.invalid/realm',proof={issuer,subject:'stable-subject',diceId:'fixture-user',linkRevision:1,expiresAt:2000};
test('native binding rechecks account and immutable link revision on each verification',async()=>{
 let row={diceId:'fixture-user',revision:1,enabled:true,accountEnabled:true};
 const a=createNativeIdentityContract({issuer,clock:()=>1000,resolveBinding:async()=>row});
 assert.equal((await a.resolveVerifiedProof(proof)).diceId,'fixture-user');
 row={...row,revision:2};await assert.rejects(a.recheckSession(proof),{status:403});
 row={...row,revision:1,accountEnabled:false};await assert.rejects(a.recheckSession(proof),{status:403});
});
test('expired or mismatched proofs cannot be resolved, name/email never bind identity',async()=>{
 const a=createNativeIdentityContract({issuer,clock:()=>1000,resolveBinding:async()=>({diceId:'other-user',revision:1,enabled:true,accountEnabled:true})});
 for(const p of [{...proof,expiresAt:999},{...proof,issuer:'https://other.invalid'},proof,{name:'fixture-user',email:'fixture@example.invalid'}])await assert.rejects(a.resolveVerifiedProof(p),{status:403});
});

test('verified OIDC result binds to the native account; no legacy task account needed',async()=>{
 const a=createNativeIdentityContract({issuer,clock:()=>1000,resolveBinding:async()=>({diceId:'fixture-user',revision:1,enabled:true,accountEnabled:true})});
 const result={diceId:'fixture-user',taskId:null,expiresAt:2000,linkProof:{issuer,subject:proof.subject,diceId:proof.diceId,linkRevision:1}};
 assert.equal((await a.resolveVerifiedLogin(result)).diceId,'fixture-user');
 await assert.rejects(a.resolveVerifiedLogin({...result,diceId:'spoofed-user'}),{status:403});
 await assert.rejects(a.resolveVerifiedLogin({...result,linkProof:undefined}),{status:403})
});
