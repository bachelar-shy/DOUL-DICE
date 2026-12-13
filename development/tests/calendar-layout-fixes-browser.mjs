import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

// Focused browser regression test for UIQA-NEON-001 (Calendar header overlap/clipping)
// and UIQA-NEON-002 (Create Event modal footer covering form fields).
// Run against a candidate worktree:
//   DICE_WEB_DIR=/path/to/candidate/development/apps/web node tests/calendar-layout-fixes-browser.mjs

const WEB_DIR = process.env.DICE_WEB_DIR
  ? path.resolve(process.env.DICE_WEB_DIR)
  : path.resolve(import.meta.dirname, '../../development/apps/web');

const asset = (rel) => readFile(path.join(WEB_DIR, rel), 'utf8');

const [calCss, calUi, timeGrid, navCss, shellCss, panelsCss, phase2Css] = await Promise.all([
  asset('calendar/calendar.css'),
  asset('calendar/calendar-ui.js'),
  asset('calendar/time-grid.js'),
  asset('v018/navigation.css'),
  asset('v018/shell.css'),
  asset('v018/panels.css'),
  asset('v018/phase2-host.css'),
]);

const calendars = [
  { id: 'cal-1', name: 'My Calendar', ownerId: 'u-minh', kind: 'personal', permission: 'manage', zone: 'Asia/Bangkok' },
  { id: 'cal-2', name: 'Team Engineering', ownerId: 'u-jiwon', kind: 'shared', permission: 'edit', zone: 'Asia/Bangkok' },
];
const events = [
  {
    id: 'ev-1', calendarId: 'cal-1', title: 'Architecture Review', organizerId: 'u-minh',
    state: 'confirmed', revision: 1, canEdit: true, canManageAttendees: true, canManageRecurrence: true,
    canTransferOrganizer: true, visibility: 'default', location: 'Room 4A', description: 'Review Q1 milestones',
    time: { allDay: false, zone: 'Asia/Bangkok', startsAt: '2026-12-13T03:00:00.000Z', endsAt: '2026-12-13T04:00:00.000Z' },
    attendees: [{ userId: 'u-minh', role: 'required', response: 'yes', revision: 1 }],
  },
];

