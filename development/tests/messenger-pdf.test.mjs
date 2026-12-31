import {EventEmitter} from 'node:events';
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {Readable} from 'node:stream';
import {randomUUID} from 'node:crypto';
import {createDice} from '../services/server.mjs';

// Exercise the actual fixture routes without binding a port.
test('Messenger PDF uses the authenticated attachment contract, including part and room checks', async t => {
  let dispatch;
  t.mock.method(http, 'createServer', handler => {
    dispatch = handler;
    return {address: () => ({port: 12345}), close: done => done()};
  });
  const app = createDice({database: ':memory:'});
  t.after(() => app.close());
  async function request(url, status, token, body) {
    const req = Object.assign(Readable.from(body ? [Buffer.from(JSON.stringify(body))] : []), {
      url, method: body ? 'POST' : 'GET',
      headers: {host: '127.0.0.1:12345', 'content-type': 'application/json',
        ...(token && {authorization: 'Bearer ' + token})}
    });
    let code, headers, bytes;
    await dispatch(req, Object.assign(new EventEmitter(), {
      writeHead(n, h) { code = n; headers = new Headers(h); },
      end(data) { bytes = Buffer.from(data); this.emit('finish'); }
    }));
    assert.equal(code, status, url);
    return headers.get('content-type').includes('application/json') ? JSON.parse(bytes) : {headers, bytes};
  }
  const home = await request('/', 200);
  const policy = home.headers.get('content-security-policy');
  assert.match(policy, /default-src 'self';/);
  assert.doesNotMatch(policy, /(?:frame|child|object)-src/);
  assert.equal((await request('/ui/v018/vendor/pdfjs-6.5.438/build/pdf.min.mjs', 200)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await request('/ui/v018/vendor/pdfjs-6.5.438/build/pdf.worker.min.mjs', 200)).headers.get('content-type'), 'text/javascript; charset=utf-8');
  await request('/ui/v018/vendor/pdfjs-6.5.438/build/missing.min.mjs', 404);
  await request('/ui/v018/vendor/pdfjs-6.5.438/../../services/server.mjs', 401);
  const login = async user => (await request('/api/dev/login', 200, null, {user})).token;
  const owner = await login('minh'), member = await login('jiwon');
  const pdf = Buffer.from('%PDF-1.7\nopaque download fixture\n%%EOF');
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2S8AAAAASUVORK5CYII=';
  async function send(room) {
    const path = '/api/rooms/' + room + '/messages';
    const {message} = await request(path, 201, owner, {client_id: randomUUID(), text: 'Files', attachments: [
      {filename: 'first.txt', data: Buffer.from('first').toString('base64')},
      {filename: 'second.pdf', data: pdf.toString('base64')},
      {filename: 'third.png', data: png}
    ]});
    return path + '/' + message.id;
  }
  const message = await send('general'), part = '/attachment?part=1';
  assert.equal((await request(message + '/text-preview?part=0', 200, member)).text, 'first');
  await request(message + '/text-preview?part=1', 415, member);
  const image = await request(message + '/attachment?preview=1&part=2', 200, member);
  assert.deepEqual(image.bytes, Buffer.from(png, 'base64'));
  assert.equal(image.headers.get('content-type'), 'image/png');
  await request(message + part, 401);
  await request(await send('private-minh') + part, 403, member);
  const {headers, bytes} = await request(message + part, 200, member);
  assert.deepEqual(bytes, pdf);
  assert.equal(headers.get('content-type'), 'application/octet-stream');
  assert.match(headers.get('content-disposition'), /^attachment;/);
  assert.equal(headers.get('cache-control'), 'no-store');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('content-security-policy'), "default-src 'none'; sandbox");
  await request(message + part + '&preview=1', 415, member);
  await request('/api/rooms/general/management', 200, owner,
    {action: 'policy', manager_invites_only: true, restrict_sharing: true});
  await request(message + part, 403, member);
  await request('/api/rooms/general/management', 200, owner,
    {action: 'policy', manager_invites_only: true, restrict_sharing: false});
  await request(message + '/recall', 200, owner, {});
  await request(message + part, 409, member);
});

// Exercise the real filename handler with small DOM doubles. Native dialog
// behavior, focus, keyboard and rendering belong to the Playwright test.
test('PC filename click keeps fallback and routes text and image to their viewers', async () => {
  const {readFile} = await import('node:fs/promises');
  const {runInNewContext} = await import('node:vm');
  const elements = new Map(), names = new Map(), calls = [];
  function element() {
    return {
      dataset: {}, classList: {toggle() {}}, children: [],
      addEventListener() {}, toggleAttribute() {}, setAttribute() {},
      append(...nodes) { this.children.push(...nodes); },
      replaceChildren() { this.children = []; },
      showModal() { this.open = true; }, close() { this.open = false; }
    };
  }
  function $(id) {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  }
  let available = true, restricted = false;
  const ui = {
    $, document: {createElement: element}, AbortController, t: value => value,
    room: 'general', generation: 1, token: 'synthetic', messagePath: () => '/attachment', fetch: async () => { throw Error('fixture stops before PDF import'); },
    textNode(tag, cls, textContent) {
      const node = {...element(), textContent};
      if (cls === 'file-name') names.set(textContent, node);
      return node;
    },
    availableItem: () => available, sharingRestricted: () => restricted,
    iconButton() {}, addImagePreview() {},
    openImageViewer: (...args) => calls.push(['image', ...args]),
    openTextPreview: (...args) => calls.push(['text', ...args])
  };
  for (const file of ['media-ui.js', 'file-ui.js']) {
    const source = await readFile(new URL('../apps/web/v018/' + file, import.meta.url), 'utf8');
    if (file === 'media-ui.js') {
      ui.imageCandidate = runInNewContext(source + '\nimageCandidate');
    } else runInNewContext(source, ui);
  }
  ui.initFileInformation();
  const attachments = ['first.txt', 'second.pdf', 'third.png'].map((filename, part) =>
    ({filename, part, size: 100, mime: part === 2 ? 'image/png' : 'application/octet-stream'}));
  ui.renderFileCard({m: {id: 'm', attachments}, fileBox: element(), bubble: element(), surface: element()});
  const dialog = $('file-information-dialog'), body = $('file-information-body');
  const click = () => names.get('second.pdf').onclick();
  click();
  assert.ok(dialog.open);
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(body.children.at(-1).textContent, 'PDF preview is unavailable. Download the file to view it.');
  assert.equal($('file-information-download').disabled, false);
  $('file-information-close').onclick();
  assert.equal(body.children.length, 0);
  restricted = true;
  click();
  assert.equal($('file-information-download').disabled, true);
  ui.closeFileInformation('m');
  available = false;
  click();
  assert.equal(dialog.open, false);
  available = true;
  names.get('first.txt').onclick();
  names.get('third.png').onclick();
  assert.deepEqual(calls, [['text', 'm', 0], ['image', 'm', 2]]);
});
