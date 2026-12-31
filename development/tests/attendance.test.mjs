import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Worker } from 'node:worker_threads';
import { test } from 'node:test';
import { createDice } from '../services/server.mjs';
import { migrateAttendance } from '../services/attendance/schema.mjs';
import { attendanceFixture, prefix, requestTransport } from './attendance-fixture.mjs';

const d = '2026-12-18';
const next = '2026-12-19';
const local = (h, m = '00', date = d) => new Date(date + 'T' + h + ':' + m + ':00+07:00').toISOString();
const listQuery = (from = d, to = from) => '?from=' + from + '&to=' + to;

async function fixture(t, options = {}) {
  const transport = requestTransport();
  try {
    const app = await attendanceFixture({ ...options, transport });
    t.after(() => app.close());
    return { ...app, transport };
  } finally { transport.restore(); }
}
const punch = (f, actor, kind, location, correlation, deviceAt) =>
  f.expect(actor, '/punch', f.punch(kind, location, correlation, deviceAt));
const detail = (f, actor, id, status) => f.expect(actor, '/segments/' + id, undefined, status);
const withId = body => ({ requestId: randomUUID(), ...body });

test('T01/T12 office and site one-admission punches, scoped daily minutes and CSV', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const office = await punch(f, 'office', 'in', 'hq');
  const site = await punch(f, 'field', 'in', 'site-a');
  assert.equal(office.serverAt, local('08'));
  assert.equal(site.serverAt, local('08'));
  assert.notEqual(office.receiptId, site.receiptId);
  assert.equal((await f.expect('office', '/today')).next, 'out');
  f.advance(local('17', '05'));
  await punch(f, 'office', 'out', 'hq', office.segmentId);
  await punch(f, 'field', 'out', 'site-a');
  const rows = (await f.expect('lead', '/daily' + listQuery())).rows;
  const officeRow = rows.find(item => item.employee === 'office');
  assert.deepEqual([officeRow.actualMinutes, officeRow.plannedMinutes, officeRow.difference], [485, 480, 5]);
  assert.equal(rows.find(item => item.employee === 'unassigned').actualMinutes, null);
  assert.equal(rows.some(item => item.employee === 'outside'), false);
  const csv = await f.call('lead', '/daily.csv' + listQuery());
  assert.equal(csv.status, 200);
  assert.match(csv.headers['Content-Disposition'], /attendance-review/);
  assert.match(csv.text, /"485","5","closed"/);
  assert.match(csv.text, /"unassigned".*"unassigned"/);
  assert.doesNotMatch(csv.text, /outside|latitude|longitude|decision_reason/);
  await f.expect('alternate', '/daily.csv' + listQuery(), null, 403);
  const info = (await f.request('/api/info')).data;
  assert.equal(info.workplace_attendance, true);
  for (const path of ['/workplace/leave','/workplace/approvals','/workplace/month-close','/api/workplace/leave','/api/workplace/payroll']) {
    assert.ok([401, 404].includes((await f.request(path)).status));
  }
  assert.equal(info.phase2, undefined);
  assert.equal(info.project_execution, undefined);
});

test('T02 concurrent independent requests, exact receipt replay and changed payload refusal', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const first = f.punch('in', 'hq');
  const second = f.punch('in', 'hq');
  const responses = await Promise.all([f.expect('office', '/punch', first), f.expect('office', '/punch', second)]);
  assert.equal(responses[0].receiptId, responses[1].receiptId);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM attendance_segments WHERE state='open'").get().n, 1);
  assert.deepEqual(await f.expect('office', '/punch', first), responses[0]);
  await f.expect('office', '/punch', { ...first, kind: 'out' }, 409);
  await f.expect('office', '/punch', { ...first, requestId: randomUUID(), latitude: 1 }, 400);
  f.advance(local('17'));
  const out = await Promise.all([punch(f, 'office', 'out', 'hq', first.temporaryId),
    punch(f, 'office', 'out', 'hq', second.temporaryId)]);
  assert.equal(out[0].receiptId, out[1].receiptId);
  assert.equal(f.db.prepare('SELECT count(*) AS n FROM attendance_punches').get().n, 2);
});

