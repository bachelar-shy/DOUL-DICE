import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtemp,mkdir,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';
const out=resolve(process.argv[2]);await mkdir(out,{recursive:true});
const dir=await mkdtemp(join(tmpdir(),'dice-login-')),svc=createDice({database:join(dir,'login.sqlite'),mode:'pilot',uiVersion:'v024'});
const password=randomBytes(24).toString('hex');let browser;
try{
 await svc.provision({id:'qa-login',name:'QA Login',password});
 const base=await svc.start(),errors=[],checks=[];
 browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 for(const [name,locale,width,height,theme] of [['desktop-ko','ko-KR',1440,900,'light'],['desktop-en','en-US',1280,720,'light'],['desktop-vi-dark','vi-VN',1280,800,'dark'],['mobile-ko','ko-KR',393,852,'light'],['short-mobile','vi-VN',320,480,'light']]){
  const context=await browser.newContext({viewport:{width,height},locale,colorScheme:theme,deviceScaleFactor:1,isMobile:width<500,hasTouch:width<500});
  const page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base);await page.locator('#pilot-login').waitFor();
  assert.equal(await page.locator('#fixture-login').isVisible(),false);assert.equal(await page.locator('#fixture-note').isVisible(),false);
  assert.equal(await page.locator('#login-title').textContent(),locale.startsWith('ko')?'dice에 로그인':locale.startsWith('vi')?'Đăng nhập vào dice':'Sign in to dice');
  assert.ok(await page.locator('#login .dice-logo-'+theme).evaluate(e=>e.complete&&e.naturalWidth>0));
  const bounds=await page.evaluate(()=>{const q=s=>document.querySelector(s).getBoundingClientRect().toJSON(),login=document.querySelector('#login');return {logo:q('.dice-login-header'),main:q('.dice-login-main'),form:q('#pilot-login'),user:q('#login-user'),pass:q('#login-password'),button:q('.dice-login-submit'),view:innerWidth,scroll:login.scrollWidth,client:login.clientWidth,scrollHeight:login.scrollHeight,clientHeight:login.clientHeight}});
  assert.ok(bounds.scroll<=bounds.client+1,JSON.stringify(bounds));assert.ok(Math.abs(bounds.form.x+bounds.form.width/2-bounds.view/2)<2,JSON.stringify(bounds));
  for(const k of ['user','pass','button']){assert.ok(bounds[k].height>=44);assert.ok(bounds[k].width<=400.5&&bounds[k].x>=0&&bounds[k].right<=width)}
  assert.equal(await page.locator('#login-user').getAttribute('autocomplete'),'username');assert.equal(await page.locator('#login-password').getAttribute('type'),'password');
  assert.equal(await page.locator('label[for=login-user]').count(),1);assert.equal(await page.locator('label[for=login-password]').count(),1);
  await page.screenshot({path:join(out,name+'.png')});checks.push({name,width,height,theme,formWidth:bounds.form.width,verticalScroll:bounds.scrollHeight>bounds.clientHeight});
  if(name==='desktop-ko'){
   await page.locator('#login-user').fill('qa-login');await page.locator('#login-password').fill('invalid-test-password');await page.locator('#pilot-login button[type=submit]').click();
   await page.locator('#loginerr').filter({hasText:/잘못|올바르|유효하지|Invalid|인증/}).waitFor({timeout:10000});
   assert.equal(await page.locator('#login-password').inputValue(),'');await page.screenshot({path:join(out,'invalid-login-ko.png')});
   await page.locator('#login-password').fill(password);await page.locator('#login-password').press('Enter');await page.locator('#app').waitFor({timeout:15000});assert.equal(await page.locator('#login').isVisible(),false);
  }
  if(name==='desktop-en'){await page.locator('#login-language').selectOption('ko');assert.equal(await page.locator('#login-title').textContent(),'dice에 로그인');await page.locator('#login-theme').selectOption('dark');await page.locator('#login .dice-logo-dark').waitFor();await page.reload();await page.locator('#pilot-login').waitFor();assert.equal(await page.locator('#login-title').textContent(),'dice에 로그인');assert.equal(await page.locator('#login-theme').inputValue(),'dark')}
  await context.close();
 }
 assert.deepEqual(errors,[]);await writeFile(join(out,'login-report.json'),JSON.stringify({status:'pass',checks,invalidPassword:true,realPasswordLogin:true,languageThemePersisted:true,fixtureHidden:true,browserErrors:0},null,2)+'\n');console.log('PASS 5 viewports/locales, real synthetic-account password authentication, invalid-password feedback, theme and language persistence.');
}finally{await browser?.close();await svc.close();await rm(dir,{recursive:true,force:true})}
