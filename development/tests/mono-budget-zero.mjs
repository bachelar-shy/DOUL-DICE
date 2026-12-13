import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1920,height:847}});
 p.setDefaultTimeout(4000);
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/workspace.css"><style>body{margin:0;font:13px/1.4 sans-serif}#app{height:100vh;display:flex;flex-direction:column}.rail{height:48px;flex:none}#phase2-workspace{flex:1;min-height:0}</style><div id="app"><div class="rail"></div><div id="phase2-workspace" class="dice-execution execution-guided execution-monograph"><div class="mono-area-rail"></div><aside class="execution-sidebar"></aside><div class="execution-main"><header><h2>Budget</h2></header><section><main></main></section></div></div></div>'});
  if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
  if(!['/master-data-ui.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const main=document.querySelector('main'),plan={fee_type:'hybrid',currency:'USD',scale:2,services_minor:'0',direct_minor:'0',consultants_minor:'0',source:'Fixture plan'};
  const data={plan,phases:[{name:'Zero',id:'z',phase_type:'Design',budget:{budget_minor:'0'}},{name:'Unknown',id:'u'}],totals:{total_planned_minor:'0',allocated_minor:'0',unallocated_minor:'0'}};
  window.posts=[];
  window.showBudget=async(write,amount,allowPost=false)=>{
   main.replaceChildren();
   plan.services_minor=amount;data.totals.total_planned_minor=amount;data.totals.unallocated_minor=amount;
   data.can_write=write;
   const api=async(method,url,body)=>{
    if(method!=='GET'){if(!allowPost)throw Error('unexpected write');window.posts.push({method,url,body});return {ok:true}}
    return url.endsWith('/fee-plan')?data:null
   };
   const ui=createMasterUI({locale:'en',api,isValid:()=>true,refresh:()=>{},section:box=>({box,header:box})});
   await ui.feePlan(main,{id:'mock',role:'member'})
  };
  await window.showBudget(false,'0')
 });
 const amounts=()=>p.locator('.mono-budget-amount strong').allTextContents();
 assert.deepEqual(await amounts(),['0.00 USD','—']);
 assert.deepEqual(await p.locator('.mono-budget-amount small').allTextContents(),['—','—']);
 assert.equal(await p.locator('.mono-budget-phase>button').count(),0);
 for(const i of [1,2]){
  await p.locator('.mono-fee-tabs button').nth(i).click();
  assert.deepEqual(await p.locator('.mono-fee-plan-cards strong').allTextContents(),['0.00 USD','0.00 USD'])
 }
 await p.evaluate(()=>window.showBudget(true,'900719925474099301'));
 assert.deepEqual(await p.locator('.mono-budget-amount small').allTextContents(),['0.0%','—']);
 assert.equal(await p.locator('.mono-fee-plan-cards strong').first().textContent(),'9,007,199,254,740,993.01 USD');
 await p.locator('.mono-budget-phase>button').first().click();
 assert.equal(await p.locator('.mono-phase-percent').textContent(),'0.0%');
 await p.locator('.mono-phase-inline-form input').first().press('Escape');
 assert.equal(await p.locator('.mono-phase-inline-form').count(),0);
 assert.deepEqual(await amounts(),['0.00 USD','—']);
 // PRJ-G07: compact 3-column inline editor keeps Cancel/Save above 847px fold, supports linked_phase_id, and stacks responsively.
 await p.evaluate(()=>window.showBudget(true,'100000',true));
 await p.locator('.mono-budget-phase>button').first().click();
 const form=p.locator('.mono-phase-inline-form');
 await form.waitFor();
 const desktop=await p.evaluate(()=>{
  const fields=document.querySelector('.mono-phase-inline-fields');
  const card=document.querySelector('.mono-budget-phase[data-editing=true]').getBoundingClientRect();
  const cancel=document.querySelector('.mono-phase-inline-footer button[type=button]').getBoundingClientRect();
  const save=document.querySelector('.mono-phase-inline-footer button[type=submit]').getBoundingClientRect();
  return {cols:getComputedStyle(fields).gridTemplateColumns.split(' ').length,cardH:Math.round(card.height),cancelBottom:Math.round(cancel.bottom),saveBottom:Math.round(save.bottom),overflow:document.documentElement.scrollWidth>innerWidth};
 });
 assert.equal(desktop.cols,3,JSON.stringify(desktop));
 assert.ok(desktop.cancelBottom<=847&&desktop.saveBottom<=847,JSON.stringify(desktop));
 assert.equal(desktop.overflow,false,JSON.stringify(desktop));
 const linked=form.getByLabel('Linked phase',{exact:true});
 assert.deepEqual(await linked.locator('option').evaluateAll(o=>o.map(x=>x.value)),['','u']);
 await linked.selectOption('u');
 await form.getByRole('radio',{name:'Hourly fee',exact:true}).check();
 await form.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('25000');
 await form.getByLabel('Reason',{exact:true}).fill('Linked phase fixture');
 await form.getByRole('button',{name:'Save',exact:true}).click();
 await form.waitFor({state:'detached'});
 const posts=await p.evaluate(()=>window.posts);
 assert.equal(posts.length,1);
 assert.equal(posts[0].body.value.linked_phase_id,'u');
 assert.equal(posts[0].body.value.fee_type,'hourly');
 assert.equal(posts[0].body.value.budget_minor,'25000');
 // Responsive breakpoints: 2-col at 1050px, 1-col at 700px with zero horizontal overflow.
 await p.locator('.mono-budget-phase>button').first().click();
 await form.waitFor();
 for(const [width,expectedCols] of [[1050,2],[700,1]]){
  await p.setViewportSize({width,height:847});
  const m=await p.evaluate(()=>({cols:getComputedStyle(document.querySelector('.mono-phase-inline-fields')).gridTemplateColumns.split(' ').length,overflow:document.documentElement.scrollWidth>innerWidth}));
  assert.equal(m.cols,expectedCols,JSON.stringify({width,...m}));
  assert.equal(m.overflow,false,JSON.stringify({width,...m}))
 }
 console.log('PASS G05-G07 missing vs zero, zero denominator, exact minor units, read-only, edit preview, compact 3-col above fold, linked phase and responsive stacking');
}finally{await browser.close()}
