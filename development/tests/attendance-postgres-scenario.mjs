import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createPostgresAttendance } from '../services/attendance/postgres.mjs';
import { attendancePrefix } from '../services/attendance/service.mjs';

export const date = '2026-12-18';
export const local = (hour, minute = '00', day = date) => new Date(day + 'T' + hour + ':' + minute + ':00+07:00').toISOString();
export const enrollment = ['pg-config', 'pg-member', 'pg-night', 'pg-lead', 'pg-alt', 'pg-export', 'pg-other', 'pg-disabled'];
export const roles = {
  'pg-config': 'hr', 'pg-member': 'crew', 'pg-night': 'crew', 'pg-lead': 'crew', 'pg-alt': 'hr',
  'pg-export': 'hr', 'pg-other': 'other', 'pg-disabled': 'crew', 'pg-outsider': 'crew'
};

export async function seedAttendanceIdentity(query) {
  for (const [id, name] of [['crew', 'Synthetic crew'], ['hr', 'Synthetic HR'], ['other', 'Synthetic other']]) {
    await query('INSERT INTO public.departments(id,name) VALUES($1,$2)', [id, name]);
  }
  for (const [id, department] of Object.entries(roles)) {
    await query('INSERT INTO public.users(id,name) VALUES($1,$2)', [id, 'Synthetic ' + id]);
    await query('INSERT INTO public.employee_profiles(user_id,department_id,enabled) VALUES($1,$2,$3)',
      [id, department, id === 'pg-disabled' ? 0 : 1]);
  }
}

export function attendanceAdapter(pool, { accounts = enrollment, now = local('08') } = {}) {
  let clock = Date.parse(now);
  const sessions = new Map(accounts.concat('pg-outsider').map(id => [id, { id, expiresAt: Date.now() + 600_000 }]));
  const authenticate = async request => sessions.get(request.session);
  const pilot = { enabled: true, accounts, configurators: ['pg-config'] };
  const options = { pool, pilot, authenticate, clock: () => clock };
  const adapter = createPostgresAttendance(options);
  const req = (actor, header = actor) => ({ session: actor, headers: { 'x-attendance-account': header } });
  function request(actor, path, data, { header = actor, api = adapter } = {}) {
    return api.handle(req(actor, header), {
      method: data ? 'POST' : 'GET', url: new URL('http://127.0.0.1' + attendancePrefix + path),
      ...(data ? { body: async () => data } : {})
    });
  }
  const post = (actor, path, data, params) => request(actor, path, { requestId: randomUUID(), ...data }, params);
  const set = (kind, target, value) => post('pg-config', '/settings', {
    kind, target, effectiveFrom: date, baseRevision: 0, value
  });
  const makePunch = (kind, place = 'main-site', temporaryId = randomUUID()) => ({
    kind, locationId: place, temporaryId, deviceZone: 'Asia/Ho_Chi_Minh', deviceAt: new Date(clock).toISOString()
  });
  return { adapter, options, sessions, req, request, post, set, makePunch, advance: value => { clock = Date.parse(value); } };
}

export async function configureAttendance(scenario) {
  assert.equal(await scenario.adapter.ready(), true);
  const { set } = scenario;
  await set('location', 'main-site', { name: 'Synthetic office', active: true });
  await set('reviewers', 'crew', { primary: 'pg-lead', alternate: 'pg-alt', exporters: ['pg-export'] });
  await set('reviewers', 'other', { primary: 'pg-other' });
  const plan = (start, end, breaks) => ({ start, end, breaks, locations: ['main-site'], weekdays: [0, 1, 2, 3, 4, 5, 6] });
  await set('schedule', 'pg-member', plan(480, 1020, [[720, 780]]));
  await set('schedule', 'pg-night', plan(1320, 1800, []));
}

export const status = expected => error => error.status === expected;

