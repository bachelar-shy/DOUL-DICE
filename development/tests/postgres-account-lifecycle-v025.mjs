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
const run=promisify(execFile),name='dice-account-qa-'+randomBytes(5).toString('hex'),dockerPassword=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-account-admin-')),database=join(dir,'identity.sqlite'),out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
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
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql','meetings-schema-v1.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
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
 assert.deepEqual((await req(X,'/api/me',A)).capabilities.filter(x=>['accounts','passwords','sessions'].includes(x)).sort(),['accounts','passwords','sessions']);
 assert.ok((await req(X,'/api/me',O)).capabilities.includes('accounts'));assert.ok(!(await req(X,'/api/me',O)).capabilities.includes('passwords'));
 assert.ok((await req(X,'/api/me',I)).capabilities.includes('passwords'));assert.ok(!(await req(X,'/api/me',I)).capabilities.includes('accounts'));
 await req(X,employeePath,null,401);await req(X,employeePath,U,403);await req(X,employeePath,D,403);
 for(const who of [U,I,D])await post(who,create('qa-denied'),403);
 assert.deepEqual(await rowExists('qa-denied'),{pg:0,local:0});assert.equal((await employee('no-credential')).status,'password_pending');
 pass('role-gate-and-existing-credential-state');
 const dep=(await req(X,P+'departments',O,200,{action:'create',name:'Synthetic design'})).departments[0];
 const firstPassword=pw(),first=create('qa-one','Synthetic One',firstPassword,{department_id:dep.id,job_title:'Architect'});
 const registered=await post(O,first);assert.deepEqual(registered,{created:['qa-one'],registration_status:'ready'});
 const one=await employee('qa-one');assert.equal(one.status,'active');assert.equal(one.department_id,dep.id);assert.equal(one.job_title,'Architect');
 assert.deepEqual(await rowExists('qa-one'),{pg:1,local:1});
 const oneToken=await login(Y,'qa-one',firstPassword);assert.equal((await req(Y,'/api/directory',oneToken)).self.id,'qa-one');
 assert.equal((await employee('qa-one')).active_sessions,1);assert.equal((await employee('qa-one')).recently_active,false);
 await req(Y,'/api/activity',oneToken,200,{active:true,typing:false});assert.equal((await employee('qa-one')).recently_active,true);
 assert.ok((await req(X,'/api/directory',A)).people.some(p=>p.id==='qa-one'));
 await post(O,first,409);await post(A,create('qa-bad','Synthetic','short'),400);await post(A,create('qa-role','Synthetic',pw(),{role:'super_admin'}),400);
 assert.deepEqual(await rowExists('qa-bad'),{pg:0,local:0});assert.deepEqual(await rowExists('qa-role'),{pg:0,local:0});
 pass('create-visible-login-heartbeat-duplicate-and-validation');
 const p2=pw(),p3=pw();
 const batch={action:'create-batch',accounts:[{id:'qa-two',name:'Synthetic Two',password:p2,department_id:dep.id},{id:'qa-three',name:'Synthetic Three',password:p3}]};
 assert.deepEqual(await post(O,batch),{created:['qa-two','qa-three'],registration_status:'ready'});
 await login(X,'qa-two',p2);await login(Y,'qa-three',p3);
 await post(O,{action:'create-batch',accounts:[{id:'qa-batch-fail',name:'Synthetic',password:pw()},{id:'qa-one',name:'Duplicate',password:pw()}]},409);
 assert.deepEqual(await rowExists('qa-batch-fail'),{pg:0,local:0});
 await post(O,{action:'create-batch',accounts:[{id:'qa-same',name:'Synthetic',password:pw()},{id:'qa-same',name:'Synthetic',password:pw()}]},400);
 assert.deepEqual(await rowExists('qa-same'),{pg:0,local:0});
 pass('batch-creation-and-no-partial-registration');
 // Inject a local audit failure: both stores must roll back before commit.
 sqlite(db=>db.exec("CREATE TRIGGER qa_stage_fail BEFORE INSERT ON admin_audit WHEN NEW.action='employee.registration.staged' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;"));
 await post(A,create('qa-stage-fail'),500);sqlite(db=>db.exec('DROP TRIGGER qa_stage_fail'));
 assert.deepEqual(await rowExists('qa-stage-fail'),{pg:0,local:0});
 // A failure at the PG commit leaves only a disabled staged identity. Retrying
 // the exact same account ID explicitly is permitted after the cause is removed.
 await pool.query("CREATE FUNCTION qa_domain_commit_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='qa-commit-fail' THEN RAISE EXCEPTION 'synthetic deferred failure'; END IF; RETURN NEW; END $$; CREATE CONSTRAINT TRIGGER qa_domain_commit_fail AFTER INSERT ON users DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION qa_domain_commit_fail()");
 const retryPassword=pw();await post(A,create('qa-commit-fail','Synthetic interrupted',retryPassword),500);
 assert.deepEqual(await rowExists('qa-commit-fail'),{pg:0,local:1});assert.ok((await get()).pending_registrations.some(p=>p.id==='qa-commit-fail'));
 await login(X,'qa-commit-fail',retryPassword,401);
 await pool.query('DROP TRIGGER qa_domain_commit_fail ON users; DROP FUNCTION qa_domain_commit_fail()');
 const resumePassword=pw();assert.equal((await post(A,create('qa-commit-fail','Synthetic resumed',resumePassword))).registration_status,'ready');
 await login(X,'qa-commit-fail',resumePassword);assert.ok(!(await get()).pending_registrations.some(p=>p.id==='qa-commit-fail'));
 // Fault after the PG registration commits: account survives but cannot log in
 // until a deliberate password reset.
 sqlite(db=>db.exec("CREATE TRIGGER qa_activation_fail BEFORE INSERT ON admin_audit WHEN NEW.action='employee.registration.activated' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;"));
 const pendingPassword=pw();assert.equal((await post(A,create('qa-pending','Synthetic pending',pendingPassword))).registration_status,'review_required');
 sqlite(db=>db.exec('DROP TRIGGER qa_activation_fail'));
 assert.equal((await employee('qa-pending')).status,'password_pending');await login(X,'qa-pending',pendingPassword,401);
 const fixedPassword=pw();await post(I,{action:'password',id:'qa-pending',password:fixedPassword});await login(Y,'qa-pending',fixedPassword);
 assert.equal((await employee('qa-pending')).status,'active');
 pass('staged-registration-failure-and-explicit-recovery');
 // Initial password can be set for a migrated employee without credentials.
 const missingPassword=pw();await post(O,{action:'password',id:'no-credential',password:missingPassword},403);
 await post(I,{action:'password',id:'no-credential',password:missingPassword});await login(X,'no-credential',missingPassword);
 assert.equal((await employee('no-credential')).status,'active');
 // Role-protected accounts and self-modification are not allowed.
 await post(O,{action:'enabled',id:'admin-test',enabled:false},403);
 await post(A,{action:'enabled',id:'admin-test',enabled:false},403);
 await post(I,{action:'password',id:'org-test',password:pw()},403);
 await post(O,{action:'profile',id:'qa-one',name:'Renamed One',department_id:null,job_title:'Lead'});
 assert.equal((await req(Y,'/api/directory',oneToken)).self.name,'Renamed One');
 assert.equal((await employee('qa-one')).job_title,'Lead');
 pass('existing-password-registration-profile-and-protected-admins');
 // An account's group membership and messages remain; disabling revokes both
 // listeners and expires presence. Reactivation never restores old sessions.
 const secondOne=await login(X,'qa-one',firstPassword);
 const createdRoom=(await req(Y,'/api/rooms',oneToken,201,{kind:'direct',members:['member-test'],operation_id:randomUUID()})).room;
 // The room API contract is exercised by existing regression; ensure retained
 // employee identity and message ownership without using external accounts.
 const message=(await req(Y,'/api/rooms/'+createdRoom.id+'/messages',oneToken,201,{client_id:randomUUID(),membership_epoch:createdRoom.membership_epoch,text:'Synthetic retained message'})).message;
 const beforeRows=(await pool.query('SELECT count(*) n FROM members WHERE user_id=$1',['qa-one'])).rows[0].n;
 sqlite(db=>db.exec("CREATE TRIGGER qa_disable_fail BEFORE INSERT ON admin_audit WHEN NEW.action='employee.access.changed' BEGIN SELECT RAISE(ABORT,'synthetic failure'); END;"));
 await post(O,{action:'enabled',id:'qa-one',enabled:false},500);
 sqlite(db=>db.exec('DROP TRIGGER qa_disable_fail'));
 assert.equal((await employee('qa-one')).status,'active');await req(Y,'/api/me',oneToken);
 const suspended=await post(O,{action:'enabled',id:'qa-one',enabled:false});assert.equal(suspended.enabled,false);assert.equal(suspended.revoked,2);
 assert.equal((await employee('qa-one')).status,'suspended');assert.equal((await employee('qa-one')).active_sessions,0);assert.equal((await employee('qa-one')).recently_active,false);
 await req(X,'/api/me',secondOne,401);await req(Y,'/api/me',oneToken,401);await login(Y,'qa-one',firstPassword,401);
 assert.equal((await pool.query('SELECT count(*) n FROM members WHERE user_id=$1',['qa-one'])).rows[0].n,beforeRows);
 assert.equal((await pool.query('SELECT sender_id FROM messages WHERE id=$1',[message.id])).rows[0].sender_id,'qa-one');
 await post(O,{action:'enabled',id:'qa-one',enabled:true});await req(Y,'/api/me',oneToken,401);
 const reactivated=await login(Y,'qa-one',firstPassword);
 pass('suspend-revoke-reactivate-and-retain-memberships');
 const replacement=pw(),reset=await post(I,{action:'password',id:'qa-one',password:replacement});assert.equal(reset.password_set,true);assert.equal(reset.revoked,1);
 await req(Y,'/api/me',reactivated,401);await login(X,'qa-one',firstPassword,401);await login(Y,'qa-one',replacement);
 await req(X,P+'system',A);const audit=(await req(Y,P+'audit',D)).logs;
 for(const action of ['employee.create','employee.registration.staged','employee.registration.activated','employee.access.changed','employee.password.reset'])assert.ok(audit.some(a=>a.action===action),action);
 const serialized=JSON.stringify(audit);for(const secret of [password,firstPassword,p2,p3,retryPassword,resumePassword,pendingPassword,fixedPassword,missingPassword,replacement,oneToken])assert.ok(!serialized.includes(secret));
 pass('password-reset-revokes-session-and-audit-redacts-secrets');
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1440,height:900},locale:'en-US'});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(X+'/admin');await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await page.getByRole('button',{name:'Employees & roles',exact:true}).click();await page.getByRole('heading',{name:'Members and departments'}).waitFor();
 await page.screenshot({path:join(out,'employee-console.png')});
 const search=page.getByRole('searchbox',{name:'Search employees'});
 await search.fill('qa-one');await page.getByText('1 of '+(await get()).employees.length+' employees',{exact:true}).waitFor();
 await page.getByRole('combobox',{name:'Account status'}).selectOption('suspended');await page.getByText('No matching employees').waitFor();
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByRole('button',{name:'+ Add employee',exact:true}).click();
 const dialog=page.getByRole('dialog',{name:'Add employee',exact:true});await dialog.getByLabel('Account ID').fill('qa-ui-new');await dialog.getByLabel('Display name').fill('Synthetic UI account');await dialog.getByLabel('Initial password').fill(pw());await dialog.getByLabel('Department',{exact:true}).selectOption(dep.id);await dialog.getByLabel('Job title').fill('BIM');
 await page.screenshot({path:join(out,'add-employee.png')});
 assert.equal(await dialog.locator('input[name=id]').evaluate(e=>e.checkValidity()),true);
 await dialog.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Employee registration completed.',{exact:true}).waitFor();await page.getByText('Synthetic UI account',{exact:true}).waitFor();
 await search.fill('qa-ui-new');const row=page.getByRole('row',{name:/Synthetic UI account/});await row.getByRole('button',{name:'Edit profile',exact:true}).click();await page.getByRole('dialog',{name:'Edit employee'}).getByLabel('Display name').fill('UI renamed');await page.getByRole('dialog',{name:'Edit employee'}).getByRole('button',{name:'Save',exact:true}).click();await page.getByText('UI renamed',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByRole('row',{name:/UI renamed/}).getByRole('button',{name:'Suspend',exact:true}).click();await page.getByRole('row',{name:/UI renamed/}).getByText('Suspended',{exact:true}).waitFor();
 page.once('dialog',d=>d.accept());await page.getByRole('row',{name:/UI renamed/}).getByRole('button',{name:'Enable',exact:true}).click();await page.getByRole('row',{name:/UI renamed/}).getByText('Active',{exact:true}).waitFor();
 await page.getByRole('row',{name:/UI renamed/}).getByRole('button',{name:'Reset password',exact:true}).click();
 const resetDialog=page.getByRole('dialog',{name:'Set password · UI renamed'});await resetDialog.getByLabel('New password').fill(pw());await resetDialog.getByRole('button',{name:'Save',exact:true}).click();await page.getByText('Password reset. Previous sign-ins have been revoked.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Clear filters',exact:true}).click();await page.getByRole('button',{name:'Add employees',exact:true}).click();
 const batchDialog=page.getByRole('dialog',{name:'Add employees'});for(let i=0;i<2;i++){const row=batchDialog.locator('.batch-row').nth(i);await row.getByLabel('Account ID').fill('qa-ui-batch-'+i);await row.getByLabel('Display name').fill('UI batch '+i);await row.getByLabel('Initial password').fill(pw())}
 await page.screenshot({path:join(out,'batch-add.png')});
 await batchDialog.getByRole('button',{name:'Add employees',exact:true}).click();await page.getByText('2 employees added.',{exact:true}).waitFor();await page.getByText('UI batch 0',{exact:true}).waitFor();
 assert.deepEqual(errors,[]);
 pass('admin-browser-search-filter-create-edit-suspend-enable-reset-batch',{screenshots:true});
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'lifecycle-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'Isolated PostgreSQL plus password identity; no live users changed'},null,2)+'\n');
}
