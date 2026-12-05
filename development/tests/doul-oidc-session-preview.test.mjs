import {test} from 'node:test';import {DatabaseSync} from 'node:sqlite';import {createIdentityRegistry} from '../services/task-integration/identity-registry.mjs';import assert from 'node:assert/strict';import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {createHash} from 'node:crypto';import {generateKeyPair,exportJWK,SignJWT} from 'jose';import {createDice} from '../services/server.mjs';import {createIdentityLinks} from '../services/doul-auth-links.mjs';import {createOidcLogin} from '../services/task-integration/oidc-login.mjs';
const issuer='https://id.example.invalid/realms/synthetic',clientId='dice-fixture';
const {privateKey,publicKey}=await generateKeyPair('RS256',{modulusLength:2048}),jwk={...await exportJWK(publicKey),kid:'fixture',alg:'RS256',use:'sig'};
const sha=v=>createHash('sha256').update(v).digest('base64url');
const links=createIdentityLinks({issuer,rows:[{issuer,subject:'synthetic-id',diceId:'minh',taskId:'demo1',enabled:true,taskEnabled:true}]});
test('signed OIDC callback exchanges a browser-bound code for a real fixture DICE session once',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-oidc-session-'));let nonce,challenge,expectedRedirect;
 const fetcher=async(url,options)=>{
  if(url.endsWith('/.well-known/openid-configuration'))return Response.json({issuer,authorization_endpoint:issuer+'/auth',token_endpoint:issuer+'/token',jwks_uri:issuer+'/keys',userinfo_endpoint:issuer+'/userinfo',code_challenge_methods_supported:['S256'],id_token_signing_alg_values_supported:['RS256']});
  if(url.endsWith('/token')){const p=new URLSearchParams(options.body);assert.equal(p.get('redirect_uri'),expectedRedirect);assert.equal(sha(p.get('code_verifier')),challenge);const now=Math.floor(Date.now()/1000);return Response.json({access_token:'synthetic-access',id_token:await new SignJWT({iss:issuer,sub:'synthetic-id',aud:clientId,nonce,iat:now,exp:now+120}).setProtectedHeader({alg:'RS256',kid:'fixture'}).sign(privateKey)})}
  if(url.endsWith('/keys'))return Response.json({keys:[jwk]});if(url.endsWith('/userinfo'))return Response.json({sub:'synthetic-id'});throw Error('Unexpected endpoint');
 };
 const svc=createDice({database:join(dir,'fixture.sqlite'),oidcPreview:({redirectUri})=>createOidcLogin({issuer,clientId,redirectUri,links,fetcher,allowLoopbackRedirect:true})});let base;
 try{
  base=await svc.start();const start=await fetch(base+'/auth/oidc-preview/start',{redirect:'manual'});assert.equal(start.status,303);const u=new URL(start.headers.get('location'));nonce=u.searchParams.get('nonce');challenge=u.searchParams.get('code_challenge');expectedRedirect=u.searchParams.get('redirect_uri');assert.equal(expectedRedirect,base+'/auth/oidc-preview/callback');const binding=start.headers.getSetCookie()[0].split(';')[0];
  const callback=base+'/auth/oidc-preview/callback?state='+encodeURIComponent(u.searchParams.get('state'))+'&code=synthetic-code';assert.equal((await fetch(callback,{redirect:'manual'})).status,401);const finished=await fetch(callback,{redirect:'manual',headers:{Cookie:binding}});assert.equal(finished.status,303);assert.equal(finished.headers.get('location'),'/?oidc_preview=1');const exchange=finished.headers.getSetCookie()[0].split(';')[0];assert.equal((await fetch(callback,{redirect:'manual',headers:{Cookie:binding}})).status,401);
  const sessionPath=base+'/api/auth/oidc-preview/session';const post=Cookie=>fetch(sessionPath,{method:'POST',headers:{Cookie,'Content-Type':'application/json'},body:'{}'});assert.equal((await post(exchange)).status,401);const response=await post(binding+'; '+exchange);assert.equal(response.status,200);const session=await response.json();assert.equal(session.user.id,'minh');assert.ok(session.expires_at<=Date.now()+120000);assert.equal((await post(binding+'; '+exchange)).status,401);
  const me=await fetch(base+'/api/me',{headers:{Authorization:'Bearer '+session.token}});assert.equal(me.status,200);assert.equal((await fetch(base+'/api/rooms',{headers:{Authorization:'Bearer '+session.token}})).status,200);
 }finally{if(base)await svc.close();await rm(dir,{recursive:true,force:true})}
});
test('OIDC preview routes cannot be enabled in production pilot',()=>{assert.throws(()=>createDice({database:'/tmp/not-created-dice-oidc-test.sqlite',mode:'pilot',oidcPreview:()=>{}}),/isolated fixture/)});

test('linked OIDC session is revoked immediately after approved account link change',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-oidc-revoke-')),linkDB=new DatabaseSync(join(dir,'registry.sqlite'));let base;
 const registry=createIdentityRegistry({db:linkDB,issuer,authorizeAdmin:id=>id==='review-admin',checkAccounts:()=>true});
 const record={issuer,subject:'synthetic-id',diceId:'minh',taskId:'demo1',enabled:true,taskEnabled:true};
 registry.approve({actor:'review-admin',record,expectedRevision:0});
 const svc=createDice({database:join(dir,'dice.sqlite'),oidcRegistry:registry,oidcPreview:()=>({begin:async()=>({url:'https://id.example.invalid/authorize'}),finish:async()=>({diceId:'minh',expiresAt:Date.now()+120000,linkProof:registry.resolveProof({iss:issuer,sub:record.subject})})})});
 try{
  base=await svc.start();const start=await fetch(base+'/auth/oidc-preview/start',{redirect:'manual'}),binding=start.headers.getSetCookie()[0].split(';')[0];
  const callback=await fetch(base+'/auth/oidc-preview/callback?state=fixture&code=fixture',{redirect:'manual',headers:{Cookie:binding}});assert.equal(callback.status,303);
  const exchange=callback.headers.getSetCookie()[0].split(';')[0];
  const session=await (await fetch(base+'/api/auth/oidc-preview/session',{method:'POST',headers:{Cookie:binding+'; '+exchange,'Content-Type':'application/json'},body:'{}'})).json();
  const access=()=>fetch(base+'/api/me',{headers:{Authorization:'Bearer '+session.token}});
  assert.equal((await access()).status,200);
  registry.approve({actor:'review-admin',record:{...record,enabled:false,taskEnabled:false},expectedRevision:1});
  assert.equal((await access()).status,401);assert.equal((await access()).status,401);
 }finally{if(base)await svc.close();linkDB.close();await rm(dir,{recursive:true,force:true})}
});
