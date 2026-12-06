import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {mkdtemp,readFile,rm,writeFile,mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {promisify} from 'node:util';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {Pool} from 'pg';
import {chromium} from 'playwright';
const run=promisify(execFile),name='dice-admin-wave4-qa-'+randomBytes(5).toString('hex'),dockerPassword=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-admin-wave4-')),database=join(dir,'identity.sqlite'),out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const results=[];let pool,seed,a,b,browser,started=false,removed=false;
const pass=(name,detail={})=>{const result={name,status:'pass',...detail};results.push(result);console.log(JSON.stringify(result))};
const pw=()=>randomBytes(24).toString('hex');
const P='/api/admin/',employeePath=P+'employees';
function sqlite(fn){const db=new DatabaseSync(database);try{return fn(db)}finally{db.close()}}
async function req(base,path,token,status=200,data){
 const response=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(25000)});
 const result=await response.json();
 assert.equal(response.status,status,path+' expected '+status+' got '+response.status+' '+(result.error||''));
 return result
}
try{
 await run('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:dockerPassword},timeout:35000});started=true;
 const address=(await run('docker',['port',name,'5432/tcp'],{timeout:8000})).stdout.trim();assert.match(address,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(address.split(':')[1]),user:'postgres',password:dockerPassword,database:'postgres',max:8,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>70)throw e;await new Promise(r=>setTimeout(r,200))}}
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql','meetings-schema-v1.sql','admin-policy-schema-v19.sql','admin-organization-schema-v20.sql','admin-invitation-schema-v21.sql','admin-governance-schema-v22.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
 const password=pw(),people=[['admin-test','Super Admin','super_admin'],['org-test','Org Admin','org_admin'],['it-test','IT Admin','it_admin'],['audit-test','Auditor','auditor'],['member-test','Member','member'],['no-credential','Password missing','member']];
 seed=createDice({database,mode:'pilot'});await seed.provisionBatch(people.filter(([id])=>id!=='no-credential').map(([id,name])=>({id,name,password})));await seed.start();await seed.close();seed=null;
 sqlite(db=>{db.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run();db.prepare("INSERT INTO users VALUES('no-credential','Password missing')").run();db.prepare("INSERT INTO employee_profiles(user_id) VALUES('no-credential')").run()});
 for(const [id,name,role] of people){await pool.query('INSERT INTO users(id,name) VALUES($1,$2)',[id,name]);await pool.query('INSERT INTO employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
 const open=()=>createDice({database,mode:'pilot',uiVersion:'v024',postgresCore:createPostgresMessages(pool),postgresWebFixture:true,postgresPasswordIdentity:true,postgresDomainAdmin:true});
 a=open();b=open();const X=await a.start(),Y=await b.start();
 const login=async(base,user,passwordArg=password,status=200)=>(await req(base,'/api/auth/login',null,status,{user,password:passwordArg})).token;
 const A=await login(X,'admin-test'),O=await login(Y,'org-test'),I=await login(Y,'it-test'),U=await login(X,'member-test'),D=await login(X,'audit-test');
 const post=(actor,data,status=200,base=X)=>req(base,employeePath,actor,status,data);
 const get=(actor=A,base=Y)=>req(base,employeePath,actor);
 const employee=async(id,actor=A)=>(await get(actor)).employees.find(p=>p.id===id);
 const create=(id,name=id,passwordArg=pw(),extra={})=>({action:'create',id,name,password:passwordArg,...extra});
 const rowExists=async(id)=>({pg:(await pool.query('SELECT 1 FROM users WHERE id=$1',[id])).rowCount,local:sqlite(db=>Number(db.prepare('SELECT count(*) n FROM users WHERE id=?').get(id).n))});



 const policyPath=P+'governance',roles=P+'custom-roles',scoped=P+'scoped-directory';
 const request=(path,actor=A,status=200,data,base=X)=>req(base,path,actor,status,data);
 const policy=async()=> (await request(policyPath)).policy;
 const setPolicy=async d=>request(policyPath,A,200,{...await policy(),...d});
 await pool.query(await readFile(new URL('../infra/postgres/admin-governance-schema-v22.sql',import.meta.url),'utf8'));
 assert.ok((await request('/api/me')).capabilities.includes('governance'));
 await request(policyPath,U,403);await request(roles,O,403);await request(scoped,U,403);
 const dept=async(name,parent_id=null)=>(await request(P+'departments',A,200,{action:'create',name,parent_id})).departments.find(d=>d.name===name);
 const parent=await dept('QA Parent'),design=await dept('QA Design',parent.id),outside=await dept('QA Outside');
 for(const [id,name,d] of [['qa-manager','QA Manager',parent],['qa-designer','QA Designer',design],['qa-external','QA External',outside],['qa-child','QA Child',design]])await post(A,create(id,name,password,{department_id:d.id,job_title:'QA Job'}));
 const M=await login(X,'qa-manager'),Q=await login(Y,'qa-designer'),E=await login(X,'qa-external'),C=await login(Y,'qa-child');
 const roleData=(r,changes={})=>({action:r?'update':'create',id:r?.id??null,revision:r?.revision??0,name:r?.name??'QA Delegator',parent_id:r?.parent_id??null,permissions:r?.permissions??['directory.read','employee.job.write','delegate'],scope_roots:r?.scope_roots??[parent.id],member_ids:r?.member_ids??['qa-manager'],...changes});
 const role=(await request(roles,A,200,roleData(null))).roles.find(r=>r.name==='QA Delegator');
 assert.ok((await request('/api/me',M,200,undefined,Y)).capabilities.includes('role_admin'));
 let sd=await request(scoped,M,200,undefined,Y);assert.deepEqual(sd.people.map(p=>p.id).sort(),['qa-child','qa-designer','qa-manager']);assert.ok(!JSON.stringify(sd).includes('QA External'));
 // Direct legacy endpoint remains denied to delegated accounts.
 await request(P+'employees',M,403);
 await request(P+'scoped-job',M,403,{id:'qa-external',expected_job_title:'QA Job',job_title:'Forbidden'});
 await request(P+'scoped-job',M,200,{id:'qa-designer',expected_job_title:'QA Job',job_title:'QA Architect'},Y);
 await request(P+'scoped-job',M,409,{id:'qa-designer',expected_job_title:'QA Job',job_title:'Stale'});
 assert.equal((await employee('qa-designer')).job_title,'QA Architect');
 const check=await request(P+'permission-check?user_id=qa-designer',M);assert.ok(check.permissions.every(x=>x.allowed));
 await request(P+'permission-check?user_id=qa-external',M,404);
 await request(roles,M,403,roleData(null,{name:'QA Bad Scope',parent_id:role.id,scope_roots:[outside.id],member_ids:['qa-external']}));
 await request(roles,M,403,roleData(null,{name:'QA Root'}));
 await request(roles,M,400,roleData(null,{name:'QA Invalid Permission',parent_id:role.id,permissions:['roles'],scope_roots:[design.id],member_ids:['qa-child']}));
 const child=(await request(roles,M,200,roleData(null,{name:'QA Child Role',parent_id:role.id,permissions:['directory.read'],scope_roots:[design.id],member_ids:['qa-child']}))).roles.find(r=>r.name==='QA Child Role');
 assert.deepEqual((await request(scoped,C)).people.map(p=>p.id).sort(),['qa-child','qa-designer']);
 await request(P+'scoped-job',C,403,{id:'qa-designer',expected_job_title:'QA Architect',job_title:'Forbidden'});
 await request(roles,A,409,roleData(role,{permissions:['directory.read']}));
 await request(roles,M,403,roleData(role,{member_ids:[]}));
 await request(roles,A,409,{action:'delete',id:role.id,revision:role.revision});
 // Scope changes invalidate grants on the next request, including a stale session.
 await post(A,{action:'profile',id:'qa-child',department_id:outside.id,job_title:'QA Job'});
 await request(scoped,C,403);assert.ok(!(await request('/api/me',C)).capabilities.includes('scoped_directory'));
 await post(A,{action:'profile',id:'qa-child',department_id:design.id,job_title:'QA Job'});
 await request(roles,M,200,roleData(child,{member_ids:[]}));
 await request(scoped,C,403);
 pass('scoped_roles_live_authorization',{scope:true,parentSubset:true,protectedBuiltins:true,staleGrant:true,readWriteSeparation:true,crossListener:true});

 await request('/api/me/profile',Q,200,{name:'QA Designer',bio:'PRIVATE-QA-BIO'});
 await setPolicy({show_bio:false,show_job_title:false,show_avatar:false,edit_name:false,edit_bio:false,edit_avatar:false});
 let dir=(await request('/api/directory',M)).people.find(p=>p.id==='qa-designer');
 assert.equal(dir.bio,'');assert.equal(dir.job_title,'');assert.equal(dir.avatar_updated_at,null);
 assert.equal((await request('/api/me/profile',Q)).profile.bio,'PRIVATE-QA-BIO');
 await request('/api/me/profile',Q,403,{name:'QA Rename',bio:'PRIVATE-QA-BIO'});
 await request('/api/me/profile',Q,403,{name:'QA Designer',bio:'Changed'});
 await request('/api/me/profile',Q,403,{name:'QA Designer',bio:'PRIVATE-QA-BIO',avatar:null});
 await setPolicy({show_bio:true,show_job_title:true,show_avatar:true,edit_name:true,edit_bio:true,edit_avatar:true});
 assert.equal((await request('/api/directory',M)).people.find(p=>p.id==='qa-designer').bio,'PRIVATE-QA-BIO');
 pass('profile_visibility_and_self_edit',{serverProjection:true,privateSelfRetained:true,directApiDenied:true});
 const chat=(await request('/api/rooms',M,201,{kind:'group',name:'QA governance group',members:['qa-designer','qa-child','qa-external']})).room;
 const mg='/api/rooms/'+chat.id+'/management',mp='/api/rooms/'+chat.id+'/messages';
 const roomFor=async(actor)=>(await request('/api/rooms',actor)).rooms.find(r=>r.id===chat.id);
 const send=async(actor,text,extra={},base=X,status=201)=>request(mp,actor,status,{client_id:randomUUID(),text,membership_epoch:(await roomFor(actor)).membership_epoch,...extra},base);
 const m1=(await send(Q,'QA message one')).message,m2=(await send(Q,'QA message two')).message;
 await request(mp+'/'+m1.id+'/recall',M,403,{});
 const rule={room_id:chat.id,revision:0,edit_allowed:false,recall_allowed:true,moderator_recall:true,edit_seconds:null,recall_seconds:null};
 await request(P+'room-message-rules',A,200,rule);
 await request(mp+'/'+m1.id+'/recall',M,403,{});
 await setPolicy({moderator_recall:true});
 assert.deepEqual(await request(mp+'/'+m1.id+'/recall-permission',M),{allowed:true,moderator:true});assert.deepEqual(await request(mp+'/'+m1.id+'/recall-permission',E),{allowed:false});
 await request(mp+'/'+m1.id+'/edit',Q,403,{edit_id:randomUUID(),expected_revision:0,text:'Forbidden'});
 await request(mp+'/'+m1.id+'/recall',E,403,{});
 await request(mp+'/'+m1.id+'/recall',M,200,{});
 assert.ok((await request(mp,Q)).messages.find(m=>m.id===m1.id).recalled);
 const global=(await request(P+'messenger-policy')).policy;
 await request(P+'messenger-policy',A,200,{...global,recall_allowed:false});
 await request(mp+'/'+m2.id+'/recall',M,403,{});assert.deepEqual(await request(mp+'/'+m2.id+'/recall-permission',M),{allowed:false});
 await request(P+'messenger-policy',A,200,{...(await request(P+'messenger-policy')).policy,recall_allowed:true});
 await request(mp+'/'+m2.id+'/recall',M,200,{});
 assert.equal((await pool.query("SELECT count(*)::int n FROM group_audit WHERE action='moderator.recall'")).rows[0].n,2);
 pass('room_moderation_policy',{globalDenyWins:true,memberDenied:true,ownerModeration:true,audit:true,editIndependent:true});

 const file=(filename,bytes)=>({attachment:{filename,data:Buffer.alloc(bytes,65).toString('base64')}});
 await setPolicy({attachments_allowed:true,attachment_download:true,storage_limit_bytes:10,max_attachment_bytes:10,blocked_extensions:['exe']});
 await send(Q,'Blocked extension',file('qa.EXE',1),X,403);
 await send(Q,'Oversized',file('qa.txt',11),X,403);
 // Concurrent independent listeners, distinct senders: the database accounting
 // row serializes reservations, one committed 6-byte file out of two.
 const race=await Promise.all([M,Q].map(async(actor,i)=>{
  const data={client_id:randomUUID(),text:'QA storage '+i,membership_epoch:(await roomFor(actor)).membership_epoch,...file('qa.txt',6)};
  const res=await fetch((i?Y:X)+mp,{method:'POST',headers:{Authorization:'Bearer '+actor,'Content-Type':'application/json'},body:JSON.stringify(data)});
  return {status:res.status,body:await res.json(),data,actor}
 }));
 assert.deepEqual(race.map(x=>x.status).sort(),[201,409]);
 const win=race.find(x=>x.status===201),fid=win.body.message.id;
 let resource=await request(P+'resources',I);assert.equal(resource.attachment_bytes,6);assert.equal(resource.accounted_bytes,6);assert.equal(resource.accounting_consistent,true);
 await request(mp,win.actor,200,win.data,Y);resource=await request(P+'resources',D);assert.equal(resource.accounted_bytes,6);
 await request(P+'resources',U,403);
 const dl=mp+'/'+fid+'/attachment',preview=mp+'/'+fid+'/text-preview';
 assert.equal((await fetch(X+dl,{headers:{Authorization:'Bearer '+Q}})).status,200);
 await setPolicy({attachment_download:false});
 assert.equal((await fetch(Y+dl,{headers:{Authorization:'Bearer '+Q}})).status,403);
 await request(preview,Q,403);
 const dest=(await request('/api/rooms',Q,201,{kind:'direct',members:['qa-external']})).room;
 await request('/api/rooms/'+chat.id+'/forward',Q,403,{ids:[fid],revisions:[0],destinations:[dest.id],operation_id:randomUUID(),kind:'individual',comment:''});
 await setPolicy({attachment_download:true,attachments_allowed:false});
 await send(Q,'Disabled files',file('qa.txt',1),Y,403);
 await setPolicy({attachments_allowed:true,storage_limit_bytes:null,max_attachment_bytes:5242880,blocked_extensions:[],retention_days:1});
 await pool.query('UPDATE messages SET created_at=$1 WHERE id=$2',[new Date(Date.now()-3*86400000).toISOString(),fid]);
 const retention=await request(P+'retention-preview',D);assert.equal(retention.mode,'preview_only');assert.equal(retention.messages,1);assert.equal(retention.attachment_bytes,6);
 assert.equal((await pool.query('SELECT count(*)::int n FROM messages WHERE id=$1',[fid])).rows[0].n,1);
 pass('storage_reservation_file_access_retention_preview',{atomicLimit:true,blockedExtension:true,failedUploadRollback:true,replayNoDoubleCharge:true,downloadPreviewForwardDenied:true,nonDestructive:true});
 // Synthetic metadata for meeting management, not an actual media room.
 const mid=randomUUID(),rid=randomUUID();
 await pool.query("INSERT INTO dice_meetings(id,room_id,host_id,creator_id,operation_id,request_hash,title,kind,mode,state,recording_state) VALUES($1,$2,$3,$3,$4,'qa','PRIVATE-MEETING-TITLE','meeting','video','ended','ready')",[mid,chat.id,'qa-manager',randomUUID()]);
 await pool.query("INSERT INTO dice_meeting_recordings(id,meeting_id,requested_by,kind,state,bytes,sha256,format) VALUES($1,$2,$3,'video','ready',123,'PRIVATE-HASH','qa')",[rid,mid,'qa-manager']);
 const mi=await request(P+'meeting-inventory');assert.equal(mi.meetings[0].id,mid);assert.equal(mi.recordings[0].bytes,'123');assert.ok(!JSON.stringify(mi).includes('PRIVATE-')&&!JSON.stringify(mi).includes('qa-manager'));
 await request(P+'meeting-inventory',O,403);await request(P+'meeting-inventory',M,403);
 await setPolicy({meeting_recording:false});
 pass('meeting_metadata_privacy',{metadataOnly:true,roleBoundary:true,recordingPolicyConfigured:true});
 // Age an isolated SQLite session without waiting or changing the host clock.
 await setPolicy({session_seconds:300});
 const temp=await login(X,'qa-external');
 const {createHash}=await import('node:crypto');
 const digest=createHash('sha256').update(temp).digest('hex');
 sqlite(db=>db.prepare('UPDATE auth_sessions SET expires_at=? WHERE token_hash=?').run(Date.now()+86400000-301000,digest));
 await request('/api/me',temp,401,undefined,Y);
 assert.equal(sqlite(db=>db.prepare('SELECT count(*) n FROM auth_sessions WHERE token_hash=?').get(digest).n),0);
 await setPolicy({session_seconds:86400});await request('/api/me',temp,401);
 pass('session_policy_existing_tokens',{shortenedExistingSession:true,crossListener:true,irreversibleExpiry:true});

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const errors=[];
 for(const lang of ['en','ko','vi']){
  const ctx=await browser.newContext({locale:{en:'en-US',ko:'ko-KR',vi:'vi-VN'}[lang],viewport:{width:1440,height:900}});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(X+'/admin');await page.locator('#pilot').waitFor();await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.locator('#pilot button[type=submit]').click();await page.locator('#console').waitFor();
  await page.locator('[data-org-page=roles]').click();await page.getByText('QA Delegator',{exact:true}).first().waitFor();
  if(lang==='en'){
   const search=page.getByRole('searchbox',{name:'Search roles'});await search.fill('qa-manager');
   const row=page.locator('#content tbody tr').filter({hasText:'QA Delegator'});await row.waitFor();
   assert.equal(await page.locator('#content tbody tr').filter({hasText:'QA Child Role'}).count(),0);
   await row.getByRole('button',{name:'View role details',exact:true}).click();
   const detail=page.locator('.role-details:not([hidden])');await detail.getByRole('heading',{name:'QA Delegator · Role details',exact:true}).waitFor();
   assert.ok(await detail.getByText('qa-manager',{exact:true}).count()>0);
   await detail.getByRole('button',{name:'Close',exact:true}).click();
   await search.fill('fixture unknown role');await page.getByText('No matching roles',{exact:true}).waitFor();
   await search.fill('');pass('worker1_role_search_and_read_only_details')
  }
await page.screenshot({path:join(out,'roles-'+lang+'.png')});
  await page.locator('[data-org-page=scoped]').click();await page.getByText('qa-designer',{exact:true}).waitFor();
  await page.locator('[data-org-page=governance]').click();await page.locator('input[name=session_seconds]').waitFor();await page.screenshot({path:join(out,'governance-'+lang+'.png')});
  await page.locator('[data-org-page=resources]').click();await page.locator('#content .metrics').waitFor();await page.screenshot({path:join(out,'resources-'+lang+'.png')});
  await page.locator('#product-mode').click();await page.locator('.policy-form').waitFor();await page.locator('[data-product-page=roomrules]').click();await page.getByText(chat.id,{exact:true}).waitFor();
  await page.locator('[data-product-page=meetings]').click();await page.getByText(mid,{exact:true}).first().waitFor();await page.screenshot({path:join(out,'meetings-'+lang+'.png')});
  await ctx.close();pass('governance_ui_'+lang)
 }
 const dpage=await browser.newPage({locale:'en-US',viewport:{width:1440,height:900}});dpage.on('pageerror',e=>errors.push(e.message));
 await dpage.goto(X+'/admin');await dpage.locator('#pilot').waitFor();await dpage.locator('#username').fill('qa-manager');await dpage.locator('#password').fill(password);await dpage.locator('#pilot button[type=submit]').click();await dpage.locator('#console').waitFor();
 await dpage.locator('[data-org-page=scoped]').click();await dpage.getByText('qa-designer',{exact:true}).waitFor();assert.equal(await dpage.getByText('qa-external',{exact:true}).count(),0);assert.equal(await dpage.locator('[data-page=employees]').isVisible(),false);assert.equal(await dpage.locator('#product-mode').isVisible(),false);
 const erow=dpage.locator('tbody tr').filter({hasText:'qa-designer'});await erow.getByRole('button',{name:'Edit job title'}).click();await dpage.locator('#edit-fields input[name=job_title]').fill('QA Browser Architect');await dpage.locator('#edit-form button[type=submit]').click();await dpage.getByText('QA Browser Architect',{exact:true}).waitFor();assert.equal((await employee('qa-designer')).job_title,'QA Browser Architect');await dpage.close();assert.deepEqual(errors,[]);pass('scoped_admin_ui_write');
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'admin-wave4-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'Isolated PostgreSQL v22 and SQLite identity, synthetic users and meeting metadata; no production data'},null,2)+'\n')
}
