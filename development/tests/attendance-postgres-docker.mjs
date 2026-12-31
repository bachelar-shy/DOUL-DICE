import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { setTimeout as pause } from 'node:timers/promises';
import { promisify } from 'node:util';
import pg from 'pg';
import { createPostgresAttendance } from '../services/attendance/postgres.mjs';
import { attendanceAdapter, configureAttendance, enrollment, local, seedAttendanceIdentity,
  status, verifyPilotAccess, verifyPunchAndTransfer } from './attendance-postgres-scenario.mjs';

const docker = promisify(execFile);
const image = 'postgres:17-alpine';
const name = 'dice-attendance-qa-' + randomBytes(6).toString('hex');
const password = randomBytes(24).toString('hex');
const rolePassword = randomBytes(24).toString('hex');
const database = 'attendance_fixture';
const env = { ...process.env, POSTGRES_PASSWORD: password };
let running = false;
let owner;
let runtime;

function source(name) {
  return readFile(new URL('../infra/postgres/' + name, import.meta.url), 'utf8');
}

async function boot() {
  const localContext = process.env.DOCKER_HOST || (await docker('docker',
    ['context', 'inspect', '--format', '{{.Endpoints.docker.Host}}'], { timeout: 5000 })).stdout.trim();
  assert.match(localContext, /^(?:unix:\/\/\/|npipe:\/\/\/\/\.\/pipe\/)/, 'Use a local disposable Docker host');
  await docker('docker', ['image', 'inspect', image], { timeout: 5000 });
  await docker('docker', [
    'run', '--rm', '-d', '--pull=never', '--name', name, '--publish', '127.0.0.1::5432',
    '--tmpfs', '/var/lib/postgresql/data:rw,size=384m', '--memory', '512m',
    '-e', 'POSTGRES_PASSWORD', '-e', 'POSTGRES_DB=' + database, image
  ], { env, timeout: 25000 });
  running = true;
  const address = (await docker('docker', ['port', name, '5432/tcp'], { timeout: 8000 })).stdout.trim();
  assert.match(address, /^127\.0\.0\.1:\d+$/);
  const connection = { host: '127.0.0.1', database, port: Number(address.split(':').at(-1)), connectionTimeoutMillis: 1000 };
  owner = new pg.Pool({ ...connection, user: 'postgres', password, max: 3 });
  let lastError;
  for (let i = 0; i < 40; i++) {
    try {
      await owner.query('SELECT 1');
      return connection;
    } catch (error) {
      lastError = error;
      await pause(250);
    }
  }
  throw lastError;
}

async function workload(pool, accounts) {
  const scenario = attendanceAdapter(pool, { accounts: [...enrollment, ...accounts], now: local('09') });
  const times = [];
  assert.equal(await scenario.adapter.ready(), true);
  for (let round = 0; round < 10; round++) {
    scenario.advance(local('09', String(round).padStart(2, '0')));
    const results = await Promise.allSettled(accounts.map(async actor => {
      const start = performance.now();
      const kind = round % 2 ? 'out' : round ? 'additional_in' : 'in';
      await scenario.post(actor, '/punch', scenario.makePunch(kind));
      times.push(performance.now() - start);
    }));
    const failures = results.filter(result => result.status === 'rejected');
    assert.equal(failures.length, 0, 'Workload round ' + (round + 1) + ': ' +
      failures.map(({ reason }) => [reason.code, reason.status, reason.message].filter(Boolean).join(' ')).join(', '));
  }
  const result = await owner.query(`SELECT count(*)::integer AS n
    FROM dice_attendance.attendance_punches p JOIN dice_attendance.attendance_segments s ON s.id=p.segment
    WHERE s.employee=ANY($1::text[])`, [accounts]);
  assert.equal(result.rows[0].n, 300);
  const receipts = await owner.query(`SELECT count(*)::integer AS total,
    count(DISTINCT result->>'receiptId')::integer AS distinct_receipts
    FROM dice_attendance.attendance_receipts WHERE actor=ANY($1::text[])`, [accounts]);
  assert.deepEqual(receipts.rows[0], { total: 300, distinct_receipts: 300 });
  const { rows: [locks] } = await owner.query(`SELECT count(*)::integer AS held FROM pg_locks WHERE locktype='advisory'
    AND database=(SELECT oid FROM pg_database WHERE datname=current_database()) AND classid=$1 AND objsubid=2`, [0x44494341]);
  assert.equal(locks.held, 0, 'Attendance advisory locks must be released after the burst');
  const within = times.filter(ms => ms <= 2000).length;
  assert.ok(within >= 285, within + ' requests within 2s');
  console.log(JSON.stringify({ check: '300 isolated PostgreSQL admissions', within, p95Ms: times.sort((a, b) => a - b)[284] }));
}

