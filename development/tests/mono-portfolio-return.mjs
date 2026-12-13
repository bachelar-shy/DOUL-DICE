import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1320,height:720}});
 p.setDefaultTimeout(5000);
 const errors=[];
 p.on('pageerror',error=>errors.push(error.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  const body=await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8');
  return route.fulfill({contentType:'text/javascript',body})
 });
 await p.goto('http://127.0.0.1/');
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 await p.addStyleTag({content:'body{margin:0}main{height:100dvh}'});
 await p.evaluate(async()=>{
  const {mountExecutionWorkspace}=await import('/workspace.js');
  const active=Array.from({length:16},(_,i)=>{
   const id=String(i+1).padStart(2,'0');
   return {id,code:'P'+id,name:'Studio '+id,role:'member'}
  });
  const archive=['a','b'].map(id=>({id,code:'A'+id.toUpperCase(),name:'Archive '+id,role:'member',archived_at:'2026-01-01'}));
  window.projects=[...active,...archive];
  window.activeSeed=active;
  window.previewMode={};
  window.deferredPreviews={};
  window.financeReads=[];
  window.mount=actorId=>{
   window.app?.dispose();
   const api=async(method,url)=>{
    if(method!=='GET')throw Error('Unexpected write');
    if(url==='/api/projects')return {projects:actorId==='one'?window.projects:[active[0]]};
    if(url.endsWith('/baselines/preview')){
     const id=/\/projects\/([^/]+)\/execution\/baselines\/preview$/.exec(url)?.[1];
     const mode=id&&window.previewMode[id];
     if(mode==='denied')throw Object.assign(Error('Forbidden'),{status:403});
     if(mode==='transient')throw Object.assign(Error('Service unavailable'),{status:503});
     if(mode==='defer')return await new Promise((resolve,reject)=>{window.deferredPreviews[id]={resolve,reject}});
     return {snapshot:{phases:[],nodes:['Design','Delivery'].map(name=>({id:name,kind:'milestone',name,state:'planned'}))}}
    }
    if(url.endsWith('/management/summary')){
     window.financeReads.push({actorId,url});
     return {basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'84000',logged_value_minor:'21000'},phases:[],contracts:[]}
    }
    if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},deliverables:{},milestones:{}};
    if(url.endsWith('/profile'))return {profile:{}};
    if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[{object_id:'t1',title:'Task one',status:'open'},{object_id:'t2',title:'Task two',status:'open'}]}}};
    return {items:[]}
   };
   window.app=mountExecutionWorkspace(document.querySelector('main'),{api,actorId,localDate:'2026-12-12',guidedWorkspace:true,enableManagement:true})
  };
  window.mount('one')
 });
 const listView=view=>p.locator(`[data-portfolio-view="${view}"]`);
 const row=id=>p.locator(`.mono-project-label[data-project-id="${id}"]`);
 const current=p.locator('.mono-project-output [aria-current=true]');
 const search=p.getByRole('searchbox');
 const sort=p.getByRole('combobox',{name:'Sort by',exact:true});
 const chooser=p.locator('.execution-main>header select');
 const back=p.getByRole('button',{name:'Back to projects',exact:true});
 const wrap=p.locator('.mono-gantt-wrap');
 const assertFocus=async locator=>{
  const handle=await locator.elementHandle();
  await p.waitForFunction(node=>document.activeElement===node,handle);
  await handle.dispose()
 };
 const open=async (from,id)=>{
  await from.evaluate(node=>node.focus({preventScroll:true}));
  await p.keyboard.press('Enter');
  await back.waitFor();
  assert.equal(await chooser.inputValue(),id)
 };
 const returnTo=async view=>{
  await back.press('Enter');
  assert.equal(await listView(view).getAttribute('aria-pressed'),'true')
 };
 const assertSelected=async id=>{
  await assertFocus(row(id));
  assert.equal(await current.count(),1);
  assert.equal(await current.getAttribute('data-project-id'),id)
 };
 const assertBelowStickyHeader=async id=>{
  assert.ok(await row(id).evaluate(node=>{
   const r=node.getBoundingClientRect();
   const wrapper=node.closest('.mono-gantt-wrap').getBoundingClientRect();
   const head=node.closest('.mono-gantt-wrap').querySelector('.mono-gantt-head').getBoundingClientRect();
   return r.top>=head.bottom-1&&r.bottom<=innerHeight+1&&r.bottom<=wrapper.bottom+1
  }));
 };

 await row('09').waitFor();
 assert.equal(await row('a').count(),0);
 await search.fill('Studio');
 await sort.selectOption('codeDesc');
 const before=await row('09').evaluate(node=>{
  const scroller=node.closest('.mono-gantt-wrap');
  const sticky=scroller.querySelector('.mono-gantt-head');
  scroller.scrollTop+=node.getBoundingClientRect().top-sticky.getBoundingClientRect().bottom-30;
  scroller.scrollLeft=80;
  return [scroller.scrollTop,scroller.scrollLeft]
 });
 assert.ok(before.every(offset=>offset>0));
 await open(row('09'),'09');
 await assertFocus(back);
 await returnTo('gantt');
 await assertSelected('09');
 assert.deepEqual(await wrap.evaluate(x=>[x.scrollTop,x.scrollLeft]),before);
 assert.equal(await sort.inputValue(),'codeDesc');
 assert.equal(await search.inputValue(),'Studio');

 await p.setViewportSize({width:520,height:600});
 // Compact 520x600 sticky-header gantt scroll/focus on direct return and after chooser switch (downward and upward).
 const compactBefore=await row('09').evaluate(node=>{
  const scroller=node.closest('.mono-gantt-wrap');
  const sticky=scroller.querySelector('.mono-gantt-head');
  scroller.scrollTop+=node.getBoundingClientRect().top-sticky.getBoundingClientRect().bottom-30;
  scroller.scrollLeft=80;
  return [scroller.scrollTop,scroller.scrollLeft]
 });
 assert.ok(compactBefore.every(offset=>offset>0));
 await open(row('09'),'09');
 await returnTo('gantt');
 await assertSelected('09');
 assert.deepEqual(await wrap.evaluate(x=>[x.scrollTop,x.scrollLeft]),compactBefore);
 await assertBelowStickyHeader('09');
 await open(row('09'),'09');
 await chooser.selectOption('01');
 await returnTo('gantt');
 await assertSelected('01');
 await assertBelowStickyHeader('01');
 await open(row('01'),'01');
 await chooser.selectOption('16');
 await returnTo('gantt');
 await assertSelected('16');
 await assertBelowStickyHeader('16');

 // Zero-result gantt search after sole matching project is revoked and list refreshed.
 await search.fill('Studio 09');
 await row('09').waitFor();
 assert.equal(await row('01').count(),0);
 await open(row('09'),'09');
 await search.waitFor({state:'detached'});
 await p.evaluate(()=>window.projects=window.projects.filter(project=>project.id!=='09'));
 await p.getByRole('button',{name:'Refresh',exact:true}).click();
 await chooser.locator('option[value="09"]').waitFor({state:'detached'});
 await returnTo('gantt');
 await search.waitFor({state:'visible'});
 await assertFocus(search);
 assert.equal(await search.inputValue(),'Studio 09');
 assert.equal(await current.count(),0);
 assert.equal(await row('09').count(),0);
 await p.evaluate(()=>window.projects=[...window.activeSeed,...window.projects.filter(project=>project.archived_at)]);
 await search.fill('Studio');
 await p.getByRole('button',{name:'Refresh',exact:true}).click();
 await row('09').waitFor();

 // Return after /baselines/preview explicit 403 without list refresh vs transient 503.
 await open(row('09'),'09');
 await p.evaluate(()=>{window.previewMode['09']='denied';window.financeReads=[]});
 await returnTo('gantt');
 await row('01').waitFor();
 assert.equal(await row('09').count(),0);
 await assertFocus(search);
 assert.equal(await current.count(),0);
 assert.equal(await p.evaluate(()=>window.financeReads.some(x=>x.url.includes('/projects/09/'))),false);
 await p.evaluate(()=>{window.previewMode={}});
 await listView('gantt').click();
 await row('09').waitFor();
 await open(row('09'),'09');
 await p.evaluate(()=>{window.previewMode['09']='transient';window.financeReads=[]});
 await returnTo('gantt');
 await assertSelected('09');
 await p.getByText('Some authorized records could not be retrieved.',{exact:true}).waitFor();
 assert.equal(await p.evaluate(()=>window.financeReads.some(x=>x.url.includes('/projects/09/'))),false);
 await p.evaluate(()=>{window.previewMode={}});

 await search.fill('Archive');
 await listView('archive').click();
 await row('a').waitFor();
 assert.equal(await row('09').count(),0);
 await open(row('a'),'a');
 await chooser.selectOption('b');
 await returnTo('archive');
 await assertSelected('b');
 assert.equal(await search.inputValue(),'Archive');
 assert.equal(await sort.inputValue(),'codeDesc');
 await assertBelowStickyHeader('b');

 await search.fill('Archive b');
 await open(row('b'),'b');
 await chooser.selectOption('a');
 await returnTo('archive');
 await assertFocus(search);
 assert.equal(await current.count(),0);
 assert.equal(await search.inputValue(),'Archive b');
 assert.equal(await row('a').count(),0);

 await search.fill('Archive');
 await open(row('b'),'b');
 await search.waitFor({state:'detached'});
 await p.evaluate(()=>window.projects=window.projects.filter(project=>project.id!=='b'));
 await p.getByRole('button',{name:'Refresh',exact:true}).click();
 await chooser.locator('option[value=b]').waitFor({state:'detached'});
 await returnTo('archive');
 await assertFocus(search);
 assert.equal(await current.count(),0);
 assert.equal(await row('b').count(),0);

 await listView('milestones').click();
 await search.fill('Studio 01');
 const milestone=p.getByRole('row').filter({hasText:'Delivery'}).getByRole('button');
 await milestone.waitFor();
 await open(milestone,'01');
 await returnTo('milestones');
 await assertFocus(milestone);
 assert.equal(await milestone.getAttribute('aria-current'),'true');

 await listView('tasks').click();
 await search.fill('Studio 01');
 const secondTask=p.getByRole('row').filter({hasText:'Task two'}).getByRole('button');
 await secondTask.waitFor();
 await open(secondTask,'01');
 await returnTo('tasks');
 await assertFocus(secondTask);
 assert.equal(await secondTask.getAttribute('aria-current'),'true');
 assert.equal(await current.count(),1);

 // Per-user roundtrip and deferred old return resolving after dispose/remount.
 await listView('gantt').click();
 await search.fill('Studio 09');
 await row('09').waitFor();
 await open(row('09'),'09');
 await p.evaluate(()=>{window.previewMode['09']='defer';window.deferredPreviews={};window.financeReads=[]});
 await back.press('Enter');
 await p.waitForFunction(()=>Boolean(window.deferredPreviews['09']));
 await p.evaluate(()=>{window.previewMode={};window.mount('two')});
 await row('01').waitFor();
 assert.equal(await sort.inputValue(),'az');
 assert.equal(await search.inputValue(),'');
 assert.equal(await current.count(),0);
 assert.equal(await row('09').count(),0);
 assert.equal(await listView('gantt').getAttribute('aria-pressed'),'true');
 await sort.selectOption('za');
 await search.fill('Studio 01');
 await row('01').evaluate(node=>node.focus({preventScroll:true}));
 await p.evaluate(async()=>{
  window.deferredPreviews['09'].resolve({snapshot:{phases:[],nodes:[]}});
  await new Promise(resolve=>setTimeout(resolve,20))
 });
 assert.equal(await p.evaluate(()=>window.financeReads.some(x=>x.actorId==='one'&&x.url.includes('/projects/09/'))),false);
 assert.equal(await row('09').count(),0);
 assert.equal(await sort.inputValue(),'za');
 assert.equal(await search.inputValue(),'Studio 01');
 await assertFocus(row('01'));
 await p.evaluate(()=>window.mount('one'));
 await row('09').waitFor();
 assert.equal(await sort.inputValue(),'codeDesc');
 assert.equal(await search.inputValue(),'');
 assert.equal(await current.count(),0);
 assert.equal(await listView('gantt').getAttribute('aria-pressed'),'true');
 assert.deepEqual(errors,[]);
 console.log('PASS G01 mounted return, active and archive, scroll and focus, chooser switch, filtered and revoked fallback, 403 denial vs transient, milestones, compact viewport, per-user roundtrip and deferred remount isolation');
}finally{await browser.close()}
