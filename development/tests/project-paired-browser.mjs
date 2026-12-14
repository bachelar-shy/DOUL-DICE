import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {dirname, join, resolve} from 'node:path';
import {chromium} from 'playwright';
import {projectPairedFixture} from './project-paired-fixture.mjs';

const plan = JSON.parse(await readFile(new URL('../../paired/replay-plan.json', import.meta.url)));
const root = process.env.DICE_REPLAY_EVIDENCE_ROOT ?? plan.evidenceRoot;
const sourceIntegrity = {};
for (const [id, source] of Object.entries(plan.sources)) {
  const bytes = await readFile(join(root, source.path));
  const actual = createHash('sha256').update(bytes).digest('hex');
  assert.equal(actual, source.sha256, source.path);
  sourceIntegrity[id] = actual;
}
const emptyWeekAX = JSON.parse(await readFile(join(root, plan.sources.emptyTimeAX.path)));
const emptyWeekSpec = plan.cases.emptyWeek;
const {axWebArea, dayZeroNodeIndices, totalNodeIndex} = emptyWeekSpec.sourceMeasurement;
assert.deepEqual(emptyWeekAX.nodes[0].frame, axWebArea);
assert.deepEqual(dayZeroNodeIndices.map(index => Number(emptyWeekAX.nodes[index].label) * 60), emptyWeekSpec.expected.dayMinutes);
assert.equal(Number(emptyWeekAX.nodes[totalNodeIndex].label) * 60, emptyWeekSpec.expected.weekMinutes);
if (process.argv[2] === '--verify-sources') {
  console.log('Verified archived source hashes:', Object.keys(sourceIntegrity).length);
  process.exit(0);
}

const out = resolve(process.argv[2] ?? 'paired/results.json');
const results = {
  base: plan.base, command: process.env.DICE_REPLAY_SINGLE_PROCESS === '1' ? plan.workerCommand : plan.command,
  sourceIntegrity, conditions: plan.conditions,
  runtime: {node: process.version, platform: process.platform, arch: process.arch,
    singleProcess: process.env.DICE_REPLAY_SINGLE_PROCESS === '1'},
  cases: {}, pageErrors: [],
};
const {cases} = results;
const ledger = JSON.parse(await readFile(join(root, plan.priorLedger)));
const selected = new Set(Object.values(plan.cases).map(c => c.criterion));
results.openCriteria = ledger.filter(c => !selected.has(c.id)).map(c => ({
  criterion: c.id, status: 'blocked', priorDisposition: c.status,
  reason: c.remaining_condition, policyQuestionIds: c.policy_question_ids,
}));

function record(key, observed = null, runError) {
  const spec = plan.cases[key];
  const mismatches = [];
  for (const [field, expected] of Object.entries(spec.expected ?? {})) {
    if (!observed || runError) break;
    const actual = observed[field];
    const tolerance = spec.tolerances[field];
    try {
      if (tolerance === undefined) assert.deepEqual(actual, expected);
      else assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= tolerance);
    } catch {
      mismatches.push({field, expected, actual: actual ?? null, tolerance: tolerance ?? 0});
    }
  }
  const blocked = runError || spec.blockedReason;
  const status = blocked ? 'blocked' : mismatches.length ? 'difference' : 'pass';
  cases[key] = {...spec, sources: spec.sources.map(id => ({id, ...plan.sources[id]})),
    observed, mismatches, ...(runError && {runError}), status};
  console.log(status.toUpperCase(), spec.criterion, key, runError ?? '');
}

const origin = 'http://127.0.0.1';
const [width, height] = plan.conditions.viewport;
const appDir = new URL('../apps/web/project-execution/', import.meta.url);
const list = page => page.locator('.mono-project-label');
const firstProject = page => list(page).filter({hasText: '001 Fixed Fee Project'});
const search = page => page.getByRole('searchbox', {name: 'Search projects', exact: true});
const sortMode = page => page.getByLabel('Sort by', {exact: true}).inputValue()
  .then(value => value === 'az' ? 'A–Z' : value);
