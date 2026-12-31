import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {runInNewContext} from 'node:vm';
import {parseHTML} from 'linkedom';

const v018Dir = new URL('../apps/web/v018/', import.meta.url);
const coreSrc = readFileSync(new URL('core.js', v018Dir), 'utf8');
const timelineSrc = readFileSync(new URL('timeline.js', v018Dir), 'utf8');
const socialSrc = readFileSync(new URL('social.js', v018Dir), 'utf8');

function extractSlice(src, startMarker, endMarker, label) {
  const start = src.indexOf(startMarker);
  const end = src.indexOf(endMarker, start >= 0 ? start : 0);
  assert.ok(start >= 0, `${label}: start marker not found (${startMarker})`);
  assert.ok(end > start, `${label}: end marker not found after start (${endMarker})`);
  const slice = src.slice(start, end);
  assert.ok(slice.trim().length > 0, `${label}: extracted slice is empty`);
  return slice;
}

// Extract the real production functions from core.js with strict boundary guards:
const coreDecl = coreSrc.match(/^const drafts=new Map\(\).*\nlet lastRenderedItem=null;/m)?.[0];
assert.ok(coreDecl && coreDecl.includes('renderedReplies=new Map()'), 'core.js rendered state declarations must exist');
const invalidateFn = extractSlice(coreSrc, 'function invalidateWebSession(', "window.addEventListener('storage'", 'invalidateWebSession');
const coreHotSlice = extractSlice(coreSrc, 'function setReply(', 'async function activateSession(', 'core hot path');
const logoutHandlerLine = coreSrc.match(/^\$\('logout'\)\.onclick=\$\('mobile-exit'\)\.onclick=.*$/m)?.[0];
assert.ok(logoutHandlerLine && logoutHandlerLine.includes('clearRenderedState()'), 'core.js logout handler must exist and call clearRenderedState()');
for (const fnName of ['recordRenderedItem', 'updateRenderedItem', 'clearRenderedState', 'lastRenderedMessage', 'renderedRepliesFor', 'refreshQuotes', 'refreshRooms', 'sync', 'choose']) {
  assert.ok(coreHotSlice.includes(`function ${fnName}(`), `coreHotSlice missing ${fnName}`);
}

class CountingMap extends Map {
  constructor() {
    super();
    this.valuesCalls = 0;
    this.valueIterations = 0;
  }
  values() {
    this.valuesCalls++;
    const iter = super.values();
    const self = this;
    return {
      [Symbol.iterator]() { return this; },
      next() {
        const res = iter.next();
        if (!res.done) self.valueIterations++;
        return res;
      }
    };
  }
}

