import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {buildBundle,routeMime,validAlias} from '../tools/build-windows-ui-bundle.mjs';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiRelease} from '../services/web-ui-cache.mjs';
import {createDice} from '../services/server.mjs';
import os from 'node:os';
import path from 'node:path';

const hash = x => createHash('sha256').update(x).digest('hex');
test('bundle is deterministic and contains original static route bytes',()=>{
  const a=buildBundle(),b=buildBundle();
  assert.deepEqual(a,b);
  assert.ok(a.assets.length>60);
  assert.equal(a.assets.length,new Set(a.assets.map(x=>x.route)).size);
  for(const x of a.assets){
    const bytes=Buffer.from(x.content,'base64');
    assert.equal(bytes.length,x.size);
    assert.equal(hash(bytes),x.sha256);
    assert.match(x.route,/^\/(?:$|ui\/(?:v018|phase2)\/|workplace\/)/);
    assert.ok(!x.route.includes('..'));
  }
  const root=a.assets.find(x=>x.route==='/');
  assert.deepEqual(Buffer.from(root.content,'base64'),fs.readFileSync(new URL('../apps/web/index-v018.html',import.meta.url)));
});
test('main UI and dynamically loaded phase 2 module routes exist',()=>{
  const routes=new Set(buildBundle().assets.map(x=>x.route));
  for(const route of ['/ui/v018/core.js','/ui/v018/tasks-ui.js','/ui/v018/meeting-ui.js','/ui/v018/feedback-ui.js','/ui/phase2/calendar/calendar-ui.js','/ui/phase2/mail/mail-ui.js','/ui/phase2/project-execution/workspace.js','/ui/phase2/project-execution/monograph-shell.js']) assert.ok(routes.has(route),route);
  for(const route of ['/workplace/index.html','/workplace/app.js','/workplace/queue.js','/workplace/worker.js']) assert.ok(routes.has(route),route);
  for(const route of ['/ui/v018/vendor/pdfjs-6.5.438/build/pdf.min.mjs','/ui/v018/vendor/pdfjs-6.5.438/build/pdf.worker.min.mjs','/ui/v018/vendor/pdfjs-6.5.438/cmaps/78-H.bcmap','/ui/v018/vendor/pdfjs-6.5.438/standard_fonts/FoxitFixed.pfb','/ui/v018/vendor/pdfjs-6.5.438/wasm/openjpeg.wasm']) assert.ok(routes.has(route),route);
  for(const route of ['/api/info','/api/auth/login','/admin','/ui/v018/livekit-client.umd.js']) assert.ok(!routes.has(route),route);
});

