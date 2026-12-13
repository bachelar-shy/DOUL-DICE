import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {withModuleBrowser} from './browser-mail-fixture.mjs';

const actor = 'mail-herdr-synthetic';
const account = {id:'fixture-mailbox', address:'sender@example.test'};
const accountPath = '/mail/accounts/' + account.id;
const sender = {id:'fixture-sender', address:account.address};
const receivedAt = '2026-12-12T10:00:00Z';
const longText = 'Synthetic line of mail content.\n'.repeat(80);
const messages = Array.from({length:20}, (_, index) => ({
  id:`message-${index}`, mailboxId:account.id, folder:'inbox',
  subject:`Synthetic message ${index}`, sender:account.address, receivedAt,
  sourceVersion:1, revision:1, isRead:true, isStarred:false, recipients:[],
  preview:'Synthetic list preview', bodyText:longText
}));
let draft;
let draftWrites = 0;
let senderGate;
const unexpected = [];

function reject(status) {
  throw Object.assign(new Error('Synthetic rejection'), {status});
}

async function mailboxRoute({method, url, body, idempotencyKey}) {
  const path = url.pathname.replace(/^\/api\/phase2\/v1/, '');
  if (method === 'GET') {
    if (path === '/mail/accounts') return {mailboxes:[account]};
    if (path === accountPath + '/personal/label') return {entries:[]};
    if (path === accountPath + '/folders') return {folders:[]};
    if (path === accountPath + '/smart-inbox') return {enabled:false};
    if (path === accountPath + '/messages') return {messages};
    if (path === accountPath + '/drafts') return {drafts:draft ? [draft] : []};
    if (path === accountPath + '/senders') {
      await senderGate?.promise;
      return {senders:[sender]};
    }
    if (path === accountPath + '/draft-content-capabilities') return {contentReady:true, uploadAvailable:true};
    if (draft && path === '/mail/drafts/' + draft.id) return draft;
    const message = messages.find(value => path === '/mail/messages/' + value.id);
    if (message) return message;
  }
  if (method === 'POST' && path === '/mail/drafts') {
    draftWrites++;
    assert.ok(idempotencyKey);
    const saved = await body();
    const envelope = {
      to:['first@example.test', 'second@example.test'], cc:['copy@example.test'],
      bcc:['hidden@example.test'], subject:'Saved synthetic draft'
    };
    assert.deepEqual(saved, {
      mailboxId:account.id, senderIdentityId:sender.id, envelope, bodyText:'Synthetic draft body',
      formatRanges:[], retainUploadIds:[],
      newUploads:[{name:'fixture.txt', mediaType:'text/plain', base64:Buffer.from('fixture file').toString('base64')}]
    });
    draft = {
      id:'fixture-draft', mailboxId:account.id, senderIdentityId:sender.id, state:'editing',
      revision:1, envelope, bodyText:saved.bodyText, contentReady:true, uploadAvailable:true,
      reviewReady:true, uploads:[{id:'fixture-upload', name:'fixture.txt', size:12}]
    };
    return draft;
  }
  unexpected.push(`${method} ${path}`);
  return reject(404);
}

