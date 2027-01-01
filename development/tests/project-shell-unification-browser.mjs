// Synthetic browser verification for DICE-REA-P01:
// Loads production CSS (shell.css, workflow.css, navigation.css, phase2-host.css, workspace.css,
// plus mobile/shell.css and mobile/meetings-projects.css with data-dice-mobile="true" on mobile).
// Verifies:
// - unoccluded #nav-divider hit-testing (elementFromPoint), real pointer drag resize, and full keyboard focus ring
//   across Projects, Calendar, and Mail without occluding .mono-area-rail buttons
// - compact rail (48px / data-rail-compact="true") and shortcut context menu / collapse / expand in Projects mode
// - all 7 area switches, project detail sidebar (.mono-nav-group + tabs + .execution-more-menu>summary focus)
// - semantic light/dark theme tokens across 1363x936, wide (1600x1000), narrow desktop (900x800), and mobile (390x844)
//   in EN/KO/VI locales.
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const EVIDENCE_DIR = process.env.DICE_SHELL_EVIDENCE_DIR || '';

const SYNTHETIC_PROJECTS = [
 {id:'p1',code:'PRJ-01',name:'Alpha Civic Tower',role:'manager',archived_at:null,status:'active',phase_count:2,client_name:'Synthetic Client A',color:'#3370ff',billable:true,start_date:'2026-10-01',revision:1},
 {id:'p2',code:'PRJ-02',name:'Riverfront Studio',role:'manager',archived_at:null,status:'active',phase_count:1,client_name:'Synthetic Client B',color:'#29946b',billable:true,start_date:'2026-11-01',revision:1}
];

