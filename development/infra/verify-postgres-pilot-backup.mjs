// Rehearse one paired snapshot in its own network-disabled PostgreSQL container.
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {closeSync,copyFileSync,createReadStream,lstatSync,mkdtempSync,openSync,readFileSync,rmSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename,join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const image='postgres:17-alpine';
const filenames=['identity.sqlite','dice.pgdump'];
const checksSql=`
WITH files AS (
 SELECT message_id,0 AS part,filename,mime,size,sha256,content FROM message_attachments
 UNION ALL
 SELECT message_id,part,filename,mime,size,sha256,content FROM attachment_parts
), actual AS (
 SELECT message_id,jsonb_agg(jsonb_build_object(
  'part',part,'filename',filename,'mime',mime,'size',size,'sha256',sha256
 ) ORDER BY part) AS parts,
 bool_and(size>0 AND size=octet_length(content) AND sha256=encode(sha256(content),'hex')) AS bytes_ok,
 count(*)=max(part)+1 AND min(part)=0 AND max(part)<=4 AS parts_ok
 FROM files GROUP BY message_id
)
SELECT json_build_object(
 'schema', (SELECT value FROM dice_meta WHERE key='core_schema'),
 'migration', (SELECT value FROM dice_meta WHERE key='legacy_migration'),
 'users', (SELECT count(*) FROM users),
 'rooms', (SELECT count(*) FROM rooms),
 'messages', (SELECT count(*) FROM messages),
 'attachments', (SELECT count(*) FROM files),
 'threads', (SELECT count(*) FROM thread_replies),
 'events', (SELECT count(*) FROM room_events),
 'credentials', (SELECT count(*) FROM credentials),
 'sessions', (SELECT count(*) FROM auth_sessions),
 'inventory_ok', NOT EXISTS (
   SELECT 1 FROM messages m LEFT JOIN attachment_inventory i ON i.message_id=m.id
   LEFT JOIN actual a ON a.message_id=m.id
   WHERE i.expected_json IS DISTINCT FROM coalesce(a.parts,'[]'::jsonb)
    OR a.bytes_ok IS FALSE OR a.parts_ok IS FALSE
 ),
 'user_ids', (SELECT coalesce(json_agg(id),'[]'::json) FROM users)
)`;

function privateSnapshot(path){
 const dir=resolve(path);
 const info=lstatSync(dir);
 if(!info.isDirectory()||(info.mode&0o077)||basename(dir).endsWith('.partial'))throw Error('Published private snapshot directory required');
 for(const name of ['manifest.json',...filenames]){
  if(!lstatSync(join(dir,name)).isFile())throw Error('Snapshot entries must be regular files');
 }
 const manifestPath=join(dir,'manifest.json');
 if(statSync(manifestPath).size>65536)throw Error('Invalid backup manifest size');
 const manifest=JSON.parse(readFileSync(manifestPath,'utf8'));
 if(manifest?.status!=='verified'||!Number.isSafeInteger(manifest.accounts)||!Number.isSafeInteger(manifest.credential_count)
  ||manifest.accounts<0||manifest.credential_count<0||manifest.credential_count>manifest.accounts||!Array.isArray(manifest.files)||manifest.files.length!==filenames.length)throw Error('Invalid paired backup manifest');
 for(const name of filenames){
  const entry=manifest.files.find(f=>f?.file===name);
  if(!entry||!Number.isSafeInteger(entry.bytes)||entry.bytes<=0||!/^[a-f0-9]{64}$/.test(entry.sha256))throw Error('Invalid paired file digest');
 }
 return {dir,manifest};
}

async function checkedCopy(dir,tmp,manifest,name){
 const file=join(tmp,name),source=join(dir,name);
 copyFileSync(source,file);
 const digest=createHash('sha256');
 for await(const bytes of createReadStream(file))digest.update(bytes);
 const expected=manifest.files.find(f=>f.file===name);
 if(statSync(file).size!==expected.bytes||digest.digest('hex')!==expected.sha256)throw Error('Backup digest or size mismatch: '+name);
 return file;
}

function verifyIdentity(file,manifest){
 const db=new DatabaseSync(file,{readOnly:true});
 try{
  if(db.prepare("SELECT value FROM dice_meta WHERE key='identity_only'").get()?.value!=='1'
   ||db.prepare('PRAGMA integrity_check').all().some(r=>r.integrity_check!=='ok')
   ||db.prepare('PRAGMA foreign_key_check').all().length)throw Error('Invalid restored SQLite identity store');
  const accounts=db.prepare('SELECT count(*) n FROM users').get().n;
  const credentials=db.prepare('SELECT user_id FROM credentials').all().map(r=>r.user_id);
  if(accounts!==manifest.accounts||credentials.length!==manifest.credential_count)throw Error('Identity manifest counts do not match');
  return credentials;
 }finally{db.close()}
}

function runDocker(args,options={}){
 try{
  return execFileSync('docker',args,{encoding:'utf8',maxBuffer:16*1024*1024,timeout:120000,...options});
 }catch(error){
  throw Error('Restore Docker '+args[0]+' failed'+(error.code==='ETIMEDOUT'?' (timeout)':''));
 }
}

async function ready(name){
 for(let tries=0;tries<60;tries++){
  try{
   runDocker(['exec',name,'pg_isready','-q','-h','127.0.0.1','-U','postgres','-d','dice_restore'],{timeout:2000,stdio:'ignore'});
   return;
  }catch{
   await delay(500);
  }
 }
 throw Error('Isolated PostgreSQL restore database did not start');
}

export async function verifyPilotBackup(snapshot){
 const {dir,manifest}=privateSnapshot(snapshot);
 const tmp=mkdtempSync(join(tmpdir(),'dice-backup-audit-'));
 const name='dice-backup-audit-'+randomUUID();
 let started=false;
 try{
  const identity=await checkedCopy(dir,tmp,manifest,'identity.sqlite');
  const archive=await checkedCopy(dir,tmp,manifest,'dice.pgdump');
  const credentialIds=verifyIdentity(identity,manifest);
  runDocker(['run','--pull=never','--rm','-d','--name',name,'--network','none',
   '--memory','1024m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=768m',
   '-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_restore',image],
   {env:{...process.env,POSTGRES_PASSWORD:randomBytes(24).toString('hex')},timeout:45000});
  started=true;
  await ready(name);
  const fd=openSync(archive,'r');
  try{
   runDocker(['exec','-i',name,'pg_restore','-U','postgres','-d','dice_restore','--exit-on-error',
    '--single-transaction','--no-owner','--no-privileges'],{stdio:[fd,'ignore','pipe']});
  }finally{closeSync(fd)}
  const result=JSON.parse(runDocker(['exec',name,'psql','-XqAt','-U','postgres','-d','dice_restore',
   '-v','ON_ERROR_STOP=1','-c',checksSql]).trim());
  if(result.schema!=='18'||result.migration!=='verified-schema15'||result.credentials||result.sessions)throw Error('Restored PostgreSQL pilot schema or credential separation failed');
  if(!result.inventory_ok)throw Error('Restored attachment inventory or bytes failed');
  const domainIds=new Set(result.user_ids);
  if(credentialIds.some(id=>!domainIds.has(id)))throw Error('Restored identity and domain account records do not match');
  return {
   status:'pass',
   scope:'isolated restore validation; no cross-database point-in-time guarantee',
   schema:result.schema,
   accounts:manifest.accounts,
   password_accounts:credentialIds.length,
   domain_counts:{users:result.users,rooms:result.rooms,messages:result.messages,attachments:result.attachments,threads:result.threads,events:result.events},
   checks:['manifest digests','SQLite integrity and foreign keys','PostgreSQL actual restore','PostgreSQL attachment inventory and bytes','identity-domain roster'],
  };
 }finally{
  try{
   if(started)runDocker(['stop','-t','3',name],{timeout:15000,stdio:'ignore'});
  }finally{rmSync(tmp,{recursive:true,force:true})}
 }
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==3){console.error('Usage: verify-postgres-pilot-backup.mjs SNAPSHOT_DIRECTORY');process.exitCode=1}
 else{
  try{console.log(JSON.stringify(await verifyPilotBackup(process.argv[2]),null,2))}
  catch(error){console.error('DICE restore rehearsal failed: '+error.message);process.exitCode=1}
 }
}
