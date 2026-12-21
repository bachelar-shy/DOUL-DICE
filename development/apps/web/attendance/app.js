import { labels } from './strings.js';
import { discardPunch, listPunches, storePunch, removePunch } from './queue.js';

const prefix = '/api/workplace/attendance';
const sessionKey = 'dice.attendance.session.v1';
const handoffKey = 'dice.attendance.handoff';
const webSessionKey = 'dice.web.session.v1';
const logoutSyncKey = 'dice.auth.logout.v1';
const embedded = !!document.querySelector('#workplace-main');
const root = document.querySelector('#workspace');
const nav = document.querySelector('#navigation');
const panel = document.querySelector('#detail');
const message = document.querySelector('#message');
const compact = matchMedia('(max-width: 760px)');
let session, today, queue = [], view = 'today', offline = false, busy = false, draining = false;
let selectedLocation = '', displayPending = false, editingLocation = false, storageFailed = false;
let latestReceipt, blockedPunch, detailOrigin, detailId, listScroll;
let drainAgain = false, awaitingToday = false;
let accountEpoch = 0, loadEpoch = 0, messageTimer, loginProblem;
const filterState = new Map();

function stored(storage, key, fallback = null) {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function write(storage, key, value) {
  try { if (value === null) storage.removeItem(key); else storage.setItem(key, JSON.stringify(value)); } catch {}
}
function preference(key, fallback) {
  try { return localStorage.getItem('dice.ui.' + key) || fallback; } catch { return fallback; }
}
function setPreference(key, value) {
  try { localStorage.setItem('dice.ui.' + key, value); } catch {}
}
function language() {
  const value = preference('language', 'system');
  const code = (value === 'system' ? navigator.language : value).split('-')[0];
  return ['ko', 'vi'].includes(code) ? code : 'en';
}
const tr = key => (labels[key] ?? labels.failure)[{ en: 0, ko: 1, vi: 2 }[language()]];
const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text !== undefined && text !== null) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function button(text, handler, main = false) {
  const element = node('button', tr(text), main ? 'primary' : undefined);
  element.type = 'button';
  if (handler) element.addEventListener('click', handler);
  return element;
}
function label(text, input) {
  const field = node('label');
  field.append(node('span', tr(text)), input);
  return field;
}
function input(type, value = '') {
  const element = node('input');
  element.type = type;
  element.value = value ?? '';
  return element;
}
function select(options, value = '') {
  const element = node('select');
  for (const [key, text] of options) {
    const option = node('option', text);
    option.value = key;
    element.append(option);
  }
  element.value = value;
  return element;
}
function facts(fields) {
  const element = node('dl', null, 'facts');
  for (const [name, value] of fields) element.append(node('dt', tr(name)), node('dd', value ?? '—'));
  return element;
}
function actions(...buttons) {
  const element = node('div', null, 'actions');
  element.append(...buttons);
  return element;
}
function status(key, live = false) {
  const element = node('p', tr(key), 'muted');
  if (live) element.setAttribute('role', 'status');
  return element;
}
function notify(key) {
  message.textContent = tr(key);
  clearTimeout(messageTimer);
  if (key !== 'storeFailure') messageTimer = setTimeout(() => { message.textContent = ''; }, 6500);
}
function time(value, full = false) {
  if (!value) return '—';
  const fields = full ? { dateStyle: 'medium', timeStyle: 'medium' } : { hour: '2-digit', minute: '2-digit' };
  return new Intl.DateTimeFormat(language(), { ...fields, timeZone: 'Asia/Ho_Chi_Minh', hourCycle: 'h23' }).format(new Date(value));
}
const range = (start, end, full) => time(start, full) + ' – ' + time(end, full);
const toLocal = value => value ? new Date(Date.parse(value) + 7 * 3600000).toISOString().slice(0, 16) : '';
const fromLocal = value => new Date(value + ':00+07:00').toISOString();
const dayOffset = (date, offset) => new Date(Date.parse(date) + offset * 86400000).toISOString().slice(0, 10);
function applyPreferences() {
  const theme = preference('theme', 'system');
  if (!embedded) {
    document.documentElement.lang = language();
    document.documentElement.dataset.theme = theme === 'system' ? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : theme;
    document.querySelector('#module-name').textContent = tr('Workplace') + ' / ' + tr('Attendance');
    document.title = tr('Attendance') + ' · DICE';
    nav.setAttribute('aria-label', tr('Attendance'));
    const languageSelect = select([['system', tr('system')], ['en', 'English'], ['ko', '한국어'], ['vi', 'Tiếng Việt']], preference('language', 'system'));
    const themeSelect = select(['system', 'light', 'dark'].map(key => [key, tr(key)]), theme);
    languageSelect.setAttribute('aria-label', tr('language'));
    themeSelect.setAttribute('aria-label', tr('theme'));
    languageSelect.onchange = () => { setPreference('language', languageSelect.value); applyPreferences(); void loadView(); if (detailId) void openDetail(detailId); };
    themeSelect.onchange = () => { setPreference('theme', themeSelect.value); applyPreferences(); };
    const prefs = document.querySelector('#preferences');
    prefs.replaceChildren(languageSelect, themeSelect);
    if (today && session) prefs.append(node('span', today.employee.name), button('signOut', signOut));
  } else {
    const account = document.querySelector('#workplace-account');
    if (account) account.textContent = today?.employee?.name ?? '';
  }
}
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (!embedded) applyPreferences(); });
if (embedded) {
  document.addEventListener('dice-language-change', () => {
    applyPreferences();
    if (session) { void loadView(); if (detailId) void openDetail(detailId); }
    else renderLogin(loginProblem);
  });
  document.addEventListener('dice-navigation-change', () => {
    if (!panel.hidden && document.querySelector('#workplace-main')?.classList.contains('hidden')) closeDetail(false);
  });
}

