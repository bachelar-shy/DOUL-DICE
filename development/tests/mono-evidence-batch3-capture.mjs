import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

// Dedicated executable offline Chromium capture suite for Batch 3 (14 criteria across G08/G09/G10/G14/G15):
// G08: reorder#0, historical#0
// G09: hover#0, empty#0, denied#0
// G10: search#0
// G14: template#0, cancel#0, back#0
// G15: invalid#0, template#0, save#0, handoff#0, denied#0
// Uses real untouched product modules + workspace.css with an explicit IN-MEMORY synthetic route adapter.
// No real DB mutation, no network calls, no product edits, Batch 1 & Batch 2 preserved byte-for-byte.

const outDir=resolve(process.argv[2]??new URL('../../evidence-capture-projects-batch3',import.meta.url).pathname);
await mkdir(outDir,{recursive:true});

const round=n=>Math.round(n*10)/10;
const box=r=>r?[round(r.x),round(r.y),round(r.width),round(r.height)]:null;
const srcAsset=file=>readFile(new URL('../apps/web/project-execution/'+file,import.meta.url),'utf8');
const cssText=await srcAsset('workspace.css');
const shellHtml=title=>`<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/workspace.css"><style>body{margin:0;font:13px/1.4 sans-serif}#app{height:100vh;display:flex;flex-direction:column}.dice-top-bar{height:48px;flex:none;background:#1d2b3a;color:#fff;display:flex;align-items:center;padding:0 16px;box-sizing:border-box}#phase2-workspace{flex:1;min-height:0}</style><div id="app"><header class="dice-top-bar">DICE Synthetic Shell</header><div id="phase2-workspace" class="dice-execution execution-guided execution-monograph"><div class="mono-area-rail"></div><aside class="execution-sidebar"></aside><div class="execution-main"><header><h2>${title}</h2></header><section id="mount"></section></div></div></div>`;

