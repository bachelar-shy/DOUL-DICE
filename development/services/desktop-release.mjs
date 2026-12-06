// Signed update catalog, independent of OS installers or production signing.
// Trust comes from an operator-approved public key, never from the manifest.
import {createPublicKey,verify,sign,createHash} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {stat,lstat,realpath,readFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
const fail=()=>Object.assign(Error('Desktop release verification failed'),{status:503});
const targets=['macos-arm64','windows-x64'];
const ver=v=>typeof v==='string'&&/^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/.test(v);
const validHash=h=>typeof h==='string'&&/^[0-9a-f]{64}$/.test(h);
const cmp=(a,b)=>{const x=a.split('.').map(Number),y=b.split('.').map(Number);return x[0]-y[0]||x[1]-y[1]||x[2]-y[2]};
export function releaseBytes(m){
 if(!m||m.format!==1||!ver(m.version)||!Number.isSafeInteger(m.sequence)||m.sequence<1||!Number.isSafeInteger(m.expires_at)||!Array.isArray(m.artifacts)||m.artifacts.length!==2)throw fail();
 const sorted=m.artifacts.slice().sort((a,b)=>a.platform.localeCompare(b.platform));
 for(const [i,a] of sorted.entries()){
  if(a.platform!==targets[i]||a.filename!==(i===0?'DICE-v'+m.version+'-connected-macos-arm64.zip':'DICE-v'+m.version+'-win-x64-Setup.exe')||!Number.isSafeInteger(a.size)||a.size<1||a.size>1024*1024*1024||!validHash(a.sha256))throw fail();
 }
 return Buffer.from(JSON.stringify({format:1,version:m.version,sequence:m.sequence,expires_at:m.expires_at,artifacts:sorted.map(({platform,filename,size,sha256})=>({platform,filename,size,sha256}))}))
}
export function verifyRelease(manifest,publicKey,{clock=Date.now,minSequence=1}={}){
 const bytes=releaseBytes(manifest);
 if(manifest.expires_at<=clock()||manifest.sequence<minSequence||typeof manifest.signature!=='string'||!/^[A-Za-z0-9_-]{86}$/.test(manifest.signature))throw fail();
 let key;try{key=createPublicKey(publicKey);if(key.asymmetricKeyType!=='ed25519'||!verify(null,bytes,key,Buffer.from(manifest.signature,'base64url')))throw fail()}catch{throw fail()}
 return JSON.parse(bytes.toString('utf8'))
}
export function signRelease(manifest,privateKey){return {...JSON.parse(releaseBytes(manifest).toString('utf8')),signature:sign(null,releaseBytes(manifest),privateKey).toString('base64url')}}
export async function verifyPackage(root,artifact){
 const base=await realpath(root),path=join(base,artifact.filename);
 if(dirname(path)!==base)throw fail();
 const ls=await lstat(path);if(!ls.isFile()||ls.isSymbolicLink()||ls.size!==artifact.size||await realpath(path)!==path)throw fail();
 const h=createHash('sha256');let count=0;
 for await(const chunk of createReadStream(path)){count+=chunk.length;if(count>artifact.size)throw fail();h.update(chunk)}
 if(count!==artifact.size||h.digest('hex')!==artifact.sha256)throw fail();return path
}
export async function openDesktopRelease({root,publicKey,minSequence=1,clock=Date.now}={}){
 const base=await realpath(root),manifestFile=join(base,'release.json'),s=await lstat(manifestFile);if(!s.isFile()||s.isSymbolicLink()||s.size>32768)throw fail();
 const manifest=JSON.parse(await readFile(manifestFile,'utf8')),release=verifyRelease(manifest,publicKey,{clock,minSequence});
 for(const artifact of release.artifacts)await verifyPackage(base,artifact);
 return Object.freeze({metadata({platform,currentVersion}){
  if(!targets.includes(platform)||!ver(currentVersion))throw Object.assign(Error('Invalid desktop release query'),{status:400});
  if(clock()>=release.expires_at)throw fail();
  return {update_available:cmp(release.version,currentVersion)>0,manifest:{...release,signature:manifest.signature},artifact:release.artifacts.find(x=>x.platform===platform)}
 },async artifact(platform){
  if(clock()>=release.expires_at)throw fail();
  const a=release.artifacts.find(x=>x.platform===platform);if(!a)throw fail();
  return {path:await verifyPackage(base,a),...a}
 }})
}