function createHarness(apiHandler = async () => ({})) {
  const {window, document} = parseHTML(`<!doctype html><html><body>
    <div id="app" class="">
      <div id="message-list-panel"></div>
      <div id="roomname"></div>
      <div id="status"></div>
      <div id="timeline"></div>
      <div id="toast" class="hidden"></div>
      <div id="message-menu" class="hidden"></div>
      <div id="reaction-picker" class="hidden"></div>
      <div id="reply-context" class="hidden"><span id="reply-label"></span></div>
      <textarea id="text"></textarea>
      <button id="send"></button>
      <button id="cancel-reply"></button>
      <button id="draft-translate"></button>
      <button id="mention-toggle"></button>
      <button id="logout"></button>
      <button id="mobile-exit"></button>
      <div id="pending"></div>
      <div id="search-panel" class="hidden"></div>
      <div id="search-results"></div>
      <input id="search-query" /><input id="search-from" /><input id="search-to" /><input id="search-sender" />
      <div id="global-results"></div>
      <div id="forward-preview"></div>
      <div id="forwarded-body"></div>
      <dialog id="read-dialog"><div id="read-body"></div><button id="read-close"></button></dialog>
      <dialog id="reaction-profile-dialog"><div id="reaction-profile-body"></div></dialog>
      <dialog id="inbox-dialog"></dialog>
    </div>
  </body></html>`);

  const renderedMap = new CountingMap();
  const repliesMap = new CountingMap();
  const byId = id => document.getElementById(id);

  for (const dlg of document.querySelectorAll('dialog')) {
    dlg.open = false;
    dlg.close = () => { dlg.open = false; };
  }
  const tl = byId('timeline');
  Object.defineProperties(tl, {
    scrollHeight: {get: () => tl.children.length * 40, configurable: true},
    clientHeight: {get: () => 400, configurable: true},
    scrollTop: {value: 0, writable: true, configurable: true}
  });
  Object.defineProperty(document, 'visibilityState', {value: 'visible', configurable: true});

  let reloaded = false;
  let logoutBroadcasts = 0;
  const ctx = {
    window,
    document,
    $: byId,
    t: (s, vars) => vars ? s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? '')) : s,
    uiLanguage: () => 'en-US',
    textNode: (tag, cls, txt) => {
      const el = document.createElement(tag);
      if (cls) el.className = cls;
      el.textContent = txt ?? '';
      return el;
    },
    makeAvatar: (_id, name) => {
      const el = document.createElement('span');
      el.className = 'avatar';
      el.textContent = (name || '?')[0];
      return el;
    },
    iconButton: (btn, _ico, label) => { btn.setAttribute('aria-label', label); },
    icon: () => document.createElement('span'),
    renderFormatted: (el, text) => { el.textContent = text; },
    clearMessageTranslation: () => {},
    refreshQuoteDraftMarker: () => {},
    attachActionControls: () => {},
    renderFileCard: () => {},
    renderActionControls: () => {},
    renderFlag: () => {},
    renderTranslation: () => {},
    removeMessageMedia: () => {},
    closeTextPreview: () => {},
    closeFileInformation: () => {},
    closeReactionProfile: () => {},
    unavailableActions: () => {},
    closeMentionPicker: () => {},
    updatePinUI: () => {},
    updateFlags: () => {},
    closeSidePanel: () => {},
    closeComposerMenus: () => {},
    resetScheduled: () => {},
    clearActivity: () => {},
    releaseMedia: () => {},
    resetTranslations: () => {},
    clearSelection: () => {},
    saveDrafts: () => {},
    saveRoomAnchor: () => {},
    prepareRoomEntry: () => {},
    showNavigation: () => {},
    renderRoomsUI: () => {},
    renderGroupBanner: () => {},
    enterSyncedWorkspace: () => {},
    resumeDurableQueues: async () => {},
    updateComposer: () => {},
    sameDraftQuote: (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null),
    stashQuoteDraft: () => {},
    restoreQuoteDraft: () => {},
    forgetTranslationRoom: () => {},
    closePdfPreviewForRestriction: () => {},
    updateOutboxReview: async () => {},
    saveQueue: () => {},
    reconcileConfirmedOperation: async () => {},
    positionInitialHistory: () => false,
    refreshLabels: async () => {},
    refreshScheduled: () => {},
    pullSyncedDraft: () => {},
    refreshInbox: () => {},
    queueFlaggedView: () => {},
    loadGroupInfo: () => {},
    renderSenderFilter: () => {},
    renderDirectoryUI: () => {},
    setStatus: key => { byId('status').textContent = key; },
    requestSync: () => { void ctx.sync(); },
    destroyAppShortcuts: () => {},
    clearSavedWebSession: () => {},
    clearAttendanceSession: () => {},
    broadcastLogout: () => { logoutBroadcasts++; },
    queueOp: async () => [],
    api: apiHandler,
    location: {reload: () => { reloaded = true; }},
    matchMedia: () => ({matches: false}),
    token: 'a'.repeat(64),
    person: {id: 'u1', name: 'Alice'},
    room: 'r1',
    rooms: [{id: 'r1', name: 'General', kind: 'group', last_read: 0}, {id: 'r2', name: 'Ops', kind: 'group', last_read: 0}],
    readers: [],
    reply: null,
    queued: {},
    sending: false,
    syncing: false,
    syncRequested: false,
    outboxReady: true,
    cursor: 0,
    eventCursor: 0,
    lastRead: 0,
    generation: 1,
    entryPending: false,
    dedicatedChatId: '',
    sidePanel: '',
    mentionSession: null,
    organizationDirectory: {mounted: false, section: ''},
    synced: new Map(),
    fileDrafts: new Map(),
    formatDrafts: new Map(),
    mentionDrafts: new Map(),
    threadRoot: null,
    threadPending: new Map(),
    threadDrafts: new Map(),
    selectionMode: false,
    sharingRestricted: () => false,
    translationEnabled: false,
    innerWidth: 1200,
    innerHeight: 800,
    Event: window.Event,
    setTimeout,
    clearTimeout,
    queueMicrotask,
    Date,
    Intl,
    Map,
    Set,
    Array,
    JSON,
    Math,
    Object,
    Symbol,
    console,
    __renderedMap: renderedMap,
    __repliesMap: repliesMap
  };

  const patchedDecl = coreDecl
    .replace('rendered=new Map()', 'rendered=__renderedMap')
    .replace('renderedReplies=new Map()', 'renderedReplies=__repliesMap');

  runInNewContext(
    patchedDecl + '\n' + invalidateFn + '\n' + coreHotSlice + '\n' + logoutHandlerLine + '\n' + socialSrc + '\n' + timelineSrc +
    '\n;globalThis.__getLastRenderedItem = () => lastRenderedItem;',
    ctx
  );

  return {
    ctx,
    document,
    timeline: tl,
    renderedMap,
    repliesMap,
    wasReloaded: () => reloaded,
    logoutBroadcasts: () => logoutBroadcasts
  };
}

