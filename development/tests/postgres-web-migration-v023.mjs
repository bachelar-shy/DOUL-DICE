import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {promisify} from 'node:util';import {createRequire} from 'node:module';
import {createDice} from '../services/server.mjs';import {importSyntheticFixture} from '../infra/postgres/import-fixture.mjs';import {verifiedBackup} from '../infra/verified-backup.mjs';import {createPostgresMessages} from '../services/postgres-messages.mjs';
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile),name='dice-migration-qa-'+randomBytes(5).toString('hex'),password=randomBytes(24).toString('hex'),dir=await mkdtemp(join(tmpdir(),'dice-pg-migration-'));
let started=false,pool,a,b,original,browser;const results=[];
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

 const dbpath=join(dir,'old.sqlite');original=createDice({database:dbpath});const S=await original.start();
 const login=async(base,user)=>(await req(base,'/api/dev/login',null,{user})).token;
 const A=await login(S,'minh'),B=await login(S,'jiwon'),r='/api/rooms/general',data=(text,extra={})=>({client_id:randomUUID(),text,...extra});
 const first=(await req(S,r+'/messages',A,data('SYNTHETIC MIGRATION CAFÉ 한글 tiếng Việt',{attachments:[{filename:'archive.txt',data:Buffer.from('synthetic migration payload').toString('base64')}]}),201)).message;
 await req(S,r+'/messages/'+first.id+'/reaction',B,{emoji:'\u{1F44D}',active:true});
 await req(S,r+'/messages/'+first.id+'/thread',B,data('SYNTHETIC existing thread'),201);
 await req(S,r+'/read',B,{seq:first.seq});
 await req(S,r+'/draft',A,{version:0,text:'SYNTHETIC previous draft',mentions:[],mention_spans:[]});
 const group=(await req(S,'/api/rooms',A,{kind:'group',name:'SYNTHETIC MIGRATED GROUP',members:['jiwon']},201)).room;
 await req(S,'/api/rooms/'+group.id+'/management',A,{action:'announcement',text:'SYNTHETIC announcement'});
 await req(S,'/api/rooms/'+group.id+'/management',A,{action:'role',user_id:'jiwon',role:'admin'});
 const label=(await req(S,'/api/labels',A,{action:'create',name:'SYNTHETIC label'})).labels[0];
 await req(S,'/api/labels',A,{action:'assign',id:label.id,room:group.id,active:true});
 await req(S,r+'/messages/'+first.id+'/pin',A,{active:true});
 await req(S,r+'/messages/'+first.id+'/flag',B,{active:true});
 await req(S,'/api/me/starred-contacts',A,{user_id:'jiwon',starred:true});
 await req(S,r+'/scheduled',A,{action:'create',id:randomUUID(),text:'SYNTHETIC future scheduled',due_at:Date.now()+3600000},201);
 await req(S,'/api/admin/departments',A,{action:'create',name:'SYNTHETIC engineering'});
 const self=(await req(S,'/api/self-chat',A,{},201)).room;
 await req(S,r+'/forward',A,{operation_id:randomUUID(),ids:[first.id],revisions:[0],destinations:[self.id],kind:'individual',comment:''},201);
 await req(S,'/api/rooms/private-minh/messages',A,data('SYNTHETIC private data'),201);
 const expectedRooms=(await req(S,'/api/rooms',A)).rooms,expectedDraft=(await req(S,r+'/draft',A)).draft;
 await original.close();original=null;
 const snapshot=verifiedBackup(dbpath,join(dir,'backups'));
 const sourceHash=hash(await readFile(snapshot.target));
 const imported=await importSyntheticFixture(snapshot.target,pool,{confirmedSynthetic:true});
 assert.equal(hash(await readFile(snapshot.target)),sourceHash);
 assert.ok(imported.tables>=45&&imported.rows>=30);
 assert.equal((await q('SELECT count(*) n FROM auth_sessions')).rows[0].n,'0');assert.equal((await q('SELECT count(*) n FROM credentials')).rows[0].n,'0');
 await assert.rejects(importSyntheticFixture(snapshot.target,pool,{confirmedSynthetic:true}),/Target must be an empty/);
 pass('actual_schema16_fixture_to_pg18',{tables:imported.tables,rows:imported.rows,populated:imported.populated,all_table_hashes_match:true,source_backup_unchanged:true,auth_excluded:true});
 a=createDice({database:join(dir,'auth-a.sqlite'),postgresCore:createPostgresMessages(pool),postgresWebFixture:true});
 const X=await a.start(),A2=await login(X,'minh'),B2=await login(X,'jiwon');
 const actualRooms=(await req(X,'/api/rooms',A2)).rooms;
 assert.deepEqual(actualRooms,expectedRooms);
 assert.deepEqual((await req(X,r+'/draft',A2)).draft,expectedDraft);
 assert.equal((await req(X,r+'/messages',B2)).messages[0].id,first.id);
 assert.equal((await req(X,r+'/messages/'+first.id+'/thread',A2)).replies.length,1);
 assert.equal((await req(X,'/api/rooms/'+self.id+'/messages',A2)).messages[0].forwarded.items[0].text,first.text);
 await req(X,'/api/rooms/private-minh/messages',B2,undefined,403);
 assert.equal(hash(await req(X,r+'/messages/'+first.id+'/attachment',B2,undefined,200,true)),first.attachments[0].sha256);
 const subsequent=(await req(X,r+'/messages',A2,data('SYNTHETIC after migration',{membership_epoch:actualRooms.find(x=>x.id==='general').membership_epoch}),201)).message;
 assert.ok(subsequent.seq>Math.max(...expectedRooms.map(x=>x.last_seq)));
 pass('post_migration_actual_api_parity',{full_room_projection:true,sequence_continuation:true,thread_and_forward_preserved:true,private_room_denied:true});
 const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 const ca=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900}}),cb=await browser.newContext({locale:'en-US',viewport:{width:1500,height:900}}),pa=await ca.newPage(),pb=await cb.newPage();const errors=[];
 for(const p of [pa,pb])p.on('pageerror',e=>errors.push(e.message));
 await Promise.all([pa.goto(X),pb.goto(X)]);
 await Promise.all([pa.locator('[data-user=minh]').click(),pb.locator('[data-user=jiwon]').click()]);
 await Promise.all([pa.locator('#app').waitFor({state:'visible'}),pb.locator('#app').waitFor({state:'visible'})]);
 for(const p of [pa,pb]){await p.waitForFunction(()=>!entryPending&&!!room);await p.evaluate(()=>choose(rooms.find(x=>x.id==='general')));await p.waitForFunction(()=>room==='general'&&!entryPending)}
 await pb.locator('.bubble').getByText(first.text,{exact:true}).waitFor();
 await pa.locator('#text').fill('SYNTHETIC actual PostgreSQL web send');await pa.locator('#send').click();
 await pb.locator('.bubble').getByText('SYNTHETIC actual PostgreSQL web send',{exact:true}).waitFor({timeout:10000});
 await pb.locator('#text').fill('SYNTHETIC web reply');await pb.locator('#send').click();await pa.locator('.bubble').getByText('SYNTHETIC web reply',{exact:true}).waitFor({timeout:10000});
 assert.equal(await pa.locator('.bubble').getByText('SYNTHETIC web reply',{exact:true}).count(),1);
 assert.deepEqual(errors,[]);
 pass('actual_pg_backed_web_two_browser_accounts',{existing_history_rendered:true,two_way_delivery:true,page_errors:0});
 // Existing durable client retry against the migrated backend, no manual click.
 await cb.setOffline(true);await pb.locator('#text').fill('SYNTHETIC PG reconnect');await pb.locator('#send').click();await pb.waitForFunction(()=>!sending&&!!queued[room]);const op=await pb.evaluate(()=>queued[room].client_id);
 await cb.setOffline(false);await pa.locator('.bubble').getByText('SYNTHETIC PG reconnect',{exact:true}).waitFor({timeout:12000});
 assert.equal((await req(X,r+'/messages',A2)).messages.filter(x=>x.client_id===op).length,1);
 pass('pg_backed_web_offline_recovery',{automatic_retry:true,one_message:true});
}finally{
 if(browser)await browser.close();await original?.close();await a?.close();await b?.close();await pool?.end();
 let removed=!started;
 if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(process.argv[2]||join(tmpdir(),'dice-pg-migration-qa.json'),JSON.stringify({results,containerRemoved:removed,scope:'Synthetic SQLite-to-PostgreSQL migration and web browser with isolated SQLite identity; no production data'},null,2));
}
