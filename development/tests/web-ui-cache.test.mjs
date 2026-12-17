import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import {createHash} from 'node:crypto';
import {createDice} from '../services/server.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiCache,createWebUiRelease,readWebUiRelease} from '../services/web-ui-cache.mjs';

const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const registry=loadDesktopUiRoutes();
const ui=createWebUiCache(registry);
const core='/ui/v018/core.js';
const urlFor=(cache,route)=>route+'?sha256='+cache.digest(route);
test('legacy pin retains canonical behavior while only versioned PDF vendor assets fall back to current',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-pdf-pin-'));
 try{
  const web=path.join(dir,'apps/web');fs.mkdirSync(path.join(web,'v018/pdfjs/build'),{recursive:true});
  const root='<html><script type="module" src="/ui/v018/core.js"></script></html>';
  fs.writeFileSync(path.join(web,'index-v018.html'),root);fs.writeFileSync(path.join(web,'v018/core.js'),'window.core="legacy";');
  const oldRows=[{route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'},{route:'/ui/v018/core.js',source:'v018/core.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'}];
  fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes:oldRows,excluded:[]}));
  const oldRelease=createWebUiRelease(loadDesktopUiRoutes(dir));
  const vendor='/ui/v018/vendor/pdfjs-6.5.438/build/pdf.worker.min.mjs',newRoute='/ui/v018/new.js';
  fs.writeFileSync(path.join(web,'v018/core.js'),'window.core="current";');fs.writeFileSync(path.join(web,'v018/new.js'),'window.newAsset=true;');
  fs.writeFileSync(path.join(web,'v018/pdfjs/build/pdf.worker.min.mjs'),'synthetic worker bytes');
  const rows=[...oldRows,{route:vendor,source:'v018/pdfjs/build/pdf.worker.min.mjs',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'},{route:newRoute,source:'v018/new.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'}];
  fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes:rows,excluded:[]}));
  const currentRegistry=loadDesktopUiRoutes(dir),currentRelease=createWebUiRelease(currentRegistry);
  const cache=createWebUiCache(currentRegistry,{retained:[oldRelease],legacyBuild:oldRelease.build});
  assert.equal(cache.legacyBuild,oldRelease.build);
  assert.match(cache.html().toString(),new RegExp('name="dice-ui-build" content="'+currentRelease.build+'"'));
  const vendorHash=hash(Buffer.from('synthetic worker bytes'));
  assert.ok(cache.html().toString().includes(vendor+'?sha256='+vendorHash),'PDF worker must have an immutable import-map address');
  function get(url){let status,headers={},body;const handled=cache.serve({method:'GET',headers:{}},{writeHead(s,h){status=s;headers=h||{}},end(b){body=b}},new URL(url,'https://fixture.invalid'));assert.equal(handled,true);return {status,headers,body}}
  const canonicalVendor=get(vendor);assert.equal(canonicalVendor.status,200);assert.equal(canonicalVendor.headers['Content-Type'],'text/javascript; charset=utf-8');assert.equal(canonicalVendor.body.toString(),'synthetic worker bytes');
  const versionedVendor=get(vendor+'?sha256='+cache.digest(vendor));assert.equal(versionedVendor.status,200);assert.equal(versionedVendor.body.toString(),'synthetic worker bytes');
  const canonicalCore=get('/ui/v018/core.js');assert.equal(canonicalCore.status,200);assert.equal(canonicalCore.body.toString(),'window.core="legacy";');
  assert.equal(get(newRoute).status,404);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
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
 const build=html.match(/<meta name="dice-ui-build" content="([0-9a-f]{64})">/)[1];
 const imports=JSON.parse(html.match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports;
 assert.equal(imports['/ui/phase2/calendar/time-grid.js'],undefined);
 assert.equal(html.includes('/ui/phase2/calendar/time-grid.js'),false);
 assert.match(root.headers.get('content-security-policy'),/script-src 'self' 'sha256-[^']+'/);
 assert.ok(html.includes('<meta name="dice-ui-version" content="0.0.24">'));
 const metadata=await fetch(base+'/api/info').then(r=>r.json());assert.equal(metadata.ui_build,build);assert.equal(metadata.ui_generation,1);
 const refs=[...html.matchAll(/(?:src|href)="(\/ui\/[^"]+)"/g)].map(m=>m[1]);
 assert.equal(refs.length,62);
 for(const ref of new Set(refs)){
  const url=new URL(ref,base),row=registry.resolve(url.pathname);
  assert.ok(row,ref);
  assert.equal(url.search,'?sha256='+ui.digest(url.pathname));
  const res=await fetch(base+ref);
  assert.equal(res.status,200,ref);
  assert.equal(res.headers.get('cache-control'),'private, max-age=31536000, immutable, no-transform',ref);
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
 assert.equal(stable.headers.get('cache-control'),'private, no-cache, must-revalidate, no-transform');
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
 for(const invalid of ['unquoted',',','*,'+etag,'']){
  const r=await fetch(base+core,{headers:{'If-Match':invalid}});
  assert.equal(r.status,412,invalid);noStore(r);
 }
 const conditional=await fetch(base+core,{headers:{'If-Match':etag,'If-None-Match':etag}});
 assert.equal(conditional.status,304);assert.equal(conditional.headers.get('vary'),'Accept-Encoding');
 const badMethod=await fetch(base+core,{method:'POST'});assert.equal(badMethod.status,405);assert.equal(badMethod.headers.get('allow'),'GET, HEAD');noStore(badMethod);
 const rootHead=await fetch(base+'/',{method:'HEAD'});assert.equal(rootHead.status,200);noStore(rootHead);assert.equal((await rootHead.arrayBuffer()).byteLength,0);
 const head=await fetch(base+urlFor(ui,core),{method:'HEAD'});
 assert.equal(head.status,200);assert.equal(Number(head.headers.get('content-length')),body.length);assert.equal((await head.arrayBuffer()).byteLength,0);
 const head304=await fetch(base+core,{method:'HEAD',headers:{'If-None-Match':etag}});
 assert.equal(head304.status,304);assert.equal((await head304.arrayBuffer()).byteLength,0);
 for(const query of ['?sha256='+'0'.repeat(64),'?sha256=x','?sha256='+ui.digest(core)+'&other=1','?sha256='+ui.digest(core)+'&sha256='+ui.digest(core),'?%73ha256='+ui.digest(core)]){
  const res=await fetch(base+core+query,{headers:{'If-None-Match':'*'}});
  assert.equal(res.status,404,query);noStore(res);await res.arrayBuffer();
 }
 const legacy=await fetch(base+core+'?v=legacy');assert.equal(legacy.status,200);
 assert.equal(legacy.headers.get('cache-control'),'private, no-cache, must-revalidate, no-transform');await legacy.arrayBuffer();
});
test('disabled module routes cannot use validators or immutable cache to bypass server gates',async t=>{
 const base=await fixture(t,true);
 for(const row of registry.routes.filter(r=>r.capability!=='base')){
  for(const suffix of ['', '?sha256='+ui.digest(row.route)]){
   const res=await fetch(base+row.route+suffix,{headers:{'If-None-Match':'*'}});
   assert.equal(res.status,404,row.route);noStore(res);assert.equal(res.headers.get('etag'),null);await res.arrayBuffer();
   const post=await fetch(base+row.route+suffix,{method:'POST'});
   assert.equal(post.status,404,row.route);noStore(post);assert.equal(post.headers.get('allow'),null);await post.arrayBuffer();
  }
 }
});
test('unknown versioned asset paths fail closed for every method',async t=>{
 const base=await fixture(t,true);
 for(const pathname of ['/ui/v018/missing.js','/ui/phase2/project-execution/missing.js']){
  for(const method of ['GET','HEAD','POST']){
   const res=await fetch(base+pathname,{method,headers:{'If-None-Match':'*'}});
   assert.equal(res.status,404,method+' '+pathname);noStore(res);
   assert.equal(res.headers.get('allow'),null);await res.arrayBuffer();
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
 assert.equal(res.status,200);assert.equal(res.headers.get('cache-control'),'private, no-cache, must-revalidate, no-transform');
 const tag=res.headers.get('etag');await res.arrayBuffer();
 const method=await fetch(base+urlFor(ui,route),{method:'POST'});assert.equal(method.status,405);assert.equal(method.headers.get('allow'),'GET, HEAD');await method.arrayBuffer();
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

test('prepublished retained release artifacts bridge old and new server generations without mixing bytes',async t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-retained-web-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const web=path.join(dir,'apps/web');fs.mkdirSync(path.join(web,'v018'),{recursive:true});
 fs.mkdirSync(path.join(web,'calendar'),{recursive:true});
 const route='/ui/v018/release-fixture.js',dynamic='/ui/phase2/calendar/calendar-ui.js',child='/ui/phase2/calendar/time-grid.js';
 const rows=[
 {route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'},
 {route,source:'v018/release-fixture.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'},
 {route:dynamic,source:'calendar/calendar-ui.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'phase2'},
 {route:child,source:'calendar/time-grid.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'phase2'}];
 fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes:rows,excluded:[]}));
 fs.writeFileSync(path.join(web,'index-v018.html'),"<html><head><script src='"+route+"'></script></head></html>");
 fs.writeFileSync(path.join(web,'v018/release-fixture.js'),"window.release=1;");
 fs.writeFileSync(path.join(web,'calendar/calendar-ui.js'),"export {version} from './time-grid.js';");
 fs.writeFileSync(path.join(web,'calendar/time-grid.js'),'export const version=1;');
 const oldRegistry=loadDesktopUiRoutes(dir);
 const oldRelease=createWebUiRelease(oldRegistry);
 const file=path.join(dir,oldRelease.build+'.json');fs.writeFileSync(file,JSON.stringify(oldRelease));
 assert.equal(readWebUiRelease(file).build,oldRelease.build);
 fs.writeFileSync(path.join(web,'v018/release-fixture.js'),"window.release=2;");
 fs.writeFileSync(path.join(web,'calendar/time-grid.js'),'export const version=2;');
 const newRegistry=loadDesktopUiRoutes(dir),newRelease=createWebUiRelease(newRegistry);
 // Reconstruct old node from the original immutable artifact bytes, not
 // mutable source paths (deployment nodes have separate release dirs).
 const oldDir=path.join(dir,'old-node'),oldWeb=path.join(oldDir,'apps/web');
 fs.mkdirSync(path.join(oldWeb,'v018'),{recursive:true});fs.mkdirSync(path.join(oldWeb,'calendar'),{recursive:true});
 fs.writeFileSync(path.join(oldWeb,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes:rows,excluded:[]}));
 fs.writeFileSync(path.join(oldWeb,'index-v018.html'),oldRelease.sourceHtml);
 for(const a of oldRelease.assets){const source=rows.find(r=>r.route===a.route).source;fs.writeFileSync(path.join(oldWeb,source),Buffer.from(a.content,'base64'))}
 const oldNode=createWebUiCache(loadDesktopUiRoutes(oldDir),{retained:[newRelease],generation:1});
 const newNode=createWebUiCache(newRegistry,{retained:[oldRelease],generation:2});
 assert.notEqual(oldNode.build,newNode.build);
 let active=oldNode,capabilities={phase2:true};
 const server=http.createServer((req,res)=>{
  if(!active.serve(req,res,new URL(req.url,'http://127.0.0.1'),capabilities)){res.writeHead(404);res.end()}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));t.after(()=>new Promise(resolve=>server.close(resolve)));
 const base='http://127.0.0.1:'+server.address().port;
 for(const node of [oldNode,newNode]){
  active=node;
  for(const [release,v] of [[oldNode,1],[newNode,2]]){
   const res=await fetch(base+urlFor(release,route));assert.equal(res.status,200);assert.equal(await res.text(),'window.release='+v+';');
   const lazy=await fetch(base+urlFor(release,child));assert.equal(lazy.status,200);assert.equal(await lazy.text(),'export const version='+v+';');
   assert.equal(lazy.headers.get('cache-control'),'private, no-cache, must-revalidate, no-transform');
  }
 }
 assert.equal(oldNode.digest(dynamic),newNode.digest(dynamic),'unchanged parent module keeps fingerprint');
 assert.ok(oldNode.html().toString().includes(urlFor(oldNode,child)));
 assert.ok(newNode.html().toString().includes(urlFor(newNode,child)));
 capabilities={phase2:false};
 const denied=await fetch(base+urlFor(oldNode,child),{headers:{'If-None-Match':'*'}});
 assert.equal(denied.status,404);noStore(denied);
 const tampered=structuredClone(oldRelease);tampered.assets[0].content=Buffer.from('tampered').toString('base64');
 assert.throws(()=>createWebUiCache(newRegistry,{retained:[tampered]}),/content mismatch/);
 assert.throws(()=>createWebUiCache(newRegistry,{retained:[oldRelease,oldRelease,oldRelease,oldRelease]}),/Invalid retained release/);
 const forged=structuredClone(oldRelease);forged.build='0'.repeat(64);
 assert.throws(()=>createWebUiCache(newRegistry,{retained:[forged]}),/identity mismatch/);
});

test('artifact validation rejects unsupported metadata, CSS dependencies and symlinked file',t=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-release-negative-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 const web=path.join(dir,'apps/web');fs.mkdirSync(path.join(web,'v018'),{recursive:true});
 const route='/ui/v018/probe.css';
 fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,excluded:[],routes:[
 {route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'},
 {route,source:'v018/probe.css',mime:'text/css; charset=utf-8',aliases:[],capability:'base'}]}));
 const root=path.join(web,'index-v018.html'),css=path.join(web,'v018/probe.css'),registry=loadDesktopUiRoutes;
 fs.writeFileSync(css,'body{color:black}');
 for(const markup of ['<base href="https://example.test/">','<meta name = dice-ui-build content="bad">','<script id = dice-ui-assets></script>']){
  fs.writeFileSync(root,'<!doctype html><head>'+markup+'<link href="'+route+'" rel="stylesheet"></head>');
  assert.throws(()=>createWebUiRelease(registry(dir)),/Unsupported shared shell/);
 }
 fs.writeFileSync(root,'<!doctype html><head><link href="'+route+'" rel="stylesheet"></head>');
 fs.writeFileSync(css,'@import "/ui/v018/other.css";');assert.throws(()=>createWebUiRelease(registry(dir)),/CSS dependency/);
 fs.writeFileSync(css,'body{color:black}');
 const release=createWebUiRelease(registry(dir));
 const artifact=path.join(dir,'release.json');fs.writeFileSync(artifact,JSON.stringify(release));
 const linked=path.join(dir,'link.json');fs.symlinkSync(artifact,linked);assert.throws(()=>readWebUiRelease(linked),/not a file/);
 const bad=structuredClone(release);const bytes=Buffer.from('@import "/ui/v018/other.css";');
 bad.assets[0].content=bytes.toString('base64');bad.assets[0].sha256=hash(bytes);
 assert.throws(()=>createWebUiCache(registry(dir),{retained:[bad]}),/CSS dependency/);
});

test('configured production release cannot activate in SQLite or silently mix fixture options',()=>{
 assert.throws(()=>createDice({standardWebCache:'configured-release',standardWebRelease:{}}),/isolated shared-shell fixture or configured release/);
 assert.throws(()=>createDice({standardWebRelease:{}}),/Invalid web release\/cache options/);
 assert.throws(()=>createDice({standardWebCache:true,standardWebRelease:{}}),/Invalid web release\/cache options/);
});
