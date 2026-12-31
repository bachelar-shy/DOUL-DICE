// Real headless Chromium (CDP over stdio pipe + Fetch interception) verification for DICE-REA-P02
// on synthetic origin http://127.0.0.1/. Exercises real phase2-host.js, workspace.js, rea-workflows.js,
// workspace.css, real focus/scroll, storage isolation, Projects area-rail reset, Back, and ACL revocation.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

const CHROME=process.env.DICE_CHROME_PATH||'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WEB_DIR=new URL('../apps/web/',import.meta.url);

function makeProjects(count=25){
 return Array.from({length:count},(_,i)=>{
  const id='p'+String(i+1).padStart(2,'0');
  return {
   id,
   code:String(24001+i),
   name:i===0?'Fixture Alpha':'Fixture '+String(i+1).padStart(2,'0'),
   role:i<2?'manager':'member',
   archived_at:null
  };
 });
}

let activeActor='synth-alice';
let aliceProjects=makeProjects(25);
const bobProjects=[{id:'p99',code:'29099',name:'Bob Synthetic Project',role:'member',archived_at:null}];
const apiLog=[];

const indexHtml=`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>DICE P02 Synthetic Browser Check</title>
<style>
 :root{--surface:#fff;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}
 *{box-sizing:border-box}
 html,body{margin:0;height:100%;font:13px/1.4 sans-serif}
 #shell{display:flex;height:100vh;width:100vw;overflow:hidden}
 #rail{width:64px;display:flex;flex-direction:column;gap:4px;padding:8px;border-right:1px solid #ddd}
 #app{flex:1;display:flex;min-width:0;min-height:0;height:100vh;overflow:hidden}
 #phase2-workspace{flex:1;min-width:0;min-height:0;height:100vh;overflow:hidden}
 #timeline{display:none}
 .hidden{display:none!important}
</style>
</head>
<body>
<div id="shell">
 <nav id="rail">
  <button id="nav-messages" type="button">Messages</button>
  <button id="nav-calendar" type="button" class="hidden">Calendar</button>
  <button id="nav-mail" type="button" class="hidden">Mail</button>
  <button id="nav-projects" type="button" class="hidden">Projects</button>
 </nav>
 <div id="app" data-nav="messages">
  <div id="phase2-workspace"></div>
  <div id="timeline"></div>
 </div>
</div>
<script>
 var person={id:'synth-alice',name:'Synth Alice'};
 var token='synth-tok-a1';
 var rendered=new Map();
 var appInfo=Promise.resolve({
  phase2:{calendar:false,mail:false},
  project_execution:true,
  project_execution_capabilities:{management:true,master_data:false,intake:true,finance_records:false,workforce_declarations:true}
 });
 function $(id){return document.getElementById(id)}
 function uiLanguage(){return 'en'}
 function versionedStaticUiPath(p){return p}
 function icon(k){const s=document.createElement('span');s.textContent=k;return s}
 function textNode(tag,cls,text){const n=document.createElement(tag);n.className=cls;n.textContent=text;return n}
 function t(s){return s}
 function notify(){}
 window.diceSettingsUi={
  settingsNode:(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n},
  settingNames:()=>({calendar:'Calendar',mail:'Mail'}),
  unready:()=>'Unavailable',
  activeSetting:()=>true
 };
 window.diceRegisterSettingsSection=function(){};
 async function api(path,method='GET',data,options={}){
  const r=await fetch(path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(person?.id?{'X-Synth-Actor':person.id}:{})}});
  const j=await r.json();
  if(!r.ok)throw Object.assign(Error(j.error||'Failed'),{status:r.status});
  return j;
 }
 function showNavigation(view){
  $('app').dataset.nav=view;
  document.dispatchEvent(new Event('dice-navigation-change'));
 }
 $('nav-messages').onclick=()=>showNavigation('messages');
</script>
<script src="/ui/v018/phase2-host.js"></script>
</body>
</html>`;

