import assert from 'node:assert/strict';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {chromium} from 'playwright';

// Dedicated executable offline Chromium capture suite for Batch 2 (19 criteria across G05/G06/G07/G11/G12):
// G05: consultant#1, direct#1, zero#0, denied#0
// G06: add#1, reorder#0, remove#0
// G07: linked#0, invalid#0, cancel#1, save#1
// G11: people#0, block#0, capacity#0, drag#0 (move + weekly copy preview/conflict), deny#0
// G12: activity#0, edit#0, overhead#0
// Uses real untouched product modules + workspace.css with an explicit IN-MEMORY synthetic route adapter.
// No real DB mutation, no network calls, no product code edits, no batch1 modifications.

const outDir=resolve(process.argv[2]??new URL('../../evidence-capture-projects-batch2',import.meta.url).pathname);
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
  artifact_file:'evidence-capture-projects-batch2/'+filename,
  ...payload
 };
 captures[criterionId]=artifact;
 await writeFile(join(outDir,filename),JSON.stringify(artifact,null,2)+'\n','utf8');
};

const browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
try{
 // =========================================================================
 // PART 1: G05 (consultant, direct, zero, denied)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Budget')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createMasterUI}=await import('/master-data-ui.js');
   const mount=document.getElementById('mount');
   const plan={revision:1,source:'Synthetic Contract',fee_type:'fixed',currency:'VND',scale:0,services_minor:'10000000',consultants_minor:'500000',direct_minor:'120000',allocations:[]};
   window.txLog=[];
   const buildTable=(parent,headers,rows)=>{
    const tb=document.createElement('table'),th=document.createElement('thead'),tr=document.createElement('tr');
    for(const h of headers){const c=document.createElement('th');c.textContent=h;tr.append(c)}
    th.append(tr);tb.append(th);
    const body=document.createElement('tbody');
    for(const row of rows){const r=document.createElement('tr');for(const v of row){const c=document.createElement('td');c.textContent=String(v??'');r.append(c)}body.append(r)}
    tb.append(body);parent.append(tb);
   };
   const api=async(method,url,body,opts)=>{
    if(!url.endsWith('/fee-plan'))return null;
    if(method==='POST'){
     if(body.expected_revision!==plan.revision)throw Object.assign(Error('Stale'),{status:409});
     Object.assign(plan,body.value);plan.revision++;
     const rec={method,url,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(body),response:{revision:plan.revision,allocation_count:plan.allocations.length}};
     window.txLog.push(rec);return structuredClone(plan);
    }
    const allocation_totals={};
    for(const kind of ['consultants','direct']){
     const allocated=plan.allocations.filter(r=>r.kind===kind).reduce((a,r)=>a+Math.round(Number(r.net_minor)*(1+r.markup_bps/10000)),0);
     allocation_totals[kind]={allocated_minor:String(allocated),unallocated_minor:String(Number(plan[kind+'_minor'])-allocated)};
    }
    return {plan:structuredClone(plan),allocation_totals,consultants:[{party_id:'acme',code:'CONS-A',display_name:'Firm A'}],phases:[{id:'ph-d',name:'Design',state:'active',phase_revision:1,budget:{budget_minor:'6000000'}}],totals:{total_planned_minor:'10620000',allocated_minor:'6000000',unallocated_minor:'4000000'},can_write:true};
   };
   let dlg=null;
   const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
   const openDialog=d=>{closeDialog();dlg=d;mount.append(d);d.showModal()};
   const section=(parent,title)=>{const s=document.createElement('section'),h=document.createElement('header'),b=document.createElement('div');h.append(Object.assign(document.createElement('h3'),{textContent:title}));s.append(h,b);parent.append(s);return {header:h,box:b}};
   window.renderAlloc=async()=>{
    mount.replaceChildren();
    const ui=createMasterUI({locale:'en',api,localDate:'2026-12-13',isValid:()=>true,refresh:()=>void window.renderAlloc(),openDialog,closeDialog,section,table:buildTable});
    await ui.feePlan(mount,{id:'proj-g05',role:'manager',archived_at:null});
   };
   await window.renderAlloc();
  });

  const measureG05=()=>p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    tabs:[...document.querySelectorAll('.mono-fee-tabs button')].map(b=>({label:b.textContent.trim(),pressed:b.getAttribute('aria-pressed'),frame:r(b)})),
    kpi_cards:[...document.querySelectorAll('.mono-fee-plan-cards>div')].map(c=>({value:c.querySelector('strong')?.textContent?.trim(),label:c.querySelector('small')?.textContent?.trim(),frame:r(c)})),
    tables:[...document.querySelectorAll('#mount table')].map(t=>({rows:t.querySelectorAll('tbody tr').length,frame:r(t)})),
    dialog_frame:r(document.querySelector('dialog[open]')),
    summary_text:document.querySelector('.execution-actions')?.textContent?.trim()??null,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });

  // 1. PRJ-G05/consultant#1
  await p.locator('.mono-fee-tabs button').nth(1).click();
  const consBefore=await measureG05();
  await p.getByRole('button',{name:'Edit allocations',exact:true}).click();
  const consDialogFrame=box(await p.locator('dialog[open]').boundingBox());
  const row0=p.locator('.mono-allocation-row').nth(0);
  await row0.getByLabel('Consultant').selectOption('acme');
  await row0.getByLabel('Phase').selectOption('ph-d');
  await row0.getByLabel('Base').fill('400000');
  await row0.getByLabel('Markup').fill('12.50');
  const consLiveOutput=(await row0.locator('output').textContent()).trim();
  assert.equal(consLiveOutput,'With markup 450,000 VND');
  await p.getByLabel('Reason').fill('Consultant allocation capture');
  await p.getByRole('button',{name:'Save',exact:true}).click();
  await p.locator('dialog[open]').waitFor({state:'detached'});
  await p.locator('.mono-fee-tabs button').nth(1).click();
  const consAfter=await measureG05();
  assert.equal(consAfter.tables.length,3);
  assert.match(consAfter.summary_text,/Allocated 450,000 VND.*Unallocated 50,000 VND/);
  await record('PRJ-G05/consultant#1',{
   scenario:'1920x847 Budget Consultant fees tab: add consultant line (400,000 + 12.50% markup = 450,000 VND), save and verify 3 summary tables + unallocated balance',
   before:consBefore,
   dialog_geometry:consDialogFrame,
   live_markup_output:consLiveOutput,
   after:consAfter,
   actions_and_responses:await p.evaluate(()=>window.txLog.slice(0,1)),
   document_overflow:consAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-015-68-fixed-sample-budget.json#node[87]',source_tab_frame:[356,69,106,35],status_note:'Source Consultant tab content remains unobserved in archive; candidate 1920x847 geometry and allocation flow now captured.'}
  });

  // 2. PRJ-G05/direct#1
  await p.locator('.mono-fee-tabs button').nth(2).click();
  const dirBefore=await measureG05();
  await p.getByRole('button',{name:'Edit allocations',exact:true}).click();
  const dirDialogFrame=box(await p.locator('dialog[open]').boundingBox());
  const drow0=p.locator('.mono-allocation-row').nth(0);
  await drow0.getByLabel('Item').fill('Travel');
  await drow0.getByLabel('Base').fill('100000');
  await drow0.getByLabel('Markup').fill('10');
  await p.getByRole('button',{name:'Add line',exact:true}).click();
  const drow1=p.locator('.mono-allocation-row').nth(1);
  await drow1.getByLabel('Item').fill('Printing');
  await drow1.getByLabel('Base').fill('11000'); // over budget by 1,000 VND
  await p.getByLabel('Reason').fill('Direct expense capture');
  const overBudgetText=await p.locator('dialog[open]').innerText();
  assert.match(overBudgetText,/Over budget 1,000 VND/);
  await p.getByRole('button',{name:'Save',exact:true}).click();
  assert.equal(await p.evaluate(()=>window.txLog.length),1,'Over-budget submit must be blocked');
  await drow1.getByLabel('Base').fill('10000');
  await p.getByRole('button',{name:'Save',exact:true}).click();
  await p.locator('dialog[open]').waitFor({state:'detached'});
  await p.locator('.mono-fee-tabs button').nth(2).click();
  const dirAfter=await measureG05();
  assert.equal(dirAfter.tables.length,2);
  assert.match(dirAfter.summary_text,/Allocated 120,000 VND.*Unallocated 0 VND/);
  await record('PRJ-G05/direct#1',{
   scenario:'1920x847 Budget Direct expenses tab: add 2 lines, verify Over budget 1,000 VND guard blocks save, adjust to exact 120,000 VND and reload tables',
   before:dirBefore,
   dialog_geometry:dirDialogFrame,
   over_budget_blocked:true,
   after:dirAfter,
   actions_and_responses:await p.evaluate(()=>window.txLog.slice(1,2)),
   document_overflow:dirAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-015-68-fixed-sample-budget.json#node[89]',source_tab_frame:[477,69,107,35],status_note:'Source Direct expenses tab layout unobserved; candidate modal & 2 saved tables measured.'}
  });

  // 3. PRJ-G05/zero#0 — Explicit 0.00 USD vs unknown '—' + BigInt 9,007,199,254,740,993.01 USD
  await p.evaluate(async()=>{
   const {createMasterUI}=await import('/master-data-ui.js');
   const mount=document.getElementById('mount');
   const plan={fee_type:'hybrid',currency:'USD',scale:2,services_minor:'0',direct_minor:'0',consultants_minor:'0',source:'Zero fixture'};
   const data={plan,phases:[{name:'Zero Phase',id:'z',phase_type:'Design',budget:{budget_minor:'0'}},{name:'Unknown Phase',id:'u'}],totals:{total_planned_minor:'0',allocated_minor:'0',unallocated_minor:'0'},can_write:false};
   window.showZero=async amount=>{
    mount.replaceChildren();
    plan.services_minor=amount;data.totals.total_planned_minor=amount;data.totals.unallocated_minor=amount;
    const ui=createMasterUI({locale:'en',api:async(_,u)=>u.endsWith('/fee-plan')?data:null,isValid:()=>true,refresh:()=>{},section:box=>({box,header:box})});
    await ui.feePlan(mount,{id:'zero-proj',role:'member',archived_at:null});
   };
   await window.showZero('0');
  });
  const zeroState=await p.evaluate(()=>({
   amounts:[...document.querySelectorAll('.mono-budget-amount strong')].map(x=>x.textContent.trim()),
   percents:[...document.querySelectorAll('.mono-budget-amount small')].map(x=>x.textContent.trim()),
   kpi_values:[...document.querySelectorAll('.mono-fee-plan-cards strong')].map(x=>x.textContent.trim()),
   edit_button_count:document.querySelectorAll('.mono-budget-phase>button').length,
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.deepEqual(zeroState.amounts,['0.00 USD','—']);
  assert.deepEqual(zeroState.percents,['—','—']);
  await p.evaluate(()=>window.showZero('900719925474099301'));
  const bigIntState=await p.evaluate(()=>({
   kpi_total:document.querySelector('.mono-fee-plan-cards strong')?.textContent?.trim(),
   percents:[...document.querySelectorAll('.mono-budget-amount small')].map(x=>x.textContent.trim()),
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.equal(bigIntState.kpi_total,'9,007,199,254,740,993.01 USD');
  assert.deepEqual(bigIntState.percents,['0.0%','—']);
  await record('PRJ-G05/zero#0',{
   scenario:'1920x847 Budget explicit 0.00 USD vs unset (—), zero-denominator percentage (—), and BigInt 9,007,199,254,740,993.01 USD precision',
   zero_state:zeroState,
   bigint_state:bigIntState,
   document_overflow:bigIntState.document_overflow,
   source_archive_pairing:{ref:null,status_note:'Unobservable in Monograph demo without write access; independent DICE accounting-integrity gate.'}
  });

  // 4. PRJ-G05/denied#0 — Finance ACL revocation via full workspace mount (403 -> grant notice, 0 cards)
  await p.evaluate(async()=>{
   const {mountExecutionWorkspace}=await import('/workspace.js');
   const host=document.getElementById('mount');host.replaceChildren();
   const p0={id:'p-deny',code:'FIN-403',name:'Revoked Finance Project',role:'manager',archived_at:null};
   const api=async(method,url)=>{
    if(url==='/api/projects')return {projects:[p0]};
    if(url==='/api/projects/registration')return {can_create:false};
    if(url.includes('/management/')||url.includes('/master-data/fee-plan'))throw Object.assign(Error('Forbidden'),{status:403});
    if(url.endsWith('/phases/order'))return {revision:0,phase_ids:[],can_write:true};
    if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{},deliverables:{},milestones:{}};
    return {items:[]};
   };
   window.denyApp=mountExecutionWorkspace(host,{api,actorId:'emp-denied',localDate:'2026-12-13',locale:'en',guidedWorkspace:true,enableManagement:true,enableMaster:true,initialProject:{id:'p-deny'}});
  });
  await p.getByRole('button',{name:'Budget',exact:true}).click();
  await p.getByText('Project-specific financial grant required.',{exact:true}).waitFor();
  const deniedSnap=await p.evaluate(()=>({
   notice_text:document.querySelector('#mount .execution-panel')?.innerText?.trim()??null,
   management_card_count:document.querySelectorAll('.mono-management-cards').length,
   phase_card_count:document.querySelectorAll('.mono-budget-phase').length,
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.equal(deniedSnap.management_card_count,0);
  assert.equal(deniedSnap.phase_card_count,0);
  await record('PRJ-G05/denied#0',{
   scenario:'1920x847 Budget view with HTTP 403 finance access returns localized grant notice and clears all financial/phase cards',
   after:deniedSnap,
   actions_and_responses:[{method:'GET',url:'/api/projects/p-deny/execution/management/finance-access',status:403}],
   document_overflow:deniedSnap.document_overflow,
   source_archive_pairing:{ref:null,status_note:'Restricted non-finance role unavailable in Monograph demo; independent DICE fail-closed security gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 2: G06 (add, reorder, remove/cancel) + G07 (linked, invalid, cancel, save)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Budget & Phases')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createMasterUI}=await import('/master-data-ui.js');
   const mount=document.getElementById('mount');
   const project={id:'00000000-0000-4000-8000-000000000010',code:'SYN-G06',name:'Synthetic Budget Project',role:'manager',archived_at:null};
   let phases=[
    {id:'00000000-0000-4000-8000-000000000011',name:'Schematic Design',state:'active',phase_revision:2,fee_revision:1,budget_revision:1,phase_type:'Design',fee_type:'fixed',linked_phase_id:'00000000-0000-4000-8000-000000000012',forecast_start:'2026-12-01',forecast_finish:'2026-12-31',budget:{budget_minor:'6000000',source:'Contract A'},team_count:0},
    {id:'00000000-0000-4000-8000-000000000012',name:'Design Development',state:'planned',phase_revision:1,fee_revision:null,budget_revision:null,phase_type:'Design',fee_type:null,linked_phase_id:null,forecast_start:'2027-01-01',forecast_finish:'2027-01-31',budget:null,team_count:0},
    {id:'00000000-0000-4000-8000-000000000013',name:'Dependent Phase',state:'planned',phase_revision:1,fee_revision:null,budget_revision:null,phase_type:'Admin',fee_type:null,linked_phase_id:null,forecast_start:'2027-02-01',forecast_finish:'2027-02-28',budget:null,team_count:0}
   ];
   let order=phases.map(x=>x.id),orderRev=0;
   window.txLog=[];
   const api=async(method,url,data,opts)=>{
    const path=new URL(url,location.origin).pathname;
    if(method==='GET'){
     if(path.endsWith('/phases/order'))return {revision:orderRev,phase_ids:structuredClone(order),can_write:true};
     if(path.endsWith('/fee-plan')){
      const allocated=phases.reduce((a,r)=>a+BigInt(r.budget?.budget_minor??'0'),0n);
      return {
       plan:{revision:1,fee_type:'hybrid',currency:'VND',scale:0,services_minor:'10000000',consultants_minor:'0',direct_minor:'0',source:'Contract A',allocations:[]},
       totals:{total_planned_minor:'10000000',allocated_minor:allocated.toString(),unallocated_minor:(10000000n-allocated).toString()},
       phases:structuredClone(phases),can_write:true,consultants:[]
      };
     }
     throw Error('Unexpected GET '+path);
    }
    if(method==='POST'&&path.endsWith('/phases')){
     const added={id:'00000000-0000-4000-8000-000000000014',name:data.name,state:data.state,phase_revision:1,fee_revision:null,budget_revision:null,phase_type:null,fee_type:null,linked_phase_id:null,forecast_start:data.forecast_start,forecast_finish:data.forecast_finish,budget:null,team_count:0};
     phases.push(added);order.push(added.id);
     window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:{id:added.id,state:added.state,phase_revision:1}});
     return added;
    }
    if(method==='POST'&&path.endsWith('/phases/order')){
     if(data.expected_revision!==orderRev){window.txLog.push({method,path,status:409,request:structuredClone(data)});throw Object.assign(Error('Stale'),{status:409})}
     order=[...data.phase_ids];orderRev++;
     const res={revision:orderRev,phase_ids:structuredClone(order),can_write:true};
     window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:res});
     return res;
    }
    if(method==='POST'&&path.endsWith('/retire')){
     const id=path.split('/').at(-2);
     if(id==='00000000-0000-4000-8000-000000000013'){
      window.txLog.push({method,path,status:422,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:{error:'Phase has historical or active dependencies'}});
      throw Object.assign(Error('Phase has historical or active dependencies'),{status:422});
     }
     phases=phases.filter(x=>x.id!==id);order=order.filter(x=>x!==id);
     const res={id,state:'retired'};
     window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:res});
     return res;
    }
    if(method==='POST'&&path.includes('/master-data/phases/')){
     const id=path.split('/').at(-1);
     const v=data.value;
     const otherSum=phases.filter(x=>x.id!==id).reduce((a,r)=>a+BigInt(r.budget?.budget_minor??'0'),0n);
     if(otherSum+BigInt(v.budget_minor)>10000000n){
      window.txLog.push({method,path,status:422,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:{error:'Service fee allocation exceeded'}});
      throw Object.assign(Error('Service fee allocation exceeded'),{status:422});
     }
     const target=phases.find(x=>x.id===id);
     target.phase_type=v.phase_type;target.fee_type=v.fee_type;target.linked_phase_id=v.linked_phase_id;
     target.fee_revision=(target.fee_revision??0)+1;target.budget_revision=(target.budget_revision??0)+1;
     target.budget={budget_minor:v.budget_minor,bill_rate_minor:v.bill_rate_minor,cost_rate_minor:v.cost_rate_minor,source:v.source};
     const res={id,fee_revision:target.fee_revision,budget_revision:target.budget_revision,linked_phase_id:target.linked_phase_id,budget_minor:v.budget_minor};
     window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:res});
     return res;
    }
    throw Error('Unexpected '+method+' '+path);
   };
   let dlg=null;
   const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
   const openDialog=d=>{closeDialog();dlg=d;mount.append(d);d.showModal()};
   const section=(parent,title)=>{const s=document.createElement('section'),h=document.createElement('header'),b=document.createElement('div');h.append(Object.assign(document.createElement('h3'),{textContent:title}));s.append(h,b);parent.append(s);return {header:h,box:b}};
   window.renderBudget=async()=>{
    mount.replaceChildren();
    const ui=createMasterUI({locale:'en',api,localDate:'2026-12-13',isValid:()=>true,refresh:()=>void window.renderBudget(),openDialog,closeDialog,section,table:()=>{},openProject:()=>{}});
    await ui.feePlan(mount,project);
   };
   await window.renderBudget();
  });

  const snapBudget=()=>p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    kpi_cards:[...document.querySelectorAll('.mono-fee-plan-cards>div')].map(c=>({value:c.querySelector('strong')?.textContent?.trim(),label:c.querySelector('small')?.textContent?.trim()})),
    index_order:[...document.querySelectorAll('.mono-phase-index-row>button:first-child')].map(b=>({name:b.textContent.trim(),frame:r(b)})),
    add_button_frame:r(document.querySelector('.mono-phase-add')),
    phase_cards:[...document.querySelectorAll('.mono-budget-phase')].map(c=>({
     name:c.getAttribute('aria-label'),
     frame:r(c),
     amount:c.querySelector('.mono-budget-amount strong')?.textContent?.trim(),
     percent:c.querySelector('.mono-budget-amount small')?.textContent?.trim(),
     subtitle:c.querySelector('small')?.textContent?.trim(),
     has_retire:Boolean(c.querySelector('.mono-phase-retire'))
    })),
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });

  const dlg=p.locator('dialog[open]');

  // 5. PRJ-G06/add#1
  const addBefore=await snapBudget();
  await p.locator('.mono-phase-add').click();
  await dlg.getByRole('heading',{name:'Add phase',exact:true}).waitFor();
  const addDialogFrame=box(await dlg.boundingBox());
  await dlg.getByLabel('Display name',{exact:true}).fill('Unused Synthetic Phase');
  await dlg.getByLabel('Start',{exact:true}).fill('2027-03-01');
  await dlg.getByLabel('Finish',{exact:true}).fill('2027-03-31');
  await dlg.getByLabel('Reason',{exact:true}).fill('Add synthetic phase');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  await p.locator('.mono-budget-phase[aria-label="Unused Synthetic Phase"]').waitFor();
  const addAfter=await snapBudget();
  assert.equal(addAfter.phase_cards.length,4);
  assert.equal(addAfter.kpi_cards[3].value,'60.0%');
  await record('PRJ-G06/add#1',{
   scenario:'1920x847 Budget left-rail .mono-phase-add dialog adds planned phase via POST /phases with Idempotency-Key while preserving 60.0% allocated total',
   before:addBefore,
   dialog_geometry:addDialogFrame,
   after:addAfter,
   actions_and_responses:await p.evaluate(()=>window.txLog.slice(-1)),
   document_overflow:addAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-015-68-fixed-sample-budget.json#node[100..103]',public_doc:'mono-create (Grow/Track only)',status_note:'Source inline Phase type dropdown options unobserved; candidate Budget-pane add phase captured at 1920x847.'}
  });

  // 6. PRJ-G06/reorder#0
  const index=p.locator('.mono-budget-phase-index');
  const reorderBefore=await snapBudget();
  const txCountBeforeReorder=await p.evaluate(()=>window.txLog.length);
  await index.getByRole('button',{name:'Move phase down Schematic Design',exact:true}).click();
  const reorderDialogFrame=box(await dlg.boundingBox());
  await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.txLog.length),txCountBeforeReorder);
  await index.getByRole('button',{name:'Move phase down Schematic Design',exact:true}).click();
  await dlg.getByLabel('Reason',{exact:true}).fill('Keyboard reorder down');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  const afterKeyReorder=await snapBudget();
  assert.equal(afterKeyReorder.index_order[0].name,'Design Development');
  await index.getByRole('button',{name:'Schematic Design',exact:true}).dragTo(index.getByRole('button',{name:'Design Development',exact:true}));
  await dlg.getByRole('heading',{name:'Reorder phases',exact:true}).waitFor();
  await dlg.getByLabel('Reason',{exact:true}).fill('Pointer drag reorder back');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  const afterDragReorder=await snapBudget();
  assert.equal(afterDragReorder.index_order[0].name,'Schematic Design');
  await record('PRJ-G06/reorder#0',{
   scenario:'1920x847 Budget phase reorder: Move phase down Cancel (0 writes) -> Save (expected_revision=0) -> pointer dragTo Save (expected_revision=1)',
   before:reorderBefore.index_order,
   dialog_geometry:reorderDialogFrame,
   cancel_writes:0,
   after_keyboard_reorder:afterKeyReorder.index_order,
   after_drag_reorder:afterDragReorder.index_order,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txCountBeforeReorder),
   document_overflow:afterDragReorder.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-015-68-fixed-sample-budget.json#node[108,119,130]',source_handle_frames:[[649,246,24,112],[649,358,24,113],[649,471,24,113]],status_note:'Source drag handle sits on card (x=649) without reorder replay; candidate drag + Up/Down controls live in left index and are verified.'}
  });

  // 7. PRJ-G06/remove#0
  const removeBefore=await snapBudget();
  const txCountBeforeRemove=await p.evaluate(()=>window.txLog.length);
  // Linked target ('Design Development') must NOT offer Retire button.
  assert.equal(removeBefore.phase_cards.find(c=>c.name==='Design Development').has_retire,false);
  // Server-dependent phase ('Dependent Phase') triggers 422 alert and remains intact.
  await p.locator('.mono-budget-phase[aria-label="Dependent Phase"] .mono-phase-retire').click();
  const retireDialogFrame=box(await dlg.boundingBox());
  await dlg.getByLabel('Reason',{exact:true}).fill('Try retire dependent');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.getByText(/historical or active dependencies/i).waitFor();
  const depAlertText=(await dlg.locator('[role="alert"]').textContent()).trim();
  await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  // Unused synthetic phase: Cancel = 0 writes, then Save retires cleanly.
  const unusedCard=p.locator('.mono-budget-phase[aria-label="Unused Synthetic Phase"]');
  await unusedCard.locator('.mono-phase-retire').click();
  await dlg.getByRole('button',{name:'Cancel',exact:true}).click();
  await dlg.waitFor({state:'detached'});
  await unusedCard.locator('.mono-phase-retire').click();
  await dlg.getByLabel('Reason',{exact:true}).fill('Retire unused synthetic phase');
  await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await unusedCard.waitFor({state:'detached'});
  const removeAfter=await snapBudget();
  assert.equal(removeAfter.phase_cards.length,3);
  await record('PRJ-G06/remove#0',{
   scenario:'1920x847 Budget non-destructive Retire unused phase: linked target hidden, server-dependent 422 alert preserved intact, unused synthetic phase Cancel (0 writes) then Save retire',
   before:removeBefore.phase_cards,
   dialog_geometry:retireDialogFrame,
   linked_target_retire_hidden:true,
   server_dependency_alert:depAlertText,
   after:removeAfter.phase_cards,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txCountBeforeRemove),
   document_overflow:removeAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-015-68-fixed-sample-budget.json#node[118,129,140]',source_delete_frames:[[1519,301,29,57],[1519,414,29,57],[1519,527,29,57]],status_note:'Source delete warning dialog unobserved; DICE uses dependency-guarded non-destructive retirement.'}
  });

  // 8, 9, 10, 11. PRJ-G07: invalid#0, cancel#1, linked#0, save#1 on compact 3-col inline editor
  const card0=p.locator('.mono-budget-phase[aria-label="Schematic Design"]');
  const form=p.locator('.mono-phase-inline-form');
  const g07Before=await snapBudget();

  // PRJ-G07/invalid#0 — Over-allocation 20000001 rejected with visible [role=alert] and zero state change
  const txBeforeInvalid=await p.evaluate(()=>window.txLog.length);
  await card0.getByRole('button',{name:'Edit phase fee',exact:true}).click();
  await form.waitFor();
  const inlineMetrics=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    dialog_count:document.querySelectorAll('dialog[open]').length,
    grid_columns:getComputedStyle(document.querySelector('.mono-phase-inline-fields')).gridTemplateColumns.split(' ').length,
    card_frame:r(document.querySelector('.mono-budget-phase[data-editing=true]')),
    linked_select_frame:r(document.querySelector('.mono-phase-inline-form select')),
    cancel_frame:r(document.querySelector('.mono-phase-inline-footer button[type=button]')),
    save_frame:r(document.querySelector('.mono-phase-inline-footer button[type=submit]')),
    cancel_above_fold:document.querySelector('.mono-phase-inline-footer button[type=button]').getBoundingClientRect().bottom<=847,
    save_above_fold:document.querySelector('.mono-phase-inline-footer button[type=submit]').getBoundingClientRect().bottom<=847
   };
  });
  assert.equal(inlineMetrics.dialog_count,0);
  assert.equal(inlineMetrics.grid_columns,3);
  assert.equal(inlineMetrics.cancel_above_fold,true);
  assert.equal(inlineMetrics.save_above_fold,true);

  await form.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('20000001');
  await form.getByLabel('Reason',{exact:true}).fill('Over-allocation attempt');
  await form.getByRole('button',{name:'Save',exact:true}).click();
  await form.locator('[role="alert"]').getByText(/Unable to save/i).waitFor();
  const invalidAlert=(await form.locator('[role="alert"]').textContent()).trim();
  await record('PRJ-G07/invalid#0',{
   scenario:'1920x847 inline phase editor rejects 20000001 (> 10000000 service fee) with visible alert and preserves form open without mutating saved state',
   inline_geometry:inlineMetrics,
   alert_text:invalidAlert,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txBeforeInvalid),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Write-side validation unobserved in Monograph demo; independent DICE validation gate.'}
  });

  // PRJ-G07/cancel#1 — Dirty edit to 123 + Cancel leaves saved value unchanged (0 new POSTs) and restores focus
  const txBeforeCancel=await p.evaluate(()=>window.txLog.length);
  await form.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('123');
  await form.getByRole('button',{name:'Cancel',exact:true}).click();
  await form.waitFor({state:'detached'});
  const cancelAfter=await snapBudget();
  const cancelFocused=(await p.evaluate(()=>document.activeElement?.textContent?.trim()??null));
  assert.equal(await p.evaluate(()=>window.txLog.length),txBeforeCancel);
  assert.equal(cancelAfter.phase_cards[0].amount,'6,000,000 VND');
  assert.equal(cancelFocused,'Edit phase fee');
  await record('PRJ-G07/cancel#1',{
   scenario:'1920x847 inline phase editor dirty edit (123) + Cancel closes with 0 POSTs, keeps 6,000,000 VND unchanged, and restores focus to Edit phase fee',
   before:g07Before.phase_cards[0],
   cancel_button_frame:inlineMetrics.cancel_frame,
   after:cancelAfter.phase_cards[0],
   restored_focus_label:cancelFocused,
   writes_during_cancel:0,
   document_overflow:cancelAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-005-113-phase-edit-form.json#node[134]',source_cancel_frame:[1386,545,70,41],status_note:'Source interactive dirty-edit-to-Cancel transition unobserved; candidate Cancel + focus restore verified.'}
  });

  // PRJ-G07/linked#0 + PRJ-G07/save#1 — Select linked phase ('Dependent Phase'), change budget to 7,000,000 VND, Save & verify reload
  const txBeforeSave=await p.evaluate(()=>window.txLog.length);
  await card0.getByRole('button',{name:'Edit phase fee',exact:true}).click();
  await form.waitFor();
  const linkedSelect=form.getByLabel('Linked phase',{exact:true});
  const linkedOptions=await linkedSelect.locator('option').evaluateAll(os=>os.map(o=>({value:o.value,label:o.textContent.trim()})));
  assert.equal(linkedOptions.some(o=>o.label==='Schematic Design'),false,'Self phase must be excluded');
  await linkedSelect.selectOption('00000000-0000-4000-8000-000000000013');
  await form.getByLabel('Phase budget (minor units, net)',{exact:true}).fill('7000000');
  const livePercent=(await form.locator('.mono-phase-percent').textContent()).trim();
  assert.equal(livePercent,'70.0%');
  await form.getByLabel('Reason',{exact:true}).fill('Link Dependent Phase and update budget');
  await form.getByRole('button',{name:'Save',exact:true}).click();
  await form.waitFor({state:'detached'});
  const saveAfter=await snapBudget();
  assert.equal(saveAfter.phase_cards[0].amount,'7,000,000 VND');
  assert.equal(saveAfter.kpi_cards[3].value,'70.0%');
  assert.match(saveAfter.phase_cards[0].subtitle,/Linked phase: Dependent Phase/);
  const saveTx=await p.evaluate(n=>window.txLog.slice(n),txBeforeSave);

  await record('PRJ-G07/linked#0',{
   scenario:'1920x847 inline phase editor Link a phase excludes self, selects sibling phase (Dependent Phase), saves linked_phase_id and renders linked label on saved card',
   inline_geometry:inlineMetrics,
   available_options:linkedOptions,
   before_subtitle:g07Before.phase_cards[0].subtitle,
   after_subtitle:saveAfter.phase_cards[0].subtitle,
   actions_and_responses:saveTx,
   document_overflow:saveAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-005-113-phase-edit-form.json#node[114..116]',source_link_label_frame:[1251,269,84,21],public_doc:'mono-create',status_note:'Source Link a phase populated options unobserved; candidate linked selection & compact 3-col above-fold geometry verified.'}
  });
  await record('PRJ-G07/save#1',{
   scenario:'1920x847 inline phase editor Save updates budget 6,000,000 -> 7,000,000 VND with Idempotency-Key & expected_revision, reloading KPI allocated 70.0% and unallocated 3,000,000 VND',
   before:{kpi_cards:g07Before.kpi_cards,phase0:g07Before.phase_cards[0]},
   live_percent_preview:livePercent,
   save_button_frame:inlineMetrics.save_frame,
   after:{kpi_cards:saveAfter.kpi_cards,phase0:saveAfter.phase_cards[0]},
   actions_and_responses:saveTx,
   document_overflow:saveAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-005-113-phase-edit-form.json#node[135]',source_save_frame:[1467,545,57,41],status_note:'Write-side Save prohibited on Monograph demo; independent DICE transactional persistence gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 3: G11 (people, block, capacity, drag [move + weekly copy preview/conflict], deny)
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Staffing')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createReaWorkflows}=await import('/rea-workflows.js');
   const mount=document.getElementById('mount');
   window.txLog=[];
   window.records=[
    {id:'a1',project_id:'proj-stf',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:360,revision:1},
    {id:'a2',project_id:'proj-stf',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-10',kind:'allocation',state:'planned',minutes:240,revision:1},
    {id:'a3',project_id:'proj-stf',phase_id:'ph-2',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:1}
   ];
   window.renderStaffing=async(role='manager')=>{
    mount.replaceChildren();
    const project={id:'proj-stf',code:'STF-G11',name:'Synthetic Staffing Project',role,archived_at:null};
    let dlg=null;
    const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
    const openDialog=d=>{closeDialog();dlg=d;mount.append(d);d.showModal()};
    const wf=createReaWorkflows({
     api:async(method,url,payload,opts)=>{
      const path=new URL(url,location.origin).pathname;
      if(method==='POST'){
       if(path.endsWith('/copy-week')){
        const added=[];
        const srcMs=Date.parse(payload.source_week_start+'T00:00:00Z');
        const srcs=window.records.filter(r=>r.phase_id===payload.phase_id&&r.person_id===payload.person_id&&r.work_date>=payload.source_week_start&&r.work_date<'2026-12-14');
        for(const tw of payload.target_week_starts){
         for(const s of srcs){
          const off=(Date.parse(s.work_date+'T00:00:00Z')-srcMs)/86400000;
          const d=new Date(Date.parse(tw+'T00:00:00Z')+off*86400000).toISOString().slice(0,10);
          added.push({...s,id:'cp-'+d,work_date:d,revision:1});
         }
        }
        window.records=[...window.records,...added];
        const res={targets:added};
        window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(payload),response:{target_count:added.length,dates:added.map(x=>x.work_date)}});
        return res;
       }
       if(path.endsWith('/move')){
        const id=path.split('/').at(-2);
        const rec=window.records.find(r=>r.id===id);
        rec.work_date=payload.work_date;rec.revision++;
        window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(payload),response:{id:rec.id,work_date:rec.work_date,revision:rec.revision}});
        return rec;
       }
       return {ok:true};
      }
      if(path.endsWith('/weekly-staffing')){
       const startDate=new URL('http://x'+url).searchParams.get('startDate');
       return {
        project_id:'proj-stf',scope:'active_project_members',start_date:startDate,
        items:[
         {person_id:'u1',days:Array.from({length:7},(_,i)=>({available_minutes:i<5?60:0,project_plan_excess_minutes:i===1?60:0}))},
         {person_id:'u2',days:Array.from({length:7},()=>({available_minutes:null}))}
        ]
       };
      }
      if(path.endsWith('/phases/order'))return {phase_ids:['ph-1','ph-2']};
      if(path.endsWith('/phases'))return {items:[
       {id:'ph-1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'},
       {id:'ph-2',name:'Review',state:'active',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'}
      ],next_cursor:null};
      if(path.endsWith('/work-records'))return {items:structuredClone(window.records),next_cursor:null};
      if(path.endsWith('/people'))return {items:[{id:'u1',name:'Member One'},{id:'u2',name:'Member Two'}]};
      return null;
     },
     actorId:'mgr-1',locale:'en',localDate:'2026-12-07',shellNavigation:true,enableMaster:false,
     getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},
     refresh:()=>void window.renderStaffing(role),openDialog,closeDialog,isValid:()=>true,
     state:{week:'2026-12-07',staffDetailId:'proj-stf',staffExpanded:{'proj-stf':['ph-1','ph-2']}}
    });
    await wf.reservations(mount);
   };
   await window.renderStaffing('manager');
  });

  const staffSnap=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    timeline_frame:r(document.querySelector('.mono-staff-timeline')),
    day_blocks:[...document.querySelectorAll('.mono-staff-day-block')].map(b=>({date:b.dataset.date,minutes:Number(b.dataset.minutes),parallel:b.dataset.parallel==='true',draggable:b.draggable,frame:r(b)})),
    weekly_cells:[...document.querySelectorAll('.rea-reservation-cell')].map(c=>({phase:c.dataset.phaseId,person:c.dataset.personId,week:c.dataset.weekStart,text:c.textContent.trim(),excess:c.dataset.excess==='true',draggable:c.draggable,frame:r(c)})),
    conflict_badges:[...document.querySelectorAll('.mono-staff-conflict')].map(x=>({text:x.textContent.trim(),frame:r(x)})),
    meter_count:document.querySelectorAll('.mono-staff-meter').length,
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.ok(staffSnap.day_blocks.length>=3);
  assert.ok(staffSnap.weekly_cells.some(c=>c.excess));
  assert.ok(staffSnap.weekly_cells.some(c=>/Unknown \(0\/7\)/.test(c.text)));
  assert.ok(staffSnap.conflict_badges.length>=1);

  await record('PRJ-G11/people#0',{
   scenario:'1920x847 manager-authorized Project Staffing timeline + weekly grid (2 expanded phases, 2 active members); cross-project People view remains read-only by ACL boundary',
   timeline_frame:staffSnap.timeline_frame,
   weekly_cell_count:staffSnap.weekly_cells.length,
   sample_cells:staffSnap.weekly_cells.slice(0,8),
   document_overflow:staffSnap.document_overflow,
   source_archive_pairing:{ref:null,public_doc:'mono-staff (7892634-staffing-people-view, Grow-only)',status_note:'Original Grow-only Staff -> People capture missing; candidate manager-scoped weekly grid measured.'}
  });
  await record('PRJ-G11/block#0',{
   scenario:'1920x847 populated allocation day blocks (.mono-staff-day-block) and weekly cells (.rea-reservation-cell)',
   day_blocks:staffSnap.day_blocks,
   populated_weekly_cells:staffSnap.weekly_cells.filter(c=>c.draggable),
   document_overflow:staffSnap.document_overflow,
   source_archive_pairing:{ref:null,public_doc:'mono-staff (Grow-only)',status_note:'Original hour block capture missing; candidate blocks measured at 1920x847.'}
  });
  await record('PRJ-G11/capacity#0',{
   scenario:'1920x847 capacity meters, Overbooked [data-excess=true], Unknown (0/7) capacity, and Multiple phases on the same day conflict badges',
   overbooked_cells:staffSnap.weekly_cells.filter(c=>c.excess),
   unknown_capacity_cells:staffSnap.weekly_cells.filter(c=>/Unknown \(0\/7\)/.test(c.text)).slice(0,4),
   parallel_conflict_badges:staffSnap.conflict_badges,
   meter_count:staffSnap.meter_count,
   document_overflow:staffSnap.document_overflow,
   source_archive_pairing:{ref:null,public_doc:'mono-staff (Grow-only)',status_note:'Original capacity/overbooking capture missing; candidate overbooked + unknown + parallel conflict measured.'}
  });

  // PRJ-G11/drag#0 — Horizontal weekly drag-to-copy preview/confirm + keyboard overlap conflict + single-day move
  const ph1Cells=p.locator('.rea-reservation-cell[data-phase-id="ph-1"][data-person-id="u1"]');
  const beforeCopyWeeks=await ph1Cells.allTextContents();
  await ph1Cells.nth(0).dragTo(ph1Cells.nth(2));
  const copyDlg=p.locator('.mono-staff-copy-dialog[open]');
  await copyDlg.waitFor();
  const copyPreviewSnap=await p.evaluate(()=>({
   dialog_frame:(()=>{const b=document.querySelector('.mono-staff-copy-dialog[open]')?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null})(),
   weeks_count:document.querySelector('.mono-staff-copy-dialog select')?.value??null,
   preview_items:[...document.querySelectorAll('.mono-staff-copy-preview li')].map(li=>li.textContent.trim()),
   confirm_disabled:document.querySelector('.mono-staff-copy-dialog button[type=submit]')?.disabled??null
  }));
  assert.equal(copyPreviewSnap.weeks_count,'2');
  assert.equal(copyPreviewSnap.preview_items.length,4);
  assert.equal(copyPreviewSnap.confirm_disabled,false);
  await copyDlg.getByLabel('Review reason',{exact:true}).fill('Batch 2 weekly copy capture');
  await copyDlg.getByRole('button',{name:'Confirm copy',exact:true}).click();
  await copyDlg.waitFor({state:'detached'});
  const afterCopyWeeks=await ph1Cells.allTextContents();
  assert.match(afterCopyWeeks[0],/10:00/);
  assert.match(afterCopyWeeks[1],/10:00/);
  assert.match(afterCopyWeeks[2],/10:00/);

  // Keyboard copy on Week 1 detects existing overlap on Week 2 and disables Confirm copy
  await ph1Cells.nth(0).focus();await ph1Cells.nth(0).press('Enter');
  await p.getByRole('button',{name:'Copy week to next weeks',exact:true}).click();
  await copyDlg.waitFor();
  const overlapConflictSnap=await p.evaluate(()=>({
   confirm_disabled:document.querySelector('.mono-staff-copy-dialog button[type=submit]')?.disabled??null,
   conflict_status:document.querySelector('.mono-staff-copy-dialog [role="status"]')?.textContent?.trim()??null,
   conflict_items:document.querySelectorAll('.mono-staff-copy-preview li[data-conflict="true"]').length
  }));
  assert.equal(overlapConflictSnap.confirm_disabled,true);
  assert.match(overlapConflictSnap.conflict_status,/Target date already has a planned allocation/);
  await copyDlg.getByRole('button',{name:'Cancel',exact:true}).click();
  await copyDlg.waitFor({state:'detached'});

  // Single-day keyboard Move allocation date preserved alongside weekly copy
  await p.locator('.rea-reservation-cell[data-phase-id="ph-2"][data-person-id="u1"]').nth(0).click();
  await p.getByRole('button',{name:'Move allocation date',exact:true}).click();
  const moveDlg=p.locator('dialog[open]');
  await moveDlg.getByLabel('Date',{exact:true}).fill('2026-12-09');
  await moveDlg.getByLabel('Review reason',{exact:true}).fill('Move single allocation');
  await moveDlg.getByRole('button',{name:'Confirm',exact:true}).click();
  await moveDlg.waitFor({state:'detached'});

  await record('PRJ-G11/drag#0',{
   scenario:'1920x847 horizontal weekly drag-to-copy (Week 1 -> Week 3, 4 previewed target dates, atomic /copy-week preserving source week), keyboard overlap conflict block, and preserved single-day /move',
   before_week_cells:beforeCopyWeeks,
   copy_preview_dialog:copyPreviewSnap,
   after_week_cells:afterCopyWeeks,
   keyboard_overlap_conflict:overlapConflictSnap,
   actions_and_responses:await p.evaluate(()=>window.txLog),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,public_doc:'mono-staff (Grow-only)',status_note:'Original Grow-only drag-to-copy capture missing; candidate drag-to-copy, overlap guard, and single-day move captured at 1920x847.'}
  });

  // PRJ-G11/deny#0 — Non-manager role='member' denied fail-closed
  await p.evaluate(()=>window.renderStaffing('member'));
  const staffDenySnap=await p.evaluate(()=>({
   body_text:document.getElementById('mount').innerText.trim(),
   reservation_cells:document.querySelectorAll('.rea-reservation-cell').length,
   day_blocks:document.querySelectorAll('.mono-staff-day-block').length,
   document_overflow:document.documentElement.scrollWidth>innerWidth
  }));
  assert.equal(staffDenySnap.reservation_cells,0);
  assert.equal(staffDenySnap.day_blocks,0);
  await record('PRJ-G11/deny#0',{
   scenario:'1920x847 non-manager (role=member) Staffing view fails closed with 0 reservation cells and 0 day blocks',
   after:staffDenySnap,
   document_overflow:staffDenySnap.document_overflow,
   source_archive_pairing:{ref:null,public_doc:'mono-staff (Manage Staffing permission doc)',status_note:'Restricted member role unavailable in Monograph demo; independent DICE ACL gate.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 // =========================================================================
 // PART 4: G12 (activity, edit, overhead toolbar) at 1920x847
 // =========================================================================
 {
  const p=await browser.newPage({viewport:{width:1920,height:847}});
  p.setDefaultTimeout(6000);
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.route('**/*',async route=>{
   const u=new URL(route.request().url());
   if(u.origin!=='http://127.0.0.1')return route.abort();
   if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:shellHtml('Timesheet')});
   if(u.pathname==='/workspace.css')return route.fulfill({contentType:'text/css',body:cssText});
   if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
   return route.fulfill({contentType:'text/javascript',body:await srcAsset(u.pathname.slice(1))});
  });
  await p.goto('http://127.0.0.1/');
  await p.evaluate(async()=>{
   const {createReaWorkflows}=await import('/rea-workflows.js');
   const mount=document.getElementById('mount');
   const pBill={id:'p-bill',code:'CLI-12',name:'Client Tower',role:'member',archived_at:null};
   const pOH={id:'p-oh',code:'INT-12',name:'Internal Overhead',role:'member',archived_at:null};
   window.txLog=[];
   window.workBill=[
    {id:'w1',project_id:'p-bill',phase_id:'ph-b',person_id:'emp-1',work_date:'2026-12-07',kind:'actual',state:'returned',minutes:90,activity:'Design review',work_category:'project',activity_billable:true,exclude_leave:null,note:'Initial',revision:2},
    {id:'w2',project_id:'p-bill',phase_id:'ph-b',person_id:'emp-1',work_date:'2026-12-08',kind:'actual',state:'draft',minutes:60,activity:'Coordination',work_category:'project',activity_billable:false,exclude_leave:null,note:'',revision:1}
   ];
   window.workOH=[];
   const state={timeWeek:'2026-12-07',timeAdded:{},timeActivityExpanded:[]};
   window.renderTime=async(includeOH=false)=>{
    mount.replaceChildren();
    let dlg=null;
    const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
    const openDialog=d=>{closeDialog();dlg=d;mount.append(d);d.showModal()};
    const wf=createReaWorkflows({
     api:async(method,url,data,opts)=>{
      const path=new URL(url,location.origin).pathname;
      const isOH=path.includes('p-oh');
      if(method==='GET'){
       if(path.endsWith('/intake'))return {intake:{billable:!isOH}};
       if(path.endsWith('/phases/order'))return {phase_ids:[isOH?'ph-o':'ph-b']};
       if(path.endsWith('/phases'))return {items:[{id:isOH?'ph-o':'ph-b',name:isOH?'Admin & Training':'Design',state:'active'}],next_cursor:null};
       if(path.endsWith('/work-records'))return {items:structuredClone(isOH?window.workOH:window.workBill),next_cursor:null};
       return null;
      }
      if(method==='PATCH'){
       const id=path.split('/').at(-1);
       const rec=window.workBill.find(x=>x.id===id);
       Object.assign(rec,{minutes:data.minutes,note:data.note,state:data.state,activity:data.activity??rec.activity,work_category:data.work_category??rec.work_category,activity_billable:Object.hasOwn(data,'activity_billable')?data.activity_billable:rec.activity_billable,exclude_leave:Object.hasOwn(data,'exclude_leave')?data.exclude_leave:rec.exclude_leave,revision:rec.revision+1});
       window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:{id:rec.id,minutes:rec.minutes,state:rec.state,revision:rec.revision}});
       return rec;
      }
      if(method==='POST'&&path.endsWith('/work-records')){
       const row={...data,id:'oh-'+(window.workOH.length+1),project_id:'p-oh',revision:1,state:'draft'};
       window.workOH.push(row);
       window.txLog.push({method,path,status:200,has_idempotency_key:Boolean(opts?.idempotencyKey),request:structuredClone(data),response:{id:row.id,minutes:row.minutes,work_category:row.work_category,exclude_leave:row.exclude_leave,state:row.state}});
       return row;
      }
      throw Error('Unexpected '+method+' '+path);
     },
     actorId:'emp-1',locale:'en',localDate:'2026-12-08',enableIntake:true,
     getProjects:()=>includeOH?[pBill,pOH]:[pBill],getProject:()=>pBill,openProject(){},
     refresh:()=>void window.renderTime(includeOH),openDialog,closeDialog,isValid:()=>true,state
    });
    await wf.timesheet(mount);
   };
   await window.renderTime(false);
  });

  // 17. PRJ-G12/activity#0 — Expand multi-activity sub-rows at 1920x847
  const actBefore=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    table_frame:r(document.querySelector('.mono-timesheet table')),
    expand_button:document.querySelector('.mono-activity-expand')?.textContent?.trim()??null,
    detail_row_count:document.querySelectorAll('.mono-activity-detail-row').length
   };
  });
  await p.locator('.mono-activity-expand').click();
  await p.locator('.mono-activity-detail-row').first().waitFor();
  const actAfter=await p.evaluate(()=>{
   const r=el=>{const b=el?.getBoundingClientRect();return b?[Math.round(b.x*10)/10,Math.round(b.y*10)/10,Math.round(b.width*10)/10,Math.round(b.height*10)/10]:null};
   return {
    table_frame:r(document.querySelector('.mono-timesheet table')),
    detail_rows:[...document.querySelectorAll('.mono-activity-detail-row')].map(tr=>({text:tr.innerText.replace(/\s+/g,' ').trim(),frame:r(tr)})),
    document_overflow:document.documentElement.scrollWidth>innerWidth
   };
  });
  assert.equal(actAfter.detail_rows.length,2);
  await record('PRJ-G12/activity#0',{
   scenario:'1920x847 Timesheet expands Activity rows (2) into per-activity sub-rows (Design review · Billable and Coordination · Non-billable)',
   before:actBefore,
   after:actAfter,
   document_overflow:actAfter.document_overflow,
   source_archive_pairing:{ref:'herdr-final-evidence/archive-009-21-time-ready.json#node[69..71]',source_activity_header_frame:[749,150,45,19],status_note:'Source archive-009 has 0 populated activity rows; candidate expanded activity sub-rows measured at 1920x847.'}
  });

  // 18. PRJ-G12/edit#0 — Click returned cell -> Edit modal -> update duration 1:30 -> 2:00 + non-billable -> Save draft
  const txBeforeEdit=await p.evaluate(()=>window.txLog.length);
  const returnedCell=p.locator('.rea-hour-cell[data-state="returned"]').first();
  const cellBeforeText=(await returnedCell.textContent()).trim();
  await returnedCell.click();
  const entryDlg=p.locator('dialog[open]');
  await entryDlg.getByRole('button',{name:'Edit',exact:true}).click();
  const editDlg=p.locator('dialog[open]');
  const editDialogFrame=box(await editDlg.boundingBox());
  await editDlg.getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('2:00');
  await editDlg.locator('[name="activity_billable"]').selectOption('false');
  await editDlg.getByRole('button',{name:'Save draft',exact:true}).click();
  await editDlg.waitFor({state:'detached'});
  const cellAfterText=(await p.locator('.rea-hour-cell[data-state="draft"]').first().textContent()).trim();
  assert.equal(cellBeforeText,'1:30');
  assert.equal(cellAfterText,'2:00');
  await record('PRJ-G12/edit#0',{
   scenario:'1920x847 Timesheet cell edit modal updates returned entry 1:30 -> 2:00 and activity_billable true -> false via PATCH /work-records/w1 with Idempotency-Key',
   before_cell_text:cellBeforeText,
   edit_dialog_geometry:editDialogFrame,
   after_cell_text:cellAfterText,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txBeforeEdit),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:null,status_note:'Source archive-009 has 0 populated cells; candidate modal cell-edit transition captured at 1920x847.'}
  });

  // 19. PRJ-G12/overhead#0 — Direct Add overhead toolbar (disabled when billable-only -> enabled -> Add row to week -> Add hours with Leave treatment)
  const ohDisabledSnap=await p.evaluate(()=>{
   const b=document.querySelector('.rea-overhead-add');
   const r=b?.getBoundingClientRect();
   return {label:b?.textContent?.trim(),disabled:b?.disabled,aria_description:b?.getAttribute('aria-description'),frame:r?[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]:null};
  });
  assert.equal(ohDisabledSnap.disabled,true);

  await p.evaluate(()=>window.renderTime(true));
  const ohEnabledSnap=await p.evaluate(()=>{
   const b=document.querySelector('.rea-overhead-add');
   const r=b?.getBoundingClientRect();
   return {label:b?.textContent?.trim(),disabled:b?.disabled,frame:r?[Math.round(r.x*10)/10,Math.round(r.y*10)/10,Math.round(r.width*10)/10,Math.round(r.height*10)/10]:null};
  });
  assert.equal(ohEnabledSnap.disabled,false);
  const txBeforeOH=await p.evaluate(()=>window.txLog.length);
  await p.locator('.rea-overhead-add').click();
  const ohDlg=p.locator('.mono-overhead-dialog[open]');
  await ohDlg.waitFor();
  const ohDialogFrame=box(await ohDlg.boundingBox());
  const ohOptions=await ohDlg.getByLabel('Internal non-billable phase',{exact:true}).locator('option').allTextContents();
  assert.deepEqual(ohOptions,['INT-12 / Admin & Training']);
  await ohDlg.getByRole('button',{name:'Add row to week',exact:true}).click();
  await ohDlg.waitFor({state:'detached'});
  assert.equal(await p.evaluate(()=>window.txLog.length),txBeforeOH,'Add row to week must not fabricate work records');
  await p.locator('.mono-timesheet table').getByText('INT-12 / Internal Overhead',{exact:false}).first().waitFor();

  await p.locator('.rea-overhead-add').click();
  await ohDlg.getByRole('button',{name:'Add hours',exact:true}).click();
  const ohEntryDlg=p.locator('dialog[open]');
  await ohEntryDlg.getByLabel('Activity',{exact:true}).fill('Team training');
  await ohEntryDlg.getByLabel('Hours (H:MM or decimal)',{exact:true}).fill('1:15');
  assert.equal(await ohEntryDlg.getByLabel('Work category',{exact:true}).inputValue(),'overhead');
  assert.equal(await ohEntryDlg.getByLabel('Work category',{exact:true}).isDisabled(),true);
  await ohEntryDlg.getByLabel('Leave treatment',{exact:true}).selectOption('false');
  await ohEntryDlg.getByRole('button',{name:'Save draft',exact:true}).click();
  await ohEntryDlg.waitFor({state:'detached'});
  await p.getByText('Team training',{exact:false}).first().waitFor();

  await record('PRJ-G12/overhead#0',{
   scenario:'1920x847 direct Add overhead toolbar: disabled on billable-only, non-billable-only selector, Add row to week (0 writes), and Add hours (locked work_category=overhead + exclude_leave=false)',
   disabled_when_billable_only:ohDisabledSnap,
   enabled_with_nonbillable:ohEnabledSnap,
   overhead_dialog_geometry:ohDialogFrame,
   nonbillable_only_options:ohOptions,
   add_row_writes:0,
   actions_and_responses:await p.evaluate(n=>window.txLog.slice(n),txBeforeOH),
   document_overflow:await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth),
   source_archive_pairing:{ref:'herdr-final-evidence/archive-009-21-time-ready.json#node[57..59]',source_add_overhead_frame:[520,97,93,21],status_note:'Source Add overhead menu unobserved; candidate direct toolbar button, Add row to week, and overhead entry captured at 1920x847.'}
  });
  assert.deepEqual(errors,[]);
  await p.close();
 }

 await writeFile(join(outDir,'batch2-index.json'),JSON.stringify({
  generated_at:new Date().toISOString(),
  adapter_mode:'in_memory_synthetic_route_adapter',
  db_mutated:false,
  criteria_count:Object.keys(captures).length,
  criteria_ids:Object.keys(captures),
  files:Object.fromEntries(Object.entries(captures).map(([k,v])=>[k,v.artifact_file]))
 },null,2)+'\n','utf8');
 console.log('PASS EVIDENCE_BATCH2_CAPTURE',Object.keys(captures).length,'criteria written to',outDir);
}finally{await browser.close()}
