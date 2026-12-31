import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { chromium } from 'playwright';
import { loadDesktopUiRoutes } from '../services/desktop-ui-routes.mjs';
import { createWebUiCache, createWebUiRelease } from '../services/web-ui-cache.mjs';

const origin = 'http://127.0.0.1:19973';
const temp = await mkdtemp(join(tmpdir(), 'dice-attendance-release-browser-'));
const browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
let context;
try {
  const registry = loadDesktopUiRoutes();
  const app = registry.resolve('/workplace/app.js');
  const oldApp = join(temp, 'app-old.js');
  await writeFile(oldApp, Buffer.concat([await readFile(app.path), Buffer.from('\n// browser rollback marker: release-old\n')]));
  const oldRegistry = { ...registry, routes: registry.routes.map(route =>
    route.route === '/workplace/app.js' ? { ...route, path: oldApp } : route) };
  const changedApp = join(temp, 'app-new.js');
  await writeFile(changedApp, Buffer.concat([await readFile(app.path), Buffer.from('\n// browser rollback marker: release-new\n')]));
  const nextRegistry = { ...registry, routes: registry.routes.map(route =>
    route.route === '/workplace/app.js' ? { ...route, path: changedApp } : route) };
  const oldRelease = createWebUiRelease(oldRegistry);
  const newRelease = createWebUiRelease(nextRegistry);
  const releaseCache = release => new Map(release.assets.map(asset => [asset.route, asset]));
  const oldCache = createWebUiCache(oldRegistry, oldRelease, { generation: 6 });
  const newCache = createWebUiCache(nextRegistry, newRelease, { retained: [oldRelease], generation: 7 });
  const rollbackCache = createWebUiCache(oldRegistry, oldRelease, { retained: [newRelease], generation: 8 });
  let active = oldCache;
  let offline = false;

  async function harness(page, release) {
    const assets = releaseCache(release);
    const worker = assets.get('/workplace/worker.js');
    const appAsset = assets.get('/workplace/app.js');
    await page.goto(origin + '/workplace/harness?worker=' + worker.sha256 + '&app=' + appAsset.sha256);
    await page.locator('body').waitFor();
    await page.waitForFunction(() => document.body.dataset.releaseLoaded === 'true');
    assert.match(await page.locator('body').innerText(), release === oldRelease ? /release-old/ : /release-new/);
  }

  context = await browser.newContext({ serviceWorkers: 'allow' });
  await context.route(origin + '/**', async route => {
    const url = new URL(route.request().url());
    if (offline && url.pathname !== '/workplace/harness') return route.abort('internetdisconnected');
    if (url.pathname === '/workplace/harness') {
      const worker = url.searchParams.get('worker');
      const appHash = url.searchParams.get('app');
      return route.fulfill({ contentType: 'text/html', body: `<!doctype html><body><script>
        (async()=>{ await navigator.serviceWorker.register('/workplace/worker.js?sha256=${worker}',{scope:'/workplace'});
          await navigator.serviceWorker.ready;
          const response=await fetch('/workplace/app.js?sha256=${appHash}');
          document.body.textContent=await response.text(); document.body.dataset.releaseLoaded='true'; })();
      </script></body>` });
    }
    const routePath = url.pathname === '/workplace' || url.pathname === '/workplace/' ? '/workplace/index.html' : url.pathname;
    const result = { status: 0, headers: {}, body: Buffer.alloc(0),
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { this.body = Buffer.from(body ?? []); } };
    if (!active.serve({ method: route.request().method(), headers: await route.request().allHeaders() }, result,
      new URL(routePath + url.search, origin), {})) return route.fulfill({ status: 404 });
    return route.fulfill({ status: result.status, headers: result.headers, body: result.body });
  });

  let page = await context.newPage();
  await harness(page, oldRelease);
  await page.close(); // permit the next worker generation to activate

  active = newCache;
  page = await context.newPage();
  await harness(page, newRelease);
  await page.waitForFunction(async () => (await caches.keys()).filter(key => key.startsWith('dice-attendance-bundle-')).length >= 2);
  const cacheNamesAfterForward = await page.evaluate(() => caches.keys());
  assert.ok(cacheNamesAfterForward.some(name => name.startsWith('dice-attendance-bundle-')));

  // Server rollback serves the old content-addressed app while the new worker
  // controls the page. That worker must read the matching old generation cache.
  active = rollbackCache;
  const oldAppHash = releaseCache(oldRelease).get('/workplace/app.js').sha256;
  const onlineOld = await page.evaluate(async hash => (await fetch('/workplace/app.js?sha256=' + hash)).text(), oldAppHash);
  assert.match(onlineOld, /release-old/);
  offline = true;
  const offlineOld = await page.evaluate(async hash => (await fetch('/workplace/app.js?sha256=' + hash)).text(), oldAppHash);
  assert.match(offlineOld, /release-old/, 'offline rollback serves the prior exact content-addressed asset');
  console.log('PASS attendance service worker forward upgrade and offline rollback');
} finally {
  await context?.close();
  await browser.close();
  await rm(temp, { recursive: true, force: true });
}
