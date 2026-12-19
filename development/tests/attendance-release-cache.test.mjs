import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadDesktopUiRoutes } from '../services/desktop-ui-routes.mjs';
import { createWebUiCache, createWebUiRelease } from '../services/web-ui-cache.mjs';

function response() {
  return {
    status: 0,
    headers: {},
    body: Buffer.alloc(0),
    writeHead(status, headers) { this.status = status; this.headers = headers; },
    end(body) { this.body = Buffer.from(body ?? []); }
  };
}

function request(cache, route) {
  const res = response();
  const url = new URL(route, 'https://fixture.invalid');
  const served = cache.serve({ method: 'GET', headers: {} }, res, url, {});
  assert.equal(served, true);
  return res;
}

test('attendance client assets change release identity, fingerprint references, and survive forward/rollback caches', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'dice-attendance-release-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const registry = loadDesktopUiRoutes();
  const app = registry.resolve('/workplace/app.js');
  const original = await readFile(app.path);
  const changedPath = join(directory, 'app.js');
  await writeFile(changedPath, Buffer.concat([original, Buffer.from('\n// synthetic release change\n')]));
  const oldRegistry = { ...registry, routes: registry.routes.map(route =>
    route.route === '/workplace/app.js' ? { ...route, path: changedPath } : route) };
  const oldRelease = createWebUiRelease(registry);
  const newRelease = createWebUiRelease(oldRegistry);
  assert.notEqual(oldRelease.build, newRelease.build);

  const oldApp = oldRelease.assets.find(asset => asset.route === '/workplace/app.js');
  const newApp = newRelease.assets.find(asset => asset.route === '/workplace/app.js');
  assert.notEqual(oldApp.sha256, newApp.sha256);
  const oldWorker = oldRelease.assets.find(asset => asset.route === '/workplace/worker.js');
  const newWorker = newRelease.assets.find(asset => asset.route === '/workplace/worker.js');
  assert.notEqual(oldWorker.sha256, newWorker.sha256, 'the worker is generation-specific even for an app-only change');
  assert.notEqual(
    Buffer.from(oldWorker.content, 'base64').toString().match(/const releaseId = '([a-f0-9]{64})'/)?.[1],
    Buffer.from(newWorker.content, 'base64').toString().match(/const releaseId = '([a-f0-9]{64})'/)?.[1]
  );
  const oldEntry = oldRelease.assets.find(asset => asset.route === '/workplace/index.html');
  const entryText = Buffer.from(oldEntry.content, 'base64').toString();
  assert.ok(entryText.includes('/workplace/app.js?sha256=' + oldApp.sha256));
  for (const name of ['strings.js', 'queue.js', 'styles.css', 'worker.js']) {
    assert.ok(oldRelease.assets.some(asset => asset.route === '/workplace/' + name));
  }

  const forward = createWebUiCache(oldRegistry, { retained: [oldRelease], generation: 7 });
  const oldResponse = request(forward, '/workplace/app.js?sha256=' + oldApp.sha256);
  assert.equal(oldResponse.status, 200);
  assert.equal(oldResponse.body.toString(), Buffer.from(oldApp.content, 'base64').toString());
  assert.match(oldResponse.headers['Cache-Control'], /immutable/);

  const rollback = createWebUiCache(registry, { retained: [newRelease], generation: 8 });
  const rollbackResponse = request(rollback, '/workplace/app.js?sha256=' + oldApp.sha256);
  assert.equal(rollbackResponse.status, 200);
  assert.equal(rollbackResponse.body.toString(), Buffer.from(oldApp.content, 'base64').toString());
});
