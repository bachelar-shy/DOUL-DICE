// B2.1 is opt-in and has no bootstrap. One controller per authenticated room
// visit. B2.2 owns choose()/sync(), DOM positioning, and any actual read POST.
// On an updates wake call sync() immediately. Clear the old display while
// loading. A true result publishes a view. catching_up needs another sync
// turn, resnapshot needs an explicit open(). No silent fallback to replay.
import {
  beginMessagePage, createMessageWindow, messageWindowReadTarget, reduceMessageWindow
} from './message-window-reducer.js';
import { createMessageWindowTransport } from './message-window-transport.js';

const MAX_EVENT_PAGES = 3;

export function createMessageWindowController({
  enabled = false, identity, currentIdentity, api, pageSize, maxResident
} = {}) {
  let status = enabled === true ? 'idle' : 'disabled';
  let state = enabled === true ? createMessageWindow(identity, { pageSize, maxResident }) : null;
  const transport = state && createMessageWindowTransport({ identity: state.identity, currentIdentity, api });
  let active = null;
  let publication = null;
  let failureStatus = null;

  function close() {
    const previous = active;
    active = publication = state = null;
    status = 'closed';
    previous?.abort();
  }

  function current() {
    if (state && !transport.isCurrent()) close();
    return state !== null;
  }

  function view() {
    if (!current() || status !== 'ready') return { status, messages: [] };
    // No reducer internals, staged bodies, full social response or live references.
    return { status, publication, messages: structuredClone(state.messages),
      hasOlder: state.hasOlder, hasNewer: state.hasNewer, eventCursor: state.eventCursor };
  }

  // Require the exact publication that the caller finished positioning.
  function readTarget({ publication: rendered, visible, positioned, atEnd, lastRead } = {}) {
    if (!current() || status !== 'ready' || rendered !== publication || visible !== true ||
        positioned !== true || atEnd !== true || !Number.isSafeInteger(lastRead) || lastRead < 0) return null;
    const seq = messageWindowReadTarget(state);
    return seq > lastRead ? seq : null;
  }

  async function run(mode, anchorId) {
    if (!current()) return false;
    failureStatus = null;
    const input = { direction: mode };
    if (mode === 'before' || mode === 'after') {
      const before = mode === 'before';
      if (status !== 'ready' || !(before ? state.hasOlder : state.hasNewer)) return false;
      const edge = before ? state.messages[0] : state.messages.at(-1);
      input.anchorId = edge.id;
      input.anchorSeq = edge.seq;
    } else if (mode === 'around') {
      // A fresh jump may supersede an older position request while its transport
      // is still settling. The ready reducer state remains authoritative.
      if (state.needsSnapshot) return false;
      input.anchorId = anchorId;
    } else if (mode === 'sync' && state.needsSnapshot) {
      // A wake can supersede the initial snapshot before its response arrives.
      if (!state.pending.window) return false;
      input.direction = state.pending.window.direction;
    }

    const previous = active;
    const operation = new AbortController();
    active = operation;
    publication = null;
    status = 'loading';
    for (const request of Object.values(state.pending)) {
      state = reduceMessageWindow(state, { type: 'cancel', request });
    }
    previous?.abort();

    const live = () => active === operation && current();
    async function receive(options) {
      if (!live()) return false;
      const { direction } = options;
      state = beginMessagePage(state, { ...options, identity: state.identity, requestId: String(state.serial + 1) });
      const request = state.pending[direction] ?? state.pending.window;
      const response = await transport.get(request, operation.signal);
      if (!live()) return false;
      state = reduceMessageWindow(state, { type: 'response', request, response });
      return !state.needsSnapshot;
    }

    try {
      if (!live()) return false;
      if (input.direction === 'sync') {
        state = reduceMessageWindow(state, { type: 'invalidate', identity: state.identity });
      } else if (!await receive(input)) return false;

      // Start at the snapshot watermark, including zero for an empty room.
      // Never publish a partial drain, even if its last message looks like a tail.
      for (let count = 0; count < MAX_EVENT_PAGES; count++) {
        if (!live() || !await receive({ direction: 'events', after: state.eventCursor })) return false;
        if (!live()) return false;
        if (!state.needsEvents) break;
      }
      if (state.needsEvents) {
        status = 'catching_up';
        return false;
      }
      if (!await receive({ direction: 'social' }) || !live() || state.needsVisibility) return false;
      publication = Object.freeze({});
      status = 'ready';
      return true;
    } catch (error) {
      if (!live()) return false;
      failureStatus = Number.isInteger(error?.status) ? error.status : null;
      if (error?.status === 401 || error?.status === 403) {
        close();
      } else {
        for (const request of Object.values(state.pending)) {
          state = reduceMessageWindow(state, { type: 'failure', request });
        }
      }
      return false;
    } finally {
      if (active === operation) {
        active = null;
        if (status === 'loading') status = 'resnapshot';
      }
    }
  }

  return Object.freeze({
    open(mode = 'latest') {
      if (!['latest', 'first_unread'].includes(mode)) throw new TypeError('Invalid entry mode');
      return run(mode);
    },
    before: () => run('before'), after: () => run('after'), around: id => run('around', id),
    sync: () => run('sync'), view, readTarget, failureStatus: () => failureStatus, close
  });
}
