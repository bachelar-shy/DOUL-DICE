// B1, isolated Phase A consumer. No transport, storage or read side effects.
// Capture pending.window/events/social at dispatch. Return that exact scope in
// {type: 'response' | 'cancel' | 'failure', request, response}. Never derive
// it from the selected room at completion. sessionId is an opaque tag, not a token.
// On /updates dispatch {type: 'invalidate', identity}. Drain needsEvents, then
// fetch /social when needsVisibility. needsSnapshot requires latest/first_unread.
export const MESSAGE_WINDOW_LIMIT = 240;
export const MESSAGE_WINDOW_PAGE_SIZE = 80;
const MAX_PAGE = 100;
const staged = Symbol('unpublished rows');
class GuardOverflow extends Error {}
const rowsOf = state => state[staged] ?? state.messages;
const counter = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => counter(n) && n > 0;
const id = s => typeof s === 'string' && s.length > 0 && s.length <= 200;
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const bool = b => typeof b === 'boolean';
const initial = mode => mode === 'latest' || mode === 'first_unread';
const directional = mode => mode === 'before' || mode === 'after';
const slot = mode => mode === 'events' || mode === 'social' ? mode : 'window';

function check(condition, reason) {
  if (!condition) throw new TypeError(`Invalid message window: ${reason}`);
}

function scope({ actorId, sessionId, roomId, epoch, generation } = {}) {
  check([actorId, sessionId, roomId, epoch].every(id) && counter(generation), 'identity');
  return { actorId, sessionId, roomId, epoch, generation };
}

function matches(a, b) {
  return a?.actorId === b.actorId && a.sessionId === b.sessionId && a.roomId === b.roomId &&
    a.epoch === b.epoch && a.generation === b.generation;
}

export function createMessageWindow(identity, {
  pageSize = MESSAGE_WINDOW_PAGE_SIZE, maxResident = MESSAGE_WINDOW_LIMIT
} = {}) {
  check(positive(pageSize) && pageSize <= MAX_PAGE && positive(maxResident) &&
    maxResident >= pageSize && maxResident <= MESSAGE_WINDOW_LIMIT, 'limits');
  return {
    identity: scope(identity), pageSize, maxResident, messages: [], pending: {}, serial: 0,
    eventCursor: null, snapshotWatermark: null, newestKnownSeq: null,
    minimumWatermark: 0, knownNewerThan: 0,
    hasOlder: false, hasNewer: false, needsSnapshot: true, needsEvents: false, moreEvents: false,
    needsVisibility: false, history: new Map(), guards: new Map(), visibility: new Map(),
    visibilityFloor: { hidden: 0, recalled: 0 }, error: null
  };
}

// A candidate only. The caller must still verify viewport, focus and membership.
export function messageWindowReadTarget(state) {
  if (state.needsSnapshot || state.needsEvents || state.needsVisibility || state.hasNewer ||
      Object.keys(state.pending).length) return null;
  return state.messages.at(-1)?.seq ?? null;
}

function withhold(state, rows = rowsOf(state)) {
  const pending = { ...state.pending };
  delete pending.social; // Only a social fetch started AFTER this change can publish.
  return { ...state, pending, messages: [], [staged]: rows, needsVisibility: true };
}

function gapGuards(state, end = 0) {
  return new Map([...state.guards].filter(([, guard]) => guard.gap && guard.seq > end));
}

function resnapshot(state, error) {
  // Retain cursor and known message high-water marks as floors, never as proof
  // that the failed batch was consumed. Drop every outstanding transport ticket.
  return { ...state, pending: {}, guards: gapGuards(state), messages: [], [staged]: null, needsSnapshot: true,
    needsVisibility: false, needsEvents: false, hasOlder: false, hasNewer: false, error };
}

function atEdge(rows, request) {
  const edge = request.direction === 'before' ? rows[0] : rows.at(-1);
  return edge?.id === request.anchorId && edge.seq === request.anchorSeq;
}

