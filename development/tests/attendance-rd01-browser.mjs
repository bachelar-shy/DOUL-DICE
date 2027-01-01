import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
import { attendanceFixture, requestTransport, testPassword } from './attendance-fixture.mjs';

const transport = requestTransport();
const fixture = await attendanceFixture({ transport, provision: true });
transport.restore();
let browser;
try {
  fixture.advance('2026-12-18T01:20:00.000Z');
  const punch = await fixture.expect('office', '/punch', fixture.punch('in', 'hq'));
  browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block' });
  await context.route(fixture.origin + '/**', async route => {
    const request = route.request();
    const response = await transport.request(request.url(), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
    });
    await route.fulfill({ status: response.status, body: response.text, headers: response.headers });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const segmentRequests = [];
  page.on('request', request => { if (/\/segments\//.test(request.url())) segmentRequests.push(request.url()); });
  await page.goto(fixture.origin + '/workplace');
  await page.getByLabel('Account', { exact: true }).fill('lead');
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('button', { name: 'Daily reconciliation', exact: true }).click();
  await page.locator('.report-location-filter').waitFor();
  await page.waitForFunction(() => document.querySelector('.report-location-filter option[value="hq"]') &&
    document.querySelector('.report-employee-filter option[value="office"]'));
  assert.equal(await page.locator('.report-location-filter option[value="site-b"]').count(), 0);
  assert.equal(await page.locator('.report-employee-filter option[value="outside"]').count(), 0);
  await page.locator('.report-location-filter').selectOption('hq');
  await page.locator('.report-employee-filter').selectOption('office');
  await page.getByRole('button', { name: 'Apply filters', exact: true }).click();
  const dayButton = page.getByRole('button', { name: /office · 2026-12-18/ });
  await dayButton.waitFor();
  const segmentResponsePromise = page.waitForResponse(response => /\/segments\/[^/?]+$/.test(new URL(response.url()).pathname));
  await dayButton.click();
  const segmentResponse = await segmentResponsePromise;
  assert.equal(segmentResponse.status(), 200, 'selected synthetic office segment loads successfully');
  const segment = await segmentResponse.json();
  assert.equal(segment.id, punch.segmentId);
  assert.equal(segment.name, 'Fixture office');
  assert.equal(segment.date, '2026-12-18');
  await page.getByRole('heading', { name: 'Fixture office · 2026-12-18', exact: true }).waitFor();
  assert.ok(segmentRequests.some(url => url.endsWith('/segments/' + encodeURIComponent(punch.segmentId))));
  const scope = page.getByText(/CSV selection: dates, location, employee, status, anomaly-only, matched rows/);
  await scope.waitFor();
  assert.match(await scope.textContent(), /2026-12-18.*2026-12-18.*hq.*office.*1/);
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export review CSV · 1/ }).click();
  const download = await downloadPromise;
  const csv = await readFile(await download.path(), 'utf8');
  assert.match(csv, /scopeFrom,scopeTo,scopeLocation,scopeEmployee,scopeStatus,scopeAnomalies,scopeRowCount/);
  assert.match(csv, /"attendance","2026-12-18","2026-12-18","hq","office","","false","1"/);
  console.log('RD01 browser PASS: report-only scoped filters, existing segment detail route, and matching scoped CSV download.');
} finally {
  await browser?.close();
  await fixture.close();
}
