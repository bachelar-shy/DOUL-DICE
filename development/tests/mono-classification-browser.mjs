import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try {
 const page=await browser.newPage({viewport:{width:1440,height:850}});
 page.setDefaultTimeout(3000);
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<main class="dice-execution"></main>'});
  if(!['/rea-workflows.js','/monograph-shell.js','/utilization-ui.js','/workspace.css'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:u.pathname.endsWith('.css')?'text/css':'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await page.goto('http://127.0.0.1/');
 await page.addStyleTag({url:'/workspace.css'});
 await page.evaluate(async()=>{
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const root=document.querySelector('main'),project={id:'p',name:'Office',code:'OFF',role:'manager'};
  const entry={id:'r',person_id:'me',kind:'actual',phase_id:'ph',work_date:'2026-12-07',state:'returned',minutes:60,activity:'Coordination',work_category:'project',note:'',revision:3,activity_billable:true,exclude_leave:null};
  window.posts=[];
  const api=async(method,path,data)=>{
   if(method!=='GET'){window.posts.push(data);return {}}
   if(path.includes('phases/order'))return null;
   return {items:path.includes('work-records')?[entry]:[{id:'ph',name:'Design',state:'active'}]};
  };
  const ctx=createReaWorkflows({api,actorId:'me',locale:'en',localDate:'2026-12-12',getProjects:()=>[project],state:{},isValid:()=>true,openDialog:d=>{root.append(d);d.showModal()},closeDialog:()=>root.querySelector('dialog')?.remove(),refresh:()=>{}});
  const reload=async()=>{root.replaceChildren();await ctx.timesheet(root)};
  window.unclassified=async()=>{
   Object.assign(entry,{activity:'Fixture design coordination',activity_billable:null,state:'approved'});
   await reload();
  };
  window.reloadHours=reload;
  await reload();
 });
 const open=async()=>{await page.locator('.rea-hour-cell[data-state=returned]').click();await page.locator('.rea-entry button').first().click()};
 const flag=page.locator('[name=activity_billable]'),leave=page.locator('[name=exclude_leave]'),save=page.locator('dialog button[type=submit]');
 await open();
 assert.equal(await flag.inputValue(),'true');assert(await leave.isHidden());
 await flag.selectOption('false');await save.click();
 await open();await page.getByLabel('Work category',{exact:true}).selectOption('overhead');
 assert.equal(await leave.inputValue(),'');assert(await flag.isHidden());
 await leave.selectOption('true');await save.click();
 await open();await page.getByLabel('Activity',{exact:true}).fill('Coordination 2');
 assert.equal(await flag.inputValue(),'');await save.click();
 assert.deepEqual(await page.evaluate(()=>posts.map(x=>[x.state,x.expected_revision,x.activity_billable,x.exclude_leave])),[['draft',3,false,null],['draft',3,null,true],['draft',3,null,null]]);
 await page.evaluate(async()=>{
  await window.unclassified();
 });
 const row=page.locator('tr').filter({has:page.locator('.rea-hour-cell[data-state=approved]')});
 await row.getByText('Fixture design coordination',{exact:true}).waitFor();
 await row.getByRole('button',{name:/Activity rows/}).click();
 await page.evaluate(()=>window.reloadHours());
 const legacy=page.getByRole('button',{name:'OFF Design Fixture design coordination 2026-12-07',exact:true});
 assert.equal(await legacy.innerText(),'1:00');
 console.log('PASS G12 exact backward-compatible approved rollup and unclassified activity button name');
 await page.evaluate(async()=>{
  const {drawMonthlyUtilization}=await import('/utilization-ui.js');
  const parent=document.querySelector('main');parent.replaceChildren();
  const row={month:'2026-12',approved_minutes:60,billable_minutes:60,nonbillable_minutes:0,unknown_minutes:0,available_minutes:120,approved_utilization_percent:50,coverage_days:31,calendar_days:31};
  const totals={logged_minutes:240,billable_minutes:90,nonbillable_minutes:90,unclassified_minutes:0,excluded_minutes:60,eligible_minutes:180,utilization_percent:50};
  await drawMonthlyUtilization(parent,{api:async()=>({scope:'own_active_accessible_projects',authorized_people:1,totals:row,rows:[row],personal_logged:{basis:'own_nonvoid_active_current_project_flags',rows:[{month:row.month,...totals}],totals}}),path:'/report',locale:'ko',localDate:'2026-12-12',state:{utilMonth:row.month,utilCount:1},table:(dest,columns,rows)=>dest.append(columns.join(' ')+' '+rows.flat().join(' ')),isValid:()=>true});
 });
 await page.locator('.mono-util-logged summary').click();
 const logged=await page.locator('.mono-util-logged').innerText();
 assert.match(logged,/제외 휴가 산정 대상 시간/);
 assert.match(logged,/2026-12 4 1.5 1.5 0 1 3 50%/);
 assert.deepEqual(errors,[]);
 console.log('PASS G12-G13 UI classification edit, flag reset, overhead isolation, excluded leave and eligible denominator');
}finally{await browser.close()}