async function api(path, { method = 'GET', body, auth = session, wantCsv = false } = {}) {
  const response = await fetch(path.startsWith('/api/') ? path : prefix + path, {
    method, cache: 'no-store',
    headers: {
      ...(auth?.token ? { Authorization: 'Bearer ' + auth.token } : {}),
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(method === 'POST' && !path.startsWith('/api/') && auth?.id ? { 'X-Attendance-Account': auth.id } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  }).catch(error => {
    if (error instanceof TypeError) error.network = true;
    throw error;
  });
  if (response.ok && wantCsv) return response.blob();
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw Object.assign(Error(result?.error ?? 'failure'), { status: response.status });
  return result;
}

function resetIdentity() {
  accountEpoch++;
  loadEpoch++;
  session = today = latestReceipt = blockedPunch = null;
  queue = [];
  busy = draining = drainAgain = awaitingToday = editingLocation = displayPending = storageFailed = offline = false;
  selectedLocation = '';
  view = 'today';
  filterState.clear();
  ownPeriod = 'weekView';
  message.textContent = '';
  write(sessionStorage, sessionKey, null);
  closeDetail(false);
  applyPreferences();
}

function clearMatchingWebSession(auth) {
  try {
    if (sessionStorage.getItem(webSessionKey) === auth?.token) sessionStorage.removeItem(webSessionKey);
  } catch {}
}

function broadcastLogout(id) {
  if (!id) return;
  try { localStorage.setItem(logoutSyncKey, JSON.stringify({ id, at: Date.now(), n: Math.random().toString(36).slice(2) })); } catch {}
}

async function signOut() {
  const auth = session;
  clearMatchingWebSession(auth);
  write(sessionStorage, handoffKey, null);
  broadcastLogout(auth?.id);
  resetIdentity();
  renderLogin();
  try { await api('/api/auth/logout', { method: 'POST', body: {}, auth }); } catch {}
}

window.addEventListener('storage', event => {
  if (event.key !== logoutSyncKey || !event.newValue || !session) return;
  try {
    const data = JSON.parse(event.newValue);
    if (data?.id && data.id === session.id) {
      clearMatchingWebSession(session);
      write(sessionStorage, handoffKey, null);
      resetIdentity();
      renderLogin('signInAgain');
    }
  } catch {}
});

function authError(error) {
  if (error.status !== 401) return false;
  clearMatchingWebSession(session);
  resetIdentity();
  renderLogin('signInAgain');
  return true;
}

function renderLogin(problem) {
  loginProblem = problem;
  nav.hidden = true;
  root.removeAttribute('aria-busy');
  if (embedded) {
    const card = node('section', null, 'card login-card');
    card.append(node('h1', tr('Attendance')));
    if (problem) { const notice = node('p', tr(problem)); notice.setAttribute('role', 'alert'); card.append(notice); }
    const back = button('signInAgain', () => { location.assign('/'); }, true);
    card.append(back); root.replaceChildren(card); root.removeAttribute('aria-busy');
    return;
  }
  const form = node('form', null, 'card login-card');
  const user = input('text');
  user.required = true;
  user.autocomplete = 'username';
  const password = input('password');
  password.required = true;
  password.autocomplete = 'current-password';
  const submit = button('signIn', null, true);
  submit.type = 'submit';
  const notice = node('p');
  notice.setAttribute('role', 'alert');
  if (problem) notice.textContent = tr(problem);
  else if (!navigator.onLine) notice.textContent = tr('offlineFirst');
  form.append(node('h1', tr('Attendance')), label('account', user), label('password', password), submit, notice);
  form.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    const epoch = accountEpoch;
    try {
      const result = await api('/api/auth/login', { method: 'POST', body: { user: user.value, password: password.value }, auth: null });
      if (epoch !== accountEpoch) return;
      session = { id: result.user.id, token: result.token, expiresAt: result.expires_at };
      try { sessionStorage.removeItem(webSessionKey); } catch {}
      await connect();
    } catch (error) {
      notice.textContent = tr(error.status === 401 ? 'signInAgain' : error.status ? 'failure' : 'offlineFirst');
    } finally { submit.disabled = false; password.value = ''; }
  };
  root.replaceChildren(form);
}

function saveContext() {
  if (!session || !today || offline) return;
  const { employee, today: date, workDate, schedule, locations, next, current, canReview, canDaily, canConfigure, canExport } = today;
  write(sessionStorage, sessionKey, {
    ...session, context: { employee, today: date, workDate, schedule, locations, next,
      current: current ? { id: current.id, date: current.date, currentLocation: current.currentLocation, state: current.state } : null,
      canReview, canDaily, canConfigure, canExport }
  });
}

async function refreshToday() {
  const auth = session;
  const result = await api('/today', { auth });
  if (session !== auth) return false;
  if (!auth || result.employee.id !== auth.id) throw Object.assign(Error('forbidden'), { status: 403 });
  if (Number.isFinite(result.expiresAt)) session.expiresAt = result.expiresAt;
  today = result;
  awaitingToday = false;
  offline = false;
  saveContext();
  return true;
}

async function recoverQueue() {
  const auth = session;
  if (!auth) return;
  try {
    const items = await listPunches(auth.id);
    if (auth === session) queue = items;
  } catch {
    if (auth === session) notify('storeFailure');
  }
}

async function connect(context) {
  const auth = session;
  root.replaceChildren(status('loading', true));
  root.setAttribute('aria-busy', 'true');
  try {
    if (!await refreshToday()) return;
  } catch (error) {
    if (session !== auth) return;
    if (authError(error)) return;
    if (error.network && context?.employee.id === auth.id && Date.now() < auth.expiresAt) {
      today = context;
      offline = true;
    } else {
      resetIdentity();
      renderLogin(error.network ? 'offlineFirst' : error.message);
      return;
    }
  }
  await recoverQueue();
  if (auth !== session) return;
  if (!embedded && !offline && today.canConfigure && new URLSearchParams(location.search).get('view')==='settings') view='settings';
  applyPreferences();
  await loadView();
  const id = new URLSearchParams(location.search).get('record');
  if (id && !offline) await openDetail(id);
  if (!offline && queue.length) void flush();
}

function navigation() {
  nav.hidden = !today;
  if (!today) return;
  const tabs = ['today', 'mine', 'corrections'];
  if (today.canReview) tabs.push('review', 'team', 'processed');
  if (today.canDaily) tabs.push('dashboard', 'daily', 'monthlyReport');
  if (today.canConfigure) tabs.push('settings');
  const focused = nav.contains(document.activeElement) ? document.activeElement.dataset.tab : null;
  nav.replaceChildren(...tabs.map(tab => {
    const control = button(tab, () => {
      closeDetail(false);
      view = tab;
      void loadView();
    });
    control.dataset.tab = tab;
    if (tab === view) control.setAttribute('aria-current', 'page');
    return control;
  }));
  if (!embedded && today.canConfigure && new URLSearchParams(location.search).get('from')==='admin') {
    const back=node('button',({ko:'관리자 콘솔',vi:'Quản trị',en:'Admin console'})[document.documentElement.lang]||'Admin console');
    back.type='button';back.onclick=()=>location.assign('/admin');nav.append(back);
  }
  if (focused) nav.querySelector('[data-tab="' + focused + '"]')?.focus({ preventScroll: true });
}

function currentLocation() {
  const sites = today?.locations ?? [];
  if (selectedLocation && sites.some(site => site.id === selectedLocation)) return selectedLocation;
  const last = queue.at(-1)?.punch.locationId ?? today?.current?.currentLocation?.id;
  if (last && sites.some(site => site.id === last)) return last;
  if (today?.schedule?.locations.length === 1 && sites.some(site => site.id === today.schedule.locations[0].id)) return today.schedule.locations[0].id;
  if (sites.length === 1) return sites[0].id;
  return '';
}

function nextPunch() {
  const last = queue.at(-1)?.punch;
  if (last?.kind === 'out') return 'additional_in';
  if (last) return 'out';
  if (awaitingToday && latestReceipt) return latestReceipt.kind === 'out' ? 'additional_in' : 'out';
  return today?.next ?? (today?.current ? 'out' : 'in');
}

async function capture(kind, origin) {
  const auth = session;
  if (!auth || !today || busy) return;
  if ((offline || !navigator.onLine) && !(Date.now() < auth.expiresAt)) {
    resetIdentity();
    renderLogin('expiredOffline');
    return;
  }
  const locationId = currentLocation();
  if (!locationId) {
    if (!today.locations.length && !offline && navigator.onLine) { showOtherLocation(origin); return; }
    editingLocation = true; await loadView(); document.querySelector('#work-location')?.focus(); return;
  }
  const prior = queue.at(-1)?.punch;
  const starting = kind === 'in' || kind === 'additional_in';
  const punch = {
    kind, locationId, deviceAt: new Date().toISOString(), deviceZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    temporaryId: starting ? crypto.randomUUID() : prior?.temporaryId ??
      (awaitingToday ? latestReceipt?.segmentId : today.current?.id) ?? crypto.randomUUID(),
    requestId: crypto.randomUUID()
  };
  busy = true;
  storageFailed = false;
  try {
    // Persist before sending, including the first online attempt, so a lost response can be retried.
    await storePunch(auth.id, punch);
    if (auth !== session) return;
    await recoverQueue();
    displayPending = true;
    editingLocation = false;
  } catch {
    if (auth === session) { storageFailed = true; notify('storeFailure'); void loadView(); }
    return;
  } finally {
    if (auth === session) busy = false;
  }
  void loadView();
  void flush();
}

async function flush() {
  const auth = session;
  if (!auth || !navigator.onLine || blockedPunch) return;
  if (draining) { drainAgain = true; return; }
  draining = true;
  let completed = false;
  try {
    await recoverQueue();
    while (auth === session && queue.length) {
      const { order, punch } = queue[0];
      const receipt = await api('/punch', { method: 'POST', body: punch, auth });
      if (receipt.requestId !== punch.requestId || !receipt.receiptId) throw Error('failure');
      await removePunch(auth.id, order);
      if (auth !== session) return;
      latestReceipt = { ...receipt, kind: punch.kind };
      awaitingToday = true;
      await recoverQueue();
      void loadView();
    }
    if (auth === session) await refreshToday();
    completed = true;
  } catch (error) {
    if (auth !== session || authError(error)) return;
    offline = !!error.network;
    if (!offline) {
      if (error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status)) blockedPunch = queue[0]?.order;
      notify(error.message);
    }
  } finally {
    if (auth === session) {
      draining = false;
      const again = drainAgain;
      drainAgain = false;
      void loadView();
      if (completed && again) void flush();
    }
  }
}

async function retry() {
  if (!session) { renderLogin(); return; }
  blockedPunch = null;
  if (queue.length) { await flush(); return; }
  const auth = session;
  try {
    if (await refreshToday()) await loadView();
  } catch (error) {
    if (session === auth && !authError(error)) {
      offline = !!error.network;
      notify(error.message);
      await loadView();
    }
  }
}

let dayRefresh = false;
async function refreshDayIfNeeded() {
  if (dayRefresh || !session || !today || busy || draining || queue.length || awaitingToday || offline ||
      !navigator.onLine || document.hidden || view !== 'today' || editingLocation || panel.open) return;
  const date = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if (date === today.today) return;
  dayRefresh = true;
  try { await retry(); } finally { dayRefresh = false; }
}
window.addEventListener('focus', () => { void refreshDayIfNeeded(); });
document.addEventListener('visibilitychange', () => { void refreshDayIfNeeded(); });
setInterval(() => { void refreshDayIfNeeded(); }, 30000);
window.addEventListener('online', () => { void retry(); });
window.addEventListener('offline', () => {
  if (session && today) { offline = true; closeDetail(false); void loadView(); }
});

