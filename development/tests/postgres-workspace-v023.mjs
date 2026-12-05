import assert from 'node:assert/strict';import {execFile} from 'node:child_process';import {randomBytes,randomUUID} from 'node:crypto';import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';import {tmpdir} from 'node:os';import {join} from 'node:path';import {promisify} from 'node:util';
import {createRequire} from 'node:module';const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');import {createDice} from '../services/server.mjs';import {createPostgresWorkspace} from '../services/postgres-workspace.mjs';
const docker=promisify(execFile),name='dice-write-lab-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),work=await mkdtemp(join(tmpdir(),'dice-pg-write-'));
let started=false,pool,ref,svc;const log=[];
function pass(name,x){const r={name,status:'pass',...x};log.push(r);console.log(JSON.stringify(r))}
async function req(base,p,t,data,status=200){const res=await fetch(base+p,{method:data===undefined?'GET':'POST',headers:{...(t?{Authorization:'Bearer '+t}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data)});assert.equal(res.status,status,p);return res.json()}
try{
 await docker('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','384m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});started=true;
 const address=(await docker('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new pg.Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'postgres',max:2,connectionTimeoutMillis:1500});pool.on('error',()=>{});
 let ok=false;for(let i=0;i<80;i++){try{await pool.query('SELECT 1');ok=true;break}catch{await new Promise(r=>setTimeout(r,200))}}assert.ok(ok);
 await pool.query(await readFile(new URL('../infra/postgres/compatibility-schema-v15.sql',import.meta.url),'utf8'));
 ref=createDice({database:join(work,'reference.sqlite')});const X=await ref.start();
 const A=(await req(X,'/api/dev/login',null,{user:'minh'})).token,B=(await req(X,'/api/dev/login',null,{user:'jiwon'})).token;
 const room='/api/rooms/general',read=room+'/read',prefs='/api/me/chat-list';
 const g=(await req(X,'/api/rooms',A,{kind:'group',name:'SYNTHETIC SECOND ROOM',members:['jiwon']},201)).room.id;
 const send=async(r,text)=>(await req(X,'/api/rooms/'+r+'/messages',A,{client_id:randomUUID(),text},201)).message;
 const m1=await send('general','SYNTHETIC 1'),m2=await send('general','SYNTHETIC 2'),other=await send(g,'SYNTHETIC elsewhere');
 await pool.query("INSERT INTO users(id,name) VALUES ('minh','Minh'),('jiwon','Jiwon');INSERT INTO rooms(id,name) VALUES ('general','General');INSERT INTO members VALUES ('general','minh'),('general','jiwon')");
 await pool.query("INSERT INTO rooms(id,name) VALUES($1,'Synthetic room')",[g]);await pool.query("INSERT INTO members VALUES($1,'minh'),($1,'jiwon')",[g]);
 for(const m of [m1,m2,other])await pool.query('INSERT INTO messages(seq,id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6,$7)',[m.seq,m.id,m.room_id,m.sender_id,m.client_id,m.text,m.created_at]);
 ref.snapshot(join(work,'candidate.sqlite'));svc=createDice({database:join(work,'candidate.sqlite'),postgresWorkspace:createPostgresWorkspace(pool)});const Y=await svc.start();
 const change={changes:{feed:'icons'}};
 assert.deepEqual(await req(Y,prefs,A,change),await req(X,prefs,A,change));
 assert.deepEqual(await req(Y,prefs,A),await req(X,prefs,A));
 await req(Y,prefs,A,{changes:{feed:'invalid'}},400);
 pass('actual_chat_list_post_get_parity',{response_equal:true,invalid_request_denied:true});
 const order=(await req(Y,prefs,A)).preferences.filters.order;
 const x=await Promise.all([req(Y,prefs,A,{changes:{feed:'hidden'}}),req(Y,prefs,A,{changes:{filters:{order,disabled:['muted']}}})]);
 assert.deepEqual(x.map(r=>r.version).sort(),[2,3]);const final=await req(Y,prefs,A);
 assert.equal(final.preferences.feed,'hidden');assert.deepEqual(final.preferences.filters.disabled,['muted']);assert.equal((await req(Y,prefs,A,{initialize:true,changes:{feed:'full'}})).changed,false);
 assert.equal((await req(Y,prefs,B)).version,0);assert.equal((await req(X,prefs,A)).version,1);
 pass('private_preferences_concurrent_merge',{both_changes_preserved:true,other_account_unchanged:true,sqlite_reference_not_dual_written:true});
 assert.deepEqual(await req(Y,read,B,{seq:m1.seq}),await req(X,read,B,{seq:m1.seq}));
 assert.deepEqual(await req(Y,read,A),await req(X,read,A));
 await req(Y,read,B,{seq:other.seq},400);
 await Promise.all([req(Y,read,B,{seq:m2.seq}),req(Y,read,B,{seq:0})]);
 assert.equal((await req(Y,read,A)).readers.find(x=>x.user_id==='jiwon').last_seq,m2.seq);
 pass('actual_read_cursor_post_get_parity',{cross_room_cursor_denied:true,monotonic_concurrent_cursor:true});
 // Deliberate failure in isolated PG write; no SQLite fallback.
 await pool.query("CREATE FUNCTION qa_reject() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'synthetic fault'; END $$; CREATE TRIGGER qa_reject BEFORE UPDATE ON chat_list_preferences FOR EACH ROW EXECUTE FUNCTION qa_reject()");
 await req(Y,prefs,A,{changes:{feed:'full'}},500);assert.deepEqual(await req(Y,prefs,A),final);await pool.query('DROP TRIGGER qa_reject ON chat_list_preferences;DROP FUNCTION qa_reject()');
 pass('pg_write_failure_atomic',{unchanged_preferences:true,no_sqlite_fallback:true});
 await pool.query("DELETE FROM room_reads WHERE room_id='general' AND user_id='jiwon';DELETE FROM members WHERE room_id='general' AND user_id='jiwon'");
 await req(Y,read,B,{seq:m1.seq},403);await req(Y,read,B,undefined,403);
 assert.equal((await req(X,read,B)).readers.length,2);
 pass('pg_membership_authoritative_for_read_route',{pg_revocation_denies_get_and_post:true,sqlite_mirror_unchanged:true});
}finally{
 await svc?.close();await ref?.close();await pool?.end();
 let removed=!started;if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(work,{recursive:true,force:true});await writeFile(process.argv[2]||join(tmpdir(),'dice-v023-pg-write-results.json'),JSON.stringify({checks:log,containerRemoved:removed,scope:'two GET and POST routes on PG; SQLite identity and remaining routes'},null,2));
}
