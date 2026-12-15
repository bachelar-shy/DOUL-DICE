// Same-feature browser bootstrap experiment, not native Windows or DICE login acceptance.
// Both arms share identical source bytes, CSP, browser, synthetic origin and API contract.
// Playwright routing disables HTTP cache in BOTH arms; "warm" is a document reload,
// not a WebView2/browser cold or warm process measurement.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {performance} from 'node:perf_hooks';

const [bundlePath,reportPath]=process.argv.slice(2);
if(!bundlePath||!reportPath)throw Error('usage: windows-hybrid-origin-benchmark.mjs BUNDLE REPORT');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE
 ?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const bundleBytes=fs.readFileSync(bundlePath),bundle=JSON.parse(bundleBytes);
const sha=x=>createHash('sha256').update(x).digest('hex');
const assets=new Map(bundle.assets.map(a=>{
 const bytes=Buffer.from(a.content,'base64');
 assert.equal(bytes.length,a.size);assert.equal(sha(bytes),a.sha256);
 return [a.route,{body:bytes,mime:a.mime}];
}));
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self'; media-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const headers={'Content-Security-Policy':csp,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const sessionKey='fixture.origin.session',token='synthetic-origin-probe-token';
let counters={staticRequests:0,staticBytes:0,apiRequests:0};
const staticAsset=(method,url)=>{
 if(method!=='GET')return undefined;
 if(url.search&&(!['/ui/v018/dice-icon.svg','/ui/v018/dice-touch-icon.png'].includes(url.pathname)||url.search!=='?v=1'))return undefined;
 return assets.get(url.pathname);
};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 const asset=staticAsset(req.method,url);
 if(asset){
  counters.staticRequests++;counters.staticBytes+=asset.body.length;
  res.writeHead(200,{...headers,'Content-Type':asset.mime});return res.end(asset.body);
 }
 counters.apiRequests++;
 let code=404,body={error:'not included'};
 if(req.method==='GET'&&url.pathname==='/api/info'&&!url.search){
  code=200;body={mode:'fixture',version:bundle.version,password_login:false,fixture:true};
 }else if(req.method==='GET'&&url.pathname==='/api/fixture/session'&&!url.search){
  code=req.headers.authorization==='Bearer '+token?200:401;body={accepted:code===200};
 }
 res.writeHead(code,{...headers,'Content-Type':'application/json'});res.end(JSON.stringify(body));
});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
const origin='http://127.0.0.1:'+server.address().port;
let browser;
const results={remote:[],local:[]};
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 for(let trial=0;trial<10;trial++){
  for(const mode of (trial%2===0?['remote','local']:['local','remote'])){
   const ctx=await browser.newContext({viewport:{width:1180,height:760},serviceWorkers:'block'});
   const errors=[];let localRequests=0,localBytes=0;
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin==='https://origin-isolation-fixture.invalid'&&url.pathname==='/'){
     return route.fulfill({status:200,headers,contentType:'text/html',body:'<!doctype html><title>Origin probe</title>'});
    }
    if(url.origin!==origin)return route.abort();
    const asset=mode==='local'?staticAsset(req.method(),url):undefined;
    if(asset){localRequests++;localBytes+=asset.body.length;return route.fulfill({status:200,headers,contentType:asset.mime,body:asset.body})}
    return route.continue();
   });
   try {
    const page=await ctx.newPage();page.on('pageerror',e=>errors.push(e.message));
    const record=async(label,nav)=>{
     counters={staticRequests:0,staticBytes:0,apiRequests:0};localRequests=0;localBytes=0;
     const started=performance.now();
     const response=await nav();assert.equal(response.status(),200);
     await page.locator('#fixture-login').waitFor({state:'visible',timeout:10000});
     const ms=performance.now()-started;
     assert.equal(await page.locator('#login').isVisible(),true);
     assert.equal(await page.locator('#app').isVisible(),false);
     assert.ok(counters.apiRequests>0,'dynamic info request must reach the server');
     if(mode==='local'){assert.equal(counters.staticRequests,0);assert.ok(localRequests>0)}
     else {assert.ok(counters.staticRequests>0);assert.equal(localRequests,0)}
     results[mode].push({trial,label,ms:Math.round(ms*100)/100,...counters,localRequests,localBytes});
    };
    await record('fresh-context',()=>page.goto(origin+'/',{waitUntil:'load',timeout:15000}));
    // Browser-level compatibility only: same-origin relative request and per-tab session storage.
    assert.equal(await page.evaluate(async({key,token})=>{
     sessionStorage.setItem(key,token);
     return (await fetch('/api/fixture/session',{headers:{Authorization:'Bearer '+sessionStorage.getItem(key)}})).status;
    },{key:sessionKey,token}),200);
    await record('reload',()=>page.reload({waitUntil:'load',timeout:15000}));
    assert.deepEqual(await page.evaluate(async key=>({
     stored:sessionStorage.getItem(key)!==null,
     authorized:(await fetch('/api/fixture/session',{headers:{Authorization:'Bearer '+sessionStorage.getItem(key)}})).status,
     noToken:(await fetch('/api/fixture/session')).status,
     write:(await fetch('/api/auth/login',{method:'POST'})).status,
    }),sessionKey),{stored:true,authorized:200,noToken:401,write:404});
    await page.goto('https://origin-isolation-fixture.invalid/');
    assert.equal(await page.evaluate(key=>sessionStorage.getItem(key),sessionKey),null);
    assert.deepEqual(errors,[]);
   }finally{await ctx.close()}
  }
 }
 const percentile=(values,p)=>{
  const s=values.slice().sort((a,b)=>a-b);
  return s[Math.max(0,Math.ceil(s.length*p)-1)];
 };
 const summary={};
 for(const mode of Object.keys(results)){
  summary[mode]={};
  for(const label of ['fresh-context','reload']){
   const rows=results[mode].filter(x=>x.label===label);
   summary[mode][label]={samples:rows.length,p50Ms:percentile(rows.map(x=>x.ms),.5),p95Ms:percentile(rows.map(x=>x.ms),.95),
    staticNetworkBytesPerLoad:rows[0].staticBytes,localBytesPerLoad:rows[0].localBytes};
  }
 }
 const report={scope:'macOS Chromium, loopback HTTP synthetic fixture; NOT Windows/WebView2 performance, TLS, or live DICE auth',
  browser:browser.version(),bundleSha256:sha(bundleBytes),order:'alternating arms; one browser process; HTTP cache disabled for both',
  compatibility:{sameOriginRelativeApi:true,sessionSurvivesReload:true,noToken401:true,otherOriginStorageIsolated:true,noRealCredentials:true},
  nativeComparison:'not comparable: retired native prototype lacks equivalent UI/startup scope',summary,results};
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({scope:report.scope,summary,compatibility:report.compatibility}));
}finally{if(browser)await browser.close();await new Promise(resolve=>server.close(resolve))}
