import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createDice} from '../services/server.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiCache} from '../services/web-ui-cache.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const registry=loadDesktopUiRoutes();
const ui=createWebUiCache(registry);
const core='/ui/v018/core.js';
const urlFor=(cache,route)=>route+'?sha256='+cache.digest(route);
async function fixture(t,standardWebCache){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-standard-http-'));
 const svc=createDice({database:path.join(dir,'fixture.sqlite'),standardWebCache});
 const base=await svc.start();
 t.after(async()=>{await svc.close();fs.rmSync(dir,{recursive:true,force:true})});
 return base;
}
const noStore=r=>assert.equal(r.headers.get('cache-control'),'no-store');
test('standard cache is opt-in and production mode cannot enable the fixture switch',()=>{
 assert.throws(()=>createDice({mode:'pilot',standardWebCache:true,uiVersion:'v024'}),/isolated shared-shell fixture/);
 assert.throws(()=>createDice({standardWebCache:true,uiVersion:'v014'}),/isolated shared-shell fixture/);
});
test('legacy control serves original no-store HTML and JS',async t=>{
 const base=await fixture(t,false);
 const root=await fetch(base);noStore(root);
 assert.equal(await root.text(),fs.readFileSync(registry.resolve('/').path,'utf8'));
 const res=await fetch(base+core);noStore(res);
 assert.equal(res.headers.get('etag'),null);
 assert.equal(hash(Buffer.from(await res.arrayBuffer())),ui.digest(core));
});
test('HTML references exact static byte fingerprints while HTML and APIs remain no-store',async t=>{
 const base=await fixture(t,true);
 const root=await fetch(base);noStore(root);const html=await root.text();
 const refs=[...html.matchAll(/(?:src|href)="(\/ui\/[^"]+)"/g)].map(m=>m[1]);
 assert.equal(refs.length,62);
 for(const ref of new Set(refs)){
  const url=new URL(ref,base),row=registry.resolve(url.pathname);
  assert.ok(row,ref);
  assert.equal(url.search,'?sha256='+ui.digest(url.pathname));
  const res=await fetch(base+ref);
  assert.equal(res.status,200,ref);
  assert.equal(res.headers.get('cache-control'),'private, max-age=31536000, immutable',ref);
  assert.equal(res.headers.get('content-type'),row.mime,ref);
  assert.equal(hash(Buffer.from(await res.arrayBuffer())),url.searchParams.get('sha256'),ref);
  assert.equal(res.headers.get('etag'),'"sha256-'+ui.digest(url.pathname)+'"');
 }
 const info=await fetch(base+'/api/info',{headers:{'If-None-Match':'*'}});
 assert.equal(info.status,200);noStore(info);assert.equal(info.headers.get('etag'),null);await info.json();
 const login=await fetch(base+'/api/dev/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({user:'minh'})});
 assert.equal(login.status,200);noStore(login);const {token}=await login.json();assert.ok(token);
 const rooms=await fetch(base+'/api/rooms',{headers:{Authorization:'Bearer '+token,'If-None-Match':'*'}});
 assert.equal(rooms.status,200);noStore(rooms);assert.equal(rooms.headers.get('etag'),null);await rooms.json();
 const admin=await fetch(base+'/admin');noStore(admin);await admin.text();
});
test('RFC 9110 conditional GET/HEAD, weak validators, precedence, wrong hash and legacy queries',async t=>{
 const base=await fixture(t,true);
 const stable=await fetch(base+core);
 assert.equal(stable.headers.get('cache-control'),'private, no-cache, must-revalidate');
 const etag=stable.headers.get('etag'),body=Buffer.from(await stable.arrayBuffer());
 assert.ok(etag);assert.equal(hash(body),ui.digest(core));
 for(const tag of [etag,'W/'+etag,'"unrelated,tag", W/'+etag,'*']){
  const res=await fetch(base+core,{headers:{'If-None-Match':tag}});
  assert.equal(res.status,304,tag);assert.equal(res.headers.get('etag'),etag);assert.equal((await res.arrayBuffer()).byteLength,0);
 }
 for(const tag of ['"different"','"bad, '+etag,'*,'+etag]){
  const res=await fetch(base+core,{headers:{'If-None-Match':tag}});
  assert.equal(res.status,200,tag);assert.equal(hash(Buffer.from(await res.arrayBuffer())),ui.digest(core));
 }
 const precondition=await fetch(base+core,{headers:{'If-Match':'W/'+etag,'If-None-Match':etag}});
 assert.equal(precondition.status,412);noStore(precondition);
 const head=await fetch(base+urlFor(ui,core),{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(Number(head.headers.get('content-length')),body.length);assert.equal((await head.arrayBuffer()).byteLength,0);
 const head304=await fetch(base+core,{method:'HEAD',headers:{'If-None-Match':etag}});
 assert.equal(head304.status,304);assert.equal((await head304.arrayBuffer()).byteLength,0);
 for(const query of ['?sha256='+'0'.repeat(64),'?sha256=x','?sha256='+ui.digest(core)+'&other=1','?sha256='+ui.digest(core)+'&sha256='+ui.digest(core),'?%73ha256='+ui.digest(core)]){
  const res=await fetch(base+core+query,{headers:{'If-None-Match':'*'}});
  assert.equal(res.status,404,query);noStore(res);await res.arrayBuffer();
 }
 const legacy=await fetch(base+core+'?v=legacy');assert.equal(legacy.status,200);
 assert.equal(legacy.headers.get('cache-control'),'private, no-cache, must-revalidate');await legacy.arrayBuffer();
});
test('disabled module routes cannot use validators or immutable cache to bypass server gates',async t=>{
 const base=await fixture(t,true);
 for(const row of registry.routes.filter(r=>r.capability!=='base')){
  for(const suffix of ['', '?sha256='+ui.digest(row.route)]){
   const res=await fetch(base+row.route+suffix,{headers:{'If-None-Match':'*'}});
   assert.equal(res.status,404,row.route);noStore(res);assert.equal(res.headers.get('etag'),null);await res.arrayBuffer();
  }
 }
});
test('enabled capability resources are revalidated and disabling returns 404, never 304',async t=>{
 let capabilities={phase2:true,projectExecution:true};
 const server=http.createServer((req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(!ui.serve(req,res,url,capabilities)){res.writeHead(404,{'Cache-Control':'no-store'});res.end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 const route='/ui/phase2/project-execution/workspace.js';
 const res=await fetch(base+urlFor(ui,route));
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-cache, must-revalidate');
 const tag=res.headers.get('etag');await res.arrayBuffer();
 const revalidated=await fetch(base+urlFor(ui,route),{headers:{'If-None-Match':tag}});
 assert.equal(revalidated.status,304);
 capabilities={phase2:true,projectExecution:false};
 const denied=await fetch(base+urlFor(ui,route),{headers:{'If-None-Match':tag}});
 assert.equal(denied.status,404);noStore(denied);
 const calendar=await fetch(base+'/ui/phase2/calendar/calendar-ui.js');assert.equal(calendar.status,200);await calendar.arrayBuffer();
 capabilities={phase2:false,projectExecution:true};
 const deniedCalendar=await fetch(base+'/ui/phase2/calendar/calendar-ui.js',{headers:{'If-None-Match':'*'}});
 assert.equal(deniedCalendar.status,404);noStore(deniedCalendar);
});
test('snapshot stays immutable within generation, new version has a different hash, old immutable address never serves new bytes',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-cache-generation-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const web=path.join(dir,'apps/web');fs.mkdirSync(path.join(web,'v018'),{recursive:true});
 const route='/ui/v018/cache-fixture.js',file=path.join(web,'v018/cache-fixture.js');
 fs.writeFileSync(path.join(web,'index-v018.html'),'<script src="'+route+'"></script>');
 fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,excluded:[],routes:[
  {route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'},
  {route,source:'v018/cache-fixture.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'}
 ]}));
 fs.writeFileSync(file,'window.fixture=1;');
 const v1=createWebUiCache(loadDesktopUiRoutes(dir));let current=v1;
 const server=http.createServer((req,res)=>{if(!current.serve(req,res,new URL(req.url,'http://127.0.0.1'))){res.writeHead(404);res.end()}});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port,old=urlFor(v1,route);
 fs.writeFileSync(file,'window.fixture=2;');
 const before=await fetch(base+old);assert.equal(await before.text(),'window.fixture=1;');
 current=createWebUiCache(loadDesktopUiRoutes(dir));
 assert.notEqual(v1.digest(route),current.digest(route));
 const after=await fetch(base+urlFor(current,route));assert.equal(await after.text(),'window.fixture=2;');
 const stale=await fetch(base+old,{headers:{'If-None-Match':'*'}});assert.equal(stale.status,404);noStore(stale);
 assert.ok(current.html().toString().includes(urlFor(current,route)));
});