function makeMsg(id, seq, overrides = {}) {
  return {
    id,
    seq,
    sender_id: 'u1',
    sender_name: 'Alice',
    text: `Message ${id}`,
    created_at: new Date(Date.parse('2027-01-01T10:00:00.000Z') + seq * 1000).toISOString(),
    revision: 0,
    reply_to: null,
    reply_sender: null,
    reply_text: null,
    format: [],
    mention_spans: [],
    ...overrides
  };
}

test('synthetic scale 100/1000/10000: zero full rendered.values() scans and linear fixture runtime', () => {
  const results = [];
  for (const n of [100, 1000, 10000]) {
    const {ctx, timeline, renderedMap, repliesMap} = createHarness();
    const baseTime = Date.parse('2027-01-01T00:00:00.000Z');
    const msgs = [];
    for (let i = 0; i < n; i++) {
      const isReply = i > 0 && i % 5 === 0;
      const targetIdx = isReply ? i - 1 : -1;
      msgs.push({
        id: `m-${i}`,
        seq: i + 1,
        sender_id: i % 3 === 0 ? 'u1' : 'u2',
        sender_name: i % 3 === 0 ? 'Alice' : 'Bob',
        text: `Synthetic message ${i} payload`,
        created_at: new Date(baseTime + i * 1000).toISOString(),
        revision: 0,
        reply_to: isReply ? `m-${targetIdx}` : null,
        reply_sender: isReply ? msgs[targetIdx].sender_name : null,
        reply_text: isReply ? msgs[targetIdx].text : null,
        format: [],
        mention_spans: []
      });
    }

    const t0 = performance.now();
    for (const m of msgs) ctx.renderMessageUI(m);
    const insertMs = performance.now() - t0;

    assert.equal(renderedMap.size, n);
    assert.equal(timeline.querySelectorAll('article.message').length, n);
    assert.equal(renderedMap.valuesCalls, 0, `expected 0 rendered.values() calls at n=${n}`);
    assert.equal(renderedMap.valueIterations, 0, `expected 0 rendered.values() iterations at n=${n}`);
    assert.equal(repliesMap.size, Math.floor((n - 1) / 5));

    const t1 = performance.now();
    for (let i = 4; i < Math.min(n, 54); i += 5) {
      ctx.renderMessageUI({...msgs[i], revision: 1, text: `Edited payload ${i}`});
      const replyItem = renderedMap.get(`m-${i + 1}`);
      assert.equal(replyItem.quote.textContent, `${msgs[i].sender_name}: Edited payload ${i}`);
    }
    const editMs = performance.now() - t1;

    assert.equal(renderedMap.valuesCalls, 0, `expected 0 rendered.values() calls after edits at n=${n}`);
    assert.equal(renderedMap.valueIterations, 0);

    results.push({n, insertMs: Number(insertMs.toFixed(2)), editMs: Number(editMs.toFixed(2))});
  }
  assert.ok(results[2].insertMs < 15000, `10000 insert runtime too slow: ${JSON.stringify(results)}`);
});

