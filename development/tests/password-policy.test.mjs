import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkNewPassword,validLegacyPassword,PASSWORD_POLICIES,configureTestPasswordPolicy,renderLegacyPasswordUi,LEGACY_PASSWORD_ERROR} from '../services/password-policy.mjs';
const screen=async p=>p==='12345678',mfa={profile:'mfa',validatedMfa:true,isBlocked:screen};
test('new MFA password policy accepts eight characters, not seven or common password',async()=>{
 assert.equal(PASSWORD_POLICIES.mfa.minCharacters,8);
 assert.equal((await checkNewPassword('Ab-cd9!x',mfa)).ok,true);
 assert.equal((await checkNewPassword('abcdefg',mfa)).reason,'length');
 assert.equal((await checkNewPassword('12345678',mfa)).reason,'blocked');
 assert.equal((await checkNewPassword('Ab-cd9!x',{...mfa,validatedMfa:false})).reason,'mfa_required');
 assert.equal((await checkNewPassword('Ab-cd9!x',{...mfa,isBlocked:null})).reason,'screening_unavailable');
 assert.equal((await checkNewPassword('Ab-cd9!x',{...mfa,isBlocked:async()=>{throw Error()}})).reason,'screening_unavailable');
});
test('long passphrases and Unicode are allowed, no length truncation',async()=>{
 assert.equal((await checkNewPassword('x'.repeat(128),mfa)).ok,true);
 assert.equal((await checkNewPassword('x'.repeat(129),mfa)).reason,'length');
 assert.equal((await checkNewPassword('a'.repeat(6)+'\u{1f600}',mfa)).reason,'length');
 assert.equal((await checkNewPassword('a'.repeat(7)+'\u{1f600}',mfa)).ok,true);
});
test('legacy credentials are compatible and future single-factor minimum is 15',async()=>{
 assert.equal(validLegacyPassword('a'.repeat(12)),true);
 assert.equal(validLegacyPassword('a'.repeat(8)),false);
 assert.equal(validLegacyPassword('a'.repeat(7)),false);
 assert.equal((await checkNewPassword('a'.repeat(14),{profile:'passwordOnly',isBlocked:screen})).reason,'length');
 assert.equal((await checkNewPassword('a'.repeat(15),{profile:'passwordOnly',isBlocked:screen})).ok,true);
});

test('dedicated test opt-in changes only legacy minimum and UI; default restored',()=>{
 const sample=Buffer.from('minLength=12; minlength="12"; 12 characters; 12자; 12 ký tự');
 assert.equal(renderLegacyPasswordUi(sample),sample);
 assert.throws(()=>configureTestPasswordPolicy('unexpected'));
 try{
  configureTestPasswordPolicy('test-eight-character');
  assert.equal(validLegacyPassword('a'.repeat(8)),true);
  assert.equal(validLegacyPassword('a'.repeat(7)),false);
  assert.match(LEGACY_PASSWORD_ERROR,/8 characters/);
  assert.equal(renderLegacyPasswordUi(sample).toString(),'minLength=8; minlength="8"; 8 characters; 8자; 8 ký tự');
  assert.equal(PASSWORD_POLICIES.passwordOnly.minCharacters,15);
 }finally{configureTestPasswordPolicy(undefined)}
 assert.equal(validLegacyPassword('a'.repeat(8)),false);
});

test('served admin password constraints match configured runtime policy',async()=>{
 const {createDice}=await import('../services/server.mjs');
 const {mkdtemp,rm}=await import('node:fs/promises');
 const {tmpdir}=await import('node:os');
 const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'dice-password-ui-'));
 const app=createDice({database:join(dir,'test.sqlite'),mode:'fixture',uiVersion:'v024'});
 try{
  const origin=await app.start();
  const login=await (await fetch(origin+'/')).text();
  assert.match(login,/id="login-password"[^>]*minlength="8"[^>]*maxlength="256"/);
  for(const [profile,min] of [[undefined,12],['test-eight-character',8]]){
   configureTestPasswordPolicy(profile);
   const html=await (await fetch(origin+'/admin')).text();
   const js=await (await fetch(origin+'/admin-assets/v016/admin.js')).text();
   assert.ok(html.includes('minimum '+min+' characters'));
   assert.ok(js.includes('minLength='+min));
   assert.ok(js.includes(min+'자 이상'));assert.ok(js.includes(min+' ký tự'));
  }
 }finally{configureTestPasswordPolicy(undefined);await app.close();await rm(dir,{recursive:true,force:true})}
});
