import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { attendanceFixture, requestTransport, testPassword } from './attendance-fixture.mjs';

const transport = requestTransport();
const fixture = await attendanceFixture({ transport, provision: true });
transport.restore();
let browser;
try {
  fixture.advance('2026-12-18T01:00:00.000Z');
  await fixture.expect('office', '/punch', fixture.punch('in', 'hq'));
  browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh' });
  await context.route(fixture.origin + '/**', async route => {
    const request = route.request();
    const response = await transport.request(request.url(), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
    });
    await route.fulfill({ status: response.status, body: response.text, headers: response.headers });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.clock.setFixedTime(new Date('2026-12-18T08:00:00+07:00'));
  await page.goto(fixture.origin + '/workplace');
  await page.getByLabel('Account', { exact: true }).fill('office');
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const responsePromise = page.waitForResponse(response => response.url().includes('/api/workplace/attendance/mine?'));
  await page.getByRole('button', { name: 'My records', exact: true }).click();
  const response = await responsePromise;
  const body = await response.json();
  assert.equal(response.status(), 200, `personal report request ${response.url()} returned ${response.status()}: ${JSON.stringify(body)}`);
  await page.locator('.record-list').waitFor();
  console.log('RD01 personal report PASS.');
} finally {
  await browser?.close();
  await fixture.close();
}