export async function verifyPilotAccess(scenario) {
  const { adapter, sessions, req, request, post } = scenario;
  assert.equal(await adapter.admitted(req('pg-member')), true);
  assert.equal(await adapter.admitted(req('pg-outsider')), false);
  assert.equal(await adapter.admitted(req('pg-disabled')), false);
  assert.equal(await adapter.admitted(req('no-session')), false);
  await assert.rejects(request('pg-outsider', '/today'), status(403));
  await assert.rejects(request('pg-disabled', '/today'), status(403));
  await assert.rejects(request('no-session', '/today'), status(401));
  const { expiresAt } = sessions.get('pg-member');
  assert.equal((await request('pg-member', '/today')).expiresAt, expiresAt);
  await assert.rejects(post('pg-member', '/punch', scenario.makePunch('in'), { header: 'pg-night' }), status(403));
  await assert.rejects(request('pg-lead', '/daily.csv'), status(403));
  await assert.rejects(request('pg-export', '/review'), status(403));
  await assert.rejects(request('pg-member', '/settings'), status(403));
  const settings = await request('pg-config', '/settings');
  assert.ok(settings.employees.some(person => person.id === 'pg-member'));
  assert.ok(!settings.employees.some(person => person.id === 'pg-outsider'));
  await assert.rejects(scenario.set('schedule', 'pg-outsider', {}), status(400));
  sessions.get('pg-member').expiresAt = Date.now() - 1000;
  await assert.rejects(request('pg-member', '/today'), status(401));
  sessions.get('pg-member').expiresAt = expiresAt;
}

export async function verifyPunchAndTransfer(scenario, query) {
  const { advance, makePunch, post, request } = scenario;
  const first = { ...makePunch('in'), requestId: randomUUID() };
  const second = { ...makePunch('in'), requestId: randomUUID() };
  const [a, b] = await Promise.all([request('pg-member', '/punch', first), request('pg-member', '/punch', second)]);
  assert.equal(a.receiptId, b.receiptId);
  assert.equal(a.segmentId, b.segmentId);
  assert.deepEqual(await request('pg-member', '/punch', first), a);
  await assert.rejects(request('pg-member', '/punch', { ...first, locationId: 'other-site' }), status(409));
  advance(local('17', '05'));
  await post('pg-member', '/punch', makePunch('out', 'main-site', a.segmentId));
  const detail = await request('pg-member', '/segments/' + a.segmentId);
  assert.equal(detail.minutes, 485);
  assert.equal(detail.rawIn.rowid, undefined);
  assert.match((await request('pg-export', '/daily.csv')).csv, /"pg-member".*"485"/);
  assert.doesNotMatch((await request('pg-export', '/daily.csv')).csv, /"pg-outsider"/);
  const correction = await post('pg-member', '/corrections', {
    segmentId: a.segmentId, baseRevision: detail.revision, reason: 'Synthetic private correction',
    proposedIn: local('08'), proposedOut: local('17')
  });
  await assert.rejects(request('pg-other', '/segments/' + a.segmentId), status(403));
  await query("UPDATE public.employee_profiles SET department_id='other' WHERE user_id='pg-member'");
  await assert.rejects(request('pg-lead', '/segments/' + a.segmentId), status(403));
  assert.doesNotMatch((await request('pg-export', '/daily.csv')).csv, /"pg-member"/);
  const path = '/corrections/' + correction.id + '/decision';
  const decisions = await Promise.allSettled([
    post('pg-other', path, { action: 'approve', baseRevision: detail.revision }),
    post('pg-other', path, { action: 'reject', baseRevision: detail.revision, reason: 'Synthetic resolution' })
  ]);
  assert.equal(decisions.filter(result => result.status === 'fulfilled').length, 1);
  const failed = decisions.find(result => result.status === 'rejected');
  assert.ok([403, 409].includes(failed.reason.status));
  await assert.rejects(request('pg-other', '/segments/' + a.segmentId), status(403));
  return a;
}
