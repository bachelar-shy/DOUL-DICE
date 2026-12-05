import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {createDice as legacy} from '../../services/server.mjs';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {verifiedBackup} from '../infra/verified-backup.mjs';
import {prepareExistingSnapshot,importExistingSnapshot} from '../infra/postgres/import-existing.mjs';
const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const docker=promisify(execFile),name='dice-existing-qa-'+randomBytes(5).toString('hex'),pw=randomBytes(24).toString('hex'),dir=await mkdtemp(join(tmpdir(),'dice-existing-qa-'));
const results=[];let started=false,pool,old,svc;
function pass(name,detail={}){results.push({name,status:'pass',...detail});console.log(JSON.stringify(results.at(-1)))}
async function req(base,path,token,data,status=200,binary=false){
 const r=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,status,path);
 return binary?Buffer.from(await r.arrayBuffer()):r.json()
}
try{
 const oldPath=join(dir,'legacy.sqlite');old=legacy({database:oldPath,uiVersion:'v022'});const X=await old.start();
 const username='qa-migrate-user',password=randomBytes(24).toString('hex');
 await old.provision({id:username,name:'Synthetic Migration QA',password});
 const oldLogin=(await req(X,'/api/auth/login',null,{user:username,password})).token;
 const room=(await req(X,'/api/rooms',oldLogin,{kind:'group',name:'SYNTHETIC migration room',members:['jiwon']},201)).room;
 const text='SYNTHETIC preserved migration',file=Buffer.from('SYNTHETIC attachment bytes');
 const message=(await req(X,'/api/rooms/'+room.id+'/messages',oldLogin,{client_id:randomUUID(),text,attachment:{filename:'test.txt',data:file.toString('base64')}},201)).message;
 await old.close();old=null;
 const snap=verifiedBackup(oldPath,join(dir,'backup'));
 const work=join(dir,'work.sqlite'),identity=join(dir,'identity.sqlite');
 const proof=prepareExistingSnapshot({source:snap.target,manifest:snap.manifest,working:work,identity});
 assert.equal(proof.password_accounts,1);assert.ok(proof.identity_rows_verified);
 await docker('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:pw},timeout:35000});started=true;
 const address=(await docker('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new pg.Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password:pw,database:'postgres',max:8,connectionTimeoutMillis:2000});
 pool.on('error',()=>{});
 let ready=false;for(let i=0;i<80;i++){try{await pool.query('SELECT 1');ready=true;break}catch{await new Promise(r=>setTimeout(r,200))}}assert.ok(ready);
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
 const imported=await importExistingSnapshot(work,pool);assert.ok(imported.all_table_values_verified);
 assert.equal((await pool.query('SELECT count(*) n FROM credentials')).rows[0].n,'0');
 pass('legacy_password_identity_and_domain_rows_preserved',{tables:imported.tables,rows:imported.rows,identity_verified:true});
 svc=createDice({database:identity,mode:'pilot',uiVersion:'v023',postgresCore:createPostgresMessages(pool),postgresWebFixture:true,postgresPasswordIdentity:true});
 const Y=await svc.start();
 const info=await req(Y,'/api/info');assert.equal(info.mode,'pilot');assert.equal(info.password_login,true);assert.equal(info.backend,'postgres-password-pilot');
 await req(Y,'/api/dev/login',null,{user:'minh'},404);
 await req(Y,'/api/rooms',oldLogin,undefined,401);
 const wrong=randomBytes(24).toString('hex');await req(Y,'/api/auth/login',null,{user:username,password:wrong},401);
 const newLogin=(await req(Y,'/api/auth/login',null,{user:username,password})).token;
 const r=(await req(Y,'/api/rooms',newLogin)).rooms.find(r=>r.id===room.id);assert.ok(r);
 assert.equal((await req(Y,'/api/rooms/'+room.id+'/messages',newLogin)).messages[0].id,message.id);
 assert.deepEqual(await req(Y,'/api/rooms/'+room.id+'/messages/'+message.id+'/attachment',newLogin,undefined,200,true),file);
 await req(Y,'/api/rooms/private-minh/messages',newLogin,undefined,403);
 pass('existing_password_login_and_private_history',{unchanged_password_accepted:true,wrong_password_denied:true,fixture_login_denied:true,old_session_denied:true,attachment_matches:true,private_room_denied:true});
 const sent=await req(Y,'/api/rooms/'+room.id+'/messages',newLogin,{client_id:randomUUID(),text:'SYNTHETIC after migration',membership_epoch:r.membership_epoch},201);
 await svc.close();svc=null;
 svc=createDice({database:identity,mode:'pilot',uiVersion:'v023',postgresCore:createPostgresMessages(pool),postgresWebFixture:true,postgresPasswordIdentity:true});
 const Z=await svc.start();
 const fresh=(await req(Z,'/api/auth/login',null,{user:username,password})).token;
 assert.equal((await req(Z,'/api/rooms/'+room.id+'/messages',fresh)).messages.at(-1).id,sent.message.id);
 pass('password_and_history_after_restart',{persistent_identity:true,persistent_database:true});
}finally{
 await old?.close();await svc?.close();await pool?.end();
 let removed=!started;
 if(started){await docker('docker',['stop','-t','3',name],{timeout:15000});try{await docker('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(process.argv[2]||join(tmpdir(),'dice-existing-qa.json'),JSON.stringify({results,containerRemoved:removed},null,2));
}
