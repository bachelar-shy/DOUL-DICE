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
  if(!['/rea-workflows.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const main=document.querySelector('main'),state={},project={id:'pr',code:'DEMO',name:'Office'};
  window.posts=[];window.records=[];window.valid=true;
  const api=async(method,path,data)=>{
   if(method!=='GET'){window.posts.push(data);return {}}
   if(path.includes('phases/order'))return null;
   return {items:path.includes('work-records')?window.records:[{id:'ph',name:'Design',state:'active'}]}
  };
  const ctx=createReaWorkflows({api,actorId:'me',locale:'en',localDate:'2026-12-12',getProjects:()=>[project],state,
   isValid:()=>window.valid,openDialog:d=>{document.body.append(d);d.showModal()},closeDialog:()=>document.querySelector('dialog')?.remove(),refresh:()=>{}});
  window.showWeek=async()=>{main.replaceChildren();await ctx.timesheet(main)};
  window.entry={id:'r',revision:3,kind:'actual',person_id:'me',phase_id:'ph',minutes:90,note:'',work_date:'2026-12-07',state:'returned'};
  await window.showWeek()
 });
 const submit=p.locator('.mono-timesheet-bar .rea-primary');
 assert(await submit.isDisabled());
 await p.evaluate(()=>{window.records=[window.entry,{...window.entry,id:'other',phase_id:'missing'}];return window.showWeek()});
 assert(await submit.isDisabled());
 await p.evaluate(()=>{window.records=[window.entry,{...window.entry,id:'ok',state:'approved',work_date:'2026-12-08'},{...window.entry,id:'someone',person_id:'someone'}];return window.showWeek()});
 await submit.click();
 assert.match(await p.locator('.mono-week-submit-summary').innerText(),/Office · 1:30/);
 await p.keyboard.press('Escape');
 await p.locator('.rea-hour-cell[data-state=returned]').click();
 await p.locator('.rea-entry button').first().click();
 const duration=p.locator('input[inputmode=decimal]');
 await duration.fill('2.5');
 p.once('dialog',d=>d.dismiss());
 await p.keyboard.press('Escape');
 assert.equal(await duration.inputValue(),'2.5');
 assert.equal(await p.evaluate(()=>window.posts.length),0);
 await p.locator('dialog button[type=submit]').click();
 const revised=await p.evaluate(()=>window.posts[0]);
 assert.equal(revised.minutes,150);assert.equal(revised.state,'draft');assert.equal(revised.expected_revision,3);
 await submit.click();await p.locator('dialog button[type=submit]').click();
 assert.deepEqual(await p.evaluate(()=>window.posts.map(x=>x.state)),['draft','submitted']);
 console.log('PASS G12 empty, incomplete scope, pending total, discard guard, returned edits, submission selection (mock API)');
}finally{await browser.close()}
