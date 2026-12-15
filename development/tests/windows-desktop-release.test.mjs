import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, webcrypto} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runInNewContext} from 'node:vm';
import {releaseBytes} from '../services/desktop-release.mjs';
import {fixture} from './windows-release-client/fixture.mjs';

const source = name => readFileSync(new URL('../apps/desktop/windows/' + name, import.meta.url), 'utf8');
const session = 'a'.repeat(64);
const sessionKey = 'dice.web.session.v1';
const savedKey = 'dice.desktop.web.session.v1';
const approved = 'https://dice.example.test';

function renderer({profile = new Map(), tab = new Map(), origin = approved, main = true, fetch} = {}) {
  class Storage {
    constructor(rows) { this.rows = rows; }
    getItem(key) { return this.rows.get(key) ?? null; }
    setItem(key, value) { this.rows.set(key, String(value)); }
    removeItem(key) { this.rows.delete(key); }
    clear() { this.rows.clear(); }
  }
  const messages = [];
  const window = {
    chrome: {webview: {postMessage: value => messages.push(value)}},
    addEventListener() {}
  };
  window.top = window;
  const context = {Storage, window, fetch, URLSearchParams, AbortController, btoa,
    location: {origin, pathname: '/'}, sessionStorage: new Storage(tab), localStorage: new Storage(profile),
    token: session, person: {id: 'fixture-user'}};
  runInNewContext(source('ReleaseBrowser.js').replaceAll('__DICE_ORIGIN__', JSON.stringify(approved))
    .replaceAll('__DICE_MAIN__', String(main)), context);
  return {window, messages, context};
}

test('Windows wrapper keeps normal web session inside its same-origin profile and clears it on logout', () => {
  const profile = new Map();
  const first = renderer({profile});
  assert.equal(first.context.sessionStorage.getItem(sessionKey), null);
  first.context.sessionStorage.setItem(sessionKey, session);
  first.context.sessionStorage.setItem('other-key', 'not-persisted');
  assert.deepEqual([...profile.keys()], [savedKey]);
  const restart = renderer({profile});
  assert.equal(restart.context.sessionStorage.getItem(sessionKey), session);
  assert.equal(restart.context.sessionStorage.getItem('other-key'), null);
  const separate = renderer({profile, main: false});
  assert.equal(separate.context.sessionStorage.getItem(sessionKey), null);
  separate.context.sessionStorage.setItem(sessionKey, session);
  separate.context.sessionStorage.removeItem(sessionKey);
  assert.ok(!profile.has(savedKey));
  assert.equal(renderer({profile}).context.sessionStorage.getItem(sessionKey), null);
  assert.equal(renderer({profile, origin: 'https://unapproved.example.test'}).window.__diceNativeShell, undefined);
});

test('Windows update bridge keeps authorization in WebView and cancels reads on logout', async () => {
  const {packageBytes} = fixture();
  const requests = [];
  const {window, messages, context} = renderer({fetch: async (url, request) => {
    requests.push({url, request});
    return new Response(packageBytes, {headers: {'Content-Length': String(packageBytes.length)}});
  }});
  await window.__diceReleaseRequest({id: 'before-login', action: 'manifest', version: '0.9.10'});
  assert.equal(messages.at(-1).value.status, 401);
  assert.equal(requests.length, 0);
  context.sessionStorage.setItem(sessionKey, session);
  await window.__diceReleaseRequest({id: 'manifest', action: 'manifest', version: '0.9.10'});
  assert.equal(requests[0].url, '/api/desktop/release?platform=windows-x64&version=0.9.10');
  assert.equal(requests[0].request.redirect, 'error');
  assert.equal(requests[0].request.headers.Authorization, 'Bearer ' + session);
  await window.__diceReleaseRequest({id: 'wrong-size', action: 'package', length: 1});
  assert.equal(messages.at(-1).value.status, 0);
  await window.__diceReleaseRequest({id: 'package', action: 'package', length: packageBytes.length});
  assert.equal(requests.at(-1).url, '/api/desktop/artifact?platform=windows-x64');
  await window.__diceReleaseRequest({id: 'read', action: 'read', length: 8});
  assert.equal(Buffer.from(messages.at(-1).value.bytes, 'base64').toString(), 'fixture ');
  context.sessionStorage.removeItem(sessionKey);
  await window.__diceReleaseRequest({id: 'logout', action: 'read', length: 8});
  assert.equal(messages.at(-1).value.status, 0);
  assert.equal(requests.at(-1).request.signal.aborted, true);
  assert.equal(JSON.stringify(messages).includes(session), false);
});

