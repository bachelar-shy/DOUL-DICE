// Authorized reader for finalized recordings. No raw spool or arbitrary filenames.
// Fail closed if the NAS disappears or a manifest/file no longer matches DB metadata.
import {createHash} from 'node:crypto';
import {constants} from 'node:fs';
import {lstat,realpath,open,readFile} from 'node:fs/promises';
import {resolve,join,dirname} from 'node:path';
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const formats={'hevc-mp4':{name:'recording.mp4',mime:'video/mp4',ext:'mp4'},opus:{name:'recording.opus',mime:'audio/ogg',ext:'opus'}};
const fail=(status,message)=>Object.assign(Error(message),{status});
async function directory(path){
 const s=await lstat(path);
 if(!s.isDirectory()||s.isSymbolicLink()||await realpath(path)!==path||s.uid!==process.getuid()||(s.mode&0o077))throw Error('Private canonical archive required');
 return s;
}
export async function createRecordingReader({nasRoot,mountRoot=null,requireSeparateDevice=true,maxBytes=20*1024**3}){
 const root=resolve(nasRoot),first=await directory(root);
 const mountPath=mountRoot&&resolve(mountRoot);
 if(requireSeparateDevice&&(!mountPath||!(root===mountPath||root.startsWith(mountPath+'/'))))throw Error('Explicit mounted archive root required');
 async function checkMount(){if(requireSeparateDevice){const m=await lstat(mountPath);if(!m.isDirectory()||m.isSymbolicLink()||await realpath(mountPath)!==mountPath||m.dev===(await lstat(dirname(mountPath))).dev||m.dev!==first.dev)throw Error('Mounted recording archive required')}}
 await checkMount();
 let active=0;
 async function mounted(){await checkMount();if((await directory(root)).dev!==first.dev)throw Error('Recording volume changed')}
 return {
 async open(meta){
  if(!UUID.test(meta?.id||'')||!formats[meta.format]||meta.state!=='ready'||!/^[a-f0-9]{64}$/i.test(meta.sha256||'')||!Number.isSafeInteger(Number(meta.bytes))||Number(meta.bytes)<=0||Number(meta.bytes)>maxBytes)throw fail(404,'Recording unavailable');
  if(active>=2)throw fail(503,'Recording reader busy');
  active++;let fd,closed=false;
  const close=async()=>{if(closed)return;closed=true;try{await fd?.close()}finally{active--}};
  try{
   await mounted();const dir=join(root,meta.id);if((await directory(dir)).dev!==first.dev)throw Error('Archive directory changed');
   const mf=join(dir,'manifest.json'),ms=await lstat(mf);
   if(!ms.isFile()||ms.isSymbolicLink()||ms.size>8192||ms.dev!==first.dev)throw Error('Manifest unavailable');
   const manifest=JSON.parse(await readFile(mf,'utf8')),spec=formats[meta.format];
   if(manifest.id!==meta.id||manifest.kind!==meta.kind||manifest.format!==meta.format||manifest.bytes!==Number(meta.bytes)||manifest.sha256!==meta.sha256)throw Error('Manifest mismatch');
   const file=join(dir,spec.name);
   fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
   const before=await fd.stat();if(!before.isFile()||before.dev!==first.dev||before.size!==Number(meta.bytes))throw Error('Recording size mismatch');
   const h=createHash('sha256');for await(const chunk of fd.createReadStream({start:0,autoClose:false}))h.update(chunk);
   const after=await fd.stat();if(h.digest('hex')!==meta.sha256||before.mtimeMs!==after.mtimeMs||before.size!==after.size)throw Error('Recording integrity mismatch');
   await mounted();return {size:after.size,mime:spec.mime,filename:'dice-recording-'+meta.id+'.'+spec.ext,stream:(start,end)=>fd.createReadStream({start,end,autoClose:false}),close};
  }catch(e){await close();if(e.status)throw e;throw fail(503,'Recording storage unavailable or integrity check failed')}
 }
 };
}
export function recordingRange(value,size){
 if(value===undefined)return {start:0,end:size-1,partial:false};
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);
 if(!m||(!m[1]&&!m[2]))return null;
 let start,end;
 if(!m[1]){const suffix=Number(m[2]);if(!Number.isSafeInteger(suffix)||suffix<=0)return null;start=Math.max(0,size-suffix);end=size-1}
 else {start=Number(m[1]);end=m[2]?Number(m[2]):size-1}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return null;
 return {start,end:Math.min(end,size-1),partial:true}
}