function todayView() {
  const heading = node('div', null, 'heading');
  heading.append(node('h1', tr('today')), node('span', today.today + ' · ' + 'Asia/Ho_Chi_Minh', 'muted'));
  const card = node('section', null, 'card clock-card');
  const next = nextPunch();
  const onlineCurrent = today.current;
  const last = queue.at(-1)?.punch;
  const serverRecord = today.last;
  const event = [serverRecord?.rawIn, serverRecord?.rawOut].filter(Boolean).sort((a, b) => b.server_at.localeCompare(a.server_at))[0];
  const activeReceipt = awaitingToday && latestReceipt ? latestReceipt : (event ? { receiptId: event.id, serverAt: event.server_at,
    deviceAt: event.device_at, delayed: event.delayed } : null);
  const where = currentLocation();
  const place = today.locations.find(site => site.id === where);
  const caption = node('span', tr(last ? 'pending' : onlineCurrent?.state ?? serverRecord?.state ?? 'before'), last ? 'attention' : 'status-text');
  const title = node('h2', place?.name ?? tr('chooseLocation'));
  title.append(' · ', caption);
  card.append(title);
  const clock = node('p', '', 'clock-time');
  const start = !last && !awaitingToday && onlineCurrent?.effectiveIn;
  const updateClock = () => {
    if (start) {
      const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(start))/1000));
      clock.textContent = [Math.floor(seconds/3600), Math.floor(seconds/60)%60, seconds%60].map(n=>String(n).padStart(2,'0')).join(':');
    } else clock.textContent = time(Date.now());
  };
  if (!last && (!activeReceipt || start)) {
    updateClock();
    card.append(clock);
    if(start) card.append(node('p', tr('recordedDuration'), 'muted clock-caption'));
    const timer = setInterval(()=>{if(!clock.isConnected)clearInterval(timer);else updateClock()},1000);
  }
  const schedule = today.schedule;
  if (!last && !awaitingToday) {
    if (serverRecord?.provisionalTime) card.append(node('p', tr('provisionalAwaitingReview'), 'attendance-punch-notice attention'));
    if (!serverRecord && schedule?.workday && next === 'in') card.append(node('p', tr('expectedStartNoRecord'), 'attendance-punch-notice muted'));
    if (!schedule) card.append(node('p', tr('noScheduleAssigned'), 'attendance-punch-notice muted'));
    if (serverRecord?.lateMinutes > 0) card.append(node('p', tr('lateBy') + ' ' + serverRecord.lateMinutes + ' ' + tr('minuteUnit'), 'attendance-punch-notice attention'));
    else if (next === 'in' && schedule?.workday && Date.parse(today.serverAt) > Date.parse(schedule.start)) card.append(node('p', tr('lateAllowed'), 'attendance-punch-notice attention'));
    if (schedule && !schedule.workday) card.append(node('p', tr('workOnDayOff'), 'attendance-punch-notice muted'));
  }
  const pairs = [[
    'planned', schedule?.workday ? range(schedule.start, schedule.end) + (toLocal(schedule.start).slice(0, 10) !== toLocal(schedule.end).slice(0, 10) ? ' (+1)' : '') : tr(schedule ? 'off' : 'unassigned')
  ], ['breaks', schedule?.breaks.map(([start, end]) => range(start, end)).join(' · ') || '—']];
  if (last) pairs.push(['device', time(last.deviceAt, true)], ['received', tr('unknown')]);
  else if (activeReceipt) pairs.push(['receipt', activeReceipt.receiptId], ['received', time(activeReceipt.serverAt, true)],
    ['device', time(activeReceipt.deviceAt, true)]);
  card.append(facts(pairs));
  const controls = node('div', null, 'clock-actions');
  const pendingIn = ['in', 'additional_in'].includes(last?.kind);
  const punchButton = pendingIn ? button('pendingRecords', () => { displayPending = true; void loadView(); }, true) :
    button(next, event => void capture(next, event.currentTarget), true);
  // The clock and scheduled start/end are never admission gates.
  punchButton.disabled = busy || ((offline || !navigator.onLine) && !today.locations.length);
  controls.append(punchButton);
  if (pendingIn && !blockedPunch) controls.append(button('outWhilePending', () => void capture('out')));
  if (next === 'in' && !queue.length) controls.append(button('outWithoutIn', () => void capture('out')));
  if (onlineCurrent && today.locations.length > 1) controls.append(button('move', () => {
    editingLocation = 'move';
    void loadView();
  }));
  if (today.locations.length > 1) controls.append(button('chooseLocation', () => { editingLocation = true; void loadView(); }));
  if (!offline && (!where || editingLocation)) controls.append(button('otherLocation', event => showOtherLocation(event.currentTarget)));
  if (offline && !today.locations.length) controls.append(status('offlineFirst'));
  if (editingLocation || !where && today.locations.length) {
    const locations = select([['', tr('choose')], ...today.locations.map(site => [site.id, site.name])], where);
    locations.id = 'work-location';
    locations.onchange = () => {
      selectedLocation = locations.value;
      if (editingLocation !== 'move') { editingLocation = false; void loadView(); }
    };
    controls.append(label('location', locations));
    if (editingLocation === 'move') controls.append(button('move', () => void capture('move')));
  }
  card.append(controls);
  root.append(heading, card);
  if (!offline && today.previousMissing) {
    const { id, date } = today.previousMissing;
    root.append(actions(button('missing_out', event => void openDetail(id, event.currentTarget)), node('span', date, 'muted')));
  }
  if (storageFailed) {
    root.append(status(offline ? 'storageFailedOffline' : 'storageFailedOnline', true));
    const recovery = button('request', event => showMissing(today.today, event.currentTarget));
    recovery.disabled = offline || !navigator.onLine;
    root.append(actions(recovery));
  }
  if (offline || last?.kind || serverRecord?.reasons.length) {
    const notices = node('div', null, 'pills');
    if (offline) notices.append(status('offline', true));
    if (last) notices.append(status('pendingText', true));
    else for (const reason of serverRecord?.reasons ?? []) notices.append(status(reason));
    root.append(notices);
  }
  if (queue.length) {
    const queueHeading = button('pendingRecords', () => { displayPending = !displayPending; void loadView(); });
    queueHeading.textContent += ' (' + queue.length + ')';
    queueHeading.setAttribute('aria-expanded', String(displayPending));
    root.append(actions(queueHeading, button('retry', () => void retry())));
    if (displayPending) {
      const list = node('ul');
      for (const { order, punch } of queue) {
        const item = node('li');
        item.append(node('strong', tr(punch.kind)), node('span', ' · ' + time(punch.deviceAt, true)),
          node('span', ' · ' + tr(blockedPunch === order ? 'blocked' : 'queued')),
          node('code', ' · ' + punch.requestId));
        if (blockedPunch === order) item.append(button('retry', () => void retry()),
          button('discard', event => confirmDiscard(order, punch, event.currentTarget)));
        list.append(item);
      }
      root.append(list);
    }
  }
}

function confirmDiscard(order, punch, origin) {
  detailShell(tr('discard'), origin);
  const auth = session;
  const related = ['in', 'additional_in'].includes(punch.kind) && queue.some(item =>
    item.order > order && item.punch.temporaryId === punch.temporaryId);
  const error = node('p');
  error.setAttribute('role', 'alert');
  const remove = button('discard', async () => {
    remove.disabled = true;
    try {
      await discardPunch(auth.id, order);
      if (auth !== session) return;
      blockedPunch = null;
      await recoverQueue();
      closeDetail();
      storageFailed = true;
      void loadView();
      void flush();
    } catch {
      error.textContent = tr('failure');
      remove.disabled = false;
    }
  });
  panel.append(status(related ? 'confirmDiscardRelated' : 'confirmDiscard'), actions(remove), error);
}