test('isolated WebCrypto verifier accepts the Node signature and rejects tampering and unrelated keys', async () => {
  const {keys, manifest} = fixture();
  const verify = runInNewContext(source('ReleaseSignature.js'), {atob, Uint8Array, crypto: webcrypto});
  const key = keys.publicKey.export({type: 'spki', format: 'der'}).toString('base64');
  const document = {key, bytes: releaseBytes(manifest).toString('base64'),
    signature: Buffer.from(manifest.signature, 'base64url').toString('base64')};
  assert.equal(await verify(document), true);
  assert.equal(await verify({...document, bytes: releaseBytes({...manifest, sequence: 11}).toString('base64')}), false);
  const wrong = generateKeyPairSync('ed25519').publicKey.export({type: 'spki', format: 'der'}).toString('base64');
  assert.equal(await verify({...document, key: wrong}), false);
});

test('Windows work guard defers exit and reload for active work', () => {
  const check = ({exit = false, dirty = false, dialog = false, block = false, thread = '', draft = ''} = {}) => {
    const document = {readyState: 'complete', querySelectorAll(selector) {
      if (selector.includes('dialog')) return dialog ? [{getClientRects: () => [1]}] : [];
      return dirty ? [{getClientRects: () => [1], value: 'typing'}] : [];
    }};
    const guard = runInNewContext(source('WorkGuard.js'), {
      document, window: {dispatchEvent: () => !block}, Event,
      threadDrafts: new Map([['thread', thread]]), drafts: new Map([['room', {text: draft}]])
    });
    return guard(exit);
  };
  assert.equal(check({exit: true}), true);
  assert.equal(check({dialog: true}), false);
  assert.equal(check({dirty: true}), false);
  assert.equal(check({block: true}), false);
  assert.equal(check({thread: 'unsent'}), false);
  assert.equal(check({draft: 'stored', exit: true}), false);
  assert.equal(check({draft: 'stored'}), true);
});

const refreshAttempt = 'dice.desktop.web.refresh-attempt.v1';
const pilot = version => ({
  version, mode: 'pilot', backend: 'postgres-password-pilot', password_login: true, profile_directory: true
});

function refreshPage({loaded = pilot('0.9.10'), remote = pilot('0.9.11'), tab = new Map([[sessionKey, session]]), documentBuild=null} = {}) {
  const state = {
    now: 0, reloads: 0, remote, profile: {profile: {id: 'fixture-user'}},
    infoStatus: 200, profileStatus: 200, dialog: false, busy: false, view: 'messages', meeting: false, documentBuild
  };
  const requests = [];
  const listeners = new Map();
  const window = {
    dispatchEvent: () => !state.busy,
    addEventListener: (name, fn) => listeners.set(name, fn)
  };
  window.top = window;
  const document = {
    readyState: 'complete',
    getElementById(id) {
      if (id === 'app') return {dataset: {nav: state.view}, classList: {contains: () => false}};
      if (id === 'session-startup') return {classList: {contains: () => true}};
      if (id === 'text') return {};
      if (id === 'mtg-panel') return {hidden: !state.meeting};
      if (id === 'mtg-center') return {hidden: true};
    },
    querySelector(selector) {
      if (!state.documentBuild) return null;
      if(selector==='meta[name="dice-ui-generation"]')return {content:String(state.documentBuild.generation)};
      if(selector==='meta[name="dice-ui-build"]')return {content:state.documentBuild.build};
      if(selector==='meta[name="dice-ui-version"]'&&state.documentBuild.version!==undefined)return {content:state.documentBuild.version};
      return null;
    },
    querySelectorAll: selector => state.dialog && selector.startsWith('dialog') ? [{getClientRects: () => [1]}] : []
  };
  const context = {
    window, document, navigator: {onLine: true}, performance: {now: () => state.now},
    location: {href: approved + '/', reload: () => state.reloads++}, Map, Event, URL, AbortSignal, TextDecoder,
    sessionStorage: {
      getItem: key => tab.get(key) ?? null,
      setItem: (key, value) => tab.set(key, value)
    },
    fetch: async (url, options) => {
      requests.push({url: url.href, options});
      const info = url.pathname === '/api/info';
      if (info && state.remote instanceof Error) throw state.remote;
      const body = info ? state.remote : state.profile;
      return new Response(typeof body === 'string' ? body : JSON.stringify(body),
        {status: info ? state.infoStatus : state.profileStatus, headers: {'Content-Type': 'application/json'}});
    },
    appInfo: Promise.resolve(loaded), token: session, person: {id: 'fixture-user'},
    loginBusy: false, sending: false, threadSending: false, fileReading: false, taskBusy: false,
    forwardBusy: false, bulkBusy: false, workflowSyncBusy: false, autoRetryRunning: false, inactiveRetryRunning: false,
    draftTranslationInFlight: false, outboxReady: true, queued: {}, threadPending: new Map(),
    reply: null, threadRoot: null, scheduleEditing: null, filterEditDraft: null,
    drafts: new Map(), quoteDrafts: new Map(), fileDrafts: new Map(), threadDrafts: new Map(),
    localRoomOperations: new Map(), localThreadOperations: new Map(), synced: new Map()
  };
  runInNewContext(source('WebRefresh.js').replace('__DICE_ORIGIN__', JSON.stringify(approved))
    .replace('__DICE_WORK_GUARD__', source('WorkGuard.js')), context);
  return {state, requests, listeners, context, refresher: window.__diceWebRefresh, tab};
}

