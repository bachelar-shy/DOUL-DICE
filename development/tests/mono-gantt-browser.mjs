import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=async file=>readFile(new URL('../apps/web/project-execution/'+file,import.meta.url),'utf8');
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try {
 const page=await browser.newPage({viewport:{width:860,height:650}});
 await page.route('**/*',route=>route.abort());
 await page.setContent('<div class="dice-execution execution-monograph"><main style="width:820px"></main></div>');
 await page.addStyleTag({content:await source('workspace.css')});
 const data=file=>'data:text/javascript;base64,'+Buffer.from(file).toString('base64');
 const js=(await source('rea-workflows.js')).replace("'./monograph-shell.js'",JSON.stringify(data(await source('monograph-shell.js'))));
 await page.evaluate(async moduleUrl=>{
  const {createReaWorkflows}=await import(moduleUrl);
  const state={}, projects=Array.from({length:15},(_,i)=>({id:String(i),code:'P'+String(i).padStart(2,'0'),name:'Demo '+i,role:'manager'}));
  const phase={name:'Cross month',id:'ph',forecast_start:'2026-01-31',forecast_finish:'2026-04-23',state:'active'};
  const api=async (_,url)=>{
   const i=Number(url.split('/')[3]);
   if(url.endsWith('/intake'))return {intake:{color:'#366799'}};
   if(url.endsWith('/summary')){
    if(i===2)throw Error('Restricted');
    return {coverage:{matching_currency:true,phases:1,budgeted:1},totals:{budget_minor:'100000',logged_value_minor:i===1?'100001':'0'},phases:[{id:'ph',approved_minutes:120,fee_used_percent:45}]};
   }
   if(url.endsWith('/preview')&&i===4)return {snapshot:{phases:[],nodes:[{kind:'milestone',name:'Final review',forecast_finish:'2031-03-31'}]}};
   if(url.endsWith('/preview')&&i>3)return {snapshot:{phases:[],nodes:[]}};
   if(url.endsWith('/preview'))return {snapshot:{phases:i>2?[]:[phase,{...phase,name:'Overlapping',id:'other'}],nodes:[{kind:'milestone',name:'Review',forecast_finish:'2026-04-22'}]}};
   return {milestones:{},deliverables:{}};
  };
  window.reopen=async()=>{
   const parent=document.querySelector('main'),prior=state.portfolioReturn;
   // Match the explicit workspace back-to-portfolio contract without weakening focus/scroll assertions.
   if(prior){delete state.portfolioReturn;state.portfolioView=prior.view;state.portfolioSelection=prior}
   parent.replaceChildren();
   await createReaWorkflows({api,state,shellNavigation:true,enableManagement:true,enableIntake:true,locale:'en',localDate:'2026-02-03',getProjects:()=>projects,isValid:()=>true,openProject:id=>window.opened=id}).portfolio(parent,prior,()=>{})
  };await reopen();
 },data(js));
 const rows=page.locator('.mono-gantt-row');
 const byId=i=>page.locator('[data-project-id="'+i+'"]');
 const row=i=>rows.filter({has:byId(i)});
 const scale=page.getByLabel('Time scale',{exact:true});
 assert.equal(await rows.count(),15);
 assert.equal(await row(0).locator('.mono-fee-ring').textContent(),'0%');
 assert.equal(await row(2).locator('.mono-fee-ring').getAttribute('data-known'),'false');
 assert.equal(await row(2).locator('.mono-gantt-money').count(),0);
 assert.equal(await row(3).locator('.mono-empty-track').count(),1);
 assert.equal(await page.locator('.mono-date-band').count(),42);
 await scale.selectOption('week');
 assert.equal(await page.locator('.mono-date-band').count(),12);
 await scale.selectOption('day');
 await page.getByRole('button',{name:'Today',exact:true}).click();
 assert.equal(await page.locator('.mono-current').count(),1);
 const wrap=page.locator('.mono-gantt-wrap');
 const first=await row(0).locator('.mono-project-label').boundingBox();
 await wrap.evaluate(e=>{e.scrollLeft=120;e.scrollTop=100});
 const second=await row(0).locator('.mono-project-label').boundingBox();
 assert.equal(first.x,second.x);assert.ok(first.y>second.y);
 const fit=page.getByRole('button',{name:'Fit schedule',exact:true});
 await fit.click();
 assert.equal(await row(4).locator('.mono-milestone').count(),1);
 assert.equal(await row(4).locator('.mono-empty-track').count(),0);
 assert.ok(await page.locator('.mono-date-band').count()<=24);
 const search=page.getByLabel('Search projects',{exact:true});
 await search.fill('P00');
 await fit.click();
 assert.equal(await scale.inputValue(),'month','12 Monday-based weeks exclude the last dates');
 await search.fill('');
 assert.equal(await row(1).locator('.mono-project-label').getAttribute('aria-description'),'Approved time value / budget >100%');
 const bars=row(0).locator('.mono-phase-bar');
 assert.equal(await bars.count(),2);
 assert.notEqual((await bars.nth(0).boundingBox()).y,(await bars.nth(1).boundingBox()).y);
 assert.equal(await row(0).locator('.mono-milestone').count(),1,'Fit must cover the last phase and milestone dates');
 assert.equal(await row(1).locator('.mono-fee-ring').textContent(),'>100%');
 assert.match(await bars.nth(0).getAttribute('title'),/45%/);
 assert.match(await bars.nth(0).getAttribute('title'),/2:00/);
 assert.doesNotMatch(await row(2).locator('.mono-phase-bar').first().getAttribute('title'),/45%|2:00/);
 await search.fill('P04');await fit.click();
 assert.equal(await scale.inputValue(),'week');
 assert.equal(await row(4).locator('.mono-milestone').count(),1);
 await search.fill('never-matches');assert.equal(await rows.count(),0);
 await search.fill('P02');assert.equal(await rows.count(),1);
 await byId(2).click();assert.equal(await page.evaluate(()=>window.opened),'2');
 await page.evaluate(()=>reopen());
 assert.equal(await page.evaluate(()=>document.activeElement?.dataset.projectId),'2');
 assert.equal(await search.inputValue(),'P02');
 await search.fill('');
 for(const width of [720,1000,1920]){
  await page.setViewportSize({width,height:660});
  const target=byId(8);
  await target.focus();await target.scrollIntoViewIfNeeded();
  const pos=await wrap.evaluate(e=>{e.scrollLeft=110;return [e.scrollTop,e.scrollLeft]});
  await target.press('Enter');assert.equal(await page.evaluate(()=>window.opened),'8');
  await page.evaluate(()=>reopen());
  assert.equal(await page.evaluate(()=>document.activeElement.dataset.projectId),'8');
  assert.deepEqual(await wrap.evaluate(e=>[e.scrollTop,e.scrollLeft]),pos);
  await page.keyboard.press('Tab');assert.notEqual(await page.evaluate(()=>document.activeElement.dataset.projectId),'8');
 }
 console.log('PASS G01 keyboard return to selected project, filter and scroll restoration at 720, 1000, 1920');
 console.log('PASS synthetic Gantt navigation, rings, permissions, scrolling, phase lanes, fit, tooltip, search');
}finally{await browser.close()}