function monthEnd(date) { return new Date(Date.UTC(Number(date.slice(0,4)),Number(date.slice(5,7)),0)).toISOString().slice(0,10); }
function periodShift(date,delta) {const d=new Date(date+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+delta,1);return d.toISOString().slice(0,10);}
let ownPeriod = 'weekView';
function periodControls(tab) {
  const row=node('div',null,'actions period-controls');
  const f=getFilters(tab);
  const mode=tab==='monthlyReport'?'monthView':ownPeriod;
  const set=(from,to)=>{Object.assign(f,{from,to});void loadView('filters');};
  const change=delta=>{
    if(mode==='monthView'){const from=periodShift(f.from,delta);set(from,monthEnd(from));}
    else set(dayOffset(f.from,delta*7),dayOffset(f.to,delta*7));
  };
  if(tab==='mine') for(const key of ['weekView','monthView','listView']){
    const b=button(key,()=>{ownPeriod=key;if(key==='monthView'){const from=today.today.slice(0,7)+'-01';set(from,monthEnd(from));}else if(key==='weekView')set(dayOffset(today.today,-6),today.today);else void loadView();});
    b.setAttribute('aria-pressed',String(key===mode));row.append(b);
  }
  if(mode!=='listView')row.append(button('previousPeriod',()=>change(-1)),node('strong',f.from+' – '+f.to),button('nextPeriod',()=>change(1)));
  return row;
}
function getFilters(tab) {
  if (!filterState.has(tab)) filterState.set(tab, {
    from: ['daily','dashboard'].includes(tab) ? today.today : tab === 'monthlyReport' ? today.today.slice(0,7)+'-01' : dayOffset(today.today, -6),
    to: tab === 'monthlyReport' ? monthEnd(today.today) : today.today, location: '', employee: '', anomalies: false, status: tab === 'review' ? 'review' : ''
  });
  return filterState.get(tab);
}

function filterControls(tab) {
  const filter = getFilters(tab);
  const form = node('form', null, 'filters');
  const from = input('date', filter.from);
  const to = input('date', filter.to);
  from.required = to.required = true;
  const reportMode = ['daily','dashboard','monthlyReport'].includes(tab);
  const locations = select(reportMode ? [['', tr('all')]] : [['', tr('all')], ...today.locations.map(site => [site.id, site.name])], filter.location);
  if (reportMode) locations.className = 'report-location-filter';
  const employees = reportMode ? select([['', tr('all')]], filter.employee) : null;
  if (employees) employees.className = 'report-employee-filter';
  const anomalies = reportMode ? input('checkbox') : null;
  if (anomalies) { anomalies.checked = !!filter.anomalies; anomalies.className = 'report-anomalies-filter'; }
  const statuses = ['review', 'open', 'closed', 'missing_in', 'missing_out', 'missing_both', 'unassigned', 'corrected'];
  const states = select([['', tr('all')], ...statuses.map(key => [key, tr(key)])], filter.status);
  const apply = button('apply');
  apply.type = 'submit';
  form.append(label('from', from), label('to', to), label('location', locations));
  if (reportMode) form.append(label('employee', employees), label('anomalyOnly', anomalies));
  form.append(label('status', states), apply);
  form.onsubmit = event => {
    event.preventDefault();
    if(from.value>to.value || Date.parse(to.value)-Date.parse(from.value)>30*86400000){notify('periodTooLong');return;}
    Object.assign(filter, { from: from.value, to: to.value, location: locations.value, status: states.value,
      ...(reportMode ? { employee: employees.value, anomalies: anomalies.checked } : {}) });
    void loadView('filters');
  };
  return form;
}

function recordList(items, missing, own, recent = false) {
  const list = node('ul', null, 'record-list');
  const head = node('li', null, 'record-row record-head');
  for (const field of [own ? 'date' : 'employee', own ? 'location' : 'date', 'clockIn', 'clockOut', 'status']) {
    head.append(node('span', tr(field)));
  }
  list.append(head);
  const rows = [...items, ...missing].sort((a, b) => b.date.localeCompare(a.date));
  for (const record of recent ? rows.slice(0, 5) : rows) {
    const li = node('li');
    const open = node('button', null, 'record-row');
    open.type = 'button';
    if (record.id) open.dataset.record = record.id;
    open.onclick = () => record.id ? void openDetail(record.id, open) :
      own ? showMissing(record.date, open) : showMissingReview(record, open);
    const name = record.name || record.employee;
    const date = record.date;
    const site = [record.startLocation?.name, record.endLocation?.name].filter(Boolean).filter((name, index, list) => !index || name !== list[0]).join(' → ');
    const from = node('span', time(record.effectiveIn), 'record-clock');
    const to = node('span', time(record.effectiveOut), 'record-clock');
    from.dataset.caption = tr('clockIn');
    to.dataset.caption = tr('clockOut');
    open.append(node('strong', own ? date : name), node('span', own ? site || record.locations?.join(', ') || '—' : date), from, to,
      node('span', [tr(record.state), ...(record.reasons ?? []).filter(key => key !== record.state).map(tr)].join(' · '), 'state'));
    li.append(open);
    list.append(li);
  }
  return rows.length ? list : status('empty', true);
}