test('web refresh waits for idle and reloads only a strictly newer authenticated server build', async () => {
  const {state, requests, refresher, tab} = refreshPage({remote: pilot('0.9.10')});
  assert.equal(await refresher.check(), false);
  assert.equal(requests.length, 0);
  state.now = 120_000;
  assert.equal(await refresher.check(), false);
  state.remote = pilot('0.9.9');
  state.now += 300_000;
  assert.equal(await refresher.check(), false);
  state.remote = pilot('0.10.0');
  state.now += 299_999;
  assert.equal(await refresher.check(), false);
  assert.equal(requests.length, 2);
  state.now++;
  assert.equal(await refresher.check(), true);
  assert.deepEqual(requests.slice(-2).map(request => request.url),
    [approved + '/api/info', approved + '/api/me/profile']);
  for (const {options} of requests) {
    assert.equal(options.headers.Authorization, 'Bearer ' + session);
    assert.equal(options.cache, 'no-store');
    assert.equal(options.redirect, 'error');
    assert.equal(options.mode, 'same-origin');
  }
  assert.equal(state.reloads, 0);
  refresher.reload();
  assert.equal(state.reloads, 1);
  assert.equal(tab.get(refreshAttempt), '0.10.0');
  assert.equal(tab.get(sessionKey), session);
});

test('web refresh defers drafts, uploads, meetings, unfamiliar work and new activity before navigation', async () => {
  const {state, requests, listeners, context, refresher, tab} = refreshPage({loaded: {...pilot('0.9.10'), meetings: true}});
  state.now = 120_000;
  context.drafts.set('inactive room', {text: 'still writing'});
  assert.equal(await refresher.check(), false);
  context.drafts.clear();
  context.synced.set('inactive room', {busy: true});
  assert.equal(await refresher.check(), false);
  context.synced.clear();
  context.fileReading = true;
  assert.equal(await refresher.check(), false);
  context.fileReading = false;
  context.fileDrafts.set('inactive room', [{filename: 'fixture.txt'}]);
  assert.equal(await refresher.check(), false);
  context.fileDrafts.clear();
  state.meeting = true;
  assert.equal(await refresher.check(), false);
  state.meeting = false;
  state.view = 'mail';
  assert.equal(await refresher.check(), false);
  state.view = 'messages';
  state.dialog = true;
  assert.equal(await refresher.check(), false);
  state.dialog = false;
  state.busy = true;
  assert.equal(await refresher.check(), false);
  state.busy = false;
  delete context.threadPending;
  assert.equal(await refresher.check(), false);
  context.threadPending = new Map();
  context.location.href += '?project_start=manual';
  assert.equal(await refresher.check(), false);
  context.location.href = approved + '/';
  assert.equal(requests.length, 0);
  assert.equal(await refresher.check(), true);
  listeners.get('keydown')({isTrusted: true});
  refresher.reload();
  assert.equal(state.reloads, 0);
  assert.equal(tab.has(refreshAttempt), false);
  state.now += 300_000;
  assert.equal(await refresher.check(), true);
  refresher.reload();
  assert.equal(state.reloads, 1);
});

