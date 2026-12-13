import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

// Coordinator browser fixture for PRJ-G11 bounded weekly-copy (drag-to-copy + keyboard copy, KR/VI/EN, compact viewport).
const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 const p=await browser.newPage({viewport:{width:1920,height:847}});
 p.setDefaultTimeout(5000);
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><link rel="stylesheet" href="/workspace.css"><style>body{margin:0;font:13px/1.4 sans-serif}</style><main id="phase2-workspace" class="dice-execution execution-guided execution-monograph"><div class="mono-area-rail"></div><aside class="execution-sidebar"></aside><div class="execution-main"><header><h2>Staffing</h2></header><section id="mount"></section></div></main>'});
  if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
  if(!['/rea-workflows.js','/monograph-shell.js'].includes(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url),'utf8')});
 });
 await p.goto('http://127.0.0.1/');
 await p.evaluate(async()=>{
  const {createReaWorkflows}=await import('/rea-workflows.js');
  const mount=document.getElementById('mount');
  const project={id:'proj-1',code:'STF-1',name:'Staffing copy fixture',role:'manager',archived_at:null};
  window.posts=[];
  window.records=[
   {id:'r1',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:1},
   {id:'r2',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-10',kind:'allocation',state:'planned',minutes:120,revision:1}
  ];
  window.renderStaffing=async(locale='en',forecastFinish='2027-01-31')=>{
   mount.replaceChildren();
   let dialog=null;
   const wf=createReaWorkflows({
    api:async(method,url,payload,opts)=>{
     if(method==='POST'){
      window.posts.push({url,payload,idempotencyKey:opts?.idempotencyKey??null});
      if(url.endsWith('/copy-week')){
       const added=[];
       for(const tw of payload.target_week_starts){
        const srcMs=Date.parse(payload.source_week_start+'T00:00:00Z');
        for(const s of window.records.filter(r=>r.work_date>=payload.source_week_start&&r.work_date<'2026-12-14')){
         const off=(Date.parse(s.work_date+'T00:00:00Z')-srcMs)/86400000;
         const d=new Date(Date.parse(tw+'T00:00:00Z')+off*86400000).toISOString().slice(0,10);
         added.push({...s,id:'c-'+d,work_date:d,revision:1});
        }
       }
       window.records=[...window.records,...added];
       return {targets:added};
      }
      return {ok:true};
     }
     if(url.includes('/weekly-staffing'))return {project_id:'proj-1',scope:'active_project_members',start_date:new URL('http://x'+url).searchParams.get('startDate'),items:[{person_id:'u1',days:Array.from({length:7},(_,i)=>({available_minutes:480}))}]};
     if(url.includes('/phases/order'))return {phase_ids:['ph-1']};
     if(url.includes('/phases?'))return {items:[{id:'ph-1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:forecastFinish}],next_cursor:null};
     if(url.includes('/work-records?'))return {items:window.records,next_cursor:null};
     if(url.includes('/people'))return {items:[{id:'u1',name:'Fixture worker'}]};
     return null;
    },
    actorId:'mgr-1',locale,localDate:'2026-12-07',shellNavigation:true,enableMaster:false,
    getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},
    refresh:()=>void window.renderStaffing(locale,forecastFinish),
    openDialog:d=>{dialog=d;mount.append(d);d.showModal()},
    closeDialog:()=>{if(dialog){dialog.close();dialog.remove();dialog=null}},
    isValid:()=>true,
    state:{week:'2026-12-07',staffDetailId:'proj-1',staffExpanded:{'proj-1':['ph-1']}}
   });
   await wf.reservations(mount);
  };
  await window.renderStaffing('en');
 });
 // 1. Horizontal drag-to-copy from Week 1 to Week 3 opens preview dialog with 2 subsequent weeks and copies atomically.
 const cells=p.locator('.rea-reservation-cell');
 await cells.nth(0).waitFor();
 assert.equal(await cells.nth(0).getAttribute('draggable'),'true');
 await cells.nth(0).dragTo(cells.nth(2));
 const dlg=p.locator('.mono-staff-copy-dialog[open]');
 await dlg.waitFor();
 assert.equal(await dlg.getByLabel('Subsequent weeks',{exact:true}).inputValue(),'2');
 assert.equal(await dlg.locator('.mono-staff-copy-preview li').count(),4);
 await dlg.getByLabel('Review reason',{exact:true}).fill('Browser drag copy');
 await dlg.getByRole('button',{name:'Confirm copy',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 // Source week still shows 5:00; Week 2 and Week 3 now show 5:00 each.
 assert.match(await cells.nth(0).innerText(),/5:00/);
 assert.match(await cells.nth(1).innerText(),/5:00/);
 assert.match(await cells.nth(2).innerText(),/5:00/);
 // 2. Keyboard copy on Week 1 detects existing overlap on Week 2 and disables Confirm copy.
 await cells.nth(0).focus();await cells.nth(0).press('Enter');
 await p.getByRole('button',{name:'Copy week to next weeks',exact:true}).click();
 await dlg.waitFor();
 assert.equal(await dlg.getByRole('button',{name:'Confirm copy',exact:true}).isDisabled(),true);
 await dlg.locator('.rea-error').getByText(/Target date already has a planned allocation/).waitFor();
 assert.equal(await dlg.locator('[data-conflict="true"]').count(),2);
 await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
 await dlg.waitFor({state:'detached'});
 // 3. KR and VI localization + compact 520x600 viewport renders cleanly without horizontal page overflow.
 await p.setViewportSize({width:520,height:600});
 for(const [locale,action,title] of [['ko','다음 주로 복사','주간 배치 복사'],['vi','Sao chép sang tuần sau','Sao chép phân bổ theo tuần']]){
  await p.evaluate(l=>window.renderStaffing(l),locale);
  await cells.nth(0).click();
  await p.getByRole('button',{name:action,exact:true}).click();
  await dlg.getByRole('heading',{name:title,exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true,locale);
  await dlg.locator('button[type=button]').click();
  await dlg.waitFor({state:'detached'});
 }
 console.log('PASS PRJ_G11_STAFFING_COPY_BROWSER horizontal drag-to-copy, keyboard copy, overlap block, KR/VI/EN and 520x600 compact');
}finally{await browser.close()}
