// Local operator trust boundary for Unix release artifacts and config.
// No privilege changes, file creation, path discovery or symlink traversal.
import fs from 'node:fs';
import path from 'node:path';
const denied=()=>Error('Private, owned release path required');
export function requirePrivateReleasePath(file,kind){
 if(typeof process.getuid!=='function'||typeof file!=='string'||!path.isAbsolute(file)||path.resolve(file)!==file)throw denied();
 const uid=process.getuid(),info=fs.lstatSync(file);
 if(!(kind==='directory'?info.isDirectory():info.isFile())||
    info.uid!==uid||(info.mode&0o077)||fs.realpathSync(file)!==file)throw denied();
 // Reject writable shared parents. A root/service-owned sticky directory
 // (e.g. /private/tmp) is acceptable; it cannot rename another owner's
 // immediate child. Trusted local owners remain the security boundary.
 for(let dir=path.dirname(file);;dir=path.dirname(dir)){
  const p=fs.lstatSync(dir);
  if(!p.isDirectory()||![0,uid].includes(p.uid)||((p.mode&0o022)&&!(p.mode&0o1000)))throw denied();
  if(dir===path.dirname(dir))break;
 }
 return info;
}
export function readPrivateReleaseFile(file,maximum){
 const before=requirePrivateReleasePath(file,'artifact');
 if(!Number.isSafeInteger(maximum)||maximum<1||before.size<1||before.size>maximum)throw Error('Private release file size invalid');
 const {O_RDONLY,O_NOFOLLOW,O_NONBLOCK}=fs.constants;
 if(!O_NOFOLLOW||!O_NONBLOCK)throw denied();
 const fd=fs.openSync(file,O_RDONLY|O_NOFOLLOW|O_NONBLOCK);
 try{
  const opened=fs.fstatSync(fd);
  const same=(a,b)=>a.dev===b.dev&&a.ino===b.ino&&a.uid===b.uid&&a.mode===b.mode&&a.size===b.size&&a.mtimeMs===b.mtimeMs&&a.ctimeMs===b.ctimeMs;
  if(!opened.isFile()||!same(before,opened))throw denied();
  const bytes=Buffer.alloc(opened.size+1);let used=0;
  while(used<bytes.length){
   const n=fs.readSync(fd,bytes,used,bytes.length-used,null);
   if(n===0)break;
   used+=n;
  }
  if(used!==opened.size||!same(opened,fs.fstatSync(fd))||
     !same(opened,requirePrivateReleasePath(file,'artifact')))throw denied();
  return bytes.subarray(0,used);
 }finally{fs.closeSync(fd)}
}
