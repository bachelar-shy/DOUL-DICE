import assert from 'node:assert/strict';
import {withModuleBrowser} from './browser-mail-fixture.mjs';

const actor = 'mail-rea-reader-fixture';
const account = {id:'fixture-mailbox', address:'recipient@example.test'};
const accountPath = '/mail/accounts/' + account.id;
const message = {
  id:'fixture-assistant-message', mailboxId:account.id, threadId:'fixture-thread', folder:'inbox',
  subject:'Fixture integrated assistant email', bodyText:'Fixture assistant private content',
  sender:'fixture@example.test', recipients:[{kind:'to', address:'fixture@example.test'}],
  receivedAt:'2026-12-12T10:00:00Z', sourceVersion:1, revision:2, isRead:true, isStarred:false
};
const messagePath = '/mail/messages/' + message.id;
let canRead = true;
const calls = [];
const unexpected = [];

async function route({method, url}) {
  const path = url.pathname.replace(/^\/api\/phase2\/v1/, '');
  calls.push([method, path]);
  if (method === 'GET') {
    switch (path) {
      case '/mail/accounts': return {mailboxes:[account]};
      case accountPath + '/personal/label': return {entries:[]};
      case accountPath + '/folders': return {folders:[]};
      case accountPath + '/smart-inbox': return {enabled:false};
      case accountPath + '/messages': return {messages:[{...message, preview:'Fixture assistant private content'}]};
      case accountPath + '/senders': return {senders:[{id:'fixture-sender', address:account.address}]};
      case '/mail/threads/fixture-thread': return {messages:[message]};
      case messagePath:
        if (!canRead) throw Object.assign(new Error('Fixture access revoked'), {status:404});
        return message;
    }
  }
  unexpected.push([method, path]);
  throw new Error('Unexpected fixture request');
}

const labels = [
  'Mark unread', 'Star', 'Move mail', 'View conversation', 'Share to chat', 'Project links',
  'Labels', 'Move to folder', 'Reply', 'Reply all', 'Forward'
];
const expected = [
  {width:1788, folder:[180,6,240,641], list:[420,52,340,595], reader:[760,6,1022,641], first:[776,22,26,27]},
  {width:1400, folder:[180,6,240,641], list:[420,52,340,595], reader:[760,6,634,641], first:[776,22,26,27]},
  {width:1000, folder:[180,6,200,641], list:[380,52,270,595], reader:[650,6,344,641], first:[666,22,26,27]}
];

async function assertFocused(control, description) {
  assert.ok(await control.evaluate(el => el === document.activeElement), description);
}