test('T03/T04 device and server time, ordered correlation, account binding and restart replay', async t => {
  const f = await fixture(t);
  const correlation = randomUUID();
  const first = f.punch('in', 'hq', correlation, local('07', '58'));
  const second = f.punch('out', 'hq', correlation, local('17'));
  f.advance(local('08', '03'));
  const receipt = await f.expect('office', '/punch', first);
  assert.deepEqual([receipt.deviceAt, receipt.serverAt, receipt.delayed], [local('07', '58'), local('08', '03'), true]);
  const got = await detail(f, 'lead', receipt.segmentId);
  assert.deepEqual(got.reasons, ['delayed']);
  assert.equal(got.minutes, null);
  f.advance(local('17', '09'));
  const other = f.assign('unassigned', 'crew');
  const wrong = await f.call('office', '/punch', second, other);
  assert.equal(wrong.status, 403);
  const result = await f.expect('office', '/punch', second);
  assert.equal(result.segmentId, receipt.segmentId);
  const transport = requestTransport();
  let restarted;
  try {
    restarted = createDice({ database: f.database, attendanceFixture: {} });
    await restarted.start();
  } finally { transport.restore(); }
  t.after(() => restarted.close());
  const replay = await transport.request(prefix + '/punch', {
    method: 'POST', body: second, headers: { authorization: 'Bearer ' + f.assign('office', 'crew'), 'x-attendance-account': 'office' }
  });
  assert.equal(replay.status, 200);
  assert.deepEqual(replay.data, result);
});

test('T05 separate yesterday’s missing checkout from today’s open shift', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const yesterday = await punch(f, 'field', 'in', 'site-a');
  f.advance(local('08', '00', next));
  const before = await f.expect('field', '/today');
  assert.equal(before.last, null);
  assert.deepEqual(before.previousMissing, { id: yesterday.segmentId, date: d });
  const now = await punch(f, 'field', 'in', 'site-a');
  assert.notEqual(yesterday.segmentId, now.segmentId);
  const incomplete = await detail(f, 'field', yesterday.segmentId);
  assert.equal(incomplete.state, 'missing_out');
  assert.equal(incomplete.rawOut, null);
  assert.equal(incomplete.effectiveOut, null);
  assert.equal((await f.expect('field', '/today')).current.id, now.segmentId);
});

test('T06 immutable original with missing check-in, rejection, withdrawal and approval', async t => {
  const f = await fixture(t);
  f.advance(local('17', '05'));
  const original = await punch(f, 'office', 'out', 'hq');
  let row = await detail(f, 'office', original.segmentId);
  assert.equal(row.state, 'missing_in');
  const submission = { segmentId: row.id, baseRevision: row.revision, proposedIn: local('08'),
    proposedOut: local('17', '05'), reason: 'Synthetic missed check-in' };
  const request = await f.expect('office', '/corrections', withId(submission));
  await f.expect('office', '/corrections', withId(submission), 409);
  const decide = (actor, id, action, reason, code) => f.expect(actor, '/corrections/' + id + '/decision',
    withId({ action, baseRevision: row.revision, ...(reason ? { reason } : {}) }), code);
  await decide('lead', request.id, 'reject', null, 400);
  await decide('lead', request.id, 'reject', 'Synthetic rejection');
  const withdrawn = await f.expect('office', '/corrections', withId(submission));
  await decide('office', withdrawn.id, 'withdraw');
  row = await detail(f, 'office', row.id);
  assert.equal(row.rawIn, null);
  assert.equal(row.effectiveIn, null);
  const accepted = await f.expect('office', '/corrections', withId(submission));
  await decide('lead', accepted.id, 'approve');
  row = await detail(f, 'office', row.id);
  assert.equal(row.rawIn, null);
  assert.equal(row.rawOut.id, original.receiptId);
  assert.equal(row.effectiveIn, local('08'));
  assert.equal(row.minutes, 485);
  assert.deepEqual(row.history.map(item => item.action), ['approve', 'withdraw', 'reject']);
  assert.throws(() => f.db.prepare('DELETE FROM attendance_punches WHERE id=?').run(original.receiptId), /immutable/);
  assert.throws(() => f.db.prepare('UPDATE attendance_requests SET reason=? WHERE id=?').run('changed', accepted.id), /immutable/);
});

