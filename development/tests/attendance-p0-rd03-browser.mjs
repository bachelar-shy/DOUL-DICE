import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { chromium } from 'playwright';
import { attendanceFixture, requestTransport, testPassword } from './attendance-fixture.mjs';

const day = '2026-12-18';
const local = (hour, minute = '00') => new Date(`${day}T${hour}:${minute}:00+07:00`).toISOString();
const transport = requestTransport();
const fixture = await attendanceFixture({ transport, provision: true });
transport.restore();
let browser;
try {
  fixture.advance(local('08'));
  const checkIn = await fixture.expect('office', '/punch', fixture.punch('in', 'hq'));
  browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 800 }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh' });
  let decisionConflictArmed = false;
  await context.route(fixture.origin + '/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (decisionConflictArmed && request.method() === 'POST' && /\/corrections\/[^/]+\/decision$/.test(url.pathname)) {
      decisionConflictArmed = false;
      fixture.db.prepare('UPDATE attendance_segments SET revision=revision+1 WHERE id=?').run(checkIn.segmentId);
    }
    const response = await transport.request(request.url(), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
    });
    await route.fulfill({ status: response.status, body: response.text, headers: response.headers });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const correctionPosts = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/api/workplace/attendance/corrections')) correctionPosts.push(request.url());
  });
  await page.clock.setFixedTime(new Date(local('08')));
  await page.goto(fixture.origin + '/workplace?record=' + encodeURIComponent(checkIn.segmentId));
  await page.getByLabel('Account', { exact: true }).fill('office');
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: /Fixture office · 2026-12-18/ }).waitFor();
  await page.getByRole('button', { name: 'Request a correction', exact: true }).click();
  await page.getByText('Scheduled times are suggestions. Confirm the actual times before submitting.', { exact: true }).waitFor();
  const clocks = page.locator('input[type="datetime-local"]');
  assert.equal(await clocks.nth(0).inputValue(), day + 'T08:00');
  assert.equal(await clocks.nth(1).inputValue(), day + 'T17:00');
  assert.equal(correctionPosts.length, 0, 'opening suggested times must not submit a correction');
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();

  fixture.advance(local('17', '10'));
  await fixture.expect('office', '/punch', fixture.punch('out', 'hq', checkIn.segmentId, local('17', '10')));
  const current = await fixture.expect('office', '/segments/' + checkIn.segmentId);
  const request = await fixture.expect('office', '/corrections', {
    requestId: randomUUID(), segmentId: checkIn.segmentId, date: day, baseRevision: current.revision,
    proposedIn: local('08', '05'), proposedOut: local('17', '05'), reason: 'Synthetic correction for conflict test'
  });
  await page.evaluate(id => history.replaceState({}, '', '/workplace?record=' + encodeURIComponent(id)), checkIn.segmentId);
  decisionConflictArmed = true;
  await page.getByLabel('Account', { exact: true }).fill('lead');
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('heading', { name: /Fixture office · 2026-12-18/ }).waitFor();
  const note = page.getByLabel('Reason for rejection', { exact: true });
  await note.fill('Keep this reviewer note after conflict');
  await page.getByRole('button', { name: 'Reject', exact: true }).click();
  await page.getByRole('button', { name: 'Refresh and compare current record', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Refresh and compare current record', exact: true }).click();
  await page.getByText('Current record refreshed. Your review note is preserved.', { exact: true }).waitFor();
  if (!(await page.getByText('Keep this reviewer note after conflict', { exact: true }).count())) console.log('RD03 compare panel:', await page.locator('body').innerText());
  await page.getByText('Keep this reviewer note after conflict', { exact: true }).waitFor();
  assert.ok(request.id);
  console.log('RD03 browser PASS: suggested times are visible but unsent; stale decision refreshes current record and preserves reviewer note.');
} finally {
  await browser?.close();
  await fixture.close();
}
