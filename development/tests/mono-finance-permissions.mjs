import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const page=await browser.newPage();
 page.setDefaultTimeout(5000);
 const errors=[];
 page.on('pageerror',error=>errors.push(error.message));
 await page.route('**/*',async route=>{
  const url=new URL(route.request().url());
  if(url.origin!=='http://127.0.0.1')return route.abort();
  if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(url.pathname))return route.abort();
  const body=await readFile(new URL('../apps/web/project-execution'+url.pathname,import.meta.url),'utf8');
  return route.fulfill({contentType:'text/javascript',body})
 });
 await page.goto('http://127.0.0.1/');
 await page.evaluate(async()=>{
  const {mountExecutionWorkspace}=await import('/workspace.js');
  const projects=['A','B'].map(id=>({id,code:id,name:'Studio '+id,role:'manager'}));
  const state=window.fixture={grant:'writer',checks:0,expenses:0,downloads:[],unexpected:[]};
  state.focus=()=>window.dispatchEvent(new Event('focus'));
  // Drain the promise continuations for the synchronous fixture responses.
  state.settle=()=>new Promise(resolve=>setTimeout(resolve,0));
  HTMLAnchorElement.prototype.click=function(){state.downloads.push(this.download)};
  const api=async(method,url)=>{
   const project=projects.find(p=>url.startsWith('/api/projects/'+p.id+'/'));
   if(method==='GET'){
    if(url==='/api/projects')return {projects};
    if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},plan_nodes:{},deliverables:{},milestones:{},issues:{}};
    if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
    if(url.includes('/setup?'))return {can_apply:false};
    if(url.endsWith('/phases/order'))return {phase_ids:[]};
    if(url.endsWith('/profile'))return {profile:{location_label:'Studio location '+project.id}};
    if(url.endsWith('/people'))return {items:[{id:'staff'}]};
    if(url.includes('/overview?'))return {project,sections:{tasks:{available:true,items:[{title:'Keep this task',status:'open'}]}}};
    const can_write=state.grant==='writer';
    if(url.endsWith('/management/finance-access')){
     state.checks++;
     if(state.holdCheck){
      state.holdCheck=false;
      await new Promise(resolve=>state.finishCheck=resolve);
      return {can_write}
     }
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     return {can_write}
    }
    if(url.endsWith('/management/summary')){
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     return {
      can_write,basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},
      totals:{budget_minor:'84000',logged_value_minor:'21000'},phases:[],
      contracts:[{contract_code:'Restricted '+project.id,direction:'receivable',currency:'VND',amount_scale:0,amount_minor:'84000'}]
     }
    }
    if(url.endsWith('/management/budget')){
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     return {can_write,items:[]}
    }
    if(url.includes('/management/performance')){
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     return {points:[],phases:[]}
    }
    if(url.includes('/contract-drafts')){
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     return {can_write,items:[{id:'d1',contract_code:'LEAD-020-IN',counterparty_label:'Client',direction:'receivable',version:{amount_minor:'84000',currency:'VND',amount_scale:0,tax_basis:'net',revision:1}}]}
    }
    if(url.endsWith('/management/expense')){
     if(state.grant==='none')throw Object.assign(Error('Forbidden'),{status:403});
     state.expenses++;return {can_write,items:[]}
    }
    if(url.endsWith('/management/export')){
     await new Promise(resolve=>state.finishExport=resolve);
     return {csv:'private ledger'}
    }
   }
   state.unexpected.push([method,url]);throw Error('Unexpected fixture request')
  };
  state.app=mountExecutionWorkspace(document.querySelector('main'),{api,actorId:'manager',localDate:'2026-12-12',
   guidedWorkspace:true,enableManagement:true,enableFinanceDrafts:true,initialProject:{id:'A',registered:true}})
 });
 const button=name=>page.getByRole('button',{name,exact:true});
 const nav=name=>page.locator('nav').getByRole('button',{name,exact:true});
 const panel=page.locator('.execution-main>section');
 const check=grant=>page.evaluate(async grant=>{
  const s=window.fixture;s.grant=grant;s.focus();await s.settle();return [s.checks,s.expenses]
 },grant);
 await nav('Financials').click();
 await button('Add').click();
 const dialog=page.locator('dialog[open]');
 await dialog.getByLabel('Description').fill('Unsubmitted');
 assert.deepEqual(await check('writer'),[1,1]);
 assert.equal(await dialog.getByLabel('Description').inputValue(),'Unsubmitted');
 assert.deepEqual(await check('reader'),[2,2]);
 assert.equal(await dialog.count(),0);
 assert.equal(await button('Add').count(),0);
 assert.match(await panel.innerText(),/Restricted A/);
 const download=button('Download review CSV');
 const readerAction=await download.elementHandle();
 assert.deepEqual(await check('reader'),[3,2]);
 assert.ok(await readerAction.evaluate(node=>node.isConnected));

 // Finish the export before a pending check resolves. A focus/visibility burst
 // while that stale success is pending should cause just one more check.
 await download.click();
 const checks=await page.evaluate(async()=>{
  const s=window.fixture,start=s.checks;
  s.holdCheck=true;s.focus();s.grant='none';
  document.dispatchEvent(new Event('visibilitychange'));s.focus();
  s.finishExport();await s.settle();
  const pending=s.checks-start;
  s.finishCheck();await s.settle();
  return [pending,s.checks-start]
 });
 assert.deepEqual(checks,[1,2]);
 assert.deepEqual(await page.evaluate(()=>window.fixture.downloads),[]);
 assert.doesNotMatch(await panel.innerText(),/Restricted A|84,000/);
 assert.equal(await download.count(),0);

 await page.evaluate(()=>window.fixture.grant='reader');
 await nav('Overview').click();
 const budget=page.locator('[data-overview-card="budget"]');
 assert.match(await budget.innerText(),/84,000 VND/);
 assert.match(await budget.innerText(),/21,000 VND/);
 assert.equal(await budget.locator('.mono-fee-ring').innerText(),'25%');
 const task=await page.getByText('Keep this task',{exact:true}).elementHandle();
 await check('none');
 assert.doesNotMatch(await panel.innerText(),/84,000|21,000|25%/);
 assert.equal(await panel.locator('.mono-fee-ring').count(),0);
 assert.match(await panel.innerText(),/Studio location A/);
 assert.ok(await task.evaluate(node=>node.isConnected));

 // An export reauthorized for project A must not arrive in project B.
 await page.evaluate(()=>{window.fixture.grant='reader';window.fixture.finishExport=null});
 await nav('Financials').click();
 await download.click();
 await page.locator('.execution-main>header select').selectOption('B');
 await page.evaluate(async()=>{window.fixture.finishExport();await window.fixture.settle()});
 assert.match(await panel.innerText(),/Studio location B/);
 assert.deepEqual(await page.evaluate(()=>window.fixture.downloads),[]);

 // Contract drafts revocation keeps the generic unavailable/review notice while Budget, Profit, and Financials keep the finance grant notice.
 await page.locator('.execution-more-menu summary').click();
 await button('Contract drafts').click();
 await panel.getByText('LEAD-020-IN',{exact:true}).waitFor();
 await check('none');
 await panel.getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('LEAD-020-IN',{exact:true}).count(),0);
 assert.equal(await panel.getByText('Project-specific financial grant required.',{exact:true}).count(),0);
 await nav('Overview').click();
 await page.locator('.execution-more-menu summary').click();
 await button('Contract drafts').click();
 await panel.getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();
 assert.equal(await panel.getByText('LEAD-020-IN',{exact:true}).count(),0);
 assert.equal(await panel.getByText('Project-specific financial grant required.',{exact:true}).count(),0);
 for(const view of ['Budget','Profit estimates','Financials']){
  await nav(view).click();
  await panel.getByText('Project-specific financial grant required.',{exact:true}).waitFor();
  assert.equal(await panel.getByText('Unavailable or changed. Refresh and review.',{exact:true}).count(),0);
  assert.equal(await panel.locator('.mono-management-cards').count(),0)
 }

 assert.deepEqual(await page.evaluate(()=>window.fixture.unexpected),[]);
 await page.evaluate(()=>window.fixture.app.dispose());
 assert.deepEqual(errors,[]);
 console.log('PASS mounted finance downgrade, reader continuity, queued recheck, dashboard revocation and export races')
}finally{await browser.close()}