test('T07 approval and late checkout preserve original and corrected clocks in both orderings', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const clocked = [await punch(f, 'office', 'in', 'hq'), await punch(f, 'field', 'in', 'site-a')];
  const actors = ['office', 'field'];
  f.advance(local('17', '10'));
  for (const [i, employee] of actors.entries()) {
    const { segmentId } = clocked[i];
    const original = await detail(f, employee, segmentId);
    const request = await f.expect(employee, '/corrections', withId({ segmentId, baseRevision: original.revision,
      proposedIn: local('08'), proposedOut: local('17', '05'), reason: 'Synthetic missed check-out' }));
    const approval = withId({ action: 'approve', baseRevision: original.revision });
    const action = () => f.expect('lead', '/corrections/' + request.id + '/decision', approval);
    const checkout = () => punch(f, employee, 'out', i === 0 ? 'hq' : 'site-a', segmentId, local('17', '08'));
    const [settled] = i === 0 ? await Promise.all([action(), checkout()]) : await Promise.all([checkout(), action()]);
    assert.ok(settled.id || settled.receiptId);
    const row = await detail(f, employee, segmentId);
    assert.equal(row.rawOut.recorded_at, local('17', '08'));
    assert.equal(row.effectiveOut, local('17', '05'));
    assert.equal(row.minutes, 485);
    assert.ok(row.reasons.includes('clock_conflict'));
    assert.equal((await action()).action, 'approve');
    await f.expect('lead', '/corrections/' + request.id + '/decision', withId({ action: 'approve', baseRevision: row.revision }), 409);
    await f.expect('lead', '/segments/' + row.id + '/confirm', withId({ action: 'confirm', baseRevision: row.revision }));
    assert.equal((await detail(f, employee, row.id)).reasons.includes('clock_conflict'), false);
  }
});

test('T08 site transfer uses one segment and collection of coordinates is rejected', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const original = await punch(f, 'field', 'in', 'site-a');
  f.advance(local('17'));
  await punch(f, 'field', 'out', 'site-b', original.segmentId);
  const row = await detail(f, 'field', original.segmentId);
  assert.equal(row.movements.length, 1);
  assert.deepEqual([row.movements[0].from.id, row.movements[0].to.id], ['site-a', 'site-b']);
  assert.equal(row.minutes, 480);
  assert.ok(row.reasons.includes('location_exception'));
  assert.equal((await f.request('/workplace')).headers['Permissions-Policy'], 'geolocation=()');
});

test('T09 overnight shifts use original schedule and contribute 120 and 360 minutes', async t => {
  const f = await fixture(t);
  f.advance(local('22'));
  const original = await punch(f, 'night', 'in', 'site-a');
  f.advance(local('01', '00', next));
  const state = await f.expect('night', '/today');
  assert.equal(state.next, 'out');
  assert.equal(state.current.id, original.segmentId);
  f.advance(local('06', '00', next));
  await punch(f, 'night', 'out', 'site-a', original.segmentId);
  const row = await detail(f, 'night', original.segmentId);
  assert.equal(row.minutes, 480);
  assert.deepEqual(row.slices.map(slice => [slice.day, slice.started_at, slice.ended_at]), [
    [d, local('22'), local('00', '00', next)],
    [next, local('00', '00', next), local('06', '00', next)]
  ]);
  const daily = (await f.expect('lead', '/daily' + listQuery(d, next))).rows.filter(row => row.employee === 'night');
  assert.deepEqual(daily.map(row => [row.date, row.actualMinutes]), [[next, 360], [d, 120]]);
});

test('T10 schedule, holidays, effective location, personal overrides and conflict refusal', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const old = await punch(f, 'unassigned', 'in', 'hq');
  const scheduled = await punch(f, 'office', 'in', 'hq');
  const revision = await f.set('schedule', 'unassigned', f.plan(['site-b']), next);
  assert.equal(revision.effectiveFrom, next);
  assert.equal((await detail(f, 'unassigned', old.segmentId)).schedule, null);
  assert.ok((await detail(f, 'unassigned', old.segmentId)).reasons.includes('unassigned'));
  const currentLocation = (await f.expect('office', '/today')).current.startLocation;
  await f.set('location', 'hq', { name: 'Future office name', active: true }, next, currentLocation.revision);
  const preview = { kind: 'schedule', target: 'office', value: { ...f.plan(['hq']), holidays: [next] },
    effectiveFrom: next, baseRevision: f.schedules.office.revision };
  assert.equal((await f.expect('minh', '/settings/preview', preview)).affectedCount, 1);
  await f.expect('minh', '/settings', withId(preview));
  await f.expect('minh', '/settings', withId(preview), 409);
  await f.set('override', 'office/' + next, { ...f.plan(['site-b']), start: 540 }, next);
  f.advance(local('08', '00', next));
  assert.equal((await f.expect('unassigned', '/today')).schedule.locations[0].id, 'site-b');
  assert.equal((await f.expect('office', '/today')).schedule.start, local('09', '00', next));
  assert.equal((await detail(f, 'office', scheduled.segmentId)).startLocation.name, 'Fixture office');
  assert.equal((await f.expect('office', '/today')).locations.find(item => item.id === 'hq').name, 'Future office name');
});

