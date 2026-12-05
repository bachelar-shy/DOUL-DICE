import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

test('durability, two clients, ordered catch-up, permissions, retries and restore',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-test-'));const database=join(dir,'main.sqlite');const backup=join(dir,'backup.sqlite');
  let svc,base;
  async function open(path){svc=createDice({database:path});base=await svc.start();}
  async function request(path,{method='GET',data,token,origin}={}){
    const res=await fetch(base+path,{method,headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Authorization:'Bearer '+token}:{}),...(origin?{Origin:origin}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:res.status,data:await res.json()};
  }
  async function login(user){const res=await request('/api/dev/login',{method:'POST',data:{user}});assert.equal(res.status,200);return res.data.token;}
  const route='/api/rooms/general/messages';
  try{
    await open(database);assert.equal((await request('/health')).status,200);
    assert.equal((await request(route)).status,401);
    assert.equal((await request('/api/dev/login',{method:'POST',data:{user:'minh'},origin:'https://invalid.example'})).status,403);
    const a=await login('minh'),b=await login('jiwon');
    assert.equal((await request('/api/rooms/private-minh/messages',{token:b})).status,403);
    assert.equal((await request('/api/rooms/private-minh/messages',{method:'POST',token:b,data:{client_id:randomUUID(),text:'No'}})).status,403);
    const first={client_id:randomUUID(),text:'Xin chao / 안녕하세요'};
    const post=(token,data)=>request(route,{method:'POST',token,data});
    const sent=await post(a,first);assert.equal(sent.status,201);
    const duplicate=await post(a,first);assert.equal(duplicate.status,200);assert.equal(duplicate.data.message.id,sent.data.message.id);
    assert.equal((await post(a,{...first,text:'changed'})).status,409);
    const recv=await request(route+'?after=0',{token:b});assert.equal(recv.data.messages.length,1);assert.equal(recv.data.messages[0].text,first.text);
    const second=await post(b,{client_id:randomUUID(),text:'Reply'});assert.equal(second.status,201);
    const catchup=await request(route+'?after='+recv.data.next,{token:a});assert.equal(catchup.data.messages.length,1);assert.equal(catchup.data.messages[0].id,second.data.message.id);
    const page=await request(route+'?after='+catchup.data.next,{token:b});assert.equal(page.data.messages.length,0);
    svc.snapshot(backup);await svc.close();svc=null;
    await open(database);const re=await login('jiwon');assert.equal((await request(route,{token:re})).data.messages.length,2);
    await svc.close();svc=null;await open(backup);
    const restored=await login('minh');const list=(await request(route,{token:restored})).data.messages;
    assert.equal(list.length,2);assert.equal(list[0].id,sent.data.message.id);assert.equal(list[1].id,second.data.message.id);
  }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});
