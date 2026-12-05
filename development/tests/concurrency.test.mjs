import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createDice} from '../services/server.mjs';
test('30 synthetic client sessions, 600 writes, 600 retries and paginated catch-up',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-load-'));
  const service=createDice({database:join(dir,'load.sqlite')});
  const started=performance.now();
  try{
    const base=await service.start();
    async function call(path,token,method='GET',data){
      const res=await fetch(base+path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
      return {status:res.status,data:await res.json()};
    }
    const sessions=await Promise.all(Array.from({length:30},async(_,i)=>{
      const r=await call('/api/dev/login',null,'POST',{user:i%2?'minh':'jiwon'});assert.equal(r.status,200);return r.data.token;
    }));
    const route='/api/rooms/general/messages';
    const ids=await Promise.all(sessions.map(async(t,i)=>{
      const out=[];
      for(let j=0;j<20;j++){
        const data={client_id:randomUUID(),text:'client '+i+' message '+j};
        const a=await call(route,t,'POST',data);assert.equal(a.status,201);
        const b=await call(route,t,'POST',data);assert.equal(b.status,200);assert.equal(a.data.message.id,b.data.message.id);out.push(a.data.message.id);
      }
      return out;
    }));
    const found=[];let after=0,more;
    do{const r=await call(route+'?after='+after,sessions[0]);assert.equal(r.status,200);assert.ok(r.data.messages.every(m=>m.seq>after));for(const m of r.data.messages)found.push(m);more=r.data.more;after=r.data.next;}while(more);
    assert.equal(found.length,600);assert.equal(new Set(found.map(m=>m.id)).size,600);
    assert.deepEqual(new Set(found.map(m=>m.id)),new Set(ids.flat()));
    assert.ok(found.every((m,i)=>i===0||m.seq>found[i-1].seq));
    console.log('30 simulated sessions / 600 unique messages / 600 duplicate retries; elapsed '+Math.round(performance.now()-started)+' ms');
  }finally{await service.close();await rm(dir,{recursive:true,force:true});}
});
