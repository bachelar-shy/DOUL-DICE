import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { attendanceFixture, requestTransport, testPassword } from './attendance-fixture.mjs';

const day = '2026-12-18';
const instant = new Date(`${day}T08:00:00+07:00`);
const signIn = async (page, account) => {
  await page.goto('http://127.0.0.1:19973/workplace');
  await page.getByLabel('Account', { exact: true }).fill(account);
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};
const routeFixture = async (context, fixture, transport, callback) => context.route(fixture.origin + '/**', async route => {
  const request = route.request();
  if (await callback?.(route, request)) return;
  const response = await transport.request(request.url(), {
    method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
  });
  await route.fulfill({ status: response.status, body: response.text, headers: response.headers });
});

const transport = requestTransport();
const fixture = await attendanceFixture({ transport, provision: true, start: instant.toISOString() });
transport.restore();
let browser, failedBrowser, failedFixture;
try {
  browser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh' });
  let available = false;
  let rejectNext = false;
  const attempts = [];
  await routeFixture(context, fixture, transport, async (route, request) => {
    if (request.url().endsWith('/api/workplace/attendance/punch') && request.method() === 'POST') {
      attempts.push(request.postDataJSON());
      if (!available) { await route.abort('failed'); return true; }
      if (rejectNext) { rejectNext = false; await route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'invalid_request' }) }); return true; }
    }
    return false;
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.clock.setFixedTime(instant);
  await signIn(page, 'office');
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  await page.getByText('Pending records (1)', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Record checkout while check-in is pending', exact: true }).click();
  await page.getByText('Pending records (2)', { exact: true }).waitFor();
  const items = page.locator('ul li');
  await items.nth(1).waitFor();
  const itemText = await items.allInnerTexts();
  assert.equal(itemText.filter(text => text.includes('Queued on this device')).length, 2);
  const ids = (await page.locator('ul li code').allTextContents()).map(value => value.split('·').at(-1).trim());
  assert.equal(ids.length, 2);
  assert.notEqual(ids[0], ids[1]);
  assert.ok((await items.nth(0).innerText()).includes('08:00'));

  available = true;
  rejectNext = true;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.waitForFunction(() => Array.from(document.querySelectorAll('ul li')).some(item => item.innerText.includes('Needs attention')));
  assert.equal((await items.allInnerTexts()).filter(text => text.includes('Queued on this device')).length, 1);
  await items.nth(0).getByRole('button', { name: 'Retry', exact: true }).click();
  await page.waitForFunction(() => !document.body.innerText.includes('Pending records ('));
  assert.equal(attempts.length, 5, 'offline queue then blocked item retry; same IDs and device times');
  assert.deepEqual(attempts.map(item => item.requestId), [ids[0], ids[0], ids[0], ids[0], ids[1]]);
  for (const attempt of attempts.slice(0, 4)) assert.deepEqual(attempt, attempts[0]);
  assert.deepEqual(attempts.map(item => item.kind), ['in', 'in', 'in', 'in', 'out']);
  assert.deepEqual(attempts.map(item => item.deviceAt), Array(5).fill(instant.toISOString()));

  const failedTransport = requestTransport();
  failedFixture = await attendanceFixture({ transport: failedTransport, provision: true, start: instant.toISOString() });
  failedTransport.restore();
  failedBrowser = await chromium.launch({ headless: true, args: ['--single-process', '--disable-gpu'] });
  const failedContext = await failedBrowser.newContext({ viewport: { width: 1280, height: 800 }, serviceWorkers: 'block', timezoneId: 'Asia/Ho_Chi_Minh' });
  let punchRequests = 0;
  await routeFixture(failedContext, failedFixture, failedTransport, async (_route, request) => {
    if (request.url().endsWith('/api/workplace/attendance/punch') && request.method() === 'POST') punchRequests++;
    return false;
  });
  const failedPage = await failedContext.newPage();
  failedPage.setDefaultTimeout(12000);
  await failedPage.clock.setFixedTime(instant);
  await signIn(failedPage, 'office');
  await failedPage.evaluate(() => {
    const original = indexedDB.open.bind(indexedDB);
    Object.defineProperty(indexedDB, 'open', { configurable: true, value: () => {
      const request = {};
      queueMicrotask(() => { request.error = new DOMException('synthetic storage failure'); request.onerror?.(); });
      return request;
    } });
    window.__restoreOutbox = () => Object.defineProperty(indexedDB, 'open', { configurable: true, value: original });
  });
  await failedPage.getByRole('button', { name: 'Check in', exact: true }).click();
  await failedPage.getByText('This punch was not saved or sent. Reconnect and request a correction.', { exact: true }).waitFor();
  assert.equal(punchRequests, 0, 'unsaved punch must not be sent');
  assert.equal(await failedPage.getByRole('button', { name: 'Request a correction', exact: true }).isEnabled(), true);
  console.log('RD02 browser PASS: two per-item IDs/times survive offline retry; synthetic outbox failure remains unsent and offers correction recovery.');
} finally {
  await browser?.close();
  await failedBrowser?.close();
  await failedFixture?.close();
  await fixture.close();
}