test('web refresh rejects malformed or untrusted metadata and leaves authorization intact', async () => {
  for (const remote of [pilot('0.9.011'), pilot('0.9.11-beta.1'), pilot('0.9.11\n'), pilot(9011),
    {...pilot('0.9.11'), mode: 'fixture'}, {...pilot('0.9.11'), backend: 'sqlite'}, '{broken',
    ' '.repeat(32769), new Error('redirect rejected')]) {
    const {state, refresher, tab, requests} = refreshPage({remote});
    state.now = 120_000;
    assert.equal(await refresher.check(), false);
    refresher.reload();
    assert.equal(state.reloads, 0);
    assert.equal(tab.get(sessionKey), session);
    assert.equal(requests.length, 1);
  }

  for (const account of [{status: 401}, {status: 200, profile: {profile: {id: 'other-account'}}}]) {
    const {state, refresher, tab} = refreshPage();
    state.now = 120_000;
    state.profileStatus = account.status;
    if (account.profile) state.profile = account.profile;
    assert.equal(await refresher.check(), false);
    refresher.reload();
    assert.equal(state.reloads, 0);
    assert.equal(tab.get(sessionKey), session);
  }

  const {state, refresher, requests} = refreshPage({loaded: {version: '0.9.10'}});
  state.now = 120_000;
  assert.equal(await refresher.check(), false);
  assert.equal(requests.length, 0);
});

test('one automatic refresh attempt per build survives a reload that lands on the old version', async () => {
  const first = refreshPage();
  first.state.now = 120_000;
  assert.equal(await first.refresher.check(), true);
  first.refresher.reload();
  first.refresher.reload();
  assert.equal(first.state.reloads, 1);

  const reopened = refreshPage({tab: first.tab});
  reopened.state.now = 120_000;
  assert.equal(await reopened.refresher.check(), false);
  reopened.refresher.reload();
  assert.equal(reopened.state.reloads, 0);
  reopened.state.now += 300_000;
  reopened.state.remote = pilot('0.9.12');
  assert.equal(await reopened.refresher.check(), true);
  reopened.tab.delete(sessionKey);
  reopened.refresher.reload();
  assert.equal(reopened.state.reloads, 0);
  assert.equal(reopened.tab.get(refreshAttempt), '0.9.11');
});

test('delayed startup metadata cannot trigger overlapping version requests', async () => {
  const {state, context, requests, refresher} = refreshPage({remote: pilot('0.9.10')});
  let resolve;
  context.appInfo = new Promise(done => { resolve = done; });
  state.now = 120_000;
  const first = refresher.check();
  state.now += 120_000;
  const second = refresher.check();
  resolve(pilot('0.9.10'));
  assert.deepEqual(await Promise.all([first, second]), [false, false]);
  assert.equal(requests.length, 1);
  state.now += 299_999;
  assert.equal(await refresher.check(), false);
  assert.equal(requests.length, 1);
});

