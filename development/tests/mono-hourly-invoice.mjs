import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1180,height:810}});
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.setDefaultTimeout(3500);
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!['/master-data-ui.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 await p.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const budget={budget_minor:'100000',currency:'USD',scale:2};
  const lines=['Ada','Ben'].map(name=>({name,role:'QA',rate_date:'2026-12-01',rate_minor:'1000',minutes:30,amount_minor:'500'}));
  const snapshot={month:'2026-12',currency:'USD',scale:2,minutes:60,excluded_minutes:0,unresolved_minutes:0,lines,total_minor:'1000'};
  window.posts=[];window.revoked=false;window.teamOrder=null;
  const api=async(method,url,body,opts)=>{
   if(url.endsWith('/order'))return null;
   if(url.endsWith('/fee-plan'))return {plan:{...budget,services_minor:'100000'},totals:{total_planned_minor:'100000',allocated_minor:'100000',unallocated_minor:'0'},phases:[{id:'p',name:'Design',budget,fee_type:'hourly'}]};
   if(url.includes('/team-order/')){window.teamOrder=body;return {}}
   if(url.includes('/team-plan/'))return {budget,can_write:true,budget_revision:1,candidates:[],plan:{rate_as_of:'2026-01-01',revision:2,items:lines.map(r=>({...budget,...r,person_id:r.name,mode:'minutes',amount:60,budget_minor:'1000',role_name:r.role,billing_minor:r.rate_minor,planned_minutes:60}))}};
   if(!url.includes('/hourly-invoice/p'))throw Error('wrong invoice path');
   if(window.revoked)throw Object.assign(Error('revoked'),{status:403});
   if(method==='POST'){window.posts.push({body,opts});return {revision:2,snapshot}}
   if(url.includes('revision=1'))return {revision:1,snapshot:{...snapshot,lines:[...lines].reverse()}};
   if(url.includes('2026-11'))return {snapshot:{...snapshot,month:'2026-11',unresolved_minutes:30,total_minor:null},can_save:false,revision:0};
   return {snapshot,revision:1,can_save:true,preview_hash:'a'.repeat(64)}
  };
  const root=document.querySelector('main');
  await createMasterUI({locale:'en',api,localDate:'2026-12-12',isValid:()=>true,openDialog:d=>{root.append(d);d.showModal()},closeDialog:()=>root.querySelector('dialog').remove(),refresh:()=>root.replaceChildren(),section:box=>({box}),table:(box,_,items)=>box.append(Object.assign(document.createElement('p'),{textContent:items.map(x=>x[0]).join(',')}))}).feePlan(root,{id:'project'});
 });
 await p.locator('.mono-team-toggle').click();
 await p.getByText(/Reorder only/).click();
 const team=p.locator('.mono-team-form');
 await team.locator('.mono-team-grip').first().press('ArrowDown');
 assert.equal(await team.locator('.mono-team-row input:disabled').count(),2);
 assert.equal(await team.locator('.mono-team-row select:disabled').count(),2);
 await team.locator('input[type=text]').fill('Keep original rate');
 await team.locator('button[type=submit]').click();
 await p.getByText('Hourly invoice draft',{exact:true}).click();
 assert.deepEqual(await p.evaluate(()=>window.teamOrder),{order:['Ben','Ada'],expected_revision:2,expected_budget_revision:1,reason:'Keep original rate'});
 const dialog=p.locator('dialog'),save=dialog.getByText('Save review copy'),month=dialog.locator('input[type=month]');
 await dialog.getByText('Ada,Ben',{exact:true}).waitFor();
 await save.click();
 await dialog.getByText('Saved copy #2').waitFor();
 assert.equal(await save.isVisible(),false);
 const posts=await p.evaluate(()=>window.posts);assert.equal(posts.length,1);assert.deepEqual(posts[0].body,{month:'2026-12',preview_hash:'a'.repeat(64)});assert.match(posts[0].opts.idempotencyKey,/^[a-f0-9-]{36}$/);
 await dialog.locator('input[type=number]').fill('1');
 await dialog.getByText('Open saved copy').click();await dialog.getByText('Ben,Ada',{exact:true}).waitFor();
 await month.fill('2026-11');assert.equal(await dialog.getByText('Ben,Ada').count(),0);
 await dialog.getByText('Preview').click();await dialog.getByText(/Check classification/).waitFor();assert.equal(await save.isVisible(),false);
 await p.evaluate(()=>{window.revoked=true});await dialog.getByText('Preview').click();
 await dialog.waitFor({state:'detached'});assert.equal(await p.locator('main').innerText(),'');assert.deepEqual(errors,[]);
 console.log('PASS G08 hourly invoice UI ordering, immutable snapshot request, history, reset, unresolved and permission clearing');
}finally{await browser.close()}
