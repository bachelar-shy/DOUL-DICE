// Local SQLite snapshot with independent integrity and FK checks and SHA-256 manifest.
// Does not overwrite existing backups or remove them automatically.
import {DatabaseSync} from 'node:sqlite';
import {createHash,randomUUID} from 'node:crypto';
import {mkdirSync,statSync,statfsSync,writeFileSync,renameSync,unlinkSync,openSync,readSync,closeSync,chmodSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {verifyAttachmentSnapshot} from '../services/attachment-integrity.mjs';
export function verifiedBackup(source,directory,{maxBackups=24,minFreeBytes=512*1024*1024}={}){
 source=resolve(source);directory=resolve(directory);
 if(!statSync(source).isFile())throw Error('Source DB must exist');
 mkdirSync(directory,{recursive:true,mode:0o700});
 const backups=readdirSync(directory).filter(n=>/^dice-.*\.sqlite$/.test(n));
 if(backups.length>=maxBackups)throw Error('Backup capacity reached; rotate verified snapshots explicitly');
 const fs=statfsSync(directory),free=fs.bavail*fs.bsize;
 if(free<Math.max(minFreeBytes,statSync(source).size*3))throw Error('Insufficient backup storage');
 const name='dice-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID(),target=join(directory,name+'.sqlite'),temp=target+'.partial',manifest=target+'.json';
 let db=null,check=null;
 try{
  db=new DatabaseSync(source,{readOnly:true});db.prepare('VACUUM INTO ?').run(temp);db.close();db=null;
  check=new DatabaseSync(temp,{readOnly:true});if(check.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||check.prepare('PRAGMA foreign_key_check').all().length)throw Error('Snapshot integrity failed');
  verifyAttachmentSnapshot(check);
  const schema=check.prepare('PRAGMA user_version').get().user_version,mode=check.prepare("SELECT value FROM dice_meta WHERE key='mode'").get()?.value,messages=check.prepare('SELECT COUNT(*) AS n FROM messages').get().n;check.close();check=null;
  if(!['fixture','pilot'].includes(mode))throw Error('Unexpected database mode');
  chmodSync(temp,0o600);const hash=createHash('sha256'),fd=openSync(temp,'r'),buf=Buffer.allocUnsafe(1024*1024);try{let count;while((count=readSync(fd,buf,0,buf.length,null))>0)hash.update(buf.subarray(0,count))}finally{closeSync(fd)}
  const sha256=hash.digest('hex'),meta={file:name+'.sqlite',sha256,schema,mode,messages,bytes:statSync(temp).size,created_at:new Date().toISOString()};
  if(existsSync(target)||existsSync(manifest))throw Error('Backup path collision');
  renameSync(temp,target);writeFileSync(manifest,JSON.stringify(meta,null,2)+'\n',{mode:0o600,flag:'wx'});
  return {target,manifest,...meta}
 }finally{if(check)check.close();if(db)db.close();if(existsSync(temp))unlinkSync(temp)}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==4)throw Error('Usage: node infra/verified-backup.mjs SOURCE_DB BACKUP_DIRECTORY');
 console.log(JSON.stringify(verifiedBackup(process.argv[2],process.argv[3]),null,2))
}
