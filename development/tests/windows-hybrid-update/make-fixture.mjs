// Synthetic signed manifests; private keys exist only in this process, never written.
import fs from 'node:fs';
import {generateKeyPairSync,sign,createHash} from 'node:crypto';
import {buildBundle} from '../../tools/build-windows-ui-bundle.mjs';
const output=process.argv[2];
if(!output)throw Error('usage: make-fixture.mjs OUTPUT.json');
const hash=x=>createHash('sha256').update(x).digest('hex');
const {publicKey,privateKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const unrelated=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const source=buildBundle();
const now=2000000000;
const origin='https://dice-hybrid-fixture.invalid',contract='dice-hybrid-fixture-v1';
const descriptor=assets=>assets.map(({route,mime,size,sha256})=>({route,mime,size,sha256})).sort((a,b)=>a.route<b.route?-1:a.route>b.route?1:0);
const digest=assets=>hash(Buffer.from(assets.map(a=>[a.route,a.mime,a.size,a.sha256].join('\t')).join('\n')+'\n'));
function manifest(assets,version,sequence){
 const descriptors=descriptor(assets);
 return {schema:1,channel:'research-fixture',origin,version,contract,buildSha256:digest(descriptors),sequence,issued:now-60,expires:now+3600,assets:descriptors};
}
function envelope(obj,key=privateKey){
 const bytes=Buffer.from(JSON.stringify(obj));
 return {manifest:bytes.toString('base64'),signature:sign('sha256',bytes,{key,dsaEncoding:'ieee-p1363'}).toString('base64')};
}
const first=source.assets;
const changed=first.map(a=>{
 if(a.route!=='/ui/v018/core.js')return a;
 const content=Buffer.concat([Buffer.from(a.content,'base64'),Buffer.from('\n/* synthetic update fixture */\n')]);
 return {...a,size:content.length,sha256:hash(content),content:content.toString('base64')};
});
const base=manifest(first,source.version,10),next=manifest(changed,'0.9.11',11);
const objects=Object.fromEntries([...first,...changed].map(a=>[a.sha256,a.content]));
const observation=m=>({origin:m.origin,version:m.version,buildSha256:m.buildSha256,contract:m.contract,identityVerified:true});
const badDigest={...next,buildSha256:'0'.repeat(64)};
const wrongOrigin={...next,origin:'https://untrusted.invalid'};
const badRoute={...next,assets:[{...next.assets[0],route:'/api/auth/login'},...next.assets.slice(1)]};badRoute.buildSha256=digest(badRoute.assets);
const conflict={...next,expires:next.expires+1};
const rollback={...base,sequence:12};
const tampered=envelope(next);tampered.signature=Buffer.alloc(64).toString('base64');
const record={now,key:publicKey.export({type:'spki',format:'der'}).toString('base64'),objects,
 base:{envelope:envelope(base),observation:observation(base)},next:{envelope:envelope(next),observation:observation(next)},
 bad:{signature:tampered,unrelated:envelope(next,unrelated.privateKey),digest:envelope(badDigest),origin:envelope(wrongOrigin),route:envelope(badRoute),conflict:envelope(conflict),rollback:envelope(rollback)}};
fs.writeFileSync(output,JSON.stringify(record)+'\n',{flag:'wx',mode:0o600});
console.log(JSON.stringify({base:base.assets.length,next:next.assets.length,changedRoutes:next.assets.filter(a=>base.assets.find(b=>b.route===a.route)?.sha256!==a.sha256).map(a=>a.route),totalBytes:base.assets.reduce((n,a)=>n+a.size,0)}));
