// Focused headless Chromium verification for staffing & timesheet sticky row-header geometry:
// 1. Real mountExecutionWorkspace shell at 1920x847, 720x800, 660x800, 520x600.
// 2. After scrolling to right edge and calling scrollIntoView({inline:'nearest'}), sticky Ada/phase header
//    must not overlap or intercept clicks on first/second reservation cells or first timesheet day cell.
// 3. Compact 520x600 card layout must have zero horizontal overflow inside .rea-grid-wrap and page root.
import assert from 'node:assert/strict';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const out = process.argv[2] ?? new URL('../../uiqa-followup-20261213/host-sticky-geometry-browser/', import.meta.url).pathname;
await mkdir(out, {recursive: true});

const browser = await chromium.launch({headless: true, executablePath: process.env.DICE_CHROME_PATH});
try {
 const errors = [], observations = [];
 const page = await browser.newPage({viewport: {width: 1920, height: 847}, locale: 'en-US', serviceWorkers: 'block'});
 page.setDefaultTimeout(6000);
 page.on('pageerror', e => errors.push(e.message));
 await page.route('**/*', async route => {
  const u = new URL(route.request().url());
  if (u.origin !== 'http://127.0.0.1') return route.abort();
  if (u.pathname === '/') return route.fulfill({contentType: 'text/html', body: '<!doctype html><meta charset=utf-8><link rel="stylesheet" href="/workspace.css"><style>:root{--surface:#fff;--ink:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{height:100vh}</style><main></main>'});
  if (u.pathname === '/workspace.css') return route.fulfill({contentType: 'text/css', body: await readFile(new URL('../apps/web/project-execution/workspace.css', import.meta.url), 'utf8')});
  if (!/^\/[a-z-]+\.js$/.test(u.pathname)) return route.abort();
  return route.fulfill({contentType: 'text/javascript', body: await readFile(new URL('../apps/web/project-execution' + u.pathname, import.meta.url))});
 });

 for (const [width, height] of [[1920, 847], [720, 800], [660, 800], [520, 600]]) {
  await page.setViewportSize({width, height});
  await page.goto('http://127.0.0.1/');
  await page.evaluate(async () => {
   const {mountExecutionWorkspace} = await import('/workspace.js');
   const project = {id: 'p1', code: 'STF-1', name: 'Staffing Fixture', role: 'manager', archived_at: null};
   const phase = {id: 'ph1', project_id: 'p1', name: 'Design', state: 'active', forecast_start: '2026-12-01', forecast_finish: '2027-01-31', revision: 1};
   const allocs = [{id: 'a1', project_id: 'p1', phase_id: 'ph1', person_id: 'u1', work_date: '2026-12-08', kind: 'allocation', state: 'planned', minutes: 180, revision: 1}];
   const actuals = [{id: 'w1', project_id: 'p1', phase_id: 'ph1', person_id: 'u1', work_date: '2026-12-08', kind: 'actual', state: 'draft', minutes: 90, note: '', revision: 1, activity: 'Modeling', work_category: 'project', activity_billable: true}];
   const api = async (method, url) => {
    if (method !== 'GET') throw Error('Unexpected write');
    if (url === '/api/projects') return {projects: [project]};
    if (url === '/api/projects/registration') return {can_create: true};
    if (url.includes('/weekly-staffing')) return {project_id: 'p1', scope: 'active_project_members', start_date: new URL('http://x' + url).searchParams.get('startDate'), items: [{person_id: 'u1', days: Array.from({length: 7}, () => ({available_minutes: 480}))}]};
    if (url.includes('/phases/order')) return {phase_ids: ['ph1']};
    if (url.includes('/phases')) return {items: [phase], next_cursor: null};
    if (url.includes('/work-records')) return {items: [...allocs, ...actuals], next_cursor: null};
    if (url.includes('/people')) return {items: [{id: 'u1', name: 'Ada'}]};
    if (url.includes('/intake')) return {intake: {billable: true}};
    if (url.endsWith('/baselines/preview')) return {snapshot: {phases: [phase], nodes: []}};
    return {items: []};
   };
   mountExecutionWorkspace(document.querySelector('main'), {api, actorId: 'u1', localDate: '2026-12-08', guidedWorkspace: true, enableManagement: true, enableMaster: false, enableIntake: true});
  });

  // Navigate to Staff -> project card -> expand Design
  await page.locator('.mono-area-rail button').filter({hasText: /Staff/i}).click();
  await page.locator('.mono-staff-project-card').first().click();
  await page.locator('.rea-reservations .rea-link').first().click();
  const cell0 = page.locator('.rea-reservation-cell').nth(0);
  await cell0.waitFor();

  // Scroll right to the end, then scroll cell0 back via inline:'nearest' and verify zero overlap + real click
  const staffGeom = await page.evaluate(() => {
   const wrap = document.querySelector('.rea-grid-wrap.rea-reservations');
   const th = wrap.querySelector('tbody tr:nth-child(2) th');
   const c0 = wrap.querySelectorAll('.rea-reservation-cell')[0];
   wrap.scrollLeft = wrap.scrollWidth;
   c0.scrollIntoView({block: 'nearest', inline: 'nearest'});
   const rTh = th.getBoundingClientRect(), rC = c0.getBoundingClientRect();
   const hit = document.elementFromPoint(rC.left + rC.width / 2, rC.top + rC.height / 2);
   const xOv = Math.max(0, Math.min(rTh.right, rC.right) - Math.max(rTh.left, rC.left));
   const yOv = Math.max(0, Math.min(rTh.bottom, rC.bottom) - Math.max(rTh.top, rC.top));
   return {
    wrapClientW: wrap.clientWidth,
    wrapScrollW: wrap.scrollWidth,
    wrapScrollL: Math.round(wrap.scrollLeft),
    thPos: getComputedStyle(th).position,
    overlap2D: xOv > 0 && yOv > 0 ? {x: Math.round(xOv), y: Math.round(yOv)} : null,
    hitIsCell: Boolean(hit && c0.contains(hit)),
    pageOverflow: document.documentElement.scrollWidth > window.innerWidth
   };
  });
  assert.equal(staffGeom.overlap2D, null, `${width}x${height} staffing cell0 must not overlap sticky th`);
  assert.equal(staffGeom.hitIsCell, true, `${width}x${height} staffing cell0 center hit must resolve inside cell`);
  assert.equal(staffGeom.pageOverflow, false, `${width}x${height} staffing must not overflow page horizontally`);
  if (width <= 600) {
   assert.ok(staffGeom.wrapScrollW <= staffGeom.wrapClientW, `${width}x${height} compact staffing card must not overflow wrapper horizontally`);
  }
  await cell0.click();
  await page.locator('.rea-record-dialog[open]').waitFor();
  await page.locator('.rea-record-dialog[open]').getByRole('button', {name: 'Close', exact: true}).click();
  await page.locator('.rea-record-dialog[open]').waitFor({state: 'detached'});
  assert.equal(await cell0.evaluate(e => e === document.activeElement), true, `${width}x${height} Close must restore focus to cell0`);

  // Navigate to Time and verify first timesheet day cell after horizontal scroll
  await page.locator('.mono-area-rail button').filter({hasText: /Time/i}).click();
  const timeCell0 = page.locator('.rea-timesheet .rea-hour-cell').first();
  await timeCell0.waitFor();
  const timeGeom = await page.evaluate(() => {
   const wrap = document.querySelector('.rea-grid-wrap.rea-timesheet');
   const th = wrap.querySelector('tbody tr:first-child th');
   const c0 = wrap.querySelector('.rea-hour-cell');
   wrap.scrollLeft = wrap.scrollWidth;
   c0.scrollIntoView({block: 'nearest', inline: 'nearest'});
   const rTh = th.getBoundingClientRect(), rC = c0.getBoundingClientRect();
   const hit = document.elementFromPoint(rC.left + rC.width / 2, rC.top + rC.height / 2);
   const xOv = Math.max(0, Math.min(rTh.right, rC.right) - Math.max(rTh.left, rC.left));
   const yOv = Math.max(0, Math.min(rTh.bottom, rC.bottom) - Math.max(rTh.top, rC.top));
   return {
    wrapClientW: wrap.clientWidth,
    wrapScrollW: wrap.scrollWidth,
    thPos: getComputedStyle(th).position,
    overlap2D: xOv > 0 && yOv > 0 ? {x: Math.round(xOv), y: Math.round(yOv)} : null,
    hitIsCell: Boolean(hit && c0.contains(hit)),
    pageOverflow: document.documentElement.scrollWidth > window.innerWidth
   };
  });
  assert.equal(timeGeom.overlap2D, null, `${width}x${height} timesheet cell0 must not overlap sticky th`);
  assert.equal(timeGeom.hitIsCell, true, `${width}x${height} timesheet cell0 center hit must resolve inside cell`);
  if (width <= 600) {
   assert.ok(timeGeom.wrapScrollW <= timeGeom.wrapClientW, `${width}x${height} compact timesheet card must not overflow wrapper horizontally`);
  }
  await timeCell0.click();
  await page.locator('.rea-record-dialog[open]').waitFor();
  await page.locator('.rea-record-dialog[open]').getByRole('button', {name: 'Cancel', exact: true}).click();
  await page.locator('.rea-record-dialog[open]').waitFor({state: 'detached'});
  assert.equal(await timeCell0.evaluate(e => e === document.activeElement), true, `${width}x${height} Cancel must restore focus to timeCell0`);

  observations.push({viewport: `${width}x${height}`, staffGeom, timeGeom});
 }

 assert.deepEqual(errors, []);
 await writeFile(join(out, 'observations.json'), JSON.stringify({version: browser.version(), observations, errors}, null, 2) + '\n');
 console.log('PASS STAFFING_STICKY_GEOMETRY_BROWSER', observations.length, 'viewports');
} finally {
 await browser.close();
}