// One outstanding position change, one event batch and one social refresh.
// A newer request supersedes its slot, including retries with a reused requestId.
export function beginMessagePage(state, input) {
  const { direction, requestId, identity } = input;
  check(matches(identity, state.identity) && id(requestId), 'request identity');
  const serial = state.serial + 1;
  const request = { direction, requestId, serial, identity: Object.freeze(scope(identity)) };
  check(positive(serial) && (initial(direction) || !state.needsSnapshot), 'snapshot required');
  if (direction === 'events') {
    check(input.after === state.eventCursor, 'event cursor');
    request.after = input.after;
    state = withhold({ ...state, needsEvents: true });
  } else if (direction === 'social') {
    check(!state.needsEvents, 'drain events first');
    state = withhold(state);
  } else {
    if (state.pending.window) state = { ...state, guards: gapGuards(state) };
    check(initial(direction) || directional(direction) || direction === 'around', 'direction');
    const { limit = state.pageSize, anchorId, anchorSeq } = input;
    check(positive(limit) && limit <= Math.min(MAX_PAGE, state.maxResident), 'page limit');
    request.limit = limit;
    if (initial(direction)) {
      check(anchorId == null && anchorSeq == null, 'unexpected anchor');
    } else if (direction === 'around' && anchorSeq === undefined) {
      check(id(anchorId) && uuid.test(anchorId), 'anchor id');
      request.anchorId = anchorId.toLowerCase();
    } else {
      check(id(anchorId) && positive(anchorSeq), 'anchor');
      Object.assign(request, { anchorId, anchorSeq });
      if (directional(direction)) {
        check(atEdge(rowsOf(state), request), 'non-edge request');
        check(direction === 'before' ? state.hasOlder : state.hasNewer, 'no more messages');
      }
    }
  }
  return { ...state, serial, pending: { ...state.pending, [slot(direction)]: Object.freeze(request) } };
}

function registered(state, request) {
  if (!matches(request?.identity, state.identity)) return false;
  const current = state.pending[slot(request.direction)];
  return current && ['serial', 'requestId', 'direction', 'limit', 'anchorId', 'anchorSeq', 'after']
    .every(key => current[key] === request[key]);
}

function validateMessage(m, room) {
  check(m?.room_id === room && id(m.id) && positive(m.seq) && counter(m.revision) &&
    bool(m.hidden) && bool(m.recalled) && typeof m.text === 'string' &&
    (m.reply_to == null || id(m.reply_to)), 'message');
}

// Hidden and recalled are independent, monotone restrictions. Construct a
// placeholder by allowlist so attachments, cards, spans and quotes cannot leak.
function project(m, guard, source, currentSource, raced = false) {
  const hidden = m.hidden || !!guard?.hidden;
  const recalled = m.recalled || !!guard?.recalled;
  if (hidden || recalled) {
    return { id: m.id, seq: m.seq, room_id: m.room_id, revision: Math.max(m.revision, guard?.revision ?? 0),
      hidden, recalled, text: '', reply_to: null, reply_text: null, reply_sender: null,
      reply_range: null, reply_partial: false, attachments: [], attachment: null,
      forwarded: null, mentions: [], mention_spans: [], format: [] };
  }
  if (source?.hidden || source?.recalled ||
      (!m.reply_to && (m.reply_text != null || m.reply_sender != null || m.reply_range != null))) {
    return { ...m, reply_text: null, reply_sender: null, reply_partial: false, reply_range: null };
  }
  // Match projectReplyQuote: a selection belongs to one revision, whereas
  // an already-visible full quote follows the source's current projection.
  // Neither a missing quote nor an invalid selection grants access to text.
  if (m.reply_range != null || m.reply_partial) {
    const revision = m.reply_range?.revision;
    if (!counter(revision) || revision < source?.revision) {
      return { ...m, reply_text: null, reply_sender: null, reply_partial: true, reply_range: null };
    }
    return m;
  }
  if (typeof m.reply_text !== 'string') return m;
  if (currentSource) {
    const sender = m.reply_sender != null && currentSource.sender_name != null
      ? currentSource.sender_name : m.reply_sender;
    if (m.reply_text === currentSource.text && m.reply_sender === sender) return m;
    return { ...m, reply_text: currentSource.text, reply_sender: sender };
  }
  if (raced) return { ...m, reply_text: null, reply_sender: null };
  return m;
}

