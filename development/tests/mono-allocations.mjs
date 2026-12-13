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
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!['/master-data-ui.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 const errors=[];p.on('pageerror',e=>errors.push(e.message));
 await p.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const main=document.querySelector('main');
  const plan={revision:1,source:'Fixture',fee_type:'fixed',currency:'VND',scale:0,services_minor:'0',consultants_minor:'500',direct_minor:'120',allocations:[]};
  window.writes=[];
  const api=async(method,url,body)=>{
   if(!url.endsWith('/fee-plan'))return null;
   if(method==='POST'){
    if(body.expected_revision!==plan.revision)throw Error('Stale');
    window.writes.push(body);Object.assign(plan,body.value);plan.revision++;return plan
   }
   const allocation_totals={};
   for(const kind of ['consultants','direct']){
    const allocated=plan.allocations.filter(r=>r.kind===kind).reduce((a,r)=>a+Math.round(Number(r.net_minor)*(1+r.markup_bps/10000)),0);
    allocation_totals[kind]={allocated_minor:String(allocated),unallocated_minor:String(Number(plan[kind+'_minor'])-allocated)};
   }
   return {plan,allocation_totals,consultants:[{party_id:'acme',code:'A',display_name:'Firm A'}],phases:[{id:'d',name:'Design'}],totals:{total_planned_minor:'620',allocated_minor:'0',unallocated_minor:'0'},can_write:window.write}
  };
  window.draw=async(write=true,locale='en')=>{
   window.write=write;main.replaceChildren();
   const ui=createMasterUI({locale,api,isValid:()=>true,section:box=>({box,header:box}),table:(box,headers,rows)=>{const text=document.createElement('pre');text.textContent=JSON.stringify(rows);box.append(text)},openDialog:d=>{document.body.append(d);d.showModal()},closeDialog:()=>document.querySelector('dialog').remove(),refresh:()=>window.draw()});
   await ui.feePlan(main,{id:'p',role:'manager'})
  };
  await window.draw()
 });
 const tab=i=>p.locator('.mono-fee-tabs button').nth(i).click(),btn=name=>p.getByRole('button',{name,exact:true}),edit=()=>btn('Edit allocations').click();
 const row=i=>p.locator('.mono-allocation-row').nth(i);
 await tab(1);await edit();
 await row(0).getByLabel('Consultant').selectOption('acme');
 await row(0).getByLabel('Phase').selectOption('d');
 await row(0).getByLabel('Base').fill('400');
 await row(0).getByLabel('Markup').fill('12.50');
 assert.equal(await row(0).locator('output').textContent(),'With markup 450 VND');
 await p.getByLabel('Reason').fill('Budget');await btn('Save').click();
 await tab(1);assert.match(await p.locator('main').innerText(),/Unallocated 50 VND/);
 await tab(2);await edit();
 await row(0).getByLabel('Item').fill('Taxi');await row(0).getByLabel('Base').fill('100');await row(0).getByLabel('Markup').fill('10');
 await btn('Add line').click();
 await row(1).getByLabel('Item').fill('Print');await row(1).getByLabel('Base').fill('11');
 await p.getByLabel('Reason').fill('Expense');await btn('Save').click();
 assert.match(await p.locator('dialog').innerText(),/Over budget 1 VND/);
 assert.equal(await p.evaluate(()=>window.writes.length),1);
 await row(1).getByLabel('Base').fill('10');await btn('Save').click();
 await tab(2);assert.match(await p.locator('main').innerText(),/Unallocated 0 VND/);
 const saved=await p.evaluate(()=>window.writes[1].value.allocations);
 assert.equal(saved.length,3);assert.equal(saved[0].party_id,'acme');assert.equal(saved[0].phase_id,'d');assert.equal(saved[0].markup_bps,1250);
 await edit();await row(0).getByRole('button').click();await p.keyboard.press('Escape');
 assert.equal(await p.evaluate(()=>window.writes.length),2);
 await p.evaluate(()=>window.draw(false));await tab(2);assert.equal(await btn('Edit allocations').count(),0);
 for(const [locale,label] of [['ko','세부 배분 수정'],['vi','Sửa phân bổ']]){
  await p.evaluate(locale=>window.draw(true,locale),locale);await tab(2);await btn(label).click();assert.equal(await p.locator('.mono-allocation-row').count(),2);await p.keyboard.press('Escape')
 }
 assert.deepEqual(errors,[]);
 console.log('PASS G05–07 fee tabs, consultant/phase, direct rows, live markup and overrun block, save/reload, Escape, read-only and 3 locales (mock API)');
}finally{await browser.close()}
