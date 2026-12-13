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

// Actual authenticated host without Phase 2 enabled. Calendar/Mail remain
// observed sections, but they must not contact unavailable module endpoints.
export async function checkStandaloneSettings(page,{meetings=false}={}){
 const requests=[],record=r=>{if(new URL(r.url()).pathname.startsWith('/api/phase2/'))requests.push(r.method())};
 page.on('request',record);
 const d=page.locator('#settings-dialog[open]');
 try{
  await page.locator('#rail-profile').click();await page.locator('#settings-open').click();await d.waitFor();
  assert.equal(await d.getAttribute('data-central-settings'),'true');
  assert.equal(await d.getByRole('tab').count(),12);
  for(const key of ['calendar','mail']){
   await d.locator('#ds-tab-'+key).click();
   await d.locator('#ds-panel-'+key).getByText('Not available in this web beta',{exact:true}).waitFor();
   assert.equal(await d.locator('#ds-panel-'+key+' input,#ds-panel-'+key+' select').count(),0)
  }
  await d.locator('#ds-tab-general').click();
  const theme=await d.locator('#ui-theme').inputValue();
  await d.locator('.ds-theme-card input[value=dark]').check();
  assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  if(theme==='system')await d.locator('.ds-theme-system input').check();
  else await d.locator('.ds-theme-card input[value='+theme+']').check();
  await d.locator('#ds-tab-shortcuts').click();
  const send=d.locator('#ui-send-key'),previous=await send.inputValue();
  await send.selectOption(previous==='enter'?'modifier-enter':'enter');
  await d.locator('#ds-tab-general').click();await d.locator('#ds-tab-shortcuts').click();
  assert.notEqual(await send.inputValue(),previous);await send.selectOption(previous);
  if(meetings){
   await d.locator('#ds-tab-meetings').click();
   await d.locator('#ds-panel-meetings').getByRole('button',{name:'Meeting settings',exact:true}).click();
   await d.waitFor({state:'hidden'});
   const m=page.locator('#mtg-home-settings[open]');await m.waitFor();
   assert.equal(await m.locator('[data-tab=general]').getAttribute('aria-selected'),'true');
   const reminders=m.locator('#mtg-reminders-enabled'),original=await reminders.isChecked();
   await reminders.setChecked(!original);
   await m.locator('[data-tab=audio]').click();await m.locator('#mtg-home-devices select').first().waitFor();
   await m.locator('[data-tab=general]').click();assert.equal(await reminders.isChecked(),!original);await reminders.setChecked(original);
   await page.keyboard.press('Escape');await m.waitFor({state:'hidden'});
  }else{
   await d.locator('#ds-tab-meetings').click();
   await d.locator('#ds-panel-meetings').getByText('Not available in this web beta',{exact:true}).waitFor();
   await page.keyboard.press('Escape');await d.waitFor({state:'hidden'})
  }
  assert.deepEqual(requests,[]);
  assert.equal(await page.locator('#app>main.chat').evaluate(e=>e.inert),false);
  console.log('PASS worker1 independent common settings, actual theme/send controls, unavailable modules, '+(meetings?'native meeting settings and reminder control':'no Phase 2 or meeting provider calls'));
 }finally{page.off('request',record)}
}