const server = createServer(async (req, res) => {
  const host = '127.0.0.1:' + server.address().port;
  const u = new URL(req.url, 'http://' + host);
  const send = (code, type, body) => {
    res.writeHead(code, { 'Content-Type': type, 'Cache-Control': 'no-store' });
    res.end(body);
  };
  if (u.pathname === '/') {
    const editorOnly = u.searchParams.has('editor-only');
    const body = editorOnly
      ? '<main id="calendar-dedicated-editor"></main>'
      : '<div class="shell" id="app" data-nav="calendar"><nav class="rail"><div style="padding:8px;font-weight:700">dice</div></nav><main id="phase2-main"><div id="phase2-workspace"></div></main></div>';
    send(200, 'text/html; charset=utf-8', `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/shell.css"><link rel="stylesheet" href="/panels.css"><link rel="stylesheet" href="/nav.css"><link rel="stylesheet" href="/phase2.css"><link rel="stylesheet" href="/calendar.css"><body${editorOnly ? ' data-dedicated-calendar-window="true"' : ''}>${body}<script type="module" src="/boot.js"></script>`);
    return;
  }
  if (u.pathname === '/shell.css') return send(200, 'text/css', shellCss);
  if (u.pathname === '/panels.css') return send(200, 'text/css', panelsCss);
  if (u.pathname === '/nav.css') return send(200, 'text/css', navCss);
  if (u.pathname === '/phase2.css') return send(200, 'text/css', phase2Css);
  if (u.pathname === '/calendar.css') return send(200, 'text/css', calCss);
  if (u.pathname === '/time-grid.js') return send(200, 'text/javascript', timeGrid);
  if (u.pathname === '/calendar-ui.js') return send(200, 'text/javascript', calUi);
  if (u.pathname === '/boot.js') {
    return send(200, 'text/javascript', `
      import { mountCalendar } from '/calendar-ui.js';
      const p = new URLSearchParams(location.search);
      const locale = p.get('locale') || 'en';
      const editorOnly = p.has('editor-only');
      const api = async (method, path, data) => {
        const r = await fetch('/api' + path, {
          method,
          headers: method === 'GET' ? {} : { 'Content-Type': 'application/json' },
          body: method === 'GET' ? undefined : JSON.stringify(data),
        });
        if (!r.ok) throw Error('API error');
        return r.json();
      };
      const root = document.querySelector(editorOnly ? '#calendar-dedicated-editor' : '#phase2-workspace');
      window.__cal = mountCalendar(root, {
        api, locale, zone: 'Asia/Bangkok', actorId: 'u-minh', viewOptions: {},
        onOpenSettings: () => {},
        onOpenEditorWindow: () => { window.__popupRequested = true; return true; },
        loadDirectory: async () => ({ people: [{ id: 'u-jiwon', name: 'Jiwon Park' }] }),
        loadProjects: async () => ({ projects: [{ id: 'p-1', code: 'PRJ-01', name: 'Alpha', archived_at: null }] }),
        editorOnly,
        now: () => new Date('2026-12-13T02:00:00Z'),
      });
    `);
  }
  if (u.pathname === '/api/calendar/view-preferences') return send(200, 'application/json', JSON.stringify({ zone: 'Asia/Bangkok', defaultView: 'week', revision: 1, options: {} }));
  if (u.pathname === '/api/calendars') return send(200, 'application/json', JSON.stringify({ calendars }));
  if (u.pathname === '/api/calendar/events') return send(200, 'application/json', JSON.stringify({ events }));
  if (u.pathname === '/api/calendar/events/ev-1') return send(200, 'application/json', JSON.stringify(events[0]));
  if (u.pathname === '/api/calendar/availability') return send(200, 'application/json', JSON.stringify({ calendars: [{ calendarId: 'cal-1', state: 'known', busy: [events[0].time] }] }));
  if (req.method === 'POST' && u.pathname.endsWith('/events')) return send(200, 'application/json', JSON.stringify({ id: 'ev-new', revision: 1 }));
  send(200, 'application/json', '{}');
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const baseUrl = 'http://127.0.0.1:' + server.address().port;
const chromePath = process.env.DICE_CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let browser;
const pageErrors = [];

try {
  browser = await chromium.launch({ headless: true, executablePath: chromePath });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  page.on('pageerror', (e) => pageErrors.push(e.message));

  const checkHeader = async (vp, locale) => {
    await page.setViewportSize(vp);
    await page.goto(`${baseUrl}/?locale=${locale}`);
    await page.locator('.dc-header .dc-primary:not(:disabled)').waitFor();
    const res = await page.evaluate(() => {
      const header = document.querySelector('.dc-header');
      const hb = header.getBoundingClientRect();
      const items = [...header.children].map((el) => {
        const b = el.getBoundingClientRect();
        let visualLeft = b.left, visualRight = b.right;
        const cs = getComputedStyle(el);
        const clips = ['hidden', 'clip', 'auto', 'scroll'].includes(cs.overflowX);
        if (!clips) {
          const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          let n;
          while ((n = w.nextNode())) {
            if (!n.textContent.trim()) continue;
            const p = n.parentElement;
            if (p && p.closest('details:not([open])') && !p.closest('summary')) continue;
            const r = document.createRange();
            r.selectNodeContents(n);
            const tb = r.getBoundingClientRect();
            if (tb.width > 0) {
              visualLeft = Math.min(visualLeft, tb.left);
              visualRight = Math.max(visualRight, tb.right);
            }
          }
        }
        return {
          cls: el.className || el.textContent.trim(),
          left: b.left, right: b.right, top: b.top, bottom: b.bottom,
          visualLeft, visualRight,
          truncated: el.scrollWidth > el.clientWidth + 1,
          clipped: b.right > innerWidth + 0.5 || visualRight > innerWidth + 0.5 || visualRight > hb.right + 0.5,
        };
      });
      const overlaps = [];
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const a = items[i], b = items[j];
          const ox = Math.min(a.visualRight, b.visualRight) - Math.max(a.visualLeft, b.visualLeft);
          const oy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
          if (ox > 0.5 && oy > 0.5) overlaps.push({ a: a.cls, b: b.cls, ox, oy });
        }
      }
      return {
        headerHeight: hb.height,
        sidebarWidth: document.querySelector('.dc-sidebar').getBoundingClientRect().width,
        toolbarHeight: document.querySelector('.dc-toolbar').getBoundingClientRect().height,
        docOverflow: document.documentElement.scrollWidth > innerWidth,
        overlaps,
        clipped: items.filter((i) => i.clipped),
        newWindowTruncated: items.some((i) => i.cls.includes('dc-new-window') && i.truncated),
      };
    });
    assert.equal(res.overlaps.length, 0, `Header overlap at ${vp.width}x${vp.height} ${locale}: ${JSON.stringify(res.overlaps)}`);
    assert.equal(res.clipped.length, 0, `Header clipped at ${vp.width}x${vp.height} ${locale}: ${JSON.stringify(res.clipped)}`);
    assert.equal(res.newWindowTruncated, false, `.dc-new-window truncated at ${vp.width}x${vp.height} ${locale}`);
    assert.ok(Math.abs(res.headerHeight - 56) <= 1, `Header height drifted: ${res.headerHeight}`);
    assert.ok(Math.abs(res.sidebarWidth - 276) <= 1, `Sidebar width drifted: ${res.sidebarWidth}`);
    assert.ok(Math.abs(res.toolbarHeight - 65) <= 1, `Toolbar height drifted: ${res.toolbarHeight}`);
    assert.equal(res.docOverflow, false, `Document horizontal overflow at ${vp.width}x${vp.height} ${locale}`);
  };

  const checkEditorNoOverlap = async (label) => {
    const res = await page.evaluate(() => {
      const d = document.querySelector('.dc-event-editor[open]');
      const form = d.querySelector('form');
      const body = form.querySelector('.dc-editor-body');
      const actions = form.querySelector('.dc-dialog-actions');
      const checkAt = (pos) => {
        const sb = body.getBoundingClientRect();
        const ab = actions.getBoundingClientRect();
        const db = d.getBoundingClientRect();
        const overlaps = [];
        const peeks = [];
        for (const el of body.querySelectorAll('input:not([hidden]),select:not([hidden]),textarea:not([hidden]),.dc-repeat-note')) {
          if (el.closest('[hidden]')) continue;
          const b = el.getBoundingClientRect();
          if (b.width <= 0 || b.height <= 0) continue;
          const left = Math.max(b.left, sb.left), right = Math.min(b.right, sb.right);
          const top = Math.max(b.top, sb.top), bottom = Math.min(b.bottom, sb.bottom);
          if (right <= left || bottom <= top) continue;
          const ox = Math.min(right, ab.right) - Math.max(left, ab.left);
          const oy = Math.min(bottom, ab.bottom) - Math.max(top, ab.top);
          if (ox > 0.5 && oy > 0.5) overlaps.push({ pos, tag: el.tagName, ox, oy });
          if (bottom > ab.bottom + 0.5) peeks.push({ pos, tag: el.tagName, bottom, footerBottom: ab.bottom });
        }
        const buttons = [...actions.querySelectorAll('button')].map((b) => {
          const bb = b.getBoundingClientRect();
          const hit = document.elementFromPoint(bb.left + bb.width / 2, bb.top + bb.height / 2);
          return { text: b.textContent.trim(), hitSelf: hit === b || b.contains(hit), clipped: bb.bottom > db.bottom + 1 };
        });
        return { overlaps, peeks, buttons };
      };
      body.scrollTop = 0;
      const top = checkAt('top');
      body.scrollTop = Math.floor(body.scrollHeight / 2);
      const mid = checkAt('mid');
      body.scrollTop = body.scrollHeight;
      const bottom = checkAt('bottom');
      body.scrollTop = 0;
      return { hasBody: !!body, top, mid, bottom };
    });
    assert.equal(res.hasBody, true, `${label}: missing .dc-editor-body`);
    for (const pos of ['top', 'mid', 'bottom']) {
      assert.equal(res[pos].overlaps.length, 0, `${label} (${pos}): footer overlaps fields ${JSON.stringify(res[pos].overlaps)}`);
      assert.equal(res[pos].peeks.length, 0, `${label} (${pos}): fields peek below footer ${JSON.stringify(res[pos].peeks)}`);
      assert.ok(res[pos].buttons.every((b) => b.hitSelf && !b.clipped), `${label} (${pos}): footer button occluded/clipped ${JSON.stringify(res[pos].buttons)}`);
    }
  };

  for (const vp of [
    { width: 1366, height: 768 },
    { width: 1536, height: 864 },
    { width: 1920, height: 1080 },
    { width: 1788, height: 653 },
    { width: 1000, height: 653 },
  ]) {
    for (const locale of ['en', 'ko', 'vi']) {
      await checkHeader(vp, locale);
      if (vp.width >= 1366) {
        await page.locator('.dc-header .dc-primary').click();
        await page.locator('.dc-event-editor[open]').waitFor();
        await checkEditorNoOverlap(`default ${vp.width}x${vp.height} ${locale}`);
        await page.locator('.dc-editor-expand').click();
        await checkEditorNoOverlap(`expanded ${vp.width}x${vp.height} ${locale}`);
        await page.locator('.dc-editor-expand').click();
        await page.locator('.dc-initial-repeat select').first().selectOption('daily');
        await checkEditorNoOverlap(`repeat-daily ${vp.width}x${vp.height} ${locale}`);
        await page.keyboard.press('Escape');
        await page.locator('.dc-event-editor[open]').waitFor({ state: 'hidden' });
      }
    }
  }

  // Independent dedicated window (960x680) across EN/KO/VI
  for (const locale of ['en', 'ko', 'vi']) {
    await page.setViewportSize({ width: 960, height: 680 });
    await page.goto(`${baseUrl}/?editor-only&locale=${locale}`);
    await page.locator('#calendar-dedicated-editor .dc-event-editor[open]').waitFor();
    await checkEditorNoOverlap(`popup-960x680 ${locale}`);
    const footer = await page.locator('.dc-event-editor .dc-dialog-actions').evaluate((el) => {
      const [cancel, save] = [...el.children].map((b) => b.getBoundingClientRect());
      return { gap: save.left - cancel.right, y: save.top - cancel.top, right: el.getBoundingClientRect().right - save.right };
    });
    assert.ok(Math.abs(footer.gap - 12) <= 1 && Math.abs(footer.y) <= 1 && Math.abs(footer.right) <= 1, `Popup footer alignment ${locale}: ${JSON.stringify(footer)}`);
  }

  assert.deepEqual(pageErrors, []);
  console.log('PASS calendar-layout-fixes-browser: UIQA-NEON-001 and UIQA-NEON-002 verified across 1366/1536/1920/1788/1000 + 960x680 popup in EN/KO/VI');
} finally {
  if (browser) await browser.close();
  server.closeAllConnections();
  await new Promise((r) => server.close(r));
}
