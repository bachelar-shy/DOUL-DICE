// B2.3a+b host probe. The shell, API, authorization, journal and layout are real.
// Delay parsed responses so cancellation alone cannot pass the stale visit tests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createDice } from '../services/server.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH || 'playwright');
const dir = await mkdtemp(join(tmpdir(), 'dice-entry-'));
const database = join(dir, 'fixture.sqlite');
const svc = createDice({ database, uiVersion: 'v018', standardWebCache: true });
let browser;
function seed(roomId, count) {
  const db = new DatabaseSync(database);
  try {
    db.exec('BEGIN');
    const insert = db.prepare(`INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at)
      VALUES(?,?,'minh',?,?,?)`);
    const now = Date.now();
    for (let n = 1; n <= count; n++) {
      insert.run(randomUUID(), roomId, randomUUID(), 'Entry ' + n, new Date(now - count + n).toISOString());
    }
    db.exec('COMMIT');
    return db.prepare('SELECT id,seq FROM messages WHERE room_id=? ORDER BY seq').all(roomId);
  } finally { db.close(); }
}
function seedInterleaved(roomId, fillerRoomId, count) {
  const db = new DatabaseSync(database);
  try {
    db.exec('BEGIN');
    const insert = db.prepare(`INSERT INTO messages(id,room_id,sender_id,client_id,text,created_at)
      VALUES(?,?,'minh',?,?,?)`);
    const now = Date.now();
    for (let n = 1; n <= count; n++) {
      if (n % 17 === 0) insert.run(randomUUID(), fillerRoomId, randomUUID(), 'Filler ' + n, new Date(now - count + n).toISOString());
      insert.run(randomUUID(), roomId, randomUUID(), 'Entry ' + n, new Date(now - count + n).toISOString());
    }
    db.exec('COMMIT');
    return db.prepare('SELECT id,seq FROM messages WHERE room_id=? ORDER BY seq').all(roomId);
  } finally { db.close(); }
}
try {
  const base = await svc.start();
  const generalSeed = seed('general', 10000);

  async function post(path, data, token) {
    const res = await fetch(base + '/api/' + path, {
      method: 'POST', body: JSON.stringify(data),
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) }
    });
    assert.ok(res.ok, path + ' ' + res.status);
    return res.json();
  }
  const owner = (await post('dev/login', { user: 'minh' })).token;
  const reader = (await post('dev/login', { user: 'jiwon' })).token;
  const group = async name => (await post('rooms', { kind: 'group', name, members: ['jiwon'] }, owner)).room.id;
  const other = await group('Other');
  let paging,pagingSeed,sparsePagingRows,hiddenPagingId;
  await post('rooms/general/read', { seq: 5000 }, reader);
  const send = async (id, text) => (await post('rooms/' + id + '/messages', { client_id: randomUUID(), text }, owner)).message;

  browser = await chromium.launch({ headless: true, executablePath: process.env.DICE_CHROME_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: 1350, height: 860 }, locale: 'en-US' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    window.__diceTestBoundedEntry = true;
    const original = window.fetch.bind(window);
    const updates = Promise.withResolvers();
    window.probe = { calls: [], reads: [], leaks: [], startUpdates: updates.resolve };
    window.fetch = async (path, options) => {
      const url = new URL(path, location.href);
      if (url.pathname === '/api/updates') await updates.promise;
      if (url.pathname === '/api/auth/logout') {
        const res = await original(path, options);
        const logout = Promise.withResolvers();
        probe.finishLogout = logout.resolve;
        await logout.promise;
        return res;
      }
      const match = url.pathname.match(/^\/api\/rooms\/([^/]+)\/(messages\/window|messages\/[\da-f-]+\/edit|messages|events|social|read)$/);
      if (!match) return original(path, options);
      const [, id, endpoint] = match;
      if (endpoint === 'messages/window' && url.searchParams.get('mode') === 'around' && probe.denyAround) {
        probe.denyAround = false;
        probe.deniedAroundCount = (probe.deniedAroundCount || 0) + 1;
        return Response.json({ error: 'Message unavailable' }, { status: 403 });
      }
      if (options?.method === 'POST' && endpoint === 'read') {
        const seq = JSON.parse(options.body).seq;
        const tail = Array.from(rendered.values()).at(-1);
        const box = tail?.block.getBoundingClientRect();
        const viewport = $('timeline').getBoundingClientRect();
        const visible = document.hasFocus() && document.visibilityState === 'visible' && $('app').dataset.nav === 'messages' &&
          getComputedStyle($('timeline')).visibility === 'visible' &&
          !entryPending && atEnd() && tail?.m.seq === seq && box.height > 0 &&
          box.bottom > viewport.top && box.top < viewport.bottom;
        probe.reads.push({ id, seq, visible });
      }
      if (options?.method !== 'POST') probe.calls.push({ id, endpoint, ...Object.fromEntries(url.searchParams) });
      const res = await original(path, options);
      if(endpoint==='messages/window'&&url.searchParams.get('mode')==='around')(probe.aroundStatus??=[]).push({id,anchorId:url.searchParams.get('anchor_id'),status:res.status});
      if (probe.hold !== id + '/' + endpoint) return res;
      probe.hold = null;
      const json = await res.json();
      probe.heldEdit = json.message?.text;
      const gate = Promise.withResolvers();
      probe.release = gate.resolve;
      probe.onHold?.(id + '/' + endpoint, gate.resolve);
      await gate.promise;
      return Response.json(json, { status: res.status });
    };
  });
  const select = id => page.locator('#rooms [data-room="' + id + '"]').click();
  const settled = id => page.waitForFunction(id => room === id && !entryPending && !syncing, id);
  const hold = path => page.evaluate(path => { probe.hold = path; probe.release = null; }, path);
  const paused = () => page.waitForFunction(() => !!probe.release);
  const release = () => page.evaluate(() => probe.release());
  const reads = () => page.evaluate(() => probe.reads);
  const calls = () => page.evaluate(() => probe.calls.splice(0));
  const rows = () => page.evaluate(() => [...rendered.values()].map(x => x.m.seq));
  async function assertResidentIntegrity(expected) {
    const actual = await page.evaluate(() => {
      const indexed = [...renderedReplies.values()].flatMap(set => [...set]);
      return {
        map: [...rendered.values()].map(item => item.m.seq),
        dom: [...$('timeline').querySelectorAll('article.message')].map(node => rendered.get(node.dataset.messageId)?.m.seq),
        last: lastRenderedMessage()?.seq ?? null,
        replies: indexed.length,
        expectedReplies: [...rendered.values()].filter(item => item.m.reply_to).length,
        detached: indexed.filter(item => rendered.get(item.m.id) !== item).length
      };
    });
    assert.deepEqual(actual.map, expected, 'resident map follows accepted chronological window');
    assert.deepEqual(actual.dom, expected, 'resident DOM follows accepted chronological window');
    assert.equal(actual.last, expected.at(-1) ?? null, 'last rendered item is the resident tail');
    assert.equal(actual.replies, actual.expectedReplies, 'reply index contains every resident reply once');
    assert.equal(actual.detached, 0, 'reply index contains no detached evicted nodes');
  }
  const expectWindow = (log, mode, watermark) => {
    const [win, events, social] = log;
    assert.deepEqual(log.filter(x => x.endpoint !== 'read').map(x => x.endpoint),
      ['messages/window', 'events', 'social']);
    assert.equal(win.mode, mode);
    assert.equal(win.limit, '80');
    assert.match(win.membership_epoch, /^[a-f0-9]{32}$/);
    assert.deepEqual(events, { id: 'general', endpoint: 'events', after: String(watermark) });
    assert.equal(social.endpoint, 'social');
  };
  await page.goto(base);
  await page.getByRole('button', { name: 'Continue as Jiwon' }).click();
  await settled('general');
  expectWindow(await calls(), 'first_unread', 10000);
  assert.deepEqual(await rows(), Array.from({ length: 80 }, (_, i) => 4962 + i));
  const marker = page.locator('#timeline .unread-marker');
  assert.equal(await marker.evaluate(node => node.nextElementSibling.querySelector('.bubble').textContent), 'Entry 5001');
  assert.ok(await marker.evaluate(node => Math.abs(node.getBoundingClientRect().top - $('timeline').getBoundingClientRect().top) < 15));
  await send('general', 'Gap arrival');
  await calls();
  await page.evaluate(() => { $('timeline').scrollTop = $('timeline').scrollHeight; requestSync(); });
  await page.waitForFunction(() => eventCursor === 10001 && !syncing);
  const programmaticGapCalls = await calls();
  assert.ok(programmaticGapCalls.every(call => call.endpoint !== 'messages/window'),
    'programmatic bottom positioning cannot trigger an adjacent page request');
  assert.equal((await rows()).at(-1), 5041, 'the live tail cannot bridge the middle gap');
  assert.deepEqual(await reads(), []);

  await select(other);
  await settled(other);
  await page.evaluate(() => setWorkflowPreference('entry', 'latest'));
  await calls();
  await hold('general/social');
  await select('general');
  await paused();
  expectWindow(await calls(), 'latest', 10001);
  assert.equal(await page.locator('#timeline article').count(), 0);
  assert.deepEqual(await reads(), []);
  await page.locator('#nav-contacts').click();
  await release();
  await page.waitForFunction(() => !syncing);
  assert.deepEqual(await reads(), [], 'no read behind another navigation surface');

  await page.locator('#nav-messages').click();
  await page.waitForFunction(() => !syncing && !entryPending && lastRead === 10001);
  assert.deepEqual(await reads(), [{ id: 'general', seq: 10001, visible: true }],
    'returning to Messages reads the visible general tail only after the viewport gate');

  const searchJumpTarget = generalSeed[1000];
  const readsBeforeJump = (await reads()).length;
  await calls();
  assert.equal(await page.evaluate(id => jumpToMessage('general', id, { focusTarget: true }), searchJumpTarget.id), true,
    'a nonresident search result resolves through the authorized around window');
  const searchJumpCalls = await calls();
  const searchAround = searchJumpCalls.find(call => call.endpoint === 'messages/window' && call.mode === 'around');
  assert.equal(searchAround.anchor_id, searchJumpTarget.id);
  assert.ok(await page.locator('#timeline [data-message-id="' + searchJumpTarget.id + '"]').evaluate(node => node.classList.contains('highlight')));
  assert.equal(await page.evaluate(() => document.activeElement?.dataset.messageId), searchJumpTarget.id,
    'keyboard focus follows only the successfully positioned search result');
  assert.equal((await reads()).length, readsBeforeJump, 'historical around positioning does not mark a read');
  await page.evaluate(() => requestSync());
  await page.waitForFunction(() => !syncing);
  await page.waitForTimeout(1700);
  assert.equal(await page.locator('#timeline [data-message-id="' + searchJumpTarget.id + '"]').evaluate(node => node.classList.contains('highlight')), false,
    'ordinary sync turn changes do not strand the highlight past its lifetime');

  const delayedSyncTarget = generalSeed[50], supersedingJumpTarget = generalSeed[2000];
  await hold('general/social');
  await page.evaluate(id => { probe.jumpSyncA = jumpToMessage('general', id); }, delayedSyncTarget.id);
  await paused();
  assert.equal(await page.evaluate(id => jumpToMessage('general', id), supersedingJumpTarget.id), true,
    'a newer same-room jump owns the visit while the first jump waits on social');
  assert.ok(await page.locator('#timeline [data-message-id="' + supersedingJumpTarget.id + '"]').evaluate(node => node.classList.contains('highlight')));
  await release();
  assert.equal(await page.evaluate(() => probe.jumpSyncA), false,
    'releasing the older sync cannot replace the newer positioned target');
  assert.ok(await page.locator('#timeline [data-message-id="' + supersedingJumpTarget.id + '"]').evaluate(node => node.classList.contains('highlight')));
  assert.equal((await reads()).length, readsBeforeJump, 'superseded historical syncs do not issue reads');

  // Real concurrent wake held before A, another wake coalesced during A,
  // then B claims the same visit. The new fresh pass covers earlier wakes.
  await hold('general/social');
  await page.evaluate(()=>{probe.heldSync=sync()});
  await paused();
  await page.evaluate(id=>{probe.heldJumpA=jumpToMessage('general',id)},generalSeed[55].id);
  await page.evaluate(()=>requestSync());
  await page.evaluate(id=>{probe.heldJumpB=jumpToMessage('general',id)},generalSeed[2020].id);
  await release();
  assert.equal(await page.evaluate(()=>probe.heldJumpB),true,'new jump covers previously coalesced sync wake');
  assert.equal(await page.evaluate(()=>probe.heldJumpA),false,'old jump remains superseded');
  assert.ok(await page.locator('#timeline [data-message-id="'+generalSeed[2020].id+'"]').evaluate(node=>node.classList.contains('highlight')));
  assert.equal((await reads()).length,readsBeforeJump,'coalesced historical navigation does not read');

  const otherJumpTarget = await send(other, 'B room jump target');
  await page.evaluate(() => refreshRooms());
  await calls();
  const staleTarget = generalSeed[1500];
  await hold('general/messages/window');
  await page.evaluate(id => { probe.jumpA = jumpToMessage('general', id); }, staleTarget.id);
  await paused();
  assert.equal(await page.evaluate(({roomId,id}) => jumpToMessage(roomId,id), {roomId:other,id:otherJumpTarget.id}), true,
    'jump B supersedes a delayed jump A through a room visit change');
  assert.equal(await page.evaluate(() => room), other);
  assert.equal(await page.evaluate(id => jumpToMessage('general', id), staleTarget.id), true,
    'the final A visit resolves its own around result');
  assert.equal(await page.evaluate(() => room), 'general');
  await release();
  assert.equal(await page.evaluate(() => probe.jumpA), false, 'the first A completion cannot position into the later A visit');
  assert.equal((await reads()).length, readsBeforeJump, 'A–B–A historical jumps do not issue reads');
  assert.ok(await page.locator('#timeline [data-message-id="' + staleTarget.id + '"]').evaluate(node => node.classList.contains('highlight')),
    'the final A visit retains its own positioned and highlighted target');

  const hiddenJumpTarget = generalSeed[200];
  await post('rooms/general/messages/' + hiddenJumpTarget.id + '/hide', {}, reader);
  const readsBeforeHiddenJump = (await reads()).length;
  await calls();
  assert.equal(await page.evaluate(id => jumpToMessage('general', id), hiddenJumpTarget.id), false,
    'a hidden nonresident around result is never positioned');
  const hiddenJumpCalls = await calls();
  assert.ok(hiddenJumpCalls.some(call => call.endpoint === 'messages/window' && call.mode === 'around' && call.anchor_id === hiddenJumpTarget.id));
  assert.ok(await page.evaluate(id => probe.aroundStatus.some(x=>x.anchorId===id&&x.status===409),hiddenJumpTarget.id),'the actual server rejected the hidden around anchor');
  assert.equal(await page.evaluate(id => {const item=rendered.get(id);return !item||(item.m.hidden&&item.bubble.textContent==='')}, hiddenJumpTarget.id), true,'hidden anchor is absent or an empty restricted placeholder');
  assert.equal((await reads()).length, readsBeforeHiddenJump, 'a hidden jump never issues a read');

  const deniedJumpTarget = generalSeed[2500];
  await page.evaluate(() => { probe.denyAround = true; });
  assert.equal(await page.evaluate(id => jumpToMessage('general', id), deniedJumpTarget.id), false,
    'a denied around response has no legacy replay fallback');
  assert.equal(await page.evaluate(() => probe.deniedAroundCount), 1, 'the deterministic 403 reached the around request');
  assert.equal(await page.locator('#timeline article.message').count(), 0,
    'a denied around response withholds the prior protected display');
  assert.equal((await reads()).length, readsBeforeHiddenJump);

  const unreadRoom = await group('Unread anchor precedence fixture');
  const unreadFiller = await group('Unread anchor sequence filler');
  const unreadSeed = seedInterleaved(unreadRoom, unreadFiller, 400);
  await post('rooms/' + unreadRoom + '/read', { seq: unreadSeed[199].seq }, reader);
  await page.evaluate(({ unreadRoom, anchor }) => {
    roomAnchors[unreadRoom] = { id: anchor, offset: 73, bottom: false, updated: Date.now() };
    localStorage.setItem(workflowKey('anchors'), JSON.stringify(roomAnchors));
    setWorkflowPreference('entry', 'previous');
    return refreshRooms();
  }, { unreadRoom, anchor: unreadSeed[20].id });
  await calls();
  await select(unreadRoom);
  await settled(unreadRoom);
  const unreadEntryCalls = await calls();
  assert.equal(unreadEntryCalls.find(call => call.endpoint === 'messages/window')?.mode, 'first_unread');
  assert.equal(unreadEntryCalls.some(call => call.endpoint === 'messages/window' && call.mode === 'around'), false,
    'a saved anchor cannot supersede a real first unread position');
  assert.equal(await page.locator('#timeline .unread-marker').evaluate(node => node.nextElementSibling.dataset.messageId), unreadSeed[200].id);

  const hiddenAnchorRoom = await group('Restricted saved anchor fixture');
  const hiddenAnchorFiller = await group('Restricted anchor sequence filler');
  const hiddenAnchorSeed = seedInterleaved(hiddenAnchorRoom, hiddenAnchorFiller, 400);
  const hiddenAnchor = hiddenAnchorSeed[100];
  await post('rooms/' + hiddenAnchorRoom + '/messages/' + hiddenAnchor.id + '/hide', {}, reader);
  await post('rooms/' + hiddenAnchorRoom + '/read', { seq: hiddenAnchorSeed.at(-1).seq }, reader);
  await page.evaluate(async ({ hiddenAnchorRoom, anchor }) => {
    roomAnchors[hiddenAnchorRoom] = { id: anchor, offset: 61, bottom: false, updated: Date.now() };
    localStorage.setItem(workflowKey('anchors'), JSON.stringify(roomAnchors));
    setWorkflowPreference('entry', 'previous');
    await refreshRooms();
  }, { hiddenAnchorRoom, anchor: hiddenAnchor.id });
  await calls();
  const readsBeforeHiddenAnchor = (await reads()).length;
  await select(hiddenAnchorRoom);
  await settled(hiddenAnchorRoom);
  const hiddenAnchorCalls = await calls();
  const hiddenAnchorWindows = hiddenAnchorCalls.filter(call => call.endpoint === 'messages/window');
  assert.deepEqual(hiddenAnchorWindows.map(call => call.mode), ['first_unread', 'around', 'first_unread'],
    'an authoritative restricted saved anchor is discarded once and recovers through normal entry');
  assert.equal(await page.evaluate(id => Object.hasOwn(roomAnchors, id), hiddenAnchorRoom), false);
  assert.equal(await page.evaluate(() => entryPending || rendered.size === 0), false,
    'restricted saved-anchor recovery leaves a normal resident entry');
  assert.equal((await reads()).length, readsBeforeHiddenAnchor);

  const savedRoom = await group('Saved anchor fixture');
  const savedFiller = await group('Saved anchor sequence filler');
  const savedSeed = seedInterleaved(savedRoom, savedFiller, 400);
  await post('rooms/' + savedRoom + '/read', { seq: savedSeed.at(-1).seq }, reader);
  await page.evaluate(async ({ savedRoom, id }) => {
    roomAnchors[savedRoom] = { id, offset: 73, bottom: false, updated: Date.now() };
    localStorage.setItem(workflowKey('anchors'), JSON.stringify(roomAnchors));
    setWorkflowPreference('entry', 'previous');
    await refreshRooms();
  }, { savedRoom, id: savedSeed[100].id });
  await calls();
  await select(savedRoom);
  await settled(savedRoom);
  const savedAnchorPosition = await page.evaluate(id => {
    const item=rendered.get(id),top=$('timeline').getBoundingClientRect().top;
    return item?item.block.getBoundingClientRect().top-top:null;
  }, savedSeed[100].id);
  assert.ok(savedAnchorPosition !== null && Math.abs(savedAnchorPosition - 73) <= 2,
    'a nonresident previous anchor is resolved around its ID and restores its saved CSS offset');
  assert.ok((await calls()).some(call => call.endpoint === 'messages/window' && call.mode === 'around' && call.anchor_id === savedSeed[100].id));

  const latestRoom = await group('Explicit latest fixture');
  const latestFiller = await group('Explicit latest sequence filler');
  const latestSeed = seedInterleaved(latestRoom, latestFiller, 400);
  await page.evaluate(() => refreshRooms());
  await calls();
  await select(latestRoom);
  await settled(latestRoom);
  assert.equal(await page.getByRole('button', { name: 'Jump to latest messages' }).count(), 1);
  await page.getByRole('button', { name: 'Jump to latest messages' }).click();
  await page.waitForFunction(() => !syncing && !windowVisit.positionPending);
  const latestJumpCalls = await calls();
  assert.ok(latestJumpCalls.some(call => call.endpoint === 'messages/window' && call.mode === 'latest'),
    'explicit latest opens a real latest snapshot rather than inventing a tail');
  assert.equal((await rows()).at(-1), latestSeed.at(-1).seq);
  assert.ok(await page.locator('#timeline').evaluate(node => node.scrollHeight-node.scrollTop-node.clientHeight < 35));
  assert.deepEqual((await reads()).filter(item => item.id === latestRoom),
    [{ id: latestRoom, seq: latestSeed.at(-1).seq, visible: true }],
    'only explicit latest positioning may mark the actual visible latest tail read');

  // Restore the original a+b fixture entry preference after the c scenarios.
  await page.evaluate(()=>setWorkflowPreference('entry','latest'));
  // B2.3a+b: real Chromium layout, sparse positions, three prepends to the
  // 240-row cap, continuation in the opposite direction, and anchor stability.
  paging = await group('Paging fixture');
  const filler = await group('Paging sequence filler');
  pagingSeed = seedInterleaved(paging, filler, 400);
  sparsePagingRows = pagingSeed;
  hiddenPagingId = pagingSeed[349].id;
  {
    const db = new DatabaseSync(database);
    try {
      const updateDate = db.prepare('UPDATE messages SET created_at=?,reply_to=? WHERE id=?');
      for (const [index, row] of pagingSeed.entries()) {
        updateDate.run(index < 200 ? '2026-12-30T12:00:00.000Z' : '2027-01-01T12:00:00.000Z',
          index ? pagingSeed[index - 1].id : null, row.id);
      }
    } finally { db.close(); }
  }
  await post('rooms/' + paging + '/messages/' + hiddenPagingId + '/hide', {}, reader);
  await post('rooms/' + paging + '/read', { seq: pagingSeed.at(-1).seq }, reader);
  await page.evaluate(() => refreshRooms());
  const readsBeforePaging = (await reads()).length;
  await select(paging);
  await settled(paging);
  assert.deepEqual(await rows(), sparsePagingRows.slice(-80).map(row => row.seq));
  await assertResidentIntegrity(sparsePagingRows.slice(-80).map(row => row.seq));
  await page.evaluate(() => {
    const tl = $('timeline');
    for (const [i, node] of [...tl.querySelectorAll('.message')].entries()) {
      if (i % 9 === 0) node.style.minHeight = '138px';
    }
  });
  await calls();
  for (let i = 0; i < 3; i++) {
    await hold(paging + '/messages/window');
    const point = await page.locator('#timeline').evaluate(node => {
      const r = node.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,target=document.elementFromPoint(x,y);
      return { x, y, hitTimeline: target===node||node.contains(target) };
    });
    assert.equal(point.hitTimeline,true,'wheel coordinates hit the measurable timeline');
    await page.mouse.move(point.x, point.y);
    await page.mouse.wheel(0, -100000);
    await paused();
    let userSerial;
    if (i === 0) {
      userSerial = await page.evaluate(() => windowVisit.userMoveSerial);
      await page.evaluate(() => {
        window.__b23WheelEvents = 0;
        window.addEventListener('wheel', event => {
          if (event.isTrusted) window.__b23WheelEvents++;
        }, { capture: true, once: true });
      });
      await page.mouse.move(point.x, point.y);
      await page.mouse.wheel(0, 260);
      await page.waitForFunction(() => window.__b23WheelEvents === 1,
        null, { timeout: 3000 });
      await page.waitForFunction(prior => windowVisit.userMoveSerial > prior, userSerial,
        { timeout: 3000 });
      assert.ok(await page.locator('#timeline').evaluate(node => node.scrollTop > 0),
        'the real wheel input moves the measurable timeline while the page is pending');
    }
    const anchorBefore = await page.evaluate(() => {
      const tl = $('timeline'), top = tl.getBoundingClientRect().top;
      const bounds = tl.getBoundingClientRect();
      const row = [...tl.querySelectorAll('.message')].find(n => {
        const r = n.getBoundingClientRect();return r.bottom > top + .5 && r.top < bounds.bottom - .5;
      });
      return { id: row.dataset.messageId, offset: row.getBoundingClientRect().top - top };
    });
    await release();
    await page.waitForFunction(() => !windowVisit.positionPending && !syncing);
    const anchorAfter = await page.evaluate(id => {
      const tl = $('timeline'), row = rendered.get(id)?.block;
      return row ? row.getBoundingClientRect().top - tl.getBoundingClientRect().top : null;
    }, anchorBefore.id);
    assert.ok(anchorAfter !== null && Math.abs(anchorAfter - anchorBefore.offset) <= 2,
      'each prepend retains its actual first visible block and pixel offset');
    await assertResidentIntegrity(await rows());
  }
  assert.equal((await rows()).length, 240);
  assert.deepEqual(await rows(), sparsePagingRows.slice(-320, -80).map(row => row.seq));
  await assertResidentIntegrity(sparsePagingRows.slice(-320, -80).map(row => row.seq));
  assert.ok((await rows()).every((seq, i, all) => i === 0 || seq > all[i - 1]), 'sparse sequence edges remain ordered');
  const pageCalls = await calls();
  assert.deepEqual(pageCalls.map(x => x.endpoint), Array(3).fill(['messages/window', 'events', 'social']).flat());
  assert.ok(pageCalls.filter(x => x.endpoint === 'messages/window').every(x => x.mode === 'before'));
  assert.equal(await page.locator('#timeline .message').count(), new Set(await rows()).size);
  assert.ok(await page.getByRole('button', {name:'Load newer messages',exact:true}).isVisible());
  assert.ok(await page.getByRole('button', {name:'Jump to latest messages',exact:true}).isVisible());
  await page.getByRole('button', { name: 'Load newer messages' }).click();
  await page.waitForFunction(() => !windowVisit.positionPending && !syncing);
  const continuationCalls = await calls();
  assert.deepEqual(continuationCalls.map(x => x.endpoint), ['messages/window', 'events', 'social']);
  assert.equal(continuationCalls[0].mode, 'after');
  assert.deepEqual(await rows(), sparsePagingRows.slice(-240).map(row => row.seq));
  await assertResidentIntegrity(sparsePagingRows.slice(-240).map(row => row.seq));
  assert.equal(await page.locator('#timeline .message').count(), 240, 'reverse edge evicts to the same cap');
  for (const direction of ['before', 'after']) {
    const anchorCandidates = await page.evaluate(() => {
      const tl=$('timeline'),top=tl.getBoundingClientRect().top;
      return [...tl.querySelectorAll('.message')].filter(node=>{
        const r=node.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>top+.5;
      }).map(node=>({id:node.dataset.messageId,offset:node.getBoundingClientRect().top-top}));
    });
    await page.evaluate(direction => boundedPosition(direction), direction);
    const residents = await rows();
    assert.equal(residents.length, 240);
    await assertResidentIntegrity(residents);
    const survivingAnchor = await page.evaluate(ids => {
      const tl=$('timeline'),top=tl.getBoundingClientRect().top;
      for(const id of ids){const item=rendered.get(id);if(!item)continue;const r=item.block.getBoundingClientRect();if(r.width>0&&r.height>0)return {id,offset:r.top-top}}
      return null;
    }, anchorCandidates.map(item=>item.id));
    const expectedAnchor = anchorCandidates.find(item => item.id === survivingAnchor?.id);
    if(expectedAnchor)assert.ok(Math.abs(survivingAnchor.offset-expectedAnchor.offset)<=2,
      'prepend and reverse eviction preserve a surviving visible anchor within two CSS pixels');
  }
  await page.evaluate(() => { $('timeline').scrollTop = 0; });
  const anchorPair = await page.evaluate(() => {
    const tl = $('timeline'), bounds = tl.getBoundingClientRect();
    return [...tl.querySelectorAll('.message')].filter(node => {
      const r = node.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>bounds.top&&r.top<bounds.bottom;
    }).slice(0, 2).map(node => ({ id: node.dataset.messageId, offset: node.getBoundingClientRect().top - bounds.top }));
  });
  assert.equal(anchorPair.length, 2);
  await hold(paging + '/messages/window');
  await page.evaluate(() => { probe.positionPromise = boundedPosition('before'); });
  await paused();
  await post('rooms/' + paging + '/messages/' + anchorPair[0].id + '/hide', {}, reader);
  await page.evaluate(() => requestSync());
  await release();
  await page.waitForFunction(id => rendered.get(id)?.m.hidden && !windowVisit.positionPending && !syncing, anchorPair[0].id);
  const fallbackOffset = await page.evaluate(id => {
    const tl=$('timeline'),item=rendered.get(id);return item?item.block.getBoundingClientRect().top-tl.getBoundingClientRect().top:null;
  }, anchorPair[1].id);
  assert.ok(fallbackOffset !== null && Math.abs(fallbackOffset - anchorPair[1].offset) <= 2,
    'a delayed wake that hides the first anchor restores the surviving visible neighbor');
  await assertResidentIntegrity(await rows());
  await hold(paging + '/social');
  await page.evaluate(() => {
    probe.positionPromise = boundedPosition('before');
    probe.positionPromise.then(() => { probe.oldPositionSettled = true; });
  });
  await paused();
  await page.evaluate(key => {
    probe.oldPositionRelease = probe.release;
    probe.oldTurn = windowVisit.turn;
    probe.newRelease = null;
    probe.onHold = (held, release) => { if (held === key) probe.newRelease = release; };
    probe.hold = key;
    probe.newSyncPromise = sync();
  }, paging + '/events');
  await page.waitForFunction(() => !!probe.newRelease);
  await page.evaluate(() => probe.oldPositionRelease());
  await page.waitForFunction(() => probe.oldPositionSettled === true);
  assert.ok(await page.evaluate(() => syncing && windowVisit.turn > probe.oldTurn),
    'a stale position completion cannot clear the newer sync ownership');
  await page.evaluate(() => probe.newRelease());
  await page.waitForFunction(() => !syncing && !windowVisit.positionPending);
  await page.evaluate(() => { probe.onHold = null; });
  assert.equal(await page.evaluate(() => [...$('timeline').querySelectorAll('.date-separator')].every((node, i, all) => !i || node.previousElementSibling?.classList.contains('message'))), true);
  assert.ok(await page.locator('#timeline .date-separator').count() >= 1, 'date boundary is rebuilt after page merges');
  if (!await page.evaluate(id => rendered.has(id), hiddenPagingId)) {
    assert.equal((await rows()).includes(sparsePagingRows[349].seq), false,
      'the restricted row was legitimately evicted by the 240-resident prepend cap');
    const target = { id: hiddenPagingId, seq: sparsePagingRows[349].seq };
    let boundary = await page.evaluate(id => {
      const view = windowVisit.controller.view(), rows = view.messages;
      return { first: rows[0] && { id: rows[0].id, seq: rows[0].seq },
        last: rows.at(-1) && { id: rows.at(-1).id, seq: rows.at(-1).seq },
        hasNewer: view.hasNewer, hasOlder: view.hasOlder, resident: rows.some(row => row.id === id) };
    }, hiddenPagingId);
    console.log(JSON.stringify({ fixture: 'restricted-row-boundary', target, boundary }));
    let pages = 0;
    while (!boundary.resident && boundary.hasNewer && pages < sparsePagingRows.length) {
      await calls();
      const prior = boundary.last;
      await page.evaluate(() => { probe.repagePromise = boundedPosition('after'); });
      await page.waitForFunction(() => !windowVisit.positionPending && !syncing);
      const repageCalls = await calls();
      assert.deepEqual(repageCalls.map(call => call.endpoint), ['messages/window', 'events', 'social']);
      assert.equal(repageCalls[0].mode, 'after', 'each recovery page follows the actual newer edge');
      boundary = await page.evaluate(id => {
        const view = windowVisit.controller.view(), rows = view.messages;
        return { first: rows[0] && { id: rows[0].id, seq: rows[0].seq },
          last: rows.at(-1) && { id: rows.at(-1).id, seq: rows.at(-1).seq },
          hasNewer: view.hasNewer, hasOlder: view.hasOlder, resident: rows.some(row => row.id === id) };
      }, hiddenPagingId);
      assert.ok(boundary.last.seq > prior.seq, 'each adjacent after page advances the actual resident sequence edge');
      console.log(JSON.stringify({ fixture: 'restricted-row-boundary', target, prior, boundary }));
      pages++;
    }
    assert.ok(boundary.resident, 'the hidden row must be reachable before the actual newer tail');
  }
  assert.ok((await rows()).includes(sparsePagingRows[349].seq), 'the hidden row is resident again after its authorized adjacent page');
  assert.equal(await page.evaluate(id => rendered.get(id)?.m.hidden, hiddenPagingId), true, 'restricted row stays a placeholder across paging');
  assert.equal(await page.evaluate(id => rendered.get(id)?.bubble.textContent, hiddenPagingId), '',
    're-paging never restores the restricted message body');
  assert.equal((await reads()).length, readsBeforePaging, 'historical paging and continuation never issue reads');

  const underflow = await group('Hidden underflow fixture');
  const underflowFiller = await group('Hidden underflow sequence filler');
  const underflowSeed = seedInterleaved(underflow, underflowFiller, 400);
  {
    const db = new DatabaseSync(database);
    try {
      const hide = db.prepare('INSERT INTO message_visibility(message_id,user_id) VALUES(?,\'jiwon\')');
      for (const row of underflowSeed.slice(80)) hide.run(row.id);
    } finally { db.close(); }
  }
  await post('rooms/' + underflow + '/read', { seq: underflowSeed.at(-1).seq }, reader);
  await page.evaluate(() => refreshRooms());
  await calls();
  await hold(underflow + '/messages/window');
  await select(underflow);
  await paused();
  await page.locator('#nav-contacts').click();
  await page.waitForFunction(() => $('app').dataset.nav === 'contacts');
  const inactiveGeometry = await page.evaluate(() => {
    const timeline=$('timeline'),chat=document.querySelector('.chat'),panel=$('message-list-panel');
    const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
    return {nav:$('app').dataset.nav,contactsCurrent:$('nav-contacts').getAttribute('aria-current'),
      timeline:rect(timeline),timelineClient:[timeline.clientWidth,timeline.clientHeight],
      timelineDisplay:getComputedStyle(timeline).display,timelineVisibility:getComputedStyle(timeline).visibility,
      chat:rect(chat),chatDisplay:getComputedStyle(chat).display,messageListPanelHidden:panel.classList.contains('hidden'),
      messageListPanelDisplay:getComputedStyle(panel).display};
  });
  console.log(JSON.stringify({fixture:'inactive-underflow-viewport',...inactiveGeometry}));
  assert.equal(inactiveGeometry.nav,'contacts','the authenticated fixture navigated through its visible Contacts control');
  assert.equal(inactiveGeometry.contactsCurrent,'page','the real navigation control reports Contacts as current');
  assert.ok(inactiveGeometry.nav!=='messages'||inactiveGeometry.timelineClient[0]===0||inactiveGeometry.timelineClient[1]===0,
    'the actual navigation state or measurable viewport makes automatic underflow ineligible');
  await release();
  await page.waitForFunction(id => room === id && !syncing, underflow);
  const backgroundWindows = (await calls()).filter(call => call.endpoint === 'messages/window');
  assert.deepEqual(backgroundWindows.map(call => call.mode), ['latest'],
    'an inactive Contacts viewport never runs older underflow pages');
  assert.equal(await page.evaluate(() => windowVisit.underflowAutoPages), 0);
  await page.locator('#nav-messages').click();
  await page.waitForFunction(id => room === id && !syncing && !entryPending, underflow);
  assert.deepEqual(await rows(), underflowSeed.slice(-320, -80).map(row => row.seq),
    'bounded underflow stops after three older pages at 240 resident rows');
  assert.equal(await page.locator('#timeline .message:visible').count(), 0, 'hidden rows have zero layout and are not anchor candidates');
  assert.equal(await page.getByRole('button', { name: 'Load older messages' }).count(), 1,
    'the exhausted underflow budget exposes an explicit older continuation');
  assert.equal(await page.getByRole('button', { name: 'Load newer messages' }).count(), 1,
    'the evicted hidden tail remains explicitly reachable');
  await page.getByRole('button', { name: 'Load older messages' }).click();
  await page.waitForFunction(() => !windowVisit.positionPending && !syncing);
  assert.deepEqual(await rows(), underflowSeed.slice(0, 240).map(row => row.seq));
  assert.ok(await page.locator('#timeline .message:visible').count() > 0,
    'explicit continuation reaches older visible residents');
  assert.ok(await page.locator('#timeline .message.grouped').count() > 0,
    'grouping boundaries are rebuilt after older continuation');
  assert.equal(await page.getByRole('button', { name: 'Load older messages' }).count(), 0);
  await assertResidentIntegrity(underflowSeed.slice(0, 240).map(row => row.seq));

  const shallow = await group('Single visible underflow fixture');
  const shallowFiller = await group('Single visible sequence filler');
  const shallowSeed = seedInterleaved(shallow, shallowFiller, 400);
  {
    const db = new DatabaseSync(database);
    try {
      const hide = db.prepare('INSERT INTO message_visibility(message_id,user_id) VALUES(?,\'jiwon\')');
      for (const row of shallowSeed.slice(321)) hide.run(row.id);
    } finally { db.close(); }
  }
  await post('rooms/' + shallow + '/read', { seq: shallowSeed.at(-1).seq }, reader);
  await page.evaluate(() => refreshRooms());
  await select(shallow);
  await settled(shallow);
  assert.deepEqual(await rows(), shallowSeed.slice(-160).map(row => row.seq),
    'one visible non-scrollable row triggers bounded older recovery');
  const shallowGeometry = await page.evaluate(() => ({
    visible: $('timeline').querySelectorAll('.message:not(.hidden-message)').length,
    scrollable: $('timeline').scrollHeight > $('timeline').clientHeight + 1
  }));
  assert.ok(shallowGeometry.visible > 1 && shallowGeometry.scrollable);
  assert.equal(await page.getByRole('button', { name: 'Load older messages' }).count(), 0,
    'a scrollable resident window uses its normal older edge');
  await select('general');
  await settled('general');
  await page.locator('#nav-messages').click();
  await page.waitForFunction(() => lastRead === 10001);
  await settled('general');
  assert.deepEqual(await rows(), Array.from({ length: 80 }, (_, i) => 9922 + i));
  assert.deepEqual(await reads(), [
    { id: 'general', seq: 10001, visible: true },
    { id: latestRoom, seq: latestSeed.at(-1).seq, visible: true }
  ],'only the original general tail and explicit latest scenario have issued reads');

  await page.locator('#timeline .bubble').filter({ hasText: /^Gap arrival$/ }).click({ button: 'right' });
  await page.locator('#message-menu').getByRole('menuitem', { name: 'Reply', exact: true }).click();
  await page.locator('#text').fill('Reply from the window');
  await page.locator('#send').click();
  const replyRow = page.locator('#timeline .message').filter({ hasText: 'Reply from the window' });
  await replyRow.locator('.reply-quote').filter({ hasText: /^Minh: Gap arrival$/ }).waitFor();
  await settled('general');
  assert.deepEqual(await page.evaluate(() => queueOp('inspect')), [], 'durable outbox acknowledged');

  // Keep a record of even transient DOM publications during delayed responses.
  await page.evaluate(() => {
    new MutationObserver(records => {
      for (const record of records) for (const node of record.addedNodes) {
        if (probe.forbidden && node.textContent.includes(probe.forbidden)) probe.leaks.push(probe.forbidden);
      }
    }).observe($('timeline'), { childList: true, subtree: true });
  });
  const forbid = text => page.evaluate(text => { probe.forbidden = text; }, text);
  const stale = await send(other, 'Obsolete visit');
  await forbid(stale.text);
  await hold(other + '/social');
  await select(other);
  await paused();
  await select('general');
  await post('rooms/' + other + '/messages/' + stale.id + '/edit',
    { edit_id: randomUUID(), expected_revision: 0, text: 'Second visit' }, owner);
  await select(other);
  await release();
  await settled(other);
  await page.locator('#timeline').getByText('Second visit', { exact: true }).waitFor();
  await select('general');
  await settled('general');

  for (const status of [200, 403, 404, 501]) {
    await calls();
    const priorReads = await reads();
    const url = target => target.pathname === '/api/rooms/' + other + '/messages/window';
    await page.route(url, route => route.fulfill({ status, json: status === 200 ? { messages: [] } : { error: 'Denied' } }));
    const intercepted = page.waitForResponse(response => url(new URL(response.url())));
    await select(other);
    await intercepted;
    await page.waitForFunction(() => !syncing);
    assert.deepEqual(await rows(), []);
    assert.deepEqual(await reads(), priorReads);
    const log = (await calls()).filter(x => x.id === other);
    assert.ok(log.length && log.every(x => x.endpoint === 'messages/window'), 'no replay on failure');
    await page.unroute(url);
    await select('general');
    await settled('general');
  }

  // A reply outlives the source row. The subsequent hide must also invalidate
  // the draft references, without silently turning this into a normal send.
  const burst = await group('Eviction');
  const source = await send(burst, 'Evicted source');
  const removable = await group('Retiring editor');
  const own = (await post('rooms/' + removable + '/messages', { client_id: randomUUID(), text: 'My original' }, reader)).message;
  await page.evaluate(() => refreshRooms());
  await select(burst);
  await settled(burst);
  await page.locator('#timeline .bubble').click({ button: 'right' });
  await page.locator('#message-menu').getByRole('menuitem', { name: 'Reply', exact: true }).click();
  await page.locator('#text').fill('Preserve this draft');
  assert.equal(await page.evaluate(() => reply.text), source.text);
  seed(burst, 240);
  await page.evaluate(() => sync());
  await settled(burst);
  assert.equal((await rows()).length, 240);
  assert.equal(await page.evaluate(id => rendered.has(id), source.id), false);
  await post('rooms/' + burst + '/messages/' + source.id + '/hide', {}, reader);
  await page.evaluate(() => sync());
  await settled(burst);
  const retained = await page.evaluate(() => JSON.stringify([
    reply, drafts.get(room), sessionStorage.getItem(draftStorageKey()), $('reply-context').textContent
  ]));
  for (const secret of [source.id, source.text, source.sender_name]) assert.ok(!retained.includes(secret));
  assert.ok(await page.evaluate(() => reply?.pending && $('send').disabled));
  await page.locator('#cancel-reply').click();
  assert.equal(await page.locator('#text').inputValue(), 'Preserve this draft');
  assert.equal(await page.locator('#send').isEnabled(), true);

  // Hold a successful edit while the membership disappears. Pause the first
  // outbox await so a late editor continuation races the exact teardown seam.
  await select(removable);
  await settled(removable);
  await hold(removable + '/messages/' + own.id + '/edit');
  await page.evaluate(id => openEditor(id), own.id);
  await page.locator('.message-editor textarea').fill('Late edit response');
  const oldGeneration = await page.evaluate(() => {
    probe.edit = document.querySelector('.message-editor').onsubmit(new Event('submit'));
    return generation;
  });
  await paused();
  assert.equal(await page.evaluate(() => probe.heldEdit), 'Late edit response');
  await forbid('Late edit response');
  await post('rooms/' + removable + '/management', { action: 'remove', user_id: 'jiwon' }, owner);
  await page.evaluate(() => {
    const original = queueOp, gate = Promise.withResolvers();
    queueOp = async (...args) => {
      if (args[0] === 'block-room') {
        queueOp = original;
        probe.unblock = gate.resolve;
        await gate.promise;
      }
      return original(...args);
    };
    probe.cleanup = refreshRooms();
  });
  await page.waitForFunction(() => !!probe.unblock);
  assert.ok(await page.evaluate(g => generation > g && !rendered.size, oldGeneration));
  await page.evaluate(() => { probe.release(); return probe.edit; });
  assert.deepEqual(await rows(), []);
  assert.equal(await page.locator('#timeline article').count(), 0);
  await page.evaluate(() => { probe.unblock(); return probe.cleanup; });
  assert.equal(await page.locator('#rooms [data-room="' + removable + '"]').count(), 0);
  await select('general');
  await settled('general');

  // Resume the real authenticated long poll. Invalidate a completed but delayed
  // social response via the private hide endpoint (no journal event).
  await page.evaluate(() => probe.startUpdates());
  await page.waitForFunction(() => updateRevision && !syncing);
  const revision = await page.evaluate(() => updateRevision.revision);
  await forbid('Second visit');
  await hold(other + '/social');
  await select(other);
  await paused();
  await post('rooms/' + other + '/messages/' + stale.id + '/hide', {}, reader);
  await page.waitForFunction(rev => updateRevision.revision > rev, revision);
  await settled(other);
  assert.equal(await page.evaluate(id => rendered.get(id)?.m.hidden, stale.id), true,
    'a real wake publishes fresh visibility before the stale response completes');
  await release();
  await settled(other);
  assert.equal(await page.evaluate(id => rendered.get(id)?.m.hidden, stale.id), true);
  assert.deepEqual(await page.evaluate(() => probe.leaks), []);

  const revoked = await send(other, 'Remove this room');
  await page.locator('#timeline').getByText(revoked.text, { exact: true }).waitFor();
  await post('rooms/' + other + '/management', { action: 'remove', user_id: 'jiwon' }, owner);
  await page.waitForFunction(id => !rooms.some(r => r.id === id) && room !== id, other);
  assert.equal(await page.locator('#timeline [data-message-id="' + revoked.id + '"]').count(), 0);
  assert.ok((await reads()).every(x => x.visible));

  // A pending visibility refresh hides the timeline. Logging out must clear it
  // before restoring visibility, even while the actual logout response waits.
  await page.evaluate(() => updateController.abort());
  await select('general');
  await settled('general');
  await hold('general/social');
  await page.evaluate(() => { probe.pending = sync(); });
  await paused();
  assert.ok(await page.evaluate(() => rendered.size && getComputedStyle($('timeline')).visibility === 'hidden'));
  assert.ok(await page.evaluate(id => {
    probe.target = rooms.find(r => r.id === id);
    $('logout').click();
    return !!probe.target && !rendered.size && !$('timeline').textContent;
  }, burst));
  await page.waitForFunction(() => !!probe.finishLogout);
  await calls();
  await page.evaluate(async () => {
    choose(probe.target);
    probe.release();
    await probe.pending;
    await sync();
  });
  assert.deepEqual(await calls(), []);
  assert.ok(await page.evaluate(() => !windowVisit && !rendered.size && !$('timeline').textContent));
  await page.evaluate(() => probe.finishLogout());
  await page.getByRole('button', { name: 'Continue as Jiwon' }).waitFor();
  const legacyPage = await browser.newPage({ viewport: { width: 1350, height: 860 }, locale: 'en-US' });
  const legacyCalls = [];
  legacyPage.on('request',req=>{const u=new URL(req.url());if(u.pathname.startsWith('/api/rooms/'))legacyCalls.push(u.pathname)});
  await legacyPage.goto(base);
  await legacyPage.getByRole('button', { name: 'Continue as Jiwon' }).click();
  // A new session selects the most recent accessible chat, not necessarily General.
  await legacyPage.waitForFunction(() => person && !!room && !entryPending && !syncing);
  assert.deepEqual(await legacyPage.evaluate(() => ({ enabled: boundedEntryEnabled(), visit: windowVisit })),
    { enabled: false, visit: null }, 'B2.3c remains off when the fixture switch is absent');
  assert.ok(legacyCalls.some(path=>path.endsWith('/events')),'default-off session actually fetches legacy events');
  assert.ok(!legacyCalls.some(path=>path.endsWith('/messages/window')),'default-off session never requests a bounded window');
  await legacyPage.close();
  assert.deepEqual(errors, []);
  console.log('PASS B2.2 v018 10k, gap, latest, read gate, reply/outbox, stale visits, invalid responses, hide wake, eviction, revoke/edit and logout');
} finally {
  await browser?.close();
  await svc.close();
  await rm(dir, { recursive: true, force: true });
}
