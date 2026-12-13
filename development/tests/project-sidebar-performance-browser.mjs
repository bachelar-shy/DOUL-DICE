// Host only. Local module reads, intercepted requests and synthetic in-process data.
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {fixture,project} from './project-performance-fixture.mjs';
const mode=process.argv[2];
assert.ok(['sidebar','performance'].includes(mode));
const out=new URL('../../residual-output/host-0915-'+mode+'/',import.meta.url).pathname;
await mkdir(out);
const browser=await chromium.launch({headless:true});
try{
 const viewport={width:1920,height:847},errors=[],events=[],requests=[];
 const p=await browser.newPage({viewport,locale:'en-US',serviceWorkers:'block'});
 p.setDefaultTimeout(6000);
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/*',async route=>{
  const u=new URL(route.request().url());
  if(u.origin!=='http://127.0.0.1')return route.abort();
  if(u.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset=utf-8><style>:root{--surface:white;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{height:100vh}</style><main></main>'});
  if(!/^\/[a-z-]+\.js$/.test(u.pathname))return route.abort();
  return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('../apps/web/project-execution'+u.pathname,import.meta.url))});
 });
 await p.goto('http://127.0.0.1/');
 await p.addStyleTag({content:await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8')});
 async function record(label,values){
  events.push({label,...values});
  await p.screenshot({path:join(out,label+'.png'),fullPage:true});
  await writeFile(join(out,'observations.json'),JSON.stringify({mode,version:browser.version(),viewport,locale:'en-US',role:'synthetic member',events,requests,errors},null,2));
 }
 if(mode==='sidebar'){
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
    return {items:[]};
   };
   mountExecutionWorkspace(document.querySelector('main'),{api,actorId:'fixture',localDate:'2026-12-13',guidedWorkspace:true,enableManagement:true});
  });
  const search=p.getByLabel('Search projects',{exact:true}),row=p.locator('.mono-project-label[data-project-id="1"]');
  const sort=p.getByLabel('Sort by',{exact:true}),token='001 fixed fee project';
  const read=()=>p.evaluate(()=>{
   const w=document.querySelector('.mono-gantt-wrap');
   return {count:w.querySelectorAll('.mono-project-label').length,query:w.querySelector('input').value,sort:document.querySelector('.mono-project-controls select').value,
    current:w.querySelector('[aria-current=true]')?.dataset.projectId,focus:document.activeElement.dataset.projectId,scroll:[w.scrollLeft,w.scrollTop]};
  });
  await row.waitFor();assert.equal((await read()).count,33);
  for(const [action,order] of [['back','az'],['rail','az'],['rail','codeDesc']]){
   await sort.selectOption(order);await search.fill(token);assert.equal((await read()).count,1);
   await row.click();
   const back=p.getByRole('button',{name:'Back to projects',exact:true});
   await back.waitFor();
   if(action==='back')await back.press('Enter');
   else await p.locator('[data-mono-area="projects"]').click();
   await row.waitFor();
   await p.waitForFunction(()=>document.activeElement?.dataset.projectId==='1');
   const v=await read();await record(action+'-'+order,v);
   assert.equal(v.query,action==='back'?token:'');assert.equal(v.count,action==='back'?1:33);
   assert.equal(v.current,'1');assert.equal(v.sort,order);assert.equal(v.focus,'1');
  }
 }else{
  const allowed=fixture(),restricted=fixture({grant:false});
  let revoked=false;
  await p.exposeFunction('loadReport',async path=>{
   const u=new URL(path,'http://127.0.0.1');
   assert.equal(u.pathname,'/api/projects/'+project+'/execution/management/performance');
   requests.push(u.search);
   try{return await (revoked?restricted:allowed).get(u.searchParams.toString())}
   catch(e){if(e.status===403)return {denied:true};throw e}
  });
  await p.evaluate(async id=>{
   const {createManagementUI}=await import('/management-ui.js');
   const panel=document.querySelector('main');panel.className='dice-execution execution-monograph';
   const section=(parent,title)=>{const box=document.createElement('section');box.append(title);parent.append(box);return {box}};
   const table=(parent,headers,rows)=>{
    const table=document.createElement('table');
    for(const values of [headers,...rows]){const tr=table.insertRow();for(const value of values)tr.insertCell().textContent=value}
    parent.append(table);
   };
   const api=async(method,url)=>{
    if(method!=='GET')throw Error('Unexpected write');
    if(url.endsWith('/summary'))return {basis:{scale:2,currency:'USD'},coverage:{budgeted:2,phases:2},totals:{budget_minor:'20000'}};
    const data=await window.loadReport(url);
    if(data.denied)throw Object.assign(Error('Restricted'),{status:403});
    return data;
   };
   await createManagementUI({panel,api,project:{id},locale:'en',localDate:'2023-12-13',isValid:()=>true,section,table,
    path:(p,s)=>'/api/projects/'+p.id+'/execution/'+s}).financial('profit');
  },project);
  const type=p.getByLabel('Fee type',{exact:true});
  const choose=async v=>{await type.selectOption(v);await p.locator('.mono-performance:not([aria-busy])').waitFor()};
  const read=()=>p.evaluate(()=>{
   const root=document.querySelector('.mono-performance');
   return {axes:root.querySelectorAll('.mono-performance-axis').length,legend:root.querySelectorAll('.mono-performance-key').length,
    markers:[...root.querySelectorAll('[data-calendar]')].map(n=>n.textContent),curves:root.querySelectorAll('path').length,
    rows:[...root.querySelectorAll('tr')].slice(1).map(tr=>[...tr.cells].map(td=>td.textContent)),
    notice:root.querySelector('[role=status]').textContent,overflow:document.documentElement.scrollWidth>innerWidth};
  });
  await p.getByRole('button',{name:'Hours',exact:true}).click();
  const before=await read();assert.equal(before.rows.length,6);
  await p.getByRole('checkbox').check();
  await choose('hourly');
  const empty=await read();await record('hours-empty',empty);
  assert.equal(empty.legend,3);assert.equal(empty.curves,0);assert.ok(empty.axes>=6);assert.match(empty.notice,/No results/);
  assert.deepEqual(empty.rows,before.rows.map(([month])=>[month,'0','0','0']));
  assert.ok(empty.markers.some(x=>x.includes('2024-03-22'))&&empty.markers.some(x=>x.includes('2023-12-13')));
  assert.ok(await p.getByRole('button',{name:'Monthly CSV'}).isDisabled());
  await choose('');assert.deepEqual((await read()).rows,before.rows);
  await choose('fixed');assert.deepEqual((await read()).rows,before.rows);
  await record('fixed',await read());
  const [file]=await Promise.all([p.waitForEvent('download'),p.getByRole('button',{name:'Monthly CSV'}).click()]);
  const csv=await readFile(await file.path(),'utf8');
  assert.match(csv,/"Fee type"/);assert.match(csv,/"Fixed fee"/);assert.doesNotMatch(csv,/Hourly fee/);
  assert.equal(requests.at(-1),'?feeType=fixed');
  await file.delete();
  revoked=true;await type.selectOption('hourly');
  await p.locator('.mono-performance').waitFor({state:'detached'});
  assert.equal(await p.locator('.mono-management-cards,table,svg').count(),0);
  await record('revoked',{cleared:true});
 }
 assert.deepEqual(errors,[]);console.log('PASS',mode,events.length);
}finally{await browser.close()}