const duration = n => n == null ? '—' : Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
function dailyDetail(r, origin, own=false){
  if(r.segmentIds?.length===1){void openDetail(r.segmentIds[0], origin);return;}
  if(own && !r.segmentIds?.length && r.state==='missing_both'){showMissing(r.date,origin);return;}
  detailShell((r.name||'')+' · '+r.date,origin);
  panel.append(facts([['status',tr(r.state)],['plannedMinutes',r.plannedMinutes??tr('unknown')],['minutes',r.confirmedMinutes??tr('unknown')],['difference',r.difference??'—']]));
  for(const id of r.segmentIds??[]){const b=button('viewDay',()=>void openDetail(id,origin));b.textContent=tr('viewDay')+' · '+(r.segmentIds.indexOf(id)+1);panel.append(b);}
}
function summaryCard(key,value){const c=node('div',null,'card attendance-kpi');c.append(node('span',tr(key),'muted'),node('strong',String(value),'kpi-value'));return c;}
function personalSummary(days,records,missing,monthly){
  const section=node('section',null,'card attendance-summary');
  const known=days.filter(r=>r.confirmedMinutes!=null),unknown=days.filter(r=>r.confirmedMinutes==null&&r.state!=='scheduled').length;
  const totals=node('div',null,'attendance-kpis');
  totals.append(summaryCard('confirmedTotal',duration(known.reduce((n,r)=>n+r.confirmedMinutes,0))),summaryCard('unknownDays',unknown));
  section.append(node('h3',tr('periodSummary')),totals,node('p',tr('reportNote'),'muted'));
  const graph=node('div',null,monthly?'attendance-calendar':'attendance-bars');
  if(monthly){
    const ordered=[...days].sort((a,b)=>a.date.localeCompare(b.date));
    if(ordered.length)for(let i=0;i<(new Date(ordered[0].date+'T00:00Z').getUTCDay()+6)%7;i++)graph.append(node('span'));
  }
  for(const r of [...days].sort((a,b)=>a.date.localeCompare(b.date))){
    const b=node('button',null,'attendance-day');b.type='button';b.dataset.state=r.state;
    b.append(node('span',r.date.slice(5),'day-date'),node('strong',duration(r.confirmedMinutes)),node('span',tr(r.state),'muted'));
    if(!monthly){const meter=node('meter');meter.min=0;meter.max=Math.max(r.plannedMinutes||0,r.confirmedMinutes||0,1);meter.value=r.confirmedMinutes??0;meter.setAttribute('aria-label',tr('confirmedTotal'));b.append(meter);}
    b.onclick=()=>dailyDetail(r,b,true);graph.append(b);
  }
  section.append(graph);return section;
}
function attendanceOverview(rows, section, filters){
  const latest=rows.filter(r=>r.date===filters.to), counts=node('div',null,'attendance-kpis');
  const states=['open','closed','missing_both','missing_out','missing_in','scheduled','unassigned','off'];
  for(const state of states){const matches=latest.filter(r=>r.state===state);if(!matches.length)continue;const k=summaryCard(state,matches.length);const b=button('viewDay',()=>{list.replaceChildren(...matches.map(row=>reportLine(row)));});k.append(b);counts.append(k);}
  const list=node('div',null,'attendance-report-list');
  const reset=button('allStatuses',()=>list.replaceChildren(...latest.map(row=>reportLine(row))));
  list.append(...latest.map(row=>reportLine(row)));section.append(counts,actions(reset,node('span',tr('lastUpdated')+' '+time(Date.now()),'muted')),list);
}
function reportLine(report){
  const row=node('article',null,'report-row');const title=node('div');
  const b=node('button',report.name+' · '+report.date,'report-link');b.type='button';b.onclick=()=>dailyDetail(report,b);
  title.append(b,node('p',report.locations.join(' · '),'muted'),node('p',[tr(report.state),...report.reasons.filter(key=>key!==report.state).map(tr)].join(' · ')));
  row.append(title,facts([['plannedMinutes',report.plannedMinutes??tr('unknown')],[report.provisionalTime?'provisionalMinutes':'minutes',report.actualMinutes??tr('unknown')],['difference',report.difference??'—']]));return row;
}
function monthlyMatrix(rows,section,filters){
  const search=input('search');search.placeholder=tr('employeeSearch');search.setAttribute('aria-label',tr('employeeSearch'));
  const wrapper=node('div',null,'attendance-matrix-wrap');const dates=[];
  for(let d=filters.from;d<=filters.to&&dates.length<31;d=dayOffset(d,1))dates.push(d);
  const grouped=new Map();for(const r of rows){if(!grouped.has(r.employee))grouped.set(r.employee,{name:r.name,days:new Map()});grouped.get(r.employee).days.set(r.date,r);}
  function render(){wrapper.replaceChildren();const table=node('table',null,'attendance-matrix');const head=node('thead'),hr=node('tr');hr.append(node('th',tr('employee')),...dates.map(d=>node('th',d.slice(5))),node('th',tr('total')));head.append(hr);table.append(head);const body=node('tbody');
    for(const [id,p] of grouped){if(!p.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase()))continue;const row=node('tr');row.append(node('th',p.name));let total=0,unknown=0;for(const d of dates){const cell=node('td'),r=p.days.get(d);if(r){const b=node('button',duration(r.confirmedMinutes),'matrix-cell');b.type='button';b.dataset.state=r.state;b.title=p.name+' · '+d+' · '+tr(r.state);b.setAttribute('aria-label',b.title+' · '+b.textContent);b.onclick=()=>dailyDetail(r,b);cell.append(b);if(r.confirmedMinutes!=null)total+=r.confirmedMinutes;else unknown++;}else cell.append(node('span','—','muted'));row.append(cell);}row.append(node('td',duration(total)+(unknown?' *':'')));body.append(row);}table.append(body);wrapper.append(table);
    const mobile=node('div',null,'attendance-mobile-list');for(const r of rows.filter(r=>r.name.toLocaleLowerCase().includes(search.value.toLocaleLowerCase())))mobile.append(reportLine(r));wrapper.append(mobile);}
  search.oninput=render;section.append(search,node('p',tr('reportNote'),'muted'),wrapper);render();
}
async function showReport(filters, section, mode='daily') {
  const query = new URLSearchParams(Object.fromEntries(Object.entries(filters).filter(([key]) => key !== 'anomalies')));
  if (filters.anomalies) query.set('anomalies', '1');
  const data = await api('/daily?' + query);
  const populate = (selector, entries, selected) => {
    const control = document.querySelector(selector);
    if (!control) return;
    const options = [['', tr('all')], ...entries.map(item => [item.id, item.name])];
    control.replaceChildren(...options.map(([value, title]) => { const option = node('option', title); option.value = value; return option; }));
    control.value = options.some(([value]) => value === selected) ? selected : '';
  };
  populate('.report-location-filter', data.locationOptions ?? [], filters.location);
  populate('.report-employee-filter', data.people ?? [], filters.employee);
  if (!section.isConnected) return;
  section.replaceChildren();
  if (today.canExport) {
    const exportButton = button('export', async () => {
    try {
      const csv = await api('/daily.csv?' + query, { wantCsv: true });
      const url = URL.createObjectURL(csv);
      const link = node('a');
      link.href = url;
      link.download = 'attendance-review-' + filters.from + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) { if (!authError(error)) notify(error.message); }
    });
    exportButton.textContent = tr('export') + ' · ' + data.rows.length;
    section.append(exportButton, node('p', [tr('exportScope'), filters.from, filters.to, filters.location || tr('all'),
      filters.employee || tr('all'), filters.status || tr('all'), filters.anomalies ? tr('anomalyOn') : tr('anomalyOff'), data.rows.length].join(' · '), 'muted'));
  }
  if (!data.rows.length) section.append(status('empty', true));
  if(mode==='dashboard'){attendanceOverview(data.rows,section,filters);return;}
  if(mode==='monthlyReport'){monthlyMatrix(data.rows,section,filters);return;}
  for (const report of data.rows) {
    const row = node('article', null, 'report-row');
    const title = node('div');
    const detail = node('button', report.name + ' · ' + report.date, 'report-link');
    detail.type = 'button';
    detail.onclick = () => dailyDetail(report, detail);
    title.append(detail, node('p', report.locations.join(' · '), 'muted'),
      node('p', [tr(report.state), ...report.reasons.filter(key => key !== report.state).map(tr)].join(' · ')));
    row.append(title, facts([
      ['plannedMinutes', report.plannedMinutes ?? tr('unknown')],
      [report.provisionalTime ? 'provisionalMinutes' : 'minutes', report.actualMinutes ?? tr('unknown')],
      ['difference', report.difference ?? '—']
    ]));
    section.append(row);
  }
}

async function loadView(focus) {
  const epoch = ++loadEpoch;
  navigation();
  root.removeAttribute('aria-busy');
  if (!today || !session) { renderLogin(); return; }
  root.replaceChildren();
  if (view === 'today') todayView();
  else root.append(node('h1', tr(view)));
  if (offline || !navigator.onLine) {
    if (view !== 'today') root.append(status('offlineRead'), button('retry', () => void retry()));
    return;
  }
  const section = node('section');
  section.append(status('loading', true));
  if (['mine','monthlyReport'].includes(view)) root.append(periodControls(view));
  if (view !== 'today' && view !== 'settings') root.append(filterControls(view));
  if (view === 'mine' || view === 'corrections') root.append(actions(button('missingRequest', event => showMissing(today.today, event.currentTarget))));
  root.append(section);
  try {
    if (view === 'settings') {
      const data = await api('/settings?date=' + encodeURIComponent(today.today));
      if (epoch === loadEpoch) renderSettings(section, data);
      return;
    }
    if (['daily','dashboard','monthlyReport'].includes(view)) { await showReport({ ...getFilters(view) }, section, view); return; }
    const own = ['today', 'mine', 'corrections'].includes(view);
    const ownFilters = view === 'today' ? getFilters('mine') : getFilters(view);
    const query = new URLSearchParams(Object.fromEntries(['from', 'to', 'location', 'status']
      .map(key => [key, ownFilters[key] ?? ''])));
    const data = await api((own ? '/mine?' : '/review?') + query);
    if (epoch !== loadEpoch) return;
    const history = view === 'corrections' || view === 'processed';
    const records = data.items.filter(row => view === 'processed' ? row.processed && !row.pending :
      !history || row.hasCorrection || row.confirmed);
    const missing = history ? [] : data.missing;
    section.replaceChildren();
    if (view === 'today') section.append(node('h2', tr('mine')));
    if(['today','mine'].includes(view) && Array.isArray(data.days)) section.append(personalSummary(data.days,records,missing,view==='mine'&&ownPeriod==='monthView'));
    if (view === 'review') {
      const count = records.length + missing.length;
      section.append(node('p', String(count) + ' · ' + tr('review'), 'muted'));
    }
    section.append(recordList(records, missing, own, view === 'today'));
    if (focus) root.querySelector('h1, h2')?.setAttribute('tabindex', '-1');
    if (focus) root.querySelector('h1, h2')?.focus();
  } catch (error) {
    if (epoch !== loadEpoch || authError(error)) return;
    const text = status(error.status ? error.message : 'failure');
    text.setAttribute('role', 'alert');
    section.replaceChildren(text, button('retry', () => void loadView()));
  }
}

function detailShell(title, origin) {
  if (origin) {
    detailOrigin = origin;
    listScroll = window.scrollY;
  }
  const header = node('div', null, 'detail-heading');
  const heading = node('h2', title);
  heading.id = 'detail-title';
  heading.tabIndex = -1;
  header.append(heading, button('close', () => closeDetail()));
  panel.replaceChildren(header);
  panel.hidden = false;
  isolateDetail();
  heading.focus({ preventScroll: true });
}

function isolateDetail() {
  const modal = !panel.hidden && compact.matches;
  panel.setAttribute('role', modal ? 'dialog' : 'complementary');
  if (modal) panel.setAttribute('aria-modal', 'true');
  else panel.removeAttribute('aria-modal');
  const header = document.querySelector(embedded ? '#workplace-main > .header' : '.wp-header');
  nav.inert = root.inert = modal;
  if (header) header.inert = modal;
}
compact.addEventListener('change', isolateDetail);

function closeDetail(restore = true) {
  const previous = detailOrigin;
  const id = detailId;
  const scroll = listScroll;
  detailId = detailOrigin = null;
  listScroll = null;
  panel.hidden = true;
  panel.replaceChildren();
  isolateDetail();
  if (restore && (previous?.isConnected || id)) {
    const replacement = previous?.isConnected ? previous :
      [...root.querySelectorAll('[data-record]')].find(row => row.dataset.record === id);
    (replacement ?? nav.querySelector('[aria-current="page"]'))?.focus({ preventScroll: true });
    if (scroll !== null && scroll !== undefined) window.scrollTo({ top: scroll, behavior: 'instant' });
  }
}
window.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !panel.hidden && (!embedded || !document.querySelector('#workplace-main')?.classList.contains('hidden'))) {
    event.preventDefault();
    closeDetail();
  }
});

