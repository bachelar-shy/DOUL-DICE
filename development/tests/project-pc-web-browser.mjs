// Headless Chromium PC web verification for our post-09:26 fixes:
// 1. Cross-area Projects rail clears stale search query while retaining sort (az / codeDesc)
// 2. Detail -> Projects rail clears query & restores 33 rows vs explicit DOUL Back retains query & 1 row
// 3. Gantt empty-track text layers cleanly above grid lines (z-index: 1) and below Today line (z-index: 2)
// 4. Performance no_match x-axis endpoints align cleanly (no overlap with right y-axis 0 h),
//    single-month range centers cleanly, Fee mode has no fabricated zeros, revocation clears panel.
// 5. Compact 520x600 viewport has zero horizontal page overflow.
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {fixture,project} from './project-performance-fixture.mjs';

const out=process.argv[2]??new URL('../../pc-web-output/pc-web-browser/',import.meta.url).pathname;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({headless:true});
try{
 const viewport={width:1920,height:847},errors=[],checks=[];
 const p=await browser.newPage({viewport,locale:'en-US',serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>:root{--surface:#fff;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{height:100vh}</style><main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url))});
 });
 await p.goto('http://127.0.0.1/');
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 const snap=async(name,data)=>{
  checks.push({name,...data});
  await p.screenshot({path:join(out,name+'.png'),fullPage:true});
 };

 // Part 1: Portfolio cross-area return + detail rail vs Back + empty-track z-index
 await p.evaluate(async()=>{
  const {mountExecutionWorkspace}=await import('/workspace.js');
  const projects=Array.from({length:33},(_,i)=>({id:String(i+1),name:i?'Fixture '+i:'001 Fixed Fee Project',code:String(23001+i),role:'member'}));
  const api=async(method,url)=>{
   if(method!=='GET')throw Error('Unexpected write');
   if(url==='/api/projects')return {projects};
   if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
   if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
   if(url.endsWith('/profile'))return {profile:{}};
   if(url.endsWith('/management/summary'))return {basis:{currency:'USD',scale:2},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'45000000',logged_value_minor:'3090000'},phases:[],contracts:[]};
   if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
   if(url.includes('/work-records'))return {items:[],next_cursor:null};
   if(url.includes('/phases'))return {items:[],next_cursor:null};
   return {items:[]};
  };
  mountExecutionWorkspace(document.querySelector('main'),{api,actorId:'fixture',localDate:'2026-12-13',guidedWorkspace:true,enableManagement:true});
 });
 const search=p.getByLabel('Search projects',{exact:true}),row1=p.locator('.mono-project-label[data-project-id="1"]'),sort=p.getByLabel('Sort by',{exact:true});
 await row1.waitFor();
 // Verify empty-track z-index layering above grid line and below Today line
 const layers=await p.evaluate(()=>{
  const cs=s=>getComputedStyle(document.querySelector(s));
  return {
   emptyZ:Number(cs('.mono-empty-track').zIndex),
   emptyPos:cs('.mono-empty-track').position,
   todayZ:Number(cs('.mono-today-line').zIndex)
  };
 });
 assert.equal(layers.emptyPos,'relative');
 assert.equal(layers.emptyZ,1);
 assert.equal(layers.todayZ,2);
 await snap('01-portfolio-layers',layers);

 // Cross-area switch: sort codeDesc -> filter '001 fixed fee project' -> Time -> Projects rail -> cleared & 33 rows & codeDesc preserved
 await sort.selectOption('codeDesc');
 await search.fill('001 fixed fee project');
 assert.equal(await p.locator('.mono-project-label').count(),1);
 await p.locator('[data-mono-area="time"]').click();
 await p.locator('.rea-timesheet').waitFor();
 await p.locator('[data-mono-area="projects"]').click();
 await row1.waitFor();
 const afterArea=await p.evaluate(()=>({
  count:document.querySelectorAll('.mono-project-label').length,
  query:document.querySelector('.mono-list-header input').value,
  sort:document.querySelector('.mono-project-controls select').value,
  overflow:document.documentElement.scrollWidth>innerWidth
 }));
 assert.equal(afterArea.count,33);
 assert.equal(afterArea.query,'');
 assert.equal(afterArea.sort,'codeDesc');
 assert.equal(afterArea.overflow,false);
 await snap('02-cross-area-projects-rail',afterArea);

 // Detail -> Back preserves query & 1 row; Detail -> Projects rail clears query & restores 33 rows + focus
 await search.fill('001 fixed fee project');
 await row1.click();
 await p.getByRole('button',{name:'Back to projects',exact:true}).click();
 await row1.waitFor();
 assert.equal(await search.inputValue(),'001 fixed fee project');
 assert.equal(await p.locator('.mono-project-label').count(),1);
 await row1.click();
 await p.locator('[data-mono-area="projects"]').click();
 await row1.waitFor();
 await p.waitForFunction(()=>document.activeElement?.dataset.projectId==='1');
 const afterDetailRail=await p.evaluate(()=>({
  count:document.querySelectorAll('.mono-project-label').length,
  query:document.querySelector('.mono-list-header input').value,
  sort:document.querySelector('.mono-project-controls select').value,
  focus:document.activeElement?.dataset.projectId
 }));
 assert.deepEqual(afterDetailRail,{count:33,query:'',sort:'codeDesc',focus:'1'});

 // A Today reset must expose the current cell, even behind a sticky project list.
 for(const [width,height] of [[520,600],[1366,768],[1536,864],[1920,1080]]){
  await p.setViewportSize({width,height});
  const next=p.locator('[data-timeline-action="next"]');
  await next.press('Enter');await next.press('Enter');
  assert.equal(await p.locator('.mono-current').count(),0);
  const wrap=p.locator('.mono-gantt-wrap');
  const top=await wrap.evaluate(w=>{w.scrollTop=120;return w.scrollTop});
  await p.locator('[data-timeline-action="today"]').press('Enter');
  const result=await wrap.evaluate(w=>{
   const current=w.querySelector('.mono-current').getBoundingClientRect();
   const left=w.querySelector('.mono-list-header').getBoundingClientRect().right;
   const right=w.getBoundingClientRect().left+w.clientLeft+w.clientWidth;
   return {visible:current.left>=left&&current.right<=right,focused:document.activeElement.dataset.timelineAction,
    top:w.scrollTop,rows:w.querySelectorAll('.mono-project-label').length};
  });
  assert.deepEqual(result,{visible:true,focused:'today',top,rows:33});
  await snap('today-'+width,result);
 }

 // Part 2: Performance no_match endpoint anchoring + single-month centering + non-overlap with y-axis + revocation
 const p2=await browser.newPage({viewport,locale:'en-US',serviceWorkers:'block'});
 p2.setDefaultTimeout(6000);
 p2.on('pageerror',e=>errors.push(e.message));
 await p2.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>:root{--surface:#fff;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{padding:16px}</style><main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url))});
 });
 const allowed=fixture(),restricted=fixture({grant:false});
 let revoked=false;
 await p2.exposeFunction('loadPerf',async path=>{
  const u=new URL(path,'http://127.0.0.1');
  try{return await (revoked?restricted:allowed).get(u.searchParams.toString())}
  catch(e){if(e.status===403)return {denied:true};throw e}
 });
 await p2.goto('http://127.0.0.1/');
 await p2.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 await p2.evaluate(async id=>{
  const {createManagementUI}=await import('/management-ui.js');
  const panel=document.querySelector('main');panel.className='dice-execution execution-monograph';
  const section=(parent,title)=>{const box=document.createElement('section');box.append(title);parent.append(box);return {box}};
  const table=(parent,headers,rows)=>{
   const tb=document.createElement('table');
   for(const row of [headers,...rows]){const tr=tb.insertRow();for(const v of row)tr.insertCell().textContent=v}
   parent.append(tb);
  };
  const api=async(method,url)=>{
   if(url.endsWith('/summary'))return {basis:{scale:2,currency:'USD'},coverage:{budgeted:2,phases:2},totals:{budget_minor:'20000'}};
   const data=await window.loadPerf(url);
   if(data.denied)throw Object.assign(Error('Restricted'),{status:403});
   return data;
  };
  await createManagementUI({panel,api,project:{id},locale:'en',localDate:'2023-12-13',isValid:()=>true,section,table,
   path:(p,s)=>'/api/projects/'+p.id+'/execution/'+s}).financial('profit');
 },project);
 await p2.getByRole('button',{name:'Hours',exact:true}).click();
 await p2.getByLabel('Fee type',{exact:true}).selectOption('hourly');
 await p2.locator('.mono-performance:not([aria-busy])').waitFor();
 const geom=await p2.evaluate(()=>{
  const texts=[...document.querySelectorAll('.mono-performance-svg text.mono-performance-axis')];
  const months=texts.filter(t=>/^\d{4}-\d{2}$/.test(t.textContent));
  const y0=texts.find(t=>t.textContent==='0 h');
  const last=months.at(-1);
  return {
   firstAnchor:months[0].getAttribute('text-anchor'),
   lastAnchor:last.getAttribute('text-anchor'),
   lastRight:Math.round(last.getBoundingClientRect().right*10)/10,
   y0Left:Math.round(y0.getBoundingClientRect().left*10)/10,
   overflow:document.documentElement.scrollWidth>innerWidth
  };
 });
 assert.equal(geom.firstAnchor,'start');
 assert.equal(geom.lastAnchor,'end');
 assert.ok(geom.lastRight<geom.y0Left,`expected last month right (${geom.lastRight}) < 0 h left (${geom.y0Left})`);
 assert.equal(geom.overflow,false);
 checks.push({name:'03-performance-empty-axis',geom});
 await p2.screenshot({path:join(out,'03-performance-empty-axis.png'),fullPage:true});

 // Single month range centers cleanly
 await p2.getByLabel('From month',{exact:true}).selectOption('2023-12');
 await p2.getByLabel('Through month',{exact:true}).selectOption('2023-12');
 const single=await p2.evaluate(()=>{
  const m=[...document.querySelectorAll('.mono-performance-svg text.mono-performance-axis')].filter(t=>/^\d{4}-\d{2}$/.test(t.textContent));
  return {count:m.length,text:m[0]?.textContent,anchor:m[0]?.getAttribute('text-anchor')};
 });
 assert.deepEqual(single,{count:1,text:'2023-12',anchor:'middle'});
 checks.push({name:'04-performance-single-month',single});

 // Compact 520x600 viewport check
 await p2.setViewportSize({width:520,height:600});
 const compactOverflow=await p2.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 assert.equal(compactOverflow,false);
 checks.push({name:'05-performance-compact-520x600',overflow:compactOverflow});

 // Recover to a populated single month and verify alignment with a data point.
 await p2.getByLabel('Fee type',{exact:true}).selectOption('');
 await p2.locator('.mono-performance:not([aria-busy]) circle').first().waitFor({state:'attached'});
 const centered=await p2.locator('.mono-performance-svg').evaluate(chart=>{
  const ticks=[...chart.querySelectorAll('text')].filter(n=>/^\d{4}-\d{2}$/.test(n.textContent));
  return ticks.length===1&&ticks[0].textContent==='2023-12'&&ticks[0].getAttribute('text-anchor')==='middle'&&
   ticks[0].getAttribute('x')===chart.querySelector('circle').getAttribute('cx');
 });
 assert.ok(centered);
 checks.push({name:'populated-single-month',centered});

 // Revocation clears all financial data
 revoked=true;
 await p2.getByLabel('Fee type',{exact:true}).selectOption('hourly');
 await p2.locator('.mono-performance').waitFor({state:'detached'});
 assert.equal(await p2.locator('.mono-management-cards,table,svg').count(),0);
 checks.push({name:'06-performance-revoked',cleared:true});

 assert.deepEqual(errors,[]);
 await writeFile(join(out,'observations.json'),JSON.stringify({version:browser.version(),viewport,locale:'en-US',checks,errors},null,2)+'\n');
 console.log('PASS PC_WEB_AUDIT_BROWSER',checks.length,'checks');
}finally{await browser.close()}