export async function checkWorker1TaskPreferences(page){
 const d=page.locator('#settings-dialog[open]'),badge=page.locator('#nav-tasks .task-nav-badge'),search=page.locator('#tasks-search');
 const open=async()=>{await page.locator('#rail-profile').click();await page.locator('#settings-open').click();await d.waitFor()};
 const tab=key=>d.locator('#ds-tab-'+key).click();
 await open();await tab('tasks');
 const preference=d.locator('#task-badge-mode');
 await preference.waitFor();assert.equal(await preference.isEnabled(),true);
 const initial=await preference.inputValue();
 const expected=await page.evaluate(()=>taskView.badge_counts.due_today_or_overdue);assert.ok(expected>0);
 await preference.selectOption('due_today_or_overdue');await d.locator('#ds-panel-tasks').getByRole('status').getByText('Saved',{exact:true}).waitFor();
 await tab('shortcuts');const shortcuts=d.locator('#ds-panel-shortcuts');
 await shortcuts.getByText('Shortcut list',{exact:true}).click();await shortcuts.getByText('Global search',{exact:true}).waitFor();
 await shortcuts.getByText('Quick add task',{exact:true}).waitFor();
 await d.locator('#ui-send-key').selectOption('modifier-enter');
 await shortcuts.getByRole('button',{name:'Restore defaults',exact:true}).click();
 assert.equal(await d.locator('#ui-send-key').inputValue(),'enter');
 assert.equal(await page.evaluate(()=>shouldSendKey(new KeyboardEvent('keydown',{key:'Enter'}))),true);
 assert.equal(await page.evaluate(()=>shouldSendKey(new KeyboardEvent('keydown',{key:'Enter',ctrlKey:true}))),false);
 await tab('efficiency');await d.locator('#ds-panel-efficiency').getByRole('button',{name:'Edit Filter',exact:true}).click();
 const filter=page.locator('#filter-edit-dialog[open]');await filter.waitFor();await d.waitFor({state:'hidden'});
 const checkbox=filter.locator('.filter-edit-row[data-mode=muted] input');
 const original=await checkbox.isChecked();await checkbox.setChecked(!original);
 await filter.locator('#filter-edit-close').click();await filter.waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>workflowPrefs.disabled.includes('muted')),!original);
 await badge.waitFor();assert.equal(await badge.innerText(),expected>99?'99+':String(expected));
 await search.fill('worker1 nonexistent task');
 await page.locator('#tasks-list').getByText('No tasks',{exact:true}).waitFor();
 assert.equal(await badge.innerText(),expected>99?'99+':String(expected));
 await page.reload();await page.locator('#app:not(.hidden)').waitFor();
 await page.locator('#nav-tasks').click();await badge.waitFor();
 assert.equal(await badge.innerText(),expected>99?'99+':String(expected));
 await open();await tab('tasks');assert.equal(await preference.inputValue(),'due_today_or_overdue');
 await preference.selectOption('hidden');assert.equal(await badge.isVisible(),false);
 await preference.selectOption(initial);
 // Use the disposable server's fixed Vietnam time, not an artificial task.
 const now=await page.evaluate(()=>taskView.now);
 await page.clock.setFixedTime(new Date(now));
 const daily=d.locator('#task-daily-reminder'),time=d.locator('#task-daily-time');
 await daily.check();await time.fill('09:00');await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});
 await page.locator('#tasks-refresh').click();
 const toast=page.locator('#toast:not(.hidden)');
 await toast.getByText(/Tasks due today or overdue:/).waitFor();
 await toast.waitFor({state:'hidden'});await page.locator('#tasks-refresh').click();
 await page.waitForFunction(()=>!taskBusy&&document.querySelector('#tasks-main').getAttribute('aria-busy')!=='true');
 assert.equal(await toast.count(),0);
 await open();await tab('tasks');assert.equal(await daily.isChecked(),true);assert.equal(await time.inputValue(),'09:00');await daily.uncheck();
 await page.keyboard.press('Escape');await d.waitFor({state:'hidden'});
 await page.clock.setFixedTime(new Date());
 console.log('PASS worker1 daily in-app task reminder, actual server aggregate, same-day duplicate suppression and saved time');
 console.log('PASS worker1 task badge independent of filter and reload, shortcut inventory and actual restore, filter editor cancel');
}

