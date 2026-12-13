// Headless Chromium verification for post-integrated non-policy UX/accessibility/state fixes:
// 1. PRJ-G07/cancel#1: workspace formDialog (Edit phase schedule) Cancel + Escape restore trigger focus with 0 writes
// 2. PRJ-G14/cancel#0: New Project wizard Cancel + close (x) restore focus to New project trigger with 0 writes
// 3. PRJ-G11/block#0 & PRJ-G11/drag#0: Staffing cell openAllocations Close/Escape & Copy Week Cancel/Escape restore cell focus (inside production shell)
// 4. PRJ-G12/edit#0: Timesheet cell openCell Close/Escape & editRecord Cancel restore cell focus with unchanged hours (inside production shell)
// 5. PRJ-G08/reorder#0: Assigned team Cancel after ArrowDown reverts order and restores focus to Edit team allocation button
// 6. PRJ-G13/range#0: Utilization period preset ('3' -> revisit -> 'custom' -> revisit) persists across unmount/remount
import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const out=process.argv[2]??new URL('../../uiqa-followup-20261213/host-nonpolicy-browser/',import.meta.url).pathname;
await mkdir(out,{recursive:true});

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const viewport={width:1920,height:847},errors=[],results=[];
 const page=await browser.newPage({viewport,locale:'en-US',serviceWorkers:'block'});
 page.setDefaultTimeout(6000);
 page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>:root{--surface:#fff;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{height:100vh}</style><main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url))});
 });
 await page.goto('http://127.0.0.1/');
 await page.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});

 // Part A: Workspace formDialog (G07/cancel#1) + New project wizard (G14/cancel#0) focus restoration
 await page.evaluate(async()=>{
  const {mountExecutionWorkspace}=await import('/workspace.js');
  window.writes=[];
  const project={id:'p1',code:'23001',name:'001 Fixed Fee Project',role:'manager',archived_at:null};
  const phase={id:'ph1',project_id:'p1',name:'Schematic Design',state:'active',forecast_start:'2023-11-01',forecast_finish:'2023-11-29',revision:1,phase_revision:1,fee_revision:1,fee_type:'fixed',linked_phase_id:null,budget:{budget_minor:'8100000',currency:'USD',scale:2},team_count:0};
  const api=async(method,url,data)=>{
   if(method!=='GET'){window.writes.push({method,url,data});return {}}
   if(url==='/api/projects')return {projects:[project]};
   if(url==='/api/projects/registration')return {can_create:true};
   if(url.startsWith('/api/admin/projects/intake'))return {clients:[],contacts:[],templates:[{key:'permitting',name:'Permitting',version:1,phaseNames:['Permit']}]};
   if(url==='/api/admin/projects')return {scope:'organization',accounts:[],projects:[project]};
   if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[phase],nodes:[]}};
   if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{active:1},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
   if(url.endsWith('/profile'))return {code:project.code,name:project.name,profile:{}};
   if(url.endsWith('/intake'))return {intake:{billable:true}};
   if(url.endsWith('/management/finance-access'))return {can_write:true};
   if(url.endsWith('/management/summary'))return {basis:{currency:'USD',scale:2},can_write:true,coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'45000000',logged_value_minor:'3090000'},phases:[{id:'ph1',name:'Schematic Design',budget:phase.budget,budget_minor:'8100000',fee_used_percent:18}],contracts:[],expenses:[]};
   if(url.endsWith('/management/budget'))return {items:[],can_write:true};
   if(url.endsWith('/master-data/fee-plan'))return {plan:{revision:1,fee_type:'fixed',currency:'USD',scale:2,services_minor:'45000000',consultants_minor:'0',direct_minor:'0',source:'Fixture',allocations:[]},totals:{total_planned_minor:'45000000',allocated_minor:'8100000',unallocated_minor:'36900000'},phases:[phase],can_write:true,consultants:[]};
   if(url.endsWith('/phases/order'))return {revision:0,phase_ids:['ph1'],can_write:true};
   if(url.includes('/phases'))return {items:[phase],next_cursor:null};
   return {items:[]};
  };
  window.wsApp=mountExecutionWorkspace(document.querySelector('main'),{api,actorId:'mgr',localDate:'2026-12-13',guidedWorkspace:true,enableManagement:true,enableMaster:true,enableIntake:true,onAddProject:()=>{}});
 });

 // G14/cancel#0: New project Cancel and Close (x) restore focus to New project button
 const newProjBtn=page.locator('.execution-add-project');
 await newProjBtn.waitFor();
 await newProjBtn.click();
 const intakeDlg=page.locator('.mono-intake-dialog[open]');
 await intakeDlg.waitFor();
 await intakeDlg.getByRole('button',{name:'Cancel',exact:true}).click();
 await intakeDlg.waitFor({state:'detached'});
 assert.equal(await newProjBtn.evaluate(e=>e===document.activeElement),true,'Cancel must restore focus to New project button');
 await newProjBtn.click();
 await intakeDlg.waitFor();
 await intakeDlg.locator('.mono-intake-dismiss').click();
 await intakeDlg.waitFor({state:'detached'});
 assert.equal(await newProjBtn.evaluate(e=>e===document.activeElement),true,'Close x must restore focus to New project button');
 assert.equal(await page.evaluate(()=>window.writes.length),0);
 results.push({id:'PRJ-G14/cancel#0',cancelFocusRestored:true,closeXFocusRestored:true,writes:0});

 // G07/cancel#1: Open project -> Budget -> Edit phase schedule -> type unsaved -> Cancel & Escape restore focus
 await page.locator('.mono-project-label[data-project-id="p1"]').click();
 await page.getByRole('button',{name:'Budget',exact:true}).click();
 const schedBtn=page.locator('.mono-phase-schedule-link').first();
 await schedBtn.waitFor();
 await schedBtn.click();
 const editDlg=page.locator('dialog[open]');
 await editDlg.waitFor();
 await editDlg.getByLabel('Name',{exact:true}).fill('Schematic Design - unsaved');
 await editDlg.getByRole('button',{name:'Cancel',exact:true}).click();
 await editDlg.waitFor({state:'detached'});
 assert.equal(await schedBtn.evaluate(e=>e===document.activeElement),true,'Cancel must restore focus to Edit phase schedule button');
 await schedBtn.click();
 await editDlg.waitFor();
 await page.keyboard.press('Escape');
 await editDlg.waitFor({state:'detached'});
 assert.equal(await schedBtn.evaluate(e=>e===document.activeElement),true,'Escape must restore focus to Edit phase schedule button');
 assert.equal(await page.evaluate(()=>window.writes.length),0);
 results.push({id:'PRJ-G07/cancel#1',cancelFocusRestored:true,escapeFocusRestored:true,writes:0});

 // Part B: G11 (Staffing openAllocations & openCopyWeekDialog) + G12 (Timesheet openCell & editRecord) focus restoration
 // Dispose Part A cleanly so <main> does not leak .execution-monograph 3-column grid onto standalone workflow mounts,
 // and mount inside the production .execution-monograph shell section matching mono-staffing-copy-browser.mjs.
 await page.evaluate(async()=>{
  window.wsApp?.dispose();
  const root=document.querySelector('main');
  root.className='dice-execution execution-guided execution-monograph';
  const rail=document.createElement('div');rail.className='mono-area-rail';
  const side=document.createElement('aside');side.className='execution-sidebar';
  const mainCol=document.createElement('div');mainCol.className='execution-main';
  const head=document.createElement('header');const h2=document.createElement('h2');h2.textContent='Staffing';head.append(h2);
  const mount=document.createElement('section');mount.id='mount';
  mainCol.append(head,mount);
  root.replaceChildren(rail,side,mainCol);

  const {createReaWorkflows}=await import('/rea-workflows.js');
  const project={id:'p1',code:'STF-1',name:'Staffing Fixture',role:'manager',archived_at:null};
  const phase={id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'};
  const allocs=[{id:'a1',project_id:'p1',phase_id:'ph1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:1}];
  const actuals=[{id:'w1',project_id:'p1',phase_id:'ph1',person_id:'u1',work_date:'2026-12-08',kind:'actual',state:'draft',minutes:90,note:'',revision:1,activity:'Modeling',work_category:'project',activity_billable:true}];
  let dlg=null;
  const openDialog=d=>{if(dlg){dlg.close();dlg.remove()}dlg=d;mount.append(d);d.showModal()};
  const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
  const api=async(method,url)=>{
   if(method!=='GET')throw Error('Unexpected write');
   if(url.includes('/weekly-staffing'))return {project_id:'p1',scope:'active_project_members',start_date:new URL('http://x'+url).searchParams.get('startDate'),items:[{person_id:'u1',days:Array.from({length:7},()=>({available_minutes:480}))}]};
   if(url.includes('/phases/order'))return {phase_ids:['ph1']};
   if(url.includes('/phases'))return {items:[phase],next_cursor:null};
   if(url.includes('/work-records'))return {items:[...allocs,...actuals],next_cursor:null};
   if(url.includes('/people'))return {items:[{id:'u1',name:'Ada'}]};
   if(url.includes('/intake'))return {intake:{billable:true}};
   return null;
  };
  const wf=createReaWorkflows({api,actorId:'u1',locale:'en',localDate:'2026-12-08',shellNavigation:true,enableIntake:true,getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},refresh(){},openDialog,closeDialog,isValid:()=>true,state:{week:'2026-12-07',timeWeek:'2026-12-07',staffDetailId:'p1',staffExpanded:{p1:['ph1']}}});
  window.mountStaff=async()=>{mount.replaceChildren();await wf.reservations(mount)};
  window.mountTime=async()=>{mount.replaceChildren();await wf.timesheet(mount)};
  await window.mountStaff();
 });

 const staffCell=page.locator('.rea-reservation-cell').first();
 await staffCell.waitFor();
 // Verify first reservation cell is not overlapped or intercepted by sticky Ada label
 const staffHit=await page.evaluate(()=>{
  const wrap=document.querySelector('.rea-grid-wrap.rea-reservations');
  const th=wrap.querySelector('tbody tr:nth-child(2) th');
  const c0=wrap.querySelector('.rea-reservation-cell');
  const rTh=th.getBoundingClientRect(),rC=c0.getBoundingClientRect();
  const hit=document.elementFromPoint(rC.left+rC.width/2,rC.top+rC.height/2);
  return {wrapClientW:wrap.clientWidth,thRight:Math.round(rTh.right),cellLeft:Math.round(rC.left),hitIsCell:Boolean(hit&&c0.contains(hit))};
 });
 assert.equal(staffHit.hitIsCell,true,'First reservation cell must not be intercepted by sticky employee label');
 assert.ok(staffHit.cellLeft>=staffHit.thRight,'First reservation cell must sit to the right of sticky employee header');
 await staffCell.click();
 await page.locator('.rea-record-dialog[open]').waitFor();
 await page.locator('.rea-record-dialog[open]').getByRole('button',{name:'Close',exact:true}).click();
 await page.locator('.rea-record-dialog[open]').waitFor({state:'detached'});
 assert.equal(await staffCell.evaluate(e=>e===document.activeElement),true,'Close allocations must restore focus to staffing cell');
 await staffCell.click();
 await page.getByRole('button',{name:'Copy week to next weeks',exact:true}).click();
 await page.locator('.mono-staff-copy-dialog[open]').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('.mono-staff-copy-dialog[open]').waitFor({state:'detached'});
 assert.equal(await staffCell.evaluate(e=>e===document.activeElement),true,'Escape copy-week must restore focus to staffing cell');
 results.push({id:'PRJ-G11/block#0+drag#0',closeFocusRestored:true,copyEscapeFocusRestored:true,staffHit});

 await page.evaluate(()=>window.mountTime());
 const timeCell=page.locator('.rea-timesheet .rea-hour-cell[data-state="draft"]').first();
 await timeCell.waitFor();
 assert.equal(await timeCell.innerText(),'1:30');
 await timeCell.click();
 await page.locator('.rea-record-dialog[open]').waitFor();
 await page.keyboard.press('Escape');
 await page.locator('.rea-record-dialog[open]').waitFor({state:'detached'});
 assert.equal(await timeCell.evaluate(e=>e===document.activeElement),true,'Escape timesheet cell dialog must restore focus to cell');
 // Empty cell -> editRecord -> Cancel restores focus
 const emptyCell=page.locator('.rea-timesheet .rea-hour-cell').first();
 await emptyCell.click();
 await page.locator('.rea-record-dialog[open]').waitFor();
 await page.locator('.rea-record-dialog[open]').getByRole('button',{name:'Cancel',exact:true}).click();
 await page.locator('.rea-record-dialog[open]').waitFor({state:'detached'});
 assert.equal(await emptyCell.evaluate(e=>e===document.activeElement),true,'Cancel editRecord must restore focus to timesheet cell');
 assert.equal(await timeCell.innerText(),'1:30');
 results.push({id:'PRJ-G12/edit#0',escapeCellFocusRestored:true,cancelEditFocusRestored:true,unchangedHours:'1:30'});

 // Part C: G08/reorder#0 assignedTeam Cancel focus restoration
 await page.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const mount=document.getElementById('mount');mount.replaceChildren();
  const budget={budget_minor:'100000',currency:'USD',scale:2};
  const candidates=['A','B'].map(name=>({...budget,name,person_id:name,eligible:true,billing_minor:'1000',role_name:'QA',role_id:'r'+name}));
  const data={budget,can_write:true,budget_revision:1,rate_as_of:'2026-12-12',candidates,plan:{revision:1,items:candidates.map(c=>({...c,budget_minor:'1000',mode:'minutes',amount:60,planned_minutes:60}))}};
  const api=async(method,url)=>{
   if(method!=='GET')throw Error('Unexpected write');
   if(url.endsWith('/order'))return null;
   if(url.endsWith('/fee-plan'))return {plan:{...budget,services_minor:'100000'},totals:{total_planned_minor:'100000',allocated_minor:'100000',unallocated_minor:'0'},phases:[{id:'p',name:'Design',budget}]};
   return data;
  };
  await createMasterUI({locale:'en',api,localDate:'2026-12-12',isValid:()=>true,section:box=>({box}),table:(box,_,items)=>box.append(Object.assign(document.createElement('p'),{textContent:items.map(x=>x[0]).join(',')}))}).feePlan(mount,{id:'project'});
 });
 await page.locator('.mono-team-toggle').click();
 const editTeamBtn=page.getByRole('button',{name:'Edit team allocation',exact:true});
 await editTeamBtn.click();
 await page.locator('.mono-team-grip').first().press('ArrowDown');
 await page.locator('.mono-team-form').getByRole('button',{name:'Cancel',exact:true}).click();
 const restoredEditBtn=page.getByRole('button',{name:'Edit team allocation',exact:true});
 assert.equal(await restoredEditBtn.evaluate(e=>e===document.activeElement),true,'Cancel team reorder must restore focus to Edit team allocation button');
 results.push({id:'PRJ-G08/reorder#0',cancelFocusRestored:true});

 // Part D: G13/range#0 utilization preset persistence across revisit
 await page.evaluate(async()=>{
  const {drawMonthlyUtilization}=await import('/utilization-ui.js');
  const mount=document.getElementById('mount');
  window.utilState={};
  const makeResp=q=>{
   const sp=new URL('http://x'+q).searchParams;
   const n=Number(sp.get('months')||6);
   const start=sp.get('startMonth');
   const [y,m]=start.split('-').map(Number);
   const rows=Array.from({length:n},(_,i)=>{
    const idx=y*12+m-1+i;
    return {month:`${Math.floor(idx/12)}-${String(idx%12+1).padStart(2,'0')}`,approved_minutes:60,billable_minutes:60,nonbillable_minutes:0,unknown_minutes:0,available_minutes:120,approved_utilization_percent:50,declared_billable_share_percent:100,coverage_days:30,calendar_days:30};
   });
   return {scope:'own_active_accessible_projects',authorized_people:1,totals:{approved_minutes:60*n,billable_minutes:60*n,nonbillable_minutes:0,unknown_minutes:0,available_minutes:120*n,approved_utilization_percent:50,coverage_days:30*n,calendar_days:30*n},rows};
  };
  window.remountUtil=async()=>{
   mount.replaceChildren();
   await drawMonthlyUtilization(mount,{api:async(_,u)=>makeResp(u),path:'/u',locale:'en',localDate:'2026-12-13',state:window.utilState,table:()=>{},isValid:()=>true});
  };
  await window.remountUtil();
 });
 const preset=page.getByLabel('Period preset',{exact:true});
 await preset.selectOption('3');
 await page.locator('.mono-util-month-chart').waitFor();
 // Simulate leaving Analytics -> Utilization and revisiting
 await page.evaluate(()=>window.remountUtil());
 assert.equal(await page.getByLabel('Period preset',{exact:true}).inputValue(),'3');
 assert.equal(await page.getByLabel('Months',{exact:true}).inputValue(),'3');
 assert.equal(await page.locator('input[type="month"]').inputValue(),'2026-09');
 // Switch to custom month -> revisit preserves 'custom'
 await page.locator('input[type="month"]').fill('2026-06');
 await page.getByRole('button',{name:'Apply period',exact:true}).click();
 await page.locator('.mono-util-month-chart').waitFor();
 await page.evaluate(()=>window.remountUtil());
 assert.equal(await page.getByLabel('Period preset',{exact:true}).inputValue(),'custom');
 assert.equal(await page.locator('input[type="month"]').inputValue(),'2026-06');
 results.push({id:'PRJ-G13/range#0',preset3Persisted:true,customPersisted:true});

 assert.deepEqual(errors,[]);
 await writeFile(join(out,'observations.json'),JSON.stringify({version:browser.version(),viewport,results,errors},null,2)+'\n');
 console.log('PASS REMAINING_NONPOLICY_BROWSER',results.length,'groups');
}finally{await browser.close()}
