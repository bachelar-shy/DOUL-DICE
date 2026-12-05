// Bounded offline recording optimization. Trusted egress files only, no web uploads.
// NAS is mounted explicitly and checked before every write; the source is retained.
import {createHash,randomUUID} from 'node:crypto';
import {createReadStream,constants} from 'node:fs';
import {realpath,lstat,stat,statfs,mkdir,mkdtemp,open,readFile,writeFile,rename,rm,copyFile,unlink} from 'node:fs/promises';
import {resolve,join,basename} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
async function hashFile(p){const h=createHash('sha256');for await(const b of createReadStream(p))h.update(b);return h.digest('hex')}
async function secureDir(p){const abs=resolve(p);const s=await lstat(abs);if(!s.isDirectory()||s.isSymbolicLink()||await realpath(abs)!==abs||(s.mode&0o077)||s.uid!==process.getuid())throw Error('Private canonical recording directory required');return {path:abs,device:s.dev}}
async function fsync(p){const f=await open(p,'r');try{await f.sync()}finally{await f.close()}}
const profiles={audio:{ext:'opus',codec:'opus',format:'opus',audioRate:'32k'},video:{ext:'mp4',codec:'hevc',format:'hevc-mp4',width:1280,height:720,rate:'700k',audioRate:'48k'},detail:{ext:'mp4',codec:'hevc',format:'hevc-mp4',width:1920,height:1080,rate:'1800k',audioRate:'64k'}};
export async function createRecordingArchive({spoolRoot,nasRoot,requireSeparateDevice=true,minFreeBytes=4*1024**3,maxSourceBytes=20*1024**3,maxDuration=4*3600,ffmpeg='/opt/homebrew/bin/ffmpeg',ffprobe='/opt/homebrew/bin/ffprobe'}){
 const source=await secureDir(spoolRoot),dest=await secureDir(nasRoot);
 if(source.path===dest.path||requireSeparateDevice&&source.device===dest.device)throw Error('Separate mounted recording volume required');
 let busy=false;
 async function mount(){const x=await secureDir(dest.path);if(x.device!==dest.device)throw Error('Recording volume changed');const f=await statfs(dest.path);if(f.bavail*f.bsize<minFreeBytes)throw Error('Recording volume capacity gate');return x}
 async function probe(file){
  const {stdout}=await exec(ffprobe,['-v','error','-protocol_whitelist','file,pipe','-show_entries','stream=codec_type,codec_name,width,height,bit_rate:format=duration,size','-of','json',file],{timeout:30000,maxBuffer:1024*1024});
  const data=JSON.parse(stdout),duration=Number(data.format?.duration);
  if(!Number.isFinite(duration)||duration<=0||duration>maxDuration)throw Error('Invalid recording duration');
  return {duration,streams:data.streams??[],size:Number(data.format?.size)}
 }
 async function inspectReady(dir,id,kind,sourceDigest){
  const mf=join(dir,'manifest.json'),st=await lstat(mf);if(!st.isFile()||st.isSymbolicLink()||st.size>8192)throw Error('Invalid archive manifest');
  const m=JSON.parse(await readFile(mf,'utf8')),profile=profiles[kind],file=join(dir,'recording.'+profile.ext),f=await lstat(file);
  if(m.id!==id||m.kind!==kind||m.source_sha256!==sourceDigest||m.format!==profile.format||m.bytes!==f.size||!f.isFile()||f.isSymbolicLink()||await hashFile(file)!==m.sha256)throw Error('Existing archive verification failed');
  return {bytes:m.bytes,sha256:m.sha256,format:m.format,durationSeconds:m.duration_seconds,replayed:true}
 }
 return {
 async checkCapacity(){
  const local=await statfs(source.path);if(local.bavail*local.bsize<minFreeBytes)throw Error('Recording spool capacity gate');
  await mount();const file=join(dest.path,'.write-probe-'+randomUUID());let made=false;
  try{await writeFile(file,Buffer.from('DICE storage health probe'),{flag:'wx',mode:0o600});made=true;await fsync(file);if((await readFile(file,'utf8'))!=='DICE storage health probe')throw Error('Recording storage write verification failed')}finally{if(made)await unlink(file)}
 },
 async archive({id,kind,signal}){
  if(!UUID.test(id)||!profiles[kind])throw Error('Invalid recording identity');
  if(busy)throw Error('Archive worker already busy');
  busy=true;let stage,nasStage;
  try{
   signal?.throwIfAborted();const localSpace=await statfs(source.path);if(localSpace.bavail*localSpace.bsize<minFreeBytes)throw Error('Recording spool capacity gate');
   if((await secureDir(source.path)).device!==source.device)throw Error('Recording source volume changed');
   const profile=profiles[kind],src=join(source.path,id+'.mp4'),s=await lstat(src);
   if(!s.isFile()||s.isSymbolicLink()||s.size<=0||s.size>maxSourceBytes)throw Error('Recording source unavailable or exceeds limit');
   const input=await probe(src),sourceDigest=await hashFile(src);
   if(!input.streams.some(x=>x.codec_type==='audio'))throw Error('Recording audio stream unavailable');
   if(kind!=='audio'&&!input.streams.some(x=>x.codec_type==='video'))throw Error('Recording video stream unavailable');
   const target=join(dest.path,id),localReady=join(source.path,'.ready-'+id);
   // Validate a published archive when its mount is available. On mount failure
   // preserve any verified local work and retry the transfer later.
   try{await mount();const current=await lstat(target);if(!current.isDirectory()||current.isSymbolicLink())throw Error('Invalid destination');return await inspectReady(target,id,kind,sourceDigest)}catch(e){if(e.code!=='ENOENT'&&!['Recording volume changed','Recording volume capacity gate','Private canonical recording directory required'].includes(e.message)&&e.code!=='EIO')throw e}
   let localExists=false;try{const r=await lstat(localReady);if(!r.isDirectory()||r.isSymbolicLink())throw Error('Invalid local staging');await inspectReady(localReady,id,kind,sourceDigest);localExists=true}catch(e){if(e.code!=='ENOENT')throw e}
   if(!localExists){
   stage=await mkdtemp(join(source.path,'.processing-'+id+'-'));
   const output=join(stage,'recording.'+profile.ext);
   const args=['-hide_banner','-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-threads','2','-i',src,'-map','0:a:0'];
   if(kind==='audio')args.push('-vn','-c:a','libopus','-b:a',profile.audioRate,'-vbr','on','-ac','1','-application','voip');
   else args.push('-map','0:v:0','-vf','scale=w='+profile.width+':h='+profile.height+':force_original_aspect_ratio=decrease:force_divisible_by=2','-r','15','-c:v','hevc_videotoolbox','-allow_sw','0','-b:v',profile.rate,'-tag:v','hvc1','-c:a','aac','-b:a',profile.audioRate,'-ac','1','-movflags','+faststart');
   args.push('-n',output);
   await exec(ffmpeg,args,{timeout:Math.max(90000,Math.min(7200000,Math.ceil(input.duration*2000))),maxBuffer:1024*1024,signal});
   const encoded=await probe(output),o=await lstat(output),after=await lstat(src);
   if(Math.abs(input.duration-encoded.duration)>Math.max(1.5,input.duration*.015)||o.size<=0||after.size!==s.size||after.mtimeMs!==s.mtimeMs||await hashFile(src)!==sourceDigest)throw Error('Recording output duration or source integrity mismatch');
   if(!encoded.streams.some(x=>x.codec_type===(kind==='audio'?'audio':'video')&&x.codec_name===profile.codec))throw Error('Unexpected recording codec');
   await exec(ffmpeg,['-nostdin','-v','error','-xerror','-protocol_whitelist','file,pipe','-threads','2','-i',output,'-f','null','-'],{timeout:Math.max(90000,Math.min(7200000,Math.ceil(input.duration*1500))),maxBuffer:1024*1024,signal});
   const digest=await hashFile(output),result={id,kind,format:profile.format,bytes:o.size,sha256:digest,source_sha256:sourceDigest,source_bytes:s.size,duration_seconds:encoded.duration,verified_at:new Date().toISOString(),source_retained:true};
   await writeFile(join(stage,'manifest.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx',mode:0o600});
   await fsync(output);await fsync(join(stage,'manifest.json'));
   await rename(stage,localReady);stage=null;await fsync(source.path);
   }
   // Local encoding is complete. Never transcode directly across a network volume.
   const local=await inspectReady(localReady,id,kind,sourceDigest);
   signal?.throwIfAborted();await mount();nasStage=await mkdtemp(join(dest.path,'.transfer-'+id+'-'));
   for(const f of ['recording.'+profile.ext,'manifest.json']){signal?.throwIfAborted();await mount();await copyFile(join(localReady,f),join(nasStage,f),constants.COPYFILE_EXCL);await fsync(join(nasStage,f))}
   await inspectReady(nasStage,id,kind,sourceDigest);await mount();
   await rename(nasStage,target);nasStage=null;await fsync(dest.path);
   const ready=await inspectReady(target,id,kind,sourceDigest);
   // Only redundant derived staging is removed; trusted source is retained.
   await rm(localReady,{recursive:true,force:true});
   return {...ready,replayed:false}
  }finally{try{if(stage)await rm(stage,{recursive:true,force:true});if(nasStage)await rm(nasStage,{recursive:true,force:true})}finally{busy=false}}
 }
 }
}
