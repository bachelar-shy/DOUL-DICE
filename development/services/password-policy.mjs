// Central password policy contract. Legacy local password-only operation keeps
// the existing verifier compatibility until migration; MFA policy is for the
// central IdP and must not be activated from a browser flag.
export const PASSWORD_POLICIES=Object.freeze({
 legacy:Object.freeze({id:'legacy-v026',minCharacters:12,maxUtf8Bytes:256,mfaRequired:false,transitionOnly:true}),
 mfa:Object.freeze({id:'doul-mfa-v1',minCharacters:8,maxCharacters:128,maxUtf8Bytes:512,mfaRequired:true}),
 passwordOnly:Object.freeze({id:'doul-single-factor-v1',minCharacters:15,maxCharacters:128,maxUtf8Bytes:512,mfaRequired:false})
});
// Secure default; the dedicated test-host launcher may explicitly opt in.
let legacyMinimum=PASSWORD_POLICIES.legacy.minCharacters;
export let LEGACY_PASSWORD_ERROR='Password must be at least '+legacyMinimum+' characters';
export function configureTestPasswordPolicy(profile){
 if(profile!==undefined&&profile!=='test-eight-character')throw Error('Invalid test password policy');
 legacyMinimum=profile==='test-eight-character'?8:PASSWORD_POLICIES.legacy.minCharacters;
 LEGACY_PASSWORD_ERROR='Password must be at least '+legacyMinimum+' characters';
}
export function validLegacyPassword(password){
 return typeof password==='string'&&password.length>=legacyMinimum&&Buffer.byteLength(password,'utf8')<=PASSWORD_POLICIES.legacy.maxUtf8Bytes;
}
// Only password-related admin and invitation assets are passed here; keep the
// source files and ordinary deployments on the twelve-character default.
export function renderLegacyPasswordUi(content){
 if(legacyMinimum===12)return content;
 return Buffer.from(content.toString('utf8').replace(/minLength=12\b/g,'minLength=8').replace(/minlength="12"/g,'minlength="8"').replace(/12 characters/g,'8 characters').replace(/12자/g,'8자').replace(/12 ký tự/g,'8 ký tự'));
}
// New credential enrollment policy; validatedMfa is a trusted provider-side
// enrollment/assurance result, never a user-provided field. A real compromised
// password screening service is mandatory, not a short hardcoded wordlist.
export async function checkNewPassword(password,{profile='mfa',validatedMfa=false,isBlocked}={}){
 if(profile!=='mfa'&&profile!=='passwordOnly')return {ok:false,reason:'policy'};
 const p=PASSWORD_POLICIES[profile];
 if(p.mfaRequired&&validatedMfa!==true)return {ok:false,reason:'mfa_required'};
 if(typeof isBlocked!=='function')return {ok:false,reason:'screening_unavailable'};
 if(typeof password!=='string')return {ok:false,reason:'invalid'};
 const length=Array.from(password).length;
 if(length<p.minCharacters||length>p.maxCharacters||Buffer.byteLength(password,'utf8')>p.maxUtf8Bytes)return {ok:false,reason:'length'};
 try{if(await isBlocked(password)!==false)return {ok:false,reason:'blocked'}}catch{return {ok:false,reason:'screening_unavailable'}}
 return {ok:true,policy:p.id};
}
