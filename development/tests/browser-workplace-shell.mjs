import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { attendanceFixture, fixtureTransportCancellationCode, requestTransport, testPassword } from './attendance-fixture.mjs';
import { isExpectedRouteTeardownCancellation } from './workplace-route-cleanup.mjs';

const intercepted = process.argv.includes('--intercepted');
const transport = intercepted ? requestTransport() : undefined;
const fixture = await attendanceFixture({ transport, provision: true });
transport?.restore();
let browser, context, tearingDown = false, testFailure, passMessage = '';
const activeRoutes = new Set(), routeErrors = [], teardownErrors = [];
const expectedCancellation = error => isExpectedRouteTeardownCancellation(error, { tearingDown, transportCancellationCode: fixtureTransportCancellationCode });
async function drainActiveRoutes(timeoutMs = 5000) {
  const deadline = Date.now() + timeoutMs;
  while (activeRoutes.size) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return false;
    let timer;
    const settled = await Promise.race([
      Promise.allSettled([...activeRoutes]).then(() => true),
      new Promise(resolve => { timer = setTimeout(() => resolve(false), remaining); })
    ]);
    clearTimeout(timer);
    if (!settled) return false;
  }
  return true;
}
try {
  await fixture.server.provisionBatch(['test-08', 'test-09', 'test-10'].map(id => ({ id, name: 'Fixture ' + id, password: testPassword })));
  const allAccounts = ['office', 'field', 'night', 'lead', 'alternate', 'outside', 'unassigned', 'test-08', 'test-09', 'test-10'];
  for (const user of allAccounts) {
    const login = await fixture.request('/api/auth/login', { method: 'POST', body: { user, password: testPassword } });
    assert.equal(login.status, 200, 'synthetic login for ' + user);
    const today = await fixture.request('/api/workplace/attendance/today', { headers: { authorization: 'Bearer ' + login.data.token } });
    assert.equal(today.status, 200, 'Workplace admission for ' + user);
  }
  if (process.argv.includes('--admission-only')) passMessage = 'PASS synthetic Workplace admission for 10 accounts; no punches submitted';
  else {
  browser = await chromium.launch({ headless: true, args: intercepted ? ['--single-process', '--disable-gpu'] : [] });
  context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ...(intercepted ? { serviceWorkers: 'block' } : {}) });
  if (intercepted) await context.route(fixture.origin + '/**', route => {
    let tracked;
    tracked = (async () => {
      try {
        const request = route.request();
        const response = await transport.request(request.url(), { method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined });
        await route.fulfill({ status: response.status, body: response.text, headers: Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key.toLowerCase(), value])) });
      } catch (error) {
        if (tearingDown && error?.code === fixtureTransportCancellationCode) {
          try { await route.abort('failed'); }
          catch (abortError) { if (!expectedCancellation(abortError)) throw abortError; }
          return;
        }
        // Only expected Playwright cancellation after teardown; all other errors are recorded and rethrown.
        if (expectedCancellation(error)) return;
        throw error;
      }
    })();
    activeRoutes.add(tracked);
    tracked.then(() => activeRoutes.delete(tracked), error => { activeRoutes.delete(tracked); routeErrors.push(error); });
    return tracked;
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
  passMessage = 'PASS synthetic Workplace enrollment (10), shared navigation, KO/VI/EN icon, light/dark, mobile and direct URL';
  }
} catch (error) {
  testFailure = error;
} finally {
  tearingDown = true;
  if (intercepted && context) {
    try { await context.unrouteAll(); }
    catch (error) { teardownErrors.push(error); }
    try { transport?.cancelPending(); }
    catch (error) { teardownErrors.push(error); }
    try {
      if (!await drainActiveRoutes()) teardownErrors.push(Error('Timed out draining intercepted Workplace routes after cancellation'));
    } catch (error) { teardownErrors.push(error); }
  }
  try { await browser?.close(); }
  catch (error) { teardownErrors.push(error); }
  try { await fixture.close(); }
  catch (error) { teardownErrors.push(error); }
}
const failures = [...(testFailure ? [testFailure] : []), ...routeErrors, ...teardownErrors];
if (failures.length === 1) throw failures[0];
if (failures.length > 1) throw new AggregateError(failures, 'Workplace browser test or teardown failed');
if (passMessage) console.log(passMessage);
