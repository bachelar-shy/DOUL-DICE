// Disposable two-release web fixture. Tests normal Chromium caching, a real
// synthetic menu click and same-origin WebSocket handshake; no production API.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiCache} from '../services/web-ui-cache.mjs';

const out=process.argv[2];
if(!out||!fs.existsSync(out))throw Error('Usage: update-browser EXISTING_PRIVATE_EVIDENCE_DIR');
const {chromium}=await import(process.env.DICE_PLAYWRIGHT_MODULE?pathToFileURL(process.env.DICE_PLAYWRIGHT_MODULE).href:'playwright');
const launch={headless:true,executablePath:process.env.DICE_CHROME_PATH};
function release(version){
 const root=path.join(out,'synthetic-release-'+version),web=path.join(root,'apps/web');
 fs.mkdirSync(path.join(web,'v018'),{recursive:true});
 const rows=[{route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'}];
 function asset(name,mime,body){
  fs.writeFileSync(path.join(web,'v018',name),body);
  rows.push({route:'/ui/v018/'+name,source:'v018/'+name,mime,aliases:[],capability:'base'});
 }
 asset('cache-core.js','text/javascript; charset=utf-8',"document.getElementById('ready').textContent='Ready';");
 asset('cache-style.css','text/css; charset=utf-8','body{font-family:system-ui}button{display:block}');
 if(version>1)asset('attendance-fixture.js','text/javascript; charset=utf-8',
  "document.getElementById('nav-attendance-fixture').onclick=async()=>{const r=await fetch('/api/fixture/attendance',{method:'POST',headers:{'X-Fixture-CSRF':'synthetic'}});const d=await r.json();document.getElementById('result').textContent=r.ok&&d.accepted?'Synthetic attendance "+version+"':'Rejected'};");
 const html='<!doctype html><html><head><link rel="stylesheet" href="/ui/v018/cache-style.css"><script defer src="/ui/v018/cache-core.js"></script>'+
  (version>1?'<script defer src="/ui/v018/attendance-fixture.js"></script>':'')+'</head><body><div id="ready"></div>'+
  (version>1?'<button id="nav-attendance-fixture">Attendance fixture</button><div id="result"></div>':'')+'</body></html>';
 fs.writeFileSync(path.join(web,'index-v018.html'),html);
 fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes:rows,excluded:[]}));
 const registry=loadDesktopUiRoutes(root),cache=createWebUiCache(registry);
 return {registry,cache,html,assets:new Map(registry.routes.map(r=>[r.route,{body:fs.readFileSync(r.path),mime:r.mime}]))};
}
const versions=[release(1),release(2),release(3)];
let current=versions[0],standard=false,origin,wsOrigin;
const sessions=new Set(),upgrades=[],sockets=new Set(),staticResponses=[];
const cookieId=req=>(req.headers.cookie??'').match(/(?:^|;\s*)dice_fixture=([0-9a-f]{32})(?:;|$)/)?.[1];
const authorized=req=>sessions.has(cookieId(req));
const validPost=req=>req.method==='POST'&&req.headers.origin===origin&&req.headers['x-fixture-csrf']==='synthetic';
const json=(res,status,data,extra={})=>{res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store',...extra});res.end(JSON.stringify(data))};
const csp=()=> "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self' "+wsOrigin+"; img-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
const server=http.createServer((req,res)=>{
 const url=new URL(req.url,origin);
 if(req.headers.host!==new URL(origin).host)return json(res,403,{accepted:false});
 if(url.pathname==='/'&&req.method==='GET'){
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':csp(),'X-Content-Type-Options':'nosniff'});
  return res.end(standard?current.cache.html():current.html);
 }
 if(current.cache.has(url.pathname)){
  if(standard){
   if(current.cache.serve(req,res,url)){staticResponses.push({url:url.pathname+url.search,status:res.statusCode});return}
  }else if(req.method==='GET'){
   const asset=current.assets.get(url.pathname);
   res.writeHead(200,{'Content-Type':asset.mime,'Cache-Control':'no-store'});
   staticResponses.push({url:url.pathname+url.search,status:200});return res.end(asset.body);
  }
 }
 if(url.pathname==='/api/fixture/login'&&validPost(req)){
  const id=randomBytes(16).toString('hex');sessions.add(id);
  return json(res,200,{accepted:true},{'Set-Cookie':'dice_fixture='+id+'; HttpOnly; SameSite=Strict; Path=/api/fixture'});
 }
 if(url.pathname==='/api/fixture/attendance'&&validPost(req))return json(res,authorized(req)?200:401,{accepted:authorized(req)});
 if(url.pathname==='/api/fixture/logout'&&validPost(req)){
  const ok=authorized(req);sessions.delete(cookieId(req));
  return json(res,ok?200:401,{accepted:ok},{'Set-Cookie':'dice_fixture=; Max-Age=0; HttpOnly; SameSite=Strict; Path=/api/fixture'});
 }
 return json(res,404,{accepted:false});
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
origin='http://127.0.0.1:'+server.address().port;wsOrigin=origin.replace(/^http:/,'ws:');
server.on('upgrade',(req,socket)=>{
 sockets.add(socket);socket.once('close',()=>sockets.delete(socket));socket.on('error',()=>socket.destroy());
 const key=req.headers['sec-websocket-key'];
 const accepted=req.url==='/api/fixture/ws'&&req.headers.origin===origin&&authorized(req)&&
   req.headers.upgrade?.toLowerCase()==='websocket'&&req.headers['sec-websocket-version']==='13'&&typeof key==='string'&&/^[A-Za-z0-9+/]{22}==$/.test(key);
 upgrades.push({authorized:authorized(req),accepted});
 if(!accepted){socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');return}
 const accept=createHash('sha1').update(key+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
 socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n');
 const bytes=Buffer.from('synthetic-live-event');socket.write(Buffer.concat([Buffer.from([0x81,bytes.length]),bytes]));
 socket.once('data',()=>socket.end(Buffer.from([0x88,2,0x03,0xe8])));socket.setTimeout(5000,()=>socket.destroy());
});
let browser;
const report={scope:'synthetic loopback Chromium fixture, real HTTP cache and real WebSocket upgrade; not actual Windows or attendance feature',protocol:{},releaseUpdates:[]};
async function login(page){
 assert.equal(await page.evaluate(async()=> (await fetch('/api/fixture/login',{method:'POST',headers:{'X-Fixture-CSRF':'synthetic'}})).status),200);
}
async function logout(page){
 assert.equal(await page.evaluate(async()=> (await fetch('/api/fixture/logout',{method:'POST',headers:{'X-Fixture-CSRF':'synthetic'}})).status),200);
}
async function wsProbe(page){
 return page.evaluate(()=>new Promise((resolve,reject)=>{
  const url=new URL('/api/fixture/ws',location.href);url.protocol='ws:';
  const ws=new WebSocket(url),timer=setTimeout(()=>{ws.close();reject(Error('WebSocket timeout'))},5000);
  ws.onmessage=e=>{clearTimeout(timer);ws.close();resolve(e.data)};
  ws.onerror=ws.onclose=()=>{clearTimeout(timer);resolve('rejected')};
 }));
}
async function load(page){
 await page.goto('about:blank');
 const response=await page.goto(origin+'/',{waitUntil:'load'});assert.equal(response.status(),200);
 await page.getByText('Ready',{exact:true}).waitFor();
}
try{
 browser=await chromium.launch(launch);report.browser=browser.version();
 for(const mode of ['remote-no-store','remote-standard-cache','remote-html-local-assets','local-html-local-assets']){
  current=versions[0];standard=mode==='remote-standard-cache';
  const context=await browser.newContext({serviceWorkers:'block'});
  try{
   if(mode.endsWith('local-assets')){
    await context.route('**/*',route=>{
     const u=new URL(route.request().url());
     if(u.origin===wsOrigin&&u.pathname==='/api/fixture/ws')return route.continue();
     if(u.origin!==origin)return route.abort();
     const asset=route.request().method()==='GET'&&!u.search&&!(u.pathname==='/'&&mode==='remote-html-local-assets')?current.assets.get(u.pathname):undefined;
     if(!asset)return route.continue();
     return route.fulfill({status:200,contentType:asset.mime,body:asset.body,headers:{'Cache-Control':'no-store',...(u.pathname==='/'?{'Content-Security-Policy':csp()}:{})}});
    });
   }
   const page=await context.newPage(),errors=[],diagnostics=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',m=>{if(/WebSocket|connect-src/.test(m.text()))diagnostics.push(m.text())});
   await load(page);await login(page);
   const start=upgrades.length,authorizedWs=await wsProbe(page);
   await logout(page);const revokedWs=await wsProbe(page);
   const hits=upgrades.slice(start);
   const lna=authorizedWs==='rejected'&&hits.length===0&&diagnostics.some(m=>m.includes('ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS'));
   if(lna){
    assert.equal(mode,'local-html-local-assets','unexpected LNA denial');
    report.protocol[mode]={status:'BLOCKED_LOCAL_NETWORK_ACCESS',authorized:'UNTESTED',revoked:'UNTESTED',serverUpgrades:hits,diagnostics};
   }else{
    assert.equal(authorizedWs,'synthetic-live-event',mode);assert.equal(revokedWs,'rejected',mode);
    assert.deepEqual(hits,[{authorized:true,accepted:true},{authorized:false,accepted:false}],mode);
    report.protocol[mode]={status:'PASS',authorized:authorizedWs,revoked:'SERVER_403',serverUpgrades:hits,diagnostics};
   }
   assert.deepEqual(errors,[]);
   if(standard){
    await login(page);
    staticResponses.length=0;await load(page);
    assert.equal(await page.locator('#nav-attendance-fixture').count(),0);
    const warm=staticResponses.slice();assert.equal(warm.filter(x=>x.status===200).length,0,'unchanged resources retransmitted');
    report.releaseUpdates.push({version:1,networkStatic:warm,menu:false});
    for(let index=1;index<3;index++){
     current=versions[index];staticResponses.length=0;await load(page);
     await page.getByRole('button',{name:'Attendance fixture'}).click();
     await page.getByText('Synthetic attendance '+(index+1),{exact:true}).waitFor();
     const network=staticResponses.slice(),bodies=network.filter(x=>x.status===200);
     assert.equal(bodies.length,1,'only new/changed script should transfer');
     assert.ok(bodies[0].url.startsWith('/ui/v018/attendance-fixture.js?sha256='));
     report.releaseUpdates.push({version:index+1,networkStatic:network,menu:true,click:'PASS synthetic authorized API'});
    }
    assert.notEqual(versions[1].cache.digest('/ui/v018/attendance-fixture.js'),versions[2].cache.digest('/ui/v018/attendance-fixture.js'));
    const stale=await fetch(origin+'/ui/v018/attendance-fixture.js?sha256='+versions[1].cache.digest('/ui/v018/attendance-fixture.js'),{headers:{'If-None-Match':'*'}});
    assert.equal(stale.status,404);assert.equal(stale.headers.get('cache-control'),'no-store');await stale.arrayBuffer();
    assert.deepEqual(errors,[]);
   }
  }finally{await context.close()}
 }
 fs.writeFileSync(path.join(out,'cache-update-browser.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'});
 console.log(JSON.stringify(report));
}finally{
 if(browser)await browser.close();
 for(const s of sockets)s.destroy();
 await new Promise(resolve=>server.close(resolve));
}
