import test from 'node:test';import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {randomUUID} from 'node:crypto';import {createDice} from '../services/server.mjs';
test('explicit mention spans: exact token offsets, plain text distinction, visibility and retry',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-mention-spans-'));const svc=createDice({database:join(dir,'test.sqlite')});
 try{
  const base=await svc.start();
  async function req(path,tok,method='GET',data,expected=200){const r=await fetch(base+path,{method,headers:{...(tok?{Authorization:'Bearer '+tok}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});assert.equal(r.status,expected,path);return r.json()}
  const A=(await req('/api/dev/login',null,'POST',{user:'minh'})).token,B=(await req('/api/dev/login',null,'POST',{user:'jiwon'})).token;
  const r='/api/rooms/general',text='😀 @Jiwon QA';
  const spans=[{user_id:'jiwon',start:3,end:9,label:'@Jiwon'}];
  const payload={client_id:randomUUID(),text,mentions:['jiwon'],mention_spans:spans};
  const m=(await req(r+'/messages',A,'POST',payload,201)).message;assert.deepEqual(m.mention_spans,spans);
  assert.equal((await req('/api/rooms',B)).rooms.find(x=>x.id==='general').mentions,1);
  assert.equal((await req(r+'/messages',A,'POST',payload)).replayed,true);
  await req(r+'/messages',A,'POST',{...payload,client_id:randomUUID(),mention_spans:[{...spans[0],start:4}]},400);
  await req(r+'/messages',A,'POST',{...payload,client_id:randomUUID(),mention_spans:[]},400);
  await req(r+'/messages',A,'POST',{...payload,mention_spans:undefined},409);
  const plain=(await req(r+'/messages',A,'POST',{client_id:randomUUID(),text:'@Jiwon plain text'},201)).message;
  assert.deepEqual(plain.mentions,[]);assert.deepEqual(plain.mention_spans,[]);
  await req(r+'/messages/'+m.id+'/edit',A,'POST',{edit_id:randomUUID(),expected_revision:0,text:'😀 @Jiwon revised'});
  const revised=(await req(r+'/messages',B)).messages.find(x=>x.id===m.id);assert.deepEqual(revised.mention_spans,spans);
  await req(r+'/messages/'+m.id+'/edit',A,'POST',{edit_id:randomUUID(),expected_revision:1,text:'Removed explicit token'});
  const changed=(await req(r+'/messages',B)).messages.find(x=>x.id===m.id);assert.deepEqual(changed.mentions,[]);assert.deepEqual(changed.mention_spans,[]);
  assert.equal((await req('/api/rooms',B)).rooms.find(x=>x.id==='general').mentions,0);
  assert.deepEqual((await req('/api/me',B)).capabilities,[]);
  await req('/api/admin/employees',B,'GET',undefined,403);
  await req('/api/admin/audit',B,'GET',undefined,403);
 }finally{await svc.close();await rm(dir,{recursive:true,force:true})}
});