try {
  const connection = await boot();
  const [core, schema, grants] = await Promise.all([
    source('compatibility-schema-v15.sql'), source('attendance-schema-v1.sql'), source('attendance-runtime-grants-v1.sql')
  ]);
  await owner.query(core);
  const query = (sql, args) => owner.query(sql, args);
  await seedAttendanceIdentity(query);
  const before = await query('SELECT * FROM public.employee_profiles ORDER BY user_id');
  await owner.query('CREATE ROLE dice_runtime LOGIN PASSWORD ' + pg.escapeLiteral(rolePassword));
  runtime = new pg.Pool({ ...connection, user: 'dice_runtime', password: rolePassword, max: 16 });
  const scenario = attendanceAdapter(runtime);
  assert.equal(await scenario.adapter.ready(), false);
  await owner.query(schema);
  await owner.query(grants);
  assert.equal(await scenario.adapter.ready(), true);
  assert.deepEqual((await query('SELECT * FROM public.employee_profiles ORDER BY user_id')).rows, before.rows);
  assert.equal(await attendanceAdapter(owner).adapter.ready(), false, 'migration owner cannot serve pilot');

  await configureAttendance(scenario);
  await verifyPilotAccess(scenario);
  const first = await verifyPunchAndTransfer(scenario, query);
  const disabled = createPostgresAttendance({ ...scenario.options, pilot: { enabled: false } });
  await assert.rejects(scenario.request('pg-member', '/today', undefined, { api: disabled }), status(404));
  const resumed = createPostgresAttendance(scenario.options);
  assert.equal(await resumed.ready(), true);
  assert.equal((await scenario.request('pg-member', '/segments/' + first.segmentId, undefined, { api: resumed })).punches.length, 2);

  await assert.rejects(runtime.query('DELETE FROM dice_attendance.attendance_punches'), { code: '42501' });
  await assert.rejects(runtime.query('UPDATE dice_attendance.attendance_segments SET employee=employee'), { code: '42501' });
  await assert.rejects(runtime.query('UPDATE public.employee_profiles SET enabled=0'), { code: '42501' });
  await assert.rejects(owner.query('UPDATE dice_attendance.attendance_punches SET kind=kind'), { code: '55000' });
  await assert.rejects(owner.query('TRUNCATE dice_attendance.attendance_receipts'), { code: '55000' });

  const accounts = Array.from({ length: 30 }, (_, i) => 'pg-perf-' + i);
  for (const actor of accounts) {
    await query('INSERT INTO public.users VALUES($1,$2)', [actor, 'Synthetic workload member']);
    await query("INSERT INTO public.employee_profiles(user_id,department_id,enabled) VALUES($1,'crew',1)", [actor]);
  }
  await workload(runtime, accounts);
  console.log('PostgreSQL schema, runtime grants, authorization, concurrent decisions, replay and disable/restore passed.');
} catch (error) {
  if (!running) console.error('Disposable PostgreSQL fixture could not start:', error.message);
  else console.error(error);
  process.exitCode = 1;
} finally {
  await Promise.allSettled([owner?.end(), runtime?.end()]);
  if (running) await docker('docker', ['stop', '-t', '3', name], { timeout: 15000 });
}
