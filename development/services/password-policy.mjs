// Central password policy contract. Legacy local password-only operation keeps
// the existing verifier compatibility until migration; MFA policy is for the
// central IdP and must not be activated from a browser flag.
export const PASSWORD_POLICIES=Object.freeze({
 legacy:Object.freeze({id:'legacy-v026',minCharacters:12,maxUtf8Bytes:256,mfaRequired:false,transitionOnly:true}),
 mfa:Object.freeze({id:'doul-mfa-v1',minCharacters:8,maxCharacters:128,maxUtf8Bytes:512,mfaRequired:true}),
 passwordOnly:Object.freeze({id:'doul-single-factor-v1',minCharacters:15,maxCharacters:128,maxUtf8Bytes:512,mfaRequired:false})
});
// Keep legacy authentication behavior exactly; changing length checks on an
// existing login path can invalidate otherwise valid previously issued passwords.
export function validLegacyPassword(password){
 return typeof password==='string'&&password.length>=PASSWORD_POLICIES.legacy.minCharacters&&Buffer.byteLength(password,'utf8')<=PASSWORD_POLICIES.legacy.maxUtf8Bytes;
}
export const LEGACY_PASSWORD_ERROR='Password must be at least '+PASSWORD_POLICIES.legacy.minCharacters+' characters';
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
