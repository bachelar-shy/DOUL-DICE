import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {assertFixtureClean, launchFeedbackBrowser, origin as base, routeFeedbackFixture, signIn} from './feedback-browser-fixture.mjs';
import {
  API_PREFIX, createFeedbackService,
  createMemoryAttachmentStore, createMemoryFeedbackRepository,
} from '../services/feedback/index.mjs';

const owner = 'fb-owner';
const reviewer = 'fb-reviewer';
const repo = createMemoryFeedbackRepository({
  users: [owner, reviewer].map(id => ({id, name: id, role: 'member', enabled: 1})),
  roleAssignments: [{user_id: reviewer, role: 'feedback_triage'}],
});
const service = createFeedbackService({repo, attachmentStore: createMemoryAttachmentStore()});

async function completedReport(reporter, description) {
  let {body: {report}} = await service.submitReport(reporter, randomUUID(), {
    category: 'bug', description, context: {module: 'messenger'},
  });
  const change = async (operation, details) => {
    ({body: {report}} = await service[operation](reviewer, randomUUID(), report.id, {
      expected_revision: report.revision, ...details,
    }));
  };
  await change('transitionStatus', {to_status: 'triage'});
  await change('transitionStatus', {to_status: 'verification', reason: 'Synthetic fix'});
  await change('recordVerification', {note: 'Synthetic verification', public_summary: 'Synthetic QA passed'});
  await change('recordDeployment', {deployed_version: '0.9.5', note: 'Synthetic deployment check'});
  await change('transitionStatus', {to_status: 'resolved'});
  return report;
}

const first = await completedReport(owner, 'Synthetic completion notice one');
const second = await completedReport(owner, 'Synthetic completion notice two');
const foreign = await completedReport(reviewer, 'Synthetic report from another owner');
const browser = await launchFeedbackBrowser();
try {
  const context = await browser.newContext({locale: 'en-US', viewport: {width: 1440, height: 900}, serviceWorkers: 'block'});
  const fixture = await routeFeedbackFixture(context, {service, accounts: [{id: owner}, {id: reviewer, admin: true}]});
  const {overrides, writes} = fixture;
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const firstPath = '/reports/' + first.id;
  const secondPath = '/reports/' + second.id;
  const firstAck = firstPath + '/notices/ack';
  const secondAck = secondPath + '/notices/ack';

  function hold(key) {
    const ready = Promise.withResolvers(), release = Promise.withResolvers();
    overrides.set(key, async dispatch => {
      const response = await dispatch();
      ready.resolve();
      await release.promise;
      return response;
    });
    return {ready: ready.promise, release: release.resolve};
  }
  const button = page.locator('#dice-feedback-button');
  const dialog = page.locator('#dice-feedback-dialog');
  const badge = button.locator('.fb-badge');
  const close = () => dialog.getByRole('button', {name: 'Close', exact: true}).click();
  const tab = name => dialog.getByRole('button', {name, exact: true}).click();
  const row = report => dialog.locator('.fb-report-row').filter({hasText: report.fb_number});
  const detail = report => dialog.locator('.fb-report-top').getByText(report.fb_number, {exact: true});
  const ack = dialog.getByRole('button', {name: 'Acknowledge', exact: true});
  const assertBadge = async n => {
    await button.waitFor({state: 'visible'});
    await page.waitForFunction(count => {
      const node = document.querySelector('#dice-feedback-button .fb-badge');
      return node.hidden === (count === 0) && node.textContent === (count ? String(count) : '');
    }, n);
    assert.equal(await badge.isVisible(), n > 0);
    assert.equal(await button.getAttribute('aria-label'), 'Feedback Center' + (n ? ' · Completion notice ' + n : ''));
  };
  const assertPending = async expected => assert.equal((await service.listOwnReports(owner)).pending_notices, expected);
  const openList = async () => {
    await button.click();
    await tab('Completed');
    await row(first).waitFor();
  };

  await signIn(page, owner);
  await assertBadge(2);
  await openList();
  await dialog.getByText('Completion notice · 2', {exact: true}).waitFor();
  assert.deepEqual(writes, []);

  // A delayed detail response after switching tabs must not render or write.
  const staleDetail = hold('GET ' + firstPath);
  await row(first).click();
  await staleDetail.ready;
  await tab('Send feedback');
  const detailFinished = page.waitForEvent('requestfinished', req => req.url() === base + API_PREFIX + firstPath);
  staleDetail.release();
  await detailFinished;
  await dialog.locator('#fb-description').waitFor();
  await tab('Completed');

  overrides.set('GET ' + firstPath, async () => ({status: 503, json: {error: 'Synthetic detail failure'}}));
  await row(first).click();
  await dialog.getByText('Request failed. Try again.', {exact: true}).waitFor();
  overrides.set('GET ' + firstPath, async () => ({
    status: 200, json: {report: {...(await service.getReportDetail(reviewer, foreign.id)).report, id: first.id}},
  }));
  await tab('Retry');
  await dialog.getByText('Permission unavailable.', {exact: true}).waitFor();
  assert.deepEqual(writes, []);
  await assertPending(2);

  // An old count must not overwrite the refresh after the first acknowledged view.
  const staleBadge = hold('GET /my/reports?limit=1');
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await staleBadge.ready;
  const firstConfirmed = page.waitForResponse(response => response.url() === base + API_PREFIX + firstAck && response.ok());
  await tab('Retry');
  await detail(first).waitFor();
  await firstConfirmed;
  await ack.waitFor({state: 'detached'});
  assert.deepEqual(writes.map(write => write.path), [firstAck]);
  await assertPending(1);
  assert.equal((await service.getReportDetail(owner, first.id)).report.status, 'resolved');
  assert.equal((await service.getReportDetail(owner, second.id)).report.completion_notice_pending, true);
  await close();
  await assertBadge(1);
  const badgeFinished = page.waitForEvent('requestfinished', req => req.url() === base + API_PREFIX + '/my/reports?limit=1');
  staleBadge.release();
  await badgeFinished;
  await assertBadge(1);

  await openList();
  overrides.set('POST ' + secondAck, async () => ({status: 503, json: {error: 'Synthetic ack failure'}}));
  await row(second).click();
  await detail(second).waitFor();
  await dialog.getByText('Request failed. Try again.', {exact: true}).waitFor();
  assert.equal(await ack.isEnabled(), true);
  await assertPending(1);

  // The retry uses the original operation key, and the global badge updates even after leaving the detail.
  const retry = hold('POST ' + secondAck);
  await ack.click();
  await retry.ready;
  await tab('Back');
  await row(first).waitFor();
  await close();
  await assertBadge(1);
  retry.release();
  await assertBadge(0);
  assert.deepEqual(writes.map(write => write.path), [firstAck, secondAck, secondAck]);
  assert.equal(writes[1].key, writes[2].key);
  await assertPending(0);
  assert.equal((await service.getReportDetail(reviewer, foreign.id)).report.completion_notice_pending, true);

  await openList();
  await row(second).click();
  await detail(second).waitFor();
  assert.equal(await ack.count(), 0);
  await close();
  await assertBadge(0);
  await page.reload();
  await assertBadge(0);
  await openList();
  await row(first).click();
  await detail(first).waitFor();
  assert.equal(await ack.count(), 0);
  assert.equal(writes.length, 3);
  assertFixtureClean(fixture);
  console.log('PASS FB-20261214-0006: scoped auto-ack, stale views/counts, manual retry, and visible badge through 2 → 1 → 0 and reload');
} finally {
  await browser.close();
}