test('T11 permission gates, self approval, explicit alternate and transfer reauthorization', async t => {
  const f = await fixture(t);
  f.advance(local('17', '05'));
  const original = await punch(f, 'office', 'out', 'hq');
  const row = await detail(f, 'office', original.segmentId);
  const request = await f.expect('office', '/corrections', withId({ segmentId: row.id, baseRevision: row.revision,
    proposedIn: local('08'), proposedOut: local('17', '05'), reason: 'Scoped synthetic correction' }));
  await detail(f, 'outside', row.id, 403);
  await f.expect('outside', '/review' + listQuery(), null, 403);
  await f.expect('outside', '/daily.csv' + listQuery(), null, 403);
  await f.expect('office', '/corrections/' + request.id + '/decision', withId({ action: 'approve', baseRevision: row.revision }), 403);
  await f.expect('alternate', '/corrections/' + request.id + '/decision', withId({ action: 'approve', baseRevision: row.revision }), 403);
  f.db.prepare("UPDATE employee_profiles SET department_id='other' WHERE user_id='office'").run();
  await detail(f, 'lead', row.id, 403);
  await f.expect('lead', '/corrections/' + request.id + '/decision', withId({ action: 'approve', baseRevision: row.revision }), 403);
  assert.doesNotMatch((await f.call('lead', '/daily.csv' + listQuery())).text, /"office",/);
  assert.equal((await f.expect('lead', '/review' + listQuery())).items.some(item => item.id === row.id), false);
  const leadPunch = await punch(f, 'lead', 'out', 'hq');
  const leadRow = await detail(f, 'lead', leadPunch.segmentId);
  const own = await f.expect('lead', '/corrections', withId({ segmentId: leadRow.id, baseRevision: leadRow.revision,
    proposedIn: local('08'), proposedOut: local('17', '05'), reason: 'Synthetic alternate assignment' }));
  assert.equal(own.reviewer, 'alternate');
  await f.expect('lead', '/corrections/' + own.id + '/decision', withId({ action: 'approve', baseRevision: leadRow.revision }), 403);
  await f.expect('alternate', '/corrections/' + own.id + '/decision', withId({ action: 'approve', baseRevision: leadRow.revision }));
});

test('T12 distinguishes zero minutes, unknown time, no-punch dates, and unions breaks and segments', async t => {
  const f = await fixture(t);
  f.advance(local('17', '05'));
  const one = await f.expect('office', '/corrections', withId({ date: d, baseRevision: 0, proposedIn: local('08'),
    proposedOut: local('17', '05'), reason: 'Synthetic absent original punches' }));
  await f.expect('lead', '/corrections/' + one.id + '/decision', withId({ action: 'approve', baseRevision: one.revision }));
  const zero = await punch(f, 'field', 'in', 'site-a');
  await punch(f, 'field', 'out', 'site-a', zero.segmentId);
  const pending = await punch(f, 'unassigned', 'out', 'site-b');
  const rows = (await f.expect('lead', '/daily' + listQuery())).rows;
  assert.equal(rows.find(item => item.employee === 'office').actualMinutes, 485);
  assert.equal(rows.find(item => item.employee === 'field').actualMinutes, 0);
  assert.equal(rows.find(item => item.employee === 'unassigned').actualMinutes, null);
  assert.equal((await detail(f, 'unassigned', pending.segmentId)).state, 'missing_in');
  const overlapping = await punch(f, 'office', 'additional_in', 'hq', undefined, local('16'));
  await punch(f, 'office', 'out', 'hq', overlapping.segmentId, local('17', '04'));
  assert.equal((await f.expect('lead', '/daily' + listQuery())).rows.find(item => item.employee === 'office').actualMinutes, 485);
});

