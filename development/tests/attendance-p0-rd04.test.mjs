import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { test } from 'node:test';
import { attendanceFixture, requestTransport } from './attendance-fixture.mjs';

const day = '2026-12-18';
const local = (hour, minute = '00') => new Date(`${day}T${hour}:${minute}:00+07:00`).toISOString();

test('RD04 delayed provisional clock is not treated as late until reviewer confirmation', async t => {
  const transport = requestTransport();
  const f = await attendanceFixture({ transport });
  transport.restore();
  t.after(() => f.close());

  f.advance(local('17', '10'));
  const start = await f.expect('office', '/punch', f.punch('in', 'hq', undefined, local('08', '10')));
  await f.expect('office', '/punch', f.punch('out', 'hq', start.segmentId, local('17', '05')));
  let detail = await f.expect('office', '/segments/' + start.segmentId);
  assert.equal(detail.provisionalTime, true);
  assert.equal(detail.lateMinutes, null);
  assert.ok(detail.reasons.includes('delayed'));

  const daily = async () => (await f.expect('lead', '/daily?from=' + day + '&to=' + day)).rows
    .find(row => row.employee === 'office');
  const provisional = await daily();
  assert.equal(provisional.provisionalTime, true);
  assert.equal(provisional.confirmedMinutes, null);
  assert.equal(provisional.difference, null);

  await f.expect('lead', '/segments/' + start.segmentId + '/confirm', {
    requestId: randomUUID(), action: 'confirm', baseRevision: detail.revision
  });
  detail = await f.expect('office', '/segments/' + start.segmentId);
  assert.equal(detail.provisionalTime, false);
  assert.equal(detail.lateMinutes, 10);
  const confirmed = await daily();
  assert.equal(confirmed.provisionalTime, false);
  assert.equal(confirmed.confirmedMinutes, 475);
  assert.equal(confirmed.difference, -5);
});
