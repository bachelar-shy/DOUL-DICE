import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';

test('explicit thread sharing is atomic, idempotent and follows main-message visibility',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-share-')),database=join(dir,'fixture.sqlite');
 let app=createDice({database});
 try{
  const base=await app.start();
  const req=async(path,token,method='GET',data,expected=200)=>{
   const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
   const body=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(body));return body;
  };
  const a=(await req('/api/dev/login','','POST',{user:'minh'})).token,b=(await req('/api/dev/login','','POST',{user:'jiwon'})).token;
  const room='/api/rooms/general',root=(await req(room+'/messages',a,'POST',{client_id:randomUUID(),text:'Synthetic root'},201)).message,thread=room+'/messages/'+root.id+'/thread';
  const local={client_id:randomUUID(),text:'Synthetic thread only'};
  await req(thread,b,'POST',local,201);
  assert.equal((await req(room+'/messages',a)).messages.length,1);
  const payload={client_id:randomUUID(),text:'Synthetic shared reply',also_send_to_chat:true};
  const r=(await req(thread,b,'POST',payload,201)).reply;
  const list=(await req(room+'/messages',a)).messages,main=list.find(x=>x.id===r.id);
  assert.equal(list.length,2);assert.equal(main.text,payload.text);assert.equal(main.sender_id,'jiwon');
  assert.equal((await req(thread,b,'POST',payload)).replayed,true);
  await req(thread,b,'POST',{...payload,also_send_to_chat:false},409);
  await req(thread,b,'POST',{client_id:randomUUID(),text:'Invalid',also_send_to_chat:null},400);
  assert.equal((await req(room+'/messages',a)).messages.length,2);
  const db=new DatabaseSync(database);
  try{
   assert.equal(db.prepare('SELECT COUNT(*) n FROM messages WHERE id=?').get(r.id).n,1);
   db.exec("CREATE TRIGGER fail_share BEFORE INSERT ON attachment_inventory BEGIN SELECT RAISE(ABORT,'synthetic failure'); END");
   const failed={client_id:randomUUID(),text:'Rollback fixture',also_send_to_chat:true};
   await req(thread,b,'POST',failed,500);
   assert.equal(db.prepare('SELECT COUNT(*) n FROM thread_replies WHERE client_id=?').get(failed.client_id).n,0);
   assert.equal(db.prepare('SELECT COUNT(*) n FROM messages WHERE text=?').get(failed.text).n,0);
   db.exec('DROP TRIGGER fail_share');
   await req(thread,b,'POST',failed,201);
  }finally{db.close()}
  await req(room+'/messages/'+r.id+'/hide',a,'POST',{});
  assert.equal((await req(thread,a)).replies.some(x=>x.id===r.id),false);
  assert.equal((await req(thread,b)).replies.some(x=>x.id===r.id),true);
  await req(room+'/messages/'+r.id+'/recall',b,'POST',{});
  assert.equal((await req(thread,b)).replies.some(x=>x.id===r.id),false);
  await req(thread,b,'POST',payload,409);
 }finally{await app.close();await rm(dir,{recursive:true,force:true})}
});
