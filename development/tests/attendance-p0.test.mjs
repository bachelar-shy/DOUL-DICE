import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceFixture, requestTransport } from './attendance-fixture.mjs';

test('date override takes precedence over base holiday and schedule, with unassigned fallback', async t => {
  const transport = requestTransport();
  const fixture = await attendanceFixture({ transport });
  t.after(() => { transport.restore(); return fixture.close(); });

  const date = '2026-12-18';
  const base = { ...fixture.plan(['hq']), holidays: [date] };
  const scheduleRevision = await fixture.set('schedule', 'office', base, date, fixture.schedules.office.revision);
  const holidaySchedule = (await fixture.expect('office', '/today')).schedule;
  assert.equal(holidaySchedule.workday, false);

  await fixture.set('override', 'office/' + date, {
    ...fixture.plan(['site-b']), start: 540, end: 1020, workday: true
  }, date);
  const explicitWorkday = (await fixture.expect('office', '/today')).schedule;
  assert.equal(explicitWorkday.workday, true);
  assert.equal(explicitWorkday.start, '2026-12-18T02:00:00.000Z');
  assert.equal(explicitWorkday.locations[0].id, 'site-b');

  await fixture.set('override', 'field/' + date, {
    ...fixture.plan(['site-a']), workday: false
  }, date);
  const explicitRestDay = (await fixture.expect('field', '/today')).schedule;
  assert.equal(explicitRestDay.workday, false);

  const unassigned = (await fixture.expect('unassigned', '/today')).schedule;
  assert.equal(unassigned, null);
  assert.ok(scheduleRevision.revision > fixture.schedules.office.revision);
});

test('unreviewed delayed punch time has no confirmed late variance', async t => {
  const transport = requestTransport();
  const fixture = await attendanceFixture({ transport });
  t.after(() => { transport.restore(); return fixture.close(); });
  fixture.advance('2026-12-18T02:10:00.000Z');
  const delayed = fixture.punch('in', 'hq', undefined, '2026-12-18T02:00:00.000Z');
  const receipt = await fixture.expect('office', '/punch', delayed);
  assert.equal(receipt.delayed, true);
  assert.equal((await fixture.expect('office', '/today')).current.provisionalTime, true);
  assert.equal((await fixture.expect('office', '/today')).current.lateMinutes, null);
});
