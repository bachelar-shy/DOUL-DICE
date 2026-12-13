import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
export async function checkMobileRound4({browser,base,actor,credential,fixture:f,pass}){
 const dir='.data/mobile-host-check/round4';await mkdir(dir,{recursive:true});
 const labels={en:{more:'More',help:'Help',ok:'Got it',skip:'Skip',contacts:'Contacts',tasks:'Tasks',calendar:'Calendar',mail:'Mail',projects:'Projects',meetings:'Meetings'},ko:{more:'더보기',help:'도움말',ok:'확인',skip:'건너뛰기',tasks:'업무'},vi:{more:'Thêm',help:'Trợ giúp',ok:'Đã hiểu',skip:'Bỏ qua',tasks:'Công việc'}};
 const errors=[];
 async function open(locale){
  const context=await browser.newContext({viewport:{width:393,height:852},deviceScaleFactor:1,isMobile:true,hasTouch:true,locale});
  const page=await context.newPage();page.setDefaultTimeout(12000);page.on('pageerror',e=>errors.push(e.message));
  await page.goto(base+'/android');await page.locator('#login-user').fill(actor);await page.locator('#login-password').fill(credential);await page.locator('#pilot-login button[type=submit]').click();await page.locator('#app.rooms-open:not(.hidden)').waitFor();
  return {context,page}
 }
 async function nav(page,k,l=labels.en){
  const b=page.locator('#mobile-global-nav [data-module='+k+']');
  if(await b.isVisible())await b.click();else{await page.locator('#mobile-global-nav [data-module=more]').click();await page.locator('dialog.mob-sheet[open]').getByRole('button',{name:l[k],exact:true}).click()}
 }
 async function guide(page,k,l=labels.en,skip=false){
  const h=page.locator('.mob-coachmark[data-guide-key='+JSON.stringify(k)+']');await h.waitFor();
  const box=await h.boundingBox();assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=394&&box.y+box.height<=853,JSON.stringify(box));
  assert.ok((await h.innerText()).trim().length>25);assert.ok(['up','down'].includes(await h.getAttribute('data-arrow')));
  await page.screenshot({path:dir+'/guide-'+k+'-'+await page.locator('html').getAttribute('lang')+'.png'});
  await h.getByRole('button',{name:skip?l.skip:l.ok,exact:true}).click();await h.waitFor({state:'hidden'});
 }
 const {context,page}=await open('en-US');
 try{
  await guide(page,'navigation');
  for(const k of ['contacts','tasks','calendar','mail','projects']){
   await nav(page,k);if(k==='tasks'){const row=page.locator('.mobile-task-row-frame .task-row strong').first();await row.waitFor();const w=await row.boundingBox();assert.ok(w.width>190,'Task title column must use the phone row width: '+w.width)}await guide(page,'feature-v1-'+k,labels.en,k==='contacts');
  }
  pass('round4 five module first-use guides: visible anchor, arrow, text, explicit Skip or Got it');
  await page.locator('#mobile-global-nav [data-module=more]').click();const modules=page.locator('dialog.mob-sheet[open]');assert.equal(await modules.getByRole('button',{name:'Meetings',exact:true}).count(),0);assert.equal(await page.evaluate(()=>window.DiceMobile.askNav('meetings')),false);await modules.getByRole('button',{name:'Close',exact:true}).click();pass('round4 unavailable Meetings module omitted from More and navigation refused');
  await nav(page,'contacts');assert.equal(await page.locator('.mob-coachmark').count(),0);
  await page.locator('#mobile-global-nav [data-module=more]').click();await page.locator('dialog.mob-sheet[open]').getByRole('button',{name:'Help',exact:true}).click();
  await guide(page,'feature-v1-contacts');await page.reload();await page.locator('#app.rooms-open:not(.hidden)').waitFor();await nav(page,'contacts');assert.equal(await page.locator('.mob-coachmark').count(),0);
  pass('round4 first-use persistence across reload and optional module-specific replay');
  await page.locator('#directory-navigation [data-directory-target="tab:organization"]').waitFor();
  await page.locator('#contact-directory [data-department="fixture-design-parent"]').click();await page.locator('#contact-directory [data-department="fixture-design-child"]').click();
  await page.locator('#directory-title').getByText('Fixture architecture',{exact:true}).waitFor();
  await page.locator('#contact-filter').fill('fixture-admin');const profile=page.locator('[data-directory-target="profile:fixture-admin"]');await profile.click();const profileDialog=page.locator('.directory-profile-dialog[open]');await profileDialog.waitFor();await profileDialog.getByRole('button',{name:'Close',exact:true}).click();await profileDialog.waitFor({state:'hidden'});
  await page.locator('#contact-filter').fill('NO_MATCH_SYNTHETIC_5e21');await page.getByText('No contacts found',{exact:true}).waitFor();
  pass('round4 Contacts department hierarchy, authorized employee search/profile and empty state');
  await page.locator('#mobile-topbar button[aria-label=Search]').click();const global=page.locator('#global-dialog[open]');await global.waitFor();await global.locator('[data-scope=chats]').click();await global.locator('#global-query').fill('Fixture integrated share');
  await global.locator('.global-result').getByText('Fixture integrated share',{exact:true}).waitFor();await global.locator('#global-close').click();await global.waitFor({state:'hidden'});pass('round4 global search from Contacts with authorized chat result');
  await page.locator('#mobile-global-nav [data-module=more]').click();await page.locator('dialog.mob-sheet[open]').getByRole('button',{name:'Edit navigation',exact:true}).click();
  const edit=page.locator('dialog.mob-sheet[open]');await edit.waitFor();const before=await page.locator('#mobile-global-nav [data-module]').evaluateAll(es=>es.map(x=>x.dataset.module));await edit.getByRole('button',{name:'Move down Messenger',exact:true}).click();await edit.getByRole('button',{name:'Cancel',exact:true}).click();assert.deepEqual(await page.locator('#mobile-global-nav [data-module]').evaluateAll(es=>es.map(x=>x.dataset.module)),before);pass('round4 navigation edit cancel preserves saved order');
  if(f){
   await nav(page,'calendar');await page.getByRole('button',{name:'Create event',exact:true}).click();
   const editor=page.locator('.dc-event-editor[open]');await editor.waitFor();await editor.locator('.dc-attendees input[type=search]').scrollIntoViewIfNeeded();await guide(page,'feature-v1-guests');
   await editor.getByLabel('Title',{exact:true}).fill('Round4 unsaved synthetic event');
   page.once('dialog',x=>x.dismiss());await editor.getByRole('button',{name:'Cancel',exact:true}).click();await editor.waitFor();assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),'Round4 unsaved synthetic event');
   page.once('dialog',x=>x.accept());await page.evaluate(()=>window.diceMobileBack());await editor.waitFor({state:'hidden'});
   pass('round4 calendar guest coachmark and cancel/back protect unsaved draft');
  }
  await nav(page,'tasks');await page.locator('#mobile-task-fab').click();let d=page.locator('#tasks-create-dialog[open]');await d.waitFor();assert.equal(await d.locator('#tasks-title').evaluate(x=>document.activeElement===x),true);
  await d.locator('#tasks-title').fill('Round4 draft retained');assert.equal(await page.evaluate(()=>window.diceMobileQuickAdd()),true);assert.equal(await d.locator('#tasks-title').inputValue(),'Round4 draft retained');
  page.once('dialog',x=>x.dismiss());await page.evaluate(()=>window.diceMobileBack());await d.waitFor();assert.equal(await d.locator('#tasks-title').inputValue(),'Round4 draft retained');
  page.once('dialog',x=>x.accept());await page.evaluate(()=>window.diceMobileBack());await d.waitFor({state:'hidden'});pass('round4 task quick-add focus, repeat shortcut and back/discard keep draft until confirmed');
  await page.setViewportSize({width:852,height:393});const b=await page.locator('#mobile-global-nav').boundingBox();assert.ok(b&&b.x>=0&&b.x+b.width<=853);await page.screenshot({path:dir+'/landscape.png'});pass('round4 phone landscape navigation bounds');
 }finally{await context.close()}
 for(const locale of ['ko-KR','vi-VN']){
  const l=labels[locale.slice(0,2)],{context,page}=await open(locale);
  try{await guide(page,'navigation',l);await nav(page,'tasks',l);await guide(page,'feature-v1-tasks',l);assert.equal(await page.locator('html').getAttribute('lang'),locale.slice(0,2));await page.screenshot({path:dir+'/tasks-'+locale+'.png'});}finally{await context.close()}
 }
 pass('round4 fresh KO and VI profiles: localized first-use navigation and Tasks guidance');
 assert.deepEqual(errors,[]);
}