test('first and additional events preserve welcome removal, date separators, and 5-minute grouping', () => {
  const {ctx, timeline, renderedMap} = createHarness();
  ctx.updateEmptyTimeline();
  assert.equal(timeline.querySelectorAll('.timeline-welcome').length, 1);

  const m1 = makeMsg('m1', 1, {created_at: '2027-01-01T10:00:00.000Z'});
  const m2 = makeMsg('m2', 2, {created_at: '2027-01-01T10:02:00.000Z'});
  const m3 = makeMsg('m3', 3, {created_at: '2027-01-01T10:03:00.000Z', reply_to: 'm1', reply_sender: 'Alice', reply_text: 'Message m1'});
  const m4 = makeMsg('m4', 4, {created_at: '2027-01-01T10:09:00.000Z'});
  const m5 = makeMsg('m5', 5, {sender_id: 'u2', sender_name: 'Bob', created_at: '2027-01-01T10:09:30.000Z'});
  const m6 = makeMsg('m6', 6, {sender_id: 'u2', sender_name: 'Bob', created_at: '2027-01-02T00:01:00.000Z'});

  for (const m of [m1, m2, m3, m4, m5, m6]) ctx.renderMessageUI(m);

  assert.equal(timeline.querySelectorAll('.timeline-welcome').length, 0);
  assert.equal(timeline.querySelectorAll('.date-separator').length, 2);
  assert.equal(renderedMap.get('m1').block.classList.contains('grouped'), false);
  assert.equal(renderedMap.get('m2').block.classList.contains('grouped'), true);
  assert.equal(renderedMap.get('m3').block.classList.contains('grouped'), false);
  assert.equal(renderedMap.get('m4').block.classList.contains('grouped'), false);
  assert.equal(renderedMap.get('m5').block.classList.contains('grouped'), false);
  assert.equal(renderedMap.get('m6').block.classList.contains('grouped'), false);
  assert.equal(renderedMap.valuesCalls, 0);
});

