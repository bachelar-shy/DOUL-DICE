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
import {checkAdminReaControls,checkAdminReaPermissionView} from './admin-rea-controls-browser.mjs';
const run=promisify(execFile),name='dice-admin-wave2-qa-'+randomBytes(5).toString('hex'),dockerPassword=randomBytes(24).toString('hex');
const dir=await mkdtemp(join(tmpdir(),'dice-admin-wave2-')),database=join(dir,'identity.sqlite'),out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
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
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql','meetings-schema-v1.sql','admin-policy-schema-v19.sql','admin-organization-schema-v20.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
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


 const org=P+'org-catalog',staff=P+'staff-record',field=P+'org-field',group=P+'org-group',unit=P+'org-unit',capacity=P+'room-capacity';
 const getCatalog=()=>req(Y,org,A),getStaff=(id,token=A,status=200)=>req(Y,staff+'?user_id='+encodeURIComponent(id),token,status);
 const mutate=(path,data,status=200,actor=A,base=X)=>req(base,path,actor,status,data);
 // Migration must be repeatable and must not change existing primary identities.
 await pool.query(await readFile(new URL('../infra/postgres/admin-organization-schema-v20.sql',import.meta.url),'utf8'));
 assert.ok((await req(X,'/api/me',A)).capabilities.includes('org_extension'));
 await req(X,org,U,403);await req(X,org,I,403);await getStaff('member-test',I,403);await getStaff('admin-test',O,403);
 const createDept=async(name,parent_id=null)=>(await mutate(P+'departments',{action:'create',name,parent_id})).departments.find(x=>x.name===name);
 const root=await createDept('QA Engineering'),design=await createDept('QA Design',root.id),structure=await createDept('QA Structure',root.id),spare=await createDept('QA Spare');
 await post(A,create('qa-one','QA One',password,{department_id:design.id,job_title:'QA Architect'}));
 await post(A,create('qa-two','QA Two',password,{department_id:structure.id,job_title:'QA Engineer'}));
 const Q=await login(X,'qa-one'),Q2=await login(Y,'qa-two');
 const staffPayload=(r,changes={})=>({id:r.id,...r.record,expected_primary:r.primary_department_id,expected_secondary:r.secondary_department_ids,primary_department_id:r.primary_department_id,secondary_department_ids:r.secondary_department_ids,...changes});
 let rec=await getStaff('qa-one');
 assert.equal(rec.record.revision,0);assert.equal(rec.primary_department_id,design.id);
 const initial=staffPayload(rec);
 rec=await mutate(staff,staffPayload(rec,{secondary_department_ids:[structure.id],alias:'QA Alias',work_email:'PRIVATE-QA-ONE@example.invalid',employee_number:'PRIVATE-NUM-01',start_date:'2026-01-12',manager_id:'qa-two',workforce_type:'QA employee'}));
 assert.equal(rec.record.revision,1);assert.equal(rec.record.work_email,'private-qa-one@example.invalid');assert.deepEqual(rec.secondary_department_ids,[structure.id]);
 await mutate(staff,initial,409);
 await mutate(staff,staffPayload(rec,{secondary_department_ids:[design.id]}),400);
 await mutate(staff,staffPayload(rec,{start_date:'2026-02-30'}),400);
 await mutate(staff,staffPayload(rec,{manager_id:'qa-one'}),400);
 const two=await getStaff('qa-two');
 await mutate(staff,staffPayload(two,{manager_id:'qa-one'}),409);
 await mutate(staff,staffPayload(two,{work_email:'PRIVATE-QA-ONE@example.invalid'}),409);
 await mutate(staff,staffPayload(two,{employee_number:'PRIVATE-NUM-01'}),409);
 const directory=await req(Y,'/api/directory',U);
 assert.deepEqual(directory.people.find(p=>p.id==='qa-one').secondary_department_ids,[structure.id]);
 assert.equal(directory.people.find(p=>p.id==='qa-one').department_id,design.id);
 assert.ok(!JSON.stringify(directory).includes('private-qa-one')&&!JSON.stringify(directory).includes('PRIVATE-NUM-01'));
 const inv=await get();assert.deepEqual(inv.employees.find(p=>p.id==='qa-one').secondary_department_ids,[structure.id]);assert.ok(!JSON.stringify(inv).includes('private-qa-one'));
 await post(A,{action:'profile',id:'qa-one',department_id:null,job_title:'QA Architect'},409);
 await post(A,{action:'batch-department',members:[{id:'qa-one',expected_department_id:design.id}],department_id:null},409);
 await mutate(P+'departments',{action:'delete',id:structure.id},409);
 await post(A,{action:'profile',id:'qa-one',department_id:structure.id,job_title:'QA Architect'});
 assert.deepEqual((await getStaff('qa-one')).secondary_department_ids,[]);
 await mutate(staff,staffPayload(rec),409);
 rec=await mutate(staff,staffPayload(await getStaff('qa-one'),{primary_department_id:design.id,secondary_department_ids:[structure.id]}));
 pass('staff_records_multi_department_privacy',{legacyPrimaryPreserved:true,promotionNoDuplicate:true,staleDenied:true,managerCycleDenied:true,privateFieldsNotInDirectory:true,unauthorizedDenied:true});

 const createField=async(name,target,kind,options=[])=>{
  const c=await mutate(field,{action:'create',id:null,revision:0,name,target,kind,options,enabled:true});
  return c.fields.find(x=>x.name===name&&x.target===target)
 };
 let f=await createField('QA certification','employee','choice',['Pending','Verified']);
 const n=await createField('QA experience','employee','number');
 const df=await createField('QA cost center','department','text');
 const setValue=(f,target,subject_id,value,expected_value=null,status=200,actor=A)=>mutate(field,{action:'value',id:f.id,target,subject_id,revision:f.revision,expected_value,value},status,actor);
 await setValue(f,'employee','qa-one','Unknown',null,400);
 await setValue(f,'department',design.id,'Pending',null,409);
 await setValue(f,'employee','qa-one','Verified',null,403,U);
 rec=await setValue(f,'employee','qa-one','Verified');assert.equal(rec.values.find(x=>x.field_id===f.id).value,'Verified');
 await setValue(f,'employee','qa-one','Pending',null,409);
 await setValue(n,'employee','qa-one','5',null,400);
 await setValue(n,'employee','qa-one',5);
 await setValue(df,'department',spare.id,'PRIVATE-COST-01');
 await mutate(P+'departments',{action:'delete',id:spare.id},409);
 const editField=(f,changes,status=200)=>mutate(field,{action:'update',...f,...changes},status);
 await editField(f,{kind:'text',options:[]},409);
 await editField(f,{options:['Pending']},409);
 f=(await editField(f,{enabled:false})).fields.find(x=>x.id===f.id);
 await setValue(f,'employee','qa-one','Pending','Verified',409);
 assert.equal((await getStaff('qa-one')).values.find(x=>x.field_id===f.id).value,'Verified');
 f=(await editField(f,{enabled:true,options:['Pending','Verified','Expired']})).fields.find(x=>x.id===f.id);
 const deptRec=await req(Y,P+'department-record?department_id='+spare.id,A);assert.equal(deptRec.values[0].value,'PRIVATE-COST-01');
 const privateLogs=await req(X,P+'audit',A);assert.ok(!JSON.stringify(privateLogs).includes('PRIVATE-COST-01')&&!JSON.stringify(privateLogs).includes('PRIVATE-NUM-01')&&!JSON.stringify(privateLogs).includes('private-qa-one'));
 assert.ok(!(await req(X,'/api/directory',Q)).people.some(p=>p.work_email||p.values));
 pass('typed_custom_fields_preserve_values',{employeeAndDepartment:true,typeImmutable:true,optionsRetained:true,disabledRetained:true,staleDenied:true,privateAudit:true});

 const groupData=(g,extra={})=>({action:g?'update':'create',id:g?.id??null,revision:g?.revision??0,name:g?.name??'QA direct',department_ids:g?.department_ids??[],user_ids:g?.user_ids??[],group_limit:g?.group_limit??null,...extra});
 let g1=(await mutate(group,groupData(null,{user_ids:['qa-one'],department_ids:[structure.id],group_limit:3}))).groups.find(g=>g.name==='QA direct');
 assert.equal(g1.effective_user_ids.filter(x=>x==='qa-one').length,1);assert.ok(g1.effective_user_ids.includes('qa-two'));
 let g2=(await mutate(group,groupData(null,{name:'QA engineering rule',department_ids:[root.id],group_limit:4}))).groups.find(g=>g.name==='QA engineering rule');
 await mutate(group,groupData(g1,{group_limit:5}),403,O);
 await mutate(group,{action:'delete',id:g1.id,revision:g1.revision},409);
 const unitData=(u,extra={})=>({action:u?'update':'create',id:u?.id??null,revision:u?.revision??0,name:u?.name??'QA entity',kind:u?.kind??'entity',department_ids:u?.department_ids??[],...extra});
 const u1=(await mutate(unit,unitData(null,{department_ids:[design.id]}))).units.find(u=>u.name==='QA entity');
 await mutate(unit,unitData(null,{name:'QA overlap',department_ids:[design.id]}),409);
 await mutate(unit,unitData(u1,{kind:'region'}),409);
 await mutate(unit,{action:'delete',id:u1.id,revision:u1.revision},409);
 const moved=(await mutate(unit,unitData(u1,{department_ids:[structure.id]}))).units.find(u=>u.id===u1.id);
 await mutate(unit,unitData(u1,{name:'QA stale'}),409);
 assert.deepEqual(moved.department_ids,[structure.id]);
 pass('dynamic_policy_groups_units',{deduplicatedUnion:true,scopeRestricted:true,protectedDelete:true,unitUnique:true,immutableUnitKind:true});

 const defaultPolicy=(await req(X,P+'messenger-policy',A)).policy;
 await mutate(P+'messenger-policy',{...defaultPolicy,group_limit:2});
 const room=async(members,actor,status=201,base=X)=>req(base,'/api/rooms',actor,status,{kind:'group',name:'QA '+randomUUID(),members});
 await room(['qa-one','qa-two'],U,409);
 const chat=(await room(['member-test','qa-two','org-test'],Q)).room;
 const management='/api/rooms/'+chat.id+'/management';
 await room(['member-test','qa-two','org-test','it-test'],Q,409);
 await req(X,management,Q,409,{action:'add',members:['it-test']});
 await mutate(capacity,{room_id:chat.id,expected_limit:null,group_limit:3});
 assert.equal((await req(Y,management,Q)).members.length,4);
 await req(Y,management,Q,409,{action:'add',members:['it-test']});
 await mutate(capacity,{room_id:chat.id,expected_limit:null,group_limit:5},409);
 await mutate(capacity,{room_id:chat.id,expected_limit:3,group_limit:5},403,O);
 await mutate(capacity,{room_id:chat.id,expected_limit:3,group_limit:5});
 await req(Y,management,Q,200,{action:'add',members:['it-test']});
 assert.equal((await req(X,management,Q)).members.length,5);
 await mutate(capacity,{room_id:chat.id,expected_limit:5,group_limit:null});
 await req(X,management,Q,409,{action:'add',members:['audit-test']});
 assert.ok(!JSON.stringify(await req(X,capacity,A)).includes('QA '));
 // Department movement removes inherited scope immediately, direct group
 // remains and no existing chat members are deleted.
 const r2=await getStaff('qa-one');await mutate(staff,staffPayload(r2,{primary_department_id:spare.id,secondary_department_ids:[]}));
 g2=(await getCatalog()).groups.find(x=>x.id===g2.id);
 assert.ok(!g2.effective_user_ids.includes('qa-one'));
 await room(['member-test','qa-two','org-test'],Q,409);
 await room(['member-test','qa-two'],Q);
 assert.equal((await req(Y,management,Q)).members.length,5);
 await mutate(staff,staffPayload(await getStaff('qa-one'),{primary_department_id:design.id,secondary_department_ids:[structure.id]}));
 pass('effective_group_capacity_real_api',{default:true,groupMaximum:true,roomOverride:true,liveMembershipChange:true,existingRoomsPreserved:true,crossListener:true});

 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const errors=[];
 for(const lang of ['en','ko','vi']){
  const ctx=await browser.newContext({locale:{en:'en-US',ko:'ko-KR',vi:'vi-VN'}[lang],viewport:{width:1440,height:900}});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(X+'/admin');await page.locator('#pilot').waitFor();await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.locator('#pilot button[type=submit]').click();
  await page.locator('#console').waitFor();await page.locator('[data-page=employees]').click();await page.locator('.employee-table').waitFor();
  if(lang==='en'){
   await checkAdminReaControls(page,{
    readRoster:async()=>(await get()).employees,
    readDepartments:async()=>(await req(Y,P+'departments',A)).departments,
    readGroup:async()=>(await getCatalog()).groups.find(g=>g.id===g2.id),
    rowExists,department:design,alternateDepartment:spare,group:g2
   });
   pass('admin_rea_controls',{empty:true,defaultRosterOrder:true,nativeFilterCancel:true,directValidationAndCancel:true,csvCancel:true,departmentAndGroupCancel:true,crossListenerReadback:true});
   await page.locator('[data-page=employees]').click();await page.locator('.employee-table').waitFor()
  }
  await page.locator('.employee-departments [data-department="'+structure.id+'"]').click();
  const row=page.locator('tbody tr').filter({has:page.locator('.employee-identity small',{hasText:'qa-one'})});
  await row.waitFor();assert.ok((await row.locator('td').nth(1).textContent()).includes('QA Design'));
  await row.locator('.employee-detail-link').click();await page.locator('#employee-detail[open]').waitFor();
  await page.locator('#employee-detail-fields').getByText('private-qa-one@example.invalid',{exact:true}).waitFor();
  await page.locator('[data-detail-tab=job]').click();await page.locator('#employee-detail-fields').getByText('QA Structure',{exact:true}).waitFor();
  await page.screenshot({path:join(out,'staff-job-'+lang+'.png')});
  await page.locator('[data-detail-tab=custom]').click();await page.locator('#employee-detail-actions').getByText('Verified',{exact:true}).waitFor();
  await page.screenshot({path:join(out,'staff-custom-'+lang+'.png')});
  if(lang==='en'){
   await page.locator('#employee-detail-actions .custom-field-row').filter({hasText:'QA certification'}).getByRole('button').click();
   await page.locator('#edit[open]').waitFor();await page.locator('#edit-fields select').selectOption('Expired');await page.locator('#edit-form button[type=submit]').click();await page.locator('#feedback').waitFor();
   assert.equal((await getStaff('qa-one')).values.find(v=>v.field_id===f.id).value,'Expired');
   await setValue(f,'employee','qa-one','Verified','Expired')
  }else await page.locator('#employee-detail-close').click();
  await page.locator('[data-org-page=orggroups]').click();await page.getByText('QA engineering rule',{exact:true}).waitFor();
  await page.screenshot({path:join(out,'groups-'+lang+'.png')});
  if(lang==='en'){
   await page.getByRole('button',{name:'New user group',exact:true}).click();await page.locator('#edit[open]').waitFor();
   await page.locator('#edit-fields [name=name]').fill('QA via browser');await page.locator('#edit-fields [name=user_ids]').selectOption(['qa-one','qa-two']);await page.locator('#edit-fields [name=department_ids]').selectOption([structure.id]);
   await page.locator('#edit-fields [name=group_limit]').fill('6');await page.locator('#edit-form button[type=submit]').click();await page.getByText('QA via browser',{exact:true}).waitFor();
   const g=(await getCatalog()).groups.find(x=>x.name==='QA via browser');assert.deepEqual(g.effective_user_ids,['qa-one','qa-two'])
  }
  await page.locator('[data-org-page=orgunits]').click();await page.getByText('QA entity',{exact:true}).waitFor();
  await page.locator('[data-org-page=orgfields]').click();await page.getByText('QA certification',{exact:true}).waitFor();
  await page.screenshot({path:join(out,'fields-'+lang+'.png')});
  await page.locator('#product-mode').click();await page.locator('.policy-form').waitFor();await page.locator('[data-product-page=capacity]').click();await page.locator('#content table').waitFor();
  if(lang==='en'){
   await page.getByRole('button',{name:'Add exception',exact:true}).click();await page.locator('#edit-fields [name=room_id]').fill(chat.id);await page.locator('#edit-fields [name=group_limit]').fill('5');await page.locator('#edit-form button[type=submit]').click();await page.getByText(chat.id,{exact:true}).waitFor();assert.equal((await req(X,capacity,A)).overrides[0].group_limit,5);
   await page.locator('#org-mode').click();await page.locator('.employee-table').waitFor();
   await page.getByRole('button',{name:'Import employees',exact:true}).click();await page.locator('#csv-import[open]').waitFor();
   const csv=async content=>page.locator('#csv-file').setInputFiles({name:'qa.csv',mimeType:'text/csv',buffer:Buffer.from(content)});
   await csv('id,name,department_id,job_title\nqa-one,Duplicate,,x\n');
   await page.locator('#csv-error').getByText('Duplicate or existing account in CSV (CSV row 2)',{exact:true}).waitFor();assert.equal(await page.locator('#csv-submit').isDisabled(),true);
   await csv('id,name,department_id,job_title\nqa-csv-one,"QA, CSV",'+design.id+',Designer\nqa-csv-two,QA CSV Two,,Engineer\n');
   await page.locator('#csv-preview tbody tr').nth(1).waitFor();assert.equal(await page.locator('#csv-preview tbody tr').count(),2);assert.equal(await page.locator('#csv-preview .csv-import-summary').innerText(),'Selected 2 employees');
   assert.equal((await rowExists('qa-csv-one')).pg,0);
   await page.screenshot({path:join(out,'csv-preview-en.png')});
   await page.locator('#csv-cancel').click();assert.equal((await rowExists('qa-csv-one')).pg,0);
   await page.getByRole('button',{name:'Import employees',exact:true}).click();
   await csv('id,name,department_id,job_title\nqa-csv-one,"QA, CSV",'+design.id+',Designer\nqa-csv-two,QA CSV Two,,Engineer\n');
   await page.locator('#csv-preview tbody tr').nth(1).waitFor();
   await page.locator('input[data-import-id=qa-csv-one]').fill(pw());await page.locator('input[data-import-id=qa-csv-two]').fill(pw());await page.locator('#csv-submit').click();await page.locator('#feedback').waitFor();
   assert.deepEqual(await rowExists('qa-csv-one'),{pg:1,local:1});assert.equal((await employee('qa-csv-one')).job_title,'Designer');assert.equal((await employee('qa-csv-two')).department_id,null)
  }
  await ctx.close();pass('organization_ui_'+lang,{secondaryDepartmentFilter:true,privateDetail:true,customFields:true,groups:true,units:true,exceptions:true,csvImport:lang==='en'})
 }
 assert.deepEqual(errors,[]);
 // Ordinary organization admins can view groups but cannot grant capacity.
 const op=await browser.newPage({locale:'en-US',viewport:{width:1440,height:900}});
 await op.goto(X+'/admin');await op.locator('#pilot').waitFor();await op.locator('#username').fill('org-test');await op.locator('#password').fill(password);await op.locator('#pilot button[type=submit]').click();await op.locator('#console').waitFor();
 await op.locator('[data-org-page=orggroups]').click();await op.getByText('QA engineering rule',{exact:true}).waitFor();assert.equal(await op.getByRole('button',{name:'New user group',exact:true}).count(),0);assert.equal(await op.locator('#product-mode').isVisible(),false);
 await checkAdminReaPermissionView(op,'org_admin',{groupName:g2.name,departmentName:design.name});await op.close();
 pass('organization_ui_authorization');

 const itPage=await browser.newPage({locale:'en-US',viewport:{width:1440,height:900}});
 itPage.on('pageerror',e=>errors.push(e.message));
 await itPage.goto(X+'/admin');await itPage.locator('#pilot').waitFor();await itPage.locator('#username').fill('it-test');await itPage.locator('#password').fill(password);await itPage.locator('#pilot button[type=submit]').click();await itPage.locator('#console').waitFor();
 await checkAdminReaPermissionView(itPage,'it_admin');await itPage.close();
 const denied={id:'qa-controls-denied',name:'QA denied creation',password,department_id:design.id};
 await post(I,{action:'create',...denied},403,Y);
 await post(I,{action:'create-batch',accounts:[denied]},403,Y);
 await mutate(P+'departments',{action:'rename',id:design.id,name:'QA denied rename'},403,I,Y);
 const existingGroup=(await getCatalog()).groups.find(g=>g.id===g2.id);
 await mutate(group,groupData(existingGroup,{group_limit:6}),403,O,Y);
 assert.deepEqual(await rowExists(denied.id),{pg:0,local:0});
 assert.deepEqual((await req(Y,P+'departments',A)).departments.find(d=>d.id===design.id),design);
 assert.deepEqual((await getCatalog()).groups.find(g=>g.id===g2.id),existingGroup);
 assert.deepEqual(errors,[]);
 pass('admin_rea_controls_permission',{itRosterRead:true,itCreateAndBatch403:true,itRename403:true,orgAdminAccountAndDepartmentControls:true,orgAdminGroupWrite403:true,crossListenerReadback:true});
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'admin-wave2-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'Isolated PostgreSQL v19/v20, disposable SQLite identities, loopback-only; no live employee data'},null,2)+'\n')
}
