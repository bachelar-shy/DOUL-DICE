import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium } from '/Volumes/DOUL-SSD/work/DICE/herdr-command/work/workplace-attendance-integration-20261218/development/node_modules/playwright/index.mjs';
import { attendanceFixture, requestTransport } from '/Volumes/DOUL-SSD/work/DICE/herdr-command/work/workplace-attendance-integration-20261218/development/tests/attendance-fixture.mjs';

const candidate = new URL('../apps/web/attendance/', import.meta.url);
const transport = requestTransport();
const fixture = await attendanceFixture({ transport, provision: true });
transport.restore();
let browser;
const readinessDates = [];
try {
  browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1024, height: 768 }, serviceWorkers: 'block' });
  await context.route(fixture.origin + '/**', async route => {
    const request = route.request();
    const url = new URL(request.url());
    const asset = url.pathname.match(/^\/workplace\/(app\.js|strings\.js)$/)?.[1];
    if (asset) {
      await route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: await readFile(new URL(asset, candidate)) });
      return;
    }
    const response = await transport.request(request.url(), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
    });
    if (request.method() === 'GET' && url.pathname === '/api/workplace/attendance/settings') {
      const date = url.searchParams.get('date');
      readinessDates.push(date);
      const body = JSON.parse(response.text);
      body.readiness = { date, employeesMissingSchedule: date === '2026-12-18' ? 5 : 4, departmentsMissingReviewer: 1 };
      await route.fulfill({ status: response.status, contentType: 'application/json; charset=utf-8', body: JSON.stringify(body) });
      return;
    }
    await route.fulfill({ status: response.status, body: response.text,
      headers: Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key.toLowerCase(), value])) });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(fixture.origin + '/');
  await page.locator('[data-user="minh"]').click();
  await page.locator('#nav-workplace').click();
  await page.getByRole('button', { name: 'Attendance settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Setup readiness', exact: true }).waitFor();
  for (const step of ['Configure work locations', 'Configure schedules and holidays', 'Assign schedules to employees',
    'Assign department reviewers, alternates and exporters', 'Preview changes and save', 'Verify with a test account']) {
    await page.getByText(new RegExp(step.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).waitFor();
  }
  const employeesCount = page.locator('dt').filter({ hasText: 'Active employees without an effective schedule' }).evaluate(node => node.nextElementSibling.textContent);
  assert.equal(await employeesCount, '5');
  await page.getByLabel('Effective date', { exact: true }).fill('2026-12-19');
  await page.getByLabel('Effective date', { exact: true }).press('Tab');
  await page.waitForFunction(() => [...document.querySelectorAll('dt')]
    .some(dt => dt.textContent === 'Active employees without an effective schedule' && dt.nextElementSibling?.textContent === '4'));
  assert.ok(readinessDates.includes('2026-12-18'));
  assert.ok(readinessDates.includes('2026-12-19'));
  await page.getByRole('button', { name: 'Preview change', exact: true }).waitFor();
  console.log('RD05 browser PASS: six setup steps, counters updated for selected effective date, preview control retained.');
} finally {
  await browser?.close();
  await fixture.close();
}