// One transient index for identity, revision floors and coverage. History is
// a rolling set of recently displaced IDs, including plain unedited rows.
// Guards pin events that raced a request or are still beyond a known gap.
function messageIndex(state) {
  const known = new Map(state.history);
  const seqs = new Map();
  for (const [key, row] of known) seqs.set(row.seq, key);
  function add(key, row) {
    const prior = known.get(key);
    check(!prior || prior.seq === row.seq, 'message sequence changed');
    check(!seqs.has(row.seq) || seqs.get(row.seq) === key, 'duplicate message sequence');
    seqs.set(row.seq, key);
    known.delete(key);
    known.set(key, { seq: row.seq, revision: Math.max(prior?.revision ?? 0, row.revision),
      hidden: row.hidden || !!prior?.hidden, recalled: row.recalled || !!prior?.recalled });
  }
  for (const [key, guard] of state.guards) add(key, guard);
  for (const row of rowsOf(state)) add(row.id, row);
  return { known, add };
}

function stageRows(state, rows, known, incoming, raced = () => false) {
  // Window pages and journal batches both carry canonical source projections.
  // Equal revisions can still repair a reply fetched before its source.
  // Only use this response's freshest rows, never cache their bodies in history.
  const sources = new Map();
  for (const row of incoming) {
    if (row.revision === known.get(row.id).revision) sources.set(row.id, row);
  }
  const messages = rows.map(m => project(m, known.get(m.id), known.get(m.reply_to),
    sources.get(m.reply_to), raced(m)));
  for (const m of messages) known.delete(m.id);
  while (known.size > MESSAGE_WINDOW_LIMIT) known.delete(known.keys().next().value);
  return withhold({ ...state, history: known }, messages);
}

function validateWindow(state, request, data) {
  const { direction: mode, anchorId, anchorSeq, limit } = request;
  const { messages, bounds, anchor, has_older: older, has_newer: newer,
    event_watermark: watermark, first_unread: unread, positioned_by: position } = data;
  check(data.room_id === state.identity.roomId && data.membership_epoch === state.identity.epoch &&
    data.mode === mode && data.limit === limit && data.max_limit === MAX_PAGE &&
    bool(older) && bool(newer) && !Object.hasOwn(data, 'hasMore') &&
    Array.isArray(messages) && messages.length <= limit, 'window envelope');
  check(bounds?.count === messages.length && bounds.oldest_seq === (messages[0]?.seq ?? null) &&
    bounds.newest_seq === (messages.at(-1)?.seq ?? null), 'bounds');
  check(data.event_cursor_eligible === initial(mode) &&
    (initial(mode) ? counter(watermark) && watermark >= Math.max(state.eventCursor ?? 0, state.minimumWatermark) &&
      (watermark === 0) === (messages.length === 0) : watermark === null), 'watermark');
  const { known, add } = messageIndex(state);
  let previous = 0;
  for (const m of messages) {
    validateMessage(m, data.room_id);
    const prior = known.get(m.id);
    add(m.id, m);
    check(!prior || m.revision >= prior.revision || prior.hidden || prior.recalled, 'stale page revision');
    check(m.seq > previous, 'message order');
    previous = m.seq;
  }
  const fallback = mode === 'first_unread' && position === 'latest_fallback';
  check(position === mode || fallback, 'position');
  if (mode === 'first_unread') {
    check(counter(unread?.last_read) && (fallback ? unread.seq === null && unread.id === null :
      unread.seq === anchor?.seq && unread.id === anchor?.id && unread.seq > unread.last_read), 'unread');
  } else check(unread === null, 'unexpected unread');
  if (mode === 'latest' || fallback) {
    check(!newer && anchor === null, 'invalid latest');
  } else {
    if (!initial(mode)) {
      check(anchor?.id === anchorId && positive(anchor.seq) &&
        (anchor.seq === anchorSeq || (mode === 'around' && anchorSeq === undefined)), 'response anchor');
    }
    if (directional(mode)) {
      const before = mode === 'before';
      check(messages.length && (before ? newer && previous < anchorSeq : older && messages[0].seq > anchorSeq),
        'no directional progress');
    } else {
      check(messages.some(m => m.id === anchor?.id && m.seq === anchor.seq && !m.hidden && !m.recalled),
        'missing center');
    }
  }
  const more = mode === 'before' ? older : mode === 'after' ? newer : older || newer;
  check(!more || messages.length === limit, 'short nonterminal page');
  return known;
}

