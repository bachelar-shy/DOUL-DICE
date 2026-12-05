import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';

test('selected quote uses current authorized source offsets, retries, and omits stale or concealed selections',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-quote-'));
  const service=createDice({database:join(dir,'fixture.sqlite')});
  try{
    const base=await service.start();
    async function request(path,token,method='GET',body,status=200){
      const response=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)});
      assert.equal(response.status,status,path);
      return response.json();
    }
    const owner=(await request('/api/dev/login',null,'POST',{user:'minh'})).token;
    const peer=(await request('/api/dev/login',null,'POST',{user:'jiwon'})).token;
    const path='/api/rooms/general/messages';
    const post=(token,data,status=201)=>request(path,token,'POST',{client_id:randomUUID(),...data},status);
    const source=(await post(owner,{text:'🧱 Alpha BETA Gamma'})).message;
    const start=source.text.indexOf('BETA');
    const reply={client_id:randomUUID(),text:'Confirmed only that section',reply_to:source.id,reply_range:{start,end:start+4,revision:0}};
    const result=await post(peer,reply);
    assert.equal(result.message.reply_text,'BETA');
    assert.deepEqual(result.message.reply_range,reply.reply_range);
    assert.equal((await post(peer,reply,200)).replayed,true);
    await post(peer,{...reply,reply_range:{...reply.reply_range,end:start+5}},409);
    await post(peer,{...reply,client_id:randomUUID(),reply_range:{start:1,end:2,revision:0}},400);
    await post(peer,{...reply,client_id:randomUUID(),reply_to:null},400);
    await post(peer,{...reply,client_id:randomUUID(),reply_range:{start:0,end:4000,revision:0}},400);

    const full=(await post(peer,{text:'Ordinary reply',reply_to:source.id})).message;
    assert.equal(full.reply_text,source.text);
    assert.equal(full.reply_partial,undefined);
    await request(path+'/'+source.id+'/edit',owner,'POST',{edit_id:randomUUID(),expected_revision:0,text:'🧱 Updated source'});
    await post(peer,{...reply,client_id:randomUUID()},409);
    assert.equal((await post(peer,reply,200)).message.reply_text,null);
    const {events}=await request('/api/rooms/general/events?after=0',owner);
    assert.equal(events.find(e=>e.message.id===result.message.id).message.reply_range,null);
    assert.equal(events.find(e=>e.message.id===full.id).message.reply_text,'🧱 Updated source');

    const next=(await post(owner,{text:'visible PRIVATE hidden'})).message;
    const hidden=(await post(peer,{text:'Reply before concealment',reply_to:next.id,reply_range:{start:8,end:15,revision:0}})).message;
    await request(path+'/'+next.id+'/hide',peer,'POST',{});
    const history=async(token,id)=>(await request(path,token)).messages.find(item=>item.id===id);
    assert.equal((await history(peer,hidden.id)).reply_text,null);
    assert.equal((await history(owner,hidden.id)).reply_text,'PRIVATE');
    await request(path+'/'+next.id+'/recall',owner,'POST',{});
    assert.equal((await history(owner,hidden.id)).reply_text,null);
  }finally{await service.close();await rm(dir,{recursive:true,force:true})}
});
