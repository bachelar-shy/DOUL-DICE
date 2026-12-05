// Explicit, loopback-only synthetic trial. Owns and cleans up its disposable
// PostgreSQL instance. Never reads an operating database or a real credential.
import {execFile} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
if(!process.argv.includes('--synthetic'))throw Error('Only --synthetic trial is supported');
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile),name='dice-v023-trial-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex');
const port=Number(process.env.DICE_TRIAL_PORT||18823);
if(!Number.isInteger(port)||port<1024||port>65535||port===18796)throw Error('Choose a dedicated trial port');
const dir=await mkdtemp(join(tmpdir(),'dice-v023-trial-'));
let started=false,pool,svc,closing=false;
async function close(){
 if(closing)return;closing=true;
 try{await svc?.close()}finally{
  try{await pool?.end()}finally{
   if(started)await docker('docker',['stop','-t','3',name],{timeout:15000}).catch(()=>{});
   await rm(dir,{recursive:true,force:true});
  }
 }
}
try{
 await docker('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});started=true;
 const address=(await docker('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();
 if(!/^127\.0\.0\.1:\d+$/.test(address))throw Error('Trial PG is not loopback-bound');
 pool=new pg.Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'postgres',application_name:'dice-v023-synthetic-trial',max:12,connectionTimeoutMillis:2000});
 pool.on('error',()=>{});
 let ready=false;for(let i=0;i<80;i++){try{await pool.query('SELECT 1');ready=true;break}catch{await new Promise(r=>setTimeout(r,200))}}if(!ready)throw Error('Trial PG did not start');
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql'])await pool.query(await readFile(new URL('postgres/'+f,import.meta.url),'utf8'));
 await pool.query("INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon');INSERT INTO rooms(id,name,kind,created_by) VALUES('general','General','group','minh'),('private-minh','Minh test room','group','minh');INSERT INTO members VALUES('general','minh'),('general','jiwon'),('private-minh','minh')");
 svc=createDice({database:join(dir,'identity.sqlite'),port,postgresCore:createPostgresMessages(pool),postgresWebFixture:true});
 const base=await svc.start();
 console.log(JSON.stringify({status:'ready',base,backend:'postgres-core-fixture',schema:18,container:name,scope:'loopback synthetic trial only; data expires when stopped'}));
 for(const s of ['SIGINT','SIGTERM'])process.once(s,async()=>{await close();process.exit(0)});
}catch(e){console.error('Synthetic trial startup failed: '+(e.code||e.message));await close();process.exitCode=1}
