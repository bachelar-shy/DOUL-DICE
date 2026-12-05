// Optional local periodic snapshot process, managed separately from messenger.
// No automatic deletion or privileged OS changes. Stop at capacity or low space.
import {verifiedBackup} from './verified-backup.mjs';
import {mkdirSync,writeFileSync,renameSync} from 'node:fs';
import {resolve,join} from 'node:path';
const [source,folder,interval='21600000',once='']=process.argv.slice(2);
if(!source||!folder||!/^\d+$/.test(interval)||Number(interval)<3600000||Number(interval)>86400000||once&&!['--once'].includes(once))throw Error('Usage: node infra/backup-agent.mjs SOURCE BACKUP_DIRECTORY INTERVAL_MS [--once]');
const directory=resolve(folder);mkdirSync(directory,{recursive:true,mode:0o700});const status=join(directory,'status.json');
function publish(data){
 const tmp=join(directory,'status.json.tmp');writeFileSync(tmp,JSON.stringify(data,null,2)+'\n',{mode:0o600});renameSync(tmp,status);
}
let lastSuccess=null;
function tick(){
 try{const result=verifiedBackup(source,directory,{maxBackups:12,minFreeBytes:4*1024**3});lastSuccess={file:result.file,sha256:result.sha256,bytes:result.bytes,schema:result.schema,created_at:result.created_at};publish({state:'ok',interval_ms:Number(interval),last_success:lastSuccess});console.log('Verified backup:',result.file)}
 catch(e){publish({state:'blocked',interval_ms:Number(interval),last_success:lastSuccess,error:String(e.message).slice(0,200),checked_at:new Date().toISOString()});console.error('Backup blocked:',e.message);if(once)process.exitCode=1}
}
tick();if(!once){const timer=setInterval(tick,Number(interval));for(const sig of ['SIGTERM','SIGINT'])process.once(sig,()=>{clearInterval(timer);process.exit(0)})}
