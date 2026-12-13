import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1280,height:850}});
 p.setDefaultTimeout(4500);
 const errors=[];
 p.on('pageerror',err=>errors.push(err.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main></main>'});
  if(!['/management-ui.js','/monograph-shell.js','/rea-workflows.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {drawPerformance,drawUtilization}=await import('/management-ui.js');
  const main=document.querySelector('main'),table=(x,h,rows)=>x.append(JSON.stringify([h,...rows]));
  const report=(phase,only)=>({
   phase_id:phase||null,phases:[{id:'a',name:'=1+2'},{id:'b',name:'Second'}],billable_only:only,project_charge_class:'billable',unclassified_minutes:'30',
   basis:{scale:0,currency:'VND'},budget_minor:'200000',
   points:[1,2,3].map(i=>({month:'2026-0'+i,logged_minor:String(i*(only?500:1000)),logged_minutes:String(i*(only?30:60)),staffed_minutes:'60',staffed_minor:i===2?null:'100',invoiced_minor:phase?null:'10'}))
  });
  const load=async(phase,only)=>{
   if(window.denied)throw Error('denied');
   if(phase==='b')await new Promise(resolve=>window.finish=resolve);
   return report(phase,only)
  };
  main.append('Private totals');
  drawPerformance(main,report('',false),'en',table,{load,deny:()=>main.replaceChildren('Access revoked')});
  window.util=()=>{
   main.replaceChildren();
   drawUtilization(main,[{person_id:'x',name:'One',days:[{date:'2026-01-01',available_minutes:60,planned_minutes:120,excess_minutes:60,multiple_projects:true}]},{person_id:'y',name:'Two',days:[{date:'2026-01-01',available_minutes:0,planned_minutes:0,excess_minutes:0,multiple_projects:false}]}],'en',table)
  }
 });
 const choice=name=>p.getByLabel(name,{exact:true});
 const download=p.getByRole('button',{name:'Monthly CSV'});
 const numbers=p.locator('.mono-performance-numbers');
 await choice('From month').selectOption('2026-02');
 await choice('Through month').selectOption('2026-01');
 assert.equal(await numbers.innerText(),'');
 assert.ok(await download.isDisabled());
 await choice('Through month').selectOption('2026-03');
 await choice('Phase').selectOption('b');
 assert.equal(await numbers.innerText(),'');
 await choice('Phase').selectOption('a');
 await p.evaluate(()=>window.finish());
 await choice('Approved hours scope').selectOption('billable');
 assert.match(await numbers.innerText(),/2026-02","Unknown","1,000 VND"/);
 assert.doesNotMatch(await numbers.innerText(),/2026-01|invoices/);
 assert.match(await p.locator('[role=status]').innerText(),/0.50 h/);
 await p.locator('button[data-series=staffed]').click();
 assert.doesNotMatch(await numbers.innerText(),/Staffed/);
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const csv=await readFile(await file.path(),'utf8');
 assert.match(csv,/"'=1\+2","Billable approved hours only".*"2026-02","1,000 VND"/);
 assert.doesNotMatch(csv,/2026-01|Staffed|invoices|Second/);
 assert.equal(csv.trim().split('\r\n').length,3);
 await p.getByRole('button',{name:'Hours',exact:true}).click();
 const [hours]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const csvHours=await readFile(await hours.path(),'utf8');
 assert.match(csvHours,/"2026-03","1.50 h"/);assert.doesNotMatch(csvHours,/VND/);
 let leaked=false;p.on('download',()=>leaked=true);
 await p.evaluate(()=>window.denied=true);
 await download.click();
 await p.getByText('Access revoked').waitFor();
 assert.equal(await p.locator('main').innerText(),'Access revoked');assert.equal(leaked,false);
 console.log('PASS G09 phase, cumulative monthly limits, unknowns, late response, series, Fee/Hours CSV, escaping, reauthorization and revoked panel clearance');
 await p.evaluate(()=>window.util());
 assert.match(await p.locator('.mono-staff-conflict').innerText(),/Multiple projects.*Over capacity \+1.00 h/);
 await choice('Employee').selectOption('y');
 assert.equal(await p.locator('.mono-staff-conflict').count(),0);
 await p.evaluate(async()=>{
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const main=document.querySelector('main');
  const a={id:'a',name:'Public',code:'A',role:'manager'},hidden={id:'b',name:'Do not show',code:'B',role:'member'};
  window.schedule=async(mode='open')=>{
   const state={staffExpanded:{a:['1','2']},staffDetailId:mode==='cards'?null:'a'};
   const api=async(_,url)=>{
    if(url.endsWith('phases/order'))return {phase_ids:['1','2']};
    if(url.includes('weekly-staffing'))return {project_id:'a',scope:mode==='revoked'?'own':'active_project_members',start_date:url.split('=').at(-1),items:[]};
    if(url.includes('phases?'))return {items:['1','2'].map(id=>({id,state:'active',name:'Phase '+id}))};
    if(url.includes('work-records?'))return {items:['1','2'].map(id=>({id,phase_id:id,project_id:'a',kind:'allocation',person_id:'x',minutes:120,work_date:'2026-12-08',state:'planned'}))};
    if(url.endsWith('people'))return {items:[{id:'x',name:'One'}]};
    throw Error(url)
   };
   main.replaceChildren();
   await createReaWorkflows({api,state,actorId:'x',locale:'en',shellNavigation:true,localDate:'2026-12-12',getProjects:()=>[a,hidden],getProject:()=>a,isValid:()=>true}).reservations(main)
  };
  await window.schedule('cards');
 });
 assert.equal(await p.locator('.mono-staff-project-card').count(),1);
 assert.doesNotMatch(await p.locator('main').innerText(),/Do not show/);
 await choice('Search staffing projects').fill('No match');
 assert.equal(await p.locator('.mono-staff-project-card').count(),0);
 await p.evaluate(()=>window.schedule());
 assert.equal(await p.locator('.mono-staff-day-block[data-parallel=true]').count(),2);
 assert.equal(await p.locator('.rea-reservation-cell .mono-staff-conflict').count(),2);
 await p.evaluate(()=>window.schedule('revoked'));
 assert.equal(await p.locator('.mono-staff-day-block').count(),0);
 assert.doesNotMatch(await p.locator('main').innerText(),/Phase 1|One/);
 assert.deepEqual(errors,[]);
 console.log('PASS G10 G11 manager-only cards, search, person scope, same-day phase overlaps, scope mismatch, aggregate excess and cleared warnings');
}finally{await browser.close()}