test('fixture exceptions stay account-scoped, and operators see only unassigned records', async t => {
  const f = await fixture(t);
  const first = await f.expect('field', '/location-exceptions', withId({ name: 'Unlisted synthetic workplace' }));
  const duplicate = await f.expect('field', '/location-exceptions', withId({ name: 'Unlisted synthetic workplace' }));
  assert.equal(first.id, duplicate.id);
  assert.equal((await f.expect('field', '/today')).locations.some(place => place.id === first.id), true);
  assert.equal((await f.expect('office', '/today')).locations.some(place => place.id === first.id), false);
  await f.expect('office', '/punch', f.punch('in', first.id), 400);
  const row = await punch(f, 'field', 'in', first.id);
  assert.deepEqual((await detail(f, 'field', row.segmentId)).reasons, ['location_exception']);
  await detail(f, 'minh', row.segmentId, 403);
  assert.equal((await f.expect('minh', '/review' + listQuery())).items.length, 0);
  await f.expect('minh', '/daily' + listQuery(), null, 403);
  const current = (await f.expect('minh', '/settings')).versions.find(row => row.kind === 'reviewers');
  await f.set('reviewers', 'crew', { operators: ['minh'] }, d, current.revision);
  assert.equal((await detail(f, 'minh', row.segmentId)).reviewer, null);
  assert.equal((await f.expect('minh', '/review' + listQuery())).items.length, 1);
});

test('older offline segment synchronizes alongside a newer open shift and a fast device clock stays reviewable', async t => {
  const f = await fixture(t);
  f.advance(local('08', '00', next));
  await f.expect('office', '/punch', f.punch('in', 'hq', undefined, local('08', '15', next)), 400);
  const active = await punch(f, 'office', 'in', 'hq', undefined, local('08', '01', next));
  assert.equal(active.recordedAt, local('08', '00', next));
  assert.equal(active.delayed, true);
  const token = randomUUID();
  const offline = await punch(f, 'office', 'in', 'hq', token, local('08'));
  assert.notEqual(offline.segmentId, active.segmentId);
  await punch(f, 'office', 'out', 'hq', token, local('17'));
  assert.equal((await detail(f, 'office', offline.segmentId)).minutes, 480);
  assert.equal((await f.expect('office', '/today')).current.id, active.segmentId);
});

test('12C synthetic 30 × 10 route requests, no lost or duplicate punch records', async t => {
  const f = await fixture(t);
  const employees = Array.from({ length: 30 }, (_, i) => 'synthetic-' + i);
  employees.forEach(id => f.assign(id, 'crew'));
  const latencies = [];
  for (let round = 0; round < 10; round++) {
    const stamp = local('08', String(round * 2).padStart(2, '0'));
    f.advance(stamp);
    await Promise.all(employees.map(async id => {
      const before = performance.now();
      const kind = round % 2 ? 'out' : round ? 'additional_in' : 'in';
      await punch(f, id, kind, 'hq');
      latencies.push(performance.now() - before);
    }));
  }
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM attendance_punches").get().n, 300);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM attendance_receipts WHERE json_extract(result,'$.receiptId') IS NOT NULL").get().n, 300);
  assert.equal(f.db.prepare("SELECT count(*) AS n FROM attendance_segments WHERE state='open'").get().n, 0);
  const under = latencies.filter(ms => ms <= 2000).length;
  t.diagnostic(under + '/300 ≤ 2 s; p95 ' + latencies.sort((a, b) => a - b)[284].toFixed(2) + ' ms (in-process HTTP handler)');
  assert.ok(under >= 285);
});

test('fixture migration and rollback preserve core version and Attendance across default-off restart', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const punchRecord = await punch(f, 'field', 'in', 'site-a');
  const version = f.db.prepare('PRAGMA user_version').get().user_version;
  const snapshot = join(f.directory, 'snapshot.sqlite');
  f.server.snapshot(snapshot);
  const transport = requestTransport();
  let off;
  try {
    assert.throws(() => createDice({ database: snapshot, mode: 'pilot', attendanceFixture: {} }), /isolated/);
    off = createDice({ database: snapshot });
    await off.start();
  } finally { transport.restore(); }
  try {
    assert.equal((await transport.request('/api/info')).data.workplace_attendance, undefined);
    assert.equal((await transport.request('/workplace')).status, 404);
    assert.equal((await transport.request('/workplace/worker.js')).status, 404);
    assert.equal((await transport.request(prefix + '/today')).status, 404);
    assert.equal((await transport.request('/health')).status, 200);
  } finally { await off.close(); }
  const restored = new DatabaseSync(snapshot);
  try {
    migrateAttendance(restored);
    assert.equal(restored.prepare('PRAGMA user_version').get().user_version, version);
    assert.equal(restored.prepare('SELECT raw_in FROM attendance_segments WHERE id=?').get(punchRecord.segmentId).raw_in, punchRecord.receiptId);
    assert.equal(restored.prepare('PRAGMA foreign_key_check').all().length, 0);
  } finally { restored.close(); }
});

