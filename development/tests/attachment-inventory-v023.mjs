import assert from 'node:assert/strict';import {randomUUID,createHash} from 'node:crypto';import {mkdtemp,rm,readFile,readdir,copyFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';import {verifiedBackup} from '../infra/verified-backup.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex'),path='/api/rooms/general',files=[0,1,2].map(i=>({filename:'qa-'+i+'.txt',data:Buffer.from('SYNTHETIC '+i).toString('base64')}));
const cases=[];function add(name,fn){cases.push({name,fn})}
async function fixture(c){
 const dir=await mkdtemp(join(tmpdir(),'dice-inventory-'));const database=join(dir,'fixture.sqlite');let svc,base;
 try{
  const open=async()=>{svc=createDice({database});base=await svc.start()};
  const close=async()=>{await svc.close();svc=null};
  async function req(p,t,data,status=200){const r=await fetch(base+p,{method:data===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},...(data===undefined?{}:{body:JSON.stringify(data)})});const b=r.headers.get('content-type')?.includes('json')?await r.json():Buffer.from(await r.arrayBuffer());assert.equal(r.status,status,p);return b}
  const login=async()=>[(await req('/api/dev/login',null,{user:'minh'})).token,(await req('/api/dev/login',null,{user:'jiwon'})).token];
  const sql=fn=>{const db=new DatabaseSync(database);try{return fn(db)}finally{db.close()}};
  const backup=()=>verifiedBackup(database,join(dir,'backup'));
  const send=async(t,f=files)=>{const p={client_id:randomUUID(),text:'SYNTHETIC inventory',attachments:f};return {p,m:(await req(path+'/messages',t,p,201)).message}};
  const get=(m,t,part,status)=>req(path+'/messages/'+m.id+'/attachment?part='+part,t,undefined,status);
  const forward=(m,t,status)=>req(path+'/forward',t,{operation_id:randomUUID(),ids:[m.id],revisions:[0],destinations:['private-minh'],kind:'individual',comment:''},status);
  const info=await c.fn({dir,database,open,close,req,login,sql,backup,send,get,forward});
  console.log(JSON.stringify({name:c.name,status:'pass',...info}));
 }catch(e){console.log(JSON.stringify({name:c.name,status:'fail',error:e.message}));process.exitCode=1}
 finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true})}
}
add('last_part_missing_prior_backup_retained',async({open,login,send,sql,get,forward,req,backup,dir})=>{
 await open();const [A,B]=await login(),{p,m}=await send(A);const good=backup(),h=hash(await readFile(good.target));sql(db=>db.prepare('DELETE FROM attachment_parts WHERE message_id=? AND part=2').run(m.id));
 await get(m,B,2,409);await get(m,B,0,200);await forward(m,A,409);await req(path+'/messages',A,p,409);
 assert.throws(backup,/inventory/);assert.equal(hash(await readFile(good.target)),h);assert.equal((await readdir(join(dir,'backup'))).length,2);
 return {missing_tail_detected:true,valid_part_readable:true,replay_and_forward_blocked:true,previous_backup_preserved:true};
});
add('all_attachment_rows_missing',async({open,login,send,sql,get,forward,backup})=>{
 await open();const[A,B]=await login(),{m}=await send(A);
 sql(db=>{db.prepare('DELETE FROM attachment_parts WHERE message_id=?').run(m.id);db.prepare('DELETE FROM message_attachments WHERE message_id=?').run(m.id)});
 await get(m,B,0,409);await forward(m,A,409);assert.throws(backup,/inventory/);return {complete_missing_detected:true};
});
add('metadata_and_blob_coherent_tamper',async({open,login,send,sql,get,backup})=>{
 await open();const[A,B]=await login(),{m}=await send(A);const changed=Buffer.from('SYNTHETIC changed');
 sql(db=>db.prepare('UPDATE message_attachments SET content=?,size=?,sha256=? WHERE message_id=?').run(changed,changed.length,hash(changed),m.id));
 await get(m,B,0,409);assert.throws(backup,/inventory/);return {independent_expected_metadata_detected_tamper:true};
});
add('inventory_row_deleted_and_zero_attachments',async({open,login,send,sql,get,backup})=>{
 await open();const[A,B]=await login(),{m}=await send(A,[]);
 await get(m,B,0,404);const good=backup();assert.equal(good.schema,16);
 sql(db=>db.prepare('DELETE FROM attachment_inventory WHERE message_id=?').run(m.id));
 await get(m,B,0,409);assert.throws(backup,/inventory/);return {legitimate_zero_parts_distinguished_from_missing_inventory:true};
});
add('inventory_atomic_on_failed_attachment_insert',async({open,login,req,sql,send})=>{
 await open();const[A]=await login();sql(db=>db.exec("CREATE TRIGGER qa_abort BEFORE INSERT ON attachment_parts BEGIN SELECT RAISE(ABORT,'synthetic failure'); END"));
 await req(path+'/messages',A,{client_id:randomUUID(),text:'SYNTHETIC interrupted',attachments:files},500);
 const counts=sql(db=>['messages','message_attachments','attachment_parts','attachment_inventory','room_events'].map(t=>db.prepare('SELECT count(*) n FROM '+t).get().n));assert.deepEqual(counts,[0,0,0,0,0]);
 sql(db=>db.exec('DROP TRIGGER qa_abort'));await send(A);return {rollback_counts:counts};
});
await Promise.all(cases.map(fixture));
