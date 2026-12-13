import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir} from 'node:fs/promises';
export async function checkMobileHost({base,actor,credential,phase2Fixture:f}){
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale:'en-US'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(12000);
 const pass=s=>console.log('MOBILE PASS '+s);
 const capture=async name=>{const dir=process.env.DICE_ANDROID_ROUND5==='1'?'.data/mobile-host-check/round5':process.env.DICE_ANDROID_ROUND4==='1'?'.data/mobile-host-check/round4':process.env.DICE_ANDROID_ROUND3==='1'?'.data/mobile-host-check/round3':'.data/mobile-host-check';await mkdir(dir,{recursive:true});await page.screenshot({path:dir+'/'+name+'.png'})};
 async function nav(k){const b=page.locator('#mobile-global-nav [data-module='+k+']');if(await b.isVisible())await b.click();else{await page.locator('#mobile-global-nav [data-module=more]').click();await page.locator('dialog.mob-sheet[open] .mob-module-item').filter({hasText:({messages:'Messenger',contacts:'Contacts',tasks:'Tasks',calendar:'Calendar',mail:'Mail',projects:'Projects',meetings:'Meetings'})[k]}).click()}}
 try{
  assert.ok([401,404].includes((await page.request.get(base+'/ui/mobile/../server.mjs')).status()));
  assert.ok(!(await (await page.request.get(base)).text()).includes('data-dice-mobile='));
  await page.goto(base+'/android');await page.locator('#login-user').fill(actor);await page.locator('#login-password').fill(credential);await page.locator('#pilot-login button[type=submit]').click();
  await page.locator('#app.rooms-open:not(.hidden)').waitFor();await page.locator('#mobile-global-nav [data-module=messages]').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.dataset.diceMobile),'true');
  await capture('01-messenger');pass('authenticated phone shell, no automatic conversation entry');
  if(process.env.DICE_ANDROID_ROUND2==='1'){const hint=page.locator('.mob-coachmark');await hint.waitFor();await capture('r2-00-first-use');await hint.getByRole('button',{name:'Got it',exact:true}).click();await hint.waitFor({state:'hidden'});await page.reload();await page.locator('#app.rooms-open:not(.hidden)').waitFor();await page.locator('#mobile-global-nav [data-module=messages]').waitFor();assert.equal(await hint.count(),0);pass('round2 first-use anchored coachmark dismissal and persisted suppression');}
  await page.locator('#mobile-profile-button').click();await page.locator('#profile-menu:not(.hidden)').waitFor();await page.evaluate(()=>window.diceMobileBack());pass('profile and back');
  if(f){await page.locator('#rooms .room').filter({hasText:'Fixture integrated share'}).click();await page.waitForFunction(()=>!document.getElementById('app').classList.contains('rooms-open'));await page.evaluate(()=>window.diceMobileBack());await page.locator('#app.rooms-open').waitFor();pass('conversation open and Android back')}
  await nav('contacts');await page.waitForFunction(()=>document.getElementById('app').dataset.nav==='contacts');await capture('02-contacts');pass('contacts entry');
  await nav('tasks');await page.locator('#mobile-task-fab').waitFor();await page.locator('#mobile-task-fab').click();await page.locator('#tasks-create-dialog[open]').waitFor();
  const title='Android candidate deadline '+Date.now();await page.locator('#tasks-title').fill(title);
  await page.locator('#mobile-date-expression').fill('2026-12-21 15:00');await page.locator('#mobile-date-review button').first().click();await page.locator('#mobile-date-review button').last().click();assert.equal(await page.locator('#tasks-custom').inputValue(),'2026-12-21T15:00');
  await capture('03-task-create');await page.locator('#tasks-submit').click();await page.locator('#tasks-create-dialog').waitFor({state:'hidden'});
  const result=await page.evaluate(async title=>{const d=await api('/api/tasks/view?scope=all&q='+encodeURIComponent(title));return d.tasks.find(x=>x.title===title)},title);assert.ok(result?.id);pass('task created through shared authenticated API with reviewed date');
  if(await page.locator('#mobile-task-detail-back').isVisible())await page.locator('#mobile-task-detail-back').click();await page.locator('#mobile-global-nav').waitFor();
  if(f){
   await nav('calendar');await page.locator('.dc-grid[data-mode=three] .dc-day').first().waitFor();assert.equal(await page.locator('.dc-grid[data-mode=three] .dc-day').count(),3);
   await capture('04-calendar-three-days');await page.locator('.dc-header .mobile-drawer-toggle').click();await page.locator('.dc-sidebar').waitFor();await page.evaluate(()=>window.diceMobileBack());assert.equal(await page.locator('.dc-sidebar').isVisible(),false);pass('real calendar three-day grid and calendar selection drawer');
   await nav('mail');await page.locator('.dm-native-header .mobile-drawer-toggle').waitFor();await page.locator('.dm-list').getByText(f.botSubject,{exact:true}).click();await page.locator('.dm-reader').getByText(f.botBody,{exact:true}).waitFor();await capture('05-mail-reader');await page.locator('.dm-reader-back').click();await page.locator('.dm-list').waitFor();pass('authorized mailbox read and back to inbox');
   await nav('projects');await page.locator('.execution-project-row[data-project-id='+JSON.stringify(f.projectId)+']').waitFor();await page.locator('.execution-project-row[data-project-id='+JSON.stringify(f.projectId)+']').click();await page.locator('.execution-main').waitFor();await capture('06-projects');pass('authorized project selection and shared project workspace');
  }
  if(process.env.DICE_ANDROID_ROUND2==='1'){const {checkMobileRound2}=await import('./android-mobile-round2-check.mjs');await checkMobileRound2({page,nav,fixture:f,capture,pass});}
  if(process.env.DICE_ANDROID_ROUND3==='1'){const {checkMobileRound3}=await import('./android-mobile-round3-check.mjs');await checkMobileRound3({page,nav,fixture:f,capture,pass});}
  if(process.env.DICE_ANDROID_ROUND4==='1'){const {checkMobileRound4}=await import('./android-mobile-round4-check.mjs');await checkMobileRound4({browser,base,actor,credential,fixture:f,pass});}
  if(process.env.DICE_ANDROID_ROUND5==='1'){const {checkMobileRound5}=await import('./android-mobile-round5-check.mjs');await checkMobileRound5({page,nav,fixture:f,capture,pass});}
  assert.deepEqual(errors,[]);pass('no browser runtime errors');
 }catch(e){await capture('failure').catch(()=>{});console.error('Mobile check failure:',e.message,'browser errors:',JSON.stringify(errors),'state:',await page.evaluate(()=>({login:document.getElementById('loginerr')?.textContent,app:document.getElementById('app')?.className,nav:document.getElementById('app')?.dataset.nav,person:typeof person!=='undefined'&&!!person,body:document.body.innerText.slice(0,500)}))); throw e}
 finally{await browser.close()}
}
