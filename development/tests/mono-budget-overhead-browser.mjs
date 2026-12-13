import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

// Coordinator browser fixture closing PRJ-G06 (add, reorder, remove/cancel + dependency guard)
// and PRJ-G12 (direct Add overhead toolbar: Add row to week + Add hours + non-billable isolation).
// Synthetic project adapter only; zero real records mutated.
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1920,height:847}});
 p.setDefaultTimeout(5000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/workspace.css"><style>body{margin:0;font:13px/1.4 sans-serif}</style><main id="phase2-workspace" class="dice-execution execution-guided execution-monograph"><div class="mono-area-rail"></div><aside class="execution-sidebar"></aside><div class="execution-main"><header><h2>Budget & Timesheet Fixture</h2></header><section id="mount"></section></div></main>'});
  if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
  if(!['/master-data-ui.js','/rea-workflows.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {createMasterUI}=await import('/master-data-ui.js');
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const mount=document.getElementById('mount');
  const projOH={id:'00000000-0000-4000-8000-000000000001',code:'SYN-OH',name:'Synthetic Overhead Project',role:'manager',archived_at:null};
  const projBill={id:'00000000-0000-4000-8000-000000000002',code:'SYN-BL',name:'Synthetic Client Project',role:'manager',archived_at:null};
  let phases=[
   {id:'00000000-0000-4000-8000-000000000011',name:'Design',state:'active',phase_revision:2,fee_revision:1,fee_type:'fixed',linked_phase_id:'00000000-0000-4000-8000-000000000012',forecast_start:'2026-12-01',forecast_finish:'2026-12-31',budget:{budget_minor:'6000000'},team_count:0},
   {id:'00000000-0000-4000-8000-000000000012',name:'Linked Target',state:'planned',phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:'2027-01-01',forecast_finish:'2027-01-31',budget:null,team_count:0},
   {id:'00000000-0000-4000-8000-000000000013',name:'Dependent Work',state:'planned',phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:'2027-02-01',forecast_finish:'2027-02-28',budget:null,team_count:0}
  ];
  let order=phases.map(x=>x.id),orderRev=0,work=[],mode='budget',locale='en',withOH=true;
  const state={timeWeek:'2026-12-07',timeAdded:{}};
  window.calls=[];
  const api=async(method,url,data,opts)=>{
   const path=new URL(url,location.origin).pathname;
   const isOH=path.includes(projOH.id);
   if(method==='GET'){
    if(path.endsWith('/phases/order'))return {revision:orderRev,phase_ids:structuredClone(order),can_write:true};
    if(path.endsWith('/fee-plan'))return {
     plan:{revision:1,fee_type:'fixed',currency:'VND',scale:0,services_minor:'10000000',consultants_minor:'0',direct_minor:'0',source:'Fixture',allocations:[]},
     totals:{total_planned_minor:'10000000',allocated_minor:'6000000',unallocated_minor:'4000000'},
     phases:structuredClone(phases),can_write:true,consultants:[]
    };
    if(path.endsWith('/phases'))return {items:structuredClone(isOH?phases:[phases[0]]),next_cursor:null};
    if(path.endsWith('/intake'))return {intake:{billable:!isOH}};
    if(path.endsWith('/work-records'))return {items:structuredClone(isOH?work:[]),next_cursor:null};
    throw Error('Unexpected GET '+path);
   }
   window.calls.push({method,path,data:structuredClone(data),key:opts?.idempotencyKey});
   if(method==='POST'&&path.endsWith('/phases')){
    const added={id:'00000000-0000-4000-8000-000000000014',name:data.name,state:data.state,phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:data.forecast_start,forecast_finish:data.forecast_finish,budget:null,team_count:0};
    phases.push(added);order.push(added.id);return added;
   }
   if(method==='POST'&&path.endsWith('/phases/order')){
    if(data.expected_revision!==orderRev)throw Object.assign(Error('Stale'),{status:409});
    order=[...data.phase_ids];orderRev++;return {revision:orderRev,phase_ids:structuredClone(order),can_write:true};
   }
   if(method==='POST'&&path.endsWith('/retire')){
    const id=path.split('/').at(-2);
    if(id==='00000000-0000-4000-8000-000000000013')throw Object.assign(Error('Phase has historical or active dependencies'),{status:422});
    phases=phases.filter(x=>x.id!==id);order=order.filter(x=>x!==id);return {id,state:'retired'};
   }
   if(method==='POST'&&path.endsWith('/work-records')){
    const row={...data,id:'w-'+window.calls.length,revision:1,state:'draft'};
    work.push(row);return row;
   }
   throw Error('Unexpected '+method+' '+path);
  };
  let dialog=null;
  const closeDialog=()=>{if(dialog){dialog.close();dialog.remove();dialog=null}};
  const openDialog=d=>{closeDialog();dialog=d;mount.append(d);d.showModal()};
  const section=(parent,title)=>{const s=document.createElement('section'),h=document.createElement('header'),b=document.createElement('div');h.append(Object.assign(document.createElement('h3'),{textContent:title}));s.append(h,b);parent.append(s);return {header:h,box:b}};
  window.renderView=async(nextMode=mode,nextLocale=locale,nextWithOH=withOH)=>{
   mode=nextMode;locale=nextLocale;withOH=nextWithOH;
   mount.replaceChildren();
   if(mode==='budget'){
    const ui=createMasterUI({locale,api,localDate:'2026-12-13',isValid:()=>true,refresh:()=>void window.renderView(),openDialog,closeDialog,section,table:()=>{},openProject:()=>{}});
    await ui.feePlan(mount,projOH);
   }else{
    const wf=createReaWorkflows({api,actorId:'emp-1',locale,localDate:'2026-12-08',enableIntake:true,getProjects:()=>withOH?[projOH,projBill]:[projBill],getProject:()=>projBill,openProject:()=>{},refresh:()=>void window.renderView(),openDialog,closeDialog,isValid:()=>true,state});
    await wf.timesheet(mount);
   }
  };
  await window.renderView('budget','en',true);
 });

 const dlg=p.locator('dialog[open]');
 // 1. PRJ-G06 Add phase directly from Budget left rail (built-in modal), preserving totals.
 await p.locator('.mono-phase-add').click();
 await dlg.getByRole('heading',{name:'Add phase',exact:true}).waitFor();
 await dlg.getByLabel('Display name',{exact:true}).fill('Unused Synthetic Phase');
 await dlg.getByLabel('Start',{exact:true}).fill('2027-03-01');
 await dlg.getByLabel('Finish',{exact:true}).fill('2027-03-31');
 await dlg.getByLabel('Reason',{exact:true}).fill('Add synthetic phase in Budget');
 await dlg.getByRole('button',{name:'Save',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 await p.locator('.mono-budget-phase[aria-label="Unused Synthetic Phase"]').waitFor();
 assert.match(await p.locator('.mono-fee-plan-cards').innerText(),/60\.0%/);

 // 2. PRJ-G06 Reorder via keyboard Up/Down + Cancel + Save + Pointer dragTo.
 const index=p.locator('.mono-budget-phase-index');
 await index.getByRole('button',{name:'Move phase down Design',exact:true}).click();
 await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.calls.length),1);
 await index.getByRole('button',{name:'Move phase down Design',exact:true}).click();
 await dlg.getByLabel('Reason',{exact:true}).fill('Keyboard reorder');
 await dlg.getByRole('button',{name:'Save',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 assert.equal(await index.locator('.mono-phase-index-row>button:first-child').first().innerText(),'Linked Target');
 await index.getByRole('button',{name:'Design',exact:true}).dragTo(index.getByRole('button',{name:'Linked Target',exact:true}));
 await dlg.getByRole('heading',{name:'Reorder phases',exact:true}).waitFor();
 await dlg.getByLabel('Reason',{exact:true}).fill('Pointer reorder');
 await dlg.getByRole('button',{name:'Save',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 assert.equal(await index.locator('.mono-phase-index-row>button:first-child').first().innerText(),'Design');

 // 3. PRJ-G06 Remove/Retire: linked target has NO retire button; server-dependent shows 422 alert; unused synthetic retires cleanly.
 assert.equal(await p.locator('.mono-budget-phase[aria-label="Linked Target"] .mono-phase-retire').count(),0);
 await p.locator('.mono-budget-phase[aria-label="Dependent Work"] .mono-phase-retire').click();
 await dlg.getByLabel('Reason',{exact:true}).fill('Check dependency guard');
 await dlg.getByRole('button',{name:'Save',exact:true}).click();
 await dlg.getByText(/historical or active dependencies/i).waitFor();
 await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 const unusedCard=p.locator('.mono-budget-phase[aria-label="Unused Synthetic Phase"]');
 await unusedCard.locator('.mono-phase-retire').click();
 await dlg.getByLabel('Reason',{exact:true}).fill('Retire synthetic unused phase');
 await dlg.getByRole('button',{name:'Save',exact:true}).click();
 await unusedCard.waitFor({state:'detached'});

 // 4. PRJ-G12 Add overhead toolbar: disabled without non-billable, then Add row to week + Add hours with leave flag.
 await p.evaluate(()=>window.renderView('timesheet','en',false));
 assert.equal(await p.locator('.rea-overhead-add').isDisabled(),true);
 await p.evaluate(()=>window.renderView('timesheet','en',true));
 await p.locator('.rea-overhead-add').click();
 await dlg.getByRole('heading',{name:'Overhead entry',exact:true}).waitFor();
 await dlg.getByRole('button',{name:'Add row to week',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 await p.locator('.rea-timesheet').getByText('SYN-OH / Synthetic Overhead Project',{exact:false}).first().waitFor();
 await p.locator('.rea-overhead-add').click();
 await dlg.getByRole('button',{name:'Add hours',exact:true}).click();
 await dlg.getByLabel('Activity',{exact:true}).fill('Training session');
 await dlg.getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('1:30');
 await dlg.getByLabel('Leave treatment',{exact:true}).selectOption('false');
 await dlg.getByRole('button',{name:'Save draft',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 await p.getByText('Training session',{exact:false}).first().waitFor();

 // 5. Compact 520x600 KR/VI localization without horizontal page overflow.
 await p.setViewportSize({width:520,height:600});
 for(const [loc,btnName] of [['ko','간접 공수 등록'],['vi','Thêm giờ chung']]){
  await p.evaluate(l=>window.renderView('timesheet',l,true),loc);
  await p.getByRole('button',{name:btnName,exact:true}).click();
  await dlg.waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,loc);
  await dlg.locator('button[type=button]').first().click();
  await dlg.waitFor({state:'detached'});
 }
 assert.deepEqual(errors,[]);
 console.log('PASS PRJ_G06_G12_BUDGET_OVERHEAD_BROWSER add, reorder, dependency-protected retire, Add overhead row+hours, KR/VI and 520x600 compact');
}finally{await browser.close()}
