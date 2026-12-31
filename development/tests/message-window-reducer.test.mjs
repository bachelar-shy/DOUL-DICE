// B1 regression backlog at 45013346. Codex owns this suite and the isolated
// web reducer. Opus supplied the original counterexamples. Boram owns host QA.
// Synthetic DICE service evidence only (M01, ADR-007), no UI or parity claim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { buildWindowResponse, createSqliteMessageWindow } from '../services/message-window.mjs';
import { createEvents } from '../services/events.mjs';
import { createMessageState, projectReplyQuote } from '../services/message-state.mjs';
import { createSocial } from '../services/social.mjs';
import {
  createMessageWindow, beginMessagePage, reduceMessageWindow, messageWindowReadTarget as readTarget,
  MESSAGE_WINDOW_LIMIT, MESSAGE_WINDOW_PAGE_SIZE
} from '../apps/web/ui/message-window-reducer.mjs';

const identity = { actorId: 'me', sessionId: 'visit', roomId: 'general', epoch: 'a'.repeat(32), generation: 1 };
const fresh = options => createMessageWindow(identity, options);
const msg = (seq, extra = {}) => ({ seq, id: 'm' + seq, room_id: 'general', revision: 0,
  text: 'body ' + seq, hidden: false, recalled: false, ...extra });
const quote = seq => ({ reply_to: 'm' + seq, reply_text: 'secret', reply_sender: 'author',
  reply_partial: true, reply_range: { start: 0, end: 6, revision: 0 } });
const social = (hidden = [], recalled = []) => ({ hidden, recalled });
const event = (seq, message, revision = 0) => ({
  seq, message, revision, type: revision ? 'message.edited' : 'message.created'
});
const seqs = s => s.messages.map(m => m.seq);
const range = (start, length) => Array.from({ length }, (_, i) => start + i);
const complete = (state, request, response) => reduceMessageWindow(state, { type: 'response', request, response });
const stop = (state, request, type) => reduceMessageWindow(state, { type, request });
const invalidate = state => reduceMessageWindow(state, { type: 'invalidate', identity: state.identity });

function start(state, direction, options = {}) {
  const s = beginMessagePage(state, { identity: state.identity, requestId: 'retryable', direction,
    ...(direction === 'events' ? { after: state.eventCursor } : {}), ...options });
  return [s, s.pending[direction] ?? s.pending.window];
}

function fetch(state, direction, data, options) {
  const [s, request] = start(state, direction, options);
  return complete(s, request, data);
}

function events(state, batch = [], more = false) {
  return fetch(state, 'events', { events: batch, next: batch.at(-1)?.seq ?? state.eventCursor, more });
}

function publish(state, visibility = social()) {
  assert.equal(state.needsSnapshot, false, state.error);
  assert.deepEqual(state.messages, []);
  assert.equal(readTarget(state), null);
  if (state.needsEvents) state = events(state);
  assert.equal(state.needsVisibility, true);
  const result = fetch(state, 'social', visibility);
  assert.equal(result.needsSnapshot, false, result.error);
  assert.equal(result.needsVisibility, false);
  return result;
}

function wire(mode, messages, { watermark = 11, older = false, newer = false, anchor, limit } = {}) {
  const eligible = ['latest', 'first_unread'].includes(mode);
  const unread = mode === 'first_unread';
  return buildWindowResponse({
    roomId: identity.roomId, membershipEpoch: identity.epoch, mode, messages,
    limit: limit ?? Math.max(1, messages.length), hasOlder: older, hasNewer: newer,
    positionedBy: unread && !anchor ? 'latest_fallback' : mode,
    anchor, firstUnread: unread ? { last_read: 0, id: anchor?.id ?? null, seq: anchor?.seq ?? null } : null,
    eventWatermark: eligible ? watermark : null, eventCursorEligible: eligible
  });
}

function optionsFor(data) {
  const { mode, limit, anchor } = data;
  return anchor && mode !== 'first_unread' ? { limit, anchorId: anchor.id, anchorSeq: anchor.seq } : { limit };
}

const install = (s, data) => fetch(s, data.mode, data, optionsFor(data));
const latest = (rows, options) => publish(install(fresh(), wire('latest', rows, options)));
const middle = () => publish(install(fresh(), wire('first_unread', [msg(10), msg(30), msg(40)],
  { older: true, newer: true, anchor: msg(30) })));

function closed(state, reason) {
  assert.equal(state.needsSnapshot, true);
  assert.match(state.error, reason);
  assert.deepEqual(state.messages, []);
  assert.deepEqual(state.pending, {});
  assert.equal(readTarget(state), null);
}

