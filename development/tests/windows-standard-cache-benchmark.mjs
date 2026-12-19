// Isolated actual DICE SQLite fixture; not actual Windows or production auth.
// A0 = existing no-store, A1 = normal browser cache, B1 = server HTML + local
// static resources, B2 = fully intercepted HTML/static. No routing in A arms.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {createDice} from '../services/server.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {buildBundle} from '../tools/build-windows-ui-bundle.mjs';

const out=process.argv[2];
if(!out||!fs.existsSync(out)||!fs.statSync(out).isDirectory())throw Error('Usage: benchmark EXISTING_PRIVATE_EVIDENCE_DIR');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const launchOptions={headless:true,executablePath:process.env.DICE_CHROME_PATH};
const browserOpts={viewport:{width:1180,height:760},locale:'en-US',serviceWorkers:'block'};
const registry=loadDesktopUiRoutes(),bundle=buildBundle();
const assets=new Map(bundle.assets.filter(a=>registry.resolve(a.route)).flatMap(a=>{
 const body=Buffer.from(a.content,'base64');
 return [a.route,...a.aliases].map(r=>[r,{mime:a.mime,body}]);
}));
const services={},bases={};
let browser;
const arms=['remote-no-store','remote-standard-cache','remote-html-local-assets','local-html-local-assets'];
const report={scope:'macOS Chromium actual isolated DICE SQLite fixture, loopback HTTP, no production data; NOT Windows WebView2, WAN/TLS, or production authentication',arms:{},measurement:{warmups:4,measuredPerArm:30,order:'rotating balanced order; separate identically seeded fixture server for each arm (session cap preserved); one browser process; fresh context login document and persistent context authenticated navigation are separate conditions',network:'normal cache enabled in both remote arms; Playwright interception necessarily disables cache in B arms',readiness:'fixture login visible for fresh context; fixture login then synthetic sign-in, authenticated app visible and General room present for warm navigation (fixture intentionally does not persist login)'}};
function scope(mode){return mode}
const contexts=[];
async function seed(base){
 const login=await fetch(base+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'minh'})});
 const {token}=await login.json();assert.ok(token);
 for(let i=0;i<20;i++){
  const r=await fetch(base+'/api/rooms/general/messages',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({client_id:randomUUID(),text:'Synthetic cache comparison '+i})});
  assert.equal(r.status,201);await r.json();
 }
}
async function prepareContext(mode,ctx){
 const base=bases[scope(mode)];
 const stats={fulfilled:0,bytes:0};
 if(mode.startsWith('local-')||mode==='remote-html-local-assets'){
  const rootHeaders=await fetch(base).then(async r=>{await r.arrayBuffer();return Object.fromEntries(r.headers)});
  // Keep the original same-origin document CSP, never override browser security.
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  await ctx.route('**/*',async route=>{
   const req=route.request(),u=new URL(req.url());
   if(u.origin!==base)return route.abort();
   const a=req.method()==='GET'&&!(u.pathname==='/'&&mode==='remote-html-local-assets')?assets.get(u.pathname+u.search):undefined;
   if(!a)return route.continue();
   stats.fulfilled++;stats.bytes+=a.body.length;
   const csp=u.pathname==='/'?{'Content-Security-Policy':rootHeaders['content-security-policy']}:{};
   return route.fulfill({status:200,contentType:a.mime,headers:{...headers,...csp},body:a.body});
  });
 }
 return stats;
}
async function navigate(page,mode,stats,authenticated){
 stats.fulfilled=0;stats.bytes=0;
 const base=bases[scope(mode)],start=performance.now();
 const response=await page.goto(base+'/',{waitUntil:'load',timeout:15000});assert.equal(response.status(),200);
 await page.locator('#fixture-login').waitFor({state:'visible',timeout:15000});
 const loginVisibleMs=performance.now()-start;
 if(authenticated){
  // Fixture login intentionally does not save a session across documents.
  // All arms perform the same real fixture sign-in on every warm navigation.
  await page.getByRole('button',{name:'Continue as Minh'}).click();
  await page.waitForFunction(()=>typeof entryPending!=='undefined'&&!entryPending&&!!person,{},{timeout:15000});
  await page.locator('#app:not(.hidden)').waitFor({state:'visible',timeout:15000});
  await page.locator('#rooms [data-room="general"]').waitFor({state:'attached',timeout:15000});
 }
 const ms=performance.now()-start;
 const timing=await page.evaluate(()=>{
  const rows=performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/ui/'));
  return {staticEntries:rows.length,staticTransferBytes:rows.reduce((n,r)=>n+r.transferSize,0),staticEncodedBodyBytes:rows.reduce((n,r)=>n+r.encodedBodySize,0),zeroTransfer:rows.filter(r=>r.transferSize===0).length,apiEntries:performance.getEntriesByType('resource').filter(r=>new URL(r.name).pathname.startsWith('/api/')).length};
 });
 assert.ok(timing.staticEntries>40,'incomplete UI');
 return {ms:+ms.toFixed(2),loginVisibleMs:+loginVisibleMs.toFixed(2),...timing,locallyFulfilled:stats.fulfilled,locallyFulfilledBytes:stats.bytes};
}
const percentile=(xs,p)=>xs.slice().sort((a,b)=>a-b)[Math.ceil(xs.length*p)-1];
function summarize(rows){
 return {n:rows.length,p50Ms:percentile(rows.map(x=>x.ms),.5),p95Ms:percentile(rows.map(x=>x.ms),.95),loginVisibleP50Ms:percentile(rows.map(x=>x.loginVisibleMs),.5),medianStaticTransferBytes:percentile(rows.map(x=>x.staticTransferBytes),.5),medianZeroTransfer:percentile(rows.map(x=>x.zeroTransfer),.5),medianStaticEntries:percentile(rows.map(x=>x.staticEntries),.5),medianLocalBytes:percentile(rows.map(x=>x.locallyFulfilledBytes),.5)};
}
try{
 for(const [key,standardWebCache] of arms.map(mode=>[mode,mode==='remote-standard-cache'])){
  services[key]=createDice({database:path.join(out,key+'.sqlite'),standardWebCache});
  bases[key]=await services[key].start();await seed(bases[key]);
 }
 browser=await chromium.launch(launchOptions);
 report.browser=browser.version();
 for(const mode of arms)report.arms[mode]={freshContext:[],warmAuthenticated:[]};
 // Fresh profiles test first visit. All arms start without HTTP cache.
 for(let i=-4;i<30;i++){
  for(let j=0;j<arms.length;j++){
   const mode=arms[(j+i+4)%arms.length],ctx=await browser.newContext(browserOpts);
   try{
    const stats=await prepareContext(mode,ctx),page=await ctx.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    const row=await navigate(page,mode,stats,false);
    assert.deepEqual(errors,[]);
    if(i>=0)report.arms[mode].freshContext.push(row);
   }finally{await ctx.close()}
  }
 }
 console.log('Fresh-context measurements complete: 30 per arm');
 // Persistent per-arm contexts with real synthetic login, then ordinary
 // top-level navigation; do not use force-reload or clear cache.
 const ready={};
 for(const mode of arms){
  const ctx=await browser.newContext(browserOpts);contexts.push(ctx);
  const stats=await prepareContext(mode,ctx),page=await ctx.newPage(),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await navigate(page,mode,stats,false);
  await page.getByRole('button',{name:'Continue as Minh'}).click();
  await page.waitForFunction(()=>!entryPending&&!!person,{},{timeout:15000});
  await page.locator('#app:not(.hidden)').waitFor({state:'visible'});
  await page.locator('#rooms [data-room="general"]').waitFor({state:'attached'});
  ready[mode]={ctx,stats,page,errors};
 }
 for(let i=-4;i<30;i++){
  for(let j=0;j<arms.length;j++){
   const mode=arms[(j+i+4)%arms.length],{page,stats,errors}=ready[mode];
   await page.goto('about:blank');
   let row;
   try{row=await navigate(page,mode,stats,true)}
   catch(e){console.error('Warm trial failed',JSON.stringify({mode,trial:i,visibleLogin:await page.locator('#fixture-login').isVisible(),errors}));throw e}
   assert.deepEqual(errors,[]);
   if(i>=0)report.arms[mode].warmAuthenticated.push(row);
  }
 }
 for(const mode of arms){
  const {page}=ready[mode];
  await page.locator('#rooms [data-room="general"]').click();
  await page.getByText('Synthetic cache comparison 19',{exact:true}).waitFor({timeout:10000});
  assert.equal(await page.locator('#nav-calendar').isVisible(),false);
  report.arms[mode].authenticatedSmoke='PASS General synthetic chat content, disabled Calendar hidden';
  report.arms[mode].summary={freshContext:summarize(report.arms[mode].freshContext),warmAuthenticated:summarize(report.arms[mode].warmAuthenticated)};
  console.log(JSON.stringify({mode,...report.arms[mode].summary}));
 }
 for(const ctx of contexts)await ctx.close();contexts.length=0;
 await browser.close();browser=null;
 // Persisted disk profile test: Chrome actually exits and starts again;
 // use no request interception or cache disabling.
 const profile=path.join(out,'persistent-profile');
 for(let visit=0;visit<2;visit++){
  const ctx=await chromium.launchPersistentContext(profile,{...launchOptions,...browserOpts});
  try{
   const page=ctx.pages()[0]??await ctx.newPage(),stats={fulfilled:0,bytes:0};
   const row=await navigate(page,'remote-standard-cache',stats,false);
   (report.persistedProfile??=[]).push(row);
  }finally{await ctx.close()}
 }
 assert.ok(report.persistedProfile[1].staticTransferBytes<report.persistedProfile[0].staticTransferBytes,'persistent profile did not reuse static bytes');
 assert.ok(report.arms['remote-standard-cache'].summary.warmAuthenticated.medianStaticTransferBytes<report.arms['remote-no-store'].summary.warmAuthenticated.medianStaticTransferBytes,'standard cache did not reduce static transfer');
 fs.writeFileSync(path.join(out,'cache-benchmark.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log('Persistent profile reopen:',JSON.stringify(report.persistedProfile));
}finally{
 for(const ctx of contexts)await ctx.close().catch(()=>{});
 if(browser)await browser.close();
 for(const svc of Object.values(services))await svc.close();
}
