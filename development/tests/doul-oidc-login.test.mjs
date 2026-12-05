import {createOidcAssurance} from '../services/task-integration/oidc-assurance.mjs';
import {test} from 'node:test';import assert from 'node:assert/strict';import {generateKeyPair,exportJWK,SignJWT} from 'jose';import {createHash,randomBytes} from 'node:crypto';import {createOidcLogin} from '../services/task-integration/oidc-login.mjs';import {createIdentityLinks} from '../services/doul-auth-links.mjs';
const issuer='https://id.example.invalid/realms/fixture',clientId='dice-test',redirectUri='https://dice.example.invalid/auth/callback',binding=randomBytes(32).toString('hex');
const {privateKey,publicKey}=await generateKeyPair('RS256',{modulusLength:2048});const jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256',use:'sig'};
const digest=v=>createHash('sha256').update(v).digest('base64url');
async function fixture({change={},badInfo=false,disabled=false,badDiscovery=false,badSignature=false,assurance=null}={}){
 let nonce,challenge,tokenPosts=0;const links=createIdentityLinks({issuer,rows:[{issuer,subject:'sub-test',diceId:'alpha',taskId:'task-alpha',enabled:!disabled,taskEnabled:true}]});
 const fetcher=async(url,options)=>{
  assert.equal(options.redirect,'error');let result;
  if(url.endsWith('/.well-known/openid-configuration'))result={issuer,authorization_endpoint:issuer+'/auth',token_endpoint:badDiscovery?'https://other.example.invalid/token':issuer+'/token',jwks_uri:issuer+'/keys',userinfo_endpoint:issuer+'/userinfo',code_challenge_methods_supported:['S256'],id_token_signing_alg_values_supported:['RS256']};
  else if(url.endsWith('/token')){tokenPosts++;const form=new URLSearchParams(options.body);assert.equal(form.get('client_id'),clientId);assert.equal(form.get('redirect_uri'),redirectUri);assert.equal(digest(form.get('code_verifier')),challenge);const now=Math.floor(Date.now()/1000);const payload={iss:issuer,sub:'sub-test',aud:clientId,nonce,iat:now,exp:now+120,...change};let token=await new SignJWT(payload).setProtectedHeader({alg:'RS256',kid:'fixture'}).sign(privateKey);if(badSignature){const parts=token.split('.');parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);token=parts.join('.')}result={id_token:token,access_token:'fixture-access'};}
  else if(url.endsWith('/keys'))result={keys:[jwk]};else if(url.endsWith('/userinfo')){assert.equal(options.headers.Authorization,'Bearer fixture-access');result={sub:badInfo?'other':'sub-test'}}else throw Error('unexpected endpoint');return Response.json(result);
 };
 const oidc=createOidcLogin({issuer,clientId,redirectUri,links,fetcher,assurance});
 const begin=async()=>{const b=await oidc.begin(binding),u=new URL(b.url);nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');assert.equal(u.searchParams.get('code_challenge_method'),'S256');if(assurance)assert.equal(u.searchParams.get('acr_values'),assurance.acrValues);return b.state};return {oidc,begin,posts:()=>tokenPosts};
}
test('OIDC verifies PKCE, nonce, signed token and maps existing identity',async()=>{const f=await fixture(),state=await f.begin();const r=await f.oidc.finish({state,code:'synthetic-code',binding});assert.equal(r.diceId,'alpha');assert.equal(r.taskId,'task-alpha');assert.equal('access_token'in r,false);assert.equal(f.posts(),1);await assert.rejects(f.oidc.finish({state,code:'synthetic-code',binding}),{status:401})});
test('wrong state or browser binding fails before token exchange',async()=>{const f=await fixture(),state=await f.begin();await assert.rejects(f.oidc.finish({state:'other',code:'code',binding}),{status:401});await assert.rejects(f.oidc.finish({state,code:'code',binding:'wrong'}),{status:401});assert.equal(f.posts(),0)});
test('invalid audience, issuer, nonce, expiration, azp and signature fail closed',async()=>{for(const opts of [{change:{aud:'another'}},{change:{iss:issuer+'/wrong'}},{change:{nonce:'wrong'}},{change:{exp:1}},{change:{azp:'another'}},{badSignature:true},{badInfo:true}]){const f=await fixture(opts),state=await f.begin();await assert.rejects(f.oidc.finish({state,code:'code',binding}),{status:401})}});
test('disabled link denied even after valid OIDC authentication',async()=>{const f=await fixture({disabled:true}),state=await f.begin();await assert.rejects(f.oidc.finish({state,code:'code',binding}),{status:403})});
test('unapproved discovery origin rejected before login',async()=>{const f=await fixture({badDiscovery:true});await assert.rejects(f.begin(),{status:503});assert.equal(f.posts(),0)});

test('configured MFA assurance is enforced on signed ID-token claims, not client input',async()=>{
 const assurance=createOidcAssurance({issuer,acceptedAcr:['fixture-mfa'],requiredMethods:['otp'],maxAgeSeconds:300});
 const fresh=Math.floor(Date.now()/1000);
 const good={acr:'fixture-mfa',amr:['pwd','otp'],auth_time:fresh};
 const f=await fixture({assurance,change:good}),state=await f.begin();assert.equal((await f.oidc.finish({state,code:'fixture',binding})).diceId,'alpha');
 for(const change of [{...good,acr:'fixture-password-only'},{...good,amr:['pwd']},{...good,auth_time:fresh-3600},{...good,auth_time:undefined},{}]){
  const q=await fixture({assurance,change}),s=await q.begin();await assert.rejects(q.oidc.finish({state:s,code:'fixture',binding}),{status:401})
 }
});