await withModuleBrowser({actor, route:mailboxRoute}, async (page, base) => {
  await page.setViewportSize({width:1400, height:653});
  await page.goto(base + '?reference');
  const row = page.locator('.dm-row[data-message-id="message-3"]');
  const reader = page.locator('.dm-reader');
  const star = reader.getByRole('button', {name:'Star', exact:true});
  const back = reader.getByRole('button', {name:'Back to list', exact:true});
  await row.waitFor();
  await row.press('Enter');
  await reader.getByRole('heading', {name:'Synthetic message 3', exact:true}).waitFor();
  await page.evaluate(() => window.__mailModule.refresh());
  assert.equal(await row.getAttribute('aria-current'), 'true');
  assert.ok(await row.evaluate(el => el === document.activeElement), 'refresh returns focus to the matching message row');

  await star.focus();
  // Recreate the measured host inset for the desktop Mail module only.
  await page.locator('#app').evaluate(el => Object.assign(el.style, {position:'absolute', inset:'6px 6px 6px 180px', height:'auto'}));
  for (const [width, folder, list] of [[1000,200,270], [1400,240,340], [1788,240,340]]) {
    await page.setViewportSize({width, height:653});
    const panes = await page.locator('.dm-layout').evaluate(grid => Object.fromEntries(
      ['folders','list-heading','list','reader'].map(name => {
        const el = grid.querySelector('.dm-' + name);
        const {x,y,width,height} = el.getBoundingClientRect();
        return [name, {x,y,width,height, overflow:el.scrollWidth > el.clientWidth + 1}];
      })
    ));
    assert.deepEqual([panes.folders.x, panes.folders.width], [180, folder]);
    assert.deepEqual([panes.list.x, panes.list.width], [180 + folder, list]);
    assert.deepEqual([panes.reader.x, panes.reader.width], [180 + folder + list, width - 186 - folder - list]);
    assert.equal(panes['list-heading'].y + panes['list-heading'].height, panes.list.y);
    assert.equal(panes.folders.y, panes.reader.y);
    assert.ok(Object.values(panes).every(pane => !pane.overflow), `horizontal overflow at ${width}px`);
    assert.equal(await row.getAttribute('aria-current'), 'true');
    assert.ok(await star.evaluate(el => el === document.activeElement), `reader action focus at ${width}px`);
  }

  await page.locator('#app').evaluate(el => { el.style.inset = '0'; });
  await page.setViewportSize({width:390, height:653});
  await back.waitFor();
  assert.ok(await star.evaluate(el => el === document.activeElement), 'the focused reader action survives the narrow transition');
  assert.ok(await reader.evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight > el.clientHeight));
  await back.press('Enter');
  assert.equal(await reader.isVisible(), false);
  assert.equal(await row.getAttribute('aria-current'), 'true');
  assert.ok(await row.evaluate(el => el === document.activeElement), 'Back to list returns focus to the selected row');
  assert.ok(await page.locator('.dm-list').evaluate(el => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight > el.clientHeight));
  assert.ok(await page.locator('.dm-list-heading').evaluate(toolbar => {
    const bounds = toolbar.getBoundingClientRect();
    return [...toolbar.querySelectorAll('input, select, button')].every(control => {
      const rect = control.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.left >= bounds.left && rect.right <= bounds.right &&
        rect.top >= bounds.top && rect.bottom <= bounds.bottom;
    });
  }), 'search and both filter controls fit the narrow toolbar');
  await row.press('Enter');
  await reader.getByRole('heading', {name:'Synthetic message 3', exact:true}).waitFor();
  assert.ok(await reader.evaluate(el => el === document.activeElement), 'keyboard opening focuses the visible narrow reader');
  await page.evaluate(() => window.__mailModule.refresh());
  await page.setViewportSize({width:1000, height:653});
  assert.equal(await row.getAttribute('aria-current'), 'true');
  assert.ok(await reader.evaluate(el => el === document.activeElement), 'expanding preserves focus and the selected message');
});
console.log('PASS MAIL-G01 pane widths, local scroll, viewport changes, selection and keyboard focus');

await withModuleBrowser({actor, route:mailboxRoute}, async (page, base) => {
  await page.addInitScript(() => {
    window.__senderRequests = 0;
    const fetchOriginal = window.fetch.bind(window);
    window.fetch = (url, options) => {
      if (url.endsWith('/senders')) window.__senderRequests++;
      return fetchOriginal(url, options);
    };
  });
  await page.goto(base + '?reference');
  await page.locator('.dm-row').first().waitFor();
  const compose = page.getByRole('button', {name:'Compose', exact:true});
  const editor = page.locator('.dm-native-compose[open]');
  const gate = Promise.withResolvers();
  senderGate = gate;
  try {
    await compose.dblclick();
    assert.equal(await page.evaluate(() => window.__senderRequests), 1, 'two activations start one editor request');
  } finally {
    senderGate = undefined;
    gate.resolve();
  }
  await editor.waitFor();
  assert.equal(await editor.count(), 1);
  await page.keyboard.press('Escape');
  await editor.waitFor({state:'hidden'});
  assert.equal(draftWrites, 0);

  await compose.click();
  await editor.waitFor();
  const to = editor.getByLabel('To', {exact:true});
  const subject = editor.getByLabel('Subject', {exact:true});
  const preview = editor.getByRole('region', {name:'Draft preview'});
  await to.fill('first@example.test; FIRST@example.test');
  await editor.getByRole('button', {name:'Preview', exact:true}).click();
  assert.match(await editor.getByRole('alert').innerText(), /Check the draft and mailbox permissions/);
  assert.equal(await preview.isVisible(), false);
  assert.equal(draftWrites, 0);

  await to.fill('first@example.test; second@example.test');
  await editor.getByLabel('Cc', {exact:true}).fill('copy@example.test');
  await editor.getByLabel('Bcc', {exact:true}).fill('hidden@example.test');
  await subject.fill('Saved synthetic draft');
  await editor.getByLabel('Message', {exact:true}).fill('Synthetic draft body');
  await editor.getByLabel('Add files', {exact:true}).setInputFiles({
    name:'fixture.txt', mimeType:'text/plain', buffer:Buffer.from('fixture file')
  });
  await editor.getByText('fixture.txt', {exact:true}).waitFor();
  await editor.getByRole('button', {name:'Preview', exact:true}).click();
  await preview.getByText('To: first@example.test, second@example.test', {exact:true}).waitFor();
  await preview.getByText('Bcc: hidden@example.test', {exact:true}).waitFor();
  await preview.getByText('fixture.txt', {exact:true}).waitFor();
  await preview.getByRole('button', {name:'Back to draft', exact:true}).click();
  await editor.getByRole('button', {name:'Save draft', exact:true}).click();
  await editor.waitFor({state:'hidden'});
  assert.equal(draftWrites, 1);

  const saved = page.locator('.dm-row[data-message-id="fixture-draft"]');
  await saved.click();
  await editor.waitFor();
  await to.fill('unsaved@example.test');
  await subject.fill('Unsaved change');
  await editor.getByRole('checkbox', {name:/fixture\.txt/}).uncheck();
  await editor.getByRole('button', {name:'Cancel', exact:true}).click();
  await editor.waitFor({state:'hidden'});
  await saved.click();
  await editor.waitFor();
  assert.equal(await to.inputValue(), 'first@example.test, second@example.test');
  assert.equal(await subject.inputValue(), 'Saved synthetic draft');
  assert.ok(await editor.getByRole('checkbox', {name:/fixture\.txt/}).isChecked());
  assert.equal(draftWrites, 1);
});
assert.deepEqual(unexpected, []);
console.log('PASS MAIL-G02 single delayed composer, recipient validation, file preview, save, cancel and reopen');

