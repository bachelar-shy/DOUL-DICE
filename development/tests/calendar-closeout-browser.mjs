// Isolated desktop module only. The three viewport widths follow the source
// resize order. Chrome CSS pixels do not calibrate the original host rail.
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {expandRecurrence} from '../services/calendar/recurrence-rules.mjs';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {actor, calendar, clock, events, zone} from '../../residual-output/fixtures.mjs';

const output = new URL('../../closeout/calendar-screens/', import.meta.url);
const today = '2026-12-08';
const single = {...events[1], title:'Focus', canEdit:true};
const collisions = ['C1','C2','C3'].map(id => ({
  ...events[1], id, title:id,
  time:{allDay:false, zone, startsAt:'2026-12-09T09:00:00+07:00', endsAt:'2026-12-09T11:00:00+07:00'}
}));
const allDay = {allDay:true, zone, startDate:today, endDateExclusive:'2026-12-10'};
const occurrences = expandRecurrence(allDay, {frequency:'weekly', count:2, weekdays:[2]}, '2026-12-31')
  .map(item => ({...events[0], ...item, id:'repeat', title:'Two days'}));
const extra = ['A','B','C','D'].map(id => ({
  ...events[0], id, title:id, time:{...allDay, endDateExclusive:'2026-12-09'}
}));
const fixture = calendar([single, ...collisions]);
const guest = {id:'qa-guest', name:'Test Guest'};
const availability = [];
function route(req) {
  if (req.method !== 'GET') return fixture.read(req); // rejects and records all writes
  const path = req.url.pathname.replace('/api/phase2/v1','');
  if (path === '/calendar/test-directory') return {people:[guest]};
  if (path === '/calendar/availability') {
    const ids = req.url.searchParams.getAll('calendarId');
    availability.push(ids);
    return {calendars:ids.map(calendarId => ({
      calendarId, state:'known', busy:calendarId === 'guest-cal' ? [single.time] : []
    }))};
  }
  const result = fixture.read(req);
  if (path === '/calendar/events') {
    const from = req.url.searchParams.get('startDate'), until = req.url.searchParams.get('endDateExclusive');
    result.events.push(...[...occurrences, ...extra].filter(({time}) =>
      time.startDate < until && time.endDateExclusive > from));
  }
  if (path === '/calendars') result.calendars.push({
    id:'guest-cal', ownerId:guest.id, kind:'personal', name:'Guest', zone, permission:'busy'
  });
  return result;
}