const nameList = page => list(page).locator('strong').allTextContents();
const axis = page => page.locator('.mono-gantt-axis');
const todayControl = page => page.locator('[data-timeline-action=today]');
const projectArea = page => page.locator('[data-mono-area=projects]');
const timeArea = page => page.locator('[data-mono-area=time]');
const staffArea = page => page.locator('[data-mono-area=staff]');
const titleDate = s => s?.slice(0, 10) ?? null;
const number = s => Number(s.replace(/USD|h|[$,%\s]/g, ''));
let browser, page, fixture;
const errors = [];
const writes = [];

async function measure(key, check) {
  try {
    record(key, await check());
  } catch (error) {
    errors.push(key);
    record(key, null, error.message.split('\n')[0]);
  }
}

async function reset(kind = 'portfolio', timelineStart) {
  fixture = projectPairedFixture(kind);
  writes.push(fixture.writes);
  await page.goto(origin + '/');
  await page.evaluate(async ({projects, timelineStart, localDate}) => {
    const host = document.querySelector('main');
    const api = async (method, url) => {
      const response = await window.replayAPI(method, url);
      if (!response.ok) throw Object.assign(Error(response.error), {status: response.status});
      return response.body;
    };
    const options = {api, actorId: 'synthetic', localDate, locale: 'en',
      guidedWorkspace: true, enableManagement: true, enableMaster: true, enableIntake: true};
    if (!timelineStart) {
      const {mountExecutionWorkspace} = await import('/workspace.js');
      mountExecutionWorkspace(host, options);
      return;
    }
    // Today's recorded starting day cannot be selected exactly with DICE's
    // 14-day arrows. Set the workflow's view state, then use its real button.
    const {createReaWorkflows} = await import('/rea-workflows.js');
    host.className = 'dice-execution execution-guided execution-monograph';
    const rail = Object.assign(document.createElement('div'), {className: 'mono-area-rail'});
    const sidebar = Object.assign(document.createElement('aside'), {className: 'execution-sidebar'});
    const main = Object.assign(document.createElement('div'), {className: 'execution-main'});
    const panel = document.createElement('section');
    main.append(document.createElement('header'), panel);
    host.append(rail, sidebar, main);
    const state = {timelineStart, timelineScale: 'day', timelineSort: 'az', portfolioView: 'gantt'};
    const workflows = createReaWorkflows({...options, state, shellNavigation: true,
      getProjects: () => projects, isValid: () => true});
    await workflows.portfolio(panel);
  }, {projects: fixture.projects, timelineStart, localDate: plan.conditions.date});
}

async function openPortfolio() {
  await reset();
  await firstProject(page).waitFor();
}

async function openFixedProject() {
  await openPortfolio();
  await firstProject(page).click();
  await page.getByRole('button', {name: 'Budget', exact: true}).waitFor();
}

async function budget() {
  await page.getByRole('button', {name: 'Budget', exact: true}).click();
  const row = page.locator('#mono-phase-schematic');
  await row.waitFor();
  return row;
}

async function snapshotTimeline() {
  return page.locator('.mono-gantt-wrap').evaluate(wrap => {
    const rect = el => el.getBoundingClientRect();
    const head = wrap.querySelector('.mono-gantt-head');
    const label = wrap.querySelector('.mono-list-header');
    const viewportRight = rect(wrap).left + wrap.clientWidth + wrap.clientLeft;
    const cells = [...wrap.querySelectorAll('.mono-date-band')];
    const visible = cell => rect(cell).left >= rect(label).right - 1 && rect(cell).right <= viewportRight + 1;
    const marker = cells.find(cell => cell.classList.contains('mono-current'));
    const markerLine = wrap.querySelector('.mono-today-line');
    return {
      top: wrap.scrollTop, left: wrap.scrollLeft, maxLeft: wrap.scrollWidth - wrap.clientWidth,
      firstDay: cells[0].title.slice(0, 10),
      firstFullDay: cells.find(visible)?.title.slice(0, 10) ?? null,
      markerDay: marker?.title.slice(0, 10) ?? null, markerVisible: Boolean(marker && visible(marker)),
      markerX: markerLine ? rect(markerLine).x : null,
      headerY: rect(head).y, listX: rect(label).x,
      axisX: rect(head.querySelector('.mono-gantt-axis')).x,
      firstRowY: rect(wrap.querySelector('.mono-project-label')).y,
    };
  });
}

