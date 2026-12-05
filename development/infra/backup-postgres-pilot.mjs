// Paired local backups of the dedicated DICE PostgreSQL pilot and SQLite identity.
// No automatic removal of existing snapshots. A capacity gate protects the disk.
import {execFileSync} from 'node:child_process';
import {chmodSync,mkdirSync,statSync,statfsSync,readdirSync,writeFileSync,renameSync,openSync,closeSync,createReadStream,existsSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {resolve,join,basename} from 'node:path';
const [identityPath,backupDir]=process.argv.slice(2);
if(process.argv.length!==4)throw Error('Usage: backup-postgres-pilot.mjs IDENTITY_DB BACKUP_DIR');
const identity=resolve(identityPath),directory=resolve(backupDir),container='dice-v023-persistent-mnlaat';
if(basename(identity)!=='identity.sqlite'||!statSync(identity).isFile()||(statSync(identity).mode&0o077))throw Error('Private DICE identity store required');
mkdirSync(directory,{recursive:true,mode:0o700});
if(statSync(directory).mode&0o077)throw Error('Private backup directory required');
const publish=status=>{const path=join(directory,'status.json.'+randomUUID());writeFileSync(path,JSON.stringify(status,null,2)+'\n',{mode:0o600,flag:'wx'});renameSync(path,join(directory,'status.json'))};
const run=(args,extra={})=>execFileSync('docker',args,{encoding:'utf8',timeout:120000,maxBuffer:8*1024*1024,...extra});
const sha=path=>new Promise((resolve,reject)=>{const h=createHash('sha256'),s=createReadStream(path);s.on('error',reject);s.on('data',v=>h.update(v));s.on('end',()=>resolve(h.digest('hex')))});
let pending;
try{
 const count=readdirSync(directory).filter(n=>/^snapshot-.*$/.test(n)&&!n.endsWith('.partial')).length;
 if(count>=56)throw Error('Backup capacity reached; explicit rotation required');
 const fs=statfsSync(directory);if(fs.bavail*fs.bsize<4*1024**3)throw Error('Insufficient backup storage');
 const label=run(['inspect','-f','{{index .Config.Labels "com.doul.dice.cutover"}}',container]).trim();
 const mount=run(['inspect','-f','{{range .Mounts}}{{.Name}}:{{.Destination}}{{end}}',container]).trim();
 if(label!=='mnlaat'||mount!=='dice-v023-data-mnlaat:/var/lib/postgresql/data')throw Error('Unexpected database container');
 const name='snapshot-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomUUID();pending=join(directory,name+'.partial');mkdirSync(pending,{mode:0o700});
 const dbFile=join(pending,'identity.sqlite'),dump=join(pending,'dice.pgdump');
 let db=new DatabaseSync(identity,{readOnly:true});try{
  if(db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1')throw Error('Not the migrated identity store');
  db.prepare('VACUUM INTO ?').run(dbFile);chmodSync(dbFile,0o600)
 }finally{db.close()}
 db=new DatabaseSync(dbFile,{readOnly:true});let accounts,credentialCount;
 try{
  if(db.prepare('PRAGMA integrity_check').get().integrity_check!=='ok'||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Identity integrity check failed');
  accounts=db.prepare('SELECT count(*) n FROM users').get().n;credentialCount=db.prepare('SELECT count(*) n FROM credentials').get().n
 }finally{db.close()}
 const fd=openSync(dump,'wx',0o600);try{run(['exec',container,'pg_dump','-U','postgres','-d','dice','-Fc','--no-owner','--no-privileges'],{stdio:['ignore',fd,'pipe']})}finally{closeSync(fd)}
 if(!statSync(dump).size)throw Error('Empty PostgreSQL backup');
 // Verify the actual captured archive, not the source database. pg_restore
 // parses/decompresses the entire archive to a discard stream.
 let list;const tocFd=openSync(dump,'r');try{list=run(['exec','-i',container,'pg_restore','--list'],{stdio:[tocFd,'pipe','pipe']})}finally{closeSync(tocFd)}
 if(!list.includes('TABLE DATA')||!list.includes('messages')||!list.includes('attachment_inventory'))throw Error('Archive TOC missing required data');
 const input=openSync(dump,'r');try{run(['exec','-i',container,'pg_restore','--no-owner','--no-privileges','--file=/dev/null'],{stdio:[input,'ignore','pipe']})}finally{closeSync(input)}
 const files=[];for(const f of [dbFile,dump])files.push({file:basename(f),bytes:statSync(f).size,sha256:await sha(f)});
 const manifest={status:'verified',created_at:new Date().toISOString(),container,accounts,credential_count:credentialCount,files,checks:['SQLite integrity','SQLite foreign keys','PostgreSQL archive TOC','PostgreSQL full decompression','SHA256'],scope:'local paired backup; no offsite copy; identity and PG snapshots are individually consistent'};
 writeFileSync(join(pending,'manifest.json'),JSON.stringify(manifest,null,2)+'\n',{mode:0o600,flag:'wx'});
 const final=join(directory,name);renameSync(pending,final);pending=null;publish({state:'ok',snapshot:name,created_at:manifest.created_at,files:files.map(f=>({file:f.file,bytes:f.bytes,sha256:f.sha256}))});
 console.log(JSON.stringify({status:'pass',snapshot:name,accounts,credential_count:credentialCount,files:files.length}));
}catch(e){publish({state:'blocked',checked_at:new Date().toISOString(),partial:pending?basename(pending):null,error:String(e.code||e.message).slice(0,160)});console.error('DICE backup blocked: '+String(e.code||e.message).slice(0,160));process.exitCode=1}
