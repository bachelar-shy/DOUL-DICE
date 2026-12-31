// Synthetic loopback browser verification for DICE-REA-P01:
// Verifies unified DICE global vertical rail + semantic light/dark tokens + active/focus states
// across desktop (1363x936), wide (1600x1000), narrow desktop (900x800), and mobile (390x844),
// in light/dark themes and EN/KO/VI locales, using local synthetic fixtures only.
import assert from 'node:assert/strict';
import {readFile, mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {chromium} from 'playwright';

const EVIDENCE_DIR = process.env.DICE_SHELL_EVIDENCE_DIR || '';

const SYNTHETIC_PROJECTS = [
 {id:'p1',code:'PRJ-01',name:'Alpha Civic Tower',role:'manager',archived_at:null,status:'active',phase_count:3,client_name:'Synthetic Client A',color:'#3370ff',billable:true,start_date:'2026-10-01',revision:1},
 {id:'p2',code:'PRJ-02',name:'Riverfront Studio',role:'manager',archived_at:null,status:'active',phase_count:2,client_name:'Synthetic Client B',color:'#29946b',billable:true,start_date:'2026-11-01',revision:1}
];

function syntheticApiResponse(pathname) {
 if (pathname === '/api/projects') return {projects: SYNTHETIC_PROJECTS};
 if (pathname === '/api/admin/projects') return {scope: 'organization', projects: SYNTHETIC_PROJECTS};
 if (pathname === '/api/projects/p1/execution/dashboard' || pathname === '/api/projects/p2/execution/dashboard') {
  return {
   project: SYNTHETIC_PROJECTS[0],
   phases: [
    {id:'ph1',name:'Schematic Design',state:'active',forecast_start:'2026-10-01',forecast_finish:'2026-12-31',revision:1,order_index:1},
    {id:'ph2',name:'Design Development',state:'planned',forecast_start:'2027-01-01',forecast_finish:'2027-03-31',revision:1,order_index:2}
   ],
   milestones: [{id:'m1',phase_id:'ph1',name:'Concept Signoff',forecast_finish:'2026-12-20',state:'planned'}],
   deliverables: [],
   issues: [],
   counts: {phases:2,deliverables:0,issues:0,open_issues:0,milestones:1},
   finance_access: false
  };
 }
 if (pathname.includes('/execution/portfolio') || pathname.includes('/execution/firm-')) return {projects: SYNTHETIC_PROJECTS, rows: [], items: [], phases: [], milestones: [], deliverables: [], totals: []};
 if (pathname.includes('/execution/workforce') || pathname.includes('/execution/staffing') || pathname.includes('/execution/reservations')) return {people: [], rows: [], reservations: [], weeks: [], projects: SYNTHETIC_PROJECTS};
 if (pathname.includes('/execution/time') || pathname.includes('/execution/timesheet')) return {entries: [], rows: [], projects: SYNTHETIC_PROJECTS};
 if (pathname.includes('/execution/plan')) return {phases: [{id:'ph1',name:'Schematic Design',state:'active',forecast_start:'2026-10-01',forecast_finish:'2026-12-31',revision:1}], items: []};
 return {projects: SYNTHETIC_PROJECTS, items: [], rows: [], phases: [], deliverables: [], issues: []};
}

async function loadFixtureAssets() {
 const files = await Promise.all([
  'apps/web/v018/shell.css',
  'apps/web/v018/navigation.css',
  'apps/web/v018/phase2-host.css',
  'apps/web/project-execution/workspace.css',
  'apps/web/project-execution/workspace.js',
  'apps/web/project-execution/monograph-shell.js',
  'apps/web/project-execution/rea-workflows.js',
  'apps/web/project-execution/management-ui.js',
  'apps/web/project-execution/master-data-ui.js',
  'apps/web/project-execution/utilization-ui.js'
 ].map(p => readFile(new URL('../' + p, import.meta.url), 'utf8')));

 return {
  '/shell.css': ['text/css', files[0]],
  '/navigation.css': ['text/css', files[1]],
  '/phase2-host.css': ['text/css', files[2]],
  '/workspace.css': ['text/css', files[3]],
  '/workspace.js': ['text/javascript', files[4]],
  '/monograph-shell.js': ['text/javascript', files[5]],
  '/rea-workflows.js': ['text/javascript', files[6]],
  '/management-ui.js': ['text/javascript', files[7]],
  '/master-data-ui.js': ['text/javascript', files[8]],
  '/utilization-ui.js': ['text/javascript', files[9]]
 };
}

function renderShellHtml(theme, locale) {
 const navLabels = {
  en: ['Messages', 'Contacts', 'Tasks', 'Calendar', 'Mail', 'Projects'],
  ko: ['메시지', '연락처', '업무', '일정', '메일', '프로젝트'],
  vi: ['Tin nhắn', 'Danh bạ', 'Công việc', 'Lịch', 'Thư', 'Dự án']
 }[locale];
 return `<!doctype html>
<html lang="${locale}" data-theme="${theme}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/shell.css">
<link rel="stylesheet" href="/navigation.css">
<link rel="stylesheet" href="/phase2-host.css">
<link rel="stylesheet" href="/workspace.css">
</head>
<body>
<div id="app" class="shell" data-nav="projects">
 <aside class="rail" aria-label="Primary navigation">
  <div class="rail-top">
   <button class="rail-profile" type="button"><span class="avatar" data-tone="0">M</span></button>
   <div class="dice-rail-brand"><strong>DICE</strong></div>
   <button id="nav-create" class="icon-button" type="button" aria-label="Create">+</button>
  </div>
  <button class="rail-search" type="button"><span>Search</span><kbd>⌘K</kbd></button>
  <nav class="rail-menu">
   <button id="nav-messages" type="button"><span>${navLabels[0]}</span></button>
   <button id="nav-contacts" type="button"><span>${navLabels[1]}</span></button>
   <button id="nav-tasks" type="button"><span>${navLabels[2]}</span></button>
   <button id="nav-calendar" type="button"><span>${navLabels[3]}</span></button>
   <button id="nav-mail" type="button"><span>${navLabels[4]}</span></button>
   <button id="nav-projects" type="button" aria-current="page"><span>${navLabels[5]}</span></button>
  </nav>
  <div class="app-shortcuts">
   <div class="shortcut-group">Shortcuts</div>
   <button type="button"><span>Pinned Room</span></button>
  </div>
  <div class="rail-spacer"></div>
 </aside>
 <div id="nav-divider" class="pane-divider" data-pane="nav" role="separator" tabindex="0"></div>
 <aside id="feed-column"></aside>
 <div id="feed-divider" class="pane-divider"></div>
 <aside class="sidebar"></aside>
 <div id="list-divider" class="pane-divider"></div>
 <main class="chat"></main>
 <main id="phase2-main"><div id="phase2-workspace"></div></main>
</div>
<script type="module">
import {mountExecutionWorkspace} from '/workspace.js';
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
   {name: 'desktop-1363x936-light-en', width: 1363, height: 936, theme: 'light', locale: 'en', mobile: false},
   {name: 'desktop-1363x936-dark-en', width: 1363, height: 936, theme: 'dark', locale: 'en', mobile: false},
   {name: 'desktop-1363x936-light-ko', width: 1363, height: 936, theme: 'light', locale: 'ko', mobile: false},
   {name: 'desktop-1363x936-dark-vi', width: 1363, height: 936, theme: 'dark', locale: 'vi', mobile: false},
   {name: 'wide-1600x1000-light-en', width: 1600, height: 1000, theme: 'light', locale: 'en', mobile: false},
   {name: 'narrow-900x800-light-ko', width: 900, height: 800, theme: 'light', locale: 'ko', mobile: false},
   {name: 'mobile-390x844-light-ko', width: 390, height: 844, theme: 'light', locale: 'ko', mobile: true},
   {name: 'mobile-390x844-dark-vi', width: 390, height: 844, theme: 'dark', locale: 'vi', mobile: true}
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
     return route.fulfill({status: 200, contentType: 'text/html; charset=utf-8', body: renderShellHtml(theme, locale)});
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
   await page.goto(`http://dice.local/?theme=${c.theme}&locale=${c.locale}`, {waitUntil: 'networkidle'});
   await page.locator('.mono-area-rail button').first().waitFor({state: 'visible'});

   const m = await page.evaluate(() => {
    const rect = sel => {
     const el = document.querySelector(sel);
     if (!el) return null;
     const r = el.getBoundingClientRect();
     const cs = getComputedStyle(el);
     return {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), bg: cs.backgroundColor, color: cs.color, display: cs.display, flexDirection: cs.flexDirection};
    };
    const rootStyle = getComputedStyle(document.documentElement);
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
     execMain: rect('.execution-main'),
     tokens: {
      nav: rootStyle.getPropertyValue('--nav').trim(),
      feedBg: rootStyle.getPropertyValue('--feed-background').trim(),
      list: rootStyle.getPropertyValue('--list').trim(),
      surface: rootStyle.getPropertyValue('--surface').trim(),
      selected: rootStyle.getPropertyValue('--selected').trim()
     }
    };
   });

   assert.deepEqual(errors, [], `${c.name}: zero page errors`);
   assert.ok(m.docOverflow <= 1, `${c.name}: no horizontal document overflow (got ${m.docOverflow})`);

   if (!c.mobile) {
    // Global DICE rail MUST be vertical on the left edge, full height, with shortcuts & divider visible.
    assert.equal(m.rail.x, 0, `${c.name}: global rail starts at x=0`);
    assert.equal(m.rail.y, 0, `${c.name}: global rail starts at y=0`);
    assert.equal(m.rail.h, c.height, `${c.name}: global rail spans full viewport height`);
    assert.equal(m.rail.flexDirection, 'column', `${c.name}: global rail stays vertical`);
    assert.ok(m.rail.w >= 140 && m.rail.w <= 200, `${c.name}: global rail width is standard desktop (${m.rail.w}px)`);
    assert.ok(m.divider.w > 0 && m.divider.h > 0, `${c.name}: #nav-divider remains visible`);
    assert.ok(m.shortcuts.h > 0, `${c.name}: .app-shortcuts remains visible`);

    // #phase2-main sits to the right of the vertical rail, not below a 48px horizontal bar.
    assert.equal(m.phase2Main.x, m.rail.w, `${c.name}: #phase2-main aligns flush to right edge of .rail`);
    assert.equal(m.phase2Main.y, 6, `${c.name}: #phase2-main keeps standard 6px top canvas inset`);
    assert.ok(m.execMain.w >= (c.width === 1600 ? 1150 : c.width === 1363 ? 920 : 500), `${c.name}: usable main content width (${m.execMain.w}px)`);

    // Verify global rail geometry does not jump when switching data-nav from projects -> calendar -> mail -> projects.
    const railRects = await page.evaluate(() => {
     const app = document.getElementById('app');
     const out = {};
     for (const nav of ['projects', 'calendar', 'mail', 'projects']) {
      app.dataset.nav = nav;
      const r = document.querySelector('#app > .rail').getBoundingClientRect();
      out[nav] = {x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height)};
     }
     return out;
    });
    assert.deepEqual(railRects.projects, railRects.calendar, `${c.name}: global rail identical in Projects and Calendar`);
    assert.deepEqual(railRects.projects, railRects.mail, `${c.name}: global rail identical in Projects and Mail`);

    // Keyboard focus test on area rail and sidebar active button.
    const areaBtn = page.locator('.mono-area-rail button').first();
    await areaBtn.focus();
    // Trigger :focus-visible via keyboard Tab from rail-search or nav-projects.
    await page.locator('#nav-projects').focus();
    let focusedArea = false, focusedSide = false;
    for (let i = 0; i < 15; i++) {
     await page.keyboard.press('Tab');
     const focusInfo = await page.evaluate(() => {
      const a = document.activeElement;
      if (!a) return null;
      const cs = getComputedStyle(a);
      return {
       inArea: !!a.closest('.mono-area-rail'),
       inSide: !!a.closest('.rea-operations-nav'),
       outlineStyle: cs.outlineStyle,
       outlineWidth: cs.outlineWidth,
       outlineOffset: cs.outlineOffset
      };
     });
     if (focusInfo?.inArea && !focusedArea) {
      assert.equal(focusInfo.outlineStyle, 'solid', `${c.name}: area rail keyboard focus ring visible`);
      assert.equal(focusInfo.outlineWidth, '2px', `${c.name}: area rail keyboard focus width 2px`);
      assert.equal(focusInfo.outlineOffset, '-2px', `${c.name}: area rail keyboard focus inset -2px`);
      focusedArea = true;
     }
     if (focusInfo?.inSide && !focusedSide) {
      assert.equal(focusInfo.outlineStyle, 'solid', `${c.name}: sidebar keyboard focus ring visible`);
      assert.equal(focusInfo.outlineWidth, '2px', `${c.name}: sidebar keyboard focus width 2px`);
      assert.equal(focusInfo.outlineOffset, '-2px', `${c.name}: sidebar keyboard focus inset -2px`);
      focusedSide = true;
     }
     if (focusedArea && focusedSide) break;
    }
    assert.ok(focusedArea, `${c.name}: keyboard Tab reached .mono-area-rail button`);
    assert.ok(focusedSide, `${c.name}: keyboard Tab reached .rea-operations-nav button`);
   } else {
    // Mobile: global rail hidden, two-level project nav stacks cleanly with horizontal area rail.
    assert.equal(m.rail.display, 'none', `${c.name}: global rail hidden on mobile`);
    assert.equal(m.areaRail.flexDirection, 'row', `${c.name}: .mono-area-rail horizontal on mobile`);
    assert.ok(m.execMain.w >= 360, `${c.name}: mobile main uses full viewport width (${m.execMain.w}px)`);
   }

   // Record theme colors for light vs dark comparison.
   if (c.name === 'desktop-1363x936-light-en') themeColors.light = m;
   if (c.name === 'desktop-1363x936-dark-en') themeColors.dark = m;

   if (EVIDENCE_DIR) {
    await page.screenshot({path: join(EVIDENCE_DIR, c.name + '.png')});
   }
   measurements.push({
    case: c.name,
    rail: m.rail ? `${m.rail.w}x${m.rail.h}@(${m.rail.x},${m.rail.y})` : 'none',
    phase2Main: `${m.phase2Main.w}x${m.phase2Main.h}@(${m.phase2Main.x},${m.phase2Main.y})`,
    execMainW: m.execMain.w,
    areaBg: m.areaRail.bg,
    sideBg: m.sidebar.bg,
    activeBg: m.areaActive?.bg,
    docOverflow: m.docOverflow
   });
   await page.close();
  }

  // Assert Light vs Dark theme actually uses distinct DICE semantic surfaces (never hardcoded dark Monograph #172333/#374352).
  assert.notEqual(themeColors.light.areaRail.bg, themeColors.dark.areaRail.bg, 'area rail background changes between light and dark');
  assert.notEqual(themeColors.light.sidebar.bg, themeColors.dark.sidebar.bg, 'sidebar background changes between light and dark');
  assert.equal(themeColors.light.areaRail.bg, 'rgb(250, 250, 250)', 'light area rail uses DICE --feed-background (#fafafa)');
  assert.equal(themeColors.light.sidebar.bg, 'rgb(255, 255, 255)', 'light sidebar uses DICE --list (#fff)');
  assert.equal(themeColors.dark.areaRail.bg, 'rgb(21, 21, 21)', 'dark area rail uses DICE --feed-background (#151515)');
  assert.equal(themeColors.dark.sidebar.bg, 'rgb(25, 25, 25)', 'dark sidebar uses DICE --list (#191919)');
  assert.equal(themeColors.light.areaActive.bg, 'rgb(231, 239, 255)', 'light active item uses DICE --selected (#e7efff)');
  assert.equal(themeColors.dark.areaActive.bg, 'rgb(35, 51, 77)', 'dark active item uses DICE --selected (#23334d)');

  console.log('PASS project-shell-unification-browser');
  console.table(measurements);
 } finally {
  await browser.close();
 }
}

await run();
