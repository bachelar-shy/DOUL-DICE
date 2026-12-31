// v018's api() owns bearer handling. sessionId is a local login generation
// tag, never the bearer. Only /window accepts and echoes membership_epoch.
const fields = ['actorId', 'sessionId', 'roomId', 'epoch', 'generation'];
const positive = n => Number.isSafeInteger(n) && n > 0;

function pathFor(ticket) {
  const { direction, identity, after, limit, anchorId, anchorSeq } = ticket;
  const root = '/api/rooms/' + identity.roomId;
  if (direction === 'social') return root + '/social';
  if (direction === 'events') {
    if (after !== 0 && !positive(after)) throw new TypeError('Invalid event cursor');
    return root + '/events?after=' + after;
  }
  if (!positive(limit) || limit > 100) throw new TypeError('Invalid window limit');
  const query = new URLSearchParams({ mode: direction, limit, membership_epoch: identity.epoch });
  if (direction === 'around' && anchorSeq === undefined) {
    if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(anchorId)) {
      throw new TypeError('Invalid message ID');
    }
    query.set('anchor_id', anchorId);
  } else if (['around', 'before', 'after'].includes(direction)) {
    // B1 verifies both edge fields. Phase A takes exactly one on the wire.
    if (!positive(anchorSeq) || !anchorId) throw new TypeError('Invalid message anchor');
    query.set('anchor_seq', anchorSeq);
  } else if (!['latest', 'first_unread'].includes(direction) || anchorId != null || anchorSeq != null) {
    throw new TypeError('Invalid window mode');
  }
  return root + '/messages/window?' + query;
}

export function createMessageWindowTransport({ identity, currentIdentity, api }) {
  if (typeof api !== 'function' || typeof currentIdentity !== 'function' ||
      !['actorId', 'sessionId', 'roomId', 'epoch'].every(k => typeof identity?.[k] === 'string' && identity[k]) ||
      !Number.isSafeInteger(identity.generation) || identity.generation < 0 ||
      !/^[a-z0-9-]+$/.test(identity.roomId) || !/^[a-f0-9]{32}$/.test(identity.epoch)) {
    throw new TypeError('Invalid window transport');
  }
  const scope = Object.freeze({ ...identity });
  const matches = other => fields.every(key => other?.[key] === scope[key]);
  function isCurrent() {
    try { return matches(currentIdentity()); } catch { return false; }
  }

  async function get(ticket, signal) {
    if (!matches(ticket.identity) || signal.aborted || !isCurrent()) throw new Error('Expired window request');
    const data = await api(pathFor(ticket), 'GET', undefined, { signal });
    if (signal.aborted || !isCurrent()) throw new Error('Expired window request');
    return data;
  }
  return { get, isCurrent };
}
