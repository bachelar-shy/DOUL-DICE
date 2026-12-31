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
      const node = {...element(), dataset:{}, textContent};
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

test('bounded preview authorization, stale text ownership, PDF byte/page races, and cleanup', async () => {
  const {readFile} = await import('node:fs/promises');
  const {runInNewContext} = await import('node:vm');
  const uuid = '12345678-1234-1234-1234-123456789abc', epoch = 'a'.repeat(32);
  const aroundData=(flags={})=>({room_id:'general',mode:'around',limit:1,membership_epoch:epoch,anchor:{id:uuid,seq:9},messages:[{id:uuid,room_id:'general',seq:9,hidden:false,recalled:false,...flags}],bounds:{count:1,oldest_seq:9,newest_seq:9},event_cursor_eligible:false,event_watermark:null});
  const elements = new Map();
  function element() {
    return {dataset:{},children:[],listeners:{},open:false,classList:{toggle(){}},addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)},replaceChildren(...xs){this.children=xs},
      append(...xs){this.children.push(...xs)},showModal(){this.open=true},close(){this.open=false},setAttribute(){},getContext(){return {}},querySelectorAll(){return this.children.filter(x=>x.tagName==='CANVAS')}};
  }
  const $ = id => { if(!elements.has(id))elements.set(id,element());return elements.get(id); };
  const deferred = () => { let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}; };
  let resident=true,hidden=new Set(),recalled=new Set(),restricted=false,generation=7,fetchCalls=0,aroundCalls=0,apiHandler;
  const visit={identity:{actorId:'actor',sessionId:'8',roomId:'general',epoch,generation}};
  const ctx={ $,document:{createElement(tag){const e=element();e.tagName=tag.toUpperCase();return e},addEventListener(){}},
    URLSearchParams,AbortController,URL,window:{},room:'general',generation,token:'token',windowVisit:visit,
    boundedEntryEnabled:()=>true,windowIdentity:()=>({actorId:'actor',sessionId:'8',roomId:'general',epoch,generation}),
    availableItem:id=>resident&&id===uuid?{m:{id}}:null,socialIndex:()=>({hidden,recalled}),sharingRestricted:()=>restricted,
    messagePath:(id,action,r)=>`/api/rooms/${r}/messages/${id}/${action}`,api:(...args)=>apiHandler(...args),
    fetch:async()=>{fetchCalls++;return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>new ArrayBuffer(16)}},
    textNode:(tag,cls,textContent)=>({tagName:tag.toUpperCase(),dataset:{},className:cls,textContent}),t:x=>x,
    filePresentation:()=>['PDF','pdf'],fileSize:x=>String(x),iconButton(){},addImagePreview(){},
    renderFileCard(){},renderActionControls(){},renderFlag(){},renderTranslation(){},openImageViewer(){},openTextPreview(){},
    clearTimeout, setTimeout, notify(){},
  };
  const textSrc=await readFile(new URL('../apps/web/v018/text-preview-ui.js',import.meta.url),'utf8');
  const fileSrc=await readFile(new URL('../apps/web/v018/file-ui.js',import.meta.url),'utf8');
  ctx.pdfjsFixture=Promise.resolve({});
  runInNewContext(textSrc+'\n'+fileSrc.replace("await import('/ui/v018/vendor/pdfjs-6.5.438/build/pdf.min.mjs')",'await pdfjsFixture')+'\n;globalThis.previewTest={openTextPreview,closeTextPreview,openFileInformation,closeFileInformation,clearPdfPreview,initTextPreviewUI,initFileInformation,seedPdf(task,bytes,render){filePdfTask=task;filePdfBytes=bytes;filePdfRenderTask=render},pdfBytes(){return filePdfBytes},validPreviewAround};',ctx);
  const ui=ctx.previewTest;
  apiHandler=async path=>{
    if(path.includes('/text-preview?')){resident=false;return {filename:'note.txt',text:'authorized body'}}
    if(path.includes('/messages/window?')){aroundCalls++;return aroundData()}
    throw Error('unexpected '+path);
  };
  await ui.openTextPreview(uuid,0);
  assert.equal($('text-preview-body').textContent,'authorized body');assert.equal(aroundCalls,1);
  for(const mutate of [d=>d.room_id='other',d=>d.anchor.seq++,d=>d.messages.push({...d.messages[0]}),d=>{d.event_cursor_eligible=true;d.event_watermark=10}]){const malformed=aroundData();mutate(malformed);assert.equal(ui.validPreviewAround(malformed,uuid,visit),false)}

  const olderText=deferred(),olderStartedGate=deferred();let textRequestCount=0;
  resident=true;apiHandler=path=>{if(path.includes('/text-preview?')){textRequestCount++;if(textRequestCount===1){resident=false;olderStartedGate.resolve();return olderText.promise}return Promise.resolve({filename:'note.txt',text:'new owner body'})}if(path.includes('/messages/window?'))return aroundData();throw Error('unexpected')};
  const olderPending=ui.openTextPreview(uuid,0);await olderStartedGate.promise;resident=true;await ui.openTextPreview(uuid,0);olderText.resolve({filename:'note.txt',text:'stale owner body'});await olderPending;
  assert.equal($('text-preview-body').textContent,'new owner body');

  for (const flag of ['hidden','recalled']) {
    resident=true;hidden=new Set();recalled=new Set();const around=deferred();let aroundStarted;
    const startedAround=new Promise(resolve=>aroundStarted=resolve);
    apiHandler=path=>{if(path.includes('/text-preview?')){resident=false;return Promise.resolve({filename:'note.txt',text:'must not publish'})}if(path.includes('/messages/window?')){aroundStarted();return around.promise}throw Error('unexpected '+path)};
    const checking=ui.openTextPreview(uuid,0);await startedAround;
    if(flag==='hidden')hidden=new Set([uuid]);else recalled=new Set([uuid]);
    around.resolve(aroundData());await checking;
    assert.equal($('text-preview-body').textContent,'');assert.equal($('text-preview-dialog').open,false);
  }
  resident=true;hidden=new Set();recalled=new Set();
  apiHandler=path=>path.includes('/text-preview?')?(resident=false,Promise.resolve({filename:'note.txt',text:'revoked'})):Promise.reject(Object.assign(Error('denied'),{status:403}));
  await ui.openTextPreview(uuid,0);assert.equal($('text-preview-body').textContent,'');

  // A social restriction accepted while the second source check is pending
  // invalidates the outstanding text request before it can publish.
  const delayed=deferred();let textStarted;
  const started=new Promise(resolve=>textStarted=resolve);
  resident=true;apiHandler=async path=>{if(path.includes('/text-preview?')){textStarted();return delayed.promise}if(path.includes('/messages/window?'))return aroundData();throw Error('unexpected')};
  const pending=ui.openTextPreview(uuid,0);await started;resident=false;hidden=new Set([uuid]);ui.closeTextPreview(uuid);delayed.resolve({filename:'note.txt',text:'must stay cleared'});await pending;
  assert.equal($('text-preview-body').textContent,'');assert.equal($('text-preview-dialog').open,false);

  const socialSrc=await readFile(new URL('../apps/web/v018/social.js',import.meta.url),'utf8');let textClosed=0,pdfClosed=0;
  const socialCtx={rendered:new Map(),socialView:{hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]},
    closeTextPreview:id=>{if(id===uuid)textClosed++},closeFileInformation:id=>{if(id===uuid)pdfClosed++},updatePinUI(){},updateFlags(){},
    $:()=>({open:false}),document:{},room:'general',generation:1};
  runInNewContext(socialSrc+'\n;globalThis.acceptSocial=applySocialView;',socialCtx);
  socialCtx.acceptSocial({hidden:[uuid],recalled:[uuid],reactions:[],mentions:[],threads:[],pins:[],flags:[]});
  assert.equal(textClosed,1);assert.equal(pdfClosed,1);

  // Login generation changes fence a late response after logout.
  hidden=new Set();generation++;resident=true;ctx.generation=generation;visit.identity.generation=generation;
  const logoutWait=deferred();apiHandler=path=>path.includes('/text-preview?')?logoutWait.promise:Promise.resolve({});
  const logoutPending=ui.openTextPreview(uuid,0);generation++;ctx.generation=generation;ui.closeTextPreview();logoutWait.resolve({filename:'note.txt',text:'late logout body'});await logoutPending;
  assert.equal($('text-preview-body').textContent,'');

  // Sharing restriction blocks PDF bytes before an attachment request.
  resident=true;restricted=true;fetchCalls=0;
  ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'scan.pdf',part:0,size:16},true);
  await new Promise(resolve=>setTimeout(resolve,0));assert.equal(fetchCalls,0);
  ui.closeFileInformation(uuid);restricted=false;

  // Closing a pending/rendered PDF destroys its task and zeroes canvases.
  const canvas=element();canvas.tagName='CANVAS';canvas.width=23;canvas.height=17;const body=$('file-information-body');body.append(canvas);
  let destroyed=0,cancelled=0;const bytes=new Uint8Array([1,2,3]);ui.seedPdf({destroy(){destroyed++}},bytes,{cancel(){cancelled++}});
  ui.clearPdfPreview();assert.equal(destroyed,1);assert.equal(cancelled,1);assert.equal(canvas.width,0);assert.equal(canvas.height,0);assert.deepEqual([...bytes],[0,0,0]);

  // Late arrayBuffer and getPage completions cannot overwrite or close a newer
  // request for the same message, and the old page cannot append a canvas.
  let resolveOldBytes,fetchIndex=0,pdfGetPageCalls=0;const oldBuffer=new Uint8Array([1]).buffer;
  const oldPage=deferred(),newPage=deferred(),pdfjsGate=deferred();ctx.pdfjsFixture=pdfjsGate.promise;
  ctx.fetch=async()=>{fetchIndex++;const index=fetchIndex;return {ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:()=>index===1?new Promise(resolve=>{resolveOldBytes=resolve}):Promise.resolve(new Uint8Array([2]).buffer)}};
  const pdfjs={GlobalWorkerOptions:{},AnnotationMode:{DISABLE:0},getDocument(){return {destroy(){},promise:Promise.resolve({numPages:1,async getPage(){return ++pdfGetPageCalls===1?oldPage.promise:newPage.promise}})}}};
  pdfjsGate.resolve(pdfjs);resident=true;restricted=false;fetchIndex=0;
  visit.identity.generation=generation;ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'old.pdf',part:0,size:1},true);
  await new Promise(resolve=>setTimeout(resolve,0));
  ui.closeFileInformation(uuid);ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'new.pdf',part:0,size:1},true);
  await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(ui.pdfBytes()[0],2);
  resolveOldBytes(oldBuffer);await new Promise(resolve=>setTimeout(resolve,0));assert.equal(ui.pdfBytes()[0],2);assert.equal(new Uint8Array(oldBuffer)[0],0);
  ui.closeFileInformation(uuid);
  fetchIndex=0;pdfGetPageCalls=0;let oldPageStarted;const oldPageGate=new Promise(resolve=>oldPageStarted=resolve);const latePage=deferred(),currentPage=deferred();
  oldPage.resolve(undefined);newPage.resolve(undefined);
  const pagePdfjs={GlobalWorkerOptions:{},AnnotationMode:{DISABLE:0},getDocument(){return {destroy(){},promise:Promise.resolve({numPages:1,async getPage(){const call=++pdfGetPageCalls;if(call===1){oldPageStarted();return latePage.promise}return currentPage.promise}})}}};
  ctx.pdfjsFixture=Promise.resolve(pagePdfjs);ctx.fetch=async()=>({ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>new Uint8Array([3]).buffer});
  ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'late.pdf',part:0,size:1},true);await oldPageGate;
  ui.closeFileInformation(uuid);ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'current.pdf',part:0,size:1},true);await new Promise(resolve=>setTimeout(resolve,0));
  const lateCanvasPage={getViewport:()=>({width:10,height:10}),render(){throw Error('stale page must not render')}};
  latePage.resolve(lateCanvasPage);await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal($('file-information-dialog').open,true);assert.equal($('file-information-body').querySelectorAll('canvas').length,0);
  ui.closeFileInformation(uuid);

  // A queued native close event from the old instance cannot clear the
  // replacement dialog or cancel its active render.
  ui.initTextPreviewUI();ui.initFileInformation();resident=true;apiHandler=async path=>path.includes('/text-preview?')?{filename:'note.txt',text:'replacement text'}:aroundData();
  await ui.openTextPreview(uuid,0);ui.closeTextPreview(uuid);await ui.openTextPreview(uuid,0);
  $('text-preview-dialog').listeners.close.at(-1)();assert.equal($('text-preview-dialog').open,true);assert.equal($('text-preview-body').textContent,'replacement text');
  ui.closeTextPreview(uuid);
  const renderGate=deferred();let renderStarted,renderCancelled=0;const startedRender=new Promise(resolve=>renderStarted=resolve);
  ctx.fetch=async()=>({ok:true,headers:{get:()=> 'application/octet-stream'},arrayBuffer:async()=>new Uint8Array([4]).buffer});
  ctx.pdfjsFixture=Promise.resolve({GlobalWorkerOptions:{},AnnotationMode:{DISABLE:0},getDocument(){return {destroy(){},promise:Promise.resolve({numPages:1,async getPage(){return {getViewport:()=>({width:10,height:10}),render(){renderStarted();return {promise:renderGate.promise,cancel(){renderCancelled++}}}}}})}}});
  ui.openFileInformation({m:{id:uuid},fileBox:element()},{filename:'replacement.pdf',part:0,size:1},true);await startedRender;
  $('file-information-dialog').listeners.close.at(-1)();assert.equal($('file-information-dialog').open,true);assert.equal(renderCancelled,0);assert.equal($('file-information-body').querySelectorAll('canvas').length,1);
  renderGate.resolve();await new Promise(resolve=>setTimeout(resolve,0));assert.equal($('file-information-body').dataset.pdfPainted,'true');ui.closeFileInformation(uuid);
});
