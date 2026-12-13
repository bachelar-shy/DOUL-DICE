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
const run=promisify(execFile),name='dice-admin-wave1-qa-'+randomBytes(5).toString('hex'),dockerPassword=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-admin-wave1-')),database=join(dir,'identity.sqlite'),out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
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


 const POLICY=P+'messenger-policy';
 const initial=await req(X,POLICY,A);assert.equal(initial.available,false);assert.equal(initial.policy.group_limit,100);
 await req(Y,POLICY,O,403);await req(X,POLICY,U,403);await req(X,POLICY,I,403);
 await req(X,POLICY,A,503,initial.policy);
 await pool.query(await readFile(new URL('../infra/postgres/admin-policy-schema-v19.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/admin-policy-schema-v19.sql',import.meta.url),'utf8'));
 const getPolicy=()=>req(Y,POLICY,A);
 const setPolicy=async changes=>{const {policy}=await getPolicy();return req(X,POLICY,A,200,{...policy,...changes})};
 assert.equal((await getPolicy()).available,true);
 await req(Y,POLICY,A,400,{...(await getPolicy()).policy,group_limit:101});
 const before=(await getPolicy()).policy;const edited=await setPolicy({group_limit:3});assert.equal(edited.policy.revision,1);
 await req(Y,POLICY,A,409,{...before,group_limit:4});
 await req(Y,POLICY,O,403,{...edited.policy,group_limit:4});
 assert.equal((await setPolicy({group_limit:3})).changed,false);
 pass('migration_compatibility_policy_authorization_revision',{legacyDefaults:true,applyTwice:true,staleDenied:true,unauthorizedDenied:true,noOp:true});

 const deps=(await req(X,P+'departments',A,200,{action:'create',name:'QA Design'})).departments,design=deps.find(x=>x.name==='QA Design');
 const more=(await req(X,P+'departments',A,200,{action:'create',name:'QA Structure'})).departments,structure=more.find(x=>x.name==='QA Structure');
 await post(A,{action:'profile',id:'member-test',department_id:design.id,job_title:'QA Architect'});
 await post(A,create('qa-one','QA One',password,{department_id:design.id,job_title:'QA Engineer'}));
 await post(A,create('qa-two','QA Two',password,{department_id:design.id}));
 const Q=await login(X,'qa-one'),Q2=await login(Y,'qa-two');
 const batch=(members,department_id)=>({action:'batch-department',members,department_id});
 const entry=(id,expected_department_id)=>({id,expected_department_id});
 await post(U,batch([entry('member-test',design.id)],structure.id),403);
 await post(O,batch([entry('member-test',design.id),entry('it-test',null)],structure.id),403,Y);
 assert.equal((await employee('member-test')).department_id,design.id);
 await post(A,batch([entry('member-test',design.id),entry('qa-one',null)],structure.id),409);
 assert.equal((await employee('qa-one')).department_id,design.id);
 await post(A,batch([entry('member-test',design.id),entry('member-test',design.id)],structure.id),400);
 await post(A,batch([entry('member-test',design.id)],'missing-department'),400);
 const moved=await post(O,batch([entry('member-test',design.id),entry('qa-one',design.id)],structure.id),200,Y);
 assert.equal(moved.changed,2);assert.equal((await employee('member-test')).job_title,'QA Architect');assert.equal((await employee('qa-one')).job_title,'QA Engineer');
 assert.equal((await employee('member-test')).department_id,structure.id);assert.equal((await employee('qa-one')).department_id,structure.id);
 assert.equal((await post(A,batch([entry('member-test',structure.id)],structure.id))).changed,0);
 const logs=await req(Y,P+'audit',D);assert.equal(logs.logs.filter(x=>x.action==='employee.department').length,2);
 pass('batch_department_atomic_authorized_audited',{allOrNothing:true,staleDenied:true,duplicateDenied:true,unauthorizedDenied:true,unchangedTitles:true,acrossListeners:true});
 // Create a larger pre-existing room; reducing the cap never removes members.
 const room=async(members,kind='group',status=201,base=X,actor=A)=>req(base,'/api/rooms',actor,status,{kind,name:'QA '+randomUUID(),members});
 await setPolicy({group_limit:100});
 const big=(await room(['member-test','qa-one','qa-two'])).room;
 await setPolicy({group_limit:3});
 assert.equal((await req(Y,'/api/rooms/'+big.id+'/management',A)).members.length,4);
 await req(X,'/api/rooms/'+big.id+'/management',A,409,{action:'add',members:['org-test']});
 await room(['member-test','qa-one','qa-two'],'group',409);
 const small=(await room(['member-test'])).room;
 const addPath='/api/rooms/'+small.id+'/management';
 const race=await Promise.all([fetch(X+addPath,{method:'POST',headers:{Authorization:'Bearer '+A,'Content-Type':'application/json'},body:JSON.stringify({action:'add',members:['qa-one']})}),fetch(Y+addPath,{method:'POST',headers:{Authorization:'Bearer '+A,'Content-Type':'application/json'},body:JSON.stringify({action:'add',members:['qa-two']})})]);
 assert.deepEqual(race.map(r=>r.status).sort(),[200,409]);await Promise.all(race.map(r=>r.text()));
 assert.equal((await req(X,addPath,A)).members.length,3);
 pass('group_limit_create_add_concurrency',{existingMembersPreserved:true,concurrentAddSerialized:true,crossListenerPolicy:true});
 const direct=(await room(['member-test'],'direct')).room;
 const send=async text=>(await req(X,'/api/rooms/'+direct.id+'/messages',A,201,{client_id:randomUUID(),text,membership_epoch:direct.membership_epoch})).message;
 const mp=m=>'/api/rooms/'+direct.id+'/messages/'+m.id;
 const m=await send('QA initial message'),m2=await send('QA recall test'),m3=await send('QA age window'),m4=await send('QA sender scope');
 const e={edit_id:randomUUID(),expected_revision:0,text:'QA revised'};
 await req(Y,mp(m)+'/edit',A,200,e);
 await req(X,mp(m2)+'/recall',A,200,{});
 await setPolicy({edit_allowed:false,recall_allowed:false});
 await req(Y,mp(m)+'/edit',A,200,e);
 await req(Y,mp(m2)+'/recall',A,200,{});
 await req(Y,mp(m)+'/edit',A,403,{edit_id:randomUUID(),expected_revision:1,text:'QA blocked'});
 await req(Y,mp(m3)+'/recall',A,403,{});
 await setPolicy({edit_allowed:true,recall_allowed:true,edit_seconds:1,recall_seconds:1});
 await pool.query('UPDATE messages SET created_at=$1 WHERE id=$2',[new Date(Date.now()-10000).toISOString(),m3.id]);
 await req(Y,mp(m3)+'/edit',A,403,{edit_id:randomUUID(),expected_revision:0,text:'QA expired'});
 await req(X,mp(m3)+'/recall',A,403,{});
 await setPolicy({edit_seconds:null,recall_seconds:null});
 await req(X,mp(m4)+'/edit',U,403,{edit_id:randomUUID(),expected_revision:0,text:'QA unauthorized'});
 await req(X,mp(m4)+'/recall',U,403,{});
 await req(X,mp(m3)+'/edit',A,200,{edit_id:randomUUID(),expected_revision:0,text:'QA unlimited'});
 pass('message_policy_real_api',{editAndRecallSeparate:true,expiredDenied:true,idempotentRetry:true,senderBoundary:true});

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const errors=[];
 for(const lang of ['en','ko','vi']){
  const ctx=await browser.newContext({locale:{en:'en-US',ko:'ko-KR',vi:'vi-VN'}[lang],viewport:{width:1440,height:900}});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(X+'/admin');await page.locator('#pilot').waitFor();await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.locator('#pilot button[type=submit]').click();
  await page.locator('#console').waitFor();await page.locator('[data-page=employees]').click();await page.locator('.employee-table').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  await page.screenshot({path:join(out,'employee-list-'+lang+'.png')});
  const row=page.locator('tbody tr').filter({has:page.locator('.employee-identity small',{hasText:'qa-one'})});
  await row.locator('.employee-detail-link').click();await page.locator('#employee-detail[open]').waitFor();
  const rect=await page.locator('#employee-detail').boundingBox();assert.ok(rect.x>=900&&Math.abs(rect.x+rect.width-1440)<=2);
  assert.equal(await page.locator('#employee-detail-fields dd').first().textContent(),'qa-one');
  await page.locator('[data-detail-tab=job]').click();assert.equal(await page.locator('#employee-detail-fields dd').count(),2);
  await page.locator('[data-detail-tab=custom]').click();assert.equal(await page.locator('#employee-detail-empty').isVisible(),true);
  await page.locator('[data-detail-tab=access]').click();assert.ok(await page.locator('#employee-detail-fields dd').count()>=4);
  await page.locator('[data-detail-tab=basic]').click();
  await page.locator('#employee-more').click();assert.equal(await page.locator('#employee-more-actions').isVisible(),true);
  assert.ok(await page.locator('#employee-more-actions button').count()>=3);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.locator('#employee-more-actions button').nth(1).evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Escape');assert.equal(await page.locator('#employee-more-actions').isVisible(),false);assert.equal(await page.locator('#employee-detail').isVisible(),true);
  assert.equal(await page.locator('#employee-more').evaluate(e=>e===document.activeElement),true);
  await page.locator('#employee-more').click();

  if(lang==='en'){
   await page.locator('#employee-more-actions button').first().click();await page.locator('#edit[open]').waitFor();
   assert.equal(await page.locator('#edit-fields input[name=name]').inputValue(),'QA One');
   await page.locator('#edit-cancel').click();await page.locator('#employee-detail[open]').waitFor();
  }else await page.locator('#employee-more').click();
  await page.locator('#employee-tab-basic').focus();await page.keyboard.press('ArrowRight');assert.equal(await page.locator('#employee-tab-job').getAttribute('aria-selected'),'true');
  await page.locator('[data-detail-tab=basic]').click();
  await page.screenshot({path:join(out,'employee-drawer-'+lang+'.png')});
  await page.locator('#employee-next').click();assert.notEqual(await page.locator('#employee-detail-fields dd').first().textContent(),'qa-one');
  await page.locator('#employee-prev').click();assert.equal(await page.locator('#employee-detail-fields dd').first().textContent(),'qa-one');
  await page.locator('#employee-detail-close').click();await page.locator('#employee-detail:not([open])').waitFor({state:'attached'});await page.waitForFunction(()=>document.activeElement?.dataset.employeeId==='qa-one');
  if(lang==='en'){
   await row.locator('input[type=checkbox]').check();await page.locator('.batch-selection').getByRole('button',{name:'Clear selection',exact:true}).click();assert.equal(await row.locator('input[type=checkbox]').isChecked(),false);await row.locator('input[type=checkbox]').check();
   await page.locator('.batch-selection').getByRole('button',{name:'Change department',exact:true}).click();await page.locator('#edit[open]').waitFor();
   assert.equal(await page.locator('#edit-fields select').inputValue(),'');
   assert.equal(await page.locator('#edit-fields select').evaluate(e=>e.checkValidity()),false);
   await page.locator('#edit-fields select').selectOption(design.id);await page.locator('#edit-form button[type=submit]').click();
   await page.locator('#feedback').waitFor();assert.equal((await employee('qa-one')).department_id,design.id);
   await page.locator('[data-page=departments]').click();await page.locator('.org-tree').waitFor();
   await page.locator('tbody tr').filter({hasText:'QA Design'}).locator('button').first().click();
   await page.locator('#department-detail[open]').waitFor();assert.equal(await page.locator('#department-detail-fields dd').first().textContent(),'QA Design');
   await page.screenshot({path:join(out,'department-drawer-en.png')});await page.locator('#department-detail-close').click();
  }
  await page.locator('#product-mode').click();await page.locator('.policy-form').waitFor();
  assert.equal(await page.locator('#org-nav').isVisible(),false);assert.equal(await page.locator('#product-nav').isVisible(),true);
  assert.equal(await page.locator('input[name=group_limit]').inputValue(),'3');
  await page.screenshot({path:join(out,'messenger-policy-'+lang+'.png')});
  if(lang==='en'){
   await page.locator('input[name=group_limit]').fill('4');page.once('dialog',d=>d.accept());await page.locator('.policy-form button[type=submit]').click();await page.locator('#feedback').waitFor();assert.equal((await getPolicy()).policy.group_limit,4);await setPolicy({group_limit:3});
  }
  await page.locator('#feature-search').fill('employees');await page.locator('#feature-results button').first().click();
  await page.locator('.employee-table').waitFor();assert.equal(await page.locator('#org-nav').isVisible(),true);
  await ctx.close();pass('new-admin-ui-'+lang,{rightDrawer:true,tabs:true,previousNext:true,productNavigation:true,featureSearch:true,batchAndPolicyWrite:lang==='en'});
 }
 assert.deepEqual(errors,[]);
 const mobile=await browser.newPage({locale:'vi-VN',viewport:{width:393,height:852},isMobile:true,hasTouch:true});
 await mobile.goto(X+'/admin');await mobile.locator('#pilot').waitFor();await mobile.locator('#username').fill('admin-test');await mobile.locator('#password').fill(password);await mobile.locator('#pilot button[type=submit]').click();await mobile.locator('#console').waitFor();
 await mobile.locator('[data-page=employees]').click();await mobile.locator('.employee-table').waitFor();
 assert.equal(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await mobile.locator('.employee-detail-link').first().click();await mobile.locator('#employee-detail[open]').waitFor();
 const mr=await mobile.locator('#employee-detail').boundingBox();assert.ok(mr.x>=0&&mr.x+mr.width<=394);
 await mobile.screenshot({path:join(out,'employee-drawer-mobile-vi.png')});await mobile.locator('#employee-detail-close').click();await mobile.close();pass('mobile_drawer_and_contained_table');
 const memberPage=await browser.newPage({locale:'en-US',viewport:{width:1440,height:900}});
 await memberPage.goto(X+'/admin');await memberPage.locator('#pilot').waitFor();await memberPage.locator('#username').fill('org-test');await memberPage.locator('#password').fill(password);await memberPage.locator('#pilot button[type=submit]').click();await memberPage.locator('#console').waitFor();
 assert.equal(await memberPage.locator('#product-mode').isVisible(),false);await memberPage.locator('[data-page=employees]').click();await memberPage.locator('.employee-table').waitFor();
 const protectedRow=memberPage.locator('tbody tr').filter({has:memberPage.locator('.employee-identity small',{hasText:'admin-test'})});assert.equal(await protectedRow.locator('input[type=checkbox]').isDisabled(),true);
 await memberPage.close();pass('ui_role_visibility',{protectedAdminSelectionDenied:true,policyHidden:true});
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'admin-wave1-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'isolated two-listener PostgreSQL v19 candidate and synthetic password identity; no production changes'},null,2)+'\n');
}
