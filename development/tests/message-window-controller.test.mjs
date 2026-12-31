// B2.0/2.1 at aede7bd. Codex owns the isolated modules and probes, Boram
// owns host QA. M01 service evidence only. B2.2 entry is fixture-only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { createMessageWindowController } from '../apps/web/v018/message-window-controller.js';
import { beginMessagePage, createMessageWindow, reduceMessageWindow } from '../apps/web/ui/message-window-reducer.mjs';
import { createSqliteMessageWindow } from '../services/message-window.mjs';
import { createEvents } from '../services/events.mjs';
import { createMessageState, projectReplyQuote } from '../services/message-state.mjs';
import { createSocial } from '../services/social.mjs';
import { loadDesktopUiRoutes } from '../services/desktop-ui-routes.mjs';
import { createWebUiCache, createWebUiRelease } from '../services/web-ui-cache.mjs';

const identity = Object.freeze({
  actorId: 'me', sessionId: 'login-1', roomId: 'general', epoch: 'a'.repeat(32), generation: 1
});
const id = n => 'abcdef00-0000-4000-8000-' + String(n).padStart(12, '0');
const context = view => ({ publication: view.publication, visible: true, positioned: true, atEnd: true, lastRead: 0 });

// The injected api has the v018 call signature. Only the HTTP boundary is
// simulated. Queries, journal triggers, projections and /social use Phase A.
function fixture(t, count = 1, intercept = (_call, dispatch) => dispatch()) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE rooms(id TEXT PRIMARY KEY);
    CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT);
    CREATE TABLE employee_profiles(user_id TEXT, enabled INTEGER);
    CREATE TABLE member_epochs(room_id TEXT, user_id TEXT, epoch TEXT);
    CREATE TABLE room_reads(room_id TEXT, user_id TEXT, last_seq INTEGER);
    CREATE TABLE messages(seq INTEGER PRIMARY KEY, id TEXT UNIQUE, room_id TEXT,
      sender_id TEXT, client_id TEXT, text TEXT, created_at TEXT, reply_to TEXT);
    CREATE INDEX messages_room_seq ON messages(room_id,seq);
    INSERT INTO rooms VALUES('general');
    INSERT INTO users VALUES('me','Me'),('other','Other');
    INSERT INTO member_epochs VALUES('general','me','${identity.epoch}');
    INSERT INTO room_reads VALUES('general','me',0);
  `);
  const rooms = { member: (r, user) => r === 'general' && ['me', 'other'].includes(user) };
  createMessageState(db);
  const social = createSocial(db, rooms);
  const journal = createEvents(db);
  const project = row => projectReplyQuote(social.project(row, 'me'));
  const windows = createSqliteMessageWindow({ db, rooms, project });
  const insert = db.prepare("INSERT INTO messages VALUES(?,?,'general','other',NULL,?,'2027-01-01',NULL)");
  function add(start, end) {
    db.exec('BEGIN');
    for (let n = start; n <= end; n++) insert.run(n, id(n), 'body ' + n);
    db.exec('COMMIT');
  }
  add(1, count);
  const calls = [];
  const session = { current: identity };
  const query = params => windows.query('general', 'me', params);
  async function api(path, method, body, { signal }) {
    const [route, search] = path.split('?');
    const params = new URLSearchParams(search);
    const call = { route, path, params, method, body, signal };
    calls.push(call);
    return intercept(call, () => {
      if (route === '/api/rooms/general/messages/window') return query(params);
      if (route === '/api/rooms/general/social') return social.snapshot('general', 'me');
      if (route === '/api/rooms/general/events') {
        const page = journal.page('general', params.get('after'));
        return { ...page, events: page.events.map(e => ({ ...e, message: project(e.message) })) };
      }
      throw Error('Unexpected request');
    });
  }
  const create = options => createMessageWindowController({
    enabled: true, identity, currentIdentity: () => session.current, api, ...options
  });
  return { controller: create(), create, session, calls, query, db, add, social };
}

test('B2.0 only around accepts ID alone and binds the server-resolved sequence and visible row', t => {
  const { query } = fixture(t, 200);
  const initial = beginMessagePage(createMessageWindow(identity), {
    direction: 'first_unread', requestId: 'start', identity
  });
  const base = reduceMessageWindow(initial, { type: 'response', request: initial.pending.window,
    response: query({ mode: 'first_unread', limit: 80 }) });
  const input = { direction: 'around', requestId: 'jump', identity, anchorId: id(120).toUpperCase() };
  const waiting = beginMessagePage(base, input);
  const request = waiting.pending.window;
  assert.equal(request.anchorId, id(120));
  assert.equal(request.anchorSeq, undefined);
  const data = query({ mode: 'around', anchor_id: request.anchorId, limit: 80 });
  const finish = response => reduceMessageWindow(waiting, { type: 'response', request, response });
  const ok = finish(data);
  assert.equal(ok.needsSnapshot, false);
  assert.equal(ok.eventCursor, base.eventCursor);
  for (const anchor of [{ id: id(121), seq: 121 }, { id: id(120), seq: 121 }, { id: id(120) }, null]) {
    assert.equal(finish({ ...data, anchor }).needsSnapshot, true);
  }
  for (const flag of ['hidden', 'recalled']) {
    const messages = data.messages.map(m => m.seq === 120 ? { ...m, [flag]: true } : m);
    assert.equal(finish({ ...data, messages }).needsSnapshot, true);
  }
  for (const direction of ['before', 'after']) {
    assert.throws(() => beginMessagePage(base, { ...input, direction }), /anchor/);
    assert.throws(() => beginMessagePage(base, { ...input, direction, anchorId: id(5), anchorSeq: 5 }), /non-edge/);
  }
  for (const anchorId of ['', 'arbitrary', '../escape', undefined]) {
    assert.throws(() => beginMessagePage(base, { ...input, anchorId }), /anchor/);
  }
});

test('disabled by default, no transport, publication or read', async () => {
  let calls = 0;
  const c = createMessageWindowController({ api: () => calls++ });
  for (const result of [c.open(), c.before(), c.after(), c.around(id(4)), c.sync()]) assert.equal(await result, false);
  assert.deepEqual(c.view(), { status: 'disabled', messages: [] });
  assert.equal(c.readTarget(context(c.view())), null);
  assert.equal(calls, 0);
});

test('10k latest uses the snapshot watermark, exact keyset URLs and a 240-row directional bound', async t => {
  const { controller: c, calls } = fixture(t, 10_000);
  assert.equal(await c.open(), true);
  assert.deepEqual(calls.map(x => x.path), [
    '/api/rooms/general/messages/window?mode=latest&limit=80&membership_epoch=' + identity.epoch,
    '/api/rooms/general/events?after=10000', '/api/rooms/general/social'
  ]);
  const first = c.view();
  assert.equal(first.messages.length, 80);
  assert.equal(c.readTarget(context(first)), 10_000);
  first.messages[0].text = 'external mutation';
  assert.equal(c.view().messages[0].text, 'body 9921');
  for (let i = 0; i < 3; i++) assert.equal(await c.before(), true);
  assert.equal(c.view().messages.length, 240);
  assert.equal(c.view().messages[0].seq, 9681);
  assert.equal(c.view().hasNewer, true);
  assert.equal(c.readTarget(context(c.view())), null);
  assert.equal(await c.after(), true);
  assert.equal(c.view().messages.at(-1).seq, 10_000);
  assert.deepEqual(calls.filter(x => x.params.has('anchor_seq')).map(x => x.params.get('anchor_seq')),
    ['9921', '9841', '9761', '9920']);
  assert.ok(calls.every(x => x.method === 'GET' && x.body === undefined && x.signal instanceof AbortSignal));
  assert.ok(calls.every(x => !x.path.includes('login-1') && !x.path.includes('anchor_id')));
  assert.equal(c.readTarget(context(first)), null);
  assert.equal(c.readTarget(context(c.view())), 10_000);
});

test('first_unread, gap arrival, ID-only around and latest use the same scoped cursor', async t => {
  const { controller: c, calls, db, add } = fixture(t, 500);
  db.exec('UPDATE room_reads SET last_seq=100');
  assert.equal(await c.open('first_unread'), true);
  assert.equal(c.view().messages[39].id, id(101));
  assert.equal(c.readTarget(context(c.view())), null);
  add(501, 501);
  assert.equal(await c.sync(), true);
  assert.equal(c.view().eventCursor, 501);
  assert.equal(c.view().messages.at(-1).seq, 141);
  assert.equal(c.readTarget(context(c.view())), null);
  assert.equal(await c.around(id(300).toUpperCase()), true);
  assert.equal(c.view().messages[39].seq, 300);
  const jump = calls.find(x => x.params.get('mode') === 'around');
  assert.deepEqual(Object.fromEntries(jump.params), {
    mode: 'around', limit: '80', membership_epoch: identity.epoch, anchor_id: id(300)
  });
  assert.equal(calls.at(-2).path, '/api/rooms/general/events?after=501');
  assert.equal(c.readTarget(context(c.view())), null);
  assert.equal(await c.open('latest'), true);
  const rendered = context(c.view());
  for (const patch of [{ visible: false }, { atEnd: false }, { positioned: false }, { lastRead: 501 },
    { publication: {} }, { lastRead: undefined }]) assert.equal(c.readTarget({ ...rendered, ...patch }), null);
  assert.equal(c.readTarget(rendered), 501);
  assert.ok(calls.every(x => !x.path.includes('/read')));
});

test('empty cursor zero and bounded journal drain never publish or read a partial batch', async t => {
  const { controller: c, calls, add } = fixture(t, 0);
  assert.equal(await c.open(), true);
  assert.equal(c.view().eventCursor, 0);
  assert.equal(c.readTarget(context(c.view())), null);
  add(1, 305);
  assert.equal(await c.sync(), false);
  assert.deepEqual(c.view(), { status: 'catching_up', messages: [] });
  assert.equal(c.readTarget(context(c.view())), null);
  assert.deepEqual(calls.slice(-3).map(x => x.params.get('after')), ['0', '100', '200']);
  assert.equal(await c.sync(), true);
  assert.equal(calls.at(-2).params.get('after'), '300');
  assert.equal(c.view().messages.length, 240);
  assert.equal(c.readTarget(context(c.view())), 305);
});

// Deliberately ignore AbortSignal to prove that a late response cannot commit.
function pauseOnce(match) {
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  let paused = false;
  return {
    started: started.promise, release: finish.resolve,
    intercept(call, dispatch) {
      const data = dispatch();
      if (paused || !match(call)) return data;
      paused = true;
      started.resolve(call);
      return finish.promise.then(() => data);
    }
  };
}

test('a social-only hide during initial publication supersedes the old refresh without exposing rows', async t => {
  const pause = pauseOnce(x => x.route.endsWith('/social'));
  const { controller: c, social, calls } = fixture(t, 2, pause.intercept);
  const old = c.open();
  const call = await pause.started;
  assert.deepEqual(c.view(), { status: 'loading', messages: [] });
  assert.equal(c.readTarget(context(c.view())), null);
  social.hide('general', 'me', id(1));
  assert.equal(await c.sync(), true);
  assert.ok(call.signal.aborted);
  assert.equal(c.view().messages[0].hidden, true);
  assert.equal(c.view().messages[0].text, '');
  assert.equal(c.view().eventCursor, 2);
  const published = c.view().publication;
  pause.release();
  assert.equal(await old, false);
  assert.equal(c.view().publication, published);
  assert.doesNotMatch(JSON.stringify(c.view()), /body 1/);
  assert.equal(calls.length, 5);
});

test('a superseded snapshot and a closed controller cannot publish or run follow-up requests', async t => {
  const pause = pauseOnce(x => x.params.get('mode') === 'latest');
  const { controller: c, calls } = fixture(t, 200, pause.intercept);
  const old = c.open();
  const first = await pause.started;
  assert.equal(await c.open('first_unread'), true);
  assert.equal(first.signal.aborted, true);
  assert.equal(c.view().messages[0].seq, 1);
  assert.equal(c.view().hasNewer, true);
  pause.release();
  assert.equal(await old, false);
  assert.equal(calls.length, 4);
  const published = context(c.view());
  c.close();
  assert.deepEqual(c.view(), { status: 'closed', messages: [] });
  assert.equal(c.readTarget(published), null);
  assert.equal(await c.open(), false);
  assert.equal(calls.length, 4);
});

test('captured actor, session, room, generation and rejoin epoch gate all async boundaries', async t => {
  for (const [route, patch] of [
    ['window', { actorId: 'other' }], ['events', { sessionId: 'new login' }],
    ['events', { roomId: 'b' }], ['social', { generation: 3 }], ['social', { epoch: 'b'.repeat(32) }]
  ]) {
    const pause = pauseOnce(x => x.route.endsWith(route));
    const { controller: c, session, calls } = fixture(t, 1, pause.intercept);
    const pending = c.open();
    await pause.started;
    const count = calls.length;
    session.current = { ...identity, ...patch };
    pause.release();
    assert.equal(await pending, false);
    assert.deepEqual(c.view(), { status: 'closed', messages: [] });
    session.current = identity;
    assert.equal(await c.sync(), false);
    assert.equal(calls.length, count);
  }
  const { controller: c, session, calls } = fixture(t);
  assert.equal(await c.open(), true);
  const published = context(c.view());
  session.current = null;
  assert.equal(c.readTarget(published), null);
  assert.equal(await c.open(), false);
  assert.equal(calls.length, 3);
});

test('failed visibility and malformed pages fail closed; authorization loss retires the visit', async t => {
  let error;
  const { controller: c, calls } = fixture(t, 100, (call, dispatch) => {
    if (call.route.endsWith('/social') && error) throw error;
    if (call.params.get('mode') === 'before') return { ...dispatch(), membership_epoch: '0'.repeat(32) };
    return dispatch();
  });
  assert.equal(await c.open(), true);
  const published = context(c.view());
  error = new Error('private payload');
  const refreshing = c.sync();
  assert.deepEqual(c.view(), { status: 'loading', messages: [] });
  assert.equal(c.readTarget(published), null);
  assert.equal(await refreshing, false);
  assert.deepEqual(c.view(), { status: 'resnapshot', messages: [] });
  error = null;
  assert.equal(await c.open(), true);
  assert.equal(await c.before(), false);
  assert.deepEqual(c.view(), { status: 'resnapshot', messages: [] });
  assert.equal(calls.at(-1).params.get('mode'), 'before');
  error = Object.assign(new Error('membership changed'), { status: 403 });
  assert.equal(await c.open(), false);
  assert.deepEqual(c.view(), { status: 'closed', messages: [] });
  assert.equal(await c.sync(), false);
});

test('strict room and epoch paths, fresh scope before dispatch, 401 session invalidation', async t => {
  const { create, session, calls } = fixture(t);
  for (const patch of [{ roomId: '../general' }, { roomId: 'general?x' }, { epoch: 'A'.repeat(32) }]) {
    assert.throws(() => create({ identity: { ...identity, ...patch } }), /transport/);
  }
  const stale = create();
  session.current = { ...identity, generation: 2 };
  assert.equal(await stale.open(), false);
  assert.equal(calls.length, 0);
  session.current = identity;
  const denied = create({ api: async () => {
    session.current = null;
    throw Object.assign(Error('unauthorized'), { status: 401 });
  } });
  assert.equal(await denied.open(), false);
  assert.equal(denied.view().status, 'closed');
});

test('real web release contains the exact lazy controller graph with fingerprinted imports', () => {
  const registry = loadDesktopUiRoutes();
  const release = createWebUiRelease(registry);
  // Simulate an older pinned shell with no window graph. Its unversioned
  // routes must not silently serve new bytes. The new import map still works.
  const previous = createWebUiRelease({ ...registry,
    routes: registry.routes.filter(a => !a.route.startsWith('/ui/v018/message-window-')) });
  const cache = createWebUiCache(registry, { capabilities: {}, retained: [previous], legacyBuild: previous.build });
  const imports = JSON.parse(cache.html().toString().match(/<script type="importmap">([^<]+)<\/script>/)[1]).imports;
  assert.equal(release.build, cache.build);
  assert.notEqual(previous.build, cache.build);
  assert.doesNotMatch(release.sourceHtml, /message-window-/);
  const core = readFileSync(registry.resolve('/ui/v018/core.js').path, 'utf8');
  assert.match(core, /await import\('\/ui\/v018\/message-window-controller\.js'\)/);
  assert.match(core, /testBoundedEntry&&loginMode==='fixture'/);
  for (const name of ['init', 'workflow', 'social', 'updates-ui']) {
    assert.doesNotMatch(readFileSync(registry.resolve('/ui/v018/' + name + '.js').path, 'utf8'), /message-window-/);
  }
  for (const name of ['controller', 'reducer', 'transport']) {
    const route = '/ui/v018/message-window-' + name + '.js';
    const bytes = readFileSync(registry.resolve(route).path);
    const digest = createHash('sha256').update(bytes).digest('hex');
    const asset = release.assets.find(a => a.route === route);
    assert.deepEqual(Buffer.from(asset.content, 'base64'), bytes);
    assert.equal(imports[route], route + '?sha256=' + digest);
    const url = new URL(imports[route], 'https://fixture.invalid');
    const res = {
      writeHead(status, headers) { this.status = status; this.headers = headers; },
      end(body) { this.body = body; }
    };
    assert.equal(cache.serve({ method: 'GET', headers: {} }, res, url), true);
    assert.equal(res.status, 200);
    assert.equal(res.headers['Content-Type'], 'text/javascript; charset=utf-8');
    assert.match(res.headers['Cache-Control'], /immutable/);
    assert.deepEqual(res.body, bytes);
    assert.equal(cache.serve({ method: 'GET', headers: {} }, res, new URL(route, url)), true);
    assert.equal(res.status, 404);
    assert.equal(res.headers['Cache-Control'], 'no-store');
    if (name === 'controller') {
      const deps = [...bytes.toString().matchAll(/from '([^']+)'/g)].map(m => new URL(m[1], url).pathname);
      assert.deepEqual(deps, ['/ui/v018/message-window-reducer.js', '/ui/v018/message-window-transport.js']);
      assert.ok(deps.every(path => imports[path]));
    }
  }
});
