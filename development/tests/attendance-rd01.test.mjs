import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attendanceFixture, requestTransport } from './attendance-fixture.mjs';

const date = '2026-12-18';
const local = (h, m = '00') => new Date(`${date}T${h}:${m}:00+07:00`).toISOString();
const query = params => '/daily?' + new URLSearchParams({ from: date, to: date, ...params });

test('RD01 report scope, configured-location facets, anomaly/employee filters and matching safe CSV metadata', async t => {
  const transport = requestTransport();
  const f = await attendanceFixture({ transport });
  transport.restore();
  t.after(() => f.close());
  f.advance(local('08', '20'));
  const punch = await f.expect('office', '/punch', f.punch('in', 'hq'));

  const base = await f.expect('lead', query({}));
  assert.ok(base.people.some(person => person.id === 'office'));
  assert.ok(!base.people.some(person => person.id === 'outside'));
  assert.deepEqual(new Set(base.locationOptions.map(place => place.id)), new Set(['hq', 'site-a']));
  assert.ok(!base.locationOptions.some(place => place.id === 'site-b'));

  const selected = await f.expect('lead', query({ location: 'hq', employee: 'office' }));
  assert.equal(selected.rows.length, 1);
  assert.equal(selected.rows[0].employee, 'office');
  const anomalyOnly = await f.expect('lead', query({ employee: 'lead', anomalies: '1' }));
  assert.ok(anomalyOnly.rows.length > 0);
  assert.ok(anomalyOnly.rows.every(row => row.reasons.length > 0));
  assert.deepEqual(await f.expect('lead', query({ employee: 'outside' }), undefined, 403), { error: 'forbidden' });
  await f.expect('lead', query({ location: 'site-b' }), undefined, 403);
  await f.expect('lead', query({ anomalies: 'true' }), undefined, 400);
  await f.expect('alternate', '/daily.csv?' + new URLSearchParams({ from: date, to: date }), undefined, 403);

  const csv = await f.call('lead', '/daily.csv?' + new URLSearchParams({
    from: date, to: date, location: 'hq', employee: 'office'
  }));
  assert.equal(csv.status, 200);
  const [header, attendance] = csv.text.trim().split('\r\n');
  assert.match(header, /^recordType,scopeFrom,scopeTo,scopeLocation,scopeEmployee,scopeStatus,scopeAnomalies,scopeRowCount/);
  assert.match(attendance, /"attendance","2026-12-18","2026-12-18","hq","office","","false","1"/);
  assert.match(attendance, /"office"/);
  assert.doesNotMatch(csv.text, /latitude|longitude|decision_reason|site-b/);
  const emptyCsv = await f.call('lead', '/daily.csv?' + new URLSearchParams({
    from: date, to: date, employee: 'office', status: 'review'
  }));
  const [emptyHeader, emptyScope] = emptyCsv.text.trim().split('\r\n');
  assert.match(emptyScope, /^\"selection\",\"2026-12-18\",\"2026-12-18\",\"\",\"office\",\"review\",\"false\",\"0\"/);
  assert.equal(emptyScope.split(',').length, emptyHeader.split(',').length);
  assert.ok(punch.segmentId);
});