function installWindow(state, request, data) {
  const known = validateWindow(state, request, data);
  const mode = request.direction;
  const snapshot = initial(mode);
  const base = rowsOf(state);
  check(!directional(mode) || atEdge(base, request), 'edge moved');
  const incoming = data.messages;
  // A sparse key space is valid, but an observed ID inside the claimed
  // interval cannot be skipped. This includes creates seen during a gap.
  const covered = new Set(incoming.map(m => m.id));
  const low = mode === 'after' ? request.anchorSeq : data.has_older ? incoming[0].seq - 1 : 0;
  const high = mode === 'before' ? request.anchorSeq - 1 : incoming.at(-1)?.seq ?? 0;
  for (const [key, { seq }] of known) {
    check(seq <= low || seq > high || covered.has(key), 'page skipped known message');
  }
  let rows = structuredClone(incoming);
  let { has_older: hasOlder, has_newer: hasNewer } = data;
  if (mode === 'before') {
    rows = [...rows, ...base];
    hasNewer = state.hasNewer || rows.length > state.maxResident;
    rows = rows.slice(0, state.maxResident);
  } else if (mode === 'after') {
    rows = [...base, ...rows];
    hasOlder = state.hasOlder || rows.length > state.maxResident;
    rows = rows.slice(-state.maxResident);
  }
  // An older after/around response can predate a live arrival in a gap.
  const end = rows.at(-1)?.seq ?? 0;
  if (end < state.newestKnownSeq || (state.knownNewerThan && end <= state.knownNewerThan)) {
    check(!snapshot || hasNewer, 'snapshot lost tail');
    hasNewer = true;
  }
  // This ticket is consumed. Only outstanding gap evidence remains pinned.
  const next = { ...state, hasOlder, hasNewer, guards: gapGuards(state, end), pending: {}, error: null,
    newestKnownSeq: Math.max(state.newestKnownSeq ?? 0, end) || null,
    knownNewerThan: hasNewer ? Math.max(state.knownNewerThan, end) : 0,
    needsSnapshot: false, needsEvents: !snapshot || state.needsEvents };
  if (snapshot) {
    next.minimumWatermark = 0;
    // A concurrent /events response may have proved that there is at least
    // one event beyond this snapshot. A watermark at that cursor cannot clear it.
    next.moreEvents = state.moreEvents && data.event_watermark === state.eventCursor;
    next.needsEvents ||= next.moreEvents;
    next.eventCursor = data.event_watermark;
    next.snapshotWatermark = { kind: mode, seq: data.event_watermark };
  }
  // Historical pages have no journal fence. Start a new catch-up from the
  // existing cursor before allowing a fresh /social response to publish.
  return stageRows(next, rows, known, incoming, m => !snapshot && covered.has(m.id) &&
    state.guards.get(m.reply_to)?.changedDuring === request.serial);
}

function applyEvents(state, request, data) {
  const { events, next, more } = data;
  check(request.after === state.eventCursor && bool(more) && Array.isArray(events) &&
    events.length <= MAX_PAGE && (!more || events.length === MAX_PAGE) &&
    (!state.moreEvents || events.length > 0), 'event batch');
  const guards = new Map(state.guards);
  const { known, add } = messageIndex(state);
  const rows = [...rowsOf(state)];
  let { eventCursor, newestKnownSeq, hasOlder, hasNewer } = state;
  for (const event of events) {
    const { seq, type, message: m, revision } = event;
    const created = type === 'message.created';
    validateMessage(m, state.identity.roomId);
    check(positive(seq) && seq > eventCursor && (created ? revision === 0 :
      type === 'message.edited' && positive(revision)) && revision <= m.revision, 'event');
    const prior = known.get(m.id);
    add(m.id, m);
    eventCursor = seq;
    newestKnownSeq = Math.max(newestKnownSeq ?? 0, m.seq);
    const i = rows.findIndex(row => row.id === m.id);
    const tail = rows.at(-1)?.seq ?? 0;
    // The server projects the latest message even on older create events.
    const edited = m.revision > (prior?.revision ?? 0);
    const guard = guards.get(m.id);
    const gap = guard?.gap || ((hasNewer || !created) && m.seq > tail);
    if (gap || guard || (state.pending.window && (edited || m.hidden || m.recalled))) {
      guards.set(m.id, { ...known.get(m.id), gap,
        changedDuring: edited ? state.pending.window?.serial : guard?.changedDuring });
      if (guards.size > MESSAGE_WINDOW_LIMIT) throw new GuardOverflow('revision history exhausted');
    }
    if (i !== -1) {
      if (m.revision >= rows[i].revision) rows[i] = structuredClone(m);
    } else if (m.seq > tail) {
      if (created && !hasNewer) {
        rows.push(structuredClone(m));
        if (rows.length > state.maxResident) {
          rows.shift();
          hasOlder = true;
        }
      } else hasNewer = true;
    } else {
      check(hasOlder && m.seq < rows[0].seq, 'missing resident event target');
    }
  }
  check(next === eventCursor, 'event continuation');
  return stageRows({ ...state, eventCursor, guards, newestKnownSeq, hasOlder, hasNewer,
    needsEvents: more, moreEvents: more }, rows, known, events.map(e => e.message));
}

