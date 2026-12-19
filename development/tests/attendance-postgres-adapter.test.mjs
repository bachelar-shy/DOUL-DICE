import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createPostgresAttendance } from '../services/attendance/postgres.mjs';
import { migrateAttendance } from '../services/attendance/schema.mjs';
import {
  attendanceAdapter, configureAttendance, seedAttendanceIdentity, status, verifyPilotAccess, verifyPunchAndTransfer
} from './attendance-postgres-scenario.mjs';

// Exercises the asynchronous transaction and authorization contract without a
// PostgreSQL socket. SQL DDL, grants and isolation are checked in the Docker test.
function contractPool(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(`
    CREATE TABLE users(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE departments(id TEXT PRIMARY KEY, name TEXT NOT NULL);
    CREATE TABLE employee_profiles(user_id TEXT PRIMARY KEY, department_id TEXT, enabled INTEGER NOT NULL);
  `);
  migrateAttendance(db);
  const calls = [];
  const advisory = [];
  const retired = [];
  let ready = true;
  let failCommit;
  let rejectSerializable = false;
  let failUnlock = false;
  let available = Promise.resolve();
  const sqliteSql = sql => sql.replaceAll(/\$\d+/g, '?').replaceAll('dice_attendance.', '').replaceAll('public.', '');
  const admin = async (sql, args = []) => db.prepare(sqliteSql(sql)).run(...args);
  const pool = {
    async query(sql) {
      assert.match(sql, /has_schema_privilege/);
      return { rows: [{ ready }] };
    },
    async connect() {
      const previous = available;
      let release;
      available = new Promise(resolve => { release = resolve; });
      await previous;
      let writeSnapshot = false;
      let serializable = false;
      return {
        async query(sql, args = []) {
          calls.push(sql);
          if (sql.includes('pg_advisory_')) {
            advisory.push({ sql, args });
            if (failUnlock && sql.includes('pg_advisory_unlock')) {
              failUnlock = false;
              return { rows: [{ released: false }] };
            }
            return { rows: [{ released: true }] };
          }
          if (sql.startsWith('SET LOCAL ')) return { rows: [] };
          if (sql.startsWith('BEGIN ISOLATION LEVEL')) {
            writeSnapshot = sql === 'BEGIN ISOLATION LEVEL REPEATABLE READ';
            serializable = sql === 'BEGIN ISOLATION LEVEL SERIALIZABLE';
            db.exec('BEGIN');
            return { rows: [] };
          }
          if (sql === 'ROLLBACK' || sql === 'COMMIT') {
            if (sql === 'COMMIT' && serializable && rejectSerializable) {
              throw Object.assign(Error('Synthetic SSI conflict on a shared page'), { code: '40001' });
            }
            if (sql === 'COMMIT' && writeSnapshot && failCommit) {
              const code = failCommit;
              failCommit = null;
              throw Object.assign(Error(code), { code });
            }
            db.exec(sql);
            return { rows: [] };
          }
          const statement = db.prepare(sqliteSql(sql));
          if (/^\s*SELECT/i.test(sql) || /RETURNING/i.test(sql)) {
            const rows = statement.all(...args);
            // PostgreSQL parses JSON types on retrieval.
            for (const row of rows) for (const column of ['value', 'schedule', 'start_location', 'end_location', 'original', 'location', 'result']) {
              if (typeof row[column] === 'string') row[column] = JSON.parse(row[column]);
            }
            return { rows };
          }
          statement.run(...args);
          return { rows: [] };
        },
        release(error) {
          if (error) retired.push(error);
          release();
        }
      };
    }
  };
  return { admin, advisory, calls, pool, retired, setReady: value => { ready = value; }, fault: value => { failCommit = value; },
    failUnlock: () => { failUnlock = true; },
    collideOnSerializable: () => { rejectSerializable = true; } };
}

test('pilot is off by default and an explicit nonempty account allowlist is required', async () => {
  const never = () => assert.fail('disabled adapter touched identity or database');
  const options = { pool: { connect: never, query: never }, authenticate: never };
  for (const pilot of [undefined, null, { enabled: false }]) {
    const adapter = createPostgresAttendance({ ...options, pilot });
    assert.equal(adapter.enabled, false);
    assert.equal(await adapter.admitted({}), false);
    assert.equal(await adapter.ready(), false);
    await assert.rejects(adapter.handle({}, {}), status(404));
  }
  for (const pilot of [{ enabled: true }, { enabled: true, accounts: [] },
    { enabled: true, accounts: ['member'], configurators: ['other'] }, { enabled: true, accounts: ['*'] }]) {
    assert.throws(() => createPostgresAttendance({ ...options, pilot }), /Explicit/);
  }
});

