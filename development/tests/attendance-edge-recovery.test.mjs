import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendanceFixture, requestTransport } from './attendance-fixture.mjs';

const day1 = '2026-12-18';
const day2 = '2026-12-19';
const local = (date, hour, minute = '00') =>
  new Date(`${date}T${hour}:${minute}:00+07:00`).toISOString();

async function withFixture(t) {
  const transport = requestTransport();
  try {
    const fixture = await attendanceFixture({ transport });
    t.after(() => fixture.close());
    return fixture;
  } finally {
    transport.restore();
  }
}

const punch = (fixture, employee, kind, location, temporaryId, deviceAt) =>
  fixture.expect(employee, '/punch', fixture.punch(kind, location, temporaryId, deviceAt));

test('edge recovery: late arrival is recorded without blocking or inventing an HR late policy', async t => {
  const fixture = await withFixture(t);
  fixture.advance(local(day1, '10', '17'));
  const checkIn = fixture.punch('in', 'hq');
  const receipt = await fixture.expect('office', '/punch', checkIn);

  assert.equal(receipt.recordedAt, local(day1, '10', '17'));
  assert.equal(receipt.serverAt, local(day1, '10', '17'));
  assert.equal((await fixture.expect('office', '/today')).next, 'out');

  fixture.advance(local(day1, '17', '05'));
  await punch(fixture, 'office', 'out', 'hq', checkIn.temporaryId);
  const row = await fixture.expect('office', '/segments/' + receipt.segmentId);
  assert.equal(row.state, 'closed');
  assert.equal(row.minutes, 348);
  assert.equal(row.plannedMinutes, 480);
  assert.equal(row.difference, -132);
  assert.deepEqual(row.reasons, []);
});

test('edge recovery: a configured holiday retains its effective snapshot and still accepts a worked shift', async t => {
  const fixture = await withFixture(t);
  const current = fixture.schedules.office;
  const plan = {
    ...fixture.plan(['hq']),
    holidays: [day2]
  };
  const effective = await fixture.set('schedule', 'office', plan, day2, current.revision);
  fixture.advance(local(day2, '11'));

  const checkIn = fixture.punch('in', 'hq');
  const start = await fixture.expect('office', '/punch', checkIn);
  fixture.advance(local(day2, '17'));
  await punch(fixture, 'office', 'out', 'hq', checkIn.temporaryId);

  const revisedPlan = { ...plan, holidays: [] };
  await fixture.set('schedule', 'office', revisedPlan, day2, effective.revision);

  const detail = await fixture.expect('office', '/segments/' + start.segmentId);
  assert.deepEqual([detail.date, detail.schedule.workday, detail.schedule.revision], [day2, false, effective.revision]);
  assert.deepEqual([detail.rawIn.recorded_at, detail.rawOut.recorded_at], [local(day2, '11'), local(day2, '17')]);
  const row = (await fixture.expect('lead', `/daily?from=${day2}&to=${day2}`)).rows
    .find(item => item.employee === 'office');
  assert.deepEqual([row.plannedMinutes, row.state, row.segmentIds], [0, 'closed', [start.segmentId]]);
  assert.deepEqual([row.rawIn, row.rawOut], [[local(day2, '11')], [local(day2, '17')]]);
  assert.deepEqual(row.scheduleVersions, [effective.revision]);
});

test('edge recovery: delayed prior-day checkout does not replace today, journal, or reviewer scope', async t => {
  const fixture = await withFixture(t);
  fixture.advance(local(day1, '08'));
  const checkIn = fixture.punch('in', 'hq');
  const yesterday = await fixture.expect('office', '/punch', checkIn);

  fixture.advance(local(day2, '09'));
  const todayCheckIn = await punch(fixture, 'office', 'in', 'hq');
  assert.notEqual(todayCheckIn.segmentId, yesterday.segmentId);

  fixture.advance(local(day2, '17'));
  const delayedOut = await punch(fixture, 'office', 'out', 'hq', checkIn.temporaryId, local(day1, '17'));
  assert.equal(delayedOut.segmentId, yesterday.segmentId);
  assert.equal(delayedOut.delayed, true);
  assert.equal((await fixture.expect('office', '/today')).current.id, todayCheckIn.segmentId);

  const oldRow = await fixture.expect('office', '/segments/' + yesterday.segmentId);
  assert.deepEqual([oldRow.date, oldRow.state, oldRow.rawIn.recorded_at, oldRow.rawOut.recorded_at],
    [day1, 'closed', local(day1, '08'), local(day1, '17')]);
  assert.equal(oldRow.provisionalTime, true);
  assert.deepEqual(oldRow.reasons, ['delayed']);
  await fixture.expect('outside', '/segments/' + yesterday.segmentId, null, 403);
  await fixture.expect('outside', `/daily?from=${day1}&to=${day2}`, null, 403);

  const confirm = { requestId: 'edge-prior-out-confirm', action: 'confirm', baseRevision: oldRow.revision };
  const accepted = await fixture.expect('lead', `/segments/${yesterday.segmentId}/confirm`, confirm);
  assert.deepEqual(await fixture.expect('lead', `/segments/${yesterday.segmentId}/confirm`, confirm), accepted);
  const confirmed = await fixture.expect('office', '/segments/' + yesterday.segmentId);
  assert.equal(confirmed.provisionalTime, false);
  assert.equal(confirmed.minutes, 480);
  assert.equal((await fixture.expect('office', '/today')).current.id, todayCheckIn.segmentId);

  const journal = fixture.db.prepare(`SELECT id,segment,kind,device_at,server_at,recorded_at,delayed
    FROM attendance_punches ORDER BY rowid`).all();
  assert.equal(journal.length, 3);
  assert.equal(journal.find(item => item.id === delayedOut.receiptId).recorded_at, local(day1, '17'));
  assert.equal(fixture.db.prepare('SELECT count(*) AS n FROM attendance_decisions WHERE segment=?').get(yesterday.segmentId).n, 1);
});

test('edge recovery: Vietnam local midnight starts a new date while UTC is still on the prior date', async t => {
  const fixture = await withFixture(t);
  fixture.advance(local(day1, '23', '59'));
  const priorInput = fixture.punch('in', 'hq');
  const prior = await fixture.expect('office', '/punch', priorInput);
  assert.equal(prior.recordedAt, local(day1, '23', '59'));
  assert.match(prior.recordedAt, /^2026-12-18T16:59:00\.000Z$/);

  fixture.advance(local(day2, '00', '01'));
  const before = await fixture.expect('office', '/today');
  assert.deepEqual([before.today, before.workDate, before.current], [day2, day2, null]);
  assert.deepEqual(before.previousMissing, { id: prior.segmentId, date: day1 });

  const current = await punch(fixture, 'office', 'in', 'hq');
  assert.notEqual(current.segmentId, prior.segmentId);
  assert.equal((await fixture.expect('office', '/today')).current.id, current.segmentId);
  assert.deepEqual([
    (await fixture.expect('office', '/segments/' + prior.segmentId)).date,
    (await fixture.expect('office', '/segments/' + prior.segmentId)).state,
    (await fixture.expect('office', '/segments/' + current.segmentId)).date
  ], [day1, 'missing_out', day2]);
});
