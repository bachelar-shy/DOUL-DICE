// Bounded, synthetic loopback-only 30-user read/write stress. No provider calls.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {performance,monitorEventLoopDelay} from 'node:perf_hooks';
import {fixture,commonRoom,privateRoom,bearer} from './pc-release-audit-fixture.mjs';
import {postgresReadHost} from './pc-release-pg-workload-fixture.mjs';
const cycles=80,users=30;
await fixture(users,200,async env=>postgresReadHost(env,async({url,version,verifySyntheticStressRows})=>{
 const base=new URL(url);assert.equal(base.hostname,'127.0.0.1');
 async function call(path,token,data){
  const r=await fetch(new URL(path,base),{redirect:'error',method:data===undefined?'GET':'POST',headers:{...(token?bearer(token).headers:{}),...(data===undefined?{}:{'content-type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
  const payload=await r.json();assert.equal(r.headers.get('cache-control'),'no-store');return {status:r.status,payload};
 }
 const sessions=[];
 for(const a of env.accounts){const r=await call('/api/auth/login',null,{user:a.id,password:a.password});assert.equal(r.status,200);assert.equal(r.payload.user.id,a.id);const roomList=await call('/api/rooms',r.payload.token);assert.equal(roomList.status,200);const epoch=roomList.payload.rooms.find(x=>x.id===commonRoom)?.membership_epoch;assert.equal(typeof epoch,'string');sessions.push({id:a.id,token:r.payload.token,epoch})}
 const negativePath='/api/rooms/'+commonRoom+'/messages';const negative={client_id:randomUUID(),text:'Synthetic release stress invalid epoch'};const missing=await call(negativePath,sessions[0].token,negative);const invalid=await call(negativePath,sessions[0].token,{...negative,membership_epoch:'wrong-fixture-epoch'});assert.equal(missing.status,403);assert.equal(invalid.status,403);assert.equal(await verifySyntheticStressRows(),0);console.log('PASS missing and stale membership epoch denied with no writes');
 const latency={read:[],write:[],retry:[]},failures=[],ids=new Set();let expected=0;
 const delay=monitorEventLoopDelay({resolution:20});delay.enable();const start=performance.now();
 const measure=async(kind,fn)=>{const begin=performance.now();try{return await fn()}finally{latency[kind].push(performance.now()-begin)}};
 await Promise.all(sessions.map(async(s,index)=>{
  for(let i=0;i<cycles;i++)try{
   if(i%5===0){
    const body={client_id:randomUUID(),text:'Synthetic release stress '+index+' '+i,membership_epoch:s.epoch},path='/api/rooms/'+commonRoom+'/messages';expected++;
    const a=await measure('write',()=>call(path,s.token,body));assert.equal(a.status,201,'new write HTTP status '+a.status+' '+String(a.payload.error||'').slice(0,120));assert.ok(a.payload.message?.id);assert.ok(!ids.has(a.payload.message.id));ids.add(a.payload.message.id);
    const b=await measure('retry',()=>call(path,s.token,body));assert.equal(b.status,200);assert.equal(b.payload.message.id,a.payload.message.id);assert.equal(b.payload.replayed,true);
   }else await measure('read',async()=>{const r=await call('/api/rooms',s.token);assert.equal(r.status,200);assert.ok(r.payload.rooms.some(x=>x.id===commonRoom));assert.equal(r.payload.rooms.some(x=>x.id===privateRoom),index===users-1)});
  }catch(e){failures.push({user:index,iteration:i,kind:e.name,reason:String(e.message||'').slice(0,180)});}
 }));
 delay.disable();const elapsed=performance.now()-start;
 function stats(v){const a=v.toSorted((x,y)=>x-y);return {n:a.length,p50:+(a[Math.ceil(a.length*.5)-1]||0).toFixed(2),p95:+(a[Math.ceil(a.length*.95)-1]||0).toFixed(2),p99:+(a[Math.ceil(a.length*.99)-1]||0).toFixed(2),max:+(a.at(-1)||0).toFixed(2)}}
 const actualPersistedRows=await verifySyntheticStressRows();
 const result={actualPersistedRows,scope:'bounded synthetic read/write/idempotent retry stress, no sustained provider or production traffic',version,users,cycles,elapsedMs:+elapsed.toFixed(2),expectedUniqueWrites:users*Math.ceil(cycles/5),attemptedUniqueWrites:expected,uniqueResponseIds:ids.size,requests:Object.values(latency).reduce((n,a)=>n+a.length,0),errors:failures.length,latency:Object.fromEntries(Object.entries(latency).map(([k,v])=>[k,stats(v)])),eventLoopP95Ms:+(delay.percentile(95)/1e6).toFixed(2),rssMiB:+(process.memoryUsage().rss/1048576).toFixed(2),failures:failures.slice(0,10)};
 console.log(JSON.stringify(result));assert.equal(failures.length,0);assert.equal(ids.size,result.expectedUniqueWrites);assert.equal(actualPersistedRows,result.expectedUniqueWrites);assert.equal(result.requests,users*cycles+result.expectedUniqueWrites);for(const k of Object.keys(latency))assert.ok(result.latency[k].p95<3500,'p95 provisional mixed budget '+k);
}));