function showMissing(date, origin) {
  detailId = null;
  detailShell(tr('missingRequest'), origin);
  correctionForm({ date, revision: 0 });
}
function showMissingReview(row, origin) {
  detailId = null;
  detailShell(row.name + ' · ' + row.date, origin);
  panel.append(facts([['status', tr('missing_both')], ['plannedMinutes', row.plannedMinutes ?? tr('unknown')]]));
}

function showOtherLocation(origin) {
  detailId = null;
  detailShell(tr('otherLocation'), origin);
  const form = node('form', null, 'card');
  const name = input('text');
  name.required = true;
  name.maxLength = 100;
  const error = node('p');
  error.setAttribute('role', 'alert');
  const save = button('save', null, true);
  save.type = 'submit';
  form.append(label('locationName', name), save, error);
  form.onsubmit = async event => {
    event.preventDefault();
    const auth = session;
    save.disabled = true;
    try {
      const place = await submitOperation('location-exception', '/location-exceptions', { name: name.value });
      if (auth !== session || !await refreshToday()) return;
      selectedLocation = place.id;
      editingLocation = false;
      closeDetail(false);
      notify('locationSaved');
      await loadView();
      root.querySelector('.clock-actions .primary')?.focus();
    } catch (failure) { if (!authError(failure)) error.textContent = tr(failure.message); }
    finally { save.disabled = false; }
  };
  panel.append(form);
  name.focus();
}

function submitOperation(draftKey, path, payload) {
  const key = 'dice.attendance.operation.' + session.id + '.' + draftKey;
  const previous = stored(sessionStorage, key);
  const serialized = JSON.stringify(payload);
  const requestId = previous?.serialized === serialized ? previous.requestId : crypto.randomUUID();
  write(sessionStorage, key, { serialized, requestId });
  return api(path, { method: 'POST', body: { ...payload, requestId } }).then(result => {
    write(sessionStorage, key, null);
    return result;
  });
}

function correctionForm(record) {
  const account = session.id;
  const draftKey = 'dice.attendance.draft.' + account + '.' + (record.id ?? 'missing');
  const saved = stored(sessionStorage, draftKey, {});
  const form = node('form', null, 'card');
  const date = input('date', record.id ? record.date : saved.date ?? record.date);
  const from = input('datetime-local', saved.from ?? toLocal(record.effectiveIn ?? record.schedule?.start));
  const to = input('datetime-local', saved.to ?? toLocal(record.effectiveOut ?? record.schedule?.end));
  date.required = from.required = to.required = true;
  date.readOnly = !!record.id;
  const reason = node('textarea');
  reason.required = true;
  reason.maxLength = 1000;
  reason.value = saved.reason ?? '';
  const submit = button('submit', null, true);
  submit.type = 'submit';
  const error = node('p');
  error.setAttribute('role', 'alert');
  const suggestion = node('p', tr('scheduleSuggestion'), 'muted');
  suggestion.hidden = !(record.schedule && (!record.effectiveIn || !record.effectiveOut));
  form.append(label('date', date), ...(suggestion.hidden ? [] : [suggestion]),
    label('clockIn', from), label('clockOut', to), label('reason', reason), submit, error);
  form.oninput = () => write(sessionStorage, draftKey, { date: date.value, from: from.value, to: to.value, reason: reason.value });
  form.onsubmit = async event => {
    event.preventDefault();
    submit.disabled = true;
    error.textContent = '';
    try {
      const result = await submitOperation(record.id ?? 'missing', '/corrections', {
        ...(record.id ? { segmentId: record.id } : { date: date.value }),
        baseRevision: record.revision, proposedIn: fromLocal(from.value), proposedOut: fromLocal(to.value), reason: reason.value
      });
      write(sessionStorage, draftKey, null);
      if (session?.id !== account) return;
      notify('requestSaved');
      await loadView();
      if (!panel.hidden) await openDetail(result.segmentId);
    } catch (failure) {
      if (!authError(failure)) error.textContent = tr(failure.message);
    } finally { submit.disabled = false; }
  };
  panel.append(form);
  from.focus();
}

function decisionForm(record, request) {
  const form = node('form');
  const reason = node('textarea');
  reason.maxLength = 1000;
  const draftKey = 'dice.attendance.review.' + session.id + '.' + request.id;
  reason.value = stored(sessionStorage, draftKey, '');
  reason.oninput = () => write(sessionStorage, draftKey, reason.value);
  const approver = button('approve', null, true);
  const rejecter = button('reject');
  approver.type = rejecter.type = 'submit';
  const error = node('p');
  error.setAttribute('role', 'alert');
  form.append(label('rejectReason', reason), actions(rejecter, approver), error);
  form.onsubmit = event => {
    event.preventDefault();
    const action = event.submitter === rejecter ? 'reject' : 'approve';
    if (action === 'reject' && !reason.value.trim()) {
      error.textContent = tr('invalid_request');
      reason.focus();
      return;
    }
    void makeDecision(record, request, action, reason.value, form, error, draftKey);
  };
  return form;
}

async function makeDecision(record, request, action, reason, container, error, draftKey) {
  const actor = session?.id;
  const buttons = [...container.querySelectorAll('button')];
  buttons.forEach(element => { element.disabled = true; });
  try {
    const path = request ? '/corrections/' + request.id + '/decision' : '/segments/' + record.id + '/confirm';
    await submitOperation(path, path, { action, baseRevision: record.revision, ...(reason ? { reason } : {}) });
    if (draftKey) write(sessionStorage, draftKey, null);
    if (session?.id !== actor) return;
    notify('decisionSaved');
    await loadView();
    if (detailId === record.id) await openDetail(record.id, undefined, true);
  } catch (failure) {
    if (!authError(failure)) {
      error.textContent = tr(failure.message);
      if (failure.message === 'version_conflict') {
        const compare = button('refreshCompare', async () => {
          compare.disabled = true;
          try {
            const current = await api('/segments/' + encodeURIComponent(record.id));
            const comparison = node('section', null, 'card');
            comparison.append(node('h3', tr('compareRefreshed')),
              facts([['version', current.revision], ['original', range(current.rawIn?.recorded_at, current.rawOut?.recorded_at, true)],
                ['effective', range(current.effectiveIn, current.effectiveOut, true)],
                ['proposed', range(request?.proposed_in, request?.proposed_out, true)],
                ['reviewDraftPreserved', reason || '—']]));
            error.replaceChildren(comparison);
          } catch (refreshError) {
            error.textContent = tr(refreshError.message);
          } finally { compare.disabled = false; }
        });
        error.append(compare);
      }
    }
  } finally { buttons.forEach(element => { element.disabled = false; }); }
}

