import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

// Dedicated executable browser capture suite for First Batch (15 Projects criteria):
// PRJ-G01: other_area, back, compact
// PRJ-G03: week, today, scroll, empty
// PRJ-G04: phase, overlap, milestone, hover, resize
// PRJ-G13: zero, range, hover
// Uses real product modules + workspace.css with synthetic project fixtures (no network/DB/product edits).

const focused=process.argv[3]==='--g03-only';
if(process.argv[2]?.startsWith('--'))throw Error('Supply a fresh output directory before the option');
if(process.argv[3]&&!focused)throw Error('Expected output directory followed by optional --g03-only');
const outDir=resolve(process.argv[2]??new URL('../../evidence-capture-projects-batch1',import.meta.url).pathname);
await mkdir(outDir,{recursive:!focused});

const round=n=>Math.round(n*10)/10;
const box=r=>r?[round(r.x),round(r.y),round(r.width),round(r.height)]:null;
const srcAsset=file=>readFile(new URL('../apps/web/project-execution/'+file,import.meta.url),'utf8');
const cssText=await srcAsset('workspace.css');
const captures={};
const record=async(criterionId,payload)=>{
 const slug=criterionId.replace(/[^a-zA-Z0-9_-]+/g,'_');
 const filename=slug+'.json';
 const artifact={criterion_id:criterionId,captured_at:new Date().toISOString(),fixture:'synthetic_local_browser',artifact_file:focused?filename:'evidence-capture-projects-batch1/'+filename,...payload};
 captures[criterionId]=artifact;
 await writeFile(join(outDir,filename),JSON.stringify(artifact,null,2)+'\n','utf8');
};

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 if(focused)await captureG03();
 else await captureFullBatch();
 const indexFile=join(outDir,'batch1-index.json');
 await writeFile(indexFile,JSON.stringify({
  generated_at:new Date().toISOString(),
  criteria_count:Object.keys(captures).length,
  criteria_ids:Object.keys(captures),
  files:Object.fromEntries(Object.entries(captures).map(([k,v])=>[k,v.artifact_file]))
 },null,2)+'\n','utf8');
 console.log('PASS EVIDENCE_BATCH1_CAPTURE',Object.keys(captures).length,'criteria written to',outDir);
}finally{await browser.close()}

async function ganttPage(p){
  await p.route('**/*',route=>route.abort());
  await p.setContent('<!doctype html><meta charset=utf-8><style>body{margin:0;font:13px/1.4 sans-serif}.dice-top-bar{height:48px;background:#1d2b3a}.shell{display:flex;height:calc(100vh - 48px)}.rail{width:225px;flex:0 0 225px}.content{flex:1;min-width:0;padding:0 20px;box-sizing:border-box}</style><div class="dice-top-bar"></div><div class="shell dice-execution execution-monograph"><div class="rail"></div><main class="content"></main></div>');
  await p.addStyleTag({content:cssText});
  const dataUrl=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
  const js=(await srcAsset('rea-workflows.js')).replace("'./monograph-shell.js'",JSON.stringify(dataUrl(await srcAsset('monograph-shell.js'))));
  return dataUrl(js);
}

