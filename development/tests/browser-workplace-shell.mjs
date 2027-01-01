import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { attendanceFixture, requestTransport, testPassword } from './attendance-fixture.mjs';

const intercepted = process.argv.includes('--intercepted');
const transport = intercepted ? requestTransport() : undefined;
const fixture = await attendanceFixture({ transport, provision: true });
transport?.restore();
let browser, context, tearingDown = false;
try {
  await fixture.server.provisionBatch(['test-08', 'test-09', 'test-10'].map(id => ({ id, name: 'Fixture ' + id, password: testPassword })));
  const allAccounts = ['office', 'field', 'night', 'lead', 'alternate', 'outside', 'unassigned', 'test-08', 'test-09', 'test-10'];
  for (const user of allAccounts) {
    const login = await fixture.request('/api/auth/login', { method: 'POST', body: { user, password: testPassword } });
    assert.equal(login.status, 200, 'synthetic login for ' + user);
    const today = await fixture.request('/api/workplace/attendance/today', { headers: { authorization: 'Bearer ' + login.data.token } });
    assert.equal(today.status, 200, 'Workplace admission for ' + user);
  }
  if (process.argv.includes('--admission-only')) { console.log('PASS synthetic Workplace admission for 10 accounts; no punches submitted'); process.exitCode = 0; }
  else {
  browser = await chromium.launch({ headless: true, args: intercepted ? ['--single-process', '--disable-gpu'] : [] });
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(intercepted ? { serviceWorkers: 'block' } : {}) });
  if (intercepted) await context.route(fixture.origin + '/**', async route => {
    try {
      const request = route.request();
      const response = await transport.request(request.url(), { method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined });
      await route.fulfill({ status: response.status, body: response.text, headers: Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key.toLowerCase(), value])) });
    } catch (error) {
      // Only expected Playwright route cancellation after fixture assertions have ended.
      if (!tearingDown || !/Target page, context or browser has been closed|Route is already handled!/.test(String(error?.message))) throw error;
    }
  });
  const page = await context.newPage();
  await page.goto(fixture.origin, { waitUntil: 'domcontentloaded' });
  await page.locator('#fixture-login [data-user="minh"]').click();
  await page.locator('#nav-workplace').waitFor({ state: 'visible' });
  const adminVisibleBefore = await page.locator('#admin-open').isVisible();
  await page.locator('#nav-workplace').click();
  await page.locator('#workplace-main #workspace .card').first().waitFor();
  assert.equal(await page.locator('#app').getAttribute('data-nav'), 'workplace');
  assert.equal(await page.locator('#nav-workplace').getAttribute('aria-current'), 'page');
  assert.equal(await page.locator('#admin-open').isVisible(), adminVisibleBefore, 'existing role-based admin visibility is unchanged');

  for (const [language, expected] of [['ko', '사내업무'], ['vi', 'Nội bộ'], ['en', 'Workplace']]) {
    await page.locator('#rail-profile').click();
    await page.locator('#settings-open').click();
    await page.locator('#ui-language').selectOption(language);
    await page.locator('#settings-dialog').evaluate(el => el.close());
    await page.waitForFunction(value => document.querySelector('#nav-workplace span')?.textContent === value, expected);
    assert.equal(await page.locator('#nav-workplace svg.icon').count(), 1, 'icon survives ' + language);
    for (const theme of ['light', 'dark']) {
      await page.locator('#rail-profile').click();
      await page.locator('#settings-open').click();
      await page.locator('#ui-theme').selectOption(theme);
      await page.locator('#settings-dialog').evaluate(el => el.close());
      await page.waitForFunction(value => document.documentElement.dataset.theme === value, theme);
    }
  }

  await page.locator('#nav-contacts').click();
  assert.equal(await page.locator('#nav-contacts').getAttribute('aria-current'), 'page');
  await page.locator('#nav-messages').click();
  assert.equal(await page.locator('#nav-messages').getAttribute('aria-current'), 'page');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('#app').evaluate(el => el.classList.add('rooms-open'));
  await page.locator('#mobile-workplace').click();
  await page.locator('#workplace-main #navigation button').first().waitFor();
  assert.equal(await page.locator('#nav-workplace svg.icon').count(), 1, 'mobile menu retains dedicated icon');
  await page.goto(fixture.origin + '/workplace', { waitUntil: 'domcontentloaded' });
  await page.locator('.wp-header').waitFor();
  console.log('PASS synthetic Workplace enrollment (10), shared navigation, KO/VI/EN icon, light/dark, mobile and direct URL');
  }
} finally {
  tearingDown = true;
  try {
    if (intercepted && context) await context.unrouteAll({ behavior: 'wait' });
  } finally {
    try { await browser?.close(); } finally { await fixture.close(); }
  }
}
