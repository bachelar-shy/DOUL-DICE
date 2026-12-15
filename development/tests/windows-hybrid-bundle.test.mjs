import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {buildBundle} from '../tools/build-windows-ui-bundle.mjs';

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