async function openDetail(id, origin, closeOnForbidden = false) {
  detailId = id;
  detailShell(tr('detail'), origin);
  panel.append(status('loading', true));
  try {
    const record = await api('/segments/' + encodeURIComponent(id));
    if (detailId !== id) return;
    detailShell(record.name + ' · ' + record.date);
    panel.append(facts([
      ['status', [tr(record.state), ...record.reasons.filter(reason => reason !== record.state).map(tr)].join(' · ')],
      ...(record.lateMinutes > 0 ? [['lateBy', record.lateMinutes + ' ' + tr('minuteUnit')]] : []),
      ...(record.holidayWork ? [['planned', tr('off')]] : []),
      ['location', [record.startLocation?.name, record.endLocation?.name].filter(Boolean).join(' → ') || '—'],
      ['version', record.revision], ['reviewer', record.reviewer ?? tr('reviewerMissing')],
      ['original', range(record.rawIn?.recorded_at, record.rawOut?.recorded_at, true)],
      [record.provisionalTime ? 'provisionalTimes' : 'effective', range(record.effectiveIn, record.effectiveOut, true)],
      ['plannedMinutes', record.plannedMinutes ?? tr('unknown')],
      [record.provisionalTime ? 'provisionalMinutes' : 'minutes', record.minutes ?? tr('unknown')],
      ['difference', record.difference ?? '—']
    ]));
    const decisionLabels = { approve: 'approveDone', reject: 'rejectDone', withdraw: 'withdrawDone', confirm: 'confirmDone' };
    for (const request of record.history) {
      const item = node('section', null, 'card');
      item.append(node('h3', tr(decisionLabels[request.action] ?? 'pending_correction')), facts([
        ['receipt', request.id], ['version', request.base_revision], ['employee', request.requester],
        ['original', range(request.original.effectiveIn, request.original.effectiveOut, true)],
        ['proposed', range(request.proposed_in, request.proposed_out, true)], ['reason', request.reason],
        ...(request.decided_by ? [['reviewer', request.decided_by], ['received', time(request.decided_at, true)]] : []),
        ...(request.decision_reason ? [['reason', request.decision_reason]] : [])
      ]));
      if (!request.action && record.canDecide) item.append(decisionForm(record, request));
      if (!request.action && record.own) {
        const error = node('p');
        error.setAttribute('role', 'alert');
        item.append(button('withdraw', () => void makeDecision(record, request, 'withdraw', '', item, error)), error);
      }
      panel.append(item);
    }
    for (const confirmation of record.confirmations) panel.append(facts([
      ['status', tr('confirmDone')], ['reviewer', confirmation.actor], ['received', time(confirmation.decided_at, true)]
    ]));
    if (record.canDecide && !record.pending && record.reasons.some(reason => ['delayed', 'location_exception', 'clock_conflict'].includes(reason))) {
      const item = node('div');
      const error = node('p');
      error.setAttribute('role', 'alert');
      item.append(button('confirm', () => void makeDecision(record, null, 'confirm', '', item, error)), error);
      panel.append(item);
    }
    if (record.own && !record.pending) {
      const edit = button('request', () => { edit.remove(); correctionForm(record); }, true);
      panel.append(actions(edit));
    }
    if (record.punches.length) {
      const evidence = node('details', null, 'card');
      evidence.append(node('summary', tr('rawEvidence')));
      for (const event of record.punches) {
        const item = node('section', null, 'card');
        item.append(node('h3', tr(event.kind)), facts([
          ['location', event.location.name], ['device', time(event.device_at, true) + ' · ' + event.device_zone],
          ['received', time(event.server_at, true)], ['receipt', event.id]
        ]));
        evidence.append(item);
      }
      panel.append(evidence);
    }
  } catch (error) {
    if (detailId !== id || authError(error)) return;
    if (closeOnForbidden && error.status === 403) { closeDetail(); return; }
    detailShell(tr('detail'));
    const problem = status(error.status ? error.message : 'failure');
    problem.setAttribute('role', 'alert');
    panel.append(problem, button('retry', () => void openDetail(id)));
  }
}

const settingsTypes = [
  ['location', 'locationType'], ['schedule', 'scheduleType'], ['override', 'overrideType'], ['reviewers', 'reviewersType']
];
const minuteClock = value => String(Math.floor(value % 1440 / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0');
const clockMinute = value => value ? value.split(':').reduce((minutes, part) => minutes * 60 + Number(part), 0) : null;

function renderSettings(section, data) {
  const form = node('form', null, 'card');
  const draftKey = 'dice.attendance.settings.' + session.id;
  const draft = stored(sessionStorage, draftKey);
  const type = select(settingsTypes.map(([kind, key]) => [kind, tr(key)]), draft?.kind ?? 'location');
  const fields = node('div');
  fields.className = 'card';
  const feedback = node('p');
  feedback.setAttribute('role', 'alert');
  const preview = button('preview');
  preview.type = 'submit';
  const output = node('section', null, 'card');
  output.hidden = true;
  const setup = node('section', null, 'card');
  setup.append(node('h2', tr('setupReadiness')));
  const steps = node('ol');
  for (const key of ['setupLocations', 'setupSchedules', 'setupAssignments', 'setupReviewers', 'setupPreview', 'setupVerify']) {
    steps.append(node('li', tr(key)));
  }
  setup.append(steps);
  const readiness = node('section', null, 'card');
  readiness.setAttribute('aria-live', 'polite');
  const showReadiness = value => readiness.replaceChildren(node('h3', tr('readinessCounts')), facts([
    ['readinessAsOf', value.date], ['employeesMissingSchedule', value.employeesMissingSchedule],
    ['departmentsMissingReviewer', value.departmentsMissingReviewer]
  ]));
  showReadiness(data.readiness);
  setup.append(readiness);
  let readinessRequest = 0;
  async function refreshReadiness(date) {
    const request = ++readinessRequest;
    readiness.replaceChildren(status('readinessLoading', true));
    try {
      const result = await api('/settings?date=' + encodeURIComponent(date));
      if (request === readinessRequest && setup.isConnected) showReadiness(result.readiness);
    } catch (error) {
      if (request !== readinessRequest || !setup.isConnected || authError(error)) return;
      const problem = status(error.status ? error.message : 'failure');
      problem.setAttribute('role', 'alert');
      readiness.replaceChildren(problem, button('retry', () => void refreshReadiness(date)));
    }
  }
  const tabs=node('div',null,'actions attendance-setting-tabs');
  const refreshTabs=()=>{for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.kind===type.value));};
  for(const [kind,key] of settingsTypes){const b=button(key,()=>{type.value=kind;type.dispatchEvent(new Event('change'));});b.dataset.kind=kind;tabs.append(b);}
  type.addEventListener('change',refreshTabs);refreshTabs();
  form.append(tabs,label('target', type), fields, preview, feedback, output);
  section.replaceChildren(setup, form);
  const versions = node('section', null, 'card');
  versions.append(node('h2', tr('settingsHistory')));
  if (!data.versions.length) versions.append(status('empty'));
  for (const entry of data.versions) {
    versions.append(node('p', tr(settingsTypes.find(([kind]) => kind === entry.kind)[1]) + ' · ' +
      entry.target + ' · ' + entry.effective_from + ' · ' + tr('version') + ' ' + entry.revision));
  }
  section.append(versions);
  const latest = (kind, target) => data.versions.find(row => row.kind === kind && row.target === target);
  const effective = (kind, target, date) => data.versions.filter(row =>
    row.kind === kind && row.target === target && row.effective_from <= date)
    .sort((a, b) => b.effective_from.localeCompare(a.effective_from) || b.revision - a.revision)[0]?.value;
  const locationIds = [...new Set(data.versions.filter(row => row.kind === 'location').map(row => row.target))];
  let buildPayload;
  function availableSites(date) {
    return locationIds.map(id => [id, effective('location', id, date)])
      .filter(([, value]) => value?.active).map(([id, value]) => [id, value.name]);
  }
  function multiselect(name, list, selected = []) {
    const fieldset = node('fieldset');
    fieldset.append(node('legend', tr(name)));
    const choices = list.map(([id, name]) => {
      const toggle = input('checkbox');
      toggle.checked = selected.includes(id);
      const item = node('label');
      item.append(toggle, node('span', name));
      fieldset.append(item);
      return { id, toggle };
    });
    return { fieldset, values: () => choices.filter(choice => choice.toggle.checked).map(choice => choice.id) };
  }
  function formFields(saved) {
    output.hidden = true;
    feedback.textContent = '';
    const kind = type.value;
    const date = input('date', saved?.effectiveFrom ?? today.today);
    date.required = true;
    date.min = today.today;
    const location = kind === 'location';
    const review = kind === 'reviewers';
    const targetOptions = review ? data.departments : data.employees;
    const target = location ? input('text') : select([['', tr('choose')], ...targetOptions.map(item => [item.id, item.name])], '');
    target.value = saved?.target?.split('/')[0] ?? '';
    target.required = true;
    if (location) { target.setAttribute('list', 'known-locations'); target.pattern = '[a-zA-Z0-9][a-zA-Z0-9_\\-]{0,79}'; }
    const locations = node('datalist');
    locations.id = 'known-locations';
    for (const site of locationIds) { const option = node('option'); option.value = site; locations.append(option); }
    const values = node('div', null, 'card');
    fields.replaceChildren(label('effectiveFrom', date), label(location ? 'locationId' : review ? 'department' : 'employee', target), values);
    if (location) fields.append(locations);
    const key = () => kind === 'override' ? target.value + '/' + date.value : target.value;
    function loadValues(draftedValue) {
      output.hidden = true;
      values.replaceChildren();
      const previous = draftedValue ?? effective(kind, key(), date.value);
      let makeValue;
      if (location) {
        const name = input('text', previous?.name);
        name.required = true;
        name.maxLength = 100;
        const enabled = select([['yes', tr('active')], ['no', tr('off')]], previous?.active === false ? 'no' : 'yes');
        values.append(label('locationName', name), label('status', enabled));
        makeValue = () => ({ name: name.value, active: enabled.value === 'yes' });
      } else if (review) {
        const departments = new Map(data.departments.map(department => [department.id, department.name]));
        const candidate = person => [person.id, [person.name, departments.get(person.department)].filter(Boolean).join(' · ')];
        const eligible = data.employees.map(candidate);
        const options = [['', tr('reviewerMissing')], ...eligible];
        const primary = select(options, previous?.primary ?? '');
        const alternate = select(options, previous?.alternate ?? '');
        const operators = multiselect('operators', eligible, previous?.operators);
        const exporters = multiselect('exporters', eligible, previous?.exporters);
        values.append(label('reviewer', primary), label('alternate', alternate), operators.fieldset, exporters.fieldset);
        makeValue = () => ({ primary: primary.value || null, alternate: alternate.value || null,
          operators: operators.values(), exporters: exporters.values() });
      } else {
        const working = select([['yes', tr('workday')], ['no', tr('off')]], previous?.workday === false ? 'no' : 'yes');
        const start = input('time', previous?.start != null ? minuteClock(previous.start) : '');
        const end = input('time', previous?.end != null ? minuteClock(previous.end) : '');
        const overnight = input('checkbox');
        overnight.checked = previous?.end >= 1440;
        const weekdayOptions = Array.from({ length: 7 }, (_, i) => [i,
          new Intl.DateTimeFormat(language(), { weekday: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 11, 20 + i)))]);
        const weekdays = multiselect('weekdays', weekdayOptions, previous?.weekdays);
        const holiday = input('text', previous?.holidays?.join(', ') ?? '');
        const sites = multiselect('location', availableSites(date.value), previous?.locations);
        const breaks = node('div', null, 'card');
        const breakInputs = [];
        function addBreak(pair) {
          const row = node('div', null, 'filters');
          const from = input('time', pair?.[0] != null ? minuteClock(pair[0]) : '');
          const to = input('time', pair?.[1] != null ? minuteClock(pair[1]) : '');
          from.required = to.required = working.value === 'yes';
          const entry = { from, to };
          row.append(label('breakStart', from), label('breakEnd', to), button('removeBreak', () => {
            breakInputs.splice(breakInputs.indexOf(entry), 1);
            output.hidden = true;
            row.remove();
          }));
          breakInputs.push(entry);
          breaks.append(row);
        }
        breaks.append(button('addBreak', () => { output.hidden = true; addBreak(); }));
        for (const pair of previous?.breaks ?? []) addBreak(pair);
        const updateRequired = () => {
          const on = working.value === 'yes';
          start.required = end.required = on;
          for (const pair of breakInputs) pair.from.required = pair.to.required = on;
        };
        working.onchange = updateRequired;
        updateRequired();
        values.append(label('workday', working), actions(label('start', start), label('end', end), label('nextDay', overnight)));
        if (kind === 'schedule') values.append(weekdays.fieldset, label('holidays', holiday));
        values.append(sites.fieldset, breaks);
        makeValue = () => {
          const begins = clockMinute(start.value);
          const ending = clockMinute(end.value);
          const isWork = working.value === 'yes';
          return { workday: isWork, start: begins, end: ending === null ? null : ending + (overnight.checked ? 1440 : 0),
            breaks: isWork ? breakInputs.map(({ from, to }) => {
              let a = clockMinute(from.value);
              let b = clockMinute(to.value);
              if (overnight.checked && a !== null && a < begins) a += 1440;
              if (overnight.checked && b !== null && b < begins) b += 1440;
              return [a, b];
            }) : [],
            weekdays: weekdays.values(), holidays: holiday.value.split(',').map(value => value.trim()).filter(Boolean),
            locations: sites.values() };
        };
      }
      buildPayload = () => ({ kind, target: key(), effectiveFrom: date.value,
        baseRevision: latest(kind, key())?.revision ?? 0, value: makeValue() });
    }
    date.onchange = () => { loadValues(); storeDraft(); void refreshReadiness(date.value); };
    target.onchange = () => { loadValues(); storeDraft(); };
    loadValues(saved?.value);
  }
  function storeDraft() {
    const payload = buildPayload();
    if (payload.kind === type.value) write(sessionStorage, draftKey, payload);
  }
  form.oninput = () => { output.hidden = true; storeDraft(); };
  type.onchange = () => { formFields(); storeDraft(); };
  formFields(draft);

  function describe(value) {
    if (!value) return '—';
    if (value.name) return value.name + ' · ' + tr(value.active ? 'active' : 'off');
    if (Object.hasOwn(value, 'primary')) return [
      tr('reviewer') + ' · ' + (value.primary ?? tr('reviewerMissing')),
      tr('alternate') + ' · ' + (value.alternate ?? '—'),
      tr('operators') + ' · ' + (value.operators.join(', ') || '—'),
      tr('exporters') + ' · ' + (value.exporters.join(', ') || '—')
    ].join('\n');
    const days = value.weekdays?.map(day => new Intl.DateTimeFormat(language(), { weekday: 'short', timeZone: 'UTC' })
      .format(new Date(Date.UTC(2026, 11, 20 + day)))).join(', ');
    return [
      value.workday ? minuteClock(value.start) + ' – ' + minuteClock(value.end) + (value.end >= 1440 ? ' (+1)' : '') : tr('off'),
      [days, value.holidays?.join(', ')].filter(Boolean).join(' · '),
      value.breaks?.map(([start, end]) => minuteClock(start) + ' – ' + minuteClock(end)).join(' · '),
      value.locations?.join(', ')
    ].filter(Boolean).join('\n');
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const payload = buildPayload();
    feedback.textContent = '';
    try {
      const result = await api('/settings/preview', { method: 'POST', body: payload });
      if (!form.isConnected || JSON.stringify(buildPayload()) !== JSON.stringify(payload)) return;
      const before = node('p', describe(result.prior), 'preview-values');
      const after = node('p', describe(result.value), 'preview-values');
      const save = button('save', async () => {
        save.disabled = true;
        try {
          await submitOperation('settings.' + payload.kind + '.' + payload.target, '/settings', payload);
          write(sessionStorage, draftKey, null);
          await refreshToday();
          notify('settingsSaved');
          await loadView();
        } catch (failure) { if (!authError(failure)) feedback.textContent = tr(failure.message); }
        finally { save.disabled = false; }
      }, true);
      output.replaceChildren(node('h3', tr('beforeValue')), before, node('h3', tr('afterValue')), after,
        facts([['effectiveFrom', result.effectiveFrom], ['affected', result.affectedCount]]), actions(save));
      output.hidden = false;
      save.focus();
    } catch (error) { if (!authError(error)) feedback.textContent = tr(error.message); }
  };
}

