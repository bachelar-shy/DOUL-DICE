import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {loadDesktopUiRoutes} from '../services/desktop-ui-routes.mjs';
import {createWebUiRelease,openConfiguredWebUiCache} from '../services/web-ui-cache.mjs';
import {checkRollout} from '../tools/check-web-ui-rollout.mjs';

function fixture(t){
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'dice-rollout-plan-'));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 function build(v){
  const src='release-'+v,web=path.join(dir,src,'apps/web');
  fs.mkdirSync(path.join(web,'v018'),{recursive:true});
  const routes=[
   {route:'/',source:'index-v018.html',mime:'text/html; charset=utf-8',aliases:[],capability:'base'},
   {route:'/ui/v018/probe.js',source:'v018/probe.js',mime:'text/javascript; charset=utf-8',aliases:[],capability:'base'}
  ];
  fs.writeFileSync(path.join(web,'desktop-ui-routes.json'),JSON.stringify({schema:2,routes,excluded:[]}));
  fs.writeFileSync(path.join(web,'index-v018.html'),'<!doctype html><html><head><meta charset="utf-8"><script src="/ui/v018/probe.js"></script></head></html>');
  fs.writeFileSync(path.join(web,'v018/probe.js'),'window.release='+v+';');
  const artifact=createWebUiRelease(loadDesktopUiRoutes(path.join(dir,src)));
  const file=artifact.build+'.json';fs.writeFileSync(path.join(dir,file),JSON.stringify(artifact));
  return {generation:v,build:artifact.build,artifact:file};
 }
 const previous=build(1),current=build(2),candidate=build(3);
 const nodes=['node-a','node-b'].map(id=>{
  const folder=path.join(dir,id);fs.mkdirSync(folder);
  for(const r of [previous,current,candidate])fs.copyFileSync(path.join(dir,r.artifact),path.join(folder,r.build+'.json'));
  return {id,currentSource:'release-2',candidateSource:'release-3',artifactDirectory:id};
 });
 return {dir,plan:{schema:1,current,candidate,retained:[previous],nodes}};
}
test('offline preflight confirms both staged sources, both nodes and retained versions',t=>{
 const {dir,plan}=fixture(t),r=checkRollout(plan,dir);
 assert.equal(r.status,'STATIC_PREFLIGHT_PASS');assert.equal(r.nodes.length,4);
 assert.ok(r.nodes.every(n=>n.retained.length===2));assert.equal(r.remaining.length,4);
});
test('preflight rejects missing artifact, wrong approved digest and generation rollback',t=>{
 const {dir,plan}=fixture(t);
 for(const edit of [
  p=>p.nodes[0].artifactDirectory='missing-dir',
  p=>p.candidate.generation=p.current.generation,
  p=>p.retained[0].generation=p.current.generation,
  p=>p.candidate.artifact=p.current.artifact,
  p=>p.nodes[1].candidateSource=p.nodes[1].currentSource,
  p=>p.nodes[1].id=p.nodes[0].id,
  p=>p.nodes[0].currentSource='../outside',
  p=>p.current.artifact='missing.json'
 ]){
  const bad=structuredClone(plan);edit(bad);assert.throws(()=>checkRollout(bad,dir));
 }
});
test('preflight rejects changed staged content even if all declared artifacts match',t=>{
 const {dir,plan}=fixture(t);
 fs.writeFileSync(path.join(dir,'release-3/apps/web/v018/probe.js'),'window.release=999;');
 assert.throws(()=>checkRollout(plan,dir),/Staged source differs/);
});

test('preflight checks every actual staged node artifact, not only a manifest declaration',t=>{
 const {dir,plan}=fixture(t);
 const candidate=path.join(dir,'node-b',plan.candidate.build+'.json');
 fs.renameSync(candidate,candidate+'.missing');
 assert.throws(()=>checkRollout(plan,dir));
 fs.copyFileSync(path.join(dir,plan.current.artifact),candidate);
 assert.throws(()=>checkRollout(plan,dir),/Node artifact does not match/);
});

