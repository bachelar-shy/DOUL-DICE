// Contract for native DICE account binding after verified OIDC authentication.
// No tokens, credential collection, live provider call or session issuance.
// The storage callbacks must provide fresh authorized identity/account state.
const denied=()=>Object.assign(Error('Account link unavailable'),{status:403});
export function createNativeIdentityContract({issuer,resolveBinding,clock=Date.now}={}){
 const url=new URL(issuer);if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||typeof resolveBinding!=='function')throw TypeError('Invalid native identity configuration');
 async function resolve(proof){
  if(!proof||proof.issuer!==issuer||typeof proof.subject!=='string'||!proof.subject||proof.subject.length>512||typeof proof.diceId!=='string'||!proof.diceId||!Number.isSafeInteger(proof.linkRevision)||proof.linkRevision<1||!Number.isFinite(proof.expiresAt)||proof.expiresAt<=clock())throw denied();
  const binding=await resolveBinding({issuer,subject:proof.subject});
  if(!binding||binding.enabled!==true||binding.accountEnabled!==true||binding.diceId!==proof.diceId||binding.revision!==proof.linkRevision)throw denied();
  return Object.freeze({diceId:binding.diceId,issuer,subject:proof.subject,linkRevision:binding.revision,expiresAt:proof.expiresAt})
 }
 async function resolveVerifiedLogin(result){
  const p=result?.linkProof;
  if(!p||p.diceId!==result.diceId||!Number.isFinite(result.expiresAt))throw denied();
  return resolve({...p,expiresAt:result.expiresAt})
 }
 return Object.freeze({resolveVerifiedLogin,resolveVerifiedProof:resolve,recheckSession:resolve})
}