test('whole/partial quotes, null invalidated partial quote, hidden/recalled children, edit, recall, and hidden parent', () => {
  const {ctx, renderedMap} = createHarness();
  const src = makeMsg('src', 1, {text: 'Alpha BETA Gamma', revision: 0});
  const wholeReply = makeMsg('r-whole', 2, {
    sender_id: 'u2', sender_name: 'Bob',
    reply_to: 'src', reply_sender: 'Alice', reply_text: 'Alpha BETA Gamma'
  });
  const partialReply = makeMsg('r-part', 3, {
    sender_id: 'u2', sender_name: 'Bob',
    reply_to: 'src', reply_partial: true,
    reply_range: {start: 6, end: 10, revision: 0},
    reply_sender: 'Alice', reply_text: 'BETA'
  });
  // Server-invalidated partial quote: reply_partial=true with reply_range=null must stay Unavailable on parent updates
  const nullPartialReply = makeMsg('r-part-null', 4, {
    sender_id: 'u2', sender_name: 'Bob',
    reply_to: 'src', reply_partial: true,
    reply_range: null,
    reply_sender: null, reply_text: null
  });
  // Hidden and recalled child replies must NOT have their wiped quotes overwritten when parent updates
  const hiddenChild = makeMsg('r-hidden-child', 5, {
    sender_id: 'u2', sender_name: 'Bob',
    reply_to: 'src', reply_sender: 'Alice', reply_text: 'Alpha BETA Gamma'
  });
  const recalledChild = makeMsg('r-recalled-child', 6, {
    sender_id: 'u2', sender_name: 'Bob',
    reply_to: 'src', reply_sender: 'Alice', reply_text: 'Alpha BETA Gamma'
  });

  for (const m of [src, wholeReply, partialReply, nullPartialReply, hiddenChild, recalledChild]) {
    ctx.renderMessageUI(m);
  }
  ctx.wipeUnavailable(renderedMap.get('r-hidden-child'), true, false);
  ctx.wipeUnavailable(renderedMap.get('r-recalled-child'), false, true);
  assert.equal(renderedMap.get('r-hidden-child').quote.textContent, '');
  assert.equal(renderedMap.get('r-recalled-child').quote.textContent, '');

  assert.equal(renderedMap.get('r-whole').quote.textContent, 'Alice: Alpha BETA Gamma');
  assert.equal(renderedMap.get('r-part').quote.textContent, 'Alice: BETA');
  assert.equal(renderedMap.get('r-part-null').quote.textContent, 'Unavailable');

  // Edit source to revision 1
  ctx.renderMessageUI({...src, revision: 1, text: 'Alpha UPDATED Gamma'});
  assert.equal(renderedMap.get('src').bubble.textContent, 'Alpha UPDATED Gamma');
  assert.equal(renderedMap.get('src').edited.textContent, 'Edited');
  assert.equal(renderedMap.get('r-whole').quote.textContent, 'Alice: Alpha UPDATED Gamma');
  assert.equal(renderedMap.get('r-part').quote.textContent, 'Unavailable');
  assert.equal(renderedMap.get('r-part-null').quote.textContent, 'Unavailable');
  assert.equal(renderedMap.get('r-part-null').m.reply_text, null);
  assert.equal(renderedMap.get('r-hidden-child').quote.textContent, '');
  assert.equal(renderedMap.get('r-recalled-child').quote.textContent, '');

  // Stale lower-revision event is ignored
  ctx.renderMessageUI({...src, revision: 0, text: 'Stale regression text'});
  assert.equal(renderedMap.get('src').bubble.textContent, 'Alpha UPDATED Gamma');
  assert.equal(renderedMap.get('r-whole').quote.textContent, 'Alice: Alpha UPDATED Gamma');

  // Recall via renderMessageUI invalidates remaining active quotes
  ctx.renderMessageUI({...src, revision: 2, recalled: true, text: ''});
  assert.equal(renderedMap.get('src').block.classList.contains('recalled'), true);
  assert.equal(renderedMap.get('r-whole').quote.textContent, 'Unavailable');
  assert.equal(renderedMap.get('r-part').quote.textContent, 'Unavailable');

  // Delete-for-me / hidden via wipeUnavailable uses reverse index (0 values() scans)
  const src2 = makeMsg('src2', 7, {text: 'Secret line'});
  const rep2 = makeMsg('r-src2', 8, {reply_to: 'src2', reply_sender: 'Alice', reply_text: 'Secret line'});
  ctx.renderMessageUI(src2);
  ctx.renderMessageUI(rep2);
  ctx.wipeUnavailable(renderedMap.get('src2'), true, false);
  assert.equal(renderedMap.get('src2').block.classList.contains('hidden-message'), true);
  assert.equal(renderedMap.get('r-src2').quote.textContent, 'Unavailable');
  assert.equal(renderedMap.valuesCalls, 0);
});