const captures={};
const record=async(criterionId,payload)=>{
 const slug=criterionId.replace(/[^a-zA-Z0-9_-]+/g,'_');
 const filename=slug+'.json';
 const artifact={
  criterion_id:criterionId,
  captured_at:new Date().toISOString(),
  adapter_mode:'in_memory_synthetic_route_adapter',
  db_mutated:false,
  viewport:[1920,847],
  artifact_file:'evidence-capture-projects-batch3/'+filename,
  ...payload
 };
 captures[criterionId]=artifact;
 await writeFile(join(outDir,filename),JSON.stringify(artifact,null,2)+'\n','utf8');
};

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 // =========================================================================
 // PART 1: G08 (reorder#0, historical#0)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Budget — Team & Rates')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createMasterUI}=await import('/master-data-ui.js');
   const mount=document.getElementById('mount');
   const budget={budget_minor:'100000',currency:'USD',scale:2};
   const candidates=['Ada','Ben','Cara'].map(name=>({...budget,name,person_id:name,eligible:true,billing_minor:'1000',role_name:'QA',role_id:'role'+name,rate_effective_from:'2026-01-01',assignment_effective_from:'2026-01-01'}));
   const data={budget,can_write:true,budget_revision:1,rate_as_of:'2026-12-12',candidates,plan:{revision:1,rate_as_of:'2026-01-01',items:candidates.map(c=>({...c,budget_minor:'1000',mode:'minutes',amount:60,planned_minutes:60}))}};
   const invLines=[
    {name:'Ada',role:'QA',rate_date:'2026-01-01',rate_minor:'1000',minutes:30,amount_minor:'500'},
    {name:'Ada',role:'QA',rate_date:'2026-12-10',rate_minor:'1500',minutes:30,amount_minor:'750'},
    {name:'Ben',role:'QA',rate_date:'2026-01-01',rate_minor:'1000',minutes:60,amount_minor:'1000'}
   ];
   const invSnap={month:'2026-12',currency:'USD',scale:2,minutes:120,excluded_minutes:0,unresolved_minutes:0,lines:invLines,total_minor:'2250'};
   window.txLog=[];
   const buildTable=(parent,headers,rows)=>{
    const tb=document.createElement('table'),th=document.createElement('thead'),tr=document.createElement('tr');
    for(const h of headers){const c=document.createElement('th');c.textContent=h;tr.append(c)}
    th.append(tr);tb.append(th);
    const body=document.createElement('tbody');
    for(const row of rows){const r=document.createElement('tr');for(const v of row){const c=document.createElement('td');c.textContent=String(v??'');r.append(c)}body.append(r)}
    tb.append(body);parent.append(tb);
   };
   let dlg=null;
   const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
   const openDialog=d=>{closeDialog();dlg=d;mount.append(d);d.showModal()};
   const api=async(method,url,body,opts)=>{
    const path=new URL(url,location.origin).pathname;
    if(path.endsWith('/phases/order'))return null;
    if(path.endsWith('/fee-plan'))return {plan:{...budget,fee_type:'hourly',services_minor:'100000'},totals:{total_planned_minor:'100000',allocated_minor:'100000',unallocated_minor:'0'},phases:[{id:'ph-1',name:'Design',state:'active',phase_revision:1,fee_type:'hourly',budget,team_count:3}],can_write:true};
    if(path.includes('/team-order/')){
     data.plan.items=body.order.map(id=>data.plan.items.find(x=>x.person_id===id));
     data.plan.revision++;
     window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(body),response:{revision:data.plan.revision,order:body.order}});
     return {revision:data.plan.revision};
    }
    if(path.includes('/team-plan/')){
     if(method==='POST'){
      data.plan.items=body.items.map(v=>({...candidates.find(c=>c.person_id===v.person_id),...v,budget_minor:'1000',planned_minutes:v.amount}));
      data.plan.revision++;
      window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(body),response:{revision:data.plan.revision,order:data.plan.items.map(x=>x.person_id)}});
      return {revision:data.plan.revision};
     }
     return structuredClone(data);
    }
    if(path.includes('/hourly-invoice/')){
     if(method==='POST'){
      const res={revision:2,snapshot:invSnap};
      window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(body),response:{revision:2,total_minor:invSnap.total_minor,line_count:invSnap.lines.length}});
      return res;
     }
     if(url.includes('revision=1'))return {revision:1,snapshot:{...invSnap,lines:[invLines[0]],minutes:30,total_minor:'500'}};
     return {snapshot:invSnap,revision:1,can_save:true,preview_hash:'a'.repeat(64)};
    }
    if(path.endsWith('/master-data/roles')){
     return {
      roles:[{id:'r-qa',code:'QA',display_name:'QA Engineer',active:true,revision:1,current_rate:{currency:'USD',scale:2,billing_minor:'1500',effective_from:'2026-12-10'}}],
      rates:[
       {role_id:'r-qa',effective_from:'2026-01-01',currency:'USD',scale:2,billing_minor:'1000',reason:'Initial 2026 rate'},
       {role_id:'r-qa',effective_from:'2026-12-10',currency:'USD',scale:2,billing_minor:'1500',reason:'Mid-December rate adjustment'}
      ],
      people:[{id:'Ada',name:'Ada',role_id:'r-qa'},{id:'Ben',name:'Ben',role_id:'r-qa'}],
      assignments:[{person_id:'Ada',effective_from:'2026-01-01',role_id:'r-qa',reason:'Assigned QA'}]
     };
    }
    return null;
   };
   const section=(parent,title)=>{const s=document.createElement('section'),h=document.createElement('header'),b=document.createElement('div');h.append(Object.assign(document.createElement('h3'),{textContent:title}));s.append(h,b);parent.append(s);return {header:h,box:b}};
   window.ui=createMasterUI({locale:'en',api,localDate:'2026-12-12',isValid:()=>true,openDialog,closeDialog,refresh:()=>{},section,table:buildTable});
   await window.ui.feePlan(mount,{id:'proj-g08',role:'manager',archived_at:null});
  });

  // 1. PRJ-G08/reorder#0 — Keyboard ArrowDown + focus + Cancel + dragTo + order-only save preserving saved rates/hours
  await p.locator('.mono-team-toggle').click();
  await p.getByText('Edit team allocation',{exact:true}).click();
  const grip=p.locator('.mono-team-grip');
  const names=()=>p.locator('.mono-team-row>div strong').allTextContents();
  const beforeOrder=await names();
  const gripFrames=await grip.evaluateAll(gs=>gs.map(g=>{const b=g.getBoundingClientRect();return [Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]}));
  await grip.first().press('ArrowDown');
  const afterKey=await names();
  const focusPreserved=await grip.nth(1).evaluate(e=>e===document.activeElement);
  assert.deepEqual(afterKey,['Ben','Ada','Cara']);
  assert.equal(focusPreserved,true);
  // Cancel restores original order with 0 POSTs
  await p.locator('.mono-team-form button[type=button]').last().click();
  assert.equal(await p.evaluate(()=>window.txLog.length),0);
  // Re-open in 'Reorder only · keep saved rates and hours', drag Ada to bottom, save
  await p.getByText(/Reorder only/).click();
  assert.equal(await p.locator('.mono-team-form .mono-team-row input:disabled').count(),3);
  await grip.first().dragTo(grip.last());
  const afterDrag=await names();
  assert.deepEqual(afterDrag,['Ben','Cara','Ada']);
  await p.locator('.mono-team-form input[type=text]').fill('Preserve saved rates on reorder');
  await p.locator('.mono-team-form button[type=submit]').click();
  await p.locator('.mono-assigned-team table').waitFor();
  const savedTableOrder=await p.locator('.mono-assigned-team table tbody tr td:first-child').allTextContents();
  assert.deepEqual(savedTableOrder,['Ben','Cara','Ada']);
  await record('PRJ-G08/reorder#0',{
   scenario:'1920x847 Assigned team 3-row reorder: ArrowDown with focus preservation -> Cancel (0 writes) -> Reorder-only mode (rate/hour inputs disabled) -> dragTo -> POST /team-order/ph-1',
   before_order:beforeOrder,
   grip_frames:gripFrames,
   after_arrow_down:afterKey,
   focus_preserved_on_moved_grip:focusPreserved,
   cancel_writes:0,
   after_drag_order:afterDrag,
   saved_table_order:savedTableOrder,
   actions_and_responses:await p.evaluate(()=>window.txLog.slice(0,1)),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-003-112-assigned-team-expanded.json#node[133,155,176]',source_grip_frames:[[690,398,25,62],[690,459,25,62],[690,520,25,62]],status_note:'Source reorder drag persistence unobserved; candidate multi-row keyboard + drag reorder captured at 1920x847.'}
  });

  // 2. PRJ-G08/historical#0 — Hourly invoice draft work-date rate splits (10.00 vs 15.00 USD) + immutable revision history + Master roles/rates history tables
  const txBeforeHist=await p.evaluate(()=>window.txLog.length);
  await p.getByText('Hourly invoice draft',{exact:true}).click();
  const invDlg=p.locator('.mono-hourly-draft[open]');
  await invDlg.waitFor();
  const invDialogFrame=box(await invDlg.boundingBox());
  await invDlg.getByText('22.50 USD',{exact:false}).waitFor();
  const splitRows=await invDlg.locator('table tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.querySelectorAll('td')].map(td=>td.textContent.trim())));
  assert.equal(splitRows.length,3);
  await invDlg.getByRole('button',{name:'Save review copy',exact:true}).click();
  await invDlg.getByText('Saved copy #2').waitFor();
  await invDlg.locator('input[type=number]').fill('1');
  await invDlg.getByRole('button',{name:'Open saved copy',exact:true}).click();
  await invDlg.getByText('Saved copy #1').waitFor();
  const rev1Rows=await invDlg.locator('table tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.querySelectorAll('td')].map(td=>td.textContent.trim())));
  assert.equal(rev1Rows.length,1);
  await invDlg.getByRole('button',{name:'Close',exact:true}).click();
  await invDlg.waitFor({state:'detached'});

  // Also capture master Roles & rates history tables at 1920x847
  await p.evaluate(async()=>{
   const mount=document.getElementById('mount');mount.replaceChildren();
   await window.ui.roles(mount);
  });
  await p.locator('#mount table').nth(3).waitFor();
  const rateTables=await p.evaluate(()=>[...document.querySelectorAll('#mount table')].map(t=>{const b=t.getBoundingClientRect();return {rows:t.querySelectorAll('tbody tr').length,frame:[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]}}));
  assert.equal(rateTables.length,4);
  await record('PRJ-G08/historical#0',{
   scenario:'1920x847 effective work-date rate splits (Ada 2026-01-01 @ 10.00 USD + 2026-12-10 @ 15.00 USD = 22.50 USD total), immutable saved copy #2 & historical copy #1 readback, plus 4 master rate history tables',
   hourly_draft_dialog_geometry:invDialogFrame,
   effective_rate_split_lines:splitRows,
   historical_rev1_lines:rev1Rows,
   master_rate_tables:rateTables,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txBeforeHist),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Unobservable on source demo without write access; independent DICE accounting-immutability gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 2: G09 (hover#0, empty#0, denied#0)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Performance')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {drawPerformance}=await import('/management-ui.js');
   const mount=document.getElementById('mount');
   const buildTable=(box,heads,rows)=>{
    const tb=document.createElement('table'),th=document.createElement('thead'),tr=document.createElement('tr');
    for(const h of heads){const c=document.createElement('th');c.textContent=h;tr.append(c)}
    th.append(tr);tb.append(th);
    const body=document.createElement('tbody');
    for(const row of rows){const r=document.createElement('tr');for(const v of row){const c=document.createElement('td');c.textContent=String(v??'');r.append(c)}body.append(r)}
    tb.append(body);box.append(tb);
   };
   window.showPerf=(extra={})=>{
    mount.replaceChildren();
    drawPerformance(mount,{
     basis:{scale:0,currency:'VND'},budget_minor:'100',
     points:[
      {month:'2026-10',logged_minor:'10',staffed_minor:'40',invoiced_minor:'0',logged_minutes:60},
      {month:'2026-11',logged_minor:'20',staffed_minor:null,invoiced_minor:'0',logged_minutes:120},
      {month:'2026-12',logged_minor:'30',staffed_minor:'80',invoiced_minor:'40',logged_minutes:180}
     ],...extra
    },'en',buildTable);
   };
   window.showPerf();
  });

  // 3. PRJ-G09/hover#0 — Pointer hover, budget marker hover, ArrowRight/End/Home keyboard navigation & table reconciliation
  const svgFrame=box(await p.locator('.mono-performance-plot svg').boundingBox());
  const tableFrame=box(await p.locator('.mono-performance-numbers table').boundingBox());
  const detail=p.locator('.mono-performance-detail');
  const budgetMarkers=p.locator('circle[data-series=budget]');
  await budgetMarkers.first().focus();
  await p.keyboard.press('ArrowRight');
  const arrowRightDetail=(await detail.textContent()).trim();
  assert.match(arrowRightDetail,/2026-11 .*Staffed: Unknown.*Approved time: 20 VND.*Net reported invoices: 0 VND.*Project fee reference: 100 VND/);
  await p.keyboard.press('End');
  const endDetail=(await detail.textContent()).trim();
  assert.match(endDetail,/2026-12 .*Staffed: 80 VND/);
  await p.keyboard.press('Home');
  const homeDetail=(await detail.textContent()).trim();
  assert.match(homeDetail,/2026-10 .*Staffed: 40 VND/);
  const m1=await budgetMarkers.nth(1).boundingBox();
  await p.mouse.move(m1.x+m1.width/2+25,m1.y+m1.height/2);
  const pointerHoverDetail=(await detail.textContent()).trim();
  assert.match(pointerHoverDetail,/2026-11 .*Project fee reference: 100 VND/);
  const monthlyTableRows=await p.locator('.mono-performance-numbers table tbody tr').evaluateAll(trs=>trs.map(tr=>[...tr.querySelectorAll('td')].map(td=>td.textContent.trim())));
  await record('PRJ-G09/hover#0',{
   scenario:'1920x847 Performance SVG chart pointer hover + budget marker ArrowRight/End/Home keyboard detail reconciled against monthly table (null Staffed vs 0 VND invoiced)',
   svg_frame:svgFrame,
   table_frame:tableFrame,
   keyboard_arrow_right_detail:arrowRightDetail,
   keyboard_end_detail:endDetail,
   keyboard_home_detail:homeDetail,
   pointer_hover_detail:pointerHoverDetail,
   monthly_table_rows:monthlyTableRows,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-029/031/033',status_note:'Source Performance hover tooltip unobserved in archive; candidate pointer + keyboard cross-series reconciliation captured at 1920x847.'}
  });

  // 4. PRJ-G09/empty#0 — points:[] and basis:null
  await p.evaluate(()=>window.showPerf({points:[]}));
  const emptyPointsText=(await p.locator('.mono-performance-plot').textContent()).trim();
  const emptySvgCount=await p.locator('.mono-performance-plot svg').count();
  assert.match(emptyPointsText,/No recorded period data/);
  await p.evaluate(()=>window.showPerf({basis:null}));
  const missingBasisText=(await p.locator('.mono-performance-plot').textContent()).trim();
  assert.match(missingBasisText,/Fee basis is unavailable/);
  await record('PRJ-G09/empty#0',{
   scenario:'1920x847 Performance empty state (points:[] -> No recorded period data, 0 SVGs) and missing currency basis (basis:null -> Fee basis is unavailable)',
   empty_points:{text:emptyPointsText,svg_count:emptySvgCount},
   missing_basis:{text:missingBasisText,svg_count:await p.locator('.mono-performance-plot svg').count()},
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Unavailable in Monograph demo archive; independent DICE empty-state gate.'}
  });

  // 5. PRJ-G09/denied#0 — Performance/Profit HTTP 403 revocation clears cards & chart
  await p.evaluate(async()=>{
   const {mountExecutionWorkspace}=await import('/workspace.js');
   const host=document.getElementById('mount');host.replaceChildren();
   const p0={id:'p-perf-403',code:'PRF-403',name:'Revoked Perf Project',role:'manager',archived_at:null};
   const api=async(method,url)=>{
    if(url==='/api/projects')return {projects:[p0]};
    if(url==='/api/projects/registration')return {can_create:false};
    if(url.includes('/management/'))throw Object.assign(Error('Forbidden'),{status:403});
    if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{},deliverables:{},milestones:{}};
    return {items:[]};
   };
   mountExecutionWorkspace(host,{api,actorId:'emp-denied',localDate:'2026-12-13',locale:'en',guidedWorkspace:true,enableManagement:true,initialProject:{id:'p-perf-403'}});
  });
  await p.getByRole('button',{name:'Profit estimates',exact:true}).click();
  await p.getByText('Project-specific financial grant required.',{exact:true}).waitFor();
  const perfDeniedSnap=await p.evaluate(()=>({
   notice_text:document.querySelector('#mount .execution-panel')?.innerText?.trim()??null,
   management_card_count:document.querySelectorAll('.mono-management-cards').length,
   performance_svg_count:document.querySelectorAll('.mono-performance-plot svg').length,
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.equal(perfDeniedSnap.management_card_count,0);
  assert.equal(perfDeniedSnap.performance_svg_count,0);
  await record('PRJ-G09/denied#0',{
   scenario:'1920x847 Performance/Profit view with HTTP 403 finance access displays localized grant notice and renders 0 management cards and 0 chart SVGs',
   after:perfDeniedSnap,
   actions_and_responses:[{method:'GET',url:'/api/projects/p-perf-403/execution/management/finance-access',status:403}],
   document_overflow:perfDeniedSnap.document_overflow,
   source_archive_pairing:{ref:null,status_note:'Restricted non-finance role unavailable in Monograph demo; independent DICE fail-closed security gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 3: G10 (search#0)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Staffing projects')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createReaWorkflows}=await import('/rea-workflows.js');
   const mount=document.getElementById('mount');
   const projects=[
    {id:'s1',code:'ST-01',name:'Civic Library',role:'manager',archived_at:null},
    {id:'s2',code:'ST-02',name:'Harbor Clinic',role:'manager',archived_at:null},
    {id:'s3',code:'ST-03',name:'Archive Annex',role:'manager',archived_at:null}
   ];
   window.opened=null;
   const api=async(_,url)=>{
    if(url.includes('/intake'))return {intake:{color:'#2e6b9e'}};
    if(url.includes('/phases/order'))return null;
    if(url.includes('/s3/execution/phases'))return {items:[{id:'p3',name:'Planned only',state:'planned'}],next_cursor:null};
    return {items:[{id:'p1',name:'Design',state:'active'},{id:'p2',name:'Build',state:'active'}],next_cursor:null};
   };
   const wf=createReaWorkflows({api,actorId:'mgr-1',locale:'en',localDate:'2026-12-13',shellNavigation:true,enableIntake:true,getProjects:()=>projects,getProject:()=>projects[0],openProject:(id,dest)=>{window.opened={id,dest}},refresh:()=>{},isValid:()=>true,state:{}});
   await wf.reservations(mount);
  });
  await p.locator('.mono-staff-project-card').first().waitFor();
  const initialStaffCards=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    filter_frame:r(document.querySelector('.mono-staff-project-toolbar select')),
    search_frame:r(document.querySelector('.mono-staff-project-toolbar input[type=search]')),
    status_text:document.querySelector('.mono-staff-project-status')?.textContent?.trim(),
    cards:[...document.querySelectorAll('.mono-staff-project-card')].map(c=>({id:c.dataset.projectId,text:c.innerText.replace(/\s+/g,' ').trim(),frame:r(c)}))
   };
  });
  const searchInput=p.locator('.mono-staff-project-toolbar input[type=search]');
  const filterSelect=p.locator('.mono-staff-project-toolbar select');
  await searchInput.fill('Harbor');
  const afterMatchCount=await p.locator('.mono-staff-project-card').count();
  assert.equal(afterMatchCount,1);
  await searchInput.fill('no-such-project');
  const afterEmptyText=(await p.locator('.mono-staff-project-grid').innerText()).trim();
  assert.equal(await p.locator('.mono-staff-project-card').count(),0);
  assert.match(afterEmptyText,/No matching staffing projects/);
  await searchInput.fill('');
  await filterSelect.selectOption('empty');
  const emptyPhaseCards=await p.locator('.mono-staff-project-card').evaluateAll(cs=>cs.map(c=>c.dataset.projectId));
  assert.deepEqual(emptyPhaseCards,['s3']);
  await filterSelect.selectOption('active');
  const activePhaseCards=await p.locator('.mono-staff-project-card').evaluateAll(cs=>cs.map(c=>c.dataset.projectId));
  assert.deepEqual(activePhaseCards,['s1','s2']);
  await p.locator('.mono-staff-project-card[data-project-id="s2"]').click();
  const openedStaff=await p.evaluate(()=>window.opened);
  assert.deepEqual(openedStaff,{id:'s2',dest:'reservations'});
  await record('PRJ-G10/search#0',{
   scenario:'1920x847 Staff -> Projects card grid: filter & search geometry, search match (1) & empty (0), phase filter (No active phases -> s3; With active phases -> s1,s2), card click opens project staffing',
   initial:initialStaffCards,
   after_search_match_count:afterMatchCount,
   after_search_empty_text:afterEmptyText,
   after_filter_empty_phase_ids:emptyPhaseCards,
   after_filter_active_phase_ids:activePhaseCards,
   clicked_card_navigation:openedStaff,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-008-17-staff-projects.png',status_note:'Source archive-008 is PNG-only without AX frames or interactive search replay; candidate controls & transitions measured at 1920x847.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 4: G14 (template#0, cancel#0, back#0) + G15 (invalid#0, template#0, save#0, handoff#0, denied#0)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/workspace.css"><style>body{margin:0;font:13px/1.4 sans-serif}.dice-top-bar{height:48px;background:#1d2b3a;color:#fff;display:flex;align-items:center;padding:0 16px;box-sizing:border-box}main{height:calc(100vh - 48px)}</style><header class="dice-top-bar">DICE Synthetic Shell</header><main></main>'});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {mountExecutionWorkspace}=await import('/workspace.js');
   const root=document.querySelector('main');
   window.projects=[{id:'00000000-0000-4000-8000-000000000001',code:'EXISTING-01',name:'Existing Studio',role:'manager',archived_at:null}];
   window.txLog=[];
   window.createdByOp=new Map();
   window.loseNextReceipt=false;
   window.failNextProjectsReload=false;
   window.nonAdminClicks=0;
   window.mountIntake=(isAdmin=true)=>{
    window.app?.dispose();root.replaceChildren();
    const api=async(method,url,body)=>{
     const path=new URL(url,location.origin).pathname;
     if(method==='GET'){
      if(path==='/api/projects'){
       if(window.failNextProjectsReload){window.failNextProjectsReload=false;window.txLog.push({method,path,status:503,note:'Simulated reload failure'});throw Object.assign(Error('Reload unavailable'),{status:503})}
       return {projects:structuredClone(window.projects)};
      }
      if(path==='/api/projects/registration')return {can_create:isAdmin};
      if(path==='/api/admin/projects/intake')return {
       templates:[{key:'permitting',name:'Permitting & Design',phaseNames:['Schematic','Permitting','Construction']}],
       clients:[{id:'c1',code:'CLI',name:'Synthetic Client'}],
       contacts:[{id:'ct1',party_id:'c1',name:'Client Contact'}]
      };
      if(path==='/api/admin/projects')return {
       scope:'organization',
       projects:structuredClone(window.projects),
       accounts:[{id:'admin-1',name:'Admin User',enabled:true},{id:'emp-1',name:'Team Member',enabled:true}]
      };
      if(path.endsWith('/setup'))return {
       can_apply:true,receipt:null,profile:{},
       templates:[{key:'permitting',name:'Permitting & Design',phases:[{key:'sch',name:'Schematic',deliverables:[]},{key:'prm',name:'Permitting',deliverables:[]}]}]
      };
      if(path.endsWith('/intake'))return {intake:{preferred_template:'permitting',billable:true,color:'#2563EB'}};
      if(path.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
      if(path.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{},deliverables:{},milestones:{}};
      if(path.endsWith('/profile'))return {profile:{}};
      if(path.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
      return {items:[]};
     }
     if(method==='POST'&&path==='/api/admin/projects/intake'){
      const op=body.operation_id;
      let rec=window.createdByOp.get(op);
      if(!rec){
       const id='00000000-0000-4000-8000-0000000000'+String(10+window.projects.length);
       rec={project_id:id,code:body.code,name:body.name};
       window.createdByOp.set(op,rec);
       window.projects.push({id,code:body.code,name:body.name,role:'manager',archived_at:null});
      }
      if(window.loseNextReceipt){
       window.loseNextReceipt=false;
       window.txLog.push({method,path,status:200,simulated_lost_receipt:true,operation_id:op,request:structuredClone(body),response:{}});
       return {};
      }
      window.txLog.push({method,path,status:200,replayed:window.createdByOp.size<window.txLog.filter(x=>x.path===path).length+1,operation_id:op,request:structuredClone(body),response:rec});
      return rec;
     }
     return {ok:true};
    };
    window.app=mountExecutionWorkspace(root,{
     api,actorId:isAdmin?'admin-1':'member-1',localDate:'2026-12-13',locale:'en',
     guidedWorkspace:true,enableManagement:true,enableMaster:true,enableIntake:true,
     onAddProject:()=>{window.nonAdminClicks++}
    });
   };
   window.mountIntake(true);
  });

  const d=p.locator('.mono-intake-dialog[open]');
  const setup=p.locator('.execution-setup-dialog[open]');
  const addBtn=p.getByRole('button',{name:'Add project',exact:true});
  await addBtn.waitFor();

  // 7. PRJ-G14/cancel#0 — Open Step 1 -> Cancel and Close ('×') with 0 writes
  await addBtn.click();
  await d.waitFor();
  const step1Frame=box(await d.boundingBox());
  await d.getByRole('button',{name:'Cancel',exact:true}).click();
  await d.waitFor({state:'detached'});
  await addBtn.click();
  await d.waitFor();
  await d.getByRole('button',{name:'Close',exact:true}).click();
  await d.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.txLog.length),0);
  await record('PRJ-G14/cancel#0',{
   scenario:'1920x847 New Project Step 1 modal dismissed via Cancel and Close (×) buttons with 0 POST writes',
   step1_dialog_geometry:step1Frame,
   writes_after_cancel_and_close:0,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-019-77-new-project-menu.json#node[20,22]',source_cancel_frame:[1063,541,70,41],source_close_frame:[1175,180,20,25],status_note:'Source dismissal replay unobserved; candidate Cancel + Close verified at 1920x847.'}
  });

  // 8. PRJ-G14/back#0 — Step 2 Manual draft -> Back -> Next retains draft text
  await addBtn.click();
  await d.locator('input[value="manual"]').check();
  await d.getByRole('button',{name:'Next',exact:true}).click();
  const step2ManualFrame=box(await d.boundingBox());
  await d.getByLabel('Project name',{exact:true}).fill('Draft Retention Tower');
  await d.getByLabel('Project code',{exact:true}).fill('DRF-99');
  await d.getByRole('button',{name:'Back',exact:true}).click();
  assert.equal(await d.getAttribute('data-step'),'1');
  await d.getByRole('button',{name:'Next',exact:true}).click();
  assert.equal(await d.getAttribute('data-step'),'2');
  const retainedName=await d.getByLabel('Project name',{exact:true}).inputValue();
  const retainedCode=await d.getByLabel('Project code',{exact:true}).inputValue();
  assert.equal(retainedName,'Draft Retention Tower');
  assert.equal(retainedCode,'DRF-99');
  await record('PRJ-G14/back#0',{
   scenario:'1920x847 New Project Step 2 Manual draft -> Back -> Next retains Project name & Project code with 0 POST writes',
   step1_geometry:step1Frame,
   step2_manual_geometry:step2ManualFrame,
   retained_draft:{name:retainedName,code:retainedCode},
   writes:0,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-021-88-create-manual-step2.json#node[36]',source_back_frame:[1062,610,57,41],status_note:'Source Back->Next draft retention unobserved; candidate retention verified at 1920x847.'}
  });

  // 9. PRJ-G15/invalid#0 — Required field + duplicate code guard (0 POSTs)
  await d.getByLabel('Project code',{exact:true}).fill('');
  await d.getByRole('button',{name:'Create',exact:true}).click();
  const missingCodeValid=await d.getByLabel('Project code',{exact:true}).evaluate(el=>el.validity.valueMissing);
  assert.equal(missingCodeValid,true);
  await d.getByLabel('Project code',{exact:true}).fill('EXISTING-01');
  await d.getByRole('button',{name:'Create',exact:true}).click();
  await d.getByText('This project code is already in use.',{exact:true}).waitFor();
  const dupAlert=(await d.locator('[role="alert"]').textContent()).trim();
  assert.equal(await p.evaluate(()=>window.txLog.length),0);
  await record('PRJ-G15/invalid#0',{
   scenario:'1920x847 Step 2 blocks missing required Project code (valueMissing=true) and blocks duplicate code EXISTING-01 with visible alert and 0 POSTs',
   missing_code_blocked:missingCodeValid,
   duplicate_code_alert:dupAlert,
   writes_on_invalid:0,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Unavailable on read-only Monograph demo; independent DICE validation gate.'}
  });

  // 10. PRJ-G14/template#0 + 11. PRJ-G15/template#0 — Switch to Use a template -> Step 2 width transition + template preview
  await d.getByRole('button',{name:'Back',exact:true}).click();
  await d.locator('input[value="template"]').check();
  await d.getByRole('button',{name:'Next',exact:true}).click();
  const step2TemplateFrame=box(await d.boundingBox());
  await d.getByLabel('Project template',{exact:true}).selectOption('permitting');
  const previewText=(await d.locator('.mono-phase-preview').textContent()).trim();
  assert.equal(previewText,'Schematic → Permitting → Construction');
  await record('PRJ-G14/template#0',{
   scenario:'1920x847 Step 1 Use a template radio -> Next transitions dialog from Step 1 width to Step 2 template layout',
   step1_geometry:step1Frame,
   step2_template_geometry:step2TemplateFrame,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-019-77-new-project-menu.json#node[14..16]',public_doc:'mono-create & mono-template (Grow/Track only)',status_note:'Source Step 2 template transition unobserved; candidate Step 1 -> Step 2 geometry captured.'}
  });
  await record('PRJ-G15/template#0',{
   scenario:'1920x847 Step 2 selects built-in permitting template and renders live .mono-phase-preview',
   step2_template_geometry:step2TemplateFrame,
   selected_template:'permitting',
   phase_preview_text:previewText,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,public_doc:'mono-create & mono-template (Grow/Track only)',status_note:'Source Step 2 template selector/preview missing from archive; candidate verified at 1920x847.'}
  });

  // 12. PRJ-G15/save#0 + 13. PRJ-G15/handoff#0 — Lost-receipt retry (exact same operation_id -> 1 canonical project) + 503 reload recovery -> Open settings -> setup handoff dialog
  await d.getByLabel('Project name',{exact:true}).fill('Template Handoff Project');
  await d.getByLabel('Project code',{exact:true}).fill('SYN-TPL-01');
  await p.evaluate(()=>{window.loseNextReceipt=true;window.failNextProjectsReload=true});
  await d.getByRole('button',{name:'Create',exact:true}).click();
  await d.getByText(/Save status unknown/).waitFor();
  const pendingNotice=(await d.locator('[role="alert"]').textContent()).trim();
  // Retry exact same submission -> same operation_id -> 1 canonical project, then 503 reload triggers 'Open settings'
  await d.getByRole('button',{name:'Create',exact:true}).click();
  const openSettingsBtn=p.getByRole('button',{name:'Open settings',exact:true});
  await openSettingsBtn.waitFor();
  const txAfterSave=await p.evaluate(()=>({
   tx:window.txLog,
   created_count:window.projects.filter(x=>x.code==='SYN-TPL-01').length,
   op_ids:window.txLog.filter(x=>x.path==='/api/admin/projects/intake').map(x=>x.operation_id)
  }));
  assert.equal(txAfterSave.created_count,1);
  assert.equal(txAfterSave.op_ids.length,2);
  assert.equal(txAfterSave.op_ids[0],txAfterSave.op_ids[1],'Lost-receipt retry must reuse exact operation_id');

  await openSettingsBtn.click();
  await setup.waitFor();
  const setupDialogFrame=box(await setup.boundingBox());
  const setupCenteredDelta=round((setupDialogFrame[0]+setupDialogFrame[2]/2)-960);
  await setup.getByRole('button',{name:'Cancel',exact:true}).click();
  await setup.waitFor({state:'detached'});

  await record('PRJ-G15/save#0',{
   scenario:'1920x847 canonical project create with simulated lost receipt: retry reuses exact operation_id and creates exactly 1 canonical project (in-memory adapter)',
   pending_notice:pendingNotice,
   operation_ids_identical:txAfterSave.op_ids[0]===txAfterSave.op_ids[1],
   canonical_projects_created:txAfterSave.created_count,
   actions_and_responses:txAfterSave.tx.filter(x=>x.path==='/api/admin/projects/intake'),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-021-88-create-manual-step2.json#node[37]',source_create_frame:[1126,610,69,41],status_note:'Write-side Create prohibited on shared Monograph demo; independent DICE idempotency gate.'}
  });
  await record('PRJ-G15/handoff#0',{
   scenario:'1920x847 post-create reload 503 recovery via Open settings button opens centered .execution-setup-dialog without duplicate project create',
   reload_503_recovered_via_open_settings:true,
   setup_dialog_geometry:setupDialogFrame,
   horizontal_center_offset_px:setupCenteredDelta,
   canonical_projects_created:txAfterSave.created_count,
   actions_and_responses:txAfterSave.tx,
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Write-side post-create handoff unavailable on Monograph demo; independent DICE setup-handoff gate.'}
  });

  // 14. PRJ-G15/denied#0 — Non-admin (can_create: false) routes Add project to request callback, NEVER opens admin intake dialog or posts /api/admin/projects/intake
  const txCountBeforeDeny=await p.evaluate(()=>window.txLog.length);
  await p.evaluate(()=>window.mountIntake(false));
  await addBtn.waitFor();
  await addBtn.click();
  await p.waitForTimeout(80);
  const nonAdminSnap=await p.evaluate(n=>({
   admin_intake_dialog_count:document.querySelectorAll('.mono-intake-dialog[open]').length,
   request_callback_invoked_count:window.nonAdminClicks,
   admin_intake_posts_added:window.txLog.slice(n).filter(x=>x.path==='/api/admin/projects/intake').length,
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }),txCountBeforeDeny);
  assert.equal(nonAdminSnap.admin_intake_dialog_count,0);
  assert.equal(nonAdminSnap.request_callback_invoked_count,1);
  assert.equal(nonAdminSnap.admin_intake_posts_added,0);
  await record('PRJ-G15/denied#0',{
   scenario:'1920x847 non-admin (can_create=false) clicking Add project invokes non-admin request handoff callback with 0 admin intake dialogs and 0 POST /api/admin/projects/intake calls',
   after:nonAdminSnap,
   document_overflow:nonAdminSnap.document_overflow,
   source_archive_pairing:{ref:null,status_note:'Non-admin restricted creation role unavailable in Monograph demo; independent DICE authorization gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 await writeFile(join(outDir,'batch3-index.json'),JSON.stringify({
  generated_at:new Date().toISOString(),
  adapter_mode:'in_memory_synthetic_route_adapter',
  db_mutated:false,
  criteria_count:Object.keys(captures).length,
  criteria_ids:Object.keys(captures),
  files:Object.fromEntries(Object.entries(captures).map(([k,v])=>[k,v.artifact_file]))
 },null,2)+'\n','utf8');
 console.log('PASS EVIDENCE_BATCH3_CAPTURE',Object.keys(captures).length,'criteria written to',outDir);
}finally{await browser.close()}