// Use actual Phase A keyset queries, journal triggers, projection and social
// snapshots over a disposable in-memory fixture. No HTTP listener or host DB.
function fixture(t, count) {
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
  `);
  const rooms = { member: (room, user) => room === 'general' && ['me', 'other'].includes(user) };
  createMessageState(db);
  const visibility = createSocial(db, rooms);
  const journal = createEvents(db);
  const project = m => projectReplyQuote(visibility.project(m, 'me'));
  const api = createSqliteMessageWindow({ db, rooms, project });
  const add = db.prepare("INSERT INTO messages VALUES(?,?,'general','other',NULL,?,'2027-01-01',?)");
  db.exec('BEGIN');
  for (let i = 1; i <= count; i++) add.run(i, 'm' + i, 'body ' + i, null);
  db.exec('COMMIT');
  return {
    db, add, visibility,
    window: (mode, seq) => api.query('general', 'me', { mode, limit: '80', membership_epoch: identity.epoch,
      ...(seq ? { anchor_seq: String(seq) } : {}) }),
    social: () => visibility.snapshot('general', 'me'),
    events: after => {
      const page = journal.page('general', String(after));
      return { ...page, events: page.events.map(e => ({ ...e, message: project(e.message) })) };
    }
  };
}

for (const total of [100, 10_000]) {
  test(`Phase A ${total} messages walk both ways without losing the requested edge or exceeding 240`, t => {
    const api = fixture(t, total);
    let s = publish(install(fresh(), api.window('latest')));
    assert.equal(s.pageSize, MESSAGE_WINDOW_PAGE_SIZE);
    assert.equal(s.maxResident, MESSAGE_WINDOW_LIMIT);
    assert.equal(readTarget(s), total);
    assert.equal(s.eventCursor, total);
    let first = total - 79;
    while (s.hasOlder) {
      const data = api.window('before', first);
      s = publish(install(s, data));
      first = Math.max(1, first - 80);
      const count = Math.min(240, total - first + 1);
      assert.deepEqual(seqs(s), range(first, count));
      assert.ok(s.history.size <= 240);
      assert.equal(s.hasNewer, first + count <= total);
      assert.equal(readTarget(s), s.hasNewer ? null : total);
      assert.equal(s.eventCursor, total);
    }
    assert.equal(first, 1);
    let last = Math.min(240, total);
    while (s.hasNewer) {
      s = publish(install(s, api.window('after', last)));
      last = Math.min(total, last + 80);
      assert.deepEqual(seqs(s), range(last - 239, 240));
      assert.ok(s.history.size <= 240);
      assert.equal(s.hasOlder, true);
      assert.equal(s.eventCursor, total);
      assert.equal(readTarget(s), last === total ? total : null);
    }
    assert.equal(last, total);
    assert.equal(s.guards.size, 0);
  });
}

test('real journal projects current revisions and social-only recall/hide never advance the cursor', t => {
  const api = fixture(t, 0);
  let s = publish(install(fresh(), api.window('first_unread')));
  assert.equal(s.eventCursor, 0);
  assert.equal(readTarget(s), null);
  api.add.run(500, 'm500', 'secret', null);
  api.db.exec("INSERT INTO message_edits VALUES('m500',1,'edit','new secret','2027-01-01')");
  api.add.run(920, 'm920', 'reply', 'm500');
  const batch = api.events(0);
  assert.deepEqual(batch.events.map(e => [e.revision, e.message.revision]), [[0, 1], [1, 1], [0, 0]]);
  s = publish(fetch(s, 'events', batch), api.social());
  assert.equal(s.eventCursor, 3);
  assert.equal(readTarget(s), 920);
  assert.equal(s.messages[0].text, 'new secret');
  api.visibility.recall('general', 'other', 'm500');
  api.visibility.hide('general', 'me', 'm920');
  s = invalidate(s);
  assert.deepEqual(s.messages, []);
  assert.deepEqual(api.events(3), { events: [], next: 3, more: false });
  s = publish(fetch(s, 'events', api.events(3)), api.social());
  assert.equal(s.messages[0].recalled, true);
  assert.equal(s.messages[1].hidden, true);
  assert.equal(s.eventCursor, 3);
  assert.doesNotMatch(JSON.stringify(s), /secret|"reply"/);
});

test('zero watermark, sparse event cursors and message sequences are independent', () => {
  assert.throws(() => start(fresh(), 'events'), /snapshot required/);
  assert.throws(() => start(fresh(), 'around'), /snapshot required/);
  let s = latest([], { watermark: 0 });
  assert.deepEqual(s.snapshotWatermark, { kind: 'latest', seq: 0 });
  s = publish(events(s, [event(200, msg(5)), event(901, msg(17))]));
  assert.equal(readTarget(s), 17);
  assert.equal(s.eventCursor, 901);
  s = publish(install(s, wire('first_unread', [msg(17)], { older: true, watermark: 902 })));
  assert.deepEqual(s.snapshotWatermark, { kind: 'first_unread', seq: 902 });
  assert.equal(readTarget(s), 17);
  assert.throws(() => start(s, 'events', { after: 17 }), /cursor/);
});

test('before/after require exact current edges, around replaces and preserves the journal', () => {
  let s = middle();
  for (const direction of ['before', 'after']) {
    assert.throws(() => start(s, direction, { anchorSeq: 30, anchorId: 'm30' }), /non-edge/);
    assert.throws(() => start(s, direction, { anchorSeq: direction === 'before' ? 10 : 40, anchorId: 'wrong' }), /non-edge/);
  }
  const around = wire('around', [msg(63), msg(90)], { older: true, anchor: msg(90) });
  s = publish(install(s, around));
  assert.deepEqual(seqs(s), [63, 90]);
  assert.equal(s.hasOlder, true);
  assert.equal(s.hasNewer, false);
  assert.equal(s.eventCursor, 11);
  assert.equal(s.snapshotWatermark.kind, 'first_unread');
  assert.throws(() => start(s, 'after', { anchorId: 'm90', anchorSeq: 90 }), /no more/);
  s = publish(events(s, [event(13, msg(10))]));
  assert.deepEqual(seqs(s), [63, 90]);
});

test('an after response older than a gap arrival cannot certify the tail or trigger a read', () => {
  const data = wire('after', [msg(45), msg(53)], { older: true, anchor: msg(40) });
  const [waiting, request] = start(middle(), 'after', optionsFor(data));
  let s = publish(events(waiting, [event(13, msg(109)), event(15, msg(30, { revision: 1 }), 1)]));
  assert.deepEqual(seqs(s), [10, 30, 40]);
  assert.equal(s.messages[1].revision, 1);
  assert.equal(s.newestKnownSeq, 109);
  assert.equal(readTarget(s), null);
  s = complete(s, request, data);
  assert.throws(() => start(s, 'social'), /drain/);
  s = publish(s);
  assert.equal(s.hasNewer, true);
  assert.equal(readTarget(s), null);
  assert.equal(s.eventCursor, 15);
  s = install(s, wire('after', [msg(109)], { older: true, anchor: msg(53) }));
  assert.equal(readTarget(s), null);
  s = publish(s);
  assert.equal(readTarget(s), 109);
  assert.deepEqual(seqs(s), [10, 30, 40, 45, 53, 109]);
});

test('more blocks reads through the final batch and visibility barrier, live eviction opens older edge', () => {
  let s = latest([msg(1)]);
  for (let i = 0; i < 3; i++) {
    s = events(s, range(2 + i * 100, 100).map(n => event(50 + n, msg(n))), true);
    assert.equal(readTarget(s), null);
    assert.equal(s.needsEvents, true);
    assert.throws(() => start(s, 'social'), /drain/);
  }
  s = events(s, [event(400, msg(350))]);
  assert.equal(readTarget(s), null);
  s = publish(s);
  assert.equal(s.messages.length, 240);
  assert.equal(s.hasOlder, true);
  assert.equal(readTarget(s), 350);
  assert.equal(s.eventCursor, 400);
});

for (const flag of ['hidden', 'recalled']) {
  test(`same revision ${flag} is sticky for bodies and dependent quotes, even on newer edits`, () => {
    const source = msg(1, { text: 'secret', ...quote(0), attachments: [{ name: 'secret' }],
      forwarded: { items: [{ text: 'secret' }] }, mention_spans: [{ label: 'secret' }] });
    const reply = msg(2, quote(1));
    const base = latest([source, reply]);
    const visibility = { ...social(), [flag]: ['m1'] };
    const updated = fetch(base, 'social', visibility);
    const journal = publish(events(base, [event(12, { ...source, [flag]: true })]));
    for (let s of [updated, journal]) {
      assert.equal(s.messages[0].revision, 0);
      assert.equal(s.messages[0][flag], true);
      assert.equal(s.messages[0].text, '');
      assert.equal(s.messages[1].reply_text, null);
      assert.equal(s.messages[1].reply_sender, null);
      assert.equal(s.messages[1].reply_range, null);
      assert.equal(s.messages[1].reply_partial, false);
      assert.doesNotMatch(JSON.stringify(s), /secret/);
      s = publish(events(s, [event(30, { ...source, revision: 2 }, 1), event(33, reply)]));
      assert.equal(s.messages[0].revision, 2);
      assert.equal(s.messages[0][flag], true);
      assert.doesNotMatch(JSON.stringify(s), /secret/);
    }
    assert.equal(updated.eventCursor, 11);
    assert.equal(base.messages[0].text, 'secret');
    assert.equal(reply.reply_text, 'secret');
  });
}

test('stale off-window edit closes the window, including earlier replies, until a fresh snapshot', () => {
  const base = latest([msg(40, quote(3))], { older: true });
  const stale = wire('before', [msg(3, { text: 'secret' })], { anchor: msg(40), newer: true });
  const [waiting, request] = start(base, 'before', optionsFor(stale));
  let s = publish(events(waiting, [event(12, msg(3, { text: 'edited body', revision: 2 }), 1)]));
  assert.equal(s.messages[0].reply_text, null);
  assert.doesNotMatch(JSON.stringify([...s.guards]), /edited body/);
  s = complete(s, request, stale);
  closed(s, /stale page revision/);
  assert.equal(s.eventCursor, 12);
  assert.throws(() => start(s, 'before', optionsFor(stale)), /snapshot/);
  s = publish(install(s, wire('latest', [msg(3, { revision: 2 }), msg(40)], { watermark: 15 })));
  assert.equal(s.messages[0].revision, 2);
  assert.equal(readTarget(s), 40);
});

test('off-window recall redacts stale pages and replies whether learned by journal or social', () => {
  const base = latest([msg(40)], { older: true });
  const stale = wire('before', [msg(2, { text: 'secret' }), msg(3, quote(2))],
    { anchor: msg(40), newer: true });
  const [waiting, request] = start(base, 'before', optionsFor(stale));
  const recalled = social([], ['m2']);
  for (const s of [
    publish(events(waiting, [event(12, msg(2, { recalled: true }))])),
    fetch(waiting, 'social', recalled)
  ]) {
    const page = complete(s, request, stale);
    assert.deepEqual(page.messages, []);
    const safe = publish(page);
    assert.equal(safe.messages[0].recalled, true);
    assert.doesNotMatch(JSON.stringify(safe), /secret/);
  }
  const after = publish(install(base, stale), recalled);
  assert.equal(after.messages[0].recalled, true);
  assert.equal(after.messages[1].reply_text, null);
});

test('stale social and events started before history or invalidation cannot release content', () => {
  const base = latest([msg(12)], { older: true });
  const before = wire('before', [msg(4, { text: 'secret' })], { anchor: msg(12), newer: true });
  for (const direction of ['social', 'events']) {
    const [waiting, old] = start(base, direction);
    const page = install(waiting, before);
    assert.equal(complete(page, old, social()), page);
    const [refresh, socialReq] = start(events(page), 'social');
    const invalid = invalidate(refresh);
    assert.equal(complete(invalid, socialReq, social()), invalid);
    assert.deepEqual(invalid.messages, []);
    assert.equal(readTarget(invalid), null);
    const refreshed = publish(invalid, social(['m4']));
    assert.equal(refreshed.messages[0].hidden, true);
    assert.equal(readTarget(refreshed), 12);
  }
});

test('scoped A-B-A, rejoin, session and actor changes reject every stale response and invalidation', () => {
  const histories = ['latest', 'before', 'events', 'social'];
  const a = latest([msg(10)], { older: true });
  const b = createMessageWindow({ ...identity, roomId: 'other', generation: 2 });
  const [, aRequest] = start(a, 'latest');
  assert.equal(complete(b, aRequest, null), b);
  for (const diff of [{ actorId: 'other' }, { sessionId: 'new' }, { roomId: 'other' },
    { generation: 3 }, { epoch: 'b'.repeat(32) }]) {
    const other = { ...identity, ...diff };
    for (const direction of histories) {
      const [s, request] = start(a, direction, direction === 'before' ? { anchorId: 'm10', anchorSeq: 10 } : {});
      const wrong = { ...request, identity: other };
      for (const scope of [other, null, undefined]) {
        assert.equal(complete(s, { ...request, identity: scope }, null), s);
        assert.equal(reduceMessageWindow(s, { type: 'invalidate', identity: scope }), s);
      }
      assert.equal(stop(s, wrong, 'cancel'), s);
      assert.equal(stop(s, wrong, 'failure'), s);
      assert.throws(() => beginMessagePage(a, wrong), /identity/);
    }
    const [newState] = start(createMessageWindow(other), 'latest');
    const [, old] = start(fresh(), 'latest');
    assert.equal(complete(newState, old, wire('latest', [msg(1)])), newState);
  }
});

test('snapshot registration supersedes slow responses and never rolls back an advanced cursor', () => {
  const [one, first] = start(fresh(), 'latest', { limit: 1 });
  const [two, second] = start(one, 'latest', { limit: 1 });
  const old = wire('latest', [msg(3)]);
  const newer = wire('latest', [msg(30)], { watermark: 50 });
  assert.equal(complete(two, first, old), two);
  let s = publish(complete(two, second, newer));
  assert.equal(complete(s, first, old), s);
  const [waiting, snapshot] = start(s, 'latest', { limit: 1 });
  s = publish(events(waiting, [event(51, msg(30, { revision: 1 }), 1)]));
  s = complete(s, snapshot, newer);
  closed(s, /watermark/);
  assert.equal(s.eventCursor, 51);
  assert.equal(s.snapshotWatermark.seq, 50);
});

test('fieldwise tickets reject tampering, out-of-order retries, cancelled and failed requests', () => {
  const before = wire('before', [msg(5)], { anchor: msg(10), newer: true });
  const [one, old] = start(middle(), 'before', optionsFor(before));
  const [two, current] = start(one, 'before', optionsFor(before));
  assert.equal(complete(two, old, before), two);
  for (const patch of [{ limit: 2 }, { anchorId: 'x' }, { anchorSeq: 1 }, { direction: 'after' },
    { requestId: 'other' }, { serial: 99 }]) {
    assert.equal(complete(two, { ...current, ...patch }, before), two);
  }
  const reverse = obj => Object.fromEntries(Object.entries(obj).reverse());
  const accepted = complete(two, { ...reverse(current), identity: reverse(identity) }, before);
  assert.deepEqual(seqs(publish(accepted)), [5, 10, 30, 40]);
  assert.equal(complete(accepted, old, before), accepted);
  for (const direction of ['latest', 'before', 'social', 'events']) {
    const [s, req] = start(middle(), direction, direction === 'before' ? optionsFor(before) : {});
    const cancelled = stop(s, req, 'cancel');
    assert.deepEqual(cancelled.pending, {});
    assert.equal(complete(cancelled, req, before), cancelled);
    if (direction === 'social' || direction === 'events') assert.deepEqual(cancelled.messages, []);
    const failed = stop(s, req, 'failure');
    closed(failed, /failed/);
    assert.equal(complete(failed, req, before), failed);
  }
});

test('malformed window envelopes, projections, anchors, progress and flags fail closed', () => {
  assert.throws(() => fresh({ pageSize: 101 }), /limits/);
  assert.throws(() => fresh({ maxResident: 241 }), /limits/);
  assert.throws(() => start(fresh(), 'latest', { limit: 101 }), /limit/);
  const data = wire('latest', [msg(1), msg(2)]);
  for (const patch of [
    { room_id: 'wrong' }, { membership_epoch: 'b'.repeat(32) }, { limit: 1 },
    { mode: 'around' }, { event_cursor_eligible: false }, { event_watermark: null },
    { event_watermark: 0 }, { event_watermark: 1.1 }, { has_newer: true },
    { has_older: 1 }, { has_newer: undefined }, { hasMore: false }, { bounds: {} },
    { messages: [msg(1, { room_id: 'other' }), msg(2)] },
    { messages: [msg(1, { revision: -1 }), msg(2)] },
    { messages: [msg(1, { hidden: 'false' }), msg(2)] },
    { messages: [msg(1), msg(2, { id: 'm1' })] },
    { messages: [msg(1), msg(1, { id: 'other' })], bounds: { oldest_seq: 1, newest_seq: 1, count: 2 } }
  ]) closed(fetch(fresh(), 'latest', { ...data, ...patch }, { limit: 2 }), /Invalid/);
  const s = middle();
  const before = wire('before', [msg(4)], { anchor: msg(10), newer: true });
  const after = wire('after', [msg(50)], { anchor: msg(40), older: true });
  for (const page of [before, after]) {
    for (const patch of [
      { event_watermark: 5 }, { event_cursor_eligible: true }, { anchor: msg(17) },
      { has_older: null }, { has_newer: 'true' }, { hasMore: 123 },
      { messages: [], bounds: { count: 0, oldest_seq: null, newest_seq: null } }
    ]) closed(fetch(s, page.mode, { ...page, ...patch }, optionsFor(page)), /Invalid/);
  }
  closed(install(s, wire('before', [msg(5), msg(10)], { anchor: msg(10), newer: true })), /progress/);
  closed(install(s, wire('after', [msg(30), msg(50)], { anchor: msg(40), older: true })), /progress/);
  closed(install(s, wire('after', [msg(60)], { anchor: msg(40), older: true, newer: true, limit: 2 })), /short/);
  closed(install(s, wire('around', [msg(90)], { anchor: msg(99) })), /center/);
  closed(install(s, wire('around', [msg(10, { id: 'other' })], { anchor: msg(10) })), /duplicate/);
  closed(install(s, wire('before', [msg(1, { id: 'm10' })], { anchor: msg(10), newer: true })), /changed/);
});

test('invalid event batches are atomic, cannot claim a continuation or cross rooms', () => {
  const s = latest([msg(5)]);
  const valid = { events: [event(20, msg(8))], next: 20, more: false };
  for (const patch of [
    { more: true }, { more: 0 }, { next: 21 }, { events: [] }, { events: [], more: true, next: 11 },
    { events: [event(11, msg(8))], next: 11 }, { events: [event(20, msg(8)), event(20, msg(9))] },
    { events: [event(25, msg(7)), event(20, msg(8))] },
    { events: [event(19, msg(7)), event(20, msg(8, { room_id: 'other' }))] },
    { events: [event(20, msg(5, { id: 'other' }))] },
    { events: [event(20, msg(8, { id: 'm5' }))] },
    { events: [event(20, msg(8), 1)] },
    { events: [{ ...event(20, msg(8)), type: 'message.hidden' }] },
    { events: range(20, 101).map(n => event(n, msg(n))), next: 120 }
  ]) {
    const bad = fetch(s, 'events', { ...valid, ...patch });
    closed(bad, /Invalid/);
    assert.equal(bad.eventCursor, 11);
  }
  for (const bad of [{}, { hidden: [] }, social([1]), social([], [null])]) {
    closed(fetch(s, 'social', bad), /visibility/);
  }
});

test('a page cannot skip or reassign a known gap message even if it includes the newest sequence', () => {
  const s = publish(events(middle(), [event(12, msg(50)), event(15, msg(100))]));
  const after = rows => wire('after', rows, { older: true, anchor: msg(40) });
  closed(install(s, after([msg(100)])), /skipped/);
  closed(install(s, after([msg(50, { id: 'alias' }), msg(100)])), /duplicate/);
  assert.equal(readTarget(publish(install(s, after([msg(50), msg(100)])))), 100);
});

test('oversized social lists redact residents and off-window quote sources with bounded metadata', () => {
  const hidden = range(1, 10_000).map(n => 'm' + n);
  const s = fetch(latest([msg(9999), msg(10001, quote(10000))]), 'social', social(hidden));
  assert.equal(s.visibility.size, 240);
  assert.equal(s.messages[0].hidden, true);
  assert.equal(s.messages[1].reply_text, null);
  closed(fetch(s, 'social', social()), /visibility/);
});

test('overflow discards uncertain pages, requires resnapshot and stores no off-window bodies', () => {
  const before = wire('before', [msg(1)], { anchor: msg(500), newer: true });
  const [waiting, request] = start(latest([msg(500)], { older: true }), 'before', optionsFor(before));
  let s = waiting;
  for (const start of [1, 101, 201]) {
    const batch = range(start, start === 201 ? 40 : 100)
      .map(n => event(1000 + n, msg(n, { text: 'offscreen', revision: 1 }), 1));
    s = events(s, batch);
    assert.ok(s.guards.size <= 240);
    assert.doesNotMatch(JSON.stringify([...s.guards]), /offscreen/);
  }
  assert.equal(s.guards.size, 240);
  s = events(s, [event(1241, msg(241, { revision: 1 }), 1)]);
  closed(s, /exhausted/);
  assert.equal(s.eventCursor, 1240);
  assert.equal(complete(s, request, before), s);
  closed(install(s, wire('latest', [msg(500)], { older: true, watermark: 1240 })), /watermark/);
  s = publish(install(s, wire('latest', [msg(500)], { older: true, watermark: 1241 })));
  assert.equal(readTarget(s), 500);
});

test('a changed edge during a live trim invalidates pending history, newer projections survive delayed events', () => {
  const base = fresh({ maxResident: 2, pageSize: 2 });
  const s = publish(install(base, wire('latest', [msg(4, { revision: 3 }), msg(8)], { older: true })));
  const older = wire('before', [msg(2)], { anchor: msg(4), newer: true });
  const [waiting, request] = start(s, 'before', optionsFor(older));
  const edited = publish(events(waiting, [event(20, msg(4, { revision: 1 }), 1)]));
  assert.equal(edited.messages[0].revision, 3);
  const trimmed = publish(events(edited, [event(21, msg(10))]));
  assert.deepEqual(seqs(trimmed), [8, 10]);
  closed(complete(trimmed, request, older), /edge moved/);
});

test('same-watermark snapshot cannot erase an overlapping more=true continuation', () => {
  const [waiting, request] = start(latest([], { watermark: 0 }), 'latest', { limit: 100 });
  const batch = range(1, 100).map(n => event(1000 + n, msg(n)));
  const behind = events(waiting, batch, true);
  const s = complete(behind, request, wire('latest', batch.map(e => e.message), { watermark: 1100 }));
  assert.equal(s.needsEvents, true);
  assert.equal(readTarget(s), null);
  assert.throws(() => start(s, 'social'), /drain/);
  closed(events(s), /batch/);
  const caught = publish(events(s, [event(2000, msg(800))]));
  assert.equal(readTarget(caught), 800);
  assert.equal(caught.eventCursor, 2000);
});

test('replacement pages cannot discard an observed interior row or expose an orphan quote', () => {
  const base = latest([msg(1), msg(2), msg(3)]);
  for (const mode of ['latest', 'around']) {
    const data = wire(mode, [msg(1), msg(3)], { anchor: mode === 'around' ? msg(1) : null });
    closed(install(base, data), /skipped/);
  }
  const orphan = latest([msg(1, { ...quote(5), reply_to: null })]);
  assert.equal(orphan.messages[0].reply_text, null);
  assert.equal(orphan.messages[0].reply_sender, null);
});

test('an around response ending at an existing gap cannot clear that gap without progress', () => {
  const data = wire('around', [msg(30), msg(40)], { older: true, anchor: msg(40) });
  const s = publish(install(middle(), data));
  assert.equal(s.hasNewer, true);
  assert.equal(readTarget(s), null);
  closed(install(s, wire('latest', [msg(40)], { older: true })), /lost tail/);
  const tail = publish(install(s, wire('latest', [msg(80)], { older: true, watermark: 20 })));
  assert.equal(readTarget(tail), 80);
  assert.equal(tail.eventCursor, 20);
});

test('large social collections cannot displace sticky resident and quoted restrictions on later edits', () => {
  const fillers = range(1000, 240).map(n => 'm' + n);
  let s = latest([msg(1), msg(2, quote(3))]);
  s = fetch(s, 'social', social([...fillers, 'm1', 'm3']));
  assert.equal(s.messages[0].hidden, true);
  assert.equal(s.messages[1].reply_text, null);
  s = events(s, [event(40, msg(1, { revision: 1 }), 1), event(41, msg(2, { revision: 1, ...quote(3) }), 1)]);
  s = publish(s, social([...fillers, 'extra1', 'extra2']));
  assert.equal(s.messages[0].hidden, true);
  assert.equal(s.messages[1].reply_text, null);
  assert.equal(s.visibility.size, 240);
});

// Astra's independent review of 765e6dff / a58df99d. Reproduce all four
// counterexamples against the same Phase A contract, including real projections.
test('oversized social snapshots cannot lose an in-flight hide or admit duplicate padding', () => {
  const base = latest([msg(5)], { older: true });
  const stale = wire('before', [msg(1, { text: 'secret' }), msg(2, quote(1))],
    { anchor: msg(5), newer: true });
  const [waiting, ticket] = start(base, 'before', optionsFor(stale));
  const filler = range(1000, 240).map(n => 'm' + n);
  const full = social([...filler, 'm1', 'm900']);
  const padded = social([...filler, 'm900', 'm900']);
  const refreshed = fetch(waiting, 'social', full);
  let s = complete(refreshed, ticket, stale);
  if (!s.needsSnapshot) {
    if (s.needsEvents) s = events(s);
    s = fetch(s, 'social', padded);
  }
  assert.doesNotMatch(JSON.stringify(s.messages), /secret/);
  closed(refreshed, /visibility overflow/);
  assert.equal(complete(refreshed, ticket, stale), refreshed);
  for (const flag of ['hidden', 'recalled']) {
    closed(fetch(base, 'social', { ...social(), [flag]: padded.hidden }), /visibility/);
  }
  const safe = publish(install(base, stale), full);
  assert.equal(safe.messages[0].hidden, true);
  assert.equal(safe.messages[1].reply_text, null);
});

test('around preserves observed continuity when a later after page crosses a dropped row', () => {
  for (const [first, second, last] of [[1, 2, 3], [5, 100, 5000]]) {
    const base = latest([msg(first), msg(second), msg(last)]);
    const around = wire('around', [msg(first)], { anchor: msg(first), newer: true });
    const s = publish(install(base, around));
    const after = rows => wire('after', rows, { anchor: msg(first), older: true });
    closed(install(s, after([msg(last)])), /skipped/);
    closed(install(s, after([msg(second, { id: 'alias' }), msg(last)])), /duplicate/);
    assert.equal(readTarget(publish(install(s, after([msg(second), msg(last)])))), last);
    const sparse = publish(install(latest([msg(first), msg(last)]), around));
    assert.equal(readTarget(publish(install(sparse, after([msg(last)])))), last);
  }
});

test('real SQLite walk through 320 edited messages never needs a recovery snapshot', t => {
  const api = fixture(t, 320);
  api.db.exec(`INSERT INTO message_edits
    SELECT id,1,'edit-' || id,'edited ' || seq,'2027-01-02' FROM messages`);
  let s = publish(install(fresh(), api.window('latest')), api.social());
  assert.equal(s.eventCursor, 640);
  for (const [mode, anchor] of [['before', 241], ['before', 161], ['before', 81],
    ['after', 240], ['before', 81], ['after', 240]]) {
    const page = install(s, api.window(mode, anchor));
    assert.equal(page.needsSnapshot, false, page.error);
    s = publish(fetch(page, 'events', api.events(page.eventCursor)), api.social());
    assert.ok(s.messages.length <= 240 && s.guards.size <= 240);
    assert.equal(s.guards.size, 0);
    assert.ok(s.history.size <= 240);
    assert.doesNotMatch(JSON.stringify([...s.history]), /edited /);
    assert.ok(s.messages.every(m => m.revision === 1 && m.text === 'edited ' + m.seq));
    assert.equal(s.eventCursor, 640);
  }
  assert.deepEqual(seqs(s), range(81, 240));
  assert.equal(readTarget(s), 320);
});

test('real current partial and full quotes survive parent edits and a subsequent latest snapshot', t => {
  const api = fixture(t, 1);
  api.add.run(2, 'm2', 'old reply', 'm1');
  api.db.exec("INSERT INTO message_reply_quotes VALUES('m2',0,4,0)");
  let s = publish(install(fresh(), api.window('latest')), api.social());
  assert.equal(s.messages[1].reply_text, 'body');
  api.db.exec("INSERT INTO message_edits VALUES('m1',1,'edit','new source','2027-01-02')");
  api.add.run(3, 'm3', 'partial', 'm1');
  api.db.exec("INSERT INTO message_reply_quotes VALUES('m3',4,10,1)");
  api.add.run(4, 'm4', 'full', 'm1');
  const batch = api.events(s.eventCursor);
  assert.deepEqual(batch.events.map(e => e.type), ['message.edited', 'message.created', 'message.created']);
  assert.equal(batch.events[1].message.reply_text, 'source');
  assert.equal(batch.events[2].message.reply_text, 'new source');
  s = publish(fetch(s, 'events', batch), api.social());
  const snapshot = api.window('latest');
  for (const result of [s, publish(install(s, snapshot), api.social())]) {
    assert.equal(result.messages[1].reply_text, null);
    assert.deepEqual(result.messages.slice(2), snapshot.messages.slice(2));
  }
  api.visibility.hide('general', 'me', 'm1');
  s = fetch(s, 'social', api.social());
  assert.ok(s.messages.slice(1).every(m => m.reply_text === null && m.reply_sender === null));
});

test('source edits invalidate the racing page quote without erasing a newer live or refetched quote', () => {
  const full = text => ({ reply_to: 'm3', reply_text: text, reply_sender: 'Other' });
  const page = text => wire('before', [msg(10, full(text))], { anchor: msg(40), older: true, newer: true });
  const stale = page('obsolete');
  const [waiting, ticket] = start(latest([msg(40)], { older: true }), 'before', optionsFor(stale));
  const edited = events(waiting, [event(20, msg(3, { revision: 1, text: 'current' }), 1)]);
  const live = publish(events(edited, [event(22, msg(41, full('current')))]));
  const caught = publish(complete(live, ticket, stale));
  assert.equal(caught.messages[0].reply_text, null);
  assert.equal(caught.messages[2].reply_text, 'current');
  assert.equal(caught.guards.size, 0);
  const freshPage = wire('around', [msg(10, full('current'))],
    { anchor: msg(10), older: true, newer: true });
  assert.equal(publish(install(caught, freshPage)).messages[0].reply_text, 'current');
  const cancelled = stop(live, ticket, 'cancel');
  assert.equal(cancelled.guards.size, 0);
  assert.equal(complete(cancelled, ticket, stale), cancelled);
});

test('off-window revision floors survive an unrelated page and regular guards retire on supersession', () => {
  const before = wire('before', [msg(4)], { anchor: msg(10), older: true, newer: true });
  const [waiting, ticket] = start(middle(), 'before', optionsFor(before));
  const s = publish(events(waiting, [event(20, msg(1, { revision: 2 }), 2)]));
  assert.equal(s.guards.size, 1);
  const [newer, current] = start(s, 'before', optionsFor(before));
  assert.equal(newer.guards.size, 0);
  assert.equal(complete(newer, ticket, before), newer);
  const next = publish(complete(newer, current, before));
  closed(install(next, wire('before', [msg(1)], { anchor: msg(4), newer: true })), /stale page revision/);
});

// Astra's SQLite regression at 4c5da5c3. The historical page can observe
// a newer source before the journal catches up to that same revision.
test('SQLite before=2 repairs retained quotes when page and journal both carry revision 1', t => {
  const api = fixture(t, 81);
  api.db.exec(`
    UPDATE messages SET reply_to='m1' WHERE seq IN (2,3);
    INSERT INTO message_reply_quotes VALUES('m3',0,4,0);
  `);
  const initial = publish(install(fresh(), api.window('latest')), api.social());
  assert.deepEqual(seqs(initial), range(2, 80));
  assert.equal(initial.messages[0].reply_text, 'body 1');
  assert.equal(initial.messages[1].reply_text, 'body');
  api.db.exec("INSERT INTO message_edits VALUES('m1',1,'edit','changed','2027-01-02')");
  const page = api.window('before', 2);
  const journal = api.events(initial.eventCursor);
  assert.equal(page.messages[0].text, 'changed');
  assert.deepEqual(journal.events.map(e => [e.type, e.message.revision]), [['message.edited', 1]]);
  assert.equal(page.messages[0].revision, journal.events[0].message.revision);
  const staged = install(initial, page);
  assert.equal(readTarget(staged), null);
  const drained = fetch(staged, 'events', journal);
  assert.equal(readTarget(drained), null);
  const result = publish(drained, api.social());
  const canonical = api.window('latest').messages;
  assert.equal(canonical[0].reply_text, 'changed');
  assert.equal(canonical[1].reply_text, null);
  assert.deepEqual(result.messages.slice(1, 3), canonical.slice(0, 2));
  assert.equal(result.eventCursor, 82);
  assert.equal(readTarget(result), 81);
  assert.equal(initial.messages[0].reply_text, 'body 1');

  // The same dependency must refresh if the source stays off-window.
  const offscreen = publish(fetch(initial, 'events', journal), api.social());
  assert.deepEqual(offscreen.messages.slice(0, 2), canonical.slice(0, 2));
  assert.doesNotMatch(JSON.stringify([...offscreen.history]), /changed/);
  api.visibility.hide('general', 'me', 'm1');
  const hidden = publish(drained, api.social());
  assert.ok(hidden.messages.slice(1, 3).every(m => m.reply_text === null && m.reply_sender === null));
});

test('quote refresh ignores delayed older sources and cannot restore server-redacted content', () => {
  const source = revision => msg(1, { revision, text: 'version ' + revision, sender_name: 'Other' });
  const full = { reply_to: 'm1', reply_sender: 'Other', reply_text: 'version 2' };
  const redacted = { reply_to: 'm1', reply_sender: null, reply_text: null };
  const original = latest([source(2), msg(2, full), msg(3, redacted),
    msg(4, { ...redacted, reply_partial: true, reply_range: null })]);
  const delayed = publish(events(original, [event(12, source(1), 1)]));
  assert.deepEqual(delayed.messages, original.messages);
  const current = publish(events(delayed, [event(13, source(5), 3), event(14, source(4), 4)]));
  assert.equal(current.messages[0].text, 'version 5');
  assert.equal(current.messages[1].reply_text, 'version 5');
  assert.deepEqual(current.messages.slice(2), original.messages.slice(2));
});