async function start() {
  applyPreferences();
  if ('serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/workplace/worker.js', { scope: '/workplace' }).catch(() => {});
  }
  const handoff = stored(sessionStorage, handoffKey);
  write(sessionStorage, handoffKey, null);
  const storedSession = stored(sessionStorage, sessionKey);
  let webToken;
  if (!embedded && document.querySelector('[data-workplace-test-leave]')) {
    try { webToken = sessionStorage.getItem(webSessionKey); } catch {}
  }
  if (!handoff && /^[a-f0-9]{64}$/.test(webToken ?? '') && webToken !== storedSession?.token) {
    try {
      const data = await api('/today', { auth: { token: webToken } });
      session = { id: data.employee.id, token: webToken, expiresAt: data.expiresAt };
      await connect();
    } catch (error) {
      clearMatchingWebSession(error.status === 401 ? { token: webToken } : null);
      resetIdentity();
      renderLogin(error.network ? 'offlineFirst' : 'signInAgain');
    }
    return;
  }
  if (handoff?.id && handoff?.token) {
    session = { id: handoff.id, token: handoff.token };
    const same = storedSession?.id === handoff.id && storedSession?.token === handoff.token;
    if (same) session.expiresAt = storedSession.expiresAt;
    await connect(same ? storedSession.context : undefined);
  } else if (storedSession?.id && storedSession?.token && Date.now() < storedSession.expiresAt) {
    const { context, ...auth } = storedSession;
    session = auth;
    await connect(context);
  } else {
    write(sessionStorage, sessionKey, null);
    renderLogin(storedSession ? (!navigator.onLine ? 'expiredOffline' : 'signInAgain') : undefined);
  }
}
window.addEventListener('pageshow', event => {
  if (!event.persisted || !session) return;
  const saved = stored(sessionStorage, sessionKey);
  if (saved?.id !== session.id || saved.token !== session.token || !(Date.now() < saved.expiresAt)) {
    resetIdentity();
    renderLogin('signInAgain');
    return;
  }
  void connect(saved.context);
});
window.diceAttendanceResume = async handoff => {
  applyPreferences();
  if (handoff?.id && handoff?.token && (!session || session.id !== handoff.id || session.token !== handoff.token)) {
    resetIdentity();
    session = { id: handoff.id, token: handoff.token };
    await connect();
    return;
  }
  if (session) { await loadView(); if (detailId) await openDetail(detailId); }
};
void start();
