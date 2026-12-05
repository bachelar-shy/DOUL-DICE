// Explicit server-controlled assurance contract. ACR meanings are provider
// configuration, never inferred from a generic 'mfa' browser field.
export function createOidcAssurance({issuer,acceptedAcr,requiredMethods=[],maxAgeSeconds=300}={}){
 if(typeof issuer!=='string'||!issuer.startsWith('https://')||!Array.isArray(acceptedAcr)||!acceptedAcr.length||acceptedAcr.some(x=>typeof x!=='string'||!x)||!Array.isArray(requiredMethods)||requiredMethods.some(x=>typeof x!=='string'||!x)||!Number.isInteger(maxAgeSeconds)||maxAgeSeconds<30||maxAgeSeconds>900)throw Error('Invalid assurance policy');
 const acr=Object.freeze([...new Set(acceptedAcr)]),methods=Object.freeze([...new Set(requiredMethods)]);
 return Object.freeze({
  acrValues:acr.join(' '),maxAgeSeconds,
  // Invoke only on verified, signed ID-token claims after nonce validation.
  verify(claims,now){
   const seconds=Math.floor(now/1000);
   if(claims?.iss!==issuer||!acr.includes(claims.acr)||!Number.isInteger(claims.auth_time)||claims.auth_time>seconds+5||seconds-claims.auth_time>maxAgeSeconds||!methods.every(m=>Array.isArray(claims.amr)&&claims.amr.includes(m)))throw Object.assign(Error('Required authentication assurance unavailable'),{status:401});
   return true
  }
 })
}
