import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { copyFile, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { createDice } from '../services/server.mjs';
import { verifiedBackup } from '../infra/verified-backup.mjs';

const output = resolve(process.argv[2]);
const path = '/api/rooms/general';
const authPath = '/api/dev/login';
const knownParts = ['QA original text', 'QA auxiliary part', 'QA third part'];
const digest = data => createHash('sha256').update(data).digest('hex');
const fileList = knownParts.map((text, idx) => ({filename: 'part' + idx + '.txt', data: Buffer.from(text).toString('base64')}));
const trial = {
  created_at: new Date().toISOString(),
  track: 'E',
  environment: 'Mac mini loopback DICE HTTP fixture and new synthetic SQLite database per case',
  case_results: [],
};

async function fixture(dir, callback) {
  const dbPath = join(dir, 'sample.sqlite');
  const svc = createDice({database: dbPath});
  try {
    const base = await svc.start();
    async function request(endpoint, token, method='GET', data) {
      const res = await fetch(base + endpoint, {method, headers: {...(token ? {Authorization: 'Bearer ' + token} : {}), ...(data ? {'Content-Type':'application/json'} : {})}, ...(data ? {body: JSON.stringify(data)} : {}), signal: AbortSignal.timeout(5000)});
      const body = res.headers.get('content-type')?.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
      return {status: res.status, body};
    }
    const owner = (await request(authPath, null, 'POST', {user:'minh'})).body.token;
    const member = (await request(authPath, null, 'POST', {user:'jiwon'})).body.token;
    const files = (attachments = fileList) => ({client_id:randomUUID(),text:'Synthetic media validation',attachments});
    const post = (data, expected=201) => request(path + '/messages', owner, 'POST', data).then(result => {
      assert.equal(result.status, expected);
      return result.body;
    });
    const send = async (data) => (await post(data)).message;
    const get = (message, part, endpoint='attachment', token=member) => request(path + '/messages/' + message.id + '/' + endpoint + '?part=' + part, token);
    const sql = (fn) => {
      const db = new DatabaseSync(dbPath);
      try { return fn(db); } finally { db.close(); }
    };
    return await callback({dbPath,base,owner,member,files,send,get,post,request,sql});
  } finally {
    await svc.close();
  }
}

async function run(id, subject, expectation, callback) {
  const dir = await mkdtemp(join(tmpdir(), 'dice-storage-e-'));
  let observed = {};
  try {
    await fixture(dir, ctx => callback(ctx, dir, observed));
    trial.case_results.push({id, subject, expectation, observed, status:'pass'});
  } catch (error) {
    trial.case_results.push({id, subject, expectation, observed, status:'fail', error:error.message});
  } finally {
    await rm(dir,{recursive:true,force:true});
  }
}

await run('E01', 'Parallel duplicate send and changed bytes', 'One committed message for exact duplicates. Altered bytes with same client ID return HTTP 409.', async ({files,post,request,owner,sql},dir,observed)=>{
  const data = files();
  const replies = await Promise.all(Array.from({length:4}, () => request(path + '/messages', owner, 'POST', data)));
  observed.statuses = replies.map(x => x.status).sort((a,b) => b-a);
  observed.message_ids_distinct = new Set(replies.map(x=>x.body.message?.id)).size;
  await post({...data, attachments:[fileList[0], {...fileList[1], data:Buffer.from('Changed same-name bytes').toString('base64')}, fileList[2]]},409);
  observed.conflict_status=409;
  observed.row_counts = sql(db => ['messages','message_attachments','attachment_parts','room_events'].map(table => db.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n));
  assert.deepEqual(observed.statuses,[201,200,200,200]);
  assert.equal(observed.message_ids_distinct,1);
  assert.deepEqual(observed.row_counts,[1,1,2,1]);
});
await run('E02','Attachment insertion failure before transaction commit','Injected second-part insert failure leaves no message, events, or attachment rows. Retrying same submission after removing fault is allowed.',async({files,post,sql},dir,observed)=>{
  sql(db => db.exec("CREATE TRIGGER inject_storage_abort BEFORE INSERT ON attachment_parts WHEN NEW.part=1 BEGIN SELECT RAISE(ABORT,'synthetic interrupted commit'); END"));
  const data = files();
  await post(data,500);
  observed.rows_after_abort = sql(db => ['messages','message_attachments','attachment_parts','room_events'].map(table => db.prepare('SELECT COUNT(*) n FROM ' + table).get().n));
  assert.deepEqual(observed.rows_after_abort,[0,0,0,0]);
  sql(db => db.exec('DROP TRIGGER inject_storage_abort'));
  const retry = await post(data);
  observed.recovery_parts=retry.message.attachments.length;
  assert.equal(observed.recovery_parts,3);
});
await run('E03','Same-length corruption, download and text preview','Member receives HTTP 409 on corrupted auxiliary BLOB for download and preview. A different valid part is still readable.',async({sql,files,send,get},dir,observed)=>{
  const message = await send(files());
  sql(db=>db.prepare('UPDATE attachment_parts SET content=? WHERE message_id=? AND part=1').run(Buffer.alloc(knownParts[1].length,120),message.id));
  const results = await Promise.all([get(message,1),get(message,1,'text-preview'),get(message,0)]);
  observed.statuses = results.map(x=>x.status);
  assert.deepEqual(observed.statuses,[409,409,200]);
  assert.deepEqual(results[2].body,Buffer.from(knownParts[0]));
});
await run('E04','Image bytes changed but image signature still recognized','Image preview refuses a corrupt body even when image metadata still parses.',async({sql,files,send,get,request,member},dir,observed)=>{
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=','base64');
  const message = await send(files([{filename:'qa.png',data:png.toString('base64')}]));
  const modified = Buffer.from(png);
  modified[modified.length-1] ^= 1;
  sql(db=>db.prepare('UPDATE message_attachments SET content=? WHERE message_id=?').run(modified,message.id));
  const target = path + '/messages/' + message.id + '/attachment?preview=1';
  observed.preview_status=(await request(target,member)).status;
  assert.equal(observed.preview_status,409);
});
await run('E05','Primary metadata missing while auxiliary part survives','Auxiliary download and preview are refused, and a backup carrying the orphan part is rejected.',async({sql,files,send,get,dbPath},dir,observed)=>{
  const message = await send(files());
  sql(db=>db.prepare('DELETE FROM message_attachments WHERE message_id=?').run(message.id));
  observed.foreign_key_errors = sql(db=>db.prepare('PRAGMA foreign_key_check').all().length);
  const results=await Promise.all([get(message,1),get(message,1,'text-preview')]);
  observed.statuses=results.map(x=>x.status);
  try {verifiedBackup(dbPath,join(dir,'backups')); observed.backup='published';}
  catch (error) {observed.backup='rejected';observed.reason=error.message;}
  assert.deepEqual(observed.statuses,[409,409]);
  assert.equal(observed.foreign_key_errors,0);
  assert.equal(observed.backup,'rejected');
  assert.match(observed.reason,/attachment inventory/);
});
await run('E06','Intermediate attachment part missing','A deleted expected part returns 409; later part with a number gap is unavailable, and backup rejects incomplete inventory.',async({sql,files,send,get,dbPath},dir,observed)=>{
  const message = await send(files());
  sql(db=>db.prepare('DELETE FROM attachment_parts WHERE message_id=? AND part=1').run(message.id));
  observed.statuses=(await Promise.all([get(message,1),get(message,2),get(message,0)])).map(x=>x.status);
  try {verifiedBackup(dbPath,join(dir,'backups'));observed.backup='published';}
  catch (error) {observed.backup='rejected';observed.reason=error.message;}
  assert.deepEqual(observed.statuses,[409,409,200]);
  assert.equal(observed.backup,'rejected');
  assert.match(observed.reason,/attachment inventory/);
});
await run('E07','Size metadata mismatch and corruption in a backup','Structural SQLite checks may pass, but content audit refuses size-inconsistent snapshot and removes its temporary artifact.',async({sql,files,send,dbPath},dir,observed)=>{
  const message = await send(files());
  sql(db=>db.prepare('UPDATE message_attachments SET size=size+1 WHERE message_id=?').run(message.id));
  observed.sqlite_integrity=sql(db=>db.prepare('PRAGMA integrity_check').get().integrity_check);
  const backupDir=join(dir,'backups');
  try {verifiedBackup(dbPath,backupDir);observed.backup='published';}
  catch (error) {observed.backup='rejected';observed.reason=error.message;}
  observed.directory_entries=(await readdir(backupDir)).length;
  assert.equal(observed.sqlite_integrity,'ok');
  assert.equal(observed.backup,'rejected');
  assert.match(observed.reason,/attachment inventory/);
  assert.equal(observed.directory_entries,0);
});
await run('E08','Healthy backup restore preserves attached data across process instances','Restore from candidate backup preserves three exact authorized payloads and their original SHA-256 values.',async({files,send,dbPath},dir,observed)=>{
  const message=await send(files());
  const snapshot=verifiedBackup(dbPath,join(dir,'backups'));
  observed.snapshot_manifest_valid=digest(await readFile(snapshot.target))===snapshot.sha256;
  const restoredPath=join(dir,'restored.sqlite');
  await copyFile(snapshot.target,restoredPath);
  const restored=createDice({database:restoredPath});
  try{
    const base=await restored.start();
    const r=await fetch(base+authPath,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'jiwon'})});
    const token=(await r.json()).token;
    observed.payload_hash_matches=[];
    for (const [part,data] of knownParts.entries()){
      const url=base+path+'/messages/'+message.id+'/attachment?part='+part;
      const res=await fetch(url,{headers:{Authorization:'Bearer '+token}});
      assert.equal(res.status,200);
      observed.payload_hash_matches.push(digest(Buffer.from(await res.arrayBuffer()))===digest(data));
    }
    assert.equal(observed.snapshot_manifest_valid,true);
    assert.deepEqual(observed.payload_hash_matches,[true,true,true]);
  } finally {await restored.close();}
});
await run('E09','Forwarding an attachment with corrupt bytes','Forward is refused atomically, leaving no copied message or attachment rows.',async({files,send,request,owner,sql},dir,observed)=>{
  const message=await send(files());
  sql(db=>db.prepare('UPDATE attachment_parts SET content=? WHERE message_id=? AND part=1').run(Buffer.alloc(knownParts[1].length,120),message.id));
  const d=await request(path+'/forward',owner,'POST',{operation_id:randomUUID(),ids:[message.id],revisions:[0],destinations:['private-minh'],kind:'individual',comment:''});
  observed.forward_status=d.status;
  observed.destination_message_count=sql(db=>db.prepare("SELECT COUNT(*) AS n FROM messages WHERE room_id='private-minh'").get().n);
  observed.total_attachment_rows=sql(db=>['message_attachments','attachment_parts'].map(table=>db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n));
  observed.destination_event_count=sql(db=>db.prepare("SELECT COUNT(*) AS n FROM room_events WHERE room_id='private-minh'").get().n);
  assert.equal(observed.forward_status,409);
  assert.equal(observed.destination_message_count,0);
  assert.deepEqual(observed.total_attachment_rows,[1,2]);
  assert.equal(observed.destination_event_count,0);
});
await writeFile(output,JSON.stringify(trial,null,2)+'\n',{mode:0o600});
console.log(JSON.stringify(trial,null,2));
if(trial.case_results.some(x=>x.status==='fail'))process.exitCode=1;
