import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkNewPassword,validLegacyPassword,PASSWORD_POLICIES} from '../services/password-policy.mjs';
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
 assert.equal(validLegacyPassword('a'.repeat(8)),true);
 assert.equal(validLegacyPassword('a'.repeat(7)),false);
 assert.equal((await checkNewPassword('a'.repeat(14),{profile:'passwordOnly',isBlocked:screen})).reason,'length');
 assert.equal((await checkNewPassword('a'.repeat(15),{profile:'passwordOnly',isBlocked:screen})).ok,true);
});
