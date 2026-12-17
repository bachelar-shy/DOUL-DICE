// Run with full Chromium, not headless shell. No CSP override or external viewer.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';
import {createDice} from '../services/server.mjs';

const app = createDice({database: ':memory:'});
let browser;
try {
  const base = await app.start();
  browser = await chromium.launch({channel: 'chromium'});
  const page = await browser.newPage({locale: 'en-US', viewport: {width: 1440, height: 900}});
  page.setDefaultTimeout(10000);
  await page.setContent('<h1>Messenger synthetic PDF</h1>');
  const pdf = await page.pdf();
  const png = await page.screenshot({clip: {x: 0, y: 0, width: 100, height: 60}});
  const errors = [], downloads = [], pdfRequests = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('download', file => downloads.push(file));
  page.on('request', req => {
    const url = new URL(req.url());
    if (url.pathname.endsWith('/attachment') && url.searchParams.get('part') === '1')
      pdfRequests.push(url);
  });
  await page.goto(base);
  await page.locator('[data-user=minh]').click();
  await page.waitForFunction(() => !entryPending && room === 'general');
  await page.locator('#file-input').setInputFiles([
    {name: 'first.txt', mimeType: 'text/plain', buffer: Buffer.from('Preview unchanged')},
    {name: 'second.pdf', mimeType: 'application/pdf', buffer: pdf},
    {name: 'third.png', mimeType: 'image/png', buffer: png},
    {name: 'fourth.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not a PDF')}
  ]);
  await page.locator('#attachment-name').getByText('third.png', {exact: true}).waitFor();
  await page.locator('#send').click();
  const filename = name => page.locator('.message .file-name').filter({hasText: name});
  const pdfButton = filename('second.pdf');
  await pdfButton.click();
  const dialog = page.locator('#file-information-dialog');
  await page.waitForFunction(() => document.querySelector('#file-information-body')?.dataset.pdfPainted === 'true');
  const rendered = await page.locator('#file-information-body canvas.pdf-preview-page').first().evaluate(canvas => {
    const ctx = canvas.getContext('2d');
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    return {width: canvas.width, height: canvas.height, ink: pixels.some((v, i) => i % 4 !== 3 && v < 235)};
  });
  assert.ok(rendered.width > 100 && rendered.height > 100 && rendered.ink, JSON.stringify(rendered));
  assert.deepEqual(pdfRequests.map(url => url.search), ['?part=1']);
  assert.equal(downloads.length, 0);
  await page.keyboard.press('Escape');
  await dialog.waitFor({state: 'hidden'});
  await page.waitForFunction(() => !document.querySelector('#file-information-body canvas'));
  assert.ok(await pdfButton.evaluate(el => el === document.activeElement));
  assert.deepEqual(errors, []);
  const unauthorized = await page.request.get(pdfRequests[0].href);
  assert.equal(unauthorized.status(), 401);
  await pdfButton.click();
  await page.waitForFunction(() => document.querySelector('#file-information-body')?.dataset.pdfPainted === 'true');
  const download = page.waitForEvent('download');
  await dialog.locator('#file-information-download').click();
  assert.deepEqual(await readFile(await (await download).path()), pdf);
  assert.equal(downloads.length, 1);
  await dialog.locator('#file-information-close').click();
  await filename('first.txt').click();
  await page.locator('#text-preview-body').getByText('Preview unchanged', {exact: true}).waitFor();
  await page.locator('#text-preview-close').click();
  await filename('third.png').click();
  await page.locator('#image-dialog #viewer-image').waitFor();
  assert.equal(await page.locator('#viewer-image').evaluate(img => img.naturalWidth), 100);
  await page.locator('#viewer-close').click();
  await filename('fourth.pdf').click();
  await page.locator('#file-information-body').getByText('PDF preview is unavailable. Download the file to view it.', {exact: true}).waitFor();
  await page.locator('#file-information-close').click();
  assert.deepEqual(errors, []);
  console.log('PASS actual PDF canvas render, Escape and focus, authenticated denial, explicit download, image and text');
} finally {
  await browser?.close();
  await app.close();
}