async function handleSyntheticRequest(reqUrl,method,headers){
 const u=new URL(reqUrl);
 if(u.origin!=='http://127.0.0.1')return {status:403,contentType:'text/plain',body:'Blocked external origin'};
 if(u.pathname==='/')return {status:200,contentType:'text/html; charset=utf-8',body:indexHtml};
 if(u.pathname==='/ui/v018/phase2-host.js'){
  return {status:200,contentType:'text/javascript; charset=utf-8',body:await readFile(new URL('v018/phase2-host.js',WEB_DIR),'utf8')};
 }
 if(u.pathname.startsWith('/ui/phase2/project-execution/')){
  const file=u.pathname.slice('/ui/phase2/project-execution/'.length);
  if(!/^[a-z-]+\.(js|css)$/.test(file))return {status:404,contentType:'text/plain',body:'Not found'};
  return {
   status:200,
   contentType:file.endsWith('.css')?'text/css; charset=utf-8':'text/javascript; charset=utf-8',
   body:await readFile(new URL('project-execution/'+file,WEB_DIR),'utf8')
  };
 }
 if(u.pathname.startsWith('/api/')){
  const actor=headers['X-Synth-Actor']||headers['x-synth-actor']||activeActor;
  apiLog.push({method,path:u.pathname+u.search,actor});
  const list=actor==='synth-bob'?bobProjects:aliceProjects;
  const ok=body=>({status:200,contentType:'application/json',body:JSON.stringify(body)});
  if(u.pathname==='/api/projects')return ok({projects:list});
  if(u.pathname==='/api/projects/registration')return ok({can_create:false,requests:[],next_offset:null});
  const m=/^\/api\/projects\/([^/]+)\/execution\/(.+)$/.exec(u.pathname);
  if(m){
   const [,pid,rest]=m;
   if(!list.some(x=>x.id===pid))return {status:403,contentType:'application/json',body:JSON.stringify({error:'Forbidden'})};
   if(rest==='baselines/preview')return ok({snapshot:{phases:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',revision:1}],nodes:[]}});
   if(rest==='dashboard')return ok({as_of:'2027-01-01',phases:{active:1},deliverables:{rework:0,reject:0},milestones:{past_forecast:0},plan_nodes:{},issues:{},issues_past_due:0});
   if(rest==='management/summary')return ok({basis:{currency:'USD',scale:2},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'100000',logged_value_minor:'25000'},phases:[],contracts:[]});
   if(rest==='intake')return ok({intake:{billable:true}});
   if(rest==='plan')return ok({phases:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',revision:1}],nodes:[],predecessors:[]});
   if(rest==='phases/order')return ok({phase_ids:['ph1']});
   if(rest==='phases')return ok({items:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',revision:1}],next_cursor:null});
   if(rest==='work-records')return ok({items:[],next_cursor:null});
   if(rest==='people')return ok({items:[{id:actor,name:actor}]});
   return ok({items:[]});
  }
  return {status:404,contentType:'application/json',body:JSON.stringify({error:'Unknown endpoint'})};
 }
 return {status:404,contentType:'text/plain',body:'Not found'};
}

class PipeCdp {
 constructor(proc){
  this.out=proc.stdio[3];
  this.inp=proc.stdio[4];
  this.id=0;
  this.pending=new Map();
  this.handlers=new Map();
  this.events=[];
  let buf='';
  this.inp.on('data',chunk=>{
   buf+=chunk.toString('utf8');
   let idx;
   while((idx=buf.indexOf('\0'))>=0){
    const raw=buf.slice(0,idx);
    buf=buf.slice(idx+1);
    if(!raw)continue;
    const msg=JSON.parse(raw);
    if(msg.id&&this.pending.has(msg.id)){
     const {resolve,reject}=this.pending.get(msg.id);
     this.pending.delete(msg.id);
     if(msg.error)reject(Error(msg.error.message));else resolve(msg.result);
    }else if(msg.method){
     this.events.push(msg);
     for(const fn of this.handlers.get(msg.method)??[])fn(msg.params,msg.sessionId);
    }
   }
  });
 }
 on(method,fn){
  if(!this.handlers.has(method))this.handlers.set(method,[]);
  this.handlers.get(method).push(fn);
 }
 send(method,params={},sessionId){
  const id=++this.id;
  const payload=sessionId?{id,method,params,sessionId}:{id,method,params};
  return new Promise((resolve,reject)=>{
   this.pending.set(id,{resolve,reject});
   this.out.write(JSON.stringify(payload)+'\0');
  });
 }
}

const profileDir=await mkdtemp(join(tmpdir(),'dice-p02-chrome-'));
let chromeProc=null;

try{
 chromeProc=spawn(CHROME,[
  '--headless=new','--no-sandbox','--disable-gpu','--disable-dev-shm-usage',
  '--window-size=1280,520',
  `--user-data-dir=${profileDir}`,
  '--remote-debugging-pipe',
  'about:blank'
 ],{stdio:['ignore','ignore','pipe','pipe','pipe']});

 const cdp=new PipeCdp(chromeProc);
 const version=await cdp.send('Browser.getVersion');
 const {targetId}=await cdp.send('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await cdp.send('Target.attachToTarget',{targetId,flatten:true});
 const call=(method,params)=>cdp.send(method,params,sessionId);
 await call('Page.enable');
 await call('Runtime.enable');
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:520,deviceScaleFactor:1,mobile:false});
 await call('Fetch.enable',{patterns:[{urlPattern:'http://127.0.0.1/*'}]});

 cdp.on('Fetch.requestPaused',async(params,sid)=>{
  if(sid!==sessionId)return;
  try{
   const resp=await handleSyntheticRequest(params.request.url,params.request.method,params.request.headers||{});
   await call('Fetch.fulfillRequest',{
    requestId:params.requestId,
    responseCode:resp.status,
    responseHeaders:[{name:'Content-Type',value:resp.contentType}],
    body:Buffer.from(resp.body,'utf8').toString('base64')
   });
  }catch{
   await call('Fetch.failRequest',{requestId:params.requestId,errorReason:'Failed'}).catch(()=>{});
  }
 });

 const evalJs=async expr=>{
  const r=await call('Runtime.evaluate',{expression:`(async()=>{${expr}})()`,awaitPromise:true,returnByValue:true});
  if(r.exceptionDetails)throw Error('Page exception: '+(r.exceptionDetails.exception?.description||r.exceptionDetails.text));
  return r.result?.value;
 };
 const waitFor=async(condExpr,label,timeout=6000)=>{
  const start=Date.now();
  while(Date.now()-start<timeout){
   if(await evalJs(`return Boolean(${condExpr})`))return;
   await new Promise(r=>setTimeout(r,30));
  }
  throw Error('Timed out waiting for: '+label);
 };

 await call('Page.navigate',{url:'http://127.0.0.1/'});
 await waitFor(`document.getElementById('nav-projects') && !document.getElementById('nav-projects').classList.contains('hidden')`,'nav-projects ready');

 // 1. Real Chromium portfolio round trip: real scroll (vertical + horizontal), real focus, codeDesc sort, storage isolation.
 await evalJs(`document.getElementById('nav-projects').click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===25`,'25 project rows');
 const beforeScroll=await evalJs(`
  const sort=document.querySelector('.mono-project-controls select');
  sort.value='codeDesc';sort.dispatchEvent(new Event('change'));
  const wrap=document.querySelector('.mono-gantt-wrap');
  wrap.scrollTop=180;wrap.scrollLeft=90;
  const row=document.querySelector('.mono-project-label[data-project-id="p10"]');
  row.focus({preventScroll:true});
  return {
   scrollHeight:wrap.scrollHeight,clientHeight:wrap.clientHeight,
   scrollWidth:wrap.scrollWidth,clientWidth:wrap.clientWidth,
   top:wrap.scrollTop,left:wrap.scrollLeft,
   focused:document.activeElement?.dataset?.projectId
  };
 `);
 assert.ok(beforeScroll.top>100,'Gantt must genuinely scroll vertically in Chromium: '+JSON.stringify(beforeScroll));
 assert.ok(beforeScroll.left>40,'Gantt must genuinely scroll horizontally in Chromium: '+JSON.stringify(beforeScroll));
 assert.equal(beforeScroll.focused,'p10');

 // Click Messages rail (real browser focus moves to #nav-messages before click handler runs).
 await evalJs(`const b=document.getElementById('nav-messages');b.focus();b.click()`);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'workspace disposed');

 const storageState=await evalJs(`return {sessionLen:sessionStorage.length,localKeys:Object.keys(localStorage),sortVal:localStorage.getItem('dice.projects.sort.v1.synth-alice')}`);
 assert.equal(storageState.sessionLen,0);
 assert.deepEqual(storageState.localKeys,['dice.projects.sort.v1.synth-alice']);
 assert.equal(storageState.sortVal,'codeDesc');

 const reqBeforeReturn=apiLog.length;
 await evalJs(`const b=document.getElementById('nav-projects');b.focus();b.click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===25 && document.querySelector('.mono-gantt-wrap').scrollTop>100`,'restored portfolio scroll');
 const afterScroll=await evalJs(`
  const wrap=document.querySelector('.mono-gantt-wrap');
  return {
   top:wrap.scrollTop,left:wrap.scrollLeft,
   sort:document.querySelector('.mono-project-controls select').value,
   focused:document.activeElement?.dataset?.projectId
  };
 `);
 const dirCalls=apiLog.slice(reqBeforeReturn).filter(r=>r.path==='/api/projects').length;
 assert.equal(dirCalls,1,'Single fresh /api/projects fetch on return');
 assert.equal(afterScroll.top,beforeScroll.top,'Real Chromium vertical scroll must restore');
 assert.equal(afterScroll.left,beforeScroll.left,'Real Chromium horizontal scroll must restore');
 assert.equal(afterScroll.sort,'codeDesc');
 assert.equal(afterScroll.focused,'p10','Real Chromium focus must restore to p10');

 // 2. Query Fixture Alpha (1 row) round trip + explicit Projects area rail reset.
 await evalJs(`
  const q=document.querySelector('.mono-list-header input[type="search"]');
  q.value='Fixture Alpha';q.dispatchEvent(new Event('input'));
 `);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===1`,'filtered 1 row');
 await evalJs(`const b=document.getElementById('nav-messages');b.focus();b.click()`);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'disposed before query return');
 await evalJs(`const b=document.getElementById('nav-projects');b.focus();b.click()`);
 await waitFor(`document.querySelector('.mono-list-header input[type="search"]')?.value==='Fixture Alpha' && document.querySelectorAll('.mono-project-label').length===1`,'restored 1 row query');

 // Explicit Projects area rail click resets query -> 25 rows, keeps codeDesc.
 await evalJs(`document.querySelector('[data-mono-area="projects"]').click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===25`,'area rail reset 25 rows');
 assert.equal(await evalJs(`return document.querySelector('.mono-list-header input[type="search"]').value`),'');

 // 3. Detail route + real sidebar scroll + ACL revocation on return.
 await evalJs(`
  const q=document.querySelector('.mono-list-header input[type="search"]');
  q.value='Fixture Alpha';q.dispatchEvent(new Event('input'));
  document.querySelector('.mono-project-label[data-project-id="p01"]').click();
 `);
 await waitFor(`document.querySelector('header h2')?.textContent==='Fixture Alpha'`,'p01 detail');
 await evalJs(`[...document.querySelectorAll('nav button')].find(b=>b.textContent==='Plan').click()`);
 await waitFor(`[...document.querySelectorAll('nav button')].find(b=>b.textContent==='Plan')?.getAttribute('aria-pressed')==='true'`,'p01 Plan');
 const sideScrollBefore=await evalJs(`
  const s=document.querySelector('.execution-sidebar');
  s.scrollTop=60;
  return {scrollHeight:s.scrollHeight,clientHeight:s.clientHeight,top:s.scrollTop};
 `);
 assert.ok(sideScrollBefore.top>0,'Sidebar must genuinely scroll in 520px viewport: '+JSON.stringify(sideScrollBefore));
 await evalJs(`document.getElementById('nav-messages').click()`);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'disposed from detail');
 const detailReqStart=apiLog.length;
 await evalJs(`document.getElementById('nav-projects').click()`);
 await waitFor(`[...document.querySelectorAll('nav button')].find(b=>b.textContent==='Plan')?.getAttribute('aria-pressed')==='true' && document.querySelector('.execution-sidebar').scrollTop>0`,'restored detail + sidebar scroll');
 const detailReqs=apiLog.slice(detailReqStart);
 assert.equal(detailReqs.some(r=>r.path.includes('/projects/p02/')),false,'Detail restore must not fan out to p02');
 assert.equal(await evalJs(`return document.querySelector('.execution-sidebar').scrollTop`),sideScrollBefore.top,'Real Chromium sidebar scroll must restore');

 // Revoke p01 while in Messenger -> return discards p01 detail AND clears stale Fixture Alpha query.
 await evalJs(`document.getElementById('nav-messages').click()`);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'disposed before revoke');
 aliceProjects=aliceProjects.filter(p=>p.id!=='p01');
 const revokeReqStart=apiLog.length;
 await evalJs(`document.getElementById('nav-projects').click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===24`,'24 authorized projects after p01 revoke');
 const revokeReqs=apiLog.slice(revokeReqStart);
 assert.equal(revokeReqs.some(r=>r.path.includes('/projects/p01/')),false,'Revoked p01 must not be requested');
 assert.equal(await evalJs(`return document.querySelector('.mono-list-header input[type="search"]').value`),'','Revoked detail fallback must clear stale query');

 // 4. Account switch + null token fail-closed.
 await evalJs(`
  const q=document.querySelector('.mono-list-header input[type="search"]');
  q.value='Fixture 05';q.dispatchEvent(new Event('input'));
 `);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===1`,'alice filtered 05');
 await evalJs(`document.getElementById('nav-messages').click()`);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'disposed before account switch');
 activeActor='synth-bob';
 await evalJs(`person={id:'synth-bob',name:'Synth Bob'};token='synth-tok-b1';document.getElementById('nav-projects').click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===1 && document.querySelector('.mono-project-label').dataset.projectId==='p99'`,'bob project only');
 assert.equal(await evalJs(`return document.querySelector('.mono-list-header input[type="search"]').value`),'');
 assert.equal(await evalJs(`return document.querySelector('.mono-project-controls select').value`),'az');

 // Null token fail-closed.
 await evalJs(`
  const q=document.querySelector('.mono-list-header input[type="search"]');
  q.value='Bob';q.dispatchEvent(new Event('input'));
  token=null;
  document.getElementById('nav-messages').click();
 `);
 await waitFor(`document.getElementById('phase2-workspace').children.length===0`,'disposed with null token');
 await evalJs(`document.getElementById('nav-projects').click()`);
 await waitFor(`document.querySelectorAll('.mono-project-label').length===1`,'remount with null token');
 assert.equal(await evalJs(`return document.querySelector('.mono-list-header input[type="search"]').value`),'','Null token must fail closed');

 const exceptions=cdp.events.filter(e=>e.method==='Runtime.exceptionThrown');
 assert.equal(exceptions.length,0,'Expected zero uncaught browser exceptions');

 console.log('P02_REAL_CHROMIUM_PASS',JSON.stringify({
  browser:version.product,
  portfolioScroll:[afterScroll.top,afterScroll.left],
  portfolioFocus:afterScroll.focused,
  sidebarScroll:sideScrollBefore.top,
  portfolioReturnDirCalls:dirCalls,
  detailReturnCalls:detailReqs.length,
  revokedProjectCalls:revokeReqs.filter(r=>r.path.includes('/projects/p01/')).length,
  storageKeys:storageState.localKeys,
  exceptions:exceptions.length
 }));
}finally{
 chromeProc?.kill('SIGKILL');
 await rm(profileDir,{recursive:true,force:true}).catch(()=>{});
}
