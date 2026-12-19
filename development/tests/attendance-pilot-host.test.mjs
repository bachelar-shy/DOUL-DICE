import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DatabaseSync } from 'node:sqlite';
import { createDice } from '../services/server.mjs';
import { configuredAttendancePilot } from '../infra/pilot-runtime-config.mjs';
import { attendancePrefix as prefix } from '../services/attendance/service.mjs';
import { requestTransport, testPassword } from './attendance-fixture.mjs';
import { contractPool } from './attendance-postgres-contract-pool.mjs';
import { seedAttendanceIdentity } from './attendance-postgres-scenario.mjs';

const publicOrigin = 'https://dice-attendance.test';
const proxy = { 'x-forwarded-proto': 'https', 'x-forwarded-host': 'dice-attendance.test' };
const actor = 'pg-member';
const outsider = 'pg-outsider';
const operator = 'pg-config';
const pilot = { enabled: true, publicOrigin, accounts: [actor, operator], configurators: [operator] };
const withAuth = token => ({ authorization: 'Bearer ' + token });

async function options(t, attendancePool) {
  const directory = await mkdtemp(join(tmpdir(), 'dice-attendance-pilot-host-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const database = join(directory, 'identity.sqlite');
  const db = new DatabaseSync(database);
  db.exec("CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO dice_meta VALUES('mode','pilot'),('identity_only','1')");
  db.close();
  const state = { seconds: 600, disabled: new Set() };
  const postgresCore = {
    health: async () => true,
    authorize: async id => {
      if (state.disabled.has(id)) throw Object.assign(Error('Account unavailable'), { status: 403 });
    },
    profile: async id => ({ id, name: id }),
    domainAdmin: {
      sessionSeconds: async () => state.seconds,
      me: async id => ({ id, capabilities: [] })
    }
  };
  return { config: {
    database, releaseVersion: '0.9.14', mode: 'pilot', uiVersion: 'v024', standardWebCache: 'postgres-fixture',
    postgresCore, postgresWebFixture: true, postgresPasswordIdentity: true, postgresDomainAdmin: true,
    nativeTasks: { ready: async () => true, canManageProjects: async () => false },
    phase2: { ready: async () => true, handle: async () => ({}), capabilities: {} },
    attendancePool
  }, state };
}

async function start(t, config) {
  const transport = requestTransport();
  try {
    const svc = createDice(config);
    t.after(() => svc.close());
    await svc.start();
    return { svc, request: transport.request };
  } finally {
    transport.restore();
  }
}

async function login(request, id) {
  const response = await request('/api/auth/login', { method: 'POST', body: { user: id, password: testPassword } });
  assert.equal(response.status, 200);
  return response.data;
}

test('pilot config defaults off and validates the fixed HTTPS origin and explicit enrollment', () => {
  assert.equal(configuredAttendancePilot({}), null);
  assert.equal(configuredAttendancePilot({ attendance: { ...pilot, enabled: false } }), null);
  assert.deepEqual(configuredAttendancePilot({ attendance: pilot, domainAdmin: true }), pilot);
  assert.throws(() => configuredAttendancePilot({ attendance: pilot }), /domain administration/);
  for (const invalid of [
    { ...pilot, enabled: 'true' }, { ...pilot, accounts: [] }, { ...pilot, accounts: ['*'] },
    { ...pilot, accounts: [actor, actor] }, { ...pilot, configurators: [outsider] },
    { ...pilot, publicOrigin: 'http://dice-attendance.test' }, { ...pilot, publicOrigin: publicOrigin + '/' },
    { ...pilot, publicOrigin: 'https://secret@dice-attendance.test' }, { ...pilot, unexpected: true }
  ]) assert.throws(() => configuredAttendancePilot({ attendance: invalid, domainAdmin: true }));
  assert.throws(() => createDice({ attendancePilot: pilot }), /authenticated PostgreSQL pilot/);
});

test('disabled pilot preserves old routes and makes no adapter calls', async t => {
  const never = () => assert.fail('Attendance pool accessed');
  const { config } = await options(t, { query: never, connect: never });
  const { request } = await start(t, { ...config, attendancePilot: { ...pilot, enabled: false } });
  const info = await request('/api/info');
  assert.equal(info.data.version, '0.9.14');
  assert.match(info.data.ui_build, /^[a-f0-9]{64}$/);
  assert.equal(info.data.workplace_attendance, undefined);
  assert.equal((await request('/workplace', { headers: proxy })).status, 401);
  assert.equal((await request(prefix + '/today', { headers: proxy })).status, 401);
});

test('enabled pilot refuses startup when Attendance schema/grants are unready', async t => {
  const f = contractPool(t);
  f.setReady(false);
  const { config } = await options(t, f.pool);
  await assert.rejects(start(t, { ...config, attendancePilot: pilot }), /schema or grants not ready/);
});

test('pilot scopes HTTPS routes, capability, all mutations and logout using the existing bearer', async t => {
  let hold;
  const f = contractPool(t, async sql => {
    if (hold && sql.startsWith('INSERT INTO dice_attendance.attendance_receipts')) {
      hold.enter.resolve();
      await hold.resume.promise;
    }
  });
  await seedAttendanceIdentity(f.admin);
  const { config, state } = await options(t, f.pool);
  const { svc, request } = await start(t, { ...config, attendancePilot: pilot });
  await svc.provisionBatch([actor, outsider, operator].map(id => ({ id, name: id, password: testPassword })));
  const memberSession = await login(request, actor);
  const stranger = await login(request, outsider);
  const manager = await login(request, operator);
  const get = (path, token, headers = {}) => request(path, { headers: { ...proxy, ...withAuth(token), ...headers } });
  const post = (path, token, id, headers = {}, data = {}) => request(prefix + path, {
    method: 'POST', headers: { ...proxy, origin: publicOrigin, ...withAuth(token),
      ...(id ? { 'x-attendance-account': id } : {}), ...headers }, body: data
  });
  assert.equal((await request('/api/dev/login', { method: 'POST', body: { user: 'minh' } })).status, 404);
  assert.equal((await request('/api/info')).data.workplace_attendance, undefined);
  assert.equal((await get('/api/me', memberSession.token)).data.workplace_attendance, true);
  assert.equal((await get('/api/me', stranger.token)).data.workplace_attendance, undefined);
  assert.equal((await request('/api/me', { headers: withAuth(memberSession.token) })).data.workplace_attendance, undefined);
  assert.equal((await get(prefix + '/today', stranger.token)).status, 403);
  assert.equal((await request(prefix + '/today', { headers: proxy })).status, 401);
  assert.equal((await get(prefix + '/today', memberSession.token, { 'x-forwarded-host': 'other.test' })).status, 403);
  assert.equal((await get(prefix + '/today', memberSession.token, { 'x-forwarded-proto': 'http' })).status, 403);
  assert.equal((await get(prefix + '/today', memberSession.token, { host: 'dice-attendance.test' })).status, 403);
  assert.equal((await get(prefix + '/today', memberSession.token, { origin: 'http://127.0.0.1:19973' })).status, 403);
  for (const path of ['/workplace', '/workplace/']) {
    assert.equal((await request(path, { headers: proxy })).status, 200);
    assert.equal((await request(path)).status, 403);
  }
  const worker = await request('/workplace/worker.js', { headers: proxy });
  assert.equal(worker.headers['Service-Worker-Allowed'], '/workplace');
  assert.equal(worker.headers['Cache-Control'], 'no-store');
  assert.match(worker.headers['Content-Security-Policy'], /default-src 'self'/);

  const today = await get(prefix + '/today', memberSession.token);
  assert.equal(today.status, 200);
  assert.equal(today.data.employee.id, actor);
  assert.equal(today.data.expiresAt, memberSession.expires_at - 86400000 + state.seconds * 1000);
  state.seconds = 90000;
  assert.equal((await get(prefix + '/today', memberSession.token)).data.expiresAt, memberSession.expires_at);
  state.seconds = 600;
  state.disabled.add(actor);
  assert.equal((await get(prefix + '/today', memberSession.token)).status, 403);
  state.disabled.delete(actor);
  assert.equal((await post('/location-exceptions', memberSession.token, actor, { origin: 'https://other.test' })).status, 403);
  assert.equal((await post('/location-exceptions', memberSession.token, actor, { origin: undefined })).status, 403);
  for (const path of ['/punch', '/location-exceptions', '/settings', '/settings/preview', '/corrections',
    '/corrections/example/decision', '/segments/example/confirm']) {
    assert.equal((await post(path, memberSession.token)).status, 403);
    assert.equal((await post(path, memberSession.token, operator)).status, 403);
  }
  const receiptId = randomUUID();
  const data = { requestId: receiptId, name: 'Synthetic location' };
  const receipt = await post('/location-exceptions', memberSession.token, actor, {}, data);
  assert.equal(receipt.status, 200);
  assert.deepEqual((await post('/location-exceptions', memberSession.token, actor, {}, data)).data, receipt.data);
  assert.equal((await get(prefix + '/daily.csv', memberSession.token)).status, 403);

  hold = { enter: Promise.withResolvers(), resume: Promise.withResolvers() };
  const inFlight = post('/location-exceptions', memberSession.token, actor, {},
    { requestId: randomUUID(), name: 'Synthetic revoked operation' });
  await Promise.race([hold.enter.promise, inFlight.then(reply => assert.fail('Write never reached the commit boundary: ' + reply.status))]);
  try {
    assert.equal((await request('/api/auth/logout', { method: 'POST', headers: withAuth(memberSession.token), body: {} })).status, 200);
  } finally {
    hold.resume.resolve();
  }
  assert.equal((await inFlight).status, 401);
  assert.equal((await get('/api/me', memberSession.token)).status, 401);
  assert.equal((await get(prefix + '/today', memberSession.token)).status, 401);
  assert.equal((await post('/location-exceptions', memberSession.token, actor, {}, data)).status, 401);
  assert.equal((await get(prefix + '/today', manager.token)).status, 200);
  state.seconds = 0;
  assert.equal((await get(prefix + '/today', manager.token)).status, 401);
  state.seconds = 600;
  assert.equal((await get(prefix + '/today', manager.token)).status, 401);
  assert.equal(f.calls.filter(sql => sql === 'ROLLBACK').length, 2);
});

test('pilot allows exact HTTPS origin on login/logout and denies foreign or non-HTTPS origins', async t => {
  const f = contractPool(t);
  await seedAttendanceIdentity(f.admin);
  const { config } = await options(t, f.pool);
  const { svc, request } = await start(t, { ...config, attendancePilot: pilot });
  await svc.provisionBatch([actor].map(id => ({ id, name: id, password: testPassword })));

  // Foreign origin and plain HTTP ingress remain denied (403)
  assert.equal((await request('/api/auth/login', {
    method: 'POST', headers: { ...proxy, origin: 'https://evil.test' }, body: { user: actor, password: testPassword }
  })).status, 403);
  assert.equal((await request('/api/auth/login', {
    method: 'POST', headers: { 'x-forwarded-proto': 'http', 'x-forwarded-host': 'dice-attendance.test', origin: publicOrigin },
    body: { user: actor, password: testPassword }
  })).status, 403);

  // Exact HTTPS origin login succeeds (200) and issues a valid bearer
  const signedIn = await request('/api/auth/login', {
    method: 'POST', headers: { ...proxy, origin: publicOrigin }, body: { user: actor, password: testPassword }
  });
  assert.equal(signedIn.status, 200);
  const bearer = signedIn.data.token;
  assert.equal((await request(prefix + '/today', { headers: { ...proxy, origin: publicOrigin, ...withAuth(bearer) } })).status, 200);

  // Foreign origin logout is denied (403) and leaves bearer intact
  assert.equal((await request('/api/auth/logout', {
    method: 'POST', headers: { ...proxy, origin: 'https://evil.test', ...withAuth(bearer) }, body: {}
  })).status, 403);
  assert.equal((await request(prefix + '/today', { headers: { ...proxy, ...withAuth(bearer) } })).status, 200);

  // Exact HTTPS origin logout succeeds (200) and actually revokes the bearer server-side
  assert.equal((await request('/api/auth/logout', {
    method: 'POST', headers: { ...proxy, origin: publicOrigin, ...withAuth(bearer) }, body: {}
  })).status, 200);
  assert.equal((await request(prefix + '/today', { headers: { ...proxy, ...withAuth(bearer) } })).status, 401);
  assert.equal((await request('/api/me', { headers: { ...proxy, ...withAuth(bearer) } })).status, 401);
});

test('disabled pilot keeps foreign/HTTPS origin denied on /api/auth/login and /api/auth/logout', async t => {
  const never = () => assert.fail('Attendance pool accessed');
  const { config } = await options(t, { query: never, connect: never });
  const { request } = await start(t, { ...config, attendancePilot: { ...pilot, enabled: false } });
  assert.equal((await request('/api/auth/login', {
    method: 'POST', headers: { ...proxy, origin: publicOrigin }, body: { user: actor, password: testPassword }
  })).status, 403);
  assert.equal((await request('/api/auth/logout', {
    method: 'POST', headers: { ...proxy, origin: publicOrigin }, body: {}
  })).status, 403);
});
