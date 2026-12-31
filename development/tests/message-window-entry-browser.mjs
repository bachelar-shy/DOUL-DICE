// B2.2 host probe. The shell, API, authorization, journal and layout are real.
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
  } finally { db.close(); }
}
try {
  const base = await svc.start();
  seed('general', 10000);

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
      if (probe.hold !== id + '/' + endpoint) return res;
      probe.hold = null;
      const json = await res.json();
      probe.heldEdit = json.message?.text;
      const gate = Promise.withResolvers();
      probe.release = gate.resolve;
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
  await page.evaluate(() => { $('timeline').scrollTop = $('timeline').scrollHeight; requestSync(); });
  await page.waitForFunction(() => eventCursor === 10001 && !syncing);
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
  await page.waitForFunction(() => lastRead === 10001);
  await settled('general');
  assert.deepEqual(await rows(), Array.from({ length: 80 }, (_, i) => 9922 + i));
  assert.deepEqual(await reads(), [{ id: 'general', seq: 10001, visible: true }]);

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
  assert.deepEqual(errors, []);
  console.log('PASS B2.2 v018 10k, gap, latest, read gate, reply/outbox, stale visits, invalid responses, hide wake, eviction, revoke/edit and logout');
} finally {
  await browser?.close();
  await svc.close();
  await rm(dir, { recursive: true, force: true });
}
