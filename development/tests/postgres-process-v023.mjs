import assert from 'node:assert/strict';
import {execFile,spawn} from 'node:child_process';import {once} from 'node:events';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {promisify} from 'node:util';import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';import {createPostgresMessages} from '../services/postgres-messages.mjs';
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile),name='dice-process-qa-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),dir=await mkdtemp(join(tmpdir(),'dice-pg-process-'));
let started=false,pool;const children=[];const results=[];
function pass(name,detail={}){const r={name,status:'pass',...detail};results.push(r);console.log(JSON.stringify(r))}
async function req(base,path,token,data,status=200,binary=false){
 const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 if(r.status!==status)throw Error(path+' expected '+status+' got '+r.status+' '+(r.headers.get('content-type')?.includes('json')?await r.text():'binary'));
 return binary?Buffer.from(await r.arrayBuffer()):r.json();
}
const q=(sql,args=[])=>pool.query(sql,args);
const hash=b=>createHash('sha256').update(b).digest('hex');
try{
 await docker('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});started=true;
 const address=(await docker('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new pg.Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'postgres',max:8,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 let ready=false;for(let i=0;i<80;i++){try{await q('SELECT 1');ready=true;break}catch{await new Promise(r=>setTimeout(r,200))}}assert.ok(ready);
 await q(await readFile(new URL('../infra/postgres/compatibility-schema-v15.sql',import.meta.url),'utf8'));
 await q(await readFile(new URL('../infra/postgres/core-schema-v16.sql',import.meta.url),'utf8'));
 await q(await readFile(new URL('../infra/postgres/workspace-schema-v17.sql',import.meta.url),'utf8'));
 await q(await readFile(new URL('../infra/postgres/stream-notify-v18.sql',import.meta.url),'utf8'));
 await q("INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon'),('qa-other','Synthetic outsider'); INSERT INTO rooms(id,name) VALUES('general','General'),('qa-other-room','Other'),('private-minh','Private');INSERT INTO members VALUES('general','minh'),('general','jiwon'),('qa-other-room','minh'),('qa-other-room','jiwon'),('private-minh','minh')");

 async function start(label){
  const child=spawn(process.execPath,[new URL('./fixtures/postgres-worker-v023.mjs',import.meta.url).pathname],{env:{...process.env,DICE_QA_DB:join(dir,'identity-'+label+'.sqlite'),DICE_QA_PG_PORT:address.split(':')[1],DICE_QA_PG_PASSWORD:password},stdio:['ignore','pipe','pipe']});
  let out='',err='';child.stdout.on('data',x=>out+=x);child.stderr.on('data',x=>err+=x);const w={child};children.push(w);
  for(let i=0;i<200;i++){if(out.includes('\n')){const info=JSON.parse(out.split('\n')[0]);return Object.assign(w,info)}if(child.exitCode!==null)throw Error('Worker failed to start: '+err.slice(-300));await new Promise(r=>setTimeout(r,25))}
  throw Error('Worker startup timeout');
 }
 async function stop(w){const done=once(w.child,'exit');w.child.kill('SIGTERM');await done}
 const a=await start('a');let b=await start('b');
 assert.notEqual(a.pid,b.pid);assert.notEqual(a.pid,process.pid);
 const login=async(w,user)=>(await req(w.base,'/api/dev/login',null,{user})).token;
 const A=await login(a,'minh');let B=await login(b,'jiwon');
 const epoch=async(w,t,r)=>(await req(w.base,'/api/rooms',t)).rooms.find(x=>x.id===r).membership_epoch;
 const ea=await epoch(a,A,'general'),eb=await epoch(b,B,'general'),otherA=await epoch(a,A,'qa-other-room'),otherB=await epoch(b,B,'qa-other-room');
 const P='/api/rooms/general',O='/api/rooms/qa-other-room',u=(w,t)=>req(w.base,'/api/updates',t);
 const before=await u(b,B);
 let listeners=0;for(let i=0;i<30;i++){listeners=Number((await q("SELECT count(*) n FROM pg_stat_activity WHERE application_name='dice-synthetic-worker' AND query='LISTEN dice_core_changed'")).rows[0].n);if(listeners===2)break;await new Promise(r=>setTimeout(r,100))}
 assert.equal(listeners,2);
 const pending=req(b.base,'/api/updates?epoch='+encodeURIComponent(before.epoch)+'&after='+before.revision,B);
 const send=(w,t,path,e,text,client_id=randomUUID())=>req(w.base,path+'/messages',t,{client_id,membership_epoch:e,text},201);
 const first=await send(a,A,P,ea,'SYNTHETIC worker notification');const woke=await pending;assert.ok(woke.revision>before.revision);
 pass('distinct_server_processes_and_commit_notification',{distinct_pids:true,listen_connections:2,woke:true});
 const startCursor=(await req(b.base,P+'/events?after=0',B)).next;
 const otherCursor=(await req(b.base,O+'/events?after=0',B)).next;
 const writes=await Promise.all(Array.from({length:40},(_,i)=>{const other=i%4>=2,w=i%2?a:b,t=i%2?A:B,e=other?(i%2?otherA:otherB):(i%2?ea:eb);return send(w,t,other?O:P,e,'SYNTHETIC multi-process '+i)}));
 const main=(await req(b.base,P+'/events?after='+startCursor,B)).events,alt=(await req(a.base,O+'/events?after='+otherCursor,A)).events;
 assert.equal(main.length,20);assert.equal(alt.length,20);assert.equal(new Set([...main,...alt].map(x=>x.message.id)).size,40);
 assert.deepEqual(new Set(writes.map(x=>x.message.id)),new Set([...main,...alt].map(x=>x.message.id)));
 pass('two_process_two_room_concurrent_commits',{writes:40,missing:0,duplicates:0});
 const previous=await u(b,B),eventAfter=main.at(-1).seq;
 const oldPid=b.pid;await stop(b);await send(a,A,P,ea,'SYNTHETIC while second worker down');
 b=await start('b-restarted');assert.notEqual(b.pid,oldPid);B=await login(b,'jiwon');
 assert.equal((await u(b,B)).epoch,previous.epoch);
 const recovered=(await req(b.base,P+'/events?after='+eventAfter,B)).events;
 assert.equal(recovered.length,1);assert.equal(recovered[0].message.text,'SYNTHETIC while second worker down');
 pass('worker_restart_durable_catchup',{epoch_preserved:true,missed_event_recovered:true});
 const due={action:'create',id:randomUUID(),text:'SYNTHETIC two process scheduler',due_at:Date.now()+1300};
 await req(a.base,P+'/scheduled',A,due,201);
 let delivered=false;for(let i=0;i<60;i++){const r=(await req(a.base,P+'/scheduled',A)).scheduled.find(x=>x.id===due.id);if(r?.status==='sent'){delivered=true;break}await new Promise(r=>setTimeout(r,100))}
 assert.ok(delivered);assert.equal((await req(b.base,P+'/messages',B)).messages.filter(x=>x.text===due.text).length,1);
 pass('independent_scheduler_process_exactly_once',{one_message:true});
}finally{
 for(const w of children)if(w.child.exitCode===null&&w.child.signalCode===null){const done=once(w.child,'exit');w.child.kill('SIGTERM');await done}await pool?.end();
 let removed=!started;
 if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(process.argv[2]||join(tmpdir(),'dice-pg-process-qa.json'),JSON.stringify({results,containerRemoved:removed,scope:'Independent PostgreSQL server processes with isolated SQLite identity; no production data'},null,2));
}
