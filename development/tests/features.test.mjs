import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

test('reply scope, idempotency, unread counts, monotonic receipts, search and restored state',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-features-'));const database=join(dir,'main.sqlite'),backup=join(dir,'backup.sqlite');
  let svc,base;
  async function open(path){svc=createDice({database:path});base=await svc.start();}
  async function req(path,token,method='GET',data){
    const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
    return {status:r.status,data:await r.json()};
  }
  async function login(user){const r=await req('/api/dev/login',null,'POST',{user});assert.equal(r.status,200);return r.data.token}
  async function send(token,text,room='general',reply_to=null,client_id=randomUUID()){return req('/api/rooms/'+room+'/messages',token,'POST',{text,client_id,reply_to})}
  const route='/api/rooms/general';
  try{
    await open(database);
    const a=await login('minh'),b=await login('jiwon'),b2=await login('jiwon');
    const first=(await send(a,'Korean 안녕하세요')).data.message;
    const second=(await send(b,'Vietnamese xin chào','general',first.id)).data.message;
    const secret=(await send(a,'Private keyword','private-minh')).data.message;
    assert.equal((await send(a,'Bad cross-room reply','general',secret.id)).status,400);
    assert.equal((await send(a,'Bad missing reply','general',randomUUID())).status,400);
    const list=(await req(route+'/messages',a)).data.messages;
    assert.equal(list[1].reply_to,first.id);assert.equal(list[1].reply_text,first.text);assert.equal(list[1].reply_sender,'Minh');
    const cid=randomUUID();const third=await send(a,'retry','general',first.id,cid);
    assert.equal(third.status,201);assert.equal((await send(a,'retry','general',first.id,cid)).data.message.id,third.data.message.id);
    assert.equal((await send(a,'retry','general',second.id,cid)).status,409);
    const room=(await req('/api/rooms',b)).data.rooms.find(r=>r.id==='general');assert.equal(room.unread,2);
    assert.equal((await req(route+'/read',b,'POST',{seq:secret.seq})).status,400);
    assert.equal((await req(route+'/read',b,'POST',{seq:third.data.message.seq})).data.last_seq,third.data.message.seq);
    assert.equal((await req(route+'/read',b,'POST',{seq:first.seq})).data.last_seq,third.data.message.seq);
    const sameUser=(await req('/api/rooms',b2)).data.rooms.find(r=>r.id==='general');assert.equal(sameUser.unread,0);
    const readers=(await req(route+'/read',a)).data.readers;
    assert.equal(readers.find(r=>r.user_id==='jiwon').last_seq,third.data.message.seq);
    assert.equal((await req('/api/rooms/private-minh/read',b)).status,403);
    assert.equal((await req('/api/rooms/private-minh/search?q=Private',b)).status,403);
    assert.equal((await req(route+'/search?q='+encodeURIComponent('안녕하세요'),b)).data.messages[0].id,first.id);
    assert.equal((await req(route+'/search?q=private',b)).data.messages.length,0);
    assert.equal((await req(route+'/search?q=',b)).status,400);
    svc.snapshot(backup);await svc.close();svc=null;await open(backup);
    const restored=await login('jiwon');assert.equal((await req('/api/rooms',restored)).data.rooms.find(r=>r.id==='general').unread,0);
    const after=(await req(route+'/messages',restored)).data.messages;assert.equal(after[1].reply_to,first.id);
  }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});