function applySocial(state, data) {
  const rows = rowsOf(state);
  // /social contains room-wide, monotone ID lists. Keep bounded sticky IDs.
  // Above the cap, intersect the fresh full response with residents and quote
  // sources and reject regressing lists. Never retain the room-wide payload.
  const relevant = new Set(rows.flatMap(m => [m.id, m.reply_to]));
  const visibilityFloor = { ...state.visibilityFloor };
  const restrictions = new Map(state.visibility);
  let overflow = false;
  for (const flag of ['hidden', 'recalled']) {
    const list = data[flag];
    check(Array.isArray(list) && list.length >= visibilityFloor[flag], 'visibility list');
    const seen = new Set();
    for (const key of list) {
      check(id(key) && !seen.has(key), 'visibility id');
      seen.add(key); // Check the entire list, including IDs outside the cache.
      if (relevant.has(key) || restrictions.has(key) || restrictions.size < MESSAGE_WINDOW_LIMIT) {
        restrictions.set(key, { ...restrictions.get(key), [flag]: true });
      } else {
        overflow = true;
      }
    }
  }
  overflow ||= restrictions.size > MESSAGE_WINDOW_LIMIT;
  if (overflow) {
    visibilityFloor.hidden = data.hidden.length;
    visibilityFloor.recalled = data.recalled.length;
  }
  const messages = rows.map(m => project(m, restrictions.get(m.id), restrictions.get(m.reply_to)));
  // Prioritize exactly one protected ID per resident (a placeholder or
  // its quote source). Never let unrelated social IDs crowd these out.
  const visibility = new Map();
  for (const m of messages) {
    const key = m.hidden || m.recalled ? m.id : m.reply_to;
    if (restrictions.has(key)) visibility.set(key, restrictions.get(key));
  }
  for (const [key, flags] of restrictions) {
    if (visibility.size === MESSAGE_WINDOW_LIMIT) break;
    visibility.set(key, flags);
  }
  const next = { ...state, messages, visibility, visibilityFloor, [staged]: null, needsVisibility: false };
  // A pending window can contain any discarded ID, including through
  // reply_to. A later list length cannot prove its visibility.
  return overflow && state.pending.window
    ? resnapshot(next, 'visibility overflow during window request') : next;
}

export function reduceMessageWindow(state, action) {
  if (action.type === 'invalidate') {
    if (!matches(action.identity, state.identity)) return state;
    if (state.needsSnapshot) return { ...state, pending: {} };
    return withhold({ ...state, pending: {}, guards: gapGuards(state), needsEvents: true });
  }
  check(['response', 'cancel', 'failure'].includes(action.type), 'action');
  const { request, response } = action;
  if (!registered(state, request)) return state;
  const key = slot(request.direction);
  const pending = { ...state.pending };
  delete pending[key];
  const next = { ...state, pending };
  if (action.type === 'cancel') return key === 'window' ? { ...next, guards: gapGuards(state) } : next;
  if (action.type === 'failure') return resnapshot(next, 'request failed');
  try {
    if (key === 'events') return applyEvents(next, request, response);
    if (key === 'social') return applySocial(next, response);
    return installWindow(next, request, response);
  } catch (error) {
    const failed = resnapshot(next, error.message);
    if (error instanceof GuardOverflow) {
      failed.guards = new Map();
      // Dropped revision guards must be covered by the replacement snapshot.
      // This is a lower bound only. Never advance the cursor on a failed batch.
      if (key === 'events' && counter(response.next)) failed.minimumWatermark = response.next;
    }
    return failed;
  }
}