const uiAttempt='dice.desktop.web.refresh-ui-attempt.v1';
const buildOne='1'.repeat(64),buildTwo='2'.repeat(64),buildThree='3'.repeat(64);
const uiPilot=(generation,build)=>({...pilot('0.9.10'),ui_generation:generation,ui_build:build});
test('same-version UI release checks document generation, with at most two safe attempts',async()=>{
 const tab=new Map([[sessionKey,session]]);
 const params={loaded:uiPilot(2,buildTwo),remote:uiPilot(2,buildTwo),tab,documentBuild:{generation:1,build:buildOne}};
 for(let attempt=1;attempt<=2;attempt++){
  const {state,refresher}=refreshPage(params);state.now=120_000;
  assert.equal(await refresher.check(),true);
  refresher.reload();refresher.reload();assert.equal(state.reloads,1);
  assert.deepEqual(JSON.parse(tab.get(uiAttempt)),{actor:'fixture-user',generation:2,build:buildTwo,count:attempt});
 }
 const reopened=refreshPage(params);reopened.state.now=120_000;
 assert.equal(await reopened.refresher.check(),false);
 reopened.state.now+=300_000;reopened.state.remote=uiPilot(3,buildThree);
 assert.equal(await reopened.refresher.check(),true);
 reopened.refresher.reload();assert.equal(reopened.state.reloads,1);
 assert.deepEqual(JSON.parse(tab.get(uiAttempt)),{actor:'fixture-user',generation:3,build:buildThree,count:1});
});
test('generation refresh rejects stale, malformed, inconsistent metadata and unsaved work',async()=>{
 for(const remote of [uiPilot(1,buildTwo),uiPilot(0,buildTwo),uiPilot(2,'invalid'),uiPilot(1,buildOne),
  {...uiPilot(2,buildTwo),version:'0.9.9'},uiPilot('2',buildTwo)]){
  const p=refreshPage({remote,documentBuild:{generation:1,build:buildOne}});p.state.now=120_000;
  assert.equal(await p.refresher.check(),false);p.refresher.reload();assert.equal(p.state.reloads,0);
 }
 const invalid=refreshPage({remote:uiPilot(2,buildTwo),documentBuild:{generation:'01',build:buildOne}});
 invalid.state.now=120_000;assert.equal(await invalid.refresher.check(),false);assert.equal(invalid.requests.length,0);
 const p=refreshPage({remote:uiPilot(2,buildTwo),documentBuild:{generation:1,build:buildOne}});p.state.now=120_000;
 p.state.view='projects';assert.equal(await p.refresher.check(),false);
 p.state.view='messages';p.context.drafts.set('room',{text:'unsaved'});assert.equal(await p.refresher.check(),false);
 p.context.drafts.clear();assert.equal(await p.refresher.check(),true);
 p.state.documentBuild={generation:2,build:buildTwo};p.refresher.reload();
 assert.equal(p.state.reloads,0);assert.equal(p.tab.has(uiAttempt),false);
});
test('generation refresh preserves one origin, account and monotonic retry target',async()=>{
 const tab=new Map([[sessionKey,session],[uiAttempt,JSON.stringify({actor:'fixture-user',generation:2,build:buildTwo,count:1})]]);
 const p=refreshPage({remote:uiPilot(2,buildThree),tab,documentBuild:{generation:1,build:buildOne}});p.state.now=120_000;
 assert.equal(await p.refresher.check(),false);
 p.state.remote=uiPilot(3,buildThree);p.state.now+=300_000;
 assert.equal(await p.refresher.check(),true);
 p.tab.delete(sessionKey);p.refresher.reload();
 assert.equal(p.state.reloads,0);
 assert.equal(JSON.parse(tab.get(uiAttempt)).generation,2);
});

test('guarded refresh transitions between legacy and cached documents without generation reset',async()=>{
 for(const [loaded,remote,documentBuild,key] of [
  [pilot('0.9.10'),uiPilot(1,buildOne),null,uiAttempt],
  [pilot('0.9.10'),pilot('0.9.11'),{generation:1,build:buildOne,version:'0.9.10'},refreshAttempt],
  [pilot('0.9.11'),{...uiPilot(2,buildOne),version:'0.9.11'},{generation:1,build:buildOne,version:'0.9.10'},uiAttempt]
 ]){
  const p=refreshPage({loaded,remote,documentBuild});p.state.now=120_000;
  assert.equal(await p.refresher.check(),true);p.refresher.reload();assert.equal(p.state.reloads,1);assert.ok(p.tab.has(key));
 }
 for(const remote of [
  {...uiPilot(1,buildTwo),version:'0.9.11'},
  {...pilot('0.9.11'),ui_generation:2},
  pilot('0.9.10')
 ]){
  const p=refreshPage({remote,documentBuild:{generation:1,build:buildOne,version:'0.9.10'}});p.state.now=120_000;
  assert.equal(await p.refresher.check(),false);
 }
});

