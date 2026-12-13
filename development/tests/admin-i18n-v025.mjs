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

 const catalog={
  en:{login:'Administrator sign in',invalid:'User ID or password is incorrect.',nav:['Overview','Employees & roles','Departments','Sessions','Audit log'],add:'+ Add employee',modal:'Add employee',id:'Account ID',name:'Display name',department:'Department',password:'Initial password',job:'Job title',save:'Save',cancel:'Cancel',search:'Search employees',active:'Active',suspended:'Suspended',pending:'Password pending',reset:'Reset password',edit:'Edit profile',enable:'Enable',suspend:'Suspend',audit:'Audit log',done:'Employee registration completed.',confirm:'Suspend Synthetic locale test? This revokes existing sign-ins without deleting messages.',batch:'Add employees',newPassword:'New password',language:'Language',role:'member'},
  ko:{login:'관리자 로그인',invalid:'사용자 ID 또는 비밀번호가 올바르지 않습니다.',nav:['개요','직원 및 권한','부서','로그인 세션','관리 이력'],add:'+ 직원 추가',modal:'직원 추가',id:'사용자 ID',name:'표시 이름',department:'부서',password:'초기 비밀번호',job:'직책',save:'저장',cancel:'취소',search:'직원 검색',active:'활성',suspended:'정지',pending:'비밀번호 설정 필요',reset:'비밀번호 재설정',edit:'정보 수정',enable:'활성화',suspend:'정지',audit:'관리 이력',done:'직원 등록을 완료했습니다.',confirm:'Synthetic locale test 계정을 정지하시겠습니까? 메시지는 보존되며 기존 로그인 세션은 종료됩니다.',batch:'직원 일괄 추가',newPassword:'새 비밀번호',language:'언어',role:'일반 직원'},
  vi:{login:'Đăng nhập quản trị',invalid:'ID tài khoản hoặc mật khẩu không đúng.',nav:['Tổng quan','Nhân viên và vai trò','Phòng ban','Phiên đăng nhập','Nhật ký quản trị'],add:'+ Thêm nhân viên',modal:'Thêm nhân viên',id:'ID tài khoản',name:'Tên hiển thị',department:'Phòng ban',password:'Mật khẩu ban đầu',job:'Chức danh',save:'Lưu',cancel:'Hủy',search:'Tìm nhân viên',active:'Đang hoạt động',suspended:'Tạm ngưng',pending:'Chờ thiết lập mật khẩu',reset:'Đặt lại mật khẩu',edit:'Sửa thông tin',enable:'Kích hoạt',suspend:'Tạm ngưng',audit:'Nhật ký quản trị',done:'Đã hoàn tất đăng ký nhân viên.',confirm:'Tạm ngưng tài khoản Synthetic locale test? Các phiên đăng nhập sẽ bị thu hồi, tin nhắn vẫn được giữ lại.',batch:'Thêm nhiều nhân viên',newPassword:'Mật khẩu mới',language:'Ngôn ngữ',role:'Nhân viên'}
 };
 const dep=(await req(X,P+'departments',A,200,{action:'create',name:'Active'})).departments[0];
 const localePw=pw();
 await req(X,employeePath,A,200,{action:'create',id:'qa-locale',name:'Synthetic locale test',password:localePw,department_id:dep.id,job_title:'Password'});
 await req(X,employeePath,A,200,{action:'create',id:'qa-literal',name:'Active',password:pw(),department_id:dep.id,job_title:'Password'});
 await login(Y,'qa-locale',localePw);
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const errors=[];
 for(const lang of ['en','ko','vi']){
  const v=catalog[lang],ctx=await browser.newContext({locale:lang==='en'?'en-US':lang==='ko'?'ko-KR':'vi-VN',viewport:{width:1440,height:900}});
  const page=await ctx.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(X+'/admin');await page.locator('#pilot').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  assert.equal(await page.locator('#admin-language').inputValue(),'system');
  await page.getByRole('heading',{name:v.login,exact:true}).waitFor();
  if(lang!=='en'){
   await page.locator('#username').fill('admin-test');await page.locator('#password').fill(pw());await page.locator('#pilot button[type=submit]').click();
   await page.locator('#login-error').getByText(v.invalid,{exact:true}).waitFor();
   // Preserve the entered account ID on language changes before login.
   await page.locator('#admin-language').selectOption('en');assert.equal(await page.locator('#username').inputValue(),'admin-test');await page.locator('#login-error').getByText('Invalid credentials',{exact:true}).waitFor();
   await page.locator('#admin-language').selectOption(lang);await page.locator('#login-error').getByText(v.invalid,{exact:true}).waitFor();
  }
  await page.screenshot({path:join(out,'login-'+lang+'.png')});
  await page.locator('#username').fill('admin-test');await page.locator('#password').fill(password);await page.locator('#pilot button[type=submit]').click();await page.locator('#console').waitFor();
  assert.deepEqual(await page.locator('#nav button[data-page]').allTextContents(),v.nav);
  await page.locator('[data-page=employees]').click();await page.locator('.employee-overview').waitFor();
  assert.equal(await page.locator('#page-title').textContent(),v.nav[1]);
  const literal=page.locator('tbody tr').filter({has:page.locator('.employee-identity small',{hasText:'qa-literal'})});
  assert.equal(await literal.locator('.employee-identity strong').textContent(),'Active');
  assert.equal(await literal.locator('td').nth(1).textContent(),'Active');
  assert.equal(await literal.locator('td').nth(2).textContent(),'Password');
  assert.equal(await literal.locator('td').nth(3).textContent(),v.role);
  assert.equal(await literal.locator('.status-tag').first().textContent(),v.active);
  await page.locator('tbody tr').filter({hasText:'no-credential'}).getByText(v.pending,{exact:true}).waitFor();
  const directory=page.locator('.employee-departments');
  await directory.locator('button[data-department="'+dep.id+'"]').click();
  assert.equal(await directory.locator('button[data-department="'+dep.id+'"]').getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('tbody tr').filter({hasText:'no-credential'}).count(),0);
  await directory.locator('button[data-department="all"]').click();
  const detailLabel={en:'Details',ko:'상세 내용',vi:'Chi tiết'}[lang];
  await literal.getByRole('button',{name:detailLabel,exact:true}).click();
  await page.locator('#employee-detail[open]').waitFor();
  assert.equal(await page.locator('#employee-detail-fields dd').nth(0).textContent(),'qa-literal');
  assert.equal(await page.locator('#employee-detail-fields dd').nth(1).textContent(),'Active');
  assert.equal(await page.locator('#employee-detail-fields dd').nth(2).textContent(),'Active');
  assert.equal(await page.locator('#employee-detail-fields dd').nth(3).textContent(),'Password');
  await page.screenshot({path:join(out,'details-'+lang+'.png')});
  await page.locator('#employee-detail-close').click();
  await page.locator('#employee-detail:not([open])').waitFor({state:'attached'});
  assert.ok(await page.locator('.employee-table').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
  await page.screenshot({path:join(out,'employees-'+lang+'.png')});
  await page.getByRole('button',{name:v.add,exact:true}).click();const modal=page.getByRole('dialog',{name:v.modal,exact:true});
  await modal.getByLabel(v.id,{exact:true}).fill('qa-local-'+lang);await modal.getByLabel(v.name,{exact:true}).fill('Localized '+lang);
  await modal.getByLabel(v.department,{exact:true}).selectOption(dep.id);await modal.getByLabel(v.job,{exact:true}).fill('Password');await modal.getByLabel(v.password,{exact:true}).fill(pw());
  await page.screenshot({path:join(out,'add-'+lang+'.png')});
  await modal.getByRole('button',{name:v.save,exact:true}).click();await page.locator('#feedback').getByText(v.done,{exact:true}).waitFor();await page.getByText('Localized '+lang,{exact:true}).waitFor();
  await page.getByRole('button',{name:v.batch,exact:true}).click();await page.locator('#batch-add[open]').waitFor();assert.equal(await page.locator('#batch-title').textContent(),v.batch);
  assert.equal(await page.locator('#batch-rows input[name=id]').first().getAttribute('aria-label'),v.id);
  await page.screenshot({path:join(out,'batch-'+lang+'.png')});await page.locator('#batch-cancel').click();
  await page.locator('[data-page=departments]').click();await page.locator('.org-tree').waitFor();assert.equal(await page.locator('#page-title').textContent(),v.nav[2]);
  await page.locator('[data-page=sessions]').click();await page.locator('tbody tr').first().waitFor();assert.equal(await page.locator('#page-title').textContent(),v.nav[3]);
  await page.locator('[data-page=audit]').click();await page.locator('tbody tr').first().waitFor();assert.equal(await page.locator('#page-title').textContent(),v.nav[4]);
  if(lang!=='en')await page.locator('.audit-action').first().waitFor();
  await page.locator('[data-page=employees]').click();await page.getByRole('searchbox',{name:v.search}).fill('qa-locale');
  const row=page.locator('tbody tr').filter({hasText:'Synthetic locale test'});
  let confirmation='';
  page.once('dialog',async d=>{confirmation=d.message();await d.accept()});
  await row.getByRole('button',{name:v.suspend,exact:true}).click();await row.locator('.status-tag').filter({hasText:v.suspended}).waitFor();assert.equal(confirmation,v.confirm);
  page.once('dialog',d=>d.accept());await row.getByRole('button',{name:v.enable,exact:true}).click();await row.locator('.status-tag').filter({hasText:v.active}).waitFor();
  // Shared preference, live switching in place, same authenticated session and filters.
  const next=lang==='vi'?'ko':'vi';await page.locator('#admin-language').selectOption(next);
  await page.locator('html[lang='+next+']').waitFor();await page.locator('.employee-overview').waitFor();
  assert.equal(await page.locator('#page-title').textContent(),catalog[next].nav[1]);
  assert.equal(await page.getByRole('searchbox',{name:catalog[next].search}).inputValue(),'qa-locale');
  assert.equal(await page.locator('#console').isVisible(),true);
  assert.equal(await page.evaluate(()=>localStorage.getItem('dice.ui.language')),next);
  // Open same-origin messenger in the existing context and check shared preference.
  const messenger=await ctx.newPage();await messenger.goto(X);await messenger.locator('#pilot-login').waitFor();assert.equal(await messenger.locator('#login-language').inputValue(),next);
  assert.equal(await messenger.locator('html').getAttribute('lang'),next);
  // Defer a shared language change while an edit is open so typed fields survive.
  await row.getByRole('button',{name:catalog[next].edit,exact:true}).click();
  await page.locator('#edit-fields input[name=name]').fill('Unsaved test text');
  await messenger.locator('#login-language').selectOption(lang);await page.waitForFunction(()=>localStorage.getItem('dice.ui.language')===document.querySelector('#admin-language').value||localStorage.getItem('dice.ui.language')!==document.documentElement.lang);
  assert.equal(await page.locator('#edit-fields input[name=name]').inputValue(),'Unsaved test text');
  assert.equal(await page.locator('html').getAttribute('lang'),next);
  await page.locator('#edit-cancel').click();await page.locator('html[lang='+lang+']').waitFor();await page.locator('.employee-overview').waitFor();
  // A valid admin session survives same-tab reload. Only sign-out returns to login.
  await page.reload();
  await page.locator('#console').waitFor();
  assert.equal(await page.locator('#pilot').isVisible(),false);
  assert.equal(await page.locator('html').getAttribute('lang'),lang);
  await page.locator('#signout').click();
  await page.locator('#pilot').waitFor();
  await page.reload();
  await page.locator('#pilot').waitFor();
  assert.equal(await page.locator('#console').isVisible(),false);
  assert.equal(await page.locator('#admin-language').inputValue(),lang);assert.equal(await page.locator('html').getAttribute('lang'),lang);
  await ctx.close();
  pass('admin-'+lang+'-locale-flow',{login:true,menus:true,registration:true,batch:true,filters:true,accountState:true,audit:true,departmentNavigation:true,details:true,desktopTableFit:true,sharedPreference:true,editPreserved:true});
 }
 assert.deepEqual(errors,[]);
 const narrow=await browser.newPage({viewport:{width:393,height:852},locale:'vi-VN',isMobile:true,hasTouch:true});await narrow.goto(X+'/admin');await narrow.locator('#pilot').waitFor();
 assert.equal(await narrow.locator('#admin-language').isVisible(),true);
 assert.equal(await narrow.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 await narrow.screenshot({path:join(out,'mobile-login-vi.png')});
 await narrow.close();
 pass('mobile-layout-and-no-browser-errors');
}finally{
 await browser?.close();await a?.close();await b?.close();await seed?.close();await pool?.end();
 if(started){await run('docker',['stop','-t','3',name],{timeout:15000});try{await run('docker',['container','inspect',name],{timeout:5000})}catch{removed=true}}
 await rm(dir,{recursive:true,force:true});
 await writeFile(join(out,'admin-i18n-report.json'),JSON.stringify({results,containerRemoved:removed,scope:'Three-language isolated PostgreSQL admin and browser acceptance; no production users changed'},null,2)+'\n');
}