test('forward migration on a populated core fixture is additive and repeatable', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'dice-attendance-forward-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const database = join(directory, 'before.sqlite');
  async function open(options) {
    const transport = requestTransport();
    try {
      const server = createDice({ database, ...options });
      await server.start();
      return server;
    } finally { transport.restore(); }
  }
  const before = await open();
  await before.provision({ id: 'migrating', name: 'Synthetic existing account', password: 'AttendanceFixture-42!' });
  await before.close();
  const db = new DatabaseSync(database);
  try {
    const core = () => [...db.prepare('SELECT id,name FROM users ORDER BY id').all(),
      ...db.prepare('SELECT room_id,user_id,epoch FROM member_epochs ORDER BY room_id,user_id').all(),
      db.prepare('PRAGMA user_version').get()];
    const capture = core();
    const attendance = () => db.prepare("SELECT count(*) AS n FROM sqlite_schema WHERE name LIKE 'attendance_%'").get().n;
    assert.equal(attendance(), 0);
    const first = await open({ attendanceFixture: {} });
    const schemaItems = attendance();
    assert.ok(schemaItems > 0);
    await first.close();
    const second = await open({ attendanceFixture: {} });
    assert.equal(attendance(), schemaItems);
    assert.deepEqual(core(), capture);
    assert.equal(db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
    assert.equal(db.prepare('PRAGMA foreign_key_check').all().length, 0);
    await second.close();
  } finally { db.close(); }
});

test('review findings: former-team corrections move to the current designated reviewer only while pending', async t => {
  const f = await fixture(t);
  await f.set('reviewers', 'other', { primary: 'outside' });
  await f.set('reviewers', 'crew', { primary: 'lead', alternate: 'outside', exporters: ['outside'] }, d,
    (await f.expect('minh', '/settings')).versions.find(v => v.kind === 'reviewers' && v.target === 'crew').revision);
  f.advance(local('17'));
  const request = await f.expect('office', '/corrections', withId({
    date: d, baseRevision: 0, reason: 'Synthetic transfer', proposedIn: local('08'), proposedOut: local('17')
  }));
  assert.match((await f.call('outside', '/daily.csv' + listQuery())).text, /"office"/);
  await f.set('reviewers', 'crew', { primary: 'lead' }, d,
    (await f.expect('minh', '/settings')).versions.find(v => v.kind === 'reviewers' && v.target === 'crew').revision);
  f.db.prepare("UPDATE employee_profiles SET department_id='other' WHERE user_id='office'").run();
  await detail(f, 'lead', request.segmentId, 403);
  assert.equal((await detail(f, 'outside', request.segmentId)).canDecide, true);
  assert.ok((await f.expect('outside', '/review' + listQuery())).items.some(r => r.id === request.segmentId));
  assert.ok(!(await f.expect('outside', '/daily' + listQuery())).rows.some(r => r.employee === 'office'));
  const decision = withId({ action: 'approve', baseRevision: request.revision });
  const path = '/corrections/' + request.id + '/decision';
  assert.deepEqual(await f.expect('outside', path, decision), await f.expect('outside', path, decision));
  await detail(f, 'outside', request.segmentId, 403);
  assert.equal((await detail(f, 'office', request.segmentId)).minutes, 480);
});

test('review findings: late overnight orphan checkout accepts prior-day correction and daytime spillover stays separate', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const first = await punch(f, 'office', 'in', 'hq');
  f.advance(local('01', '00', next));
  await punch(f, 'office', 'out', 'hq', first.segmentId);
  f.advance(local('06', '05', next));
  const orphan = await punch(f, 'night', 'out', 'site-a');
  assert.equal((await detail(f, 'night', orphan.segmentId)).date, d);
  const correction = await f.expect('night', '/corrections', withId({
    segmentId: orphan.segmentId, baseRevision: 2, reason: 'Synthetic night check-in',
    proposedIn: local('22'), proposedOut: local('06', '05', next)
  }));
  await f.expect('lead', '/corrections/' + correction.id + '/decision', withId({ action: 'approve', baseRevision: 2 }));
  const { state, actualMinutes, difference } = (await f.expect('lead', '/daily' + listQuery(next))).rows.find(r => r.employee === 'office');
  assert.deepEqual([state, actualMinutes, difference], ['scheduled', 60, null]);
});