test('out-of-order reply before target resolves whole and partial quotes when target arrives', () => {
  const {ctx, renderedMap} = createHarness();
  const rWhole = makeMsg('ro-whole', 2, {reply_to: 't1', reply_sender: null, reply_text: null});
  const rPart = makeMsg('ro-part', 3, {
    reply_to: 't1', reply_partial: true,
    reply_range: {start: 6, end: 11, revision: 0},
    reply_sender: null, reply_text: null
  });
  ctx.renderMessageUI(rWhole);
  ctx.renderMessageUI(rPart);
  assert.equal(renderedMap.get('ro-whole').quote.textContent, 'Unavailable');
  assert.equal(renderedMap.get('ro-part').quote.textContent, 'Unavailable');

  ctx.renderMessageUI(makeMsg('t1', 1, {text: 'Hello WORLD!', revision: 0}));
  assert.equal(renderedMap.get('ro-whole').quote.textContent, 'Alice: Hello WORLD!');
  assert.equal(renderedMap.get('ro-part').quote.textContent, 'Alice: WORLD');
  assert.equal(renderedMap.valuesCalls, 0);
});

test('room switch, stale generation abort, access revocation, invalidateWebSession reload=false, and real logout handler', async () => {
  let visibleRooms = [{id: 'r1', name: 'General', kind: 'group', last_read: 0}, {id: 'r2', name: 'Ops', kind: 'group', last_read: 0}];
  const roomEvents = {
    r1: [
      {message: makeMsg('shared-id', 1, {text: 'Room 1 original'})},
      {message: makeMsg('r1-reply', 2, {reply_to: 'shared-id', reply_sender: 'Alice', reply_text: 'Room 1 original'})}
    ],
    r2: [
      {message: makeMsg('shared-id', 1, {text: 'Room 2 distinct', created_at: '2027-01-01T10:00:02.000Z'})}
    ]
  };
  let releaseStaleRoom1 = null;
  let holdNextRoom1Events = false;
  let logoutPosts = 0;

  const {ctx, document, timeline, renderedMap, repliesMap, wasReloaded, logoutBroadcasts} = createHarness(async (path, method) => {
    if (path === '/api/auth/logout' && method === 'POST') { logoutPosts++; return {}; }
    if (path === '/api/rooms') return {rooms: visibleRooms};
    if (path.includes('/events')) {
      const r = path.split('/')[3];
      if (r === 'r1' && holdNextRoom1Events) {
        holdNextRoom1Events = false;
        await new Promise(resolve => { releaseStaleRoom1 = resolve; });
      }
      const after = Number(new URLSearchParams(path.split('?')[1]).get('after') || 0);
      const events = after === 0 ? (roomEvents[r] || []) : [];
      return {events, next: events.length ? 10 : after, more: false};
    }
    if (path.includes('/social')) return {hidden: [], recalled: [], reactions: [], mentions: [], threads: [], pins: [], flags: []};
    if (path.includes('/read')) return {last_seq: 2, readers: []};
    return {};
  });

  // Start a room 1 sync that pauses mid-flight, then switch to room 2 before it resolves
  holdNextRoom1Events = true;
  const staleSync = ctx.sync();
  await new Promise(r => setTimeout(r, 10));
  ctx.choose(visibleRooms[1]);
  assert.equal(renderedMap.size, 0);
  assert.equal(repliesMap.size, 0);
  assert.equal(ctx.__getLastRenderedItem(), null);

  // Release stale room 1 response: stale generation must abort without polluting room 2
  releaseStaleRoom1();
  await staleSync;
  await new Promise(r => setTimeout(r, 20));
  assert.equal(ctx.room, 'r2');
  assert.equal(renderedMap.size, 1);
  assert.equal(renderedMap.get('shared-id').m.text, 'Room 2 distinct');
  assert.equal(repliesMap.size, 0);
  assert.equal(renderedMap.get('shared-id').block.classList.contains('grouped'), false);
  assert.equal(timeline.querySelectorAll('.date-separator').length, 1);

  // Revoke access to room 2 via refreshRooms
  visibleRooms = [visibleRooms[0]];
  await ctx.refreshRooms();
  assert.equal(ctx.room, '');
  assert.equal(renderedMap.size, 0);
  assert.equal(repliesMap.size, 0);
  assert.equal(ctx.__getLastRenderedItem(), null);
  assert.equal(timeline.children.length, 0);

  // Re-enter room 1 and test invalidateWebSession({reload: false}): clears index, DOM, and increments generation
  ctx.choose(visibleRooms[0]);
  await new Promise(r => setTimeout(r, 20));
  assert.equal(renderedMap.size, 2);
  assert.ok(timeline.children.length > 0);
  const genBeforeInvalidate = ctx.generation;
  ctx.invalidateWebSession(ctx.token, {reload: false});
  assert.equal(ctx.generation, genBeforeInvalidate + 1);
  assert.equal(renderedMap.size, 0);
  assert.equal(repliesMap.size, 0);
  assert.equal(ctx.__getLastRenderedItem(), null);
  assert.equal(timeline.children.length, 0);
  assert.equal(wasReloaded(), false);

  // Restore token, render messages, and invoke the actual $('logout').onclick handler from core.js
  ctx.token = 'b'.repeat(64);
  ctx.renderMessageUI(makeMsg('before-logout', 1, {text: 'Should clear on logout'}));
  ctx.renderMessageUI(makeMsg('reply-before-logout', 2, {reply_to: 'before-logout', reply_sender: 'Alice', reply_text: 'Should clear on logout'}));
  assert.equal(renderedMap.size, 2);
  assert.equal(repliesMap.size, 1);
  const genBeforeLogout = ctx.generation;
  await document.getElementById('logout').onclick();
  assert.equal(logoutPosts, 1);
  assert.equal(logoutBroadcasts(), 1);
  assert.equal(ctx.generation, genBeforeLogout + 1);
  assert.equal(renderedMap.size, 0);
  assert.equal(repliesMap.size, 0);
  assert.equal(ctx.__getLastRenderedItem(), null);
  assert.equal(timeline.children.length, 0);
  assert.equal(ctx.token, '');
  assert.equal(ctx.person, null);
  assert.equal(wasReloaded(), true);
});