const card = {
  kind:'mail_share', chatMessageId:'fixture-card', targetId:'fixture-target',
  subject:'Synthetic shared subject', sender:account.address, preview:'Synthetic shared preview', receivedAt
};
const shared = {...card, bodyText:'Synthetic body available only to the shared reader'};
let allowed = true;
let sharedGate;
const accessed = [];
await withModuleBrowser({actor, route:async ({method, url}) => {
  assert.equal(method, 'GET');
  accessed.push(url.pathname);
  if (!allowed) return reject(404);
  if (url.pathname.endsWith('/mail/chat-cards/fixture-card')) return card;
  if (url.pathname.endsWith('/mail/shares/fixture-target')) {
    if (sharedGate) {
      sharedGate.arrived.resolve();
      await sharedGate.response.promise;
    }
    return shared;
  }
  return reject(404);
}}, async (page, base) => {
  await page.goto(base + '?chat-card=fixture-card');
  const title = page.getByRole('button', {name:card.subject, exact:true});
  const viewer = page.locator('#cards dialog[open]');
  await title.click();
  await viewer.getByText(shared.bodyText, {exact:true}).waitFor();
  const close = viewer.getByRole('button', {name:'Close', exact:true});
  await close.focus();
  assert.equal(await page.evaluate(() => window.__refreshCard()), true);
  await viewer.getByText(shared.bodyText, {exact:true}).waitFor();
  assert.ok(await close.evaluate(el => el === document.activeElement), 'matching authorized projection preserves the viewer and its focus');
  await close.click();
  await viewer.waitFor({state:'hidden'});

  const gate = {arrived:Promise.withResolvers(), response:Promise.withResolvers()};
  sharedGate = gate;
  let lateResponse;
  try {
    await title.click();
    await viewer.getByText('Loading…', {exact:true}).waitFor();
    // Observe arrival at the fixture before switching permission, so the slow
    // detail response represents an authorized response already in flight.
    assert.equal(await Promise.race([gate.arrived.promise.then(() => true), delay(12000, false, {ref:false})]), true);
    allowed = false;
    assert.equal(await page.evaluate(() => window.__refreshCard()), false);
    await page.getByText('Unavailable', {exact:true}).waitFor();
    lateResponse = page.waitForResponse(response => response.url().endsWith('/mail/shares/fixture-target'));
  } finally {
    sharedGate = undefined;
    gate.response.resolve();
  }
  assert.deepEqual(await (await lateResponse).json(), shared);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.equal(await viewer.count(), 0);
  assert.equal(await title.count(), 0);
  assert.equal(await page.getByText(card.preview, {exact:true}).count(), 0);
  assert.equal(await page.getByText(shared.bodyText, {exact:true}).count(), 0);
});
assert.deepEqual(accessed, [
  '/api/phase2/v1/mail/chat-cards/fixture-card', '/api/phase2/v1/mail/shares/fixture-target',
  '/api/phase2/v1/mail/chat-cards/fixture-card', '/api/phase2/v1/mail/shares/fixture-target',
  '/api/phase2/v1/mail/chat-cards/fixture-card'
]);
console.log('PASS MAIL-G03 scoped reader, unchanged revalidation and revoked projection with delayed detail');
