import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {createLocalJWKSet,jwtVerify} from 'jose';
const secret=()=>randomBytes(32).toString('base64url');
const hash=v=>createHash('sha256').update(v).digest('base64url');
const valid=v=>typeof v==='string'&&v.length>0&&v.length<=4096;
const invalid=()=>Object.assign(Error('OIDC authentication failed'),{status:401});
const unavailable=()=>Object.assign(Error('OIDC provider unavailable'),{status:503});
function equal(a,b){if(!valid(a)||!valid(b))return false;const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y)}
function httpsUrl(value){const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password||u.hash)throw Error('HTTPS required');return u}
// Isolated OIDC authorization-code adapter. No production routes or credential writes.
// `binding` must be a server-issued unpredictable browser-session secret, never an account ID.
// Session issuance, refresh/revocation and persistent mapping checks are separate release gates.
export function createOidcLogin({issuer,clientId,redirectUri,links,fetcher=fetch,clock=Date.now,allowLoopbackRedirect=false,assurance=null}={}){
 const issuerUrl=httpsUrl(issuer),redirect=new URL(redirectUri);
 if(redirect.protocol!=='https:'&&!(allowLoopbackRedirect&&redirect.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(redirect.hostname)))throw Error('HTTPS required');
 if(redirect.username||redirect.password||redirect.hash)throw Error('Invalid redirect');
 if(issuerUrl.search||!valid(clientId)||redirect.search||typeof links?.resolve!=='function')throw Error('Invalid OIDC configuration');
 if(assurance&&(typeof assurance.verify!=='function'||typeof assurance.acrValues!=='string'||!Number.isInteger(assurance.maxAgeSeconds)))throw Error('Invalid assurance configuration');
 const pending=new Map();let metadata=null;
 const endpoint=value=>{const u=httpsUrl(value);if(u.origin!==issuerUrl.origin||u.search)throw Error('Unexpected OIDC endpoint');return u.href};
 async function json(url,init={}){
  let response;try{response=await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(8000),headers:{Accept:'application/json',...init.headers}})}catch{throw unavailable()}
  if(!response.ok){if(response.status>=400&&response.status<500)throw invalid();throw unavailable()}
  try{const raw=await response.text();if(raw.length>262144)throw Error();return JSON.parse(raw)}catch{throw unavailable()}
 }
 async function discovery(){
  if(metadata)return metadata;
  const d=await json(issuer.replace(/\/$/,'')+'/.well-known/openid-configuration');
  try{if(d.issuer!==issuer||!d.code_challenge_methods_supported?.includes('S256')||!d.id_token_signing_alg_values_supported?.includes('RS256'))throw Error();metadata=Object.freeze({authorization:endpoint(d.authorization_endpoint),token:endpoint(d.token_endpoint),jwks:endpoint(d.jwks_uri),userinfo:endpoint(d.userinfo_endpoint)})}catch{throw unavailable()}
  return metadata;
 }
 function prune(){const now=clock();for(const [state,row] of pending)if(row.expires<=now)pending.delete(state)}
 return Object.freeze({
  async begin(binding){
   if(!valid(binding)||binding.length<32)throw invalid();const d=await discovery();prune();if(pending.size>=512)throw unavailable();
   const state=secret(),nonce=secret(),verifier=secret();pending.set(state,{binding:hash(binding),nonce,verifier,expires:clock()+300000});
   const u=new URL(d.authorization);u.search=new URLSearchParams({response_type:'code',scope:'openid profile',client_id:clientId,redirect_uri:redirect.href,state,nonce,code_challenge:hash(verifier),code_challenge_method:'S256',...(assurance?{acr_values:assurance.acrValues,max_age:String(assurance.maxAgeSeconds)}:{})}).toString();return Object.freeze({url:u.href,state});
  },
  async finish({state,code,binding}={}){
   prune();if(!valid(state)||!valid(code)||!valid(binding))throw invalid();const flow=pending.get(state);if(!flow||!equal(flow.binding,hash(binding)))throw invalid();pending.delete(state);
   const d=await discovery();const tokens=await json(d.token,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:redirect.href,code,code_verifier:flow.verifier}).toString()});
   if(!valid(tokens.id_token)||!valid(tokens.access_token))throw invalid();
   const jwks=await json(d.jwks);let claims;try{({payload:claims}=await jwtVerify(tokens.id_token,createLocalJWKSet(jwks),{issuer,audience:clientId,algorithms:['RS256'],requiredClaims:['sub','iat','exp','nonce'],clockTolerance:5,maxTokenAge:'5m',currentDate:new Date(clock())}));if(!equal(claims.nonce,flow.nonce)||(claims.azp!==undefined&&claims.azp!==clientId)||(Array.isArray(claims.aud)&&claims.aud.length>1&&claims.azp!==clientId))throw Error()}catch{throw invalid()}
   if(assurance&&assurance.verify(claims,clock())!==true)throw invalid();
   const info=await json(d.userinfo,{headers:{Authorization:'Bearer '+tokens.access_token}});if(!equal(info.sub,claims.sub))throw invalid();
   const linkProof=typeof links.resolveProof==='function'?links.resolveProof(claims):null;
   const identity=linkProof?{diceId:linkProof.diceId,taskId:linkProof.taskId}:links.resolve(claims);
   return Object.freeze({...identity,expiresAt:claims.exp*1000,...(linkProof?{linkProof}:{})});
  }
 });
}
