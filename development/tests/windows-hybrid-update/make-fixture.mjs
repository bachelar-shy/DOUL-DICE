// Test-only signing keys exist in this process; only public keys/signatures are persisted.
import fs from 'node:fs';
import {generateKeyPairSync,sign,createHash,randomBytes} from 'node:crypto';
import {buildBundle} from '../../tools/build-windows-ui-bundle.mjs';
const output=process.argv[2];
if(!output)throw Error('usage: make-fixture.mjs OUTPUT.json');
const hash=x=>createHash('sha256').update(x).digest('hex');
const makeKey=()=>{
 const pair=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
 const der=pair.publicKey.export({type:'spki',format:'der'});
 return {...pair,der:der.toString('base64'),id:hash(der)};
};
const firstKey=makeKey(),rotated=makeKey(),unrelated=makeKey(),authority=makeKey();
const order=BigInt('0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551');
const source=buildBundle(),now=2000000000;
const origin='https://dice-hybrid-fixture.invalid',contract='dice-hybrid-fixture-v2';
const descriptor=assets=>assets.map(({route,mime,size,sha256,aliases})=>({route,mime,size,sha256,aliases:aliases.slice().sort()})).sort((a,b)=>a.route<b.route?-1:a.route>b.route?1:0);
const digest=assets=>hash(Buffer.from(assets.map(a=>[a.route,a.mime,a.size,a.sha256,a.aliases.join(',')].join('\t')).join('\n')+'\n'));
function manifest(assets,version,sequence){
 const descriptors=descriptor(assets);
 return {schema:2,channel:'research-fixture',origin,version,contract,buildSha256:digest(descriptors),sequence,issued:now-60,expires:now+3600,assets:descriptors};
}
function envelope(obj,key=firstKey,domain='dice-fixture-ui-manifest-v2'){
 const bytes=Buffer.from(JSON.stringify(obj));
 const message=Buffer.concat([Buffer.from(domain+'\n'+key.id+'\n'),bytes]);
 const signature=sign('sha256',message,{key:key.privateKey,dsaEncoding:'ieee-p1363'});
 const s=BigInt('0x'+signature.subarray(32).toString('hex'));
 if(s>order/2n)Buffer.from((order-s).toString(16).padStart(64,'0'),'hex').copy(signature,32);
 return {keyId:key.id,manifest:bytes.toString('base64'),signature:signature.toString('base64')};
}
function entry(m,key=firstKey,{serverTime=now,override={},envelopeOverride=null,authorityKey=authority}={}){
 const env=envelopeOverride??envelope(m,key),challenge=randomBytes(32).toString('hex');
 const observation={schema:1,challenge,origin,version:m.version,buildSha256:m.buildSha256,manifestDigest:hash(Buffer.from(env.manifest,'base64')),manifestKeyId:env.keyId,contract,sequence:m.sequence,serverTime,leaseSeconds:120,...override};
 return {envelope:env,observation:envelope(observation,authorityKey,'dice-fixture-ui-observation-v1'),challenge};
}
const first=source.assets;
const changed=first.map(a=>{
 if(a.route!=='/ui/v018/core.js')return a;
 const content=Buffer.concat([Buffer.from(a.content,'base64'),Buffer.from('\n/* synthetic update fixture */\n')]);
 return {...a,size:content.length,sha256:hash(content),content:content.toString('base64')};
});
const base=manifest(first,source.version,10),next=manifest(changed,'0.9.11',11);
const renewal={...next,sequence:12,issued:now,expires:now+86400};
const multi=manifest(changed,'0.10.0',13);
// Synthetic menu update proves a new static route and root markup can be delivered
// without a new native binary. It is NOT an attendance product implementation.
const featureContent=Buffer.from("export const attendanceFixture = true;\n");
const featureRoute='/ui/v018/attendance-fixture.js';
const featureAssets=changed.map(a=>{
 if(a.route!=='/')return a;
 const content=Buffer.from(Buffer.from(a.content,'base64').toString('utf8').replace('<button id="nav-calendar"', '<button id="nav-attendance-fixture" type="button">Attendance fixture</button><button id="nav-calendar"'));
 if(!content.includes('nav-attendance-fixture'))throw Error('Fixture menu anchor absent');
 return {...a,size:content.length,sha256:hash(content),content:content.toString('base64')};
});
featureAssets.push({route:featureRoute,mime:'text/javascript; charset=utf-8',size:featureContent.length,sha256:hash(featureContent),aliases:[],content:featureContent.toString('base64')});
const feature=manifest(featureAssets,'0.10.1',14);
const badDigest={...next,buildSha256:'0'.repeat(64)};
const wrongOrigin={...next,origin:'https://untrusted.invalid'};
const badRoute={...next,assets:[{...next.assets[0],route:'/api/auth/login'},...next.assets.slice(1)]};badRoute.buildSha256=digest(badRoute.assets);
const badAlias={...next,assets:next.assets.map(a=>a.route==='/ui/v018/dice-icon.svg'?{...a,aliases:['/api/info?v=1']}:a)};badAlias.buildSha256=digest(badAlias.assets);
const conflict={...next,expires:next.expires+1};
const rollback={...base,sequence:14};
const sameVersionDrift={...base,assets:next.assets,buildSha256:next.buildSha256,sequence:14};
const tampered=envelope(next,rotated);tampered.signature=Buffer.alloc(64).toString('base64');
const malleable=envelope(next,rotated);const mal=Buffer.from(malleable.signature,'base64');
Buffer.from((order-BigInt('0x'+mal.subarray(32).toString('hex'))).toString(16).padStart(64,'0'),'hex').copy(mal,32);malleable.signature=mal.toString('base64');
const objects=Object.fromEntries([...first,...changed,...featureAssets].map(a=>[a.sha256,a.content]));
const record={now,keys:[firstKey.der,rotated.der],authorityKey:authority.der,unrelatedAuthorityKey:unrelated.der,objects,
 base:entry(base),next:entry(next,rotated),renewal:entry(renewal,rotated),multi:entry(multi,rotated),feature:entry(feature,rotated),
 bad:{signature:entry(next,rotated,{envelopeOverride:tampered}),unrelated:entry(next,unrelated),digest:entry(badDigest),origin:entry(wrongOrigin),route:entry(badRoute),alias:entry(badAlias),conflict:entry(conflict,rotated),rollback:entry(rollback,rotated),sameVersionDrift:entry(sameVersionDrift,rotated),
 highS:entry(next,rotated,{envelopeOverride:malleable}),wrongDomain:entry(next,rotated,{envelopeOverride:envelope(next,rotated,'other-domain')}),
 future:entry(next,rotated,{serverTime:now-61}),expired:entry(next,rotated,{serverTime:now+3600}),lowSequence:entry({...base,sequence:9}),
 wrongBuildObservation:entry(base,firstKey,{override:{buildSha256:'0'.repeat(64)}}),wrongAuthority:entry(base,firstKey,{authorityKey:unrelated}),
 wrongContract:entry(base,firstKey,{override:{contract:'other'}}),wrongManifestKey:entry(base,firstKey,{override:{manifestKeyId:rotated.id}})}};
fs.writeFileSync(output,JSON.stringify(record)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({base:base.assets.length,next:next.assets.length,changedRoutes:next.assets.filter(a=>base.assets.find(b=>b.route===a.route)?.sha256!==a.sha256).map(a=>a.route),totalBytes:base.assets.reduce((n,a)=>n+a.size,0),privateKeysPersisted:false}));
