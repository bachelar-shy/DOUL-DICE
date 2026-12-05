import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';
test('room previews, current edit projection, global scope and private message isolation, sender/date filters',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-ui-api-'));const svc=createDice({database:join(dir,'test.sqlite')});
 try{
  const base=await svc.start();
  async function req(path,token,method='GET',body){
   const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:res.status,data:await res.json()};
  }
  const a=(await req('/api/dev/login',null,'POST',{user:'minh'})).data.token,b=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).data.token;
  const p='/api/rooms/general',secret='/api/rooms/private-minh';
  const one=(await req(p+'/messages',a,'POST',{client_id:randomUUID(),text:'needle shared first'})).data.message;
  const two=(await req(p+'/messages',b,'POST',{client_id:randomUUID(),text:'needle shared second'})).data.message;
  const privateMsg=(await req(secret+'/messages',a,'POST',{client_id:randomUUID(),text:'needle hidden'})).data.message;
  let rooms=(await req('/api/rooms',a)).data.rooms;assert.equal(rooms[0].id,'private-minh');assert.equal(rooms[0].last_message_text,'needle hidden');
  const group=rooms.find(r=>r.id==='general');assert.equal(group.last_message_text,'needle shared second');assert.equal(group.last_message_sender,'Jiwon');assert.equal(group.member_count,2);
  await req(p+'/messages/'+two.id+'/edit',b,'POST',{edit_id:randomUUID(),expected_revision:0,text:'needle updated'});
  rooms=(await req('/api/rooms',a)).data.rooms;assert.equal(rooms.find(r=>r.id==='general').last_message_text,'needle updated');
  const own=(await req('/api/search?q=needle&scope=messages',a)).data.messages;assert.equal(own.length,3);assert.ok(own.some(m=>m.id===privateMsg.id));
  const other=(await req('/api/search?q=needle&scope=messages',b)).data.messages;assert.equal(other.length,2);assert.ok(other.every(m=>m.room_id==='general'));assert.ok(other.some(m=>m.text==='needle updated'&&m.room_name==='General'));
  assert.equal((await req('/api/search?q=needle',null)).status,401);
  assert.equal((await req('/api/search?q=Minh&scope=chats',b)).data.chats.length,0);
  assert.equal((await req('/api/search?q=Minh&scope=people',b)).data.people[0].id,'minh');
  assert.equal((await req('/api/search?q=x&scope=bad',a)).status,400);
  assert.equal((await req(p+'/search?q=needle&sender=minh',b)).data.messages[0].id,one.id);
  const today=new Date().toISOString().slice(0,10);
  assert.equal((await req(p+'/search?q=needle&from='+today+'&to='+today,b)).data.messages.length,2);
  assert.equal((await req(p+'/search?q=needle&from=2000-01-01&to=2000-01-02',b)).data.messages.length,0);
  assert.equal((await req(p+'/search?q=needle&from=2030-01-01&to=2000-01-02',b)).status,400);
  assert.equal((await req(secret+'/search?q=needle',b)).status,403);
  for(const invalid of ['2025-02-29','2026-04-31','2026-13-01','2026-2-01']){
   assert.equal((await req(p+'/search?'+new URLSearchParams({q:'needle',from:invalid}),b)).status,400);
   assert.equal((await req(p+'/search?'+new URLSearchParams({q:'needle',to:invalid}),b)).status,400);
  }
  assert.equal((await req(p+'/search?q=needle&from=2024-02-29&to=2024-02-29',b)).status,200);
  assert.equal((await req(p+'/search?q=needle&from=&to=',b)).data.messages.length,2);
  const saved=[];
  for(let i=0;i<53;i++){
   const spelling=i%2?'TIẾNG VIỆT':'tiếng việt'.normalize('NFD');
   const message=await req(p+'/messages',a,'POST',{client_id:randomUUID(),text:spelling+' '+i});
   assert.equal(message.status,201);
   saved.push(message.data.message.id);
  }
  await req(secret+'/messages',a,'POST',{client_id:randomUUID(),text:'TIẾNG VIỆT private'});
  for(const [path,params] of [[p+'/search',{q:'tiếng việt'}],['/api/search',{q:'TIẾNG VIỆT'.normalize('NFD'),scope:'messages'}]]){
   const query=(more)=>path+'?'+new URLSearchParams({...params,...more});
   const first=(await req(query(),b)).data;
   assert.deepEqual(first.messages.map(m=>m.id),saved.slice(3).reverse());
   assert.equal(first.next_before,first.messages.at(-1).seq);
   const second=(await req(query({before:first.next_before}),b)).data;
   assert.deepEqual(second.messages.map(m=>m.id),saved.slice(0,3).reverse());
   assert.equal(second.next_before,null);
   assert.equal((await req(query({before:'0'}),b)).status,400);
   assert.equal((await req(query({before:'9007199254740992'}),b)).status,400);
  }
  assert.deepEqual((await req(p+'/search?q=TIENG',b)).data.messages,[]);
  console.log('PASS room previews, edits, private isolation, Unicode search, strict dates and keyset pagination');
 }finally{await svc.close();await rm(dir,{recursive:true,force:true})}
});
