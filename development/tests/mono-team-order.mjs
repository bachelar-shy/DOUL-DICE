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
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 await p.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const budget={budget_minor:'100000',currency:'USD',scale:2};
  const candidates=['A','B','C'].map(name=>({...budget,name,person_id:name,eligible:true,billing_minor:'1000',role_name:'QA',role_id:'role'+name}));
  const data={budget,can_write:true,budget_revision:1,rate_as_of:'2026-12-12',candidates,plan:{revision:1,items:candidates.map(c=>({...c,budget_minor:'1000',mode:'minutes',amount:60,planned_minutes:60}))}};
  window.posts=[];
  const api=async(method,url,body)=>{
   if(url.endsWith('/order'))return null;
   if(url.endsWith('/fee-plan'))return {plan:{...budget,services_minor:'100000'},totals:{total_planned_minor:'100000',allocated_minor:'100000',unallocated_minor:'0'},phases:[{id:'p',name:'Design',budget}]};
   if(method==='POST'){window.posts.push(body);data.plan.items=body.items.map(v=>({...candidates.find(c=>c.person_id===v.person_id),...v,budget_minor:'1000',planned_minutes:v.amount}));return {}}
   return data
  };
  await createMasterUI({locale:'en',api,localDate:data.rate_as_of,isValid:()=>true,section:box=>({box}),table:(box,_,items)=>box.append(Object.assign(document.createElement('p'),{textContent:items.map(x=>x[0]).join(',')}))}).feePlan(document.querySelector('main'),{id:'project'});
 });
 await p.locator('.mono-team-toggle').click();
 const edit=()=>p.getByText('Edit team allocation',{exact:true}).click();
 await edit();
 const grip=p.locator('.mono-team-grip'),names=()=>p.locator('.mono-team-row>div strong').allTextContents();
 await grip.first().press('ArrowUp');
 assert.deepEqual(await names(),['A','B','C']);
 await grip.first().press('ArrowDown');
 assert.deepEqual(await names(),['B','A','C']);
 assert.equal(await grip.nth(1).evaluate(e=>e===document.activeElement),true);
 await p.locator('.mono-team-form button[type=button]').last().click();
 await edit();
 assert.deepEqual(await names(),['A','B','C']);
 await p.locator('.mono-team-row input').first().fill('1.5');
 await grip.first().dragTo(grip.last());
 assert.deepEqual(await names(),['B','C','A']);
 assert.equal(await p.locator('.mono-team-row input').last().inputValue(),'1.5');
 assert.equal(await p.evaluate(()=>window.posts.length),0);
 await p.locator('.mono-team-form input[type=text]').fill('Synthetic test');
 await p.locator('.mono-team-form button[type=submit]').click();
 await p.getByText('B,C,A',{exact:true}).waitFor();
 assert.deepEqual(await p.evaluate(()=>window.posts[0].items.map(v=>[v.person_id,v.amount,v.expected_role_id])),[['B',60,'roleB'],['C',60,'roleC'],['A',90,'roleA']]);
 console.log('PASS G08 keyboard boundary focus cancel drag amount role explicit save mocked readback');
}finally{await browser.close()}