test('review findings: a withdrawn or rejected missing-date request can be submitted again', async t => {
  const f = await fixture(t);
  f.advance(local('17'));
  const input = { date: d, baseRevision: 0, reason: 'Synthetic retry', proposedIn: local('08'), proposedOut: local('17') };
  const a = await f.expect('office', '/corrections', withId(input));
  await f.expect('office', '/corrections/' + a.id + '/decision', withId({ action: 'withdraw', baseRevision: a.revision }));
  const b = await f.expect('office', '/corrections', withId(input));
  await f.expect('lead', '/corrections/' + b.id + '/decision', withId({ action: 'reject', reason: 'Fixture', baseRevision: b.revision }));
  const c = await f.expect('office', '/corrections', withId(input));
  assert.deepEqual([a.segmentId, b.segmentId], [c.segmentId, c.segmentId]);
});

test('review findings: proxy shell slash, authenticated expiry, and provisional durations in daily export', async t => {
  const f = await fixture(t);
  assert.equal((await f.request('/workplace/')).status, 200);
  assert.equal((await f.request(prefix + '/today')).status, 401);
  assert.equal((await f.request(prefix + '/punch', { method: 'POST', headers: { origin: 'https://foreign.invalid' }, body: {} })).status, 403);
  assert.equal((await f.request('/workplace/worker.js')).headers['Service-Worker-Allowed'], '/workplace');
  assert.match((await f.request('/workplace')).headers['Content-Security-Policy'], /default-src 'self'/);
  assert.ok(Number.isFinite((await f.expect('office', '/today')).expiresAt));
  f.advance(local('17', '10'));
  const first = await punch(f, 'office', 'in', 'hq', undefined, local('08'));
  await punch(f, 'office', 'out', 'hq', first.segmentId, local('17', '05'));
  const daily = async () => (await f.expect('lead', '/daily' + listQuery())).rows.find(r => r.employee === 'office');
  let row = await daily();
  assert.deepEqual([row.actualMinutes, row.confirmedMinutes, row.difference], [485, null, null]);
  const csv = await f.call('lead', '/daily.csv' + listQuery());
  assert.match(csv.text, /"480","","","closed","delayed"/);
  await f.expect('lead', '/segments/' + first.segmentId + '/confirm', withId({ action: 'confirm', baseRevision: 3 }));
  row = await daily();
  assert.deepEqual([row.confirmedMinutes, row.difference], [485, 5]);
});

test('review finding: SQLite attendance writer waits for another connection and keeps one open segment', async t => {
  const f = await fixture(t);
  const thread = new Worker(`
    const { parentPort, workerData } = require('node:worker_threads');
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(workerData);
    parentPort.once('message', () => setTimeout(() => {
      db.exec('COMMIT');
      db.close();
    }, 150));
    db.exec('BEGIN IMMEDIATE');
    parentPort.postMessage('lock acquired');
  `, { eval: true, workerData: f.database });
  try {
    await new Promise((resolve, reject) => { thread.once('message', resolve); thread.once('error', reject); });
    thread.postMessage('release');
    const result = await punch(f, 'office', 'in', 'hq');
    assert.equal((await detail(f, 'office', result.segmentId)).state, 'open');
  } finally { await thread.terminate(); }
});

test('review findings: missing_out transition increments revision and rejects stale corrections', async t => {
  const f = await fixture(t);
  f.advance(local('08'));
  const day1 = await punch(f, 'office', 'in', 'hq');
  const before = await detail(f, 'office', day1.segmentId);
  f.advance(local('08', '00', next));
  await punch(f, 'office', 'in', 'hq');
  const after = await detail(f, 'office', day1.segmentId);
  assert.equal(after.state, 'missing_out');
  assert.equal(after.revision, before.revision + 1);
  await f.expect('office', '/corrections', withId({
    segmentId: day1.segmentId, baseRevision: before.revision, reason: 'Stale revision check',
    proposedIn: local('08'), proposedOut: local('17')
  }), 409);
});

test('review findings: completed overnight shift ending on an off day reports closed with 0 variance', async t => {
  const f = await fixture(t);
  const nightRev = (await f.expect('minh', '/settings')).versions.find(v => v.kind === 'schedule' && v.target === 'night').revision;
  await f.set('schedule', 'night', {
    workday: true, weekdays: [5], start: 1320, end: 1800, breaks: [], locations: ['site-a'], holidays: []
  }, d, nightRev);
  f.advance(local('22', '00', d));
  const ov = await punch(f, 'night', 'in', 'site-a');
  f.advance(local('06', '00', next));
  await punch(f, 'night', 'out', 'site-a', ov.segmentId);
  f.advance(local('12', '00', next));
  const sat = (await f.expect('lead', '/daily' + listQuery(next))).rows.find(r => r.employee === 'night');
  assert.deepEqual([sat.state, sat.plannedMinutes, sat.actualMinutes, sat.difference], ['closed', 360, 360, 0]);
});