async function checkAdminRosterScroll(page){
 const employees='**/api/admin/employees';
 const synthetic=Array.from({length:40},(_,i)=>({
  id:`worker1-scroll-${i+1}`,name:`Scroll employee ${i+1}`,role:'member',enabled:true
 }));
 const appendRoster=async route=>{
  if(route.request().method()!=='GET')return route.continue();
  const response=await route.fetch();
  if(!response.ok())return route.fulfill({response});
  const data=await response.json();
  await route.fulfill({response,json:{...data,employees:[...data.employees,...synthetic]}});
 };
 const viewport=page.viewportSize(),refresh=page.locator('#refresh');
 const roster=page.locator('.table-scroll.employee-table');
 const lastDetail=roster.locator('[data-employee-id="worker1-scroll-40"]');
 const geometry=()=>roster.evaluate(wrapper=>{
  const header=wrapper.querySelector('th'),row=wrapper.querySelector('tbody tr');
  const h=header.getBoundingClientRect(),r=row.getBoundingClientRect();
  return {
   pageTop:window.scrollY,scrollTop:wrapper.scrollTop,range:wrapper.scrollHeight-wrapper.clientHeight,
   headerTop:h.top,rowTop:r.top,rowHeight:r.height,
   headerVisible:header.contains(document.elementFromPoint(h.left+h.width/2,h.top+h.height/2))
  };
 });
 await page.route(employees,appendRoster);
 try{
  await refresh.click();await lastDetail.waitFor();
  const firstDetail=roster.locator('.employee-detail-link').first();
  await firstDetail.focus();
  const before=await geometry(),box=await roster.boundingBox();
  await page.mouse.move(box.x+40,before.headerTop+90);
  await page.mouse.wheel(0,360);
  await page.waitForFunction(({pageTop,scrollTop})=>{
   const wrapper=document.querySelector('.table-scroll.employee-table');
   return window.scrollY-pageTop+wrapper.scrollTop-scrollTop>=320;
  },before);
  const after=await geometry(),scrolled=after.scrollTop-before.scrollTop;
  console.log('ADM-G02 scroll '+JSON.stringify({before,after}));
  assert.ok(before.range>=360&&scrolled>=320,'The roster wrapper must scroll vertically');
  assert.equal(after.pageTop,before.pageTop);
  assert.ok(Math.abs(after.headerTop-before.headerTop)<=1&&after.headerVisible);
  assert.ok(Math.abs(before.rowTop-after.rowTop-scrolled)<=1);
  assert.equal(after.rowHeight,before.rowHeight);
  assert.equal(await firstDetail.evaluate(el=>el===document.activeElement),true);
  await lastDetail.focus();
  assert.equal(await lastDetail.evaluate(el=>{
   const r=el.getBoundingClientRect();
   return el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
  }),true,'Focusing an offscreen row must reveal its control');
  await page.keyboard.press('Tab');
  const nextControl=roster.locator('tbody tr').last().locator('.row-actions button').first();
  assert.equal(await nextControl.evaluate(el=>el===document.activeElement),true);

  await page.setViewportSize({width:700,height:800});
  const narrow=await roster.evaluate(wrapper=>{
   const header=wrapper.querySelector('thead th:last-child');
   const cell=wrapper.querySelector('tbody td:last-child');
   const headerLeft=header.getBoundingClientRect().left,cellLeft=cell.getBoundingClientRect().left;
   wrapper.scrollLeft=wrapper.scrollWidth;
   return {scrollLeft:wrapper.scrollLeft,headerShift:headerLeft-header.getBoundingClientRect().left,
    cellShift:cellLeft-cell.getBoundingClientRect().left,
    pageFits:document.documentElement.scrollWidth<=innerWidth+1};
  });
  assert.ok(narrow.pageFits&&narrow.scrollLeft>0,JSON.stringify(narrow));
  assert.ok(Math.abs(narrow.headerShift-narrow.scrollLeft)<=1&&Math.abs(narrow.cellShift-narrow.scrollLeft)<=1,JSON.stringify(narrow));
 }finally{
  await page.unroute(employees,appendRoster);
  await page.setViewportSize(viewport);
  await page.evaluate(()=>window.scrollTo(0,0));
  await refresh.click();await lastDetail.waitFor({state:'detached'});await roster.waitFor();
 }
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
  assert.ok(dims.search[2]>=345&&dims.search[2]<=352,JSON.stringify(dims));assert.equal(dims.department[2],240);assert.ok(dims.table[1]<325,JSON.stringify(dims));
  console.log('WORKER1_ADMIN_GEOMETRY '+JSON.stringify(dims));
  const {captureParity}=await import('./rea-parity-capture.mjs');await captureParity(page,'admin-members',{nav:'#nav',tree:'.employee-departments',table:'.employee-table',rows:'.employee-table tbody tr',header:'.employee-table thead',search:'#feature-search'});
  const hierarchy=page.locator('.employee-department-row'),toggle=page.locator('.employee-tree-toggle').first();if(process.env.DICE_PHASE2_HOST_FIXTURE==='1')assert.ok(await toggle.count(),'Nested fixture department must be available');
  if(await toggle.count()){const initial=await hierarchy.filter({visible:true}).count();await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'false');assert.ok(await hierarchy.filter({visible:true}).count()<initial);await toggle.click();assert.equal(await toggle.getAttribute('aria-expanded'),'true');assert.equal(await hierarchy.filter({visible:true}).count(),initial);console.log('PASS ADM_TREE expanded/collapsed scoped department hierarchy')}

  if(capture)await page.screenshot({path:join(capture,'admin-members-1920x847-en.jpg'),type:'jpeg',quality:82});
  // Original public labels and localized aliases open existing routes only.
  for(const query of ['Member','구성원','thanh vien']){
   await search.fill(query);
   const hit=page.locator('#feature-results [data-result-page=employees]');
   await hit.waitFor();await search.press('Escape');
  }
  const visible=page.locator('.employee-table tbody input.member-check:enabled'),head=page.getByRole('checkbox',{name:'Select visible employees',exact:true});
  if(await head.isVisible()&&await visible.count()>0){
   await head.check();assert.equal(await visible.locator('xpath=self::*').evaluateAll(rows=>rows.every(x=>x.checked)),true);
   const employeeSearch=page.getByRole('searchbox',{name:'Search employees'});
   await employeeSearch.fill('worker1 nonexistent employee');
   await page.getByText('No matching employees',{exact:true}).waitFor();
   assert.ok(await page.locator('.batch-selection button').evaluateAll(bs=>bs.every(b=>b.disabled)));
   await employeeSearch.fill('');await head.waitFor();
   assert.equal(await head.isChecked(),false)
  }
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
  await checkAdminRosterScroll(page);
  await page.setViewportSize({width:1000,height:720});
  const box=await page.locator('#console').boundingBox();assert.ok(box.width<=1001);
  await collapse.click();assert.equal(await page.locator('#nav').isVisible(),false);await collapse.click();
 }
 await page.setViewportSize({width:1500,height:900});
 console.log('PASS worker1 admin navigation, search keyboard, breadcrumb, collapse and '+(scoped?'actual project-manager scope':'multilingual desktop viewport'));
}