async function searchReplay() {
  await openPortfolio();
  const initialCount = await list(page).count();
  const initialOrder = (await nameList(page)).slice(0, 9);
  await search(page).fill('REA_NO_MATCH_20261213');
  const miss = {
    rows: await list(page).count(), bars: await page.locator('.mono-phase-bar').count(),
    dayScale: await page.locator('.mono-gantt').getAttribute('data-scale') === 'day',
    todayControl: await todayControl(page).isVisible(), todayMarker: await axis(page).locator('.mono-current').isVisible(),
    emptyMessage: Boolean((await page.locator('.mono-project-output').innerText()).match(/no accessible projects|no matching/i)),
    rawQuery: await search(page).inputValue(),
  };
  record('emptySearch', miss);
  await search(page).press('ControlOrMeta+a');
  await search(page).press('Backspace');
  const clearCount = await list(page).count();
  await search(page).fill('001 fixed fee project');
  record('search', {initialCount, initialOrder, sort: await sortMode(page), missCount: miss.rows,
    clearCount, matchCount: await list(page).count(), matchName: (await nameList(page))[0]});
}

async function backReplay() {
  await openPortfolio();
  await search(page).fill('001 fixed fee project');
  const before = await list(page).count();
  await firstProject(page).click();
  const heading = page.locator('.execution-main > header h2');
  await heading.filter({hasText: '001 Fixed Fee Project'}).waitFor();
  const opened = await heading.innerText();
  await projectArea(page).click();
  await firstProject(page).waitFor();
  record('projectsReturn', {before, opened, returned: await list(page).count(), query: await search(page).inputValue(),
    sort: await sortMode(page), topOrder: (await nameList(page)).slice(0, 9)});

  await search(page).fill('001 fixed fee project');
  await firstProject(page).click();
  await page.getByRole('button', {name: 'Back to projects', exact: true}).click();
  await firstProject(page).waitFor();
  record('explicitBack', {query: await search(page).inputValue(), rows: await list(page).count(),
    focus: await firstProject(page).evaluate(el => document.activeElement === el),
    scrollTop: (await snapshotTimeline()).top});
}

async function scrollReplay() {
  await openPortfolio();
  const before = await snapshotTimeline();
  await page.locator('.mono-gantt-wrap').hover({position: {x: 640, y: 250}});
  await page.mouse.wheel(0, 320);
  await page.waitForFunction(() => document.querySelector('.mono-gantt-wrap').scrollTop > 0);
  const vertical = await snapshotTimeline();
  record('verticalWheel', {headerDeltaY: vertical.headerY - before.headerY, listDeltaX: vertical.listX - before.listX,
    rowsMoved: vertical.firstRowY < before.firstRowY, scrollTopDelta: vertical.top - before.top,
    firstRowDeltaY: vertical.firstRowY - before.firstRowY,
    markerDeltaX: Number.isFinite(before.markerX) && Number.isFinite(vertical.markerX)
      ? vertical.markerX - before.markerX : null});
  await page.mouse.wheel(240, 0);
  if (vertical.maxLeft > vertical.left) {
    await page.waitForFunction(left => document.querySelector('.mono-gantt-wrap').scrollLeft > left, vertical.left);
  }
  const horizontal = await snapshotTimeline();
  record('horizontalWheel', {axisLeftMovement: vertical.axisX - horizontal.axisX,
    listDeltaX: horizontal.listX - vertical.listX, maxScrollLeft: horizontal.maxLeft,
    scrollLeftDelta: horizontal.left - vertical.left,
    markerLeftMovement: Number.isFinite(vertical.markerX) && Number.isFinite(horizontal.markerX)
      ? vertical.markerX - horizontal.markerX : null});
}

