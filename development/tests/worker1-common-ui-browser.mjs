import assert from 'node:assert/strict';
import {join} from 'node:path';

export async function checkWorker1Settings(page){
 const capture=process.env.DICE_WORKER1_CAPTURE_DIR,d=page.locator('#settings-dialog[open]');
 await page.setViewportSize({width:1788,height:653});
 await page.locator('#rail-profile').click();await page.locator('#settings-open').click();await d.waitFor();
 await d.locator('#ds-tab-general').click();
 await d.locator('#ds-panel-mail').getByLabel('Email account',{exact:true}).waitFor();
 await d.locator('#ds-panel-calendar').getByLabel('Time zone',{exact:true}).waitFor();
 const content=d.locator('.ds-content'),b=await content.boundingBox();
 const delta=await d.locator('#ds-panel-privacy').evaluate(el=>el.offsetTop-el.parentElement.scrollTop+5);
 await page.mouse.move(b.x+b.width*.7,b.y+b.height*.6);
 await page.mouse.wheel(0,delta);
 await page.waitForFunction(()=>document.querySelector('#ds-tab-privacy').getAttribute('aria-selected')==='true');
 assert.equal(await d.locator('#ds-tab-privacy').getAttribute('tabindex'),'0');
 // A physical wheel event is sufficient; no synthetic click or provider save.
 const before=await d.locator('#ui-send-key').inputValue();
 await d.locator('#ds-tab-shortcuts').click();
 await d.locator('#ds-tab-shortcuts').focus();await page.keyboard.press('End');
 await page.waitForFunction(()=>document.querySelector('#ds-tab-internal').getAttribute('aria-selected')==='true');
 assert.equal(await d.locator('#ds-tab-internal').evaluate(e=>e===document.activeElement),true);
 await page.keyboard.press('Home');assert.equal(await d.locator('#ds-tab-account').getAttribute('aria-selected'),'true');
 await d.locator('#ds-tab-shortcuts').click();
 assert.equal(await d.locator('#ui-send-key').inputValue(),before);
 await d.locator('#ds-tab-diagnostics').click();
 await page.route('**/health',route=>route.fulfill({status:503,json:{database:false}}));
 await d.locator('#ds-panel-diagnostics').getByRole('button',{name:'Check server connection',exact:true}).click();
 await d.locator('#ds-panel-diagnostics').getByRole('status').getByText('Not available in this web beta',{exact:true}).waitFor();
 await page.unroute('**/health');
 await d.locator('#ds-tab-general').click();
 const dims=await d.evaluate(e=>{const r=x=>{const b=x.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};return {viewport:[innerWidth,innerHeight],workspace:r(e),navigation:r(e.querySelector('.ds-nav')),row:r(e.querySelector('.ds-nav button')),header:r(e.querySelector('.dialog-head')),selected:e.querySelector('[role=tab][aria-selected=true]').id,modal:e.matches(':modal')}});
 assert.equal(dims.navigation[2],240);assert.equal(dims.row[3],47);assert.equal(dims.header[3],63);
 console.log('WORKER1_SETTINGS_GEOMETRY '+JSON.stringify(dims));
 if(capture)await page.screenshot({path:join(capture,'settings-1788x653-en.jpg'),type:'jpeg',quality:82});
 await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});
 assert.equal(await page.locator('#app>main.chat').evaluate(e=>e.inert),false);
 await page.setViewportSize({width:1500,height:900});
 console.log('PASS worker1 common settings continuous scroll, keyboard selection, diagnostic failure and original viewport geometry')
}

export async function checkWorker1Admin(page,{scoped=false}={}){
 const capture=process.env.DICE_WORKER1_CAPTURE_DIR;
 await page.setViewportSize({width:1920,height:847});
 const collapse=page.locator('#admin-nav-toggle');
 await collapse.click();assert.equal(await page.locator('#nav').isVisible(),false);
 assert.equal(await collapse.getAttribute('aria-expanded'),'false');
 await collapse.click();assert.equal(await page.locator('#nav').isVisible(),true);
 const search=page.locator('#feature-search');
 if(scoped){
  assert.equal(await page.locator('#org-mode').isVisible(),false);
  await search.fill('employees');
  assert.equal(await page.locator('#feature-results button').count(),0);
  await search.press('Escape');assert.equal(await page.locator('#feature-results').isVisible(),false);
  await search.fill('projects');assert.equal(await page.locator('#feature-results button').count(),1);
  await search.press('ArrowDown');await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Projects',exact:true}).waitFor();
  assert.match(await page.locator('#admin-breadcrumb').innerText(),/Product settings/i);
  assert.equal(await page.locator('[data-product-page=taskprojects]').getAttribute('aria-current'),'page');
 }else{
  await page.locator('#org-mode').click();await page.locator('.employee-table').waitFor();
  assert.match(await page.locator('#admin-breadcrumb').innerText(),/Organization management/i);
  const dims=await page.evaluate(()=>{const r=x=>{const b=x.getBoundingClientRect();return [Math.round(b.x),Math.round(b.y),Math.round(b.width),Math.round(b.height)]};return {viewport:[innerWidth,innerHeight],nav:r(document.querySelector('#nav')),member:r(document.querySelector('[data-page=employees]')),search:r(document.querySelector('#feature-search')),table:r(document.querySelector('.employee-table')),department:r(document.querySelector('.employee-departments'))}});
  assert.equal(dims.nav[2],252);assert.ok(dims.member[3]>=40);
  console.log('WORKER1_ADMIN_GEOMETRY '+JSON.stringify(dims));
  if(capture)await page.screenshot({path:join(capture,'admin-members-1920x847-en.jpg'),type:'jpeg',quality:82});
  await search.fill('e');await search.press('ArrowDown');
  assert.equal(await page.locator('#feature-results button').first().evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('End');
  assert.equal(await page.locator('#feature-results button').last().evaluate(e=>e===document.activeElement),true);
  await page.keyboard.press('Escape');assert.equal(await search.evaluate(e=>e===document.activeElement),true);
  await search.fill('messenger policies');await search.press('ArrowDown');await page.keyboard.press('Enter');
  await page.getByRole('heading',{name:'Messenger policies',exact:true}).waitFor();
  assert.equal(await page.locator('#product-mode').getAttribute('aria-pressed'),'true');
  assert.match(await page.locator('#admin-breadcrumb').innerText(),/Product settings/i);
  await page.locator('#org-mode').click();await page.locator('.employee-table').waitFor();
  await page.locator('#admin-language').selectOption('ko');
  await page.waitForFunction(()=>document.documentElement.lang==='ko');
  assert.match(await page.locator('#admin-breadcrumb').innerText(),/조직/);
  await page.locator('#admin-language').selectOption('vi');await page.waitForFunction(()=>document.documentElement.lang==='vi');
  await page.locator('#admin-language').selectOption('en');await page.locator('.employee-table').waitFor();
  await page.setViewportSize({width:1000,height:720});
  const box=await page.locator('#console').boundingBox();assert.ok(box.width<=1001);
  await collapse.click();assert.equal(await page.locator('#nav').isVisible(),false);await collapse.click();
 }
 await page.setViewportSize({width:1500,height:900});
 console.log('PASS worker1 admin navigation, search keyboard, breadcrumb, collapse and '+(scoped?'actual project-manager scope':'multilingual desktop viewport'));
}
