export function attendancePilotConfig(value) {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Object.keys(value).some(key => !['enabled', 'accounts', 'configurators', 'publicOrigin'].includes(key)) ||
      typeof value.enabled !== 'boolean') throw Error('Invalid Attendance pilot configuration');
  if (!value.enabled) return null;
  const { accounts, configurators = [], publicOrigin } = value;
  const account = id => typeof id === 'string' && /^[a-z][a-z0-9_-]{2,39}$/.test(id);
  if (!Array.isArray(accounts) || !accounts.length || !accounts.every(account) ||
      new Set(accounts).size !== accounts.length || !Array.isArray(configurators) ||
      !configurators.every(id => accounts.includes(id)) || new Set(configurators).size !== configurators.length) {
    throw Error('Explicit Attendance pilot enrollment is required');
  }
  let origin;
  try { origin = new URL(publicOrigin); } catch { throw Error('Invalid Attendance HTTPS origin'); }
  if (origin.protocol !== 'https:' || origin.origin !== publicOrigin) throw Error('Invalid Attendance HTTPS origin');
  return { enabled: true, accounts: [...accounts], configurators: [...configurators], publicOrigin };
}
