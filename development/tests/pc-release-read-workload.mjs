import assert from 'node:assert/strict';
import {monitorEventLoopDelay,performance} from 'node:perf_hooks';
import {setImmediate as yieldTurn} from 'node:timers/promises';
import {bearer,commonRoom,components,fixture,privateRoom,searchTerm} from './pc-release-audit-fixture.mjs';
import {postgresReadHost} from './pc-release-pg-workload-fixture.mjs';

const mode=process.argv[2];
assert.ok(['component','http','http-pg17'].includes(mode),'Choose component, http or http-pg17');
const actors=[15,30],warmup=4,cycles=30;
const choices=['me','rooms','me','search','rooms','me','rooms','search','me','rooms'];
const paths={me:'/api/me',rooms:'/api/rooms',search:'/api/search?'+new URLSearchParams({q:searchTerm,scope:'messages'})};
// Provisional smoke budgets for the named fixture profile.
const budgets={
 component:{15:{p95:40,p99:150,throughput:150},30:{p95:60,p99:200,throughput:150}},
 http:{15:{p95:250,p99:750,throughput:40},30:{p95:400,p99:1000,throughput:60}},
 'http-pg17':{15:{p95:1500,p99:3000,throughput:12},30:{p95:2000,p99:3500,throughput:18}}
};
const results=[];
let failed=false;

await fixture(30,200,async env=>{
 if(mode==='http-pg17')return postgresReadHost(env,({url,version})=>run(env.accounts,httpTransport(url),version));
 if(mode==='http')return run(env.accounts,httpTransport(await env.dice.start()));
 const {identity,admin,rooms,query}=components(env.db);
 return run(env.accounts,{
  login:account=>identity.login({user:account.id,password:account.password}),
  read(kind,token){
   const id=identity.user(bearer(token));
   if(kind==='me')return admin.me(id);
   if(kind==='rooms')return {rooms:rooms.list(id)};
   return query.global(id,new URLSearchParams({q:searchTerm,scope:'messages'}))
  }
 });
});
assert.ok(results.length===actors.length&&!failed,'Read workload missed the provisional smoke budget');

function httpTransport(base){
 const address=new URL(base);
 assert.equal(address.hostname,'127.0.0.1');
 const request=async(path,options)=>{
  const res=await fetch(new URL(path,address),{...options,redirect:'error',signal:AbortSignal.timeout(4000)});
  assert.equal(res.status,200,path);
  assert.equal(res.headers.get('cache-control'),'no-store',path);
  return res.json()
 };
 return {
  login:account=>request('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({user:account.id,password:account.password})}),
  read:(kind,token)=>request(paths[kind],bearer(token))
 }
}

async function run(accounts,{login,read},databaseVersion){
 const sessions=[];
 for(const [index,account] of accounts.entries()){
  const session=await login(account);
  assert.equal(session.user.id,account.id);
  sessions.push({token:session.token,private:index===accounts.length-1})
 }
 console.log(JSON.stringify({mode,databaseVersion,node:process.version,platform:process.platform,arch:process.arch,users:accounts.length,
  rooms:7,messages:1201,warmupPerUser:warmup,measuredPerUser:cycles,routeMix:{me:40,rooms:40,search:20}}));
 for(const count of actors){
  const selected=sessions.slice(0,count);
  const run=async(turns,record)=>{
   await Promise.all(selected.map(async(session,index)=>{
    for(let i=0;i<turns;i++){
     await yieldTurn();
     const kind=choices[(i+index)%choices.length],start=performance.now();
     try{
      const result=await read(kind,session.token);
      if(kind==='me')assert.ok(Array.isArray(result.capabilities));
      else if(kind==='rooms'){
       assert.ok(result.rooms.some(r=>r.id===commonRoom));
       assert.equal(result.rooms.some(r=>r.id===privateRoom),session.private)
      }else{
       assert.equal(result.messages.length,50);
       assert.equal(result.messages.some(r=>r.room_id===privateRoom),session.private)
      }
      record?.(kind,performance.now()-start,false)
     }catch(error){
      if(!record)throw error;
      record(kind,performance.now()-start,true)
     }
    }
   }))
  };
  await run(warmup,null);
  const delays=monitorEventLoopDelay({resolution:10});
  delays.enable();
  const begin=performance.now(),sample={me:[],rooms:[],search:[]};
  let errors=0;
  await run(cycles,(kind,ms,error)=>{if(error)errors++;sample[kind].push(ms)});
  const elapsed=performance.now()-begin;
  delays.disable();
  const latency=stats(Object.values(sample).flat()),budget=budgets[mode][count];
  const planned=count*cycles,completed=latency.n-errors,throughput=completed/(elapsed/1000);
  const pass=errors===0&&latency.n===planned&&latency.p95<=budget.p95&&latency.p99<=budget.p99&&throughput>=budget.throughput;
  failed||=!pass;
  const result={users:count,planned,completed,errors,elapsedMs:Number(elapsed.toFixed(2)),
   throughputPerSecond:Number(throughput.toFixed(2)),latencyMs:latency,
   byRoute:Object.fromEntries(Object.entries(sample).map(([key,values])=>[key,stats(values)])),
   eventLoopP95Ms:delays.count?Number((delays.percentile(95)/1e6).toFixed(2)):null,
   rssMiB:Number((process.memoryUsage().rss/1048576).toFixed(2)),budget,pass};
  results.push(result);console.log(JSON.stringify(result))
 }
}

function stats(values){
 const sorted=values.toSorted((a,b)=>a-b);
 const percentile=p=>Number(sorted[Math.max(0,Math.ceil(sorted.length*p)-1)].toFixed(3));
 return {n:sorted.length,p50:percentile(.50),p95:percentile(.95),p99:percentile(.99),max:percentile(1)}
}
