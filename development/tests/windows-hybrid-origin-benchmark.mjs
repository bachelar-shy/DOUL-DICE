// Same-feature browser bootstrap experiment, not native Windows or DICE login acceptance.
// Both arms share identical source bytes, CSP, browser, synthetic origin and API contract.
// Playwright routing disables HTTP cache in BOTH arms; "warm" is a document reload,
// not a WebView2/browser cold or warm process measurement.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import {pathToFileURL} from 'node:url';
import {createHash,randomBytes} from 'node:crypto';
import {performance} from 'node:perf_hooks';

const [bundlePath,reportPath]=process.argv.slice(2);
if(!bundlePath||!reportPath)throw Error('usage: windows-hybrid-origin-benchmark.mjs BUNDLE REPORT');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE
 ?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const bundleBytes=fs.readFileSync(bundlePath),bundle=JSON.parse(bundleBytes);
const sha=x=>createHash('sha256').update(x).digest('hex');
const assets=new Map(bundle.assets.flatMap(a=>{
 const bytes=Buffer.from(a.content,'base64');
 assert.equal(bytes.length,a.size);assert.equal(sha(bytes),a.sha256);
 return [a.route,...a.aliases].map(route=>[route,{body:bytes,mime:a.mime}]);
}));
const csp="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' blob: data:; font-src 'self'; media-src 'none'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
const headers={'Content-Security-Policy':csp,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const sessionKey='fixture.origin.session',token='synthetic-origin-probe-token';
let counters={staticRequests:0,staticBytes:0,apiRequests:0};
const cookieSessions=new Set();
const cookieId=req=>(req.headers.cookie??'').match(/(?:^|;\s*)dice_fixture=([0-9a-f]{32})(?:;|$)/)?.[1];
const cookieAuthorized=req=>cookieSessions.has(cookieId(req));
const allowedWrite=req=>req.headers.origin===origin&&req.headers['x-fixture-csrf']==='synthetic-csrf';
const json=(res,code,body,extra={})=>{res.writeHead(code,{...headers,...extra,'Content-Type':'application/json'});res.end(JSON.stringify(body))};
const staticAsset=(method,url)=>{
 if(method!=='GET')return undefined;
 return assets.get(url.pathname+url.search);
};
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1');
 const asset=staticAsset(req.method,url);
 if(asset){
  counters.staticRequests++;counters.staticBytes+=asset.body.length;
  res.writeHead(200,{...headers,'Content-Type':asset.mime});return res.end(asset.body);
 }
 counters.apiRequests++;
 if(url.pathname==='/api/fixture/cookie-login'&&req.method==='POST'){
  if(!allowedWrite(req))return json(res,403,{accepted:false});
  const id=randomBytes(16).toString('hex');cookieSessions.add(id);
  return json(res,200,{accepted:true},{'Set-Cookie':'dice_fixture='+id+'; HttpOnly; SameSite=Strict; Path=/api/fixture'});
 }
 if(url.pathname==='/api/fixture/cookie-session'&&req.method==='GET')return json(res,cookieAuthorized(req)?200:401,{accepted:cookieAuthorized(req)});
 if(url.pathname==='/api/fixture/events'&&req.method==='GET'){
  if(!cookieAuthorized(req))return json(res,401,{accepted:false});
  res.writeHead(200,{...headers,'Content-Type':'text/event-stream'});return res.end('data: synthetic-event\n\n');
 }
 if(url.pathname==='/api/fixture/upload'&&req.method==='POST'){
  if(!cookieAuthorized(req)||!allowedWrite(req))return json(res,403,{accepted:false});
  if(!(req.headers['content-type']??'').startsWith('multipart/form-data; boundary='))return json(res,400,{accepted:false});
  let count=0;const chunks=[];
  req.on('data',chunk=>{count+=chunk.length;if(count<=65536)chunks.push(chunk)});
  req.on('end',()=>{const valid=count<=65536&&Buffer.concat(chunks).includes(Buffer.from('fixture-upload-bytes'));json(res,valid?200:400,{accepted:valid})});
  return;
 }
 if(url.pathname==='/api/fixture/cookie-logout'&&req.method==='POST'){
  if(!cookieAuthorized(req)||!allowedWrite(req))return json(res,403,{accepted:false});
  cookieSessions.delete(cookieId(req));
  return json(res,200,{accepted:true},{'Set-Cookie':'dice_fixture=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/api/fixture'});
 }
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
// Minimal one-message WebSocket endpoint for a loopback protocol probe only.
// It accepts no application messages and never contacts real DICE.
const wsOrigin=origin.replace(/^http:/,'ws:');
const upgradedSockets=new Set();
const upgradeChecks=[];
headers['Content-Security-Policy']=csp.replace("connect-src 'self'", "connect-src 'self' "+wsOrigin);
server.on('upgrade',(req,socket)=>{
 upgradedSockets.add(socket);
 socket.once('close',()=>upgradedSockets.delete(socket));
 socket.on('error',()=>socket.destroy());
 const url=new URL(req.url,origin),key=req.headers['sec-websocket-key'];
 const checks={path:url.pathname==='/api/fixture/ws'&&!url.search,origin:req.headers.origin===origin,
    session:cookieAuthorized(req),upgrade:req.headers.upgrade?.toLowerCase()==='websocket',
    version:req.headers['sec-websocket-version']==='13',key:typeof key==='string'&&/^[A-Za-z0-9+/]{22}==$/.test(key)};
 upgradeChecks.push(checks);
 if(!Object.values(checks).every(Boolean)){
  socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return;
 }
 const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
 const payload=Buffer.from('synthetic-websocket-event');
 socket.write(Buffer.concat([Buffer.from([0x81,payload.length]),payload]));
 // The one-message probe does not implement arbitrary frame handling.
 socket.once('data',()=>socket.end(Buffer.from([0x88,2,0x03,0xe8])));
 socket.setTimeout(5000,()=>socket.destroy());
});
let browser;
const results={remote:[],local:[]};
try {
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 for(let trial=-4;trial<30;trial++){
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
     if(trial>=0)results[mode].push({trial,label,ms:Math.round(ms*100)/100,...counters,localRequests,localBytes});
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
 // Additional mock protocol checks, explicitly excluded from timing samples.
 const protocolChecks={};
 for(const mode of ['remote','local']){
  const ctx=await browser.newContext({viewport:{width:1180,height:760},serviceWorkers:'block'});
  try{
   await ctx.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===wsOrigin&&url.pathname==='/api/fixture/ws'&&!url.search)return route.continue();
    if(url.origin!==origin)return route.abort();
    const asset=mode==='local'?staticAsset(req.method(),url):undefined;
    return asset?route.fulfill({status:200,headers,contentType:asset.mime,body:asset.body}):route.continue();
   });
   const page=await ctx.newPage();
   const socketDiagnostics=[];
   page.on('console',m=>{if(/WebSocket|connect-src/.test(m.text()))socketDiagnostics.push(m.text())});
   await page.goto(origin+'/',{waitUntil:'load'});
   await page.locator('#fixture-login').waitFor({state:'visible',timeout:10000});
   const result=await page.evaluate(async()=>{
    const req=(path,options)=>fetch('/api/fixture/'+path,options);
    const post={method:'POST',headers:{'X-Fixture-CSRF':'synthetic-csrf'}};
    const anonymous=(await req('cookie-session')).status;
    const csrfRejected=(await req('cookie-login',{method:'POST'})).status;
    const login=(await req('cookie-login',post)).status;
    const authorized=(await req('cookie-session')).status;
    const hidden=!document.cookie.includes('dice_fixture=');
    const event=await new Promise((resolve,reject)=>{
      const source=new EventSource('/api/fixture/events');
      const timer=setTimeout(()=>{source.close();reject(Error('SSE timeout'))},5000);
      source.onmessage=e=>{clearTimeout(timer);source.close();resolve(e.data)};
      source.onerror=()=>{clearTimeout(timer);source.close();reject(Error('SSE failed'))};
    });
    const wsProbe=()=>new Promise((resolve,reject)=>{
      const url=new URL('/api/fixture/ws',location.href);url.protocol='ws:';
      const ws=new WebSocket(url);
      const timer=setTimeout(()=>{ws.close();reject(Error('WebSocket timeout'))},5000);
      ws.onmessage=e=>{clearTimeout(timer);ws.close();resolve(e.data)};
      ws.onerror=()=>{clearTimeout(timer);resolve('rejected')};
      ws.onclose=()=>{clearTimeout(timer);resolve('rejected')};
    });
    const websocket=await wsProbe();
    const data=new FormData();data.append('file',new Blob(['fixture-upload-bytes']),'synthetic.txt');
    const upload=(await req('upload',{...post,body:data})).status;
    const forbiddenUpload=(await req('upload',{method:'POST',body:data})).status;
    const logout=(await req('cookie-logout',post)).status;
    const revoked=(await req('cookie-session')).status;
    const websocketAfterLogout=await wsProbe();
    return {anonymous,csrfRejected,login,authorized,hidden,event,websocket,upload,forbiddenUpload,logout,revoked,websocketAfterLogout};
   });
   const {websocket,websocketAfterLogout,...httpChecks}=result;
   assert.deepEqual(httpChecks,{anonymous:401,csrfRejected:403,login:200,authorized:200,hidden:true,event:'synthetic-event',upload:200,forbiddenUpload:403,logout:200,revoked:401});
   const browserBlocked=mode==='local'&&websocket==='rejected'&&socketDiagnostics.some(x=>x.includes('ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS'));
   if(!browserBlocked)assert.equal(websocket,'synthetic-websocket-event',mode+' authorized websocket');
   assert.equal(websocketAfterLogout,'rejected',mode+' revoked websocket');
   // Local-network-access denial is an observed compatibility blocker, NOT a passing WebSocket test.
   protocolChecks[mode]={...result,websocketStatus:browserBlocked?'BLOCKED_LOCAL_NETWORK_ACCESS':'PASS',socketDiagnostics};
   if(browserBlocked)console.error('OPEN COMPATIBILITY GATE: local fulfilled document WebSocket blocked by Chromium local network access policy; no bypass used');
  }finally{await ctx.close()}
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
  browser:browser.version(),bundleSha256:sha(bundleBytes),order:'four discarded warm-up pairs; 30 measured pairs alternating order; one browser process; HTTP cache disabled for both; diagnostic only',
  compatibility:{sameOriginRelativeApi:true,sessionSurvivesReload:true,noToken401:true,otherOriginStorageIsolated:true,noRealCredentials:true},
  mockProtocolChecks:protocolChecks,websocketUpgradeChecks:upgradeChecks,nativeComparison:'not comparable: retired native prototype lacks equivalent UI/startup scope',summary,results};
 fs.writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify({scope:report.scope,summary,compatibility:report.compatibility,mockProtocolChecks:report.mockProtocolChecks}));
}finally{if(browser)await browser.close();for(const socket of upgradedSockets)socket.destroy();await new Promise(resolve=>server.close(resolve))}