test('Windows installer build.sh packages Unicode installer.nsi under non-UTF-8 POSIX locales', t => {
  try {
    execFileSync('makensis', ['-VERSION'], {stdio: 'ignore'});
  } catch {
    t.skip('makensis not installed on this host');
    return;
  }
  const dir = mkdtempSync(join(tmpdir(), 'dice-nsis-locale-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const nuget = join(dir, 'nuget');
  const fakeDotnet = join(dir, 'fake-dotnet.sh');
  writeFileSync(fakeDotnet, `#!/bin/bash
set -euo pipefail
out=""
while [ $# -gt 0 ]; do
  if [ "$1" = "-o" ]; then out="$2"; shift 2; else shift; fi
done
mkdir -p "$out"
python3 - "$out" "$NUGET_PACKAGES" <<'PY'
import json, pathlib, struct, sys
out, nuget = pathlib.Path(sys.argv[1]), pathlib.Path(sys.argv[2])
lic_dir = nuget / 'microsoft.web.webview2' / '0.0.0'
lic_dir.mkdir(parents=True, exist_ok=True)
(lic_dir / 'LICENSE.txt').write_text('synthetic fixture license\\n')
pe = bytearray(0x80)
pe[0:2] = b'MZ'
struct.pack_into('<I', pe, 0x3c, 0x40)
pe[0x40:0x44] = b'PE\\0\\0'
struct.pack_into('<H', pe, 0x44, 0x8664)
(out / 'Dice.exe').write_bytes(pe)
for name in ('WebView2Loader.dll', 'Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll'):
    (out / name).write_bytes(b'stub')
(out / 'Dice.deps.json').write_text(json.dumps({'libraries': {'Microsoft.Web.WebView2/0.0.0': {}}}))
PY
`);
  chmodSync(fakeDotnet, 0o755);
  const buildScript = fileURLToPath(new URL('../apps/desktop/windows/build.sh', import.meta.url));
  for (const [label, localeEnv] of [
    ['c-locale', {LC_ALL: 'C', LANG: 'C'}],
    ['unset-locale', {}]
  ]) {
    const outDir = join(dir, label);
    const env = {
      PATH: process.env.PATH,
      HOME: process.env.HOME,
      TMPDIR: dir,
      NUGET_PACKAGES: nuget,
      DOTNET: fakeDotnet,
      DICE_SERVER_URL: 'https://dice.invalid',
      DICE_DESKTOP_VERSION: '0.9.10',
      ...localeEnv
    };
    const stdout = execFileSync('bash', [buildScript, outDir], {env, encoding: 'utf8'});
    assert.match(stdout, /Validated x64 app and WebView2 loader; uninstall list covers 6 shipped files\./);
    const installer = join(outDir, 'DICE-v0.9.10-win-x64-Setup.exe');
    const bytes = readFileSync(installer);
    assert.equal(bytes.subarray(0, 2).toString('ascii'), 'MZ');
    assert.ok(bytes.length > 50_000);
    assert.match(stdout, /[0-9a-f]{64}\s+.*DICE-v0\.9\.10-win-x64-Setup\.exe/);
  }
});

test('installer.nsi checks installed binary file version after interrupted-swap recovery and before extraction', () => {
  const nsi = source('installer.nsi');
  const recovery = nsi.indexOf('Rename "$Previous" "$INSTDIR"');
  const earlyCheck = nsi.indexOf('GetDLLVersion "$INSTDIR\\Dice.exe"');
  const versionCompare = nsi.indexOf('${VersionCompare}');
  const extract = nsi.indexOf('File /r "${PUBLISH_DIR}/*"');
  const stagedVerify = nsi.indexOf('ExecWait \'"$Stage\\Dice.exe" --verify-install "${DICE_VERSION}" "$INSTDIR\\Dice.exe"\'');
  assert.ok(recovery > 0 && earlyCheck > recovery, 'early check must run after interrupted-swap recovery');
  assert.ok(versionCompare > earlyCheck && extract > versionCompare, 'early downgrade check must precede File /r extraction');
  assert.ok(stagedVerify > extract, 'final staged Dice.exe --verify-install check must remain after extraction');
  assert.ok(nsi.includes('!include "WordFunc.nsh"'));
  assert.ok(nsi.includes('Call AcquireInstallLock') && nsi.includes('Call CheckInstallDirectories'));
});