// Focused host follow-up. Supply a fresh output folder and --g03-only.
// Keep source raster measurements independent from these CSS/DOM observations.
async function captureG03(){
 const p=await browser.newPage({viewport:{width:1920,height:847},locale:'en-US',serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 const moduleUrl=await ganttPage(p);
 // The isolated shell has no host theme. Supply opaque sticky surfaces and a visible rule.
 await p.addStyleTag({content:':root{--surface:#fff;--accent:#3268db;--line:#ddd;--soft:#f7f7f7;--muted:#555}'});
 await p.evaluate(async url=>{
  const {createReaWorkflows}=await import(url);
  const state={timelineScale:'day',timelineStart:'2026-12-14',timelineSort:'az'};
  const projects=Array.from({length:33},(_,i)=>({id:String(i+1),code:String(23001+i),role:'member',name:i?'Fixture '+i:'001 Fixed Fee Project'}));
  const api=async(method,path)=>{
   if(method!=='GET')throw Error('Unexpected fixture write');
   if(path.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
   if(path.endsWith('/management/summary'))return {coverage:{matching_currency:true,phases:1,budgeted:1},totals:{budget_minor:'45000000',logged_value_minor:'3090000'},phases:[]};
   if(path.includes('/dashboard?'))return {milestones:{},deliverables:{}};
   throw Error('Unexpected fixture route '+path);
  };
  await createReaWorkflows({api,state,shellNavigation:true,enableManagement:true,locale:'en',localDate:'2026-12-13',
   getProjects:()=>projects,isValid:()=>true}).portfolio(document.querySelector('main'),null,()=>{});
 },moduleUrl);
 const wrap=p.locator('.mono-gantt-wrap'),search=p.getByLabel('Search projects',{exact:true});
 const common={version:browser.version(),locale:'en-US',role:'synthetic member',localDate:'2026-12-13',viewport:[1920,847],
  notes:'Synthetic read-only API. CSS pixels. Source viewport and DOM focus unknown. No permission transitions.'};
 async function read(label){
  await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
  const snap=await p.evaluate(()=>{
   const one=s=>document.querySelector(s),many=s=>[...document.querySelectorAll(s)];
   const rect=n=>n?.getBoundingClientRect(),xy=n=>n?[rect(n).x,rect(n).y]:null;
   const w=one('.mono-gantt-wrap'),q=one('.mono-list-header input'),header=one('.mono-list-header');
   const first=one('.mono-project-label'),dates=many('.mono-date-band'),active=document.activeElement;
   const left=Math.max(rect(w).left,rect(header).right),right=Math.min(innerWidth,rect(w).right);
   const visible=n=>n&&rect(n).right>left&&rect(n).left<right;
   const day=n=>n?.title.slice(0,10)??null;
   const today=one('.mono-date-band.mono-current'),rule=one('.mono-today-line');
   return {css:[innerWidth,innerHeight],dpr:devicePixelRatio,documentOverflow:document.documentElement.scrollWidth>innerWidth,
    scroll:[w.scrollLeft,w.scrollTop],extent:[w.scrollWidth-w.clientWidth,w.scrollHeight-w.clientHeight],
    search:xy(q),value:q.value,focus:{tag:active.tagName,aria:active.getAttribute('aria-label'),isSearch:active===q},
    heading:header.querySelector('strong').textContent,rows:many('.mono-gantt-row').length,selected:many('.mono-project-label[aria-current=true]').length,
    fees:many('.mono-fee-ring').length,sort:one('.mono-project-controls select').value,scale:one('.mono-gantt').dataset.scale,
    label:xy(first),date:xy(dates[0]),head:xy(one('.mono-gantt-head')),range:[left,right],origin:day(dates[0]),
    firstVisible:day(dates.find(visible)),firstFullyVisible:day(dates.find(n=>rect(n).left>=left&&rect(n).right<=right)),
    marker:day(today),markerVisible:!!visible(today),markerXY:xy(today),ruleXY:xy(rule),ruleColor:rule?getComputedStyle(rule).backgroundColor:null,todayControl:many('.rea-toolbar button').some(n=>n.textContent==='Today'),
    blankText:one('.mono-gantt-filler')?.textContent.trim()??null,placeholderCount:many('.mono-project-output > p').length};
  });
  snap.image=label+'.png';
  await p.screenshot({path:join(outDir,snap.image)});
  await writeFile(join(outDir,label+'.json'),JSON.stringify(snap,null,2)+'\n');
  return snap;
 }
 const initial=await read('01-dec14');
 await p.getByRole('button',{name:'Today',exact:true}).click();
 const restored=await read('02-today');
 await record('PRJ-G03/today#1',{...common,scenario:'Dec 14 start, Dec 13 offscreen, click Today',initial,restored});
 const token='rea_no_match_20261213';
 await search.fill(token);
 const empty=await read('03-empty');
 await search.press('Escape');
 const escape=await read('04-escape');
 await record('PRJ-G03/empty#0',{...common,scenario:'Zero matches, then keyboard Escape. Inspect screenshot for clear X separately.',empty,escape});
 if(escape.value)await search.fill('');
 async function wheel(width){
  await p.setViewportSize({width,height:847});
  await wrap.evaluate(w=>{w.scrollTop=0;w.scrollLeft=0});
  await wrap.hover();
  const before=await read(width+'-before');
  await p.mouse.wheel(0,320);
  await p.waitForFunction(()=>document.querySelector('.mono-gantt-wrap').scrollTop>0);
  const vertical=await read(width+'-y');
  await p.mouse.wheel(240,0);
  if(before.extent[0]>0)await p.waitForFunction(()=>document.querySelector('.mono-gantt-wrap').scrollLeft>0);
  const horizontal=await read(width+'-xy');
  return {before,vertical,horizontal,xMotion:horizontal.scroll[0]>vertical.scroll[0]};
 }
 const wide=await wheel(1920),narrow=await wheel(1000);
 await record('PRJ-G03/scroll#0',{...common,scenario:'Wheel Y then X with separate readbacks. No horizontal finding on clamped axis.',
  playwrightWheel:[[0,320],[240,0]],sourceNativeWheel:[[0,-320],[-240,0]],wide,narrow});
 assert.deepEqual(errors,[]);
 assert.equal(initial.firstVisible,'2026-12-14');
 assert.equal(initial.marker,null);
 assert.equal(restored.marker,'2026-12-13');
 assert.ok(restored.markerVisible&&restored.ruleXY);
 assert.notEqual(restored.ruleColor,'rgba(0, 0, 0, 0)');
 for(const s of [initial,restored,empty]){
  assert.equal(s.sort,'az');assert.equal(s.scale,'day');assert.equal(s.documentOverflow,false);
 }
 assert.equal(initial.rows,33);assert.equal(restored.rows,33);assert.equal(restored.fees,33);
 assert.equal(empty.value,token);assert.equal(empty.focus.isSearch,true);
 assert.equal(empty.heading,'PROJECTS (0)');assert.equal(empty.rows+empty.selected+empty.fees,0);
 assert.equal(empty.blankText,'');assert.equal(empty.placeholderCount,0);
 assert.ok(empty.todayControl&&empty.markerVisible&&empty.ruleXY);
 assert.equal(empty.firstVisible,restored.firstVisible);
 assert.equal(escape.value,'');assert.equal(escape.rows,33);
 assert.ok(narrow.xMotion);
 for(const {before:b,vertical:v,horizontal:h,xMotion} of [wide,narrow]){
  assert.deepEqual(v.search,b.search);assert.deepEqual(v.date,b.date);
  assert.equal(v.head[1],b.head[1]);assert.equal(h.head[1],b.head[1]);
  assert.equal(v.label[1]-b.label[1],-v.scroll[1]);
  if(xMotion){
   const dx=v.scroll[0]-h.scroll[0];
   assert.deepEqual(h.label,v.label);assert.deepEqual(h.search,v.search);
   assert.ok(Math.abs(h.date[0]-v.date[0]-dx)<0.1);assert.ok(Math.abs(h.ruleXY[0]-v.ruleXY[0]-dx)<0.1);
  }
 }
 await p.close();
}

async function captureFullBatch(){
 // =========================================================================
 // PART A: Full Monograph Shell Workspace (PRJ-G01: other_area, back, compact)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>body{margin:0;font:13px/1.4 sans-serif}.dice-top-bar{height:48px;background:#1d2b3a;color:#fff;display:flex;align-items:center;padding:0 16px;box-sizing:border-box}main{height:calc(100vh - 48px)}</style><header class="dice-top-bar">DICE Synthetic Shell</header><main></main>'});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.addStyleTag({content:cssText});
  await p.evaluate(async()=>{
   const {mountExecutionWorkspace}=await import('/workspace.js');
   const active=Array.from({length:16},(_,i)=>{
    const id=String(i+1).padStart(2,'0');
    return {id,code:'P'+id,name:'Studio '+id,role:'manager',archived_at:null};
   });
   const archive=['a','b'].map(id=>({id,code:'A'+id.toUpperCase(),name:'Archive '+id,role:'manager',archived_at:'2026-01-01'}));
   const projects=[...active,...archive];
   const makeUtilRows=months=>months.map((month,i)=>({
    month,approved_minutes:i===0?120:0,billable_minutes:i===0?60:0,nonbillable_minutes:i===0?60:0,unknown_minutes:0,
    available_minutes:240,approved_utilization_percent:i===0?50:0,declared_billable_share_percent:i===0?50:null,coverage_days:30,calendar_days:30
   }));
   const api=async(method,url)=>{
    if(method!=='GET')throw Error('Unexpected write '+url);
    if(url==='/api/projects')return {projects};
    if(url==='/api/projects/registration')return {can_create:true};
    if(url.includes('/utilization?')){
     const q=new URL('http://x'+url).searchParams;
     const months=['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'].slice(-Number(q.get('months')||6));
     const rows=makeUtilRows(months);
     return {
      scope:'own_active_accessible_projects',authorized_people:1,
      totals:{approved_minutes:120,billable_minutes:60,nonbillable_minutes:60,unknown_minutes:0,available_minutes:240*rows.length,approved_utilization_percent:Math.round(120/(240*rows.length)*100),coverage_days:30*rows.length,calendar_days:30*rows.length},
      rows,personal_logged:{basis:'own_nonvoid_active_current_project_flags',totals:{logged_minutes:120,billable_minutes:60,nonbillable_minutes:60,unclassified_minutes:0,excluded_minutes:0,eligible_minutes:120,utilization_percent:50},rows:rows.map((r,i)=>({month:r.month,logged_minutes:i===0?120:0,billable_minutes:i===0?60:0,nonbillable_minutes:i===0?60:0,unclassified_minutes:0,excluded_minutes:0,eligible_minutes:i===0?120:0,utilization_percent:i===0?50:null}))}
     };
    }
    if(url.endsWith('/baselines/preview')){
     return {snapshot:{phases:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20'}],nodes:[{id:'m1',kind:'milestone',name:'Permit',state:'planned',forecast_finish:'2026-12-18'}]}};
    }
    if(url.endsWith('/management/summary'))return {basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'84000',logged_value_minor:'21000'},phases:[{id:'ph1',approved_minutes:120,fee_used_percent:25}],contracts:[]};
    if(url.endsWith('/management/finance-access'))return {can_write:true};
    if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{active:1},deliverables:{},milestones:{}};
    if(url.endsWith('/profile'))return {profile:{}};
    if(url.endsWith('/intake'))return {intake:{color:'#2e6b9e',billable:true}};
    if(url.endsWith('/phases/order'))return {revision:0,phase_ids:['ph1'],can_write:true};
    if(url.includes('/phases'))return {items:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20'}],next_cursor:null};
    if(url.includes('/work-records'))return {items:[],next_cursor:null};
    if(url.includes('/weekly-staffing'))return {project_id:'01',scope:'active_project_members',start_date:'2026-12-07',items:[]};
    if(url.endsWith('/people'))return {items:[{id:'lead-1',name:'Synthetic Lead'}]};
    if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[{object_id:'t1',title:'Task one',status:'open'}]}}};
    if(url.includes('/admin/projects/master-data/parties'))return {parties:[{id:'org1',code:'CLI1',display_name:'Synthetic Client',party_type:'company',is_client:true,is_consultant:false,active:true,revision:1}],contacts:[]};
    if(url.includes('/admin/projects/master-data/roles'))return {roles:[],rates:[],people:[],assignments:[]};
    if(url.includes('/workforce'))return {scope:'own',people:[]};
    return {items:[]};
   };
   window.app=mountExecutionWorkspace(document.querySelector('main'),{
    api,actorId:'lead-1',localDate:'2026-12-12',locale:'en',
    guidedWorkspace:true,enableManagement:true,enableMaster:true,enableIntake:true,enableWorkforce:true,enableFinanceReports:true
   });
  });

  // 1. PRJ-G01/other_area#1 — Area switching across all rail areas including Analytics (firmUtilization)
  const railButtons=p.locator('.mono-area-rail button');
  await railButtons.first().waitFor();
  const railSnapshot=await p.evaluate(()=>[...document.querySelectorAll('.mono-area-rail button')].map(b=>{
   const r=b.getBoundingClientRect();
   return {label:b.textContent.trim(),pressed:b.getAttribute('aria-pressed'),frame:[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]};
  }));
  const areaTransitions=[];
  const measureMain=()=>p.evaluate(()=>{
   const main=document.querySelector('.execution-main')?.getBoundingClientRect();
   const heading=document.querySelector('.execution-main header h2')?.textContent?.trim()??null;
   const subViews=[...document.querySelectorAll('.rea-operations-nav button')].map(b=>b.textContent.trim());
   const svg=document.querySelector('.mono-util-month-chart svg')?.getBoundingClientRect();
   const kpis=document.querySelectorAll('.mono-util-kpis [data-metric]').length;
   const tables=document.querySelectorAll('.execution-main table').length;
   const cards=document.querySelectorAll('.mono-staff-project-card').length;
   const gantt=document.querySelector('.mono-gantt-wrap')?.getBoundingClientRect();
   return {
    heading,
    sidebar_sub_views:subViews,
    main_frame:main?[Math.round(main.x*10)/10,Math.round(main.y*10)/10,Math.round(main.width*10)/10,Math.round(main.height*10)/10]:null,
    document_overflow:document.documentElement.scrollWidth>innerWidth,
    gantt_frame:gantt?[Math.round(gantt.x*10)/10,Math.round(gantt.y*10)/10,Math.round(gantt.width*10)/10,Math.round(gantt.height*10)/10]:null,
    analytics_svg_frame:svg?[Math.round(svg.x*10)/10,Math.round(svg.y*10)/10,Math.round(svg.width*10)/10,Math.round(svg.height*10)/10]:null,
    analytics_kpi_count:kpis,
    table_count:tables,
    staff_card_count:cards
   };
  });
  for(const item of railSnapshot){
   await p.locator('.mono-area-rail button').filter({hasText:item.label}).first().click();
   await p.waitForTimeout(100);
   areaTransitions.push({area:item.label,sub_view:'default',...(await measureMain())});
   if(item.label==='Analytics'){
    await p.locator('.rea-operations-nav button[data-rea-view="firmUtilization"]').click();
    await p.locator('.mono-util-month-chart svg').waitFor();
    areaTransitions.push({area:'Analytics',sub_view:'Utilization',...(await measureMain())});
   }
  }
  const analyticsEntry=areaTransitions.find(x=>x.analytics_svg_frame);
  assert.ok(analyticsEntry,'Analytics area must render utilization SVG chart');
  assert.equal(analyticsEntry.analytics_kpi_count,6);
  assert.equal(analyticsEntry.document_overflow,false);
  await record('PRJ-G01/other_area#1',{
   viewport:[1920,847],
   scenario:'Synthetic 18-project Monograph shell at 1920x847 switching across all left-rail areas including Analytics (firmUtilization)',
   rail_controls:railSnapshot,
   area_transitions:areaTransitions,
   source_comparison_note:'Source archive-000 has static 64x56 rail links without live switch sequence; candidate now has full 1920x847 Analytics SVG/KPI/table geometry in addition to MONO_SHELL.'
  });

  // Switch back to Projects for PRJ-G01/back#0 and PRJ-G01/compact#0
  await p.locator('.mono-area-rail button').filter({hasText:'Projects'}).first().click();
  const row=id=>p.locator(`.mono-project-label[data-project-id="${id}"]`);
  const search=p.getByRole('searchbox');
  const sort=p.getByRole('combobox',{name:'Sort by',exact:true});
  const chooser=p.locator('.execution-main>header select');
  const back=p.getByRole('button',{name:'Back to projects',exact:true});
  const wrap=p.locator('.mono-gantt-wrap');
  await row('09').waitFor();

  // 2. PRJ-G01/back#0 — 1920x847 filter/sort/scroll -> Enter open -> Back to projects return
  await search.fill('Studio');
  await sort.selectOption('codeDesc');
  const beforeBack=await row('09').evaluate(node=>{
   const scroller=node.closest('.mono-gantt-wrap');
   const sticky=scroller.querySelector('.mono-gantt-head');
   scroller.scrollTop+=node.getBoundingClientRect().top-sticky.getBoundingClientRect().bottom-30;
   scroller.scrollLeft=80;
   const r=node.getBoundingClientRect();
   return {scroll:[scroller.scrollTop,scroller.scrollLeft],row_frame:[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]};
  });
  await row('09').evaluate(n=>n.focus({preventScroll:true}));
  await p.keyboard.press('Enter');
  await back.waitFor();
  const insideProject=await p.evaluate(()=>{
   const b=document.querySelector('button[aria-label="Back to projects"], .mono-back-projects')??[...document.querySelectorAll('button')].find(x=>x.textContent.trim()==='Back to projects');
   const r=b?.getBoundingClientRect();
   return {back_frame:r?[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]:null,focused_text:document.activeElement?.textContent?.trim()??null};
  });
  assert.equal(insideProject.focused_text,'Back to projects');
  await back.press('Enter');
  await row('09').waitFor();
  await p.waitForFunction(()=>document.activeElement?.dataset?.projectId==='09');
  const afterBack=await p.evaluate(()=>{
   const scroller=document.querySelector('.mono-gantt-wrap');
   const active=document.activeElement;
   const r=active?.getBoundingClientRect();
   const cur=document.querySelector('.mono-project-output [aria-current=true]');
   return {
    scroll:[scroller.scrollTop,scroller.scrollLeft],
    focused_project_id:active?.dataset?.projectId??null,
    aria_current_id:cur?.dataset?.projectId??null,
    row_frame:r?[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]:null,
    search_value:document.querySelector('.execution-main input[type=search]')?.value??null,
    sort_value:document.querySelector('select[aria-label="Sort by"]')?.value??null,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.deepEqual(afterBack.scroll,beforeBack.scroll);
  assert.equal(afterBack.focused_project_id,'09');
  assert.equal(afterBack.aria_current_id,'09');
  assert.equal(afterBack.search_value,'Studio');
  assert.equal(afterBack.sort_value,'codeDesc');
  await record('PRJ-G01/back#0',{
   viewport:[1920,847],
   scenario:'1920x847 synthetic portfolio (search=Studio, sort=codeDesc, scrolled) -> keyboard Enter row 09 -> Enter Back to projects',
   before_open:beforeBack,
   inside_project:insideProject,
   after_return:afterBack
  });

  // 3. PRJ-G01/compact#0 — 520x600 compact sticky-header gantt return & chooser switch (downward & upward)
  await p.setViewportSize({width:520,height:600});
  const compactBefore=await row('09').evaluate(node=>{
   const scroller=node.closest('.mono-gantt-wrap');
   const sticky=scroller.querySelector('.mono-gantt-head');
   scroller.scrollTop+=node.getBoundingClientRect().top-sticky.getBoundingClientRect().bottom-30;
   scroller.scrollLeft=80;
   return [scroller.scrollTop,scroller.scrollLeft];
  });
  const measureCompact=id=>row(id).evaluate(node=>{
   const r=node.getBoundingClientRect();
   const w=node.closest('.mono-gantt-wrap');
   const wr=w.getBoundingClientRect();
   const hr=w.querySelector('.mono-gantt-head').getBoundingClientRect();
   return {
    focused_project_id:document.activeElement?.dataset?.projectId??null,
    scroll:[w.scrollTop,w.scrollLeft],
    row_frame:[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10],
    sticky_head_frame:[Math.round(hr.x*10)/10,Math.round(hr.y*10)/10,Math.round(hr.width*10)/10,Math.round(hr.height*10)/10],
    wrap_frame:[Math.round(wr.x*10)/10,Math.round(wr.y*10)/10,Math.round(wr.width*10)/10,Math.round(wr.height*10)/10],
    below_sticky:r.top>=hr.bottom-1&&r.bottom<=innerHeight+1&&r.bottom<=wr.bottom+1,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  await row('09').evaluate(n=>n.focus({preventScroll:true}));
  await p.keyboard.press('Enter');await back.waitFor();await back.press('Enter');
  await p.waitForFunction(()=>document.activeElement?.dataset?.projectId==='09');
  const compactDirect=await measureCompact('09');
  assert.deepEqual(compactDirect.scroll,compactBefore);
  assert.equal(compactDirect.below_sticky,true);

  await row('09').evaluate(n=>n.focus({preventScroll:true}));
  await p.keyboard.press('Enter');await back.waitFor();await chooser.selectOption('01');await back.press('Enter');
  await p.waitForFunction(()=>document.activeElement?.dataset?.projectId==='01');
  const compactSwitchDown=await measureCompact('01');
  assert.equal(compactSwitchDown.below_sticky,true);

  await row('01').evaluate(n=>n.focus({preventScroll:true}));
  await p.keyboard.press('Enter');await back.waitFor();await chooser.selectOption('16');await back.press('Enter');
  await p.waitForFunction(()=>document.activeElement?.dataset?.projectId==='16');
  const compactSwitchUp=await measureCompact('16');
  assert.equal(compactSwitchUp.below_sticky,true);

  await record('PRJ-G01/compact#0',{
   viewport:[520,600],
   scenario:'520x600 compact sticky-header Gantt: direct keyboard return (09), downward chooser switch (01), upward chooser switch (16)',
   direct_return_09:compactDirect,
   chooser_switch_down_01:compactSwitchDown,
   chooser_switch_up_16:compactSwitchUp
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART B: Gantt Timeline Scales, Today, Scroll, Empty & Phase/Overlap/Milestone/Hover
 // (PRJ-G03: week, today, scroll, empty; PRJ-G04: phase, overlap, milestone, hover)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  const moduleUrl=await ganttPage(p);
  await p.evaluate(async moduleUrl=>{
   const {createReaWorkflows}=await import(moduleUrl);
   const state={};
   const projects=Array.from({length:15},(_,i)=>({id:String(i),code:'P'+String(i).padStart(2,'0'),name:'Demo '+i,role:'manager'}));
   const phase={name:'Cross month',id:'ph',forecast_start:'2026-01-31',forecast_finish:'2026-04-23',state:'active'};
   const api=async(_,url)=>{
    const i=Number(url.split('/')[3]);
    if(url.endsWith('/intake'))return {intake:{color:'#366799'}};
    if(url.endsWith('/summary')){
     if(i===2)throw Error('Restricted');
     return {coverage:{matching_currency:true,phases:1,budgeted:1},totals:{budget_minor:'100000',logged_value_minor:i===1?'100001':'0'},phases:[{id:'ph',approved_minutes:120,fee_used_percent:45}]};
    }
    if(url.endsWith('/preview')&&i===4)return {snapshot:{phases:[],nodes:[{kind:'milestone',name:'Final review',forecast_finish:'2031-03-31'}]}};
    if(url.endsWith('/preview')&&i>3)return {snapshot:{phases:[],nodes:[]}};
    if(url.endsWith('/preview'))return {snapshot:{phases:i>2?[]:[phase,{...phase,name:'Overlapping',id:'other'}],nodes:[{kind:'milestone',name:'Review',forecast_finish:'2026-04-22'}]}};
    return {milestones:{},deliverables:{}};
   };
   const parent=document.querySelector('main');
   await createReaWorkflows({api,state,shellNavigation:true,enableManagement:true,enableIntake:true,locale:'en',localDate:'2026-02-03',getProjects:()=>projects,isValid:()=>true,openProject:id=>window.opened=id}).portfolio(parent,null,()=>{});
  },moduleUrl);

  const scale=p.getByLabel('Time scale',{exact:true});
  const todayBtn=p.getByRole('button',{name:'Today',exact:true});
  const nextBtn=p.getByRole('button',{name:'>',exact:true});
  const fitBtn=p.getByRole('button',{name:'Fit schedule',exact:true});
  const search=p.getByLabel('Search projects',{exact:true});
  const wrap=p.locator('.mono-gantt-wrap');
  const rows=p.locator('.mono-gantt-row');
  const row=i=>rows.filter({has:p.locator('[data-project-id="'+i+'"]')});

  // 4. PRJ-G03/week#0 — 1920x847 week scale geometry paired against archive-035-monograph-zoom-restored.json
  await scale.selectOption('week');
  const weekSnap=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   const months=[...document.querySelectorAll('.mono-month-band')].map(el=>({text:el.textContent.trim(),frame:r(el)}));
   const dates=[...document.querySelectorAll('.mono-date-band')].map(el=>({text:el.textContent.trim(),frame:r(el)}));
   const pitches=dates.slice(1).map((d,i)=>Math.round((d.frame[0]-dates[i].frame[0])*10)/10);
   return {
    wrap_frame:r(document.querySelector('.mono-gantt-wrap')),
    today_button_frame:r([...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Today')),
    scale_select_frame:r(document.querySelector('select[aria-label="Time scale"]')),
    month_bands:months,
    date_bands:dates,
    week_column_count:dates.length,
    week_pitch_px:pitches[0]??null,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.equal(weekSnap.week_column_count,12);
  assert.equal(weekSnap.document_overflow,false);
  await record('PRJ-G03/week#0',{
   viewport:[1920,847],
   scenario:'1920x847 synthetic 15-project portfolio Gantt switched to Time scale = week (localDate=2026-02-03)',
   candidate:weekSnap,
   paired_source_archive:{
    ref:'herdr-final-evidence/archive-035-monograph-zoom-restored.json#node[59,61,70..74]',
    source_today_frame:[1649,219,59,32],
    source_weeks_label_frame:[1775,227,45,16],
    source_month_count:5,
    source_week_pitch_px:84,
    measured_deltas:{
     today_dx_px:weekSnap.today_button_frame?round(weekSnap.today_button_frame[0]-1649):null,
     today_dy_px:weekSnap.today_button_frame?round(weekSnap.today_button_frame[1]-219):null,
     week_pitch_delta_px:weekSnap.week_pitch_px!=null?round(weekSnap.week_pitch_px-84):null
    }
   }
  });

  // 5. PRJ-G03/today#1 — Actual pan away (Next x3) then Today return at 1920x847
  await scale.selectOption('day');
  await todayBtn.click();
  const readCurrent=()=>p.evaluate(()=>{
   const cur=[...document.querySelectorAll('.mono-current')].map(el=>{const b=el.getBoundingClientRect();return {text:el.textContent.trim(),frame:[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]}});
   const firstBand=document.querySelector('.mono-date-band')?.textContent?.trim()??null;
   const lastBand=[...document.querySelectorAll('.mono-date-band')].at(-1)?.textContent?.trim()??null;
   return {current_count:cur.length,current:cur,first_band:firstBand,last_band:lastBand};
  });
  const beforePan=await readCurrent();
  assert.equal(beforePan.current_count,1);
  await nextBtn.click();await nextBtn.click();await nextBtn.click();
  const pannedAway=await readCurrent();
  assert.equal(pannedAway.current_count,0,'Panning forward 3 windows must move today out of view');
  await todayBtn.click();
  const afterToday=await readCurrent();
  assert.equal(afterToday.current_count,1);
  assert.equal(afterToday.first_band,beforePan.first_band);
  await record('PRJ-G03/today#1',{
   viewport:[1920,847],
   scenario:'1920x847 day scale: initial Today -> Next x3 pan away (.mono-current=0) -> Today click (.mono-current=1 restored)',
   initial_today:beforePan,
   panned_away:pannedAway,
   restored_today:afterToday
  });

  // 6. PRJ-G03/scroll#0 — Pinned left column & sticky header scroll invariant at 1920x847
  const scrollBefore=await p.evaluate(()=>{
   const w=document.querySelector('.mono-gantt-wrap');
   w.scrollLeft=0;w.scrollTop=0;
   const lbl=document.querySelector('.mono-gantt-row .mono-project-label').getBoundingClientRect();
   const head=w.querySelector('.mono-gantt-head').getBoundingClientRect();
   const wr=w.getBoundingClientRect();
   return {scroll:[w.scrollLeft,w.scrollTop],label_frame:[Math.round(lbl.x*10)/10,Math.round(lbl.y*10)/10,Math.round(lbl.width*10)/10,Math.round(lbl.height*10)/10],head_frame:[Math.round(head.x*10)/10,Math.round(head.y*10)/10,Math.round(head.width*10)/10,Math.round(head.height*10)/10],wrap_frame:[Math.round(wr.x*10)/10,Math.round(wr.y*10)/10,Math.round(wr.width*10)/10,Math.round(wr.height*10)/10]};
  });
  const scrollAfter=await p.evaluate(()=>{
   const w=document.querySelector('.mono-gantt-wrap');
   w.scrollLeft=120;w.scrollTop=100;
   const lbl=document.querySelector('.mono-gantt-row .mono-project-label').getBoundingClientRect();
   const head=w.querySelector('.mono-gantt-head').getBoundingClientRect();
   return {scroll:[w.scrollLeft,w.scrollTop],label_frame:[Math.round(lbl.x*10)/10,Math.round(lbl.y*10)/10,Math.round(lbl.width*10)/10,Math.round(lbl.height*10)/10],head_frame:[Math.round(head.x*10)/10,Math.round(head.y*10)/10,Math.round(head.width*10)/10,Math.round(head.height*10)/10],document_overflow:document.documentElement.scrollWidth>innerWidth};
  });
  assert.equal(scrollBefore.label_frame[0],scrollAfter.label_frame[0]);
  assert.ok(scrollBefore.label_frame[1]>scrollAfter.label_frame[1]);
  assert.equal(scrollBefore.head_frame[1],scrollAfter.head_frame[1]);
  assert.equal(scrollAfter.document_overflow,false);
  await wrap.evaluate(w=>{w.scrollLeft=0;w.scrollTop=0});
  // A wide viewport can clamp scrollLeft to zero. Require actual horizontal
  // motion as well as a stationary label before reporting horizontal pinning.
  await p.setViewportSize({width:1000,height:847});
  const readPinned=()=>wrap.evaluate(w=>({
   left:w.scrollLeft,top:w.scrollTop,extent:w.scrollWidth-w.clientWidth,
   labelX:w.querySelector('.mono-project-label').getBoundingClientRect().x,
   labelY:w.querySelector('.mono-project-label').getBoundingClientRect().y,
   dateX:w.querySelector('.mono-date-band').getBoundingClientRect().x,
   headY:w.querySelector('.mono-gantt-head').getBoundingClientRect().y
  }));
  const narrowBefore=await readPinned();
  assert.ok(narrowBefore.extent>0);
  await wrap.hover();
  await p.mouse.wheel(0,320);
  await p.waitForFunction(()=>document.querySelector('.mono-gantt-wrap').scrollTop>0);
  await p.mouse.wheel(240,0);
  await p.waitForFunction(()=>document.querySelector('.mono-gantt-wrap').scrollLeft>0);
  const narrowAfter=await readPinned();
  assert.ok(narrowAfter.labelY<narrowBefore.labelY&&narrowAfter.dateX<narrowBefore.dateX);
  assert.equal(narrowAfter.labelX,narrowBefore.labelX);
  assert.equal(narrowAfter.headY,narrowBefore.headY);
  await p.setViewportSize({width:1920,height:847});
  await wrap.evaluate(w=>{w.scrollLeft=0;w.scrollTop=0});
  await record('PRJ-G03/scroll#0',{
   viewport:[1920,847],
   scenario:'1920x847 requested offsets (120,100) with readback plus 1000x847 wheel motion on both axes',
   wheel:{viewport:[1000,847],inputs:[[0,320],[240,0]],before:narrowBefore,after:narrowAfter},
   before:scrollBefore,
   after:scrollAfter,
   pinned_x_invariant:scrollAfter.scroll[0]>0?scrollBefore.label_frame[0]===scrollAfter.label_frame[0]:null,
   sticky_head_y_invariant:scrollBefore.head_frame[1]===scrollAfter.head_frame[1]
  });

  // 7, 8, 9, 10, 11. PRJ-G04 phase, overlap, milestone, hover + PRJ-G03 empty at 1920x847
  await fitBtn.click();
  const row4MilestonesFitAll=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   const r4=[...document.querySelectorAll('.mono-gantt-row')].find(x=>x.querySelector('[data-project-id="4"]'));
   return [...r4.querySelectorAll('.mono-milestone')].map(m=>({title:m.getAttribute('title'),aria:m.getAttribute('aria-label'),frame:r(m)}));
  });
  await search.fill('P00');await fitBtn.click();await search.fill('');
  const g04Snap=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   const rowEl=i=>[...document.querySelectorAll('.mono-gantt-row')].find(x=>x.querySelector('[data-project-id="'+i+'"]'));
   const r0=rowEl(0),r2=rowEl(2),r5=rowEl(5);
   const bars0=[...r0.querySelectorAll('.mono-phase-bar')].map(b=>({text:b.textContent.trim(),title:b.getAttribute('title'),frame:r(b),money_bars:b.querySelectorAll('.mono-gantt-money').length}));
   const bars2=[...r2.querySelectorAll('.mono-phase-bar')].map(b=>({text:b.textContent.trim(),title:b.getAttribute('title'),frame:r(b),money_bars:b.querySelectorAll('.mono-gantt-money').length}));
   const ms0=[...r0.querySelectorAll('.mono-milestone')].map(m=>({title:m.getAttribute('title'),aria:m.getAttribute('aria-label'),frame:r(m)}));
   const empty5=r5.querySelector('.mono-empty-track');
   return {
    track0_frame:r(r0.querySelector('.mono-gantt-track')),
    row0_bars:bars0,
    row2_restricted_bars:bars2,
    row0_milestones:ms0,
    row5_empty_track:{count:r5.querySelectorAll('.mono-empty-track').length,text:empty5?.textContent?.trim()??null,frame:r(empty5)}
   };
  });
  g04Snap.row4_milestones=row4MilestonesFitAll;
  assert.equal(g04Snap.row0_bars.length,2);
  const b0=g04Snap.row0_bars[0].frame,b1=g04Snap.row0_bars[1].frame;
  const lanePitch=round(b1[1]-b0[1]);
  const verticalGap=round(b1[1]-(b0[1]+b0[3]));
  assert.ok(verticalGap>=0,'Overlapping phase bars must not collide vertically');
  assert.equal(g04Snap.row0_milestones.length,1);
  assert.equal(g04Snap.row4_milestones.length,1);
  assert.equal(g04Snap.row5_empty_track.count,1);

  await record('PRJ-G04/phase#0',{
   viewport:[1920,847],
   scenario:'1920x847 Fit schedule showing in-range phase bars on Row 0',
   track_frame:g04Snap.track0_frame,
   phase_bars:g04Snap.row0_bars
  });
  await record('PRJ-G04/overlap#0',{
   viewport:[1920,847],
   scenario:'1920x847 two overlapping phases (2026-01-31..2026-04-23) on Row 0 measuring vertical lane separation',
   bar0_frame:b0,
   bar1_frame:b1,
   lane_pitch_px:lanePitch,
   vertical_gap_px:verticalGap,
   zero_vertical_collision:verticalGap>=0
  });
  await record('PRJ-G04/milestone#0',{
   viewport:[1920,847],
   scenario:'1920x847 in-range milestone markers on Row 0 (2026-04-22) and Row 4 (2031-03-31) after Fit schedule',
   row0_milestones:g04Snap.row0_milestones,
   row4_milestones:g04Snap.row4_milestones
  });

  // Actual pointer hover + keyboard focus on Row 0 (authorized) vs Row 2 (restricted) phase bars
  const authBar=row(0).locator('.mono-phase-bar').first();
  const restrictedBar=row(2).locator('.mono-phase-bar').first();
  await authBar.hover();
  const authTitle=await authBar.getAttribute('title');
  const authBox=box(await authBar.boundingBox());
  await restrictedBar.hover();
  const restrictedTitle=await restrictedBar.getAttribute('title');
  const restrictedBox=box(await restrictedBar.boundingBox());
  assert.match(authTitle,/45%/);
  assert.match(authTitle,/2:00/);
  assert.doesNotMatch(restrictedTitle,/45%|2:00/);
  await record('PRJ-G04/hover#0',{
   viewport:[1920,847],
   scenario:'1920x847 pointer hover over authorized Row 0 phase bar vs restricted-finance Row 2 phase bar',
   authorized_bar:{frame:authBox,title:authTitle,money_bar_count:g04Snap.row0_bars[0].money_bars},
   restricted_bar:{frame:restrictedBox,title:restrictedTitle,money_bar_count:g04Snap.row2_restricted_bars[0].money_bars}
  });

  // Zero-result empty timeline state (PRJ-G03/empty#0)
  await search.fill('rea_no_match_20261213');
  await p.locator('.mono-gantt-head .mono-list-header input[type=search]').waitFor();
  await p.waitForFunction(()=>document.activeElement===document.querySelector('.mono-list-header input'));
  const zeroSearch=await p.evaluate(()=>{
   const s=document.querySelector('input[type=search]');
   const r=s?.getBoundingClientRect();
   return {
    date_header:!!document.querySelector('.mono-gantt-head .mono-date-band'),
    today:[...document.querySelectorAll('.rea-toolbar button')].some(b=>b.textContent==='Today'),
    row_count:document.querySelectorAll('.mono-gantt-row').length,
    selected_count:document.querySelectorAll('[aria-current=true]').length,
    search_focused:document.activeElement===s,
    search_value:s?.value??null,
    search_frame:r?[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]:null,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.equal(zeroSearch.date_header,true);
  assert.equal(zeroSearch.today,true);
  assert.equal(zeroSearch.search_focused,true);
  assert.equal(zeroSearch.row_count,0);
  assert.equal(zeroSearch.selected_count,0);
  await record('PRJ-G03/empty#0',{
   viewport:[1920,847],
   scenario:'1920x847 undated project row (.mono-empty-track) and zero-result search state (0 rows, 0 selected)',
   undated_row:g04Snap.row5_empty_track,
   zero_result_search:zeroSearch
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART C: PRJ-G04/resize#0 — Real phaseEdges pointer drag + Escape + keyboard at 1920x847
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  await p.route('**/*',r=>r.abort());
  const shellSrc=await srcAsset('monograph-shell.js');
  await p.setContent('<!doctype html><meta charset=utf-8><style>body{margin:24px;font:13px/1.4 sans-serif}</style><div id="track" style="position:relative;width:700px;height:40px;background:#eef2f6"><span id="bar" tabindex="0" style="position:absolute;left:20%;width:30%;height:20px;top:10px;background:#2e6b9e"></span></div><p id="status">Original</p>');
  const initInfo=await p.evaluate(async url=>{
   const {phaseEdges}=await import(url);
   window.reviews=[];window.allowed=true;
   const cfg={bar:document.querySelector('#bar'),track:document.querySelector('#track'),phase:{id:'p',revision:7,name:'Phase',forecast_start:'2026-02-25',forecast_finish:'2026-03-02'},min:Date.parse('2026-02-21'),max:Date.parse('2026-03-13'),locale:'en',status:document.querySelector('#status'),canEdit:()=>window.allowed,review:x=>window.reviews.push([x.forecast_start,x.forecast_finish,x.revision])};
   const unauth=cfg.bar.cloneNode();phaseEdges({...cfg,bar:unauth,canEdit:()=>false});
   const clipped=cfg.bar.cloneNode();phaseEdges({...cfg,bar:clipped,min:Date.parse('2026-02-26')});
   phaseEdges(cfg);
   const tb=cfg.track.getBoundingClientRect(),bb=cfg.bar.getBoundingClientRect();
   return {
    track_frame:[Math.round(tb.x*10)/10,Math.round(tb.y*10)/10,Math.round(tb.width*10)/10,Math.round(tb.height*10)/10],
    bar_frame:[Math.round(bb.x*10)/10,Math.round(bb.y*10)/10,Math.round(bb.width*10)/10,Math.round(bb.height*10)/10],
    bar_resize_attr:cfg.bar.dataset.resize??null,
    unauthorized_resize_attr:unauth.dataset.resize??null,
    clipped_resize_attr:clipped.dataset.resize??null
   };
  },'data:text/javascript;base64,'+Buffer.from(shellSrc).toString('base64'));
  const bar=p.locator('#bar'),b=await bar.boundingBox(),y=b.y+10;
  async function drag(dx,shift,cancel=false){
   await p.mouse.move(b.x+dx,y);await p.mouse.down();await p.mouse.move(b.x+dx+shift,y,{steps:3});
   if(cancel)await p.keyboard.press('Escape');await p.mouse.up();
   assert.equal(await p.locator('#status').textContent(),'Original');
  }
  await drag(3,-35);await drag(207,70);await drag(105,70);await drag(207,-280);await drag(3,70,true);
  await bar.press('ArrowRight');await bar.press('Shift+ArrowLeft');await bar.press('Enter');
  await p.evaluate(()=>window.allowed=false);await drag(3,-35);await bar.press('ArrowRight');
  const reviews=await p.evaluate(()=>window.reviews);
  assert.deepEqual(reviews,[['2026-02-24','2026-03-02',7],['2026-02-25','2026-03-04',7],['2026-02-25','2026-02-25',7],['2026-02-26','2026-03-02',7],['2026-02-25','2026-03-01',7],['2026-02-25','2026-03-02',7]]);
  await record('PRJ-G04/resize#0',{
   viewport:[1920,847],
   scenario:'1920x847 monograph-shell.js phaseEdges: left/right edge drag, middle-no-op, min-day clamp, Escape cancel, ArrowRight/Shift+ArrowLeft/Enter keyboard, unauthorized & clipped checks',
   initial:initInfo,
   emitted_drafts:reviews
  });
  await p.close();
 }

 // =========================================================================
 // PART D: Utilization Monthly SVG/DOM (PRJ-G13: zero, range, hover) at 1920x847
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',r=>r.abort());
  const utilSrc=await srcAsset('utilization-ui.js');
  await p.setContent('<!doctype html><meta charset=utf-8><style>body{margin:0;font:13px/1.4 sans-serif}.dice-top-bar{height:48px;background:#1d2b3a}.shell{display:flex;height:calc(100vh - 48px)}.rail{width:225px;flex:0 0 225px}.content{flex:1;min-width:0;padding:16px 20px;box-sizing:border-box}</style><div class="dice-top-bar"></div><div class="shell dice-execution execution-monograph"><div class="rail"></div><main class="content"></main></div>');
  await p.addStyleTag({content:cssText});
  await p.evaluate(async source=>{
   const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
   const {drawMonthlyUtilization}=await import(url);
   URL.revokeObjectURL(url);
   window.requests=[];
   const zeroMonths=['2026-06','2026-07','2026-08','2026-09','2026-10','2026-11'];
   const zeroRow=month=>({month,approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:9600,approved_utilization_percent:0,declared_billable_share_percent:null,coverage_days:30,calendar_days:30});
   const populatedRows=[
    {month:'2026-10',approved_minutes:120,billable_minutes:60,nonbillable_minutes:30,unknown_minutes:30,available_minutes:240,approved_utilization_percent:50,declared_billable_share_percent:50,coverage_days:31,calendar_days:31},
    {month:'2026-11',approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:240,approved_utilization_percent:0,declared_billable_share_percent:null,coverage_days:30,calendar_days:30},
    {month:'2026-12',approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:null,approved_utilization_percent:null,declared_billable_share_percent:null,coverage_days:0,calendar_days:31}
   ];
   window.mode='zero';
   const table=(parent,headers,rows)=>{
    const tb=document.createElement('table'),th=document.createElement('thead'),tr=document.createElement('tr');
    for(const h of headers){const c=document.createElement('th');c.textContent=h;tr.append(c)}
    th.append(tr);tb.append(th);
    const body=document.createElement('tbody');
    for(const row of rows){const r=document.createElement('tr');for(const v of row){const c=document.createElement('td');c.textContent=String(v??'');r.append(c)}body.append(r)}
    tb.append(body);parent.append(tb);
   };
   const state={utilMonth:'2026-06',utilCount:6};
   await drawMonthlyUtilization(document.querySelector('main'),{
    api:async(_,query)=>{
     window.requests.push(query);
     const q=new URL('http://x'+query).searchParams;
     const count=Number(q.get('months')||6);
     if(window.mode==='zero'){
      const rows=zeroMonths.slice(0,count).map(zeroRow);
      return {scope:'own_active_accessible_projects',authorized_people:1,totals:{approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:9600*rows.length,approved_utilization_percent:0,declared_billable_share_percent:null,coverage_days:30*rows.length,calendar_days:30*rows.length},rows};
     }
     const rows=populatedRows.slice(0,count);
     return {scope:'own_active_accessible_projects',authorized_people:1,totals:{approved_minutes:120,billable_minutes:60,nonbillable_minutes:30,unknown_minutes:30,available_minutes:null,approved_utilization_percent:null,declared_billable_share_percent:50,coverage_days:61,calendar_days:92},rows};
    },
    path:'/report',locale:'en',localDate:'2026-12-12',state,table,isValid:()=>true
   });
  },utilSrc);

  // 13. PRJ-G13/zero#0 — 1920x847 6-month zero utilization paired against archive-011-47-utilization.json
  const zeroSnap=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   const svg=document.querySelector('.mono-util-month-chart svg');
   return {
    controls_frame:r(document.querySelector('.mono-util-period')),
    kpis:[...document.querySelectorAll('.mono-util-kpis [data-metric]')].map(k=>({metric:k.dataset.metric,value:k.querySelector('strong')?.textContent?.trim(),label:k.querySelector('small')?.textContent?.trim(),frame:r(k)})),
    svg_viewbox:svg?.getAttribute('viewBox')??null,
    svg_frame:r(svg),
    zero_rate_circles:[...svg.querySelectorAll('circle[data-rate="0"]')].map(c=>({month:c.closest('[data-month]')?.getAttribute('data-month'),cx:Number(c.getAttribute('cx')),cy:Number(c.getAttribute('cy')),frame:r(c)})),
    legend_frame:r(document.querySelector('.mono-util-month-legend')),
    table_frame:r(document.querySelector('.mono-util-content table')),
    no_data_notice:document.querySelector('.mono-util-content')?.textContent?.includes('No recorded approved hours')??false,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.equal(zeroSnap.kpis.length,6);
  assert.equal(zeroSnap.zero_rate_circles.length,6);
  assert.equal(zeroSnap.no_data_notice,true);
  assert.equal(zeroSnap.document_overflow,false);
  await record('PRJ-G13/zero#0',{
   viewport:[1920,847],
   scenario:'1920x847 6-month zero-utilization report (2026-06..2026-11) with complete capacity and 0 approved hours',
   candidate:zeroSnap,
   paired_source_archive:{
    ref:'herdr-final-evidence/archive-011-47-utilization.json#node[74..128]',
    source_kpi_count:4,
    source_month_count:6,
    source_table_frame:[250,610,1645,40],
    measured_deltas:{
     kpi_count_delta:zeroSnap.kpis.length-4,
     table_x_delta_px:zeroSnap.table_frame?round(zeroSnap.table_frame[0]-250):null,
     table_width_delta_px:zeroSnap.table_frame?round(zeroSnap.table_frame[2]-1645):null
    }
   }
  });

  // 14. PRJ-G13/range#0 — Range controls & transitions (6 months -> 3 months -> invalid empty month -> recovery)
  const monthInput=p.locator('input[type=month]');
  const monthsSelect=p.getByLabel('Months',{exact:true});
  const presetSelect=p.getByLabel('Period preset',{exact:true});
  const applyBtn=p.locator('form.mono-util-period button[type=submit]');
  const rangeControls=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    scope_frame:r(document.querySelector('select[aria-label="Workforce scope"]')),
    preset_frame:r(document.querySelector('select[aria-label="Period preset"]')),
    month_frame:r(document.querySelector('input[type=month]')),
    months_frame:r(document.querySelector('select[aria-label="Months"]')),
    apply_frame:r(document.querySelector('form.mono-util-period button[type=submit]')),
    months_option_count:document.querySelectorAll('select[aria-label="Months"] option').length
   };
  });
  await p.evaluate(()=>window.mode='populated');
  await monthInput.fill('');
  const clearedOnInvalid=await p.locator('.mono-util-month-chart').count();
  assert.equal(clearedOnInvalid,0);
  await monthInput.fill('2026-10');
  await monthsSelect.selectOption('3');
  const clearedBeforeApply=await p.locator('.mono-util-month-chart').count();
  assert.equal(clearedBeforeApply,0);
  await applyBtn.click();
  await p.locator('.mono-util-month-chart').waitFor();
  const afterRange=await p.evaluate(()=>({
   requests:window.requests,
   months:[...document.querySelectorAll('.mono-util-month-chart [data-month]')].map(g=>g.getAttribute('data-month')),
   positive_bars:document.querySelectorAll('.mono-util-month-chart rect[data-series]').length,
   rate_circles:document.querySelectorAll('.mono-util-month-chart circle[data-rate]').length
  }));
  assert.deepEqual(afterRange.months,['2026-10','2026-11','2026-12']);
  assert.equal(afterRange.rate_circles,2); // 50% and 0%; 2026-12 has null capacity -> no circle
  await record('PRJ-G13/range#0',{
   viewport:[1920,847],
   scenario:'1920x847 range controls: invalid empty month clears chart -> set startMonth=2026-10, months=3 -> Apply reloads 3 months (positive, 0%, unknown)',
   controls:rangeControls,
   cleared_on_invalid_month:clearedOnInvalid===0,
   cleared_before_apply:clearedBeforeApply===0,
   after_apply:afterRange
  });

  // 15. PRJ-G13/hover#0 — Pointer hover (50% & 0%) + Keyboard focus/Enter (Unknown) at 1920x847
  const detail=p.locator('.mono-util-point-detail');
  await p.locator('[data-month="2026-10"] .mono-util-hit').hover();
  const hoverPositive={
   month:'2026-10',
   hit_frame:box(await p.locator('[data-month="2026-10"] .mono-util-hit').boundingBox()),
   detail_text:(await detail.textContent()).trim(),
   detail_frame:box(await detail.boundingBox())
  };
  assert.match(hoverPositive.detail_text,/2026-10.*50%/);

  await p.locator('[data-month="2026-11"] .mono-util-hit').hover();
  const hoverZero={
   month:'2026-11',
   hit_frame:box(await p.locator('[data-month="2026-11"] .mono-util-hit').boundingBox()),
   detail_text:(await detail.textContent()).trim()
  };
  assert.match(hoverZero.detail_text,/2026-11.*0%/);

  await p.locator('[data-month="2026-12"]').focus();
  await p.keyboard.press('Enter');
  const focusUnknown={
   month:'2026-12',
   active_month:await p.evaluate(()=>document.activeElement?.getAttribute('data-month')??null),
   group_frame:box(await p.locator('[data-month="2026-12"]').boundingBox()),
   detail_text:(await detail.textContent()).trim()
  };
  assert.equal(focusUnknown.active_month,'2026-12');
  assert.match(focusUnknown.detail_text,/2026-12.*Unknown/);

  await record('PRJ-G13/hover#0',{
   viewport:[1920,847],
   scenario:'1920x847 utilization SVG pointer hover (2026-10 positive 50%, 2026-11 explicit 0%) and keyboard focus+Enter (2026-12 unknown capacity)',
   pointer_hover_positive:hoverPositive,
   pointer_hover_zero:hoverZero,
   keyboard_focus_unknown:focusUnknown
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }
}