await withModuleBrowser({actor, route}, async (page, base) => {
  await mkdir(output, {recursive:true});
  const capture = name => page.screenshot({path:fileURLToPath(new URL(name+'.png', output))});
  const resize = width => page.setViewportSize({width,height:653});
  const focused = el => el.evaluate(node => document.activeElement === node);
  const button = (root,name) => root.getByRole('button',{name,exact:true});
  const grid = page.locator('.dc-grid');
  const day = date => grid.locator('.dc-day[data-date="'+date+'"]');
  const event = grid.locator('.dc-timed[data-event-id=E2]');
  const ids = locator => locator.evaluateAll(nodes => nodes.map(el => el.dataset.eventId));
  const repeats = () => grid.locator('.dc-event[data-event-id=repeat]').evaluateAll(
    nodes => nodes.map(node => node.closest('.dc-day').dataset.date));
  const waitGrid = (mode,anchor) => page.locator('.dc-grid[data-mode='+mode+'][data-anchor="'+anchor+'"]').waitFor();
  const selectMode = async (mode,count) => {
    const control = button(page.locator('.dc-modes'),mode);
    await control.click();
    await waitGrid(mode.toLowerCase(),today);
    assert.equal(await grid.locator('.dc-day').count(),count);
    assert.equal(await page.locator('.dc-modes [aria-pressed=true]').innerText(),mode);
    assert.ok(await focused(control));
  };
  await resize(1788);
  await page.goto(base+'/?'+new URLSearchParams({reference:'',actor,locale:'en','fixture-now':clock,directory:''}));
  await event.waitFor();
  assert.deepEqual(await repeats(),[today,'2026-12-09']);
  const toggle = grid.locator('.dc-all-day-toggle');
  const list = day(today).locator('.dc-all-day');
  const initial = await list.boundingBox();
  assert.ok(await list.evaluate(el => el.scrollHeight > el.clientHeight));
  await toggle.press('Enter');
  assert.equal(await toggle.getAttribute('aria-expanded'),'true');
  const expanded = await list.boundingBox();
  assert.ok(expanded.height > initial.height);
  assert.ok(await focused(toggle));
  await capture('expanded');
  await toggle.press('Space');
  assert.equal(await toggle.getAttribute('aria-expanded'),'false');
  assert.deepEqual(await list.boundingBox(),initial);

  const head = day(today).locator('.dc-day-head');
  const pinned = await head.boundingBox();
  const before = await event.boundingBox();
  await grid.hover();
  await page.mouse.wheel(0,288);
  await page.waitForFunction(() => document.querySelector('.dc-grid').scrollTop >= 280);
  assert.deepEqual(await head.boundingBox(),pinned);
  assert.deepEqual(await list.boundingBox(),initial);
  assert.ok((await event.boundingBox()).y < before.y - 275);
  await event.focus();
  const scroll = await grid.evaluate(el => el.scrollTop);
  const observations = [];
  for (const width of [1788,1400,1000,1788]) {
    await resize(width);
    // The three-event group forces an observable lane threshold transition.
    const narrow = width === 1000;
    await grid.locator(narrow ? '.dc-overflow-events' : '.dc-timed[data-event-id=C3]').waitFor();
    assert.ok(await focused(event),'Lost event focus at '+width);
    assert.equal(await grid.evaluate(el => el.scrollTop),scroll);
    assert.equal(await grid.locator('.dc-day').count(),7);
    const box = await event.evaluate(el => {
      const r = el.getBoundingClientRect(), track = el.parentElement.getBoundingClientRect();
      const line = el.parentElement.querySelector('.dc-current-time').getBoundingClientRect();
      return {width:innerWidth, x:r.x, y:r.y, w:r.width, h:r.height, top:r.y-track.y,
        now:line.y-track.y, title:el.title, color:getComputedStyle(el).backgroundColor,
        clipped:el.scrollHeight>el.clientHeight||el.scrollWidth>el.clientWidth,
        hit:el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))};
    });
    assert.equal(box.title,'09:00 · Focus');
    assert.equal(box.top,9*48);
    assert.equal(box.h,2*48);
    assert.ok(Math.abs(box.now-9.5*48)<1);
    assert.ok(box.hit && !box.clipped);
    await capture('week-'+width+'-'+observations.length);
    observations.push(box);
    if (narrow) {
      await page.keyboard.press('Enter');
      const detail = page.locator('.dc-event-detail[open]');
      assert.equal(await detail.locator('.dc-detail-time').innerText(),'2026-12-08 09:00 - 2026-12-08 11:00');
      await page.keyboard.press('Escape');
      assert.ok(await focused(event),'Escape did not restore the event immediately');
      await grid.locator('.dc-overflow-events').press('Enter');
      const dense = page.locator('.dc-dense-dialog[open]');
      await dense.waitFor();
      assert.deepEqual(await ids(dense.locator('.dc-event')),['C1','C2','C3']);
      await page.keyboard.press('Escape');
      await event.focus();
    }
  }
  console.log(JSON.stringify({browser:page.context().browser().version(),scroll,observations}));

  const handle = grid.locator('.dc-resize-handle[data-event-id=E2]');
  const rect = await handle.boundingBox();
  await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2);
  await page.mouse.down();
  try {
    await page.mouse.move(rect.x+rect.width/2,rect.y+rect.height/2+24);
    assert.equal(await grid.locator('.dc-resize-preview:visible').innerText(),'09:00 - 11:30');
    await page.keyboard.press('Escape');
    assert.ok(await focused(handle));
  } finally { await page.mouse.up(); }
  assert.equal(await grid.locator('.dc-resize-preview:visible').count(),0);
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal((await event.boundingBox()).height,96);

  await selectMode('Day',1);
  await selectMode('Month',35);
  assert.deepEqual(await repeats(),[today,'2026-12-09','2026-12-15','2026-12-16']);
  await day(today).locator('.dc-month-more').click();
  const popup = page.locator('.dc-month-detail[open]');
  assert.deepEqual(await ids(popup.locator('.dc-event')),['repeat','A','B','C','D','E2']);
  await page.keyboard.press('Escape');
  for (const [name,anchor,count] of [
    ['Previous','2026-11-01',42],['Next','2026-12-01',35],
    ['Next','2027-01-01',35],['Next','2027-02-01',28],['Today',today,35]
  ]) {
    const control = button(page.locator('.dc-toolbar'),name);
    await control.click();
    await waitGrid('month',anchor);
    assert.equal(await grid.locator('.dc-day').count(),count);
    assert.ok(await focused(control));
    assert.equal(await page.locator('.dc-mini-day[aria-pressed=true]').getAttribute('aria-label'),anchor);
  }
  await selectMode('Week',7);
  assert.deepEqual(await repeats(),[today,'2026-12-09']);
  const create = page.locator('.dc-header .dc-primary');
  await create.click();
  const editor = page.locator('.dc-event-editor[open]');
  await editor.getByLabel('Title',{exact:true}).fill('Discard this fixture');
  await editor.getByRole('searchbox').fill('Test Guest');
  await button(editor,guest.name).click();
  const busy = editor.locator('[data-attendee-id=qa-guest] [data-coverage=partial] .dc-availability-busy');
  assert.match(await busy.getAttribute('title'),/^09:00 - 11:00/);
  assert.deepEqual(availability.at(-1),['guest-cal']);
  await button(editor,'Remove Test Guest').click();
  await editor.locator('[data-coverage=selected-calendar]').first().waitFor();
  assert.equal(await editor.locator('.dc-guest-line').count(),0);
  await button(editor,'Cancel').click();
  await editor.waitFor({state:'detached'});
  assert.ok(await focused(create));
  await create.click();
  assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),'');
  await page.keyboard.press('Escape');
  await editor.waitFor({state:'detached'});
  assert.deepEqual(fixture.denied,[]);
  console.log('PASS calendar closeout · synthetic module · resize, focus, overflow, resize cancellation, month boundaries and guest removal · zero writes');
});
