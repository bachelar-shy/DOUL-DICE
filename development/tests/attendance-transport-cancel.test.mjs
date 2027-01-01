import assert from 'node:assert/strict';
import test from 'node:test';
import { attendanceFixture, fixtureTransportCancellationCode, requestTransport } from './attendance-fixture.mjs';
import { isExpectedRouteTeardownCancellation } from './workplace-route-cleanup.mjs';

test('intercepted transport closes a synthetic updates long poll on teardown cancellation', async () => {
  const transport = requestTransport();
  const fixture = await attendanceFixture({ transport, provision: true });
  transport.restore();
  try {
    const token = fixture.assign('office', 'crew');
    const headers = { authorization: 'Bearer ' + token };
    const initial = await fixture.request('/api/updates', { headers });
    assert.equal(initial.status, 200);
    assert.equal(transport.pendingCount(), 0, 'completed fake responses leave no pending transport');

    const url = '/api/updates?epoch=' + encodeURIComponent(initial.data.epoch) + '&after=' + initial.data.revision;
    const pending = transport.request(url, { headers });
    assert.equal(transport.pendingCount(), 1, 'updates cursor starts one held fake response');
    assert.equal(transport.cancelPending(), 1, 'teardown cancels only the held fake response');
    await assert.rejects(pending, { code: fixtureTransportCancellationCode });
    assert.equal(transport.pendingCount(), 0, 'close event settles transport bookkeeping');
    await assert.rejects(transport.request('/api/updates', { headers }), { code: fixtureTransportCancellationCode });
    assert.equal(transport.pendingCount(), 0, 'closed transport rejects late requests instead of starting another long poll');
  } finally {
    transport.cancelPending();
    transport.restore();
    await fixture.close();
  }
});

test('teardown recognizes only explicit route cancellations and preserves real errors', () => {
  const options = { tearingDown: true, transportCancellationCode: fixtureTransportCancellationCode };
  assert.equal(isExpectedRouteTeardownCancellation({ code: fixtureTransportCancellationCode }, options), true);
  assert.equal(isExpectedRouteTeardownCancellation(new Error('Target page, context or browser has been closed'), options), true);
  assert.equal(isExpectedRouteTeardownCancellation(new Error('Route is already handled!'), options), true);
  assert.equal(isExpectedRouteTeardownCancellation(new Error('Unexpected synthetic route failure'), options), false);
  assert.equal(isExpectedRouteTeardownCancellation({ code: fixtureTransportCancellationCode }, { ...options, tearingDown: false }), false);
});