test('configured release requires exact current source and explicitly prepublished private artifacts',t=>{
 const {dir,plan}=fixture(t),base=fs.realpathSync(dir),artifactDirectory=path.join(base,'node-a');
 fs.chmodSync(artifactDirectory,0o700);
 for(const r of [plan.current,plan.candidate,...plan.retained])fs.chmodSync(path.join(artifactDirectory,r.build+'.json'),0o600);
 const registry=loadDesktopUiRoutes(path.join(dir,'release-3'));
 const config={schema:1,generation:3,activeBuild:plan.candidate.build,artifactDirectory,retainedBuilds:[plan.current.build,plan.retained[0].build]};
 const cache=openConfiguredWebUiCache(registry,config,{serverVersion:'0.9.10'});
 assert.equal(cache.build,plan.candidate.build);
 assert.equal(cache.generation,3);
 assert.ok(cache.html().toString().includes('dice-ui-generation" content="3"'));
 for(const modify of [
  c=>c.schema=2,c=>c.generation=0,c=>c.activeBuild=plan.current.build,
  c=>c.activeBuild='../outside',c=>c.artifactDirectory='relative',
  c=>c.retainedBuilds.push(c.activeBuild),c=>c.retainedBuilds.push(c.retainedBuilds[0]),
  c=>c.retainedBuilds=['0'.repeat(64)],c=>c.unexpected=true
 ]){
  const invalid=structuredClone(config);modify(invalid);
  assert.throws(()=>openConfiguredWebUiCache(registry,invalid));
 }
 const active=path.join(artifactDirectory,config.activeBuild+'.json');
 fs.chmodSync(active,0o644);
 assert.throws(()=>openConfiguredWebUiCache(registry,config),/Private, owned/);
 fs.chmodSync(active,0o600);
 fs.chmodSync(artifactDirectory,0o755);
 assert.throws(()=>openConfiguredWebUiCache(registry,config),/Private, owned/);
 fs.chmodSync(artifactDirectory,0o700);
 const link=path.join(base,'linked-artifacts');fs.symlinkSync(artifactDirectory,link);
 assert.throws(()=>openConfiguredWebUiCache(registry,{...config,artifactDirectory:link}),/Private, owned/);
 fs.renameSync(active,active+'.original');fs.symlinkSync(active+'.original',active);
 assert.throws(()=>openConfiguredWebUiCache(registry,config),/Private, owned/);
 fs.unlinkSync(active);fs.renameSync(active+'.original',active);
 fs.writeFileSync(active,fs.readFileSync(path.join(artifactDirectory,plan.current.build+'.json')));
 assert.throws(()=>openConfiguredWebUiCache(registry,config),/identity mismatch/);
});

test('initial rollout pins unversioned legacy resources and never substitutes new bytes',async t=>{
 const {dir,plan}=fixture(t),artifactDirectory=path.join(fs.realpathSync(dir),'node-a');
 fs.chmodSync(artifactDirectory,0o700);
 for(const r of [plan.current,plan.candidate,...plan.retained])fs.chmodSync(path.join(artifactDirectory,r.build+'.json'),0o600);
 const config={schema:1,generation:3,activeBuild:plan.candidate.build,artifactDirectory,retainedBuilds:[plan.current.build],legacyBuild:plan.current.build};
 const registry=loadDesktopUiRoutes(path.join(dir,'release-3'));
 const cache=openConfiguredWebUiCache(registry,config);
 assert.equal(cache.legacyBuild,plan.current.build);
 const http=await import('node:http');
 const server=http.createServer((req,res)=>{if(!cache.serve(req,res,new URL(req.url,'http://127.0.0.1')))res.writeHead(404).end()});
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>server.close(resolve)));
 const origin='http://127.0.0.1:'+server.address().port,route='/ui/v018/probe.js';
 for(const q of ['', '?v=legacy']){
  const r=await fetch(origin+route+q);assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');assert.equal(await r.text(),'window.release=2;');
 }
 const old=JSON.parse(fs.readFileSync(path.join(artifactDirectory,config.legacyBuild+'.json'))).assets[0].sha256;
 for(const [hash,v] of [[old,2],[cache.digest(route),3]]){
  const r=await fetch(origin+route+'?sha256='+hash);assert.equal(r.status,200);assert.equal(await r.text(),'window.release='+v+';');
 }
 assert.throws(()=>openConfiguredWebUiCache(registry,{...config,retainedBuilds:[]}),/Invalid configured web release/);
 assert.throws(()=>openConfiguredWebUiCache(registry,{...config,legacyBuild:'0'.repeat(64)}),/Invalid configured web release/);
});
