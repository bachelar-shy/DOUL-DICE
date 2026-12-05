import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {setTimeout as delay} from 'node:timers/promises';
import {verifyPilotBackup} from '../infra/verify-postgres-pilot-backup.mjs';

const tmp=mkdtempSync(join(tmpdir(),'dice-paired-fixture-'));
const name='dice-paired-fixture-'+randomUUID();
const env={...process.env,POSTGRES_PASSWORD:randomBytes(24).toString('hex')};
const docker=(args,options={})=>execFileSync('docker',args,{env,timeout:30000,...options});
const sql=input=>docker(['exec','-i',name,'psql','-qX','-U','postgres','-v','ON_ERROR_STOP=1'],{input,stdio:['pipe','ignore','pipe']});
const capture=()=>docker(['exec',name,'pg_dump','-Fc','-U','postgres','--no-owner','--no-privileges']);
const results=[];
function pair(tag,archive,id='qa-backup-account'){
 const dir=join(tmp,tag);
 mkdirSync(dir,{mode:0o700});
 const db=new DatabaseSync(join(dir,'identity.sqlite'));
 try{
  db.exec("CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT); INSERT INTO dice_meta VALUES('identity_only','1'); CREATE TABLE users(id TEXT PRIMARY KEY); CREATE TABLE credentials(user_id TEXT PRIMARY KEY REFERENCES users(id))");
  db.prepare('INSERT INTO users VALUES(?)').run(id);
  db.prepare('INSERT INTO credentials VALUES(?)').run(id);
 }finally{db.close()}
 writeFileSync(join(dir,'dice.pgdump'),archive,{mode:0o600});
 const files=['identity.sqlite','dice.pgdump'].map(file=>{
  const bytes=readFileSync(join(dir,file));
  return {file,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')}
 });
 writeFileSync(join(dir,'manifest.json'),JSON.stringify({status:'verified',accounts:1,credential_count:1,files}),{mode:0o600});
 return dir;
}
let started=false;
try{
 docker(['run','--pull=never','--rm','-d','--name',name,'--network','none','--memory','512m',
  '--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine']);
 started=true;
 let ready=false;
 for(let tries=0;tries<50;tries++){
  try{docker(['exec',name,'pg_isready','-q','-h','127.0.0.1','-U','postgres'],{stdio:'ignore'});ready=true;break}
  catch{await delay(300)}
 }
 assert.ok(ready,'synthetic PostgreSQL ready');
 for(const file of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql']){
  sql(readFileSync(new URL('../infra/postgres/'+file,import.meta.url),'utf8'));
 }
 sql(`
 INSERT INTO dice_meta(key,value) VALUES('legacy_migration','verified-schema15');
 INSERT INTO users VALUES('qa-backup-account','Synthetic restore account');
 INSERT INTO rooms(id,name,created_by) VALUES('test-room','Synthetic restore room','qa-backup-account');
 INSERT INTO members VALUES('test-room','qa-backup-account');
 INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES
 ('test-message','test-room','qa-backup-account','test-client','Synthetic restore message','2026-12-05T00:00:00Z');
 INSERT INTO message_attachments SELECT 'test-message','example.txt','text/plain',4,encode(sha256('test'::bytea),'hex'),'test'::bytea;
 INSERT INTO attachment_inventory SELECT 'test-message',jsonb_build_array(jsonb_build_object('part',0,'filename','example.txt',
 'mime','text/plain','size',4,'sha256',encode(sha256('test'::bytea),'hex'))),'captured';
 INSERT INTO thread_replies(id,root_id,sender_id,client_id,text,created_at) VALUES
 ('test-reply','test-message','qa-backup-account','test-reply-client','Synthetic reply','2026-12-05T00:00:00Z');
 `);
 const archive=capture();
 const good=await verifyPilotBackup(pair('good',archive));
 assert.deepEqual(good.domain_counts,{users:1,rooms:1,messages:1,attachments:1,threads:1,events:0});
 assert.equal(good.password_accounts,1);
 results.push({scenario:'paired_snapshot_restored',...good});

 const changed=pair('changed',archive);
 writeFileSync(join(changed,'dice.pgdump'),Buffer.concat([archive,Buffer.from('changed')]));
 await assert.rejects(verifyPilotBackup(changed),/digest or size mismatch/);
 results.push({scenario:'modified_archive_rejected_before_restore',status:'pass'});

 await assert.rejects(verifyPilotBackup(pair('invalid-archive',Buffer.from('not a pg archive'))),/Restore Docker exec failed/);
 results.push({scenario:'invalid_archive_with_matching_manifest_rejected',status:'pass'});

 await assert.rejects(verifyPilotBackup(pair('different-roster',archive,'qa-missing-account')),/identity and domain account records do not match/);
 results.push({scenario:'individually_valid_but_incomparable_pair_rejected',status:'pass'});

 sql("UPDATE message_attachments SET content='bad!'::bytea");
 await assert.rejects(verifyPilotBackup(pair('bad-file',capture())),/attachment inventory or bytes failed/);
 results.push({scenario:'restorable_archive_with_corrupt_attachment_rejected',status:'pass'});
}finally{
 try{if(started)docker(['stop','-t','3',name],{stdio:'ignore'})}
 finally{rmSync(tmp,{recursive:true,force:true})}
 if(process.argv[2])writeFileSync(resolve(process.argv[2]),JSON.stringify({results},null,2)+'\n',{mode:0o600});
 console.log(JSON.stringify({results},null,2));
}