test('offline reentry preserves index and applies subsequent incremental events and edits', async () => {
  let offline = false;
  let batch = [
    {message: makeMsg('m1', 1, {text: 'Before offline', created_at: '2027-01-01T10:00:00.000Z'})},
    {message: makeMsg('m2', 2, {text: 'Reply before offline', reply_to: 'm1', reply_sender: 'Alice', reply_text: 'Before offline', created_at: '2027-01-01T10:00:10.000Z'})}
  ];
  const {ctx, renderedMap, repliesMap} = createHarness(async path => {
    if (offline) throw Error('Network offline');
    if (path === '/api/rooms') return {rooms: ctx.rooms};
    if (path.includes('/events')) {
      const after = Number(new URLSearchParams(path.split('?')[1]).get('after') || 0);
      const events = batch.filter(e => e.message.seq > after || (e.eventSeq && e.eventSeq > after));
      const next = events.length ? Math.max(...events.map(e => e.eventSeq || e.message.seq)) : after;
      return {events, next, more: false};
    }
    if (path.includes('/social')) return {hidden: [], recalled: [], reactions: [], mentions: [], threads: [], pins: [], flags: []};
    if (path.includes('/read')) return {last_seq: 2, readers: []};
    return {};
  });

  await ctx.sync();
  assert.equal(renderedMap.size, 2);
  assert.equal(repliesMap.get('m1').size, 1);

  offline = true;
  await ctx.sync();
  assert.equal(renderedMap.size, 2);
  assert.equal(repliesMap.get('m1').size, 1);
  assert.equal(ctx.__getLastRenderedItem().m.id, 'm2');

  offline = false;
  batch = [
    {eventSeq: 3, message: makeMsg('m1', 1, {revision: 1, text: 'Edited after reconnect', created_at: '2027-01-01T10:00:00.000Z'})},
    {eventSeq: 4, message: makeMsg('m3', 3, {text: 'After reconnect', created_at: '2027-01-01T10:00:20.000Z'})}
  ];
  await ctx.sync();

  assert.equal(renderedMap.size, 3);
  assert.equal(renderedMap.get('m2').quote.textContent, 'Alice: Edited after reconnect');
  assert.equal(renderedMap.get('m3').block.classList.contains('grouped'), true);
  assert.equal(ctx.__getLastRenderedItem().m.id, 'm3');
  assert.equal(renderedMap.valuesCalls, 4);
});