function syntheticApiResponse(pathname) {
 if (pathname === '/api/projects') return {projects: SYNTHETIC_PROJECTS};
 if (pathname === '/api/admin/projects') return {scope: 'organization', projects: SYNTHETIC_PROJECTS};
 const p = pathname.includes('/p2/') ? SYNTHETIC_PROJECTS[1] : SYNTHETIC_PROJECTS[0];
 const phases = p.id === 'p1'
  ? [
     {id:'ph1',name:'Schematic Design',state:'active',forecast_start:'2026-11-25',forecast_finish:'2026-12-22',revision:1,order_index:1},
     {id:'ph2',name:'Design Development',state:'planned',forecast_start:'2026-12-23',forecast_finish:'2027-01-20',revision:1,order_index:2}
    ]
  : [{id:'ph3',name:'Concept Study',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-28',revision:1,order_index:1}];
 const nodes = [{id:'m1',phase_id:phases[0].id,kind:'milestone',name:'Design Signoff',forecast_finish:'2026-12-18',state:'planned',revision:1}];
 if (pathname.includes('/baselines/preview')) return {snapshot: {phases, nodes}};
 if (pathname.includes('/phases/order')) return {phase_ids: phases.map(x => x.id)};
 if (pathname.includes('/setup')) return {can_apply: false, templates: [], receipt: null};
 if (pathname.includes('/profile')) return {project: p, profile: {client_name: p.client_name, location: 'Synthetic City', notes: 'Fixture profile'}};
 if (pathname.includes('/dashboard')) {
  return {
   project: p,
   phases: {planned: 1, active: 1, complete: 0, on_hold: 0, total: phases.length},
   milestones: {past_forecast: 0, total: 1, next: nodes[0]},
   deliverables: {draft: 0, in_review: 0, rework: 0, approved: 0, reject: 0, total: 0},
   issues: {open: 0, closed: 0, total: 0},
   issues_past_due: 0,
   counts: {phases: phases.length, deliverables: 0, issues: 0, open_issues: 0, milestones: 1},
   finance_access: false
  };
 }
 if (pathname.includes('/overview')) return {project: p, sections: {tasks: [], events: [], messages: [], mail: []}};
 if (pathname.includes('/people')) return {items: [{user_id: 'mgr-1', display_name: 'Minh Lead', role: 'manager'}]};
 if (pathname.includes('/weekly-staffing') || pathname.includes('/workforce') || pathname.includes('/reservations')) {
  return {days: ['2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14'], people: [], rows: [], reservations: [], weeks: [], projects: SYNTHETIC_PROJECTS, items: []};
 }
 if (pathname.includes('/time') || pathname.includes('/timesheet')) return {entries: [], rows: [], items: [], projects: SYNTHETIC_PROJECTS};
 if (pathname.includes('/management/summary')) return {available: false, finance_access: false, currency: 'USD', budget: null, totals: [], phases: [], coverage: {matching_currency: false, phases: 0, budgeted: 0}};
 if (pathname.includes('/master-data/')) return {items: [], parties: [], roles: [], projects: SYNTHETIC_PROJECTS};
 return {projects: SYNTHETIC_PROJECTS, items: [], rows: [], phases, nodes, deliverables: [], issues: []};
}

async function loadFixtureAssets() {
 const paths = [
  'apps/web/v018/shell.css',
  'apps/web/v018/workflow.css',
  'apps/web/v018/navigation.css',
  'apps/web/v018/phase2-host.css',
  'apps/web/project-execution/workspace.css',
  'apps/web/mobile/shell.css',
  'apps/web/mobile/meetings-projects.css',
  'apps/web/project-execution/workspace.js',
  'apps/web/project-execution/monograph-shell.js',
  'apps/web/project-execution/rea-workflows.js',
  'apps/web/project-execution/management-ui.js',
  'apps/web/project-execution/master-data-ui.js',
  'apps/web/project-execution/utilization-ui.js'
 ];
 const files = await Promise.all(paths.map(p => readFile(new URL('../' + p, import.meta.url), 'utf8')));
 return {
  '/shell.css': ['text/css', files[0]],
  '/workflow.css': ['text/css', files[1]],
  '/navigation.css': ['text/css', files[2]],
  '/phase2-host.css': ['text/css', files[3]],
  '/workspace.css': ['text/css', files[4]],
  '/mobile/shell.css': ['text/css', files[5]],
  '/mobile/meetings-projects.css': ['text/css', files[6]],
  '/workspace.js': ['text/javascript', files[7]],
  '/monograph-shell.js': ['text/javascript', files[8]],
  '/rea-workflows.js': ['text/javascript', files[9]],
  '/management-ui.js': ['text/javascript', files[10]],
  '/master-data-ui.js': ['text/javascript', files[11]],
  '/utilization-ui.js': ['text/javascript', files[12]]
 };
}

function renderShellHtml(theme, locale, mobile) {
 const navLabels = {
  en: ['Messages', 'Contacts', 'Tasks', 'Calendar', 'Mail', 'Projects'],
  ko: ['메시지', '연락처', '업무', '일정', '메일', '프로젝트'],
  vi: ['Tin nhắn', 'Danh bạ', 'Công việc', 'Lịch', 'Thư', 'Dự án']
 }[locale];
 const mobileLinks = mobile
  ? '<link rel="stylesheet" href="/mobile/shell.css"><link rel="stylesheet" href="/mobile/meetings-projects.css">'
  : '';
 const mobileChrome = mobile
  ? `<header id="mobile-topbar"><strong>${navLabels[5]}</strong></header><nav id="mobile-global-nav"><button class="mob-tab" type="button"><span>${navLabels[0]}</span></button><button class="mob-tab" type="button" aria-current="page"><span>${navLabels[5]}</span></button></nav>`
  : '';
 return `<!doctype html>
<html lang="${locale}" data-theme="${theme}"${mobile ? ' data-dice-mobile="true"' : ''}>
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/shell.css">
<link rel="stylesheet" href="/workflow.css">
<link rel="stylesheet" href="/navigation.css">
<link rel="stylesheet" href="/phase2-host.css">
<link rel="stylesheet" href="/workspace.css">
${mobileLinks}
</head>
<body>
<div id="app" class="shell" data-nav="projects">
 ${mobileChrome}
 <nav class="rail" aria-label="Workspace navigation">
  <div class="rail-top">
   <button class="rail-profile" type="button"><span class="avatar" data-tone="0">M</span></button>
   <div class="dice-rail-brand"><strong>DICE</strong></div>
   <button id="nav-create" class="icon-button" type="button" aria-label="Create">+</button>
  </div>
  <button class="rail-search" id="rail-search" type="button"><span>Search</span><kbd>⌘K</kbd></button>
  <div class="rail-menu">
   <button id="nav-messages" type="button"><span>${navLabels[0]}</span></button>
   <button id="nav-contacts" type="button"><span>${navLabels[1]}</span></button>
   <button id="nav-tasks" type="button"><span>${navLabels[2]}</span></button>
   <button id="nav-calendar" type="button"><span>${navLabels[3]}</span></button>
   <button id="nav-mail" type="button"><span>${navLabels[4]}</span></button>
   <button id="nav-projects" type="button" aria-current="page"><span>${navLabels[5]}</span></button>
  </div>
  <div class="app-shortcuts">
   <div class="shortcut-group">Shortcuts</div>
   <button id="shortcut-pin-projects" data-shortcut="nav-projects" type="button"><span>${navLabels[5]}</span></button>
   <button id="shortcut-toggle-rail" type="button" aria-expanded="true"><span>Collapse</span></button>
  </div>
 </nav>
 <div id="nav-divider" class="pane-divider" data-pane="nav" role="separator" aria-label="Resize navigation" aria-orientation="vertical" tabindex="0"></div>
 <aside id="feed-column"></aside>
 <div id="feed-divider" class="pane-divider"></div>
 <aside class="sidebar"></aside>
 <div id="list-divider" class="pane-divider"></div>
 <main class="chat"></main>
 <main id="phase2-main"><div id="phase2-workspace"></div></main>
</div>
<script type="module">
import {mountExecutionWorkspace} from '/workspace.js';

// Mirror production core.js #nav-divider pointer/keyboard resize and compact rail toggle.
const app = document.getElementById('app');
const rail = app.querySelector(':scope > .rail');
const divider = document.getElementById('nav-divider');
const toggleBtn = document.getElementById('shortcut-toggle-rail');
const pinBtn = document.getElementById('shortcut-pin-projects');
let navWidth = null, expandedWidth = 180;
function applyPanels() {
 if (navWidth == null) app.style.removeProperty('--dice-nav-preference');
 else app.style.setProperty('--dice-nav-preference', navWidth + 'px');
 if (innerWidth >= 681) {
  const w = rail.getBoundingClientRect().width;
  app.style.setProperty('--dice-actual-nav', w + 'px');
  const compact = w <= 80;
  app.dataset.railCompact = String(compact);
  toggleBtn.setAttribute('aria-expanded', String(!compact));
  toggleBtn.querySelector('span').textContent = compact ? 'Expand' : 'Collapse';
 }
}
function changeNav(w, save) {
 navWidth = Math.round(Math.max(48, Math.min(360, w)));
 if (save && navWidth <= 72) navWidth = 48;
 applyPanels();
}
let drag = null;
divider.addEventListener('pointerdown', e => {
 if (e.button !== 0) return;
 drag = {start: e.clientX, width: rail.getBoundingClientRect().width, id: e.pointerId};
 divider.setPointerCapture(e.pointerId);
 divider.classList.add('dragging');
 e.preventDefault();
});
divider.addEventListener('pointermove', e => {
 if (drag && drag.id === e.pointerId) changeNav(drag.width + e.clientX - drag.start, false);
});
const finish = e => {
 if (!drag || drag.id !== e.pointerId) return;
 changeNav(navWidth ?? drag.width, true);
 drag = null;
 divider.classList.remove('dragging');
};
divider.addEventListener('pointerup', finish);
divider.addEventListener('pointercancel', finish);
divider.addEventListener('keydown', e => {
 if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
 e.preventDefault();
 if (e.key === 'Home') { navWidth = null; applyPanels(); }
 else if (e.key === 'End') changeNav(48, true);
 else {
  const w = rail.getBoundingClientRect().width;
  changeNav(w <= 72 && e.key === 'ArrowRight' ? 84 : w + (e.key === 'ArrowRight' ? 12 : -12), true);
 }
});
toggleBtn.addEventListener('click', () => {
 const compact = app.dataset.railCompact === 'true';
 if (!compact) expandedWidth = rail.getBoundingClientRect().width || 180;
 changeNav(compact ? expandedWidth : 48, true);
});
// Mirror production navigation-ui.js shortcut context menu when rail is vertical.
let openMenu = null;
function closeMenu() { if (openMenu) { openMenu.remove(); openMenu = null; } }
pinBtn.addEventListener('contextmenu', e => {
 if (getComputedStyle(rail).flexDirection !== 'column') return;
 e.preventDefault();
 closeMenu();
 const m = document.createElement('div');
 m.className = 'shortcut-menu';
 m.setAttribute('role', 'menu');
 const unpin = document.createElement('button');
 unpin.type = 'button';
 unpin.textContent = 'Unpin';
 m.append(unpin);
 m.style.left = Math.min(e.clientX, innerWidth - 248) + 'px';
 m.style.top = Math.min(e.clientY, innerHeight - 60) + 'px';
 document.body.append(m);
 openMenu = m;
});
document.addEventListener('keydown', e => { if (e.key === 'Escape') closeMenu(); });
applyPanels();

const api = async (method, path) => {
 const r = await fetch(path, {method});
 return r.json();
};
window.__exec = mountExecutionWorkspace(document.getElementById('phase2-workspace'), {
 api,
 actorId: 'mgr-1',
 localDate: '2026-12-13',
 locale: ${JSON.stringify(locale)},
 guidedWorkspace: true,
 enableManagement: true,
 enableWorkforce: true,
 enableMaster: true,
 enableIntake: false
});
</script>
</body>
</html>`;
}

async function run() {
 if (EVIDENCE_DIR) await mkdir(EVIDENCE_DIR, {recursive: true});
 const assets = await loadFixtureAssets();
 const browser = await chromium.launch({
  headless: true,
  executablePath: process.env.DICE_CHROME_PATH || undefined
 });
 const measurements = [];
 try {
  const cases = [
   {name: 'desktop-1363x936-light-en', width: 1363, height: 936, theme: 'light', locale: 'en', mobile: false, deepChecks: true},
   {name: 'desktop-1363x936-dark-en', width: 1363, height: 936, theme: 'dark', locale: 'en', mobile: false, deepChecks: false},
   {name: 'desktop-1363x936-light-ko', width: 1363, height: 936, theme: 'light', locale: 'ko', mobile: false, deepChecks: false},
   {name: 'desktop-1363x936-dark-vi', width: 1363, height: 936, theme: 'dark', locale: 'vi', mobile: false, deepChecks: false},
   {name: 'wide-1600x1000-light-en', width: 1600, height: 1000, theme: 'light', locale: 'en', mobile: false, deepChecks: false},
   {name: 'narrow-900x800-light-ko', width: 900, height: 800, theme: 'light', locale: 'ko', mobile: false, deepChecks: false},
   {name: 'mobile-390x844-light-ko', width: 390, height: 844, theme: 'light', locale: 'ko', mobile: true, deepChecks: false},
   {name: 'mobile-390x844-dark-vi', width: 390, height: 844, theme: 'dark', locale: 'vi', mobile: true, deepChecks: false}
  ];

  const themeColors = {};
  for (const c of cases) {
   const page = await browser.newPage({viewport: {width: c.width, height: c.height}});
   await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.origin !== 'http://dice.local') return route.abort();
    if (u.pathname === '/') {
     const theme = u.searchParams.get('theme') === 'dark' ? 'dark' : 'light';
     const locale = ['en', 'ko', 'vi'].includes(u.searchParams.get('locale')) ? u.searchParams.get('locale') : 'en';
     const mobile = u.searchParams.get('mobile') === 'true';
     return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: renderShellHtml(theme, locale, mobile)});
    }
    if (assets[u.pathname]) {
     const [contentType, body] = assets[u.pathname];
     return route.fulfill({status: 200, contentType, body});
    }
    if (u.pathname.startsWith('/api/')) {
     return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify(syntheticApiResponse(u.pathname))});
    }
    return route.fulfill({status: 404, contentType: 'text/plain', body: 'not found'});
   });
   const errors = [];
   page.on('pageerror', e => errors.push(e.message));
   await page.goto(`http://dice.local/?theme=${c.theme}&locale=${c.locale}&mobile=${c.mobile}`, {waitUntil: 'networkidle'});
   await page.locator('.mono-area-rail button').first().waitFor({state: 'visible'});

   const m = await page.evaluate(() => {
    const rect = sel => {
     const el = document.querySelector(sel);
     if (!el) return null;
     const r = el.getBoundingClientRect();
     const cs = getComputedStyle(el);
     return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, color: cs.color, display: cs.display, flexDirection: cs.flexDirection};
    };
    return {
     docOverflow: document.documentElement.scrollWidth - window.innerWidth,
     rail: rect('#app > .rail'),
     divider: rect('#nav-divider'),
     shortcuts: rect('.app-shortcuts'),
     phase2Main: rect('#phase2-main'),
     areaRail: rect('.mono-area-rail'),
     areaActive: rect('.mono-area-rail button[aria-pressed="true"]'),
     sidebar: rect('.execution-sidebar'),
     sideActive: rect('.rea-operations-nav button[aria-pressed="true"]'),
     execMain: rect('.execution-main')
    };
   });

   assert.deepEqual(errors, [], `${c.name}: zero page errors`);
   assert.ok(m.docOverflow <= 1, `${c.name}: no horizontal document overflow (got ${m.docOverflow})`);

   if (!c.mobile) {
    // 1. Global vertical rail consistency
    assert.equal(m.rail.x, 0, `${c.name}: global rail starts at x=0`);
    assert.equal(m.rail.y, 0, `${c.name}: global rail starts at y=0`);
    assert.equal(m.rail.h, c.height, `${c.name}: global rail spans full viewport height`);
    assert.equal(m.rail.flexDirection, 'column', `${c.name}: global rail stays vertical`);
    assert.ok(m.rail.w >= 140 && m.rail.w <= 200, `${c.name}: global rail width is standard desktop (${m.rail.w}px)`);
    assert.equal(m.phase2Main.x, m.rail.w, `${c.name}: #phase2-main aligns flush to right edge of .rail`);
    assert.equal(m.phase2Main.y, 6, `${c.name}: #phase2-main keeps standard 6px top canvas inset`);
    assert.ok(m.execMain.w >= (c.width === 1600 ? 1150 : c.width === 1363 ? 920 : 500), `${c.name}: usable main content width (${m.execMain.w}px)`);
    assert.ok(m.shortcuts.h > 0, `${c.name}: .app-shortcuts remains visible`);

    // 2. Hit-testing: #nav-divider AND every .mono-area-rail button must be unoccluded in Projects, Calendar, Mail!
    for (const nav of ['projects', 'calendar', 'mail', 'projects']) {
     const hit = await page.evaluate(navMode => {
      const app = document.getElementById('app');
      app.dataset.nav = navMode;
      const div = document.getElementById('nav-divider');
      const dr = div.getBoundingClientRect();
      const divHit = document.elementFromPoint(dr.left + dr.width / 2, dr.top + dr.height / 2);
      const areaButtons = [...document.querySelectorAll('.mono-area-rail button')].map(b => {
       const br = b.getBoundingClientRect();
       const el = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
       return {area: b.dataset.monoArea, ok: el === b || b.contains(el), hitTag: el?.id || el?.className || el?.tagName};
      });
      const railRect = document.querySelector('#app > .rail').getBoundingClientRect();
      return {
       navMode,
       railW: Math.round(railRect.width),
       divRect: {x: Math.round(dr.x), w: Math.round(dr.width), h: Math.round(dr.height)},
       divHitId: divHit?.id || divHit?.className,
       areaButtons
      };
     }, nav);
     assert.equal(hit.divHitId, 'nav-divider', `${c.name} (${nav}): elementFromPoint at #nav-divider center must hit #nav-divider, got ${hit.divHitId}`);
     assert.equal(hit.divRect.w, 6, `${c.name} (${nav}): #nav-divider width is 6px`);
     for (const b of hit.areaButtons) {
      assert.equal(b.ok, true, `${c.name} (${nav}): .mono-area-rail button [${b.area}] must not be occluded (hit ${b.hitTag})`);
     }
    }

    // 3. Keyboard focus on #nav-divider, .mono-area-rail button, .rea-operations-nav button
    await page.locator('#shortcut-toggle-rail').focus();
    await page.keyboard.press('Tab');
    const divFocus = await page.evaluate(() => {
     const a = document.activeElement;
     const cs = getComputedStyle(a);
     const r = a.getBoundingClientRect();
     const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
     return {id: a.id, bg: cs.backgroundColor, outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, zIndex: cs.zIndex, topId: topEl?.id};
    });
    assert.equal(divFocus.id, 'nav-divider', `${c.name}: Tab reaches #nav-divider`);
    assert.equal(divFocus.topId, 'nav-divider', `${c.name}: focused #nav-divider is unoccluded`);
    assert.equal(divFocus.outlineStyle, 'solid', `${c.name}: #nav-divider focus outline visible`);
    assert.equal(divFocus.outlineWidth, '2px', `${c.name}: #nav-divider focus outline 2px`);
    assert.notEqual(divFocus.bg, 'rgba(0, 0, 0, 0)', `${c.name}: #nav-divider focus background uses --accent`);

    // Continue Tab into .mono-area-rail and .rea-operations-nav
    let focusedArea = false, focusedSide = false;
    for (let i = 0; i < 15; i++) {
     await page.keyboard.press('Tab');
     const focusInfo = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a) return null;
      const cs = getComputedStyle(a);
      return {inArea: !!a.closest('.mono-area-rail'), inSide: !!a.closest('.rea-operations-nav'), outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineOffset: cs.outlineOffset};
     });
     if (focusInfo?.inArea && !focusedArea) {
      assert.equal(focusInfo.outlineStyle, 'solid');
      assert.equal(focusInfo.outlineWidth, '2px');
      assert.equal(focusInfo.outlineOffset, '-2px');
      focusedArea = true;
     }
     if (focusInfo?.inSide && !focusedSide) {
      assert.equal(focusInfo.outlineStyle, 'solid');
      assert.equal(focusInfo.outlineWidth, '2px');
      assert.equal(focusInfo.outlineOffset, '-2px');
      focusedSide = true;
     }
     if (focusedArea && focusedSide) break;
    }
    assert.ok(focusedArea && focusedSide, `${c.name}: keyboard focus reached both .mono-area-rail and .rea-operations-nav`);

    // 4. Deep interactive checks on 1363x936 light EN:
    if (c.deepChecks) {
     // 4a. Real pointer drag on #nav-divider resizes .rail by +40px and shifts #phase2-main
     const divBox = await page.locator('#nav-divider').boundingBox();
     await page.mouse.move(divBox.x + divBox.width / 2, divBox.y + divBox.height / 2);
     await page.mouse.down();
     await page.mouse.move(divBox.x + divBox.width / 2 + 40, divBox.y + divBox.height / 2, {steps: 5});
     await page.mouse.up();
     const afterDrag = await page.evaluate(() => ({
      railW: Math.round(document.querySelector('#app > .rail').getBoundingClientRect().width),
      mainX: Math.round(document.getElementById('phase2-main').getBoundingClientRect().x)
     }));
     assert.ok(afterDrag.railW >= 215 && afterDrag.railW <= 225, `real pointer drag resized .rail to ~220px (got ${afterDrag.railW})`);
     assert.equal(afterDrag.mainX, afterDrag.railW, `#phase2-main followed dragged rail edge (${afterDrag.mainX})`);

     // Reset via Home key on #nav-divider
     await page.locator('#nav-divider').focus();
     await page.keyboard.press('Home');
     const afterReset = await page.evaluate(() => Math.round(document.querySelector('#app > .rail').getBoundingClientRect().width));
     assert.equal(afterReset, 180, 'Home key on #nav-divider resets rail to 180px');

     // 4b. Projects shortcut context menu + Collapse / Compact rail / Expand
     const pinBox = await page.locator('#shortcut-pin-projects').boundingBox();
     await page.locator('#shortcut-pin-projects').dispatchEvent('contextmenu', {clientX: pinBox.x + 10, clientY: pinBox.y + 10, bubbles: true, cancelable: true});
     await page.locator('.shortcut-menu').waitFor({state: 'visible'});
     await page.keyboard.press('Escape');
     assert.equal(await page.locator('.shortcut-menu').count(), 0, 'Escape closed shortcut context menu');

     await page.locator('#shortcut-toggle-rail').click();
     const compactState = await page.evaluate(() => {
      const div = document.getElementById('nav-divider');
      const dr = div.getBoundingClientRect();
      const firstArea = document.querySelector('.mono-area-rail button');
      const ar = firstArea.getBoundingClientRect();
      return {
       compact: document.getElementById('app').dataset.railCompact,
       railW: Math.round(document.querySelector('#app > .rail').getBoundingClientRect().width),
       mainX: Math.round(document.getElementById('phase2-main').getBoundingClientRect().x),
       execMainW: Math.round(document.querySelector('.execution-main').getBoundingClientRect().width),
       divHit: document.elementFromPoint(dr.left + dr.width / 2, dr.top + dr.height / 2)?.id,
       areaHitOk: firstArea === document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2) || firstArea.contains(document.elementFromPoint(ar.left + ar.width / 2, ar.top + ar.height / 2))
      };
     });
     assert.equal(compactState.compact, 'true', 'Collapse activated compact rail');
     assert.equal(compactState.railW, 48, 'Compact rail is 48px wide');
     assert.equal(compactState.mainX, 48, '#phase2-main starts at 48px in compact mode');
     assert.ok(compactState.execMainW >= 1080, `Compact rail widens .execution-main to >=1080px (got ${compactState.execMainW})`);
     assert.equal(compactState.divHit, 'nav-divider', 'Compact rail #nav-divider remains hit-testable');
     assert.equal(compactState.areaHitOk, true, 'Compact rail .mono-area-rail buttons remain hit-testable');
     if (EVIDENCE_DIR) await page.screenshot({path: join(EVIDENCE_DIR, 'desktop-1363x936-compact-rail.png')});

     // Expand back to 180px
     await page.locator('#shortcut-toggle-rail').click();
     assert.equal(await page.evaluate(() => document.getElementById('app').dataset.railCompact), 'false', 'Expand restored full rail');

     // 4c. All 7 area switches
     const expectedAreas = ['home', 'projects', 'staff', 'time', 'money', 'analytics', 'contacts'];
     const foundAreas = await page.locator('.mono-area-rail button[data-mono-area]').evaluateAll(bs => bs.map(b => b.dataset.monoArea));
     assert.deepEqual(foundAreas, expectedAreas, 'All 7 Monograph areas present');
     for (const areaId of expectedAreas) {
      const btn = page.locator(`.mono-area-rail button[data-mono-area="${areaId}"]`);
      await btn.click();
      assert.equal(await btn.getAttribute('aria-pressed'), 'true', `Area ${areaId} active after click`);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert.ok(overflow <= 1, `Area ${areaId}: zero horizontal overflow`);
     }

     // 4d. Project detail sidebar & .execution-more-menu>summary keyboard focus
     await page.locator('.mono-area-rail button[data-mono-area="projects"]').click();
     await page.locator('.mono-project-label').first().waitFor({state: 'visible'});
     await page.locator('.mono-project-label').first().click();
     await page.locator('.execution-sidebar nav .mono-nav-group').waitFor({state: 'visible'});
     const detailCheck = await page.evaluate(() => {
      const group = document.querySelector('.execution-sidebar nav .mono-nav-group');
      const gcs = getComputedStyle(group);
      const activeTab = document.querySelector('.execution-sidebar nav button[aria-pressed="true"]');
      const acs = activeTab ? getComputedStyle(activeTab) : null;
      return {groupColor: gcs.color, activeBg: acs?.backgroundColor, hasMoreSummary: !!document.querySelector('.execution-more-menu > summary')};
     });
     assert.equal(detailCheck.groupColor, 'rgb(68, 71, 75)', '.mono-nav-group uses Architectural Neutral --muted (#44474b)');
     assert.equal(detailCheck.activeBg, 'rgb(231, 240, 247)', 'Project detail active tab uses Architectural Neutral --selected (#e7f0f7)');
     assert.equal(detailCheck.hasMoreSummary, true, 'Project detail sidebar has .execution-more-menu > summary');

     // Keyboard focus on .execution-more-menu > summary
     const summary = page.locator('.execution-more-menu > summary');
     const prevBtn = page.locator('.execution-sidebar nav > button').last();
     await prevBtn.focus();
     await page.keyboard.press('Tab');
     const sumFocus = await page.evaluate(() => {
      const a = document.activeElement;
      const cs = getComputedStyle(a);
      return {tag: a.tagName, isSummary: a.matches('.execution-more-menu > summary'), outlineStyle: cs.outlineStyle, outlineWidth: cs.outlineWidth, outlineOffset: cs.outlineOffset};
     });
     assert.equal(sumFocus.isSummary, true, 'Tab reached .execution-more-menu > summary');
     assert.equal(sumFocus.outlineStyle, 'solid', '.execution-more-menu > summary focus ring visible');
     assert.equal(sumFocus.outlineWidth, '2px', '.execution-more-menu > summary focus ring 2px');
     assert.equal(sumFocus.outlineOffset, '-2px', '.execution-more-menu > summary focus ring inset -2px');
     if (EVIDENCE_DIR) await page.screenshot({path: join(EVIDENCE_DIR, 'desktop-1363x936-project-detail.png')});
    }
   } else {
    // Mobile (data-dice-mobile="true" + mobile/shell.css + mobile/meetings-projects.css)
    assert.equal(m.rail.display, 'none', `${c.name}: global rail hidden on mobile`);
    assert.equal(m.areaRail.flexDirection, 'row', `${c.name}: .mono-area-rail horizontal on mobile`);
    assert.ok(m.phase2Main.y === 54, `${c.name}: mobile #phase2-main sits below 54px #mobile-topbar (got y=${m.phase2Main.y})`);
    assert.ok(m.execMain.w >= 360, `${c.name}: mobile main uses full viewport width (${m.execMain.w}px)`);
   }

   if (c.name === 'desktop-1363x936-light-en') themeColors.light = m;
   if (c.name === 'desktop-1363x936-dark-en') themeColors.dark = m;
   if (EVIDENCE_DIR) await page.screenshot({path: join(EVIDENCE_DIR, c.name + '.png')});

   measurements.push({
    case: c.name,
    rail: m.rail ? `${m.rail.w}x${m.rail.h}@(${m.rail.x},${m.rail.y})` : 'none',
    divider: m.divider ? `${m.divider.w}x${m.divider.h}@(${m.divider.x},${m.divider.y})` : 'none',
    phase2Main: `${m.phase2Main.w}x${m.phase2Main.h}@(${m.phase2Main.x},${m.phase2Main.y})`,
    execMainW: m.execMain.w,
    areaBg: m.areaRail.bg,
    sideBg: m.sidebar.bg,
    docOverflow: m.docOverflow
   });
   await page.close();
  }

  assert.notEqual(themeColors.light.areaRail.bg, themeColors.dark.areaRail.bg, 'area rail bg switches between light and dark');
  assert.notEqual(themeColors.light.sidebar.bg, themeColors.dark.sidebar.bg, 'sidebar bg switches between light and dark');
  assert.equal(themeColors.light.areaRail.bg, 'rgb(250, 249, 246)', 'light area rail uses Architectural Neutral --feed-background (#faf9f6)');
  assert.equal(themeColors.light.sidebar.bg, 'rgb(255, 255, 255)', 'light sidebar uses --list (#fff)');
  assert.equal(themeColors.dark.areaRail.bg, 'rgb(21, 21, 21)', 'dark area rail uses --feed-background (#151515)');
  assert.equal(themeColors.dark.sidebar.bg, 'rgb(25, 25, 25)', 'dark sidebar uses --list (#191919)');

  console.log('PASS project-shell-unification-browser');
  console.table(measurements);
 } finally {
  await browser.close();
 }
}

await run();