async function reportReplay() {
  await openFixedProject();
  await page.getByRole('button', {name: 'Profit estimates', exact: true}).click();
  const wrap = page.locator('.mono-performance');
  await wrap.waitFor();
  await wrap.getByRole('checkbox', {name: 'Exclude non-billable projects', exact: true}).check();
  const monthRow = wrap.locator('.mono-performance-numbers tbody tr').filter({hasText: '2023-12'});
  const report = async () => {
    const headers = await wrap.locator('.mono-performance-numbers th').allTextContents();
    const values = await monthRow.locator('td').allTextContents();
    const column = {'Staffed': 'staffed', 'Approved time': 'logged', 'Net reported invoices': 'invoice',
      'Illustrative fee plan': 'plan', 'Illustrative planned hours': 'plan'};
    return Object.fromEntries(headers.flatMap((heading, index) =>
      column[heading] ? [[column[heading], number(values[index])]] : []));
  };
  const target = wrap.locator('circle[data-series=scenario][data-month="2023-12"]');
  await target.hover();
  const hoverText = await wrap.locator('.mono-performance-detail').innerText();
  const hover = Object.fromEntries([
    ['staffed', 'Staffed'], ['logged', 'Approved time'], ['invoice', 'Net reported invoices'], ['plan', 'Illustrative fee plan'],
  ].map(([key, label]) => [key, number(hoverText.split(label + ': ')[1].split(' / ')[0])]));
  record('feeHover', {month: hoverText.split(' / ')[0], table: await report(), hover, hoverText,
    referenceDollars: number(hoverText.split('Project fee reference: ')[1].split(' / ')[0])});
  await wrap.getByRole('button', {name: 'Hours', exact: true}).click();
  record('hoursSwitch', {month: await monthRow.locator('td').first().innerText(),
    exclusionChecked: await wrap.getByRole('checkbox').isChecked(), table: await report(),
    invoiceSeries: await wrap.locator('.mono-performance-legend [data-series=invoiced]').count(),
    candidateHoursReferenceLine: await wrap.locator('.mono-performance-legend [data-series=budget]').count()});
  const feeType = wrap.getByLabel('Fee type', {exact: true});
  await feeType.selectOption('hourly');
  await wrap.locator('svg[aria-label^="No results"]').waitFor();
  const rawCells = (await monthRow.locator('td').allTextContents()).slice(1);
  const filtered = {noResults: true,
    completion: titleDate((await wrap.locator('[data-calendar=completion] title').textContent()).split(' ').at(-1)),
    decemberCells: rawCells.map(value => value === 'No matching records' ? value : number(value)),
    invoiceSeries: await wrap.locator('.mono-performance-legend [data-series=invoiced]').count()};
  await feeType.selectOption('');
  await wrap.locator('circle[data-month="2023-12"]').first().waitFor({state: 'attached'});
  await wrap.getByRole('button', {name: 'Fee', exact: true}).click();
  record('hoursNoMatch', {...filtered, feeRecovered: (await report()).logged === 30900});
}

function duration(value) {
  if (/^\d+:\d\d$/.test(value)) {
    const [hrs, minutes] = value.split(':').map(Number);
    return hrs * 60 + minutes;
  }
  return /^\d+$/.test(value) ? Number(value) * 60 : value;
}

