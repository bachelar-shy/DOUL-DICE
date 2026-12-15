import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {buildBundle,routeMime,validAlias} from '../tools/build-windows-ui-bundle.mjs';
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
    assert.match(x.route,/^\/(?:$|ui\/(?:v018|phase2)\/)/);
    assert.ok(!x.route.includes('..'));
  }
  const root=a.assets.find(x=>x.route==='/');
  assert.deepEqual(Buffer.from(root.content,'base64'),fs.readFileSync(new URL('../apps/web/index-v018.html',import.meta.url)));
});
test('main UI and dynamically loaded phase 2 module routes exist',()=>{
  const routes=new Set(buildBundle().assets.map(x=>x.route));
  for(const route of ['/ui/v018/core.js','/ui/v018/tasks-ui.js','/ui/v018/meeting-ui.js','/ui/v018/feedback-ui.js','/ui/phase2/calendar/calendar-ui.js','/ui/phase2/mail/mail-ui.js','/ui/phase2/project-execution/workspace.js','/ui/phase2/project-execution/monograph-shell.js']) assert.ok(routes.has(route),route);
  for(const route of ['/api/info','/api/auth/login','/admin','/ui/v018/livekit-client.umd.js']) assert.ok(!routes.has(route),route);
});

test('strict static grammar and exact signed query aliases',()=>{
  for(const route of ['/ui/v018/CORE.js','/ui/v018/nested/core.js','/ui/v018/core.js\n','/ui/phase2/a/b/c.js','/api/info','/ui/v018/%63ore.js','/ui/v018/core.js?x=1','/ui/v018/../core.js']) assert.equal(routeMime(route),undefined,route);
  assert.equal(routeMime('/ui/phase2/calendar/calendar.css'),'text/css; charset=utf-8');
  assert.ok(validAlias('/ui/v018/dice-icon.svg','/ui/v018/dice-icon.svg?v=2'));
  for(const alias of ['/api/info?v=1','/ui/v018/dice-icon.svg?v=1&x=2','/ui/v018/dice-icon.svg?v=1\n']) assert.equal(validAlias('/ui/v018/dice-icon.svg',alias),false);
});
test('reviewed route inventory refuses unreviewed server drift',()=>{
  const root=fs.mkdtempSync(path.join(os.tmpdir(),'dice-route-contract-'));
  try {
    fs.mkdirSync(path.join(root,'apps/web'),{recursive:true});
    fs.mkdirSync(path.join(root,'services'),{recursive:true});
    fs.mkdirSync(path.join(root,'apps/desktop/windows-hybrid-fixture'),{recursive:true});
    fs.writeFileSync(path.join(root,'services/server.mjs'),'unreviewed fixture');
    fs.copyFileSync(new URL('../apps/desktop/windows-hybrid-fixture/desktop-ui-routes.json',import.meta.url),path.join(root,'apps/desktop/windows-hybrid-fixture/desktop-ui-routes.json'));
    assert.throws(()=>buildBundle(root),/inventory drift/);
  }finally{fs.rmSync(root,{recursive:true,force:true})}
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
