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
const run=promisify(execFile),name='dice-admin-wave3-qa-'+randomBytes(5).toString('hex'),dockerPassword=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-admin-wave3-')),database=join(dir,'identity.sqlite'),out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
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
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql','meetings-schema-v1.sql','admin-policy-schema-v19.sql','admin-organization-schema-v20.sql','admin-invitation-schema-v21.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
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


 const invites=P+'invitations';
 const list=(actor=A,base=Y)=>req(base,invites,actor);
 const modify=(actor,data,status=200,base=X)=>req(base,invites,actor,status,data);
 const request=async(id,extra={},actor=A)=>{const r=await modify(actor,{action:'request',account_id:id,name:'QA '+id,department_id:null,job_title:'QA employee',...extra});return r.invitations.find(x=>x.account_id===id&&x.state==='pending')};
 const transition=(i,action,actor=A,status=200)=>modify(actor,{action,id:i.id,revision:i.revision},status);
 const accept=(token,pwArg,status=200,base=X)=>req(base,'/api/auth/accept-invitation',null,status,{token,password:pwArg});
 const lookup=async id=>(await list()).invitations.find(x=>x.id===id);
 await pool.query(await readFile(new URL('../infra/postgres/admin-invitation-schema-v21.sql',import.meta.url),'utf8'));
 assert.ok((await req(X,'/api/me',A)).capabilities.includes('invitations'));
 assert.ok(!(await req(X,'/api/me',I)).capabilities.includes('invitations'));
 await req(X,invites,U,403);await req(Y,invites,I,403);
 await modify(U,{action:'request',account_id:'bad-user',name:'QA',department_id:null,job_title:''},403);
 await accept('0'.repeat(64),pw(),404);
 const pending=await request('qa-invite-one');
 assert.equal((await rowExists('qa-invite-one')).pg,0);
 await login(X,'qa-invite-one',password,401);
 await post(A,create('qa-invite-one','Duplicate'),409);
 await modify(A,{action:'request',account_id:'qa-invite-one',name:'Duplicate',department_id:null,job_title:''},409);
 const a1=await transition(pending,'approve',O);assert.match(a1.issued.token,/^[a-f0-9]{64}$/);
 await transition(pending,'approve',A,409);
 assert.ok(!JSON.stringify(await list()).includes(a1.issued.token));
 const dbtoken=(await pool.query('SELECT token_hash FROM dice_invitations WHERE id=$1',[pending.id])).rows[0].token_hash;
 assert.notEqual(dbtoken,a1.issued.token);assert.match(dbtoken,/^[a-f0-9]{64}$/);
 const a2=await transition(await lookup(pending.id),'rotate',A);
 await accept(a1.issued.token,password,404);
 const selectedPassword=pw();
 const results=await Promise.all([X,Y].map(async base=>{
  const r=await fetch(base+'/api/auth/accept-invitation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token:a2.issued.token,password:selectedPassword})});return {status:r.status,body:await r.json()}
 }));
 assert.deepEqual(results.map(r=>r.status).sort(),[200,404]);
 assert.equal(results.find(r=>r.status===200).body.registration_status,'ready');
 assert.deepEqual(await rowExists('qa-invite-one'),{pg:1,local:1});
 assert.equal((await lookup(pending.id)).state,'consumed');assert.equal((await lookup(pending.id)).registration_status,'ready');
 const userToken=await login(Y,'qa-invite-one',selectedPassword);assert.equal((await req(Y,'/api/me',userToken)).role,'member');
 await accept(a2.issued.token,pw(),404);
 const audit=await req(X,P+'audit',A);
 assert.ok(audit.logs.some(l=>l.action==='invitation.redeem'&&l.actor_id==='qa-invite-one'));
 assert.ok(!JSON.stringify(audit).includes(a1.issued.token)&&!JSON.stringify(audit).includes(a2.issued.token)&&!JSON.stringify(audit).includes(selectedPassword));
 pass('approved_one_time_invitation',{approvalRequired:true,hashOnly:true,rotation:true,crossListenerSingleUse:true,employeePassword:true,noSecretInAudit:true});

 const revoked=await request('qa-revoked');const rev=await transition(revoked,'approve');await transition(await lookup(revoked.id),'revoke');await accept(rev.issued.token,pw(),404);
 const rejected=await request('qa-rejected');await transition(rejected,'reject');await transition(await lookup(rejected.id),'approve',A,409);
 const expired=await request('qa-expired');const exp=await transition(expired,'approve');
 await pool.query("UPDATE dice_invitations SET expires_at=now()-interval '1 minute' WHERE id=$1",[expired.id]);
 assert.equal((await lookup(expired.id)).state,'expired');await accept(exp.issued.token,pw(),404);
 const ext=await transition(await lookup(expired.id),'rotate');await accept(ext.issued.token,pw(),200);
 const dep=(await req(X,P+'departments',A,200,{action:'create',name:'QA reserved department'})).departments.find(x=>x.name==='QA reserved department');
 const pendingDep=await request('qa-dep-invite',{department_id:dep.id});
 await req(X,P+'departments',A,409,{action:'delete',id:dep.id});
 await transition(pendingDep,'revoke');await req(X,P+'departments',A,200,{action:'delete',id:dep.id});
 const byOrg=await request('qa-lost-approval',{},O);const lost=await transition(byOrg,'approve',O);
 await post(A,{action:'role',id:'org-test',role:'member'});
 await accept(lost.issued.token,pw(),409);
 await post(A,{action:'role',id:'org-test',role:'org_admin'});
 pass('invitation_states_expiry_reference_authority',{revoked:true,rejected:true,expired:true,renewed:true,departmentProtected:true,approverRevalidated:true});

 // A deliberately failed deferred domain commit occurs after local staging.
 // Only the same invitation can retry the disabled staged credential.
 const failed=await request('qa-interrupt');const ft=await transition(failed,'approve');
 await pool.query("CREATE FUNCTION qa_fail_invite_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id='qa-interrupt' THEN RAISE EXCEPTION 'synthetic commit failure'; END IF; RETURN NEW; END $$; CREATE CONSTRAINT TRIGGER qa_fail_invite AFTER INSERT ON employee_profiles DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION qa_fail_invite_commit()");
 const interruptedPassword=pw();
 await accept(ft.issued.token,interruptedPassword,500);
 assert.deepEqual(await rowExists('qa-interrupt'),{pg:0,local:1});assert.equal((await lookup(failed.id)).state,'approved');
 await login(X,'qa-interrupt',interruptedPassword,401);
 await pool.query('DROP TRIGGER qa_fail_invite ON employee_profiles; DROP FUNCTION qa_fail_invite_commit()');
 const retry=await accept(ft.issued.token,interruptedPassword);assert.equal(retry.registration_status,'ready');
 assert.equal((await lookup(failed.id)).state,'consumed');await login(Y,'qa-interrupt',interruptedPassword);
 // A pre-existing unrelated local account is never taken over.
 const conflict=await request('qa-local-conflict'),ct=await transition(conflict,'approve');
 sqlite(db=>{db.prepare('INSERT INTO users VALUES(?,?)').run('qa-local-conflict','Existing local synthetic');db.prepare('INSERT INTO employee_profiles(user_id) VALUES(?)').run('qa-local-conflict')});
 await accept(ct.issued.token,pw(),409);assert.deepEqual(await rowExists('qa-local-conflict'),{pg:0,local:1});
 assert.equal(sqlite(db=>db.prepare('SELECT name FROM users WHERE id=?').get('qa-local-conflict').name),'Existing local synthetic');
 assert.equal((await lookup(conflict.id)).state,'approved');
 pass('invitation_interrupted_commit_recovery',{disabledBeforeDomainCommit:true,stableRetry:true,foreignLocalIdentityPreserved:true});
 const act=await request('qa-activate-failure'),at=await transition(act,'approve');
 sqlite(db=>db.exec("CREATE TRIGGER qa_deny_activate BEFORE UPDATE OF enabled ON credentials WHEN OLD.user_id='qa-activate-failure' AND NEW.enabled=1 BEGIN SELECT RAISE(ABORT,'synthetic activation failure'); END;"));
 const ar=await accept(at.issued.token,pw());assert.equal(ar.registration_status,'review_required');
 assert.equal((await lookup(act.id)).state,'consumed');assert.deepEqual(await rowExists('qa-activate-failure'),{pg:1,local:1});
 assert.equal((await employee('qa-activate-failure')).credential_state,'pending');
 sqlite(db=>db.exec('DROP TRIGGER qa_deny_activate'));
 const recovery=pw();await post(A,{action:'password',id:'qa-activate-failure',password:recovery});await login(Y,'qa-activate-failure',recovery);assert.equal((await lookup(act.id)).registration_status,'ready');
 pass('invitation_activation_failure_requires_review',{noUsableStagedCredential:true,adminPasswordRepair:true});

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const errors=[];
 for(const lang of ['en','ko','vi']){
  const ctx=await browser.newContext({locale:{en:'en-US',ko:'ko-KR',vi:'vi-VN'}[lang],viewport:{width:1440,height:900}});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(X+'/admin');await page.locator('#pilot').waitFor();await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.locator('#pilot button[type=submit]').click();await page.locator('#console').waitFor();
  await page.locator('[data-org-page=invitations]').click();await page.getByText('qa-invite-one',{exact:true}).waitFor();
  await page.screenshot({path:join(out,'invitations-'+lang+'.png')});
  if(lang==='en'){
   await page.getByRole('button',{name:'New invitation',exact:true}).click();await page.locator('#edit-fields [name=account_id]').fill('qa-ui-invite');await page.locator('#edit-fields [name=name]').fill('QA UI Invite');
   await page.locator('#edit-form button[type=submit]').click();
   const row=page.locator('tbody tr').filter({hasText:'qa-ui-invite'});await row.waitFor();
   page.once('dialog',d=>d.accept());await row.getByRole('button',{name:'Approve and issue link'}).click();await page.locator('.invitation-link input').waitFor();
   const link=await page.locator('.invitation-link input').inputValue();assert.match(link,/\/join#[a-f0-9]{64}$/);
   // Do not capture or persist the one-time link in evidence.
   await page.locator('#refresh').click();await page.getByText('qa-ui-invite',{exact:true}).waitFor();assert.equal(await page.locator('.invitation-link').count(),0);
   const joinPage=await ctx.newPage();joinPage.on('pageerror',e=>errors.push(e.message));await joinPage.goto(link);await joinPage.locator('#join-submit').waitFor();
   assert.equal(await joinPage.evaluate(()=>location.hash),'');assert.equal(await joinPage.evaluate(()=>document.referrer),'');
   await joinPage.locator('#join-language').selectOption('ko');await joinPage.getByRole('heading',{name:'초대 수락'}).waitFor();
   await joinPage.screenshot({path:join(out,'join-ko.png')});
   const userPassword=pw();await joinPage.locator('#join-password').fill(userPassword);await joinPage.locator('#join-confirm').fill(pw());await joinPage.locator('#join-submit').click();await joinPage.locator('#join-result').getByText('비밀번호가 일치하지 않습니다.').waitFor();
   await joinPage.locator('#join-confirm').fill(userPassword);await joinPage.locator('#join-submit').click();await joinPage.locator('#join-result').getByText('qa-ui-invite 계정 등록이 완료되었습니다.',{exact:false}).waitFor();
   await login(X,'qa-ui-invite',userPassword);await joinPage.close();
  }else{
   const j=await ctx.newPage();await j.goto(X+'/join');await j.locator('#join-result').waitFor();assert.equal(await j.locator('#join-form').isVisible(),false);assert.equal(await j.locator('html').getAttribute('lang'),lang);await j.close()
  }
  await ctx.close();pass('invitation_ui_'+lang,{localized:true,requestApproveRedeem:lang==='en'})
 }
 assert.deepEqual(errors,[]);
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'admin-wave3-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'Isolated PostgreSQL v21 invitation, disposable SQLite identity, no mail or production changes'},null,2)+'\n')
}
