import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {randomUUID} from 'node:crypto';
import {createDice} from '../services/server.mjs';
test('chat flags are personal, separate from message flags, durable and removed with membership',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-v018-'));
 const database=join(dir,'test.sqlite');let svc=createDice({database}),base=await svc.start();
 async function req(path,token,method='GET',data,expected=200){
  const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const d=await response.json();assert.equal(response.status,expected,path+' '+JSON.stringify(d));return d
 }
 const login=async user=>(await req('/api/dev/login',null,'POST',{user})).token;
 try{
  const A=await login('minh'),B=await login('jiwon');
  const general='/api/rooms/general',msg=(await req(general+'/messages',A,'POST',{client_id:randomUUID(),text:'Synthetic flagged item'},201)).message;
  const first=await req(general+'/chat-flag',A,'POST',{active:true});assert.ok(first.room.flagged_at);
  const second=await req(general+'/chat-flag',A,'POST',{active:true});assert.equal(second.room.flagged_at,first.room.flagged_at);
  await req(general+'/messages/'+msg.id+'/flag',A,'POST',{active:true});
  assert.equal((await req('/api/important',A)).chats[0].id,'general');
  assert.equal((await req('/api/important',A)).entries[0].message_id,msg.id);
  assert.equal((await req('/api/important',B)).chats.length,0);
  assert.equal((await req('/api/important',B)).entries.length,0);
  await req('/api/rooms/private-minh/chat-flag',B,'POST',{active:true},403);
  await req(general+'/chat-flag',A,'POST',{active:'yes'},400);
  await svc.close();svc=createDice({database});base=await svc.start();
  assert.equal((await req('/api/important',A)).chats[0].flagged_at,first.room.flagged_at);
  await req(general+'/chat-flag',A,'POST',{active:false});assert.equal((await req('/api/important',A)).chats.length,0);assert.equal((await req('/api/important',A)).entries.length,1);
  const group=(await req('/api/rooms',A,'POST',{kind:'group',name:'Synthetic Flag QA',members:['jiwon']},201)).room,r='/api/rooms/'+group.id;
  await req(r+'/chat-flag',B,'POST',{active:true});
  await req(r+'/management',A,'POST',{action:'remove',user_id:'jiwon'});
  assert.equal((await req('/api/important',B)).chats.length,0);
  await req(r+'/management',A,'POST',{action:'add',members:['jiwon']});
  assert.equal((await req('/api/important',B)).chats.length,0);
 }finally{await svc.close();await rm(dir,{recursive:true,force:true})}
});
