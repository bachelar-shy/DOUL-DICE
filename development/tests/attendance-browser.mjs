import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { attendanceFixture, prefix, requestTransport, testPassword } from './attendance-fixture.mjs';

const intercepted = process.argv.includes('--intercepted');
const transport = intercepted ? requestTransport() : undefined;
const restoreNow = Date.now;
const testTime = new Date('2026-12-18T00:58:00.000Z');
Date.now = () => testTime.getTime();
const captureDirectory = process.env.DICE_ATTENDANCE_CAPTURE_DIR;
let fixture;
let browser;
let context;

try {
  fixture = await attendanceFixture({ transport, provision: true });
  transport?.restore();
  browser = await chromium.launch({ headless: true, args: intercepted ? ['--single-process', '--disable-gpu'] : [] });
  context = await browser.newContext({ viewport: { width: 390, height: 844 }, timezoneId: 'Asia/Ho_Chi_Minh' });
  let failReading = false;
  let disconnect = false;
  let allOffline = false;
  let holdOutbox = false;
  let droppedReceipt = false;
  let rejectPunch = false;
  let holdToday;
  let shellMarker = '';
  const sent = [];
  await context.route(fixture.origin + '/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (allOffline) return route.abort('internetdisconnected');
    if (request.method() === 'POST' && path === prefix + '/punch') {
      sent.push(request.postDataJSON());
      if (disconnect) return route.abort('internetdisconnected');
      if (rejectPunch) return route.fulfill({ status: 400, json: { error: 'device_clock_ahead' } });
      if (!droppedReceipt && holdOutbox) {
        droppedReceipt = true;
        if (intercepted) {
          const actual = await transport.request(request.url(), { method: request.method(), headers: await request.allHeaders(), body: request.postData() });
          assert.equal(actual.status, 200);
        } else {
          const actual = await route.fetch();
          assert.equal(actual.status(), 200);
        }
        return route.abort('connectionreset');
      }
    }
    if (disconnect && path.startsWith(prefix)) return route.abort('internetdisconnected');
    if (holdToday && path === prefix + '/today') {
      const hold = holdToday;
      holdToday = null;
      hold.enter();
      await hold.until;
    }
    if (failReading && path === prefix + '/mine') return route.fulfill({ status: 504,
      contentType: 'text/html', body: '<html>Gateway Timeout</html>' });
    if (!intercepted) return route.continue();
    const response = await transport.request(request.url(), {
      method: request.method(), headers: await request.allHeaders(), body: request.postData() ?? undefined
    });
    const headers = Object.fromEntries(Object.entries(response.headers).map(([key, value]) => [key.toLowerCase(), value]));
    const body = response.status === 200 && path === '/workplace/' && shellMarker ?
      response.text.replace('</body>', '<!-- ' + shellMarker + ' --></body>') : response.text;
    return route.fulfill({ status: response.status, body, headers });
  });
  await context.clearPermissions();
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.clock.setFixedTime(testTime);
  page.setDefaultTimeout(8000);
  const navigate = path => page.goto(fixture.origin + path);
  const signIn = async id => {
    await page.getByLabel('Account', { exact: true }).fill(id);
    await page.getByLabel('Password', { exact: true }).fill(testPassword);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await page.getByRole('heading', { name: 'Today’s work' }).waitFor();
  };
  const pick = (name, val) => page.getByRole('combobox', { name, exact: true }).selectOption(val);

  await navigate('/workplace');
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  disconnect = true;
  await page.getByLabel('Account', { exact: true }).fill('office');
  await page.getByLabel('Password', { exact: true }).fill(testPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Connect and sign in' }).waitFor();
  assert.equal(await page.getByRole('button', { name: 'Check in', exact: true }).count(), 0);
  disconnect = false;
  await signIn('field');

  for (const size of [[1366, 768], [1920, 1080], [360, 790], [390, 844]]) {
    await page.setViewportSize({ width: size[0], height: size[1] });
    for (const [lang, heading, punch] of [
      ['en', 'Today’s work', 'Check in'], ['ko', '오늘 근무', '출근 기록'], ['vi', 'Công việc hôm nay', 'Chấm công vào']
    ]) {
      await page.evaluate(value => localStorage.setItem('dice.ui.language', value), lang);
      for (const theme of ['light', 'dark']) {
        await page.evaluate(value => localStorage.setItem('dice.ui.theme', value), theme);
        await page.reload();
        await page.getByRole('heading', { name: heading, exact: true }).waitFor();
        const control = page.getByRole('button', { name: punch, exact: true });
        const box = await control.boundingBox();
        assert.ok(box.height >= 44 && box.width >= 44);
        assert.ok(box.x >= 0 && box.x + box.width <= size[0] + 1);
        assert.ok(box.y >= 0 && box.y + box.height <= size[1]);
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        assert.equal(await page.locator('html').getAttribute('data-theme'), theme);
        if (captureDirectory && lang === 'en' && theme === 'light' && [1366, 390].includes(size[0])) {
          await page.screenshot({ path: join(captureDirectory, 'attendance-today-' + size[0] + '.png') });
        }
      }
    }
  }
  await page.evaluate(() => { localStorage.setItem('dice.ui.language', 'en'); localStorage.setItem('dice.ui.theme', 'light'); });
  await page.reload();
  await page.getByRole('heading', { name: 'Today’s work' }).waitFor();
  await page.getByRole('button', { name: 'My records', exact: true }).click();
  await page.getByText('Loading attendance…', { exact: true }).waitFor({ state: 'hidden' });
  await page.getByText('No matching records.', { exact: true }).waitFor();
  failReading = true;
  await page.getByRole('button', { name: 'Apply filters' }).click();
  await page.getByRole('alert').filter({ hasText: 'Could not load or save the record.' }).waitFor();
  assert.equal(await page.getByText('Offline', { exact: true }).count(), 0);
  failReading = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByText('No matching records.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Today’s work', exact: true }).click();
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  if (intercepted) {
    shellMarker = 'updated synthetic attendance shell';
    await page.goto(fixture.origin + '/workplace/');
    await page.waitForFunction(async marker => {
      const cached = await caches.match('/workplace');
      return (await cached?.text())?.includes(marker);
    }, shellMarker);
  }

  disconnect = true;
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  await page.getByText('Waiting for a server receipt.').waitFor();
  await page.getByRole('button', { name: 'Record checkout while check-in is pending', exact: true }).click();
  await page.getByRole('button', { name: 'Pending records (2)' }).waitFor();
  const pendingButton = page.getByRole('button', { name: 'Pending records (2)' });
  if (await pendingButton.getAttribute('aria-expanded') !== 'true') await pendingButton.click();
  await page.locator('#workspace code').first().waitFor();
  assert.equal(await page.locator('#workspace code').count(), 2, 'each queued punch shows its request ID');
  await page.getByText(/Queued on this device|기기에 대기 중|Đang chờ trên thiết bị/).first().waitFor();
  await pendingButton.click();
  assert.equal(await page.getByText('Receipt', { exact: true }).count(), 0);
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  allOffline = true;
  await page.goto(fixture.origin + '/workplace/');
  await page.getByRole('button', { name: 'Pending records (2)' }).waitFor();
  allOffline = false;
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  disconnect = false;
  await signIn('outside');
  assert.equal(await page.getByRole('button', { name: /Pending records/ }).count(), 0);
  const forbidden = await fixture.call('outside', '/review');
  assert.equal(forbidden.status, 403);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  fixture.advance('2026-12-18T01:03:00.000Z');
  holdOutbox = true;
  await signIn('field');
  await page.getByText('Waiting for a server receipt.').waitFor();
  await page.getByText('Offline', { exact: true }).waitFor();
  holdOutbox = false;
  await page.getByRole('button', { name: 'Retry', exact: true }).click();
  await page.getByText('Receipt', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: /Pending records/ }).count(), 0);
  assert.equal(sent.at(-2).temporaryId, sent.at(-1).temporaryId);
  assert.equal(sent.at(-2).kind, 'in');
  assert.equal(sent.at(-1).kind, 'out');
  const punches = fixture.db.prepare('SELECT kind,device_at,server_at FROM attendance_punches ORDER BY rowid').all();
  assert.deepEqual(punches.map(row => row.kind), ['in', 'out']);
  assert.equal(punches[0].server_at, '2026-12-18T01:03:00.000Z');

  await page.getByRole('button', { name: 'My records', exact: true }).click();
  await page.getByLabel('From', { exact: true }).fill('2026-12-18');
  await page.getByRole('button', { name: 'Apply filters' }).click();
  const row = page.locator('button[data-record]').first();
  await row.waitFor();
  await row.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  await page.getByRole('button', { name: 'Request a correction' }).focus();
  assert.equal(await page.getByRole('button', { name: 'Request a correction' }).evaluate(node => node.matches(':focus-visible')), true);
  await page.keyboard.press('Enter');
  await page.getByLabel('Check-out time', { exact: true }).fill('2026-12-18T08:01');
  await page.getByLabel('Reason', { exact: true }).fill('Synthetic draft that survives reopening');
  await page.keyboard.press('Escape');
  assert.equal(await row.evaluate(node => node === document.activeElement), true);
  assert.equal(await page.getByLabel('From', { exact: true }).inputValue(), '2026-12-18');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Request a correction' }).click();
  assert.equal(await page.getByLabel('Reason', { exact: true }).inputValue(), 'Synthetic draft that survives reopening');
  await page.getByRole('button', { name: 'Submit request' }).click();
  await page.getByText('Correction pending', { exact: true }).waitFor();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn('lead');
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.getByRole('button', { name: 'Review history', exact: true }).click();
  await page.getByText('No matching records.', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Records to review', exact: true }).click();
  const review = page.locator('button[data-record]').first();
  await review.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Reject', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('alert').filter({ hasText: 'Check the dates, times and required fields.' }).waitFor();
  if (captureDirectory) await page.screenshot({ path: join(captureDirectory, 'attendance-review-1366.png') });
  await page.getByLabel('Reason for rejection', { exact: true }).fill('Synthetic reviewer rejection');
  await page.getByRole('button', { name: 'Reject', exact: true }).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('heading', { name: 'Rejected', exact: true }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await review.evaluate(node => node === document.activeElement), true);
  const extraReviewers = Array.from({ length: 25 }, (_, index) => 'scroll-fixture-' + index);
  for (const id of extraReviewers) {
    fixture.assign(id, 'crew');
    await fixture.expect(id, '/punch', fixture.punch('in', 'hq'));
  }
  await page.getByRole('button', { name: 'Records to review', exact: true }).click();
  const finalRow = page.locator('button[data-record]').last();
  await page.waitForFunction(() => document.querySelectorAll('button[data-record]').length >= 25);
  await finalRow.scrollIntoViewIfNeeded();
  await finalRow.focus();
  const scrollBefore = await page.evaluate(() => window.scrollY);
  assert.ok(scrollBefore > 0);
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Close details' }).waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => window.scrollY), scrollBefore);
  assert.equal(await finalRow.evaluate(node => node === document.activeElement), true);
  await page.getByRole('button', { name: 'Daily reconciliation', exact: true }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export review CSV' }).click();
  assert.match((await download).suggestedFilename(), /^attendance-review-2026-12-18\.csv$/);

  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await signIn('office');
  fixture.advance(await page.evaluate(() => new Date().toISOString()));
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  await page.getByText('Receipt', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Choose work location', exact: true }).click();
  await page.getByRole('button', { name: 'Enter another work location', exact: true }).click();
  await page.getByLabel('Location name', { exact: true }).fill('Synthetic field visit');
  await page.getByRole('button', { name: 'Save change' }).click();
  await page.getByRole('heading').filter({ hasText: 'Synthetic field visit' }).waitFor();
  fixture.advance(await page.evaluate(() => new Date().toISOString()));
  await page.getByRole('button', { name: 'Check out', exact: true }).click();
  await page.getByRole('button', { name: 'Start additional work', exact: true }).waitFor();
  await page.getByText('Location needs review', { exact: true }).first().waitFor();
  assert.equal(fixture.db.prepare("SELECT count(*) AS n FROM attendance_segments WHERE employee='office'").get().n, 1);
  await page.evaluate(() => {
    indexedDB.open = () => { throw Error('Synthetic storage denial'); };
    navigator.geolocation.getCurrentPosition = () => { throw Error('Geolocation should remain unused'); };
  });
  await page.getByRole('button', { name: 'Start additional work', exact: true }).click();
  await page.getByRole('status').filter({ hasText: 'This device could not save the punch.' }).waitFor();
  await page.getByText(/This punch was not saved or sent|출퇴근 기록을 저장하거나 전송하지 못했습니다|Không lưu hoặc gửi được/).waitFor();
  await page.goto(fixture.origin + '/');
  await page.locator('[data-user="minh"]').click();
  const workplace = page.locator('#nav-workplace');
  await workplace.waitFor();
  await workplace.click();
  await page.getByRole('heading', { name: 'Today’s work' }).waitFor();
  await page.getByRole('button', { name: 'Attendance settings', exact: true }).click();
  await page.getByRole('heading', { name: 'Attendance settings', exact: true }).waitFor();
  const locationId = page.getByLabel('Location ID', { exact: true });
  await locationId.fill('visit');
  await locationId.press('Tab');
  await page.getByLabel('Location name', { exact: true }).fill('Synthetic visit');
  await page.getByRole('button', { name: 'Today’s work', exact: true }).click();
  await page.getByRole('button', { name: 'Attendance settings', exact: true }).click();
  await page.getByLabel('Location name', { exact: true }).waitFor();
  assert.equal(await page.getByLabel('Location name', { exact: true }).inputValue(), 'Synthetic visit');
  await page.getByRole('button', { name: 'Preview change' }).click();
  await page.getByText('Employees affected', { exact: true }).waitFor();
  await page.getByRole('button', { name: 'Save change' }).click();
  await page.getByRole('status').filter({ hasText: 'Setting saved.' }).waitFor();
  assert.equal(fixture.db.prepare("SELECT count(*) AS n FROM attendance_settings WHERE target='visit'").get().n, 1);

  const [logoutResponse] = await Promise.all([
    page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/logout' && response.request().method() === 'POST'),
    page.getByRole('button', { name: 'Sign out', exact: true }).click()
  ]);
  assert.equal(logoutResponse.status(), 200, 'server must revoke the prior session');
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  await page.goto(fixture.origin + '/workplace');
  await signIn('night');
  fixture.advance(await page.evaluate(() => new Date().toISOString()));
  const entered = Promise.withResolvers();
  const released = Promise.withResolvers();
  holdToday = { enter: entered.resolve, until: released.promise };
  await page.getByRole('button', { name: 'Check in', exact: true }).click();
  try {
    await Promise.race([entered.promise, new Promise((_, reject) => {
      const timer = setTimeout(() => reject(Error('No post-punch refresh reached the route')), 7000);
      timer.unref();
    })]);
    await page.getByRole('button', { name: 'Check out', exact: true }).click();
    await page.getByRole('button', { name: 'Pending records (1)', exact: true }).waitFor();
  } finally { released.resolve(); }
  await page.getByRole('button', { name: 'Start additional work', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Pending records (1)', exact: true }).waitFor({ state: 'hidden' });
  assert.equal(fixture.db.prepare("SELECT count(*) AS n FROM attendance_segments WHERE employee='night' AND state='closed'").get().n, 1);

  disconnect = true;
  await page.getByRole('button', { name: 'Start additional work', exact: true }).click();
  await page.getByRole('button', { name: 'Record checkout while check-in is pending', exact: true }).click();
  await page.getByRole('button', { name: 'Pending records (2)' }).waitFor();
  await page.clock.setFixedTime(new Date(testTime.getTime() + 3600001));
  await page.getByRole('button', { name: 'Start additional work', exact: true }).click();
  await page.getByRole('alert').filter({ hasText: 'Your session expired.' }).waitFor();
  await page.clock.setFixedTime(testTime);
  disconnect = false;
  rejectPunch = true;
  await page.goto(fixture.origin + '/workplace');
  await signIn('night');
  await page.getByRole('status').filter({ hasText: 'The device clock is ahead of the server.' }).waitFor();
  await page.getByRole('button', { name: 'Pending records (2)', exact: true }).click();
  await page.getByRole('button', { name: 'Remove pending punch', exact: true }).click();
  await page.getByText('Remove this check-in and the pending punches linked to it?', { exact: false }).waitFor();
  const beforeDiscard = sent.length;
  await page.locator('#detail').getByRole('button', { name: 'Remove pending punch', exact: true }).click();
  await page.getByRole('button', { name: 'Pending records (2)', exact: true }).waitFor({ state: 'hidden' });
  rejectPunch = false;
  assert.equal(sent.length, beforeDiscard, 'linked checkout was not sent after discard');

  // Cross-tab logout sync: signing out in a second tab clears session in the first tab without storing tokens in localStorage
  const peer = await context.newPage();
  await peer.goto(fixture.origin + '/workplace');
  await peer.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  await peer.evaluate(() => {
    localStorage.setItem('dice.auth.logout.v1', JSON.stringify({ id: 'other-user', at: Date.now(), n: '1' }));
  });
  await page.getByRole('heading', { name: 'Today’s work' }).waitFor();
  await peer.evaluate(() => {
    localStorage.setItem('dice.auth.logout.v1', JSON.stringify({ id: 'night', at: Date.now(), n: '2' }));
  });
  await page.getByRole('button', { name: 'Sign in', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => sessionStorage.getItem('dice.attendance.session.v1')), null);
  assert.equal(await peer.evaluate(() => localStorage.getItem('dice.auth.logout.v1')?.includes('token')), false);
  await peer.close();

  assert.equal(errors.length, 0, errors.join('\n'));

  console.log('Attendance browser passed: 24 viewport/locale/theme cells, offline shell reload and FIFO, lost response, account switching,');
  console.log('HTML gateway errors, expired session, pending discard, refresh races, keyboard/focus, drafts and CSV.',
    intercepted ? '(intercepted transport)' : '(loopback sockets)');
} finally {
  Date.now = restoreNow;
  transport?.restore();
  await context?.unrouteAll({ behavior: 'ignoreErrors' });
  await browser?.close();
  await fixture?.close();
}
