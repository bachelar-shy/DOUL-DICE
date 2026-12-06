import {test} from 'node:test';import assert from 'node:assert/strict';
import {generateKeyPairSync,createHash} from 'node:crypto';import {mkdtemp,writeFile,rm,symlink} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';
import {signRelease,verifyRelease,openDesktopRelease} from '../services/desktop-release.mjs';
test('signed desktop catalog verifies files, rejects tampering and downgrades',async()=>{
 const root=await mkdtemp(join(tmpdir(),'dice-release-test-')),keys=generateKeyPairSync('ed25519'),pub=keys.publicKey.export({format:'pem',type:'spki'}),now=1000;
 try{
  const artifacts=[];
  for(const [platform,filename] of [['macos-arm64','DICE-v0.0.30-connected-macos-arm64.zip'],['windows-x64','DICE-v0.0.30-win-x64-Setup.exe']]){
   const content=Buffer.from('synthetic '+platform);await writeFile(join(root,filename),content);artifacts.push({platform,filename,size:content.length,sha256:createHash('sha256').update(content).digest('hex')})
  }
  const signed=signRelease({format:1,version:'0.0.30',sequence:30,expires_at:2000,artifacts},keys.privateKey);
  await writeFile(join(root,'release.json'),JSON.stringify(signed));
  const release=await openDesktopRelease({root,publicKey:pub,minSequence:30,clock:()=>now});
  assert.equal(release.metadata({platform:'windows-x64',currentVersion:'0.0.29'}).update_available,true);
  assert.equal(release.metadata({platform:'windows-x64',currentVersion:'0.0.31'}).update_available,false);
  assert.throws(()=>verifyRelease({...signed,sequence:31},pub,{clock:()=>now}),{status:503});
  assert.throws(()=>verifyRelease(signed,pub,{clock:()=>now,minSequence:31}),{status:503});
  assert.throws(()=>verifyRelease(signed,pub,{clock:()=>2000}),{status:503});
  await writeFile(join(root,artifacts[0].filename),Buffer.alloc(artifacts[0].size));await assert.rejects(release.artifact('macos-arm64'),{status:503});
 }finally{await rm(root,{recursive:true,force:true})}
});