await withModuleBrowser({actor, route}, async (page, base) => {
  await page.setViewportSize({width:1788, height:653});
  await page.goto(base + '?reference&projects');
  // Use the native host's pane starts and insets for the Mail-only test mount.
  await page.locator('#app').evaluate(el => Object.assign(el.style, {
    position:'absolute', inset:'6px 6px 6px 180px', height:'auto'
  }));
  const reader = page.locator('.dm-reader');
  const row = page.getByRole('button', {name:new RegExp(message.subject)});
  await row.press('Enter');
  await reader.getByRole('heading', {name:message.subject, exact:true}).waitFor();
  await page.evaluate(() => window.__mailModule.refresh());

  const toolbar = reader.getByRole('group', {name:'Mail actions', exact:true});
  const move = toolbar.locator('summary[aria-label="Move mail"]');
  const reply = toolbar.getByRole('button', {name:'Reply', exact:true});
  const conversation = toolbar.getByRole('button', {name:'View conversation', exact:true});
  const unread = toolbar.getByRole('button', {name:'Mark unread', exact:true});
  const star = toolbar.getByRole('button', {name:'Star', exact:true});
  await unread.focus();
  const measurements = [];
  for (const {width, folder, list, reader:pane, first} of expected) {
    await page.setViewportSize({width, height:653});
    const at = `${width} × 653`;
    const box = await page.locator('.dm-layout').evaluate(grid => {
      const frame = el => {
        const {x,y,width,height} = el.getBoundingClientRect();
        return [x,y,width,height];
      };
      const reader = grid.querySelector('.dm-reader');
      const toolbar = reader.querySelector('.dm-reader-actions');
      const subject = reader.querySelector('h2');
      return {
        folder:frame(grid.querySelector('.dm-folders')), list:frame(grid.querySelector('.dm-list')),
        reader:frame(reader), toolbar:frame(toolbar), subject:frame(subject),
        envelope:frame(reader.querySelector('.dm-mail-meta')), body:frame(reader.querySelector('.dm-body')),
        beforeSubject:!!(toolbar.compareDocumentPosition(subject) & Node.DOCUMENT_POSITION_FOLLOWING),
        actions:[...toolbar.querySelectorAll('.dm-reader-icon')].map(el => ({
          label:el.getAttribute('aria-label'), frame:frame(el)
        })),
        scrollTop:reader.scrollTop, readerOverflow:reader.scrollWidth > reader.clientWidth,
        documentOverflow:document.documentElement.scrollWidth > innerWidth
      };
    });
    assert.deepEqual([box.folder,box.list,box.reader], [folder,list,pane], `pane frames at ${at}`);
    assert.deepEqual(box.toolbar, [pane[0],6,pane[2],60], `top toolbar frame at ${at}`);
    assert.deepEqual(box.actions[0].frame, first, `Mark unread frame at ${at}`);
    assert.deepEqual(box.actions.map(action => action.label), labels, `visible action labels at ${at}`);
    for (const {label,frame:[x,y,w,h]} of box.actions) {
      assert.deepEqual([y,w,h], [22,26,27], `${label} row and footprint at ${at}`);
      assert.ok(x >= pane[0] && x + w <= pane[0] + pane[2], `${label} fits in reader at ${at}`);
    }
    assert.ok(box.beforeSubject && box.subject[1] === 82 && box.subject[1] < box.envelope[1] && box.envelope[1] < box.body[1],
      `toolbar, subject heading, envelope and body order at ${at}`);
    assert.equal(box.scrollTop, 0, `reader initial scroll at ${at}`);
    assert.ok(!box.readerOverflow && !box.documentOverflow, `no horizontal overflow at ${at}`);
    assert.equal(await row.getAttribute('aria-current'), 'true');
    await assertFocused(unread, `Mark unread keeps focus on resize to ${at}`);

    await page.keyboard.press('Tab');
    await assertFocused(star, `Tab reaches Star at ${at}`);
    await page.keyboard.press('Tab');
    await assertFocused(move, `Tab reaches Move mail at ${at}`);
    await page.keyboard.press('Enter');
    const archive = toolbar.getByRole('button', {name:'Archive', exact:true});
    await archive.waitFor();
    await page.keyboard.press('Tab');
    await assertFocused(archive, `open Move mail reaches Archive at ${at}`);
    await page.keyboard.press('Escape');
    await archive.waitFor({state:'hidden'});
    await assertFocused(move, `Escape returns focus to Move mail at ${at}`);
    await page.keyboard.press('Tab');
    await assertFocused(conversation, `closed menu leaves tab order at ${at}`);
    await page.keyboard.press('Enter');
    const threadDialog = page.getByRole('dialog').filter({has:page.getByRole('heading', {name:'View conversation', exact:true})});
    await threadDialog.getByRole('button', {name:new RegExp(message.subject)}).waitFor();
    await threadDialog.getByRole('button', {name:'Close', exact:true}).press('Enter');
    await threadDialog.waitFor({state:'hidden'});
    await assertFocused(conversation, `closing View conversation returns focus to its action at ${at}`);

    await reply.press('Enter');
    const senderDialog = page.getByRole('dialog').filter({has:page.getByRole('heading', {name:'Reply', exact:true})});
    await senderDialog.getByRole('combobox', {name:'Choose sender', exact:true}).waitFor();
    await senderDialog.getByRole('button', {name:'Cancel', exact:true}).press('Enter');
    await senderDialog.waitFor({state:'hidden'});
    await assertFocused(reply, `cancelling Reply returns focus to the invoking action at ${at}`);
    measurements.push({width, ...box});
    await unread.focus();
  }
  console.log('PASS MAIL-REA-READER-02 mounted desktop geometry and keyboard interaction', JSON.stringify(measurements));

  message.bodyText = 'Synthetic scrollable body line.\n'.repeat(100);
  message.attachments = [{id:'fixture-attachment', name:'reader-fixture.txt', size:100, scanState:'clean'}];
  await page.evaluate(() => window.__mailModule.refresh());
  const attachment = reader.getByRole('heading', {name:'Attachments', exact:true});
  await attachment.waitFor();
  assert.ok(await reader.evaluate(el => {
    el.scrollTop = el.scrollHeight;
    const box = el.getBoundingClientRect();
    const attachment = el.querySelector('.dm-attachments');
    return el.scrollTop > 0 && el.scrollWidth === el.clientWidth && window.scrollY === 0 &&
      attachment.getBoundingClientRect().bottom <= box.bottom;
  }), 'reader scroll reaches the bottom attachment without scrolling the document');
  await page.evaluate(() => window.__mailModule.applyPreferences({attachmentPlacement:'above'}));
  assert.ok(await reader.evaluate(el => !!(el.querySelector('.dm-attachments').compareDocumentPosition(el.querySelector('.dm-body')) &
    Node.DOCUMENT_POSITION_FOLLOWING)), 'attachment placement preference moves the attachment above the body');

  await page.locator('#app').evaluate(el => { el.style.inset = '0'; });
  await page.setViewportSize({width:390, height:653});
  const back = reader.getByRole('button', {name:'Back to list', exact:true});
  await back.waitFor();
  assert.ok(await reader.evaluate(el => el.querySelector('.dm-mail-meta').getBoundingClientRect().bottom <=
    el.querySelector('.dm-reader-actions').getBoundingClientRect().top), 'phone envelope remains above its actions');
  await back.press('Enter');
  await assertFocused(row, 'Back to list restores focus to the selected message');
  await row.press('Enter');
  await toolbar.waitFor();
  await assertFocused(reader, 'keyboard opening focuses the phone reader');

  canRead = false;
  await page.evaluate(() => window.__mailModule.refresh());
  assert.equal(await toolbar.count(), 0);
  assert.equal(await attachment.count(), 0);
  assert.equal(await reader.textContent(), 'Unavailable');
  assert.equal(calls.filter(([method,path]) => method === 'GET' && path === accountPath + '/senders').length, expected.length);
  assert.equal(calls.filter(([method,path]) => method === 'GET' && path === '/mail/threads/fixture-thread').length, expected.length);
  assert.ok(calls.every(([method]) => method === 'GET'));
  assert.deepEqual(unexpected, []);
  console.log('PASS MAIL-REA-READER-02 local reader scroll, attachment placement, phone focus and detail revocation');
});
