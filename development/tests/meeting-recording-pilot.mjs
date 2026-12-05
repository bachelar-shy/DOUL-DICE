// Actual M4 hardware-encoding + separately mounted NAS-backed APFS test.
// Uses synthetic video/audio only; never processes a real meeting.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream} from 'node:fs';
import {mkdtemp,readFile,writeFile,copyFile,stat,realpath,rename} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {createRecordingArchive} from '../services/recording-archive.mjs';
const exec=promisify(execFile);
process.umask(0o077);
const [localRoot,nasParent,report,fixtureFlag]=process.argv.slice(2);
const requireSeparateDevice=fixtureFlag!=='--local-fixture';
if(!localRoot||!nasParent||!report)throw Error('Usage: recording-pilot PRIVATE_LOCAL_ROOT NAS_WORK_DIRECTORY REPORT');
const spool=await mkdtemp(join(await realpath(localRoot),'archive-spool-')),nas=await mkdtemp(join(await realpath(nasParent),'dice-meeting-archive-qa-'));
if(requireSeparateDevice)assert.notEqual((await stat(spool)).dev,(await stat(nas)).dev,'separate mounted volume required');
const ids=Object.fromEntries(['video','audio','detail'].map(k=>[k,randomUUID()]));
const src=join(spool,ids.video+'.mp4');
const results=[];
function pass(test,d={}){const x={test,status:'pass',...d};results.push(x);console.log(JSON.stringify(x))}
async function digest(p){const h=createHash('sha256');for await(const b of createReadStream(p))h.update(b);return h.digest('hex')}
try{
 const begin=performance.now();
 await exec('/opt/homebrew/bin/ffmpeg',['-nostdin','-v','error','-f','lavfi','-i','testsrc2=size=1280x720:rate=15','-f','lavfi','-i','sine=frequency=440:sample_rate=48000','-t','30','-c:v','h264_videotoolbox','-allow_sw','0','-b:v','3000k','-c:a','aac','-b:a','128k','-shortest',src],{timeout:90000});
 await copyFile(src,join(spool,ids.audio+'.mp4'));await copyFile(src,join(spool,ids.detail+'.mp4'));
 const sourceSize=(await stat(src)).size,sourceHash=await digest(src);
 pass('synthetic_30_second_source',{sourceBytes:sourceSize,generationSeconds:Math.round((performance.now()-begin)/100)/10});
 const archive=await createRecordingArchive({spoolRoot:spool,nasRoot:nas,requireSeparateDevice});await archive.checkCapacity();
 for(const [kind,id] of Object.entries(ids)){
  const start=performance.now(),a=await archive.archive({id,kind});
  assert.equal(a.replayed,false);assert.ok(Math.abs(a.durationSeconds-30)<1.5);assert.ok(a.bytes>0);
  assert.equal(await digest(join(spool,id+'.mp4')),sourceHash);assert.equal((await archive.archive({id,kind})).replayed,true);
  if(kind!=='detail')assert.ok(a.bytes<sourceSize);
  pass('archive_'+kind,{bytes:a.bytes,format:a.format,duration:a.durationSeconds,sourceBytes:sourceSize,reductionPercent:Math.round(100*(1-a.bytes/sourceSize)),elapsedSeconds:Math.round((performance.now()-start)/100)/10,estimated30minMB:Math.round(a.bytes/a.durationSeconds*1800/1e6),sourceRetained:true,replayed:true});
 }
 await assert.rejects(archive.archive({id:'../invalid',kind:'video'}),/Invalid recording identity/);
 const limited=await createRecordingArchive({spoolRoot:spool,nasRoot:nas,requireSeparateDevice,minFreeBytes:Number.MAX_SAFE_INTEGER});
 await assert.rejects(limited.archive({id:ids.video,kind:'video'}),/capacity gate/);
 pass('archive_capacity_and_path_fail_closed');
 // Corrupt a separate synthetic archived file, then verify that the worker refuses to reuse it.
 const mf=join(nas,ids.audio,'manifest.json');const original=await readFile(mf,'utf8'),m=JSON.parse(original);await writeFile(mf,JSON.stringify({...m,sha256:'0'.repeat(64)}));
 await assert.rejects(archive.archive({id:ids.audio,kind:'audio'}),/verification failed/);await writeFile(mf,original);
 assert.equal((await archive.archive({id:ids.audio,kind:'audio'})).replayed,true);pass('archive_tamper_detection');
 if(!requireSeparateDevice){
  const retryId=randomUUID(),off=nas+'-offline';await copyFile(src,join(spool,retryId+'.mp4'));
  // Only move our private synthetic directory, never a real NAS mount.
  await rename(nas,off);
  try{await assert.rejects(archive.archive({id:retryId,kind:'video'}));assert.ok((await stat(join(spool,'.ready-'+retryId,'recording.mp4'))).size>0);assert.equal(await digest(join(spool,retryId+'.mp4')),sourceHash)}finally{await rename(off,nas)}
  const ready=await archive.archive({id:retryId,kind:'video'});assert.equal(ready.replayed,false);assert.ok(ready.bytes>0);assert.equal(await digest(join(spool,retryId+'.mp4')),sourceHash);
  pass('mount_loss_preserves_verified_local_staging_and_retry',{synthetic_mount_loss:true,sourceRetained:true,verifiedTransferOnRestore:true});
 }
 await writeFile(report,JSON.stringify({status:'pass',spool,nas,requireSeparateDevice,results,limits:['30s synthetic 720p motion+tone','no real meeting Egress','not a 30min actual test','H.265 playback browser compatibility not guaranteed']},null,2)+'\n',{mode:0o600});
}catch(e){console.error('Recording pilot failed:',e.message);await writeFile(report,JSON.stringify({status:'failed',spool,nas,results,error:e.message},null,2)+'\n',{mode:0o600});process.exitCode=1}
