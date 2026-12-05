import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {promisify} from 'node:util';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';

const {Pool}=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
const run=promisify(execFile);
const name='dice-session-admin-qa-'+randomBytes(5).toString('hex');
const password=randomBytes(24).toString('hex');
const dbdir=await mkdtemp(join(tmpdir(),'dice-session-admin-'));
const database=join(dbdir,'identity.sqlite');
const auditPath='/api/admin/audit',sessionsPath='/api/admin/sessions';
const results=[];
let started=false,removed=false,pool,seed,a,b,browser;
function pass(test){results.push(test);console.log(test)}
async function req(base,path,token,status=200,data){
 const response=await fetch(base+path,{
  method:data===undefined?'GET':'POST',
  headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},
  body:data===undefined?undefined:JSON.stringify(data),
  signal:AbortSignal.timeout(12000)
 });
 assert.equal(response.status,status,path);
 return response.json();
}
function sqlite(fn){
 const db=new DatabaseSync(database);
 try{return fn(db)}finally{db.close()}
}

try{
 await run('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});
 started=true;
 const address=(await run('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();
 assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password,database:'postgres',max:8,connectionTimeoutMillis:2000});
 for(let attempt=0;;attempt++){
  try{await pool.query('SELECT 1');break}catch(error){
   if(attempt>=60)throw error;
   await new Promise(r=>setTimeout(r,200));
  }
 }
 for(const file of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql']){
  await pool.query(await readFile(new URL('../infra/postgres/'+file,import.meta.url),'utf8'));
 }
 const pw='qa-'+randomBytes(18).toString('hex');
 const people=[['admin-test','Super','super_admin'],['it-test','IT','it_admin'],['member-test','Member','member']];
 seed=createDice({database,mode:'pilot'});
 await seed.provisionBatch(people.map(([id,display])=>({id,name:display,password:pw})));
 await seed.start();await seed.close();seed=null;
 sqlite(db=>db.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run());
 for(const [id,display,role] of people){
  await pool.query('INSERT INTO users(id,name) VALUES($1,$2)',[id,display]);
  await pool.query('INSERT INTO employee_profiles(user_id,role) VALUES($1,$2)',[id,role]);
 }
 const open=()=>createDice({database,mode:'pilot',uiVersion:'v023',postgresCore:createPostgresMessages(pool),postgresWebFixture:true,postgresPasswordIdentity:true,postgresDomainAdmin:true});
 a=open();b=open();
 const x=await a.start(),y=await b.start();
 const login=async(base,user)=>(await req(base,'/api/auth/login',null,200,{user,password:pw})).token;
 const admin=await login(x,'admin-test'),it=await login(y,'it-test');
 const first=await login(x,'member-test'),second=await login(y,'member-test');
 const detail=(base,token,id,status)=>req(base,sessionsPath+'?user_id='+encodeURIComponent(id),token,status);
 const revoke=(base,token,id,session_id,status)=>req(base,sessionsPath,token,status,{action:'revoke',id,session_id});
 assert.ok((await req(x,'/api/me',admin)).capabilities.includes('sessions'));
 assert.ok((await req(x,'/api/me',it)).capabilities.includes('sessions'));
 assert.ok(!(await req(x,'/api/me',first)).capabilities.includes('sessions'));
 await req(x,sessionsPath,null,401);
 await req(y,sessionsPath,first,403);
 await detail(y,it,'admin-test',403);
 await detail(y,it,'missing-test',404);
 const viewers=(await req(y,sessionsPath,it)).sessions;
 assert.equal(viewers.find(s=>s.id==='admin-test').manageable,false);
 assert.equal(viewers.find(s=>s.id==='member-test').active_sessions,2);
 pass('PG role gate grants IT and superadmin capability, denies members and protected accounts');

 const shelf=(await detail(x,admin,'member-test')).entries;
 assert.equal(shelf.length,2);assert.notEqual(shelf[0].session_id,shelf[1].session_id);
 for(const s of shelf){
  assert.deepEqual(Object.keys(s),['session_id','expires_at','current']);
  assert.match(s.session_id,/^[a-f0-9]{64}$/);
  for(const token of [first,second]){
   assert.notEqual(s.session_id,token);
   assert.notEqual(s.session_id,createHash('sha256').update(token).digest('hex'));
  }
 }
 const [current]=(await detail(y,admin,'admin-test')).entries;
 assert.equal(current.current,true);
 await revoke(x,admin,'admin-test',current.session_id,409);
 await revoke(x,it,'admin-test',current.session_id,403);
 await revoke(x,admin,'member-test',current.session_id,404);
 await revoke(x,it,'member-test','bad-id',400);
 pass('Session references contain no bearer, storage hash, or network metadata and are account-scoped');

 sqlite(db=>db.exec(`CREATE TRIGGER qa_audit_fault BEFORE INSERT ON admin_audit
    WHEN NEW.action='employee.sessions.revoke' BEGIN SELECT RAISE(ABORT,'qa audit unavailable'); END;`));
 await revoke(x,it,'member-test',shelf[0].session_id,500);
 assert.equal((await detail(y,admin,'member-test')).entries.length,2);
 await req(y,'/api/me',first);await req(x,'/api/me',second);
 sqlite(db=>db.exec('DROP TRIGGER qa_audit_fault'));
 pass('Failed audit insertion rolls back revocation and both original sessions stay usable');

 assert.deepEqual(await revoke(x,it,'member-test',shelf[0].session_id),{revoked:1});
 await revoke(x,it,'member-test',shelf[0].session_id,404);
 assert.deepEqual((await detail(y,admin,'member-test')).entries.map(s=>s.session_id),[shelf[1].session_id]);
 const status=async(base,token)=>(await fetch(base+'/api/me',{headers:{Authorization:'Bearer '+token}})).status;
 assert.deepEqual((await Promise.all([status(x,first),status(y,second)])).sort(),[200,401]);
 const all={action:'revoke-all',id:'member-test'};
 assert.deepEqual(await req(y,sessionsPath,it,200,all),{revoked:1});
 assert.deepEqual(await req(x,sessionsPath,it,200,all),{revoked:0});
 assert.deepEqual(await Promise.all([status(x,first),status(y,second)]),[401,401]);
 await req(x,sessionsPath,it,409,{action:'revoke-all',id:'it-test'});
 pass('Single and bulk revocation are effective across listeners sharing the identity database');

 await req(x,'/api/admin/departments',admin,200,{action:'create',name:'Synthetic department'});
 const audit=await req(y,auditPath,admin);
 const local=audit.logs.filter(l=>l.action==='employee.sessions.revoke');
 assert.deepEqual(local.map(l=>l.details),[{count:1,scope:'all'},{count:1,scope:'single'}]);
 assert.ok(local.every(l=>l.actor_id==='it-test'&&l.target_id==='member-test'));
 assert.ok(audit.logs.some(l=>l.action==='department.create'));
 assert.ok(!JSON.stringify(audit).includes(shelf[0].session_id));
 await req(x,auditPath,it,403);
 pass('Authorized audit combines PostgreSQL domain actions with redacted identity actions');

 if(process.env.DICE_PLAYWRIGHT_PATH){
  const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
  browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
  const page=await browser.newPage({locale:'en-US'});page.setDefaultTimeout(12000);
  const victim=await browser.newPage({locale:'en-US'});
  await victim.goto(y);
  await victim.locator('#login-user').fill('member-test');
  await victim.locator('#login-password').fill(pw);
  const loginResponse=victim.waitForResponse(r=>r.url().endsWith('/api/auth/login')&&r.status()===200);
  await victim.locator('#pilot-login button').click();
  const fifth=(await (await loginResponse).json()).token;
  await victim.locator('#app').waitFor({state:'visible'});
  await page.goto(x+'/admin');
  await page.locator('#username').fill('admin-test');
  await page.locator('#password').fill(pw);
  await page.getByRole('button',{name:'Sign in',exact:true}).click();
  await page.getByRole('button',{name:'Sessions',exact:true}).click();
  await page.getByRole('row',{name:/Member/}).getByRole('button',{name:'View sessions'}).click();
  const modal=page.getByRole('dialog',{name:'Active sessions · Member'});
  await modal.waitFor();
  page.once('dialog',d=>d.accept());
  await modal.getByRole('button',{name:'Revoke session',exact:true}).click();
  await modal.getByText('No active sessions.').waitFor();
  assert.equal(await status(y,fifth),401);
  await modal.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('row',{name:/Member/}).getByText('0',{exact:true}).waitFor();
  await page.waitForFunction(()=>document.activeElement?.id==='refresh');
  await victim.locator('#pilot-login').waitFor({state:'visible',timeout:15000});
  pass('Chromium console restores focus and the revoked messenger returns to sign-in');
 }
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dbdir,{recursive:true,force:true});
 if(process.argv[2])await writeFile(process.argv[2],JSON.stringify({results,containerRemoved:removed,scope:'Synthetic PostgreSQL and password identity fixture with two local listeners'},null,2)+'\n');
}