test('disjoint punches use different employee locks and do not exhaust SSI retries', async t => {
  const f = contractPool(t);
  await seedAttendanceIdentity(f.admin);
  const s = attendanceAdapter(f.pool);
  await configureAttendance(s);
  f.collideOnSerializable();
  f.advisory.length = 0;
  f.calls.length = 0;
  const first = { ...s.makePunch('in'), requestId: 'member-ssi-regression' };
  const second = { ...s.makePunch('in'), requestId: 'night-ssi-regression' };
  const [a, b, replay] = await Promise.all([
    s.request('pg-member', '/punch', first),
    s.request('pg-night', '/punch', second),
    s.request('pg-member', '/punch', first)
  ]);
  assert.notEqual(a.segmentId, b.segmentId);
  assert.deepEqual(a, replay);
  const employeeLocks = f.advisory.filter(lock => lock.sql.includes('pg_advisory_lock(')).map(lock => lock.args[1]);
  assert.equal(employeeLocks.length, 3);
  assert.equal(new Set(employeeLocks).size, 2);
  assert.equal(f.advisory.filter(lock => lock.sql.includes('pg_advisory_unlock')).length, 6);
  const beforeSnapshot = f.calls.filter((sql, index) =>
    sql.includes('pg_advisory_lock(') && f.calls[index + 1] === 'COMMIT' &&
    f.calls[index + 2] === 'BEGIN ISOLATION LEVEL REPEATABLE READ');
  assert.equal(beforeSnapshot.length, 3);
});

test('failed advisory cleanup retires the connection and retains the committed receipt', async t => {
  const f = contractPool(t);
  await seedAttendanceIdentity(f.admin);
  const s = attendanceAdapter(f.pool);
  await configureAttendance(s);
  const body = { ...s.makePunch('in'), requestId: 'cleanup-regression' };
  f.failUnlock();
  const result = await s.request('pg-member', '/punch', body);
  assert.equal(f.retired.length, 1);
  assert.match(f.retired[0].message, /not released/);
  assert.deepEqual(await s.request('pg-member', '/punch', body), result);
});

test('pilot scopes session, directory, edits, cross-department review and export', async t => {
  const f = contractPool(t);
  await seedAttendanceIdentity(f.admin);
  const s = attendanceAdapter(f.pool);
  assert.equal(await s.adapter.ready(), true);
  f.setReady(false);
  assert.equal(await s.adapter.ready(), false);
  assert.equal(await s.adapter.admitted(s.req('pg-member')), false);
  await assert.rejects(s.request('pg-member', '/today'), status(503));
  f.setReady(true);
  await configureAttendance(s);
  await verifyPilotAccess(s);
  const admitted = await verifyPunchAndTransfer(s, f.admin);
  assert.ok(f.calls.includes('BEGIN ISOLATION LEVEL REPEATABLE READ'));
  assert.ok(f.calls.includes('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY'));
  assert.ok(f.calls.some(sql => sql.includes('FROM public.users') && sql.includes('p.user_id IN ($1,')));
  const disabled = createPostgresAttendance({ ...s.options, pilot: { enabled: false } });
  await assert.rejects(s.request('pg-member', '/today', undefined, { api: disabled }), status(404));
  assert.equal((await s.request('pg-member', '/segments/' + admitted.segmentId)).punches.length, 2);
});

test('a serialization failure rolls back and rechecks the existing session before retrying', async t => {
  const f = contractPool(t);
  await seedAttendanceIdentity(f.admin);
  const s = attendanceAdapter(f.pool);
  await configureAttendance(s);
  const signins = [];
  const authenticate = async request => {
    signins.push(request.session);
    return s.sessions.get(request.session);
  };
  const api = createPostgresAttendance({ ...s.options, authenticate });
  assert.equal(await api.ready(), true);
  f.fault('40001');
  const result = await s.post('pg-member', '/punch', s.makePunch('in'), { api });
  assert.ok(f.calls.includes('ROLLBACK'));
  assert.ok(signins.length >= 4);
  assert.equal((await s.request('pg-member', '/segments/' + result.segmentId)).punches.length, 1);
  f.fault('08006');
  await assert.rejects(s.post('pg-member', '/punch', s.makePunch('out', 'main-site', result.segmentId)), { code: '08006' });
  assert.equal((await s.request('pg-member', '/segments/' + result.segmentId)).punches.length, 1);

  const req = s.req('pg-member');
  await assert.rejects(api.handle(req, {
    method: 'POST', url: new URL('http://127.0.0.1/api/workplace/attendance/punch'),
    body: async () => {
      req.session = 'pg-night';
      return { requestId: 'changed-account', ...s.makePunch('in') };
    }
  }), status(401));
});
