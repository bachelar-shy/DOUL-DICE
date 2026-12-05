import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';
test('edit: sender only, version check, retry, old text absent from API, quote update, event cursors and restore',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-edit-'));const database=join(dir,'main.sqlite'),backup=join(dir,'backup.sqlite');
 let svc,base;
 async function open(path){svc=createDice({database:path});base=await svc.start();}
 async function req(path,token,method='GET',data){
  const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,data:await r.json()};
 }
 async function login(user){return (await req('/api/dev/login',null,'POST',{user})).data.token;}
 const p='/api/rooms/general';
 try{
  await open(database);const a=await login('minh'),b=await login('jiwon');
  const send={client_id:randomUUID(),text:'original-private-phrase'};
  const message=(await req(p+'/messages',a,'POST',send)).data.message;
  const reply=(await req(p+'/messages',b,'POST',{client_id:randomUUID(),text:'reply',reply_to:message.id})).data.message;
  const before=(await req(p+'/events',b)).data;
  assert.equal(before.events.length,2);
  const route=p+'/messages/'+message.id+'/edit',payload={edit_id:randomUUID(),expected_revision:0,text:'updated Vietnamese xin chào'};
  assert.equal((await req(route,b,'POST',payload)).status,403);
  assert.equal((await req('/api/rooms/private-minh/messages/'+message.id+'/edit',a,'POST',payload)).status,404);
  const edited=await req(route,a,'POST',payload);assert.equal(edited.status,200);assert.equal(edited.data.message.revision,1);
  assert.equal(edited.data.message.seq,message.seq);assert.equal(edited.data.message.id,message.id);
  assert.equal((await req(route,a,'POST',payload)).data.replayed,true);
  assert.equal((await req(route,a,'POST',{...payload,text:'different'})).status,409);
  assert.equal((await req(route,a,'POST',{...payload,edit_id:randomUUID()})).status,409);
  const next=(await req(p+'/events?after='+before.next,b)).data;
  assert.equal(next.events.length,1);assert.equal(next.events[0].type,'message.edited');assert.equal(next.events[0].message.text,payload.text);
  assert.equal((await req(p+'/messages',b)).data.messages.find(m=>m.id===reply.id).reply_text,payload.text);
  assert.equal((await req(p+'/search?q=original-private-phrase',b)).data.messages.length,0);
  assert.equal((await req(p+'/search?q=updated',b)).data.messages[0].id,message.id);
  assert.ok(!JSON.stringify((await req(p+'/events',b)).data).includes('original-private-phrase'));
  const sentAgain=(await req(p+'/messages',a,'POST',send)).data;
  assert.equal(sentAgain.replayed,true);assert.equal(sentAgain.message.text,payload.text);
  const second={edit_id:randomUUID(),expected_revision:1,text:'second update'};
  assert.equal((await req(route,a,'POST',second)).data.message.revision,2);
  assert.equal((await req(route,a,'POST',payload)).data.message.revision,2);
  assert.equal((await req(p+'/events?after='+next.next,b)).data.events.length,1);
  svc.snapshot(backup);await svc.close();svc=null;await open(backup);
  const c=await login('jiwon');assert.equal((await req(p+'/messages',c)).data.messages[0].text,'second update');
 }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});
test('v4 event migration preserves previous cursor and current message',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-v4-migrate-'));const path=join(dir,'legacy.sqlite');let svc;
 try{
  // Construct current fixture, then reconstruct the exact v4 journal schema for a migration test.
  svc=createDice({database:path});await svc.start();await svc.close();svc=null;
  const db=new DatabaseSync(path);
  db.exec(`PRAGMA foreign_keys=ON; DROP TRIGGER attachment_inventory_on_message; DROP TRIGGER member_epoch_created; DROP TABLE attachment_inventory; DROP TABLE member_epochs; DROP TRIGGER dice_message_created; DROP TRIGGER dice_message_edited; DROP TABLE room_events; DROP TABLE message_edits;
    CREATE TABLE room_events(event_seq INTEGER PRIMARY KEY AUTOINCREMENT,room_id TEXT NOT NULL REFERENCES rooms(id),message_id TEXT NOT NULL REFERENCES messages(id),event_type TEXT NOT NULL CHECK(event_type IN ('message.created')),created_at TEXT NOT NULL,UNIQUE(message_id,event_type));
    CREATE INDEX room_events_room_seq ON room_events(room_id,event_seq);
    INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at) VALUES('00000000-0000-4000-8000-000000000003','general','minh','00000000-0000-4000-8000-000000000004','legacy','2026-12-02T00:00:00Z');
    INSERT INTO room_events(event_seq,room_id,message_id,event_type,created_at) VALUES(41,'general','00000000-0000-4000-8000-000000000003','message.created','2026-12-02T00:00:00Z');
    PRAGMA user_version=4;`);db.close();
  svc=createDice({database:path});const base=await svc.start();
  const login=await fetch(base+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'minh'})}).then(r=>r.json());
  const headers={Authorization:'Bearer '+login.token,'Content-Type':'application/json'};
  const history=await fetch(base+'/api/rooms/general/events',{headers}).then(r=>r.json());
  assert.equal(history.next,41);assert.equal(history.events[0].message.text,'legacy');
  const id=history.events[0].message.id;
  const edit=await fetch(base+'/api/rooms/general/messages/'+id+'/edit',{method:'POST',headers,body:JSON.stringify({edit_id:randomUUID(),expected_revision:0,text:'edited legacy'})});
  assert.equal(edit.status,200);
  const after=await fetch(base+'/api/rooms/general/events?after=41',{headers}).then(r=>r.json());
  assert.equal(after.events.length,1);assert.ok(after.next>41);assert.equal(after.events[0].message.text,'edited legacy');
 }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});