test('recordRenderedItem duplicate-id invariant, updateRenderedItem retargeting, and direct-map fallback', () => {
  const {ctx, renderedMap, repliesMap} = createHarness();
  ctx.renderMessageUI(makeMsg('a', 1));
  ctx.renderMessageUI(makeMsg('b', 2, {reply_to: 'a', reply_sender: 'Alice', reply_text: 'Message a'}));
  ctx.renderMessageUI(makeMsg('c', 3, {reply_to: 'a', reply_sender: 'Alice', reply_text: 'Message a'}));
  assert.equal(repliesMap.get('a').size, 2);
  assert.equal(ctx.lastRenderedMessage().id, 'c');

  // Duplicate-id call on middle item 'b': removes stale 'b' from 'a', re-indexes under 'c', keeps tail 'c' unchanged
  const oldB = renderedMap.get('b');
  const replacementB = {...oldB, m: makeMsg('b', 2, {reply_to: 'c', revision: 1})};
  ctx.recordRenderedItem(replacementB);
  assert.equal(repliesMap.get('a').size, 1);
  assert.equal(repliesMap.get('a').has(oldB), false);
  assert.equal(repliesMap.get('c').size, 1);
  assert.equal(repliesMap.get('c').has(replacementB), true);
  assert.equal(ctx.lastRenderedMessage().id, 'c');

  // Duplicate-id call on tail item 'c': updates tail pointer to the replacement item and cleans empty 'a' bucket
  const oldC = renderedMap.get('c');
  const replacementC = {...oldC, m: makeMsg('c', 3, {reply_to: null, revision: 1, text: 'Tail replaced'})};
  ctx.recordRenderedItem(replacementC);
  assert.equal(repliesMap.has('a'), false);
  assert.equal(ctx.lastRenderedMessage().text, 'Tail replaced');

  // updateRenderedItem retargeting moves entry cleanly between buckets
  ctx.updateRenderedItem(replacementB, makeMsg('b', 2, {reply_to: 'a', revision: 2}));
  assert.equal(repliesMap.has('c'), false);
  assert.equal(repliesMap.get('a').size, 1);

  // Direct-map fallback: if rendered is mutated externally without helpers, lastRenderedMessage self-heals once
  renderedMap.clear();
  assert.equal(ctx.lastRenderedMessage(), undefined);
  assert.equal(repliesMap.size, 0);
  const externalA = {m: makeMsg('ext-1', 1)};
  const externalB = {m: makeMsg('ext-2', 2)};
  renderedMap.set('ext-1', externalA);
  renderedMap.set('ext-2', externalB);
  assert.equal(ctx.lastRenderedMessage().id, 'ext-2');
  const callsAfterHeal = renderedMap.valuesCalls;
  assert.equal(ctx.lastRenderedMessage().id, 'ext-2');
  assert.equal(renderedMap.valuesCalls, callsAfterHeal, 'subsequent lastRenderedMessage calls must be O(1)');
});
