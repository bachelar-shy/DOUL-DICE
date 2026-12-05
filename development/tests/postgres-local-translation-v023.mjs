import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {promisify} from 'node:util';import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';import {createPostgresMessages} from '../services/postgres-messages.mjs';import {localTranslationProvider} from '../services/translation.mjs';
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile),name='dice-local-translation-qa-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),dir=await mkdtemp(join(tmpdir(),'dice-pg-local-translation-'));
let started=false,pool,a,b;const results=[];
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


 a=createDice({database:join(dir,'auth.sqlite'),postgresCore:createPostgresMessages(pool,{translationProvider:localTranslationProvider()}),postgresWebFixture:true});
 const base=await a.start(),A=(await req(base,'/api/dev/login',null,{user:'minh'})).token,B=(await req(base,'/api/dev/login',null,{user:'jiwon'})).token;
 const epoch=(await req(base,'/api/rooms',A)).rooms.find(r=>r.id==='general').membership_epoch;
 const text='Vui lòng gửi bản vẽ trước 15:00.\n\nKiểm tra tải trọng 1200 kg.';
 const m=(await req(base,'/api/rooms/general/messages',A,{client_id:randomUUID(),text,membership_epoch:epoch},201)).message;
 const path='/api/rooms/general/messages/'+m.id+'/translation';
 const r=await req(base,path,B,{target:'ko'});assert.equal(r.source,'vi');assert.ok(r.text.includes('15:00')&&r.text.includes('1200')&&r.text.split('\n').length===3&&/[가-힣]/u.test(r.text));
 assert.deepEqual(await req(base,path,B,{target:'ko'}),r);
 pass('real_local_model_postgres_message',{source:r.source,target:r.target,paragraphs_preserved:true,technical_values_preserved:true,cache_hit:true});
 const draft=await req(base,'/api/translation/draft',A,{text:'Please confirm the meeting at 15:00.',target:'vi'});assert.equal(draft.source,'en');assert.ok(draft.text.includes('15:00'));
 pass('real_local_model_postgres_draft',{source:draft.source,target:draft.target});
 const e=await req(base,'/api/translation/draft',A,{text:'도면을 15:00까지 보내 주세요.',target:'en'});assert.equal(e.source,'ko');assert.ok(e.text.includes('15:00')&&/drawing/i.test(e.text));
 pass('real_local_model_korean_to_english',{source:e.source,target:e.target});
}finally{
 await a?.close();await b?.close();await pool?.end();
 let removed=!started;
 if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(process.argv[2]||join(tmpdir(),'dice-local-translation-qa.json'),JSON.stringify({results,containerRemoved:removed,scope:'PostgreSQL room, directory and scheduling API with isolated SQLite identity; no production data'},null,2));
}