test('strict static grammar and exact signed query aliases',()=>{
  for(const route of ['/ui/v018/CORE.js','/ui/v018/nested/core.js','/ui/v018/core.js\n','/ui/phase2/a/b/c.js','/api/info','/ui/v018/%63ore.js','/ui/v018/core.js?x=1','/ui/v018/../core.js']) assert.equal(routeMime(route),undefined,route);
  assert.equal(routeMime('/ui/phase2/calendar/calendar.css'),'text/css; charset=utf-8');
  assert.ok(validAlias('/ui/v018/dice-icon.svg','/ui/v018/dice-icon.svg?v=2'));
  for(const alias of ['/api/info?v=1','/ui/v018/dice-icon.svg?v=1&x=2','/ui/v018/dice-icon.svg?v=1\n']) assert.equal(validAlias('/ui/v018/dice-icon.svg',alias),false);
});
test('one shared registry feeds web resolver and bundle; capabilities remain gated',()=>{
  const registry=loadDesktopUiRoutes(),bundle=buildBundle();
  assert.equal(registry.routes.length,bundle.assets.length);
  assert.equal(registry.sourceSha256,bundle.sourceRouteSha256);
  for(const a of bundle.assets){
    const row=registry.resolve(a.route,{phase2:true,projectExecution:true});
    assert.ok(row,a.route);assert.equal(row.mime,a.mime);
    assert.deepEqual(fs.readFileSync(row.path),Buffer.from(a.content,'base64'),a.route);
    if(row.capability==='base')assert.ok(registry.resolve(a.route));
    else assert.equal(registry.resolve(a.route),undefined);
    if(row.capability==='projectExecution')assert.equal(registry.resolve(a.route,{phase2:true}),undefined);
  }
  assert.equal(registry.resolve('/api/auth/login',{phase2:true,projectExecution:true}),undefined);
});
test('actual loopback web fixture serves identical shared root and base resources',async()=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-route-http-'));
  const svc=createDice({database:path.join(dir,'fixture.sqlite'),mode:'fixture',uiVersion:'v024',attendanceFixture:{}});
  try{
    const base=await svc.start(),bundle=buildBundle();
    const registry=loadDesktopUiRoutes();
    for(const asset of bundle.assets){
      const entry=registry.resolve(asset.route,{phase2:true,projectExecution:true});
      const res=await fetch(base+asset.route);
      if(entry.capability==='base'){
        assert.equal(res.status,200,asset.route);
        assert.equal(res.headers.get('content-type'),asset.mime,asset.route);
        assert.equal(hash(Buffer.from(await res.arrayBuffer())),asset.sha256,asset.route);
      }else{assert.equal(res.status,404,asset.route);await res.arrayBuffer()}
    }
    const workplace=await fetch(base+'/workplace/app.js');
    assert.equal(workplace.status,200);
    assert.equal(hash(Buffer.from(await workplace.arrayBuffer())),bundle.assets.find(a=>a.route==='/workplace/app.js').sha256);
    const icon=bundle.assets.find(a=>a.route==='/ui/v018/dice-icon.svg');
    const response=await fetch(base+icon.aliases[0]);assert.equal(response.status,200);
    assert.equal(hash(Buffer.from(await response.arrayBuffer())),icon.sha256);
    const unavailable=await fetch(base+'/ui/v018/livekit-client.umd.js');assert.equal(unavailable.status,401);await unavailable.arrayBuffer();
  }finally{await svc.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('standard cache serves versioned shell and exact PDF vendor assets by canonical and hash routes',async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-pdf-cache-http-'));
 const svc=createDice({database:path.join(dir,'fixture.sqlite'),mode:'fixture',uiVersion:'v018',standardWebCache:true});
 try{
  const base=await svc.start(),bundle=buildBundle(),release=createWebUiRelease(loadDesktopUiRoutes());
  const html=await fetch(base+'/').then(r=>r.text());
  assert.match(html,new RegExp('name="dice-ui-build" content="'+release.build+'"'));
  const vendor=bundle.assets.filter(a=>['/ui/v018/vendor/pdfjs-6.5.438/build/pdf.min.mjs','/ui/v018/vendor/pdfjs-6.5.438/build/pdf.worker.min.mjs'].includes(a.route));
  assert.equal(vendor.length,2);
  for(const a of vendor){
   const ordinary=await fetch(base+a.route),versioned=await fetch(base+a.route+'?sha256='+a.sha256),expected=Buffer.from(a.content,'base64');
   for(const response of [ordinary,versioned]){assert.equal(response.status,200,a.route);assert.equal(response.headers.get('content-type'),a.mime);assert.deepEqual(Buffer.from(await response.arrayBuffer()),expected,a.route)}
   assert.ok(html.includes(a.route+'?sha256='+a.sha256),a.route+' missing from versioned import map');
  }
 }finally{await svc.close();fs.rmSync(dir,{recursive:true,force:true})}
});
test('one catalog registration and web markup change include a synthetic new menu in next bundle',()=>{
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'dice-shared-route-'));
  try {
    const web=path.join(temp,'apps/web');fs.mkdirSync(web,{recursive:true});
    const actual=loadDesktopUiRoutes();
    const source=JSON.parse(fs.readFileSync(new URL('../apps/web/desktop-ui-routes.json',import.meta.url),'utf8'));
    for(const row of actual.routes){
      const dest=path.join(web,row.source);fs.mkdirSync(path.dirname(dest),{recursive:true});fs.copyFileSync(row.path,dest);
    }
    fs.writeFileSync(path.join(temp,'package.json'),JSON.stringify({version:'0.10.1'}));
    const catalog=path.join(web,'desktop-ui-routes.json');
    fs.writeFileSync(catalog,JSON.stringify(source));
    const before=buildBundle(temp);
    const root=path.join(web,'index-v018.html');
    fs.writeFileSync(root,fs.readFileSync(root,'utf8').replace('<button id="nav-calendar"','<button id="nav-attendance-fixture">Attendance fixture</button><button id="nav-calendar"'));
    const route='/ui/v018/attendance-fixture.js',relative='v018/attendance-fixture.js';
    fs.writeFileSync(path.join(web,relative),'export const attendanceFixture = true;');
    source.routes.push({route,source:relative,mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'});
    fs.writeFileSync(catalog,JSON.stringify(source));
    const next=buildBundle(temp),registry=loadDesktopUiRoutes(temp);
    assert.equal(next.assets.length,before.assets.length+1);
    assert.equal(registry.resolve(route).source,relative);
    assert.ok(Buffer.from(next.assets.find(a=>a.route==='/').content,'base64').includes('nav-attendance-fixture'));
    assert.equal(hash(fs.readFileSync(registry.resolve(route).path)),next.assets.find(a=>a.route===route).sha256);
    assert.equal(next.assets.filter(a=>before.assets.find(b=>b.route===a.route)?.sha256!==a.sha256).length,2);
    source.routes.at(-1).source='../secrets.js';fs.writeFileSync(catalog,JSON.stringify(source));
    assert.throws(()=>buildBundle(temp),/Invalid shared route source or capability/);
  }finally{fs.rmSync(temp,{recursive:true,force:true})}
});

test('literal desktop UI imports and styles have reviewed delivery paths',()=>{
  const bundle=buildBundle();
  const paths=new Set(bundle.assets.flatMap(x=>[x.route,...x.aliases]));
  const omitted=new Set(['/ui/v018/livekit-client.umd.js']);
  for(const a of bundle.assets.filter(x=>x.route.endsWith('.js'))){
    const text=Buffer.from(a.content,'base64').toString('utf8');
    for(const match of text.matchAll(/['"](\/ui\/(?:v018|phase2)\/[a-z0-9/.-]+\.[a-z0-9]+)['"]/g))
      assert.ok(paths.has(match[1])||omitted.has(match[1]),a.route+': '+match[1]);
    for(const match of text.matchAll(/\b(?:import\s*\(\s*|from\s*)['"](\.\/[a-z0-9/.-]+\.js)['"]/g)){
      const route=new URL(match[1],'https://fixture.invalid'+a.route).pathname;
      assert.ok(paths.has(route)||omitted.has(route),a.route+': '+route);
    }
  }
});
