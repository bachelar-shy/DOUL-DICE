import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';
test('room event journal: monotonic cursor, private isolation, retry, restart and snapshot',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'dice-events-'));let svc,base;
 const db=join(dir,'test.sqlite'),backup=join(dir,'backup.sqlite');
 async function open(path){svc=createDice({database:path});base=await svc.start()}
 async function call(path,token,method='GET',data){
  const r=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});return {status:r.status,data:await r.json()};
 }
 async function login(user){return (await call('/api/dev/login',null,'POST',{user})).data.token}
 try{
  await open(db);const a=await login('minh'),b=await login('jiwon');
  const p='/api/rooms/general',q='/api/rooms/private-minh';
  const initial={client_id:randomUUID(),text:'original'};
  const m=(await call(p+'/messages',a,'POST',initial)).data.message;
  assert.equal((await call(p+'/messages',a,'POST',initial)).data.replayed,true);
  await call(q+'/messages',a,'POST',{client_id:randomUUID(),text:'private'});
  assert.equal((await call(q+'/events',b)).status,403);
  const first=(await call(p+'/events?after=0',b)).data;assert.equal(first.events.length,1);
  assert.equal(first.events[0].type,'message.created');assert.equal(first.events[0].message.id,m.id);
  const reply=(await call(p+'/messages',b,'POST',{client_id:randomUUID(),text:'reply',reply_to:m.id})).data.message;
  const next=(await call(p+'/events?after='+first.next,a)).data;
  assert.equal(next.events.length,1);assert.equal(next.events[0].message.id,reply.id);
  assert.ok(next.next>first.next);assert.equal((await call(p+'/events?after=-1',a)).status,400);
  svc.snapshot(backup);await svc.close();svc=null;await open(backup);
  const r=await login('jiwon'),restored=(await call(p+'/events?after=0',r)).data;
  assert.deepEqual(restored.events,[...first.events,...next.events]);assert.equal(restored.next,next.next);
  assert.equal((await call(p+'/events?after='+next.next,r)).data.events.length,0);
 }finally{if(svc)await svc.close();await rm(dir,{recursive:true,force:true});}
});
