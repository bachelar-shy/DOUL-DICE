// Pure identity-link contract. Only consume claims from a verified OIDC flow.
// This module is not a token verifier or a replacement for live account checks.
const deny = () => Object.assign(new Error('Account link unavailable'), {status: 403});
const text = v => typeof v === 'string' && v.length > 0 && v.length <= 512 && v.trim() === v && !/[\u0000-\u001f\u007f]/u.test(v);
const diceId = v => typeof v === 'string' && /^[a-z][a-z0-9_-]{2,39}$/.test(v);
export function createIdentityLinks({issuer, rows}) {
  if (!text(issuer) || !Array.isArray(rows)) throw new TypeError('Invalid identity registry');
  const url = new URL(issuer);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new TypeError('Invalid issuer');
  const subjects = new Map(), dice = new Set(), tasks = new Set();
  for (const row of rows) {
    if (!row || row.issuer !== issuer || !text(row.subject) || !diceId(row.diceId) || typeof row.enabled !== 'boolean' || typeof row.taskEnabled !== 'boolean' || (row.taskId !== null && !text(row.taskId)) || (row.taskEnabled && row.taskId === null)) throw new TypeError('Invalid identity link');
    if (subjects.has(row.subject) || dice.has(row.diceId) || (row.taskId !== null && tasks.has(row.taskId))) throw new TypeError('Ambiguous identity link');
    const value = Object.freeze({diceId: row.diceId, taskId: row.taskId, enabled: row.enabled, taskEnabled: row.taskEnabled});
    subjects.set(row.subject, value); dice.add(row.diceId);
    if (row.taskId !== null) tasks.add(row.taskId);
  }
  return Object.freeze({
    resolve(verifiedClaims, {requireTask = false} = {}) {
      if (!verifiedClaims || verifiedClaims.iss !== issuer || !text(verifiedClaims.sub) || typeof requireTask !== 'boolean') throw deny();
      const link = subjects.get(verifiedClaims.sub);
      if (!link?.enabled || (requireTask && (!link.taskEnabled || link.taskId === null))) throw deny();
      return Object.freeze({diceId: link.diceId, taskId: link.taskEnabled ? link.taskId : null});
    }
  });
}