async function weekReplay(kind = 'emptyWeek') {
  await reset(kind);
  await firstProject(page).waitFor();
  await timeArea(page).click();
  const grid = page.locator('.rea-timesheet');
  await grid.waitFor();
  const prev = page.locator('.mono-timesheet-bar button[aria-label]').first();
  await prev.click();
  await grid.waitFor();
  const allRows = grid.locator('tbody tr');
  const rawTotal = (await allRows.last().locator('td').allTextContents()).slice(-8);
  return {week: (await page.locator('.mono-timesheet-bar strong').innerText()).split(' / '),
    dayMinutes: rawTotal.slice(0, 7).map(duration), weekMinutes: duration(rawTotal[7]),
    projectRows: await allRows.count() - 1, hourCells: await grid.locator('.rea-hour-cell').count(), rawTotal};
}

try {
  browser = await chromium.launch({
    headless: true, executablePath: process.env.DICE_CHROME_PATH,
    args: results.runtime.singleProcess ? ['--single-process', '--disable-gpu', '--no-zygote'] : [],
  });
  results.runtime.browser = browser.version();
  page = await browser.newPage({viewport: {width, height}, locale: plan.conditions.locale,
    timezoneId: plan.conditions.timezone, deviceScaleFactor: 1, serviceWorkers: 'block'});
  page.setDefaultTimeout(3500);
  page.on('pageerror', error => results.pageErrors.push(error.message));
  await page.exposeFunction('replayAPI', async (method, url) => {
    try {
      return {ok: true, body: await fixture.api(method, url)};
    } catch (error) {
      return {ok: false, status: error.status, error: error.message};
    }
  });
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin || route.request().method() !== 'GET') return route.abort();
    if (url.pathname === '/') return route.fulfill({contentType: 'text/html', body:
      '<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/workspace.css">' +
      '<style>:root{--surface:#fff;--ink:#111;--text:#111;--muted:#555;--line:#ddd;--accent:#3268db;--soft:#f7f7f7}body{margin:0;font:13px/1.4 sans-serif}main{height:100vh}</style><main></main>'});
    if (!/^\/[a-z-]+\.js$/.test(url.pathname) && url.pathname !== '/workspace.css') return route.abort();
    const body = await readFile(new URL(url.pathname.slice(1), appDir));
    return route.fulfill({contentType: url.pathname.endsWith('.css') ? 'text/css' : 'text/javascript', body});
  });

  for (const [keys, replay] of [
    [['search', 'emptySearch'], searchReplay],
    [['projectsReturn', 'explicitBack'], backReplay],
    [['verticalWheel', 'horizontalWheel'], scrollReplay],
    [['feeHover', 'hoursSwitch', 'hoursNoMatch'], reportReplay],
  ]) {
    try {
      await replay();
    } catch (error) {
      errors.push(keys[0]);
      for (const key of keys) if (!cases[key]) record(key, null, error.message.split('\n')[0]);
    }
  }
  await measure('today', async () => {
    await reset('portfolio', '2026-12-14');
    const before = await snapshotTimeline();
    await todayControl(page).click();
    const after = await snapshotTimeline();
    return {beforeFirstDay: before.firstDay, beforeMarkerVisible: before.markerVisible,
      afterMarkerVisible: after.markerVisible, markerDay: after.markerDay,
      rows: await list(page).count(), sort: await sortMode(page), afterRangeStart: after.firstDay,
      afterFirstFullDay: after.firstFullDay,
      scrollLeft: after.left, todayFocus: await todayControl(page).evaluate(el => document.activeElement === el)};
  });
  await measure('populatedRing', async () => {
    await openPortfolio();
    const listPercent = number(await firstProject(page).locator('.mono-fee-ring').innerText());
    await firstProject(page).click();
    const ring = page.locator('.execution-main .mono-fee-ring');
    await ring.waitFor();
    const moneyText = await ring.locator('..').innerText();
    const money = [...moneyText.matchAll(/([0-9][0-9,.]*)\s*USD/g)].map(match => number(match[1]));
    return {listPercent, detailPercent: number(await ring.innerText()), moneyText,
      referenceDollars: Math.max(...money), loggedDollars: Math.min(...money)};
  });
  await measure('ringBoundaries', async () => {
    await reset('rings');
    await list(page).first().waitFor();
    return await list(page).evaluateAll(rows => Object.fromEntries(rows.map(row => [
      row.dataset.projectId, {text: row.querySelector('.mono-fee-ring').textContent, description: row.getAttribute('aria-description')},
    ])));
  });
  await measure('phaseCancel', async () => {
    await openFixedProject();
    let row = await budget();
    const snapshot = async () => {
      const dates = (await row.locator('div > small').first().innerText()).match(/\d{4}-\d\d-\d\d/g);
      return [await row.locator('.mono-budget-phase-name strong').innerText(), ...dates,
        number(await row.locator('.mono-budget-amount strong').innerText()),
        number(await row.locator('.mono-budget-amount small').innerText())];
    };
    await row.getByRole('button', {name: 'Edit phase schedule', exact: true}).click();
    const dialog = page.locator('dialog[open]');
    const draftName = dialog.getByLabel('Name', {exact: true});
    await draftName.fill('Schematic Design - REA draft unsaved');
    const draft = await draftName.inputValue();
    await dialog.getByRole('button', {name: 'Cancel', exact: true}).click();
    await dialog.waitFor({state: 'detached'});
    const after = await snapshot();
    const phases = await page.locator('.mono-budget-phase').count();
    const candidateWrites = fixture.writes.length;
    await openFixedProject();
    row = await budget();
    return {phases, draft, after, revisited: await snapshot(), candidateWrites};
  });
  await measure('teamReadback', async () => {
    await openFixedProject();
    const row = await budget();
    await row.getByRole('button', {name: 'Show assigned team', exact: true}).click();
    const team = row.locator('.mono-assigned-team tbody tr');
    const principal = team.filter({hasText: 'Principal'});
    await principal.waitFor();
    const data = await principal.locator('td').allTextContents();
    return {teamRows: await team.count(), principal: [number(data[1].split(' / ')[1]), ...data.slice(2).map(number)]};
  });
  await measure('staffCards', async () => {
    await reset('staff');
    await list(page).first().waitFor();
    await staffArea(page).click();
    const cards = page.locator('.mono-staff-project-card');
    await cards.first().waitFor();
    return {query: await page.getByRole('searchbox', {name: 'Search staffing projects'}).inputValue(),
      cardCount: await cards.count(), names: await cards.locator('strong').allTextContents(),
      activePhases: (await cards.locator('.mono-staff-card-count').allTextContents()).map(s => Number(s.split(' ')[0])),
      chevrons: await cards.locator('.mono-staff-card-arrow').count()};
  });
  await measure('emptyWeek', () => weekReplay());
  results.unavailableWeekControl = await weekReplay('unavailableWeek');
  assert.ok(results.unavailableWeekControl.dayMinutes.every(value => value === '-'));
  assert.equal(results.unavailableWeekControl.weekMinutes, '-');
} catch (error) {
  results.executionError = error.message.replace(/\u001b\[[0-9;]*m/g, '').split('\n').filter(line =>
    line.trim() && (!line.includes('--disable-') || line.includes('FATAL'))).slice(0, 10).join('\n');
} finally {
  await browser?.close();
  for (const [key, spec] of Object.entries(plan.cases)) {
    if (!cases[key]) record(key, null, spec.blockedReason ? undefined : results.executionError ?? 'Replay did not reach this case');
  }
  results.writeAttempts = writes.flat();
  results.counts = Object.fromEntries(['pass', 'difference', 'blocked'].map(status =>
    [status, Object.values(cases).filter(c => c.status === status).length]));
  results.verdict = results.executionError || errors.length || results.pageErrors.length || results.writeAttempts.length
    ? 'execution_failed' : results.counts.difference ? 'differences_observed' : 'match';
  await mkdir(dirname(out), {recursive: true});
  await writeFile(out, JSON.stringify(results, null, 2) + '\n');
  console.log(JSON.stringify(results.counts), results.verdict);
  process.exitCode = results.verdict === 'execution_failed' ? 1 : results.verdict === 'differences_observed' ? 2 : 0;
}