test('late first check-in remains available and open even after scheduled end', async t => {
  const f = await fixture(t);
  for (const [actor, hh, mm, site, late] of [['office','09','15','hq',75],['field','18','10','site-a',610]]) {
    f.advance(local(hh,mm));
    const before=await f.expect(actor,'/today');
    assert.equal(before.next,'in');
    const r=await punch(f,actor,'in',site);
    const current=await f.expect(actor,'/today');
    assert.equal(current.next,'out');
    assert.equal(current.current.id,r.segmentId);
    assert.equal(current.current.state,'open');
    assert.equal(current.current.lateMinutes,late);
    assert.equal(current.current.effectiveIn,local(hh,mm));
    assert.equal(current.current.reasons.includes('missing_out'),false);
  }
  f.advance(local('19'));
  const current=await f.expect('field','/today');
  await punch(f,'field','out','site-a',current.current.id);
  assert.equal((await detail(f,'field',current.current.id)).minutes,50);
});

test('holiday check-in, previous-day missing checkout, immutable original and actual recorded time', async t => {
  const f = await fixture(t);
  await f.set('schedule','office',{...f.plan(['hq']),holidays:[next]},next,f.schedules.office.revision);
  f.advance(local('09'));
  const old=await punch(f,'office','in','hq');
  f.advance(local('13','00',next));
  const state=await f.expect('office','/today');
  assert.equal(state.schedule.workday,false);
  assert.equal(state.next,'in');
  assert.equal(state.previousMissing.id,old.segmentId);
  const fresh=await punch(f,'office','in','hq');
  assert.notEqual(fresh.segmentId,old.segmentId);
  const current=await f.expect('office','/today');
  assert.equal(current.current.holidayWork,true);
  assert.equal(current.current.lateMinutes,null);
  assert.equal(current.current.state,'open');
  f.advance(local('14','00',next));
  await punch(f,'office','out','hq',fresh.segmentId);
  const oldRecord=await detail(f,'office',old.segmentId);
  assert.equal(oldRecord.state,'missing_out');
  assert.equal(oldRecord.rawOut,null);
  assert.equal(oldRecord.effectiveIn,local('09'));
  const holiday=await detail(f,'office',fresh.segmentId);
  assert.equal(holiday.minutes,60);
  assert.equal(holiday.plannedMinutes,0);
  assert.equal(holiday.holidayWork,true);
});

test('expired overnight window on rest day allows a new shift without losing old record', async t => {
  const f=await fixture(t);
  await f.set('schedule','night',{...f.plan(['site-a'],1320,1800,[]),weekdays:[5]},d,f.schedules.night.revision);
  f.advance(local('22'));
  const prior=await punch(f,'night','in','site-a');
  f.advance(local('10','00',next));
  const state=await f.expect('night','/today');
  assert.equal(state.next,'in');
  assert.equal(state.previousMissing.id,prior.segmentId);
  const fresh=await punch(f,'night','in','site-a');
  assert.notEqual(fresh.segmentId,prior.segmentId);
  assert.equal((await detail(f,'night',prior.segmentId)).state,'missing_out');
  assert.equal((await detail(f,'night',fresh.segmentId)).holidayWork,true);
});

test('no configured location can be declared by an employee without granting admin access', async t => {
  const f=await fixture(t);
  for (const site of (await f.expect('office','/today')).locations) {
    await f.set('location',site.id,{name:site.name,active:false},d,site.revision);
  }
  f.advance(local('13'));
  const state=await f.expect('office','/today');
  assert.deepEqual(state.locations,[]);
  assert.equal(state.next,'in');
  assert.equal(state.canConfigure,false);
  const place=await f.expect('office','/location-exceptions',withId({name:'Synthetic office'}));
  const fresh=await punch(f,'office','in',place.id);
  const record=await detail(f,'office',fresh.segmentId);
  assert.equal(record.lateMinutes,300);
  assert.ok(record.reasons.includes('location_exception'));
  await f.expect('field','/punch',f.punch('in',place.id),400);
  await f.expect('office','/settings',undefined,403);
});
