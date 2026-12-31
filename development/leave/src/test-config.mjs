import { isAbsolute } from 'node:path';

export function parseWorkplaceTestConfig(config) {
  const { hosts, accounts, reviewer, alternate, checkpointPath } = config ?? {};
  if (!Array.isArray(hosts) || hosts.length === 0 || hosts.length > 8 ||
      hosts.some(host => typeof host !== 'string' || !/^[a-z0-9.-]+:8444$/.test(host)) ||
      new Set(hosts).size !== hosts.length || !Array.isArray(accounts) ||
      accounts.length < 2 || accounts.length > 30 ||
      accounts.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) ||
      new Set(accounts).size !== accounts.length || reviewer === alternate ||
      !accounts.includes(reviewer) || !accounts.includes(alternate) ||
      typeof checkpointPath !== 'string' || !isAbsolute(checkpointPath)) {
    throw Error('Invalid Workplace test configuration');
  }
  return { hosts: new Set(hosts), accounts, reviewer, alternate, checkpointPath };
}
