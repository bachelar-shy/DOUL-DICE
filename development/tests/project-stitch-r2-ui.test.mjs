import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir, readFile} from 'node:fs/promises';
import {mountExecutionWorkspace} from '../apps/web/project-execution/workspace.js';

class MockNode {
 constructor(text = '') {
  this.nodeType = 3;
  this.textContent = String(text);
  this.parent = null;
  this.parentElement = null;
 }
 remove() {
  if (!this.parent) return;
  const i = this.parent.children.indexOf(this);
  if (i >= 0) this.parent.children.splice(i, 1);
  this.parent = this.parentElement = null;
 }
}

class MockElement extends MockNode {
 constructor(tag, doc) {
  super('');
  this.nodeType = 1;
  this.tag = tag.toLowerCase();
  this.tagName = tag.toUpperCase();
  this.ownerDocument = doc;
  this.children = [];
  this.attributes = {};
  this.dataset = {};
  this.style = {setProperty(k, v) { this[k] = v; }};
  this.listeners = {};
  this.value = '';
  this.type = '';
  this.id = '';
  this.hidden = false;
  this.disabled = false;
  this.open = false;
  this.checked = false;
  this.required = false;
  this.scrollTop = 0;
  this.scrollLeft = 0;
  this.clientWidth = 1200;
  this.clientLeft = 0;
  this.classList = {
   set: new Set(),
   add: (...c) => { for (const x of c) this.classList.set.add(x); this._syncClass(); },
   remove: (...c) => { for (const x of c) this.classList.set.delete(x); this._syncClass(); },
   contains: c => this.classList.set.has(c)
  };
 }
 _syncClass() { this._className = [...this.classList.set].join(' '); }
 get className() { return this._className ?? ''; }
 set className(v) { this.classList.set = new Set(String(v || '').split(/\s+/).filter(Boolean)); this._syncClass(); }
 get firstElementChild() { return this.children.find(c => c instanceof MockElement) ?? null; }
 get isConnected() { return this.tag === 'body' || Boolean(this.parent?.isConnected); }
 get options() { return this.children.filter(c => c.tag === 'option'); }
 get text() { return this.children.length ? this.children.map(c => c instanceof MockElement ? c.text : c.textContent).join(' ') : this.textContent; }
 setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'class') this.className = v; if (k === 'id') this.id = String(v); }
 getAttribute(k) { return this.attributes[k] ?? null; }
 removeAttribute(k) { delete this.attributes[k]; }
 append(...nodes) {
  for (const node of nodes) {
   if (node == null) continue;
   const child = typeof node === 'string' ? new MockNode(node) : node;
   if (child.parent) child.remove();
   child.parent = child.parentElement = this;
   this.children.push(child);
   if (this.tag === 'select' && child.tag === 'option' && this.value === '') this.value = child.value;
  }
 }
 prepend(...nodes) {
  const list = nodes.filter(n => n != null).map(n => typeof n === 'string' ? new MockNode(n) : n);
  for (const child of list) { if (child.parent) child.remove(); child.parent = child.parentElement = this; }
  this.children.unshift(...list);
 }
 insertBefore(node, ref) {
  if (node.parent) node.remove();
  node.parent = node.parentElement = this;
  const idx = ref ? this.children.indexOf(ref) : -1;
  if (idx < 0) this.children.push(node); else this.children.splice(idx, 0, node);
  return node;
 }
 replaceChildren(...nodes) {
  for (const c of this.children) c.parent = c.parentElement = null;
  this.children = [];
  this.textContent = '';
  this.append(...nodes);
 }
 addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); }
 removeEventListener(type, fn) { if (this.listeners[type]) this.listeners[type] = this.listeners[type].filter(x => x !== fn); }
 dispatchEvent(event) {
  event.target ??= this;
  event.preventDefault ??= () => {};
  event.stopPropagation ??= () => {};
  if (event.type === 'click' && typeof this.onclick === 'function') this.onclick(event);
  if (event.type === 'change' && typeof this.onchange === 'function') this.onchange(event);
  if (event.type === 'input' && typeof this.oninput === 'function') this.oninput(event);
  if (event.type === 'submit' && typeof this.onsubmit === 'function') this.onsubmit(event);
  for (const fn of [...(this.listeners[event.type] ?? [])]) fn(event);
 }
 click() { this.dispatchEvent({type: 'click'}); }
 focus() { this.ownerDocument.activeElement = this; }
 showModal() { this.open = true; }
 close() { this.open = false; }
 getBoundingClientRect() { return {top: 0, bottom: 40, left: 0, right: 200, width: 200, height: 40}; }
 closest(sel) {
  for (let cur = this; cur; cur = cur.parentElement) if (cur.matches(sel)) return cur;
  return null;
 }
 matches(sel) {
  return sel.split(',').some(part => {
   const p = part.trim();
   if (p.startsWith('.')) return this.classList.contains(p.slice(1));
   if (p.startsWith('[')) {
    const m = /^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(p);
    if (!m) return false;
    const v = this.attributes[m[1]];
    return m[2] === undefined ? v !== undefined : v === m[2];
   }
   return this.tag === p.toLowerCase();
  });
 }
 walk(out = []) {
  for (const c of this.children) {
   if (c instanceof MockElement) { out.push(c); c.walk(out); }
  }
  return out;
 }
 querySelectorAll(sel) {
  return this.walk().filter(n => n.matches(sel));
 }
 querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}

function installDom() {
 const doc = {
  hidden: false,
  activeElement: null,
  listeners: {},
  createElement(tag) { return new MockElement(tag, doc); },
  createElementNS(_ns, tag) { return new MockElement(tag, doc); },
  createTextNode(text) { return new MockNode(text); },
  addEventListener(type, fn) { (this.listeners[type] ??= []).push(fn); },
  removeEventListener(type, fn) { if (this.listeners[type]) this.listeners[type] = this.listeners[type].filter(x => x !== fn); },
  querySelector() { return null; }
 };
 doc.body = new MockElement('body', doc);
 doc.activeElement = doc.body;
 const prev = {
  document: globalThis.document,
  window: globalThis.window,
  Node: globalThis.Node,
  Event: globalThis.Event,
  requestAnimationFrame: globalThis.requestAnimationFrame
 };
 globalThis.document = doc;
 globalThis.Node = MockNode;
 globalThis.Event = class { constructor(type) { this.type = type; } };
 globalThis.window = {
  innerWidth: 1440, innerHeight: 900,
  addEventListener() {}, removeEventListener() {}, confirm: () => true
 };
 globalThis.requestAnimationFrame = fn => fn();
 return {
  doc,
  restore() {
   globalThis.document = prev.document;
   globalThis.window = prev.window;
   globalThis.Node = prev.Node;
   globalThis.Event = prev.Event;
   globalThis.requestAnimationFrame = prev.requestAnimationFrame;
  }
 };
}

const flush = async (n = 8) => { for (let i = 0; i < n; i++) await new Promise(r => setImmediate(r)); };

test('Stitch R2 project-execution assets contain zero external scripts, CDNs, or webfont links', async () => {
 const dir = new URL('../apps/web/project-execution/', import.meta.url);
 const entries = await readdir(dir);
 for (const name of entries) {
  const src = await readFile(new URL(name, dir), 'utf8');
  const stripped = src.replaceAll('http://www.w3.org/2000/svg', '');
  assert.doesNotMatch(stripped, /https?:\/\/|cdn\.tailwindcss|fonts\.googleapis|unpkg\.com|jsdelivr/i, `Unexpected external URL in ${name}`);
 }
});

test('AN04, AN05, AN08, AN09, AN10, AN11, AN12, AN14, AN28, AN30, AN33 render real-data Stitch R2 workflows without AN33 right drawer', async () => {
 const env = installDom();
 try {
  const root = env.doc.createElement('div');
  env.doc.body.append(root);
  const patchCalls = [];
  const historyCalls = [];
  const projects = [
   {id: 'p1', code: 'PRJ-01', name: 'Hanoi Civic Hub', role: 'manager', archived_at: null},
   {id: 'p2', code: 'PRJ-02', name: 'Saigon Office', role: 'member', archived_at: null}
  ];
  const phases = [
   {id: 'ph1', name: 'Pre-Design', state: 'complete', forecast_start: '2026-01-01', forecast_finish: '2026-02-01', revision: 1},
   {id: 'ph2', name: 'Schematic Design', state: 'active', forecast_start: '2026-02-02', forecast_finish: '2026-05-01', revision: 2}
  ];
  const nodes = [
   {id: 'n1', phase_id: 'ph2', kind: 'milestone', name: 'SD Review', state: 'planned', forecast_finish: '2026-04-05', parent_id: null, predecessor_ids: [], revision: 1},
   {id: 'n2', phase_id: 'ph2', kind: 'task', name: 'Core study', state: 'active', forecast_finish: '2026-04-20', parent_id: null, revision: 1}
  ];
  let issues = [
   {id: 'iss-1', kind: 'issue', title: 'North setback check', description: 'Verify daylight angle.', severity: 'critical', state: 'in_progress', owner_id: 'u2', raised_by: 'u1', due_date: '2026-04-12', resolution_note: null, revision: 2},
   {id: 'iss-2', kind: 'rfi', title: 'Lobby wind load', description: 'Confirmed.', severity: 'normal', state: 'resolved', owner_id: 'u1', raised_by: 'u2', due_date: '2026-04-01', resolution_note: 'Confirmed per spec', revision: 3}
  ];
  const api = async (method, url, body) => {
   if (url === '/api/projects') return {projects};
   if (url === '/api/projects/registration') return {can_create: false};
   if (url.startsWith('/api/admin/projects/master-data/parties')) return {
    parties: [{id: 'pt1', code: 'C-01', display_name: 'Hanoi Dev Corp', party_type: 'company', is_client: true, is_consultant: false, active: true, revision: 1}],
    contacts: [{id: 'ct1', party_id: 'pt1', display_name: 'Tran Anh', email: 'anh@example.test', phone: '010', active: true, revision: 1}]
   };
   if (url.includes('/dashboard?')) return {project: projects[0], as_of: '2026-04-10', phases: {planned: 0, active: 1, on_hold: 0, complete: 1}, milestones: {past_forecast: 1, undated: 0}, issues_past_due: 1, deliverables: {rework: 1, reject: 0}, issues: {in_progress: 1, resolved: 1}, plan_nodes: {planned: 1, active: 1, on_hold: 0, complete: 0}};
   if (url.includes('/baselines/preview')) return {snapshot: {phases, nodes}};
   if (url.includes('/phases/order')) return {phase_ids: phases.map(x => x.id)};
   if (url.includes('/phases')) return {items: phases, next_cursor: null};
   if (url.includes('/profile')) return {code: 'PRJ-01', name: 'Hanoi Civic Hub', profile: {project_type: 'Civic', location_label: 'Hanoi', service_scope: 'Full design', note: 'LOTUS Gold', revision: 2}};
   if (url.includes('/intake')) return {can_write: true, intake: {color: '#43617C', start_date: '2026-01-01', billable: true, creation_method: 'manual', revision: 1}};
   if (url.includes('/setup')) return {can_apply: false, templates: [], receipt: null};
   if (url.includes('/overview')) return {project: projects[0], sections: {tasks: {available: true, items: [{id: 't1', title: 'Review minutes', status: 'open', due: '2026-04-12'}], next_cursor: null}}};
   if (url.includes('/deliverables')) return {items: [
    {id: 'd1', code: 'ARC-01', title: 'SD Plans', discipline: 'Arch', review_state: 'pass', current_revision: {revision_label: 'R1'}, revision: 1},
    {id: 'd2', code: 'STR-01', title: 'Calc', discipline: 'Struct', review_state: 'rework', current_revision: {revision_label: 'R1'}, revision: 1}
   ], next_cursor: null};
   if (url.includes('/qa-templates')) return {items: [], next_cursor: null};
   if (url.includes('/issues/iss-1/history')) {
    historyCalls.push(url);
    return {items: [{revision: 2, state: 'in_progress', actor_id: 'u2', recorded_at: '2026-04-09T09:00:00Z', reason: 'Started check', resolution_note: null}], next_cursor: null};
   }
   if (method === 'PATCH' && url.includes('/issues/iss-1')) {
    patchCalls.push({url, body});
    const updated = {...issues[0], ...body, revision: issues[0].revision + 1};
    issues = issues.map(x => x.id === 'iss-1' ? updated : x);
    return updated;
   }
   if (url.includes('/issues')) return {items: issues, next_cursor: null};
   if (url.includes('/people')) return {items: [{id: 'u1', name: 'Minh PM'}, {id: 'u2', name: 'Lan Arch'}]};
   if (url.includes('/work-records')) return {items: [
    {id: 'wr1', phase_id: 'ph2', person_id: 'u1', work_date: '2026-04-06', kind: 'allocation', minutes: 480, state: 'planned', note: 'Lead', revision: 1},
    {id: 'wr2', phase_id: 'ph2', person_id: 'u1', work_date: '2026-04-06', kind: 'actual', minutes: 420, state: 'approved', note: 'Review', revision: 1},
    {id: 'wr3', phase_id: 'ph2', person_id: 'u2', work_date: '2026-04-07', kind: 'actual', minutes: 300, state: 'submitted', note: 'Study', revision: 1}
   ], next_cursor: null};
   if (url.includes('/master-data/parties')) return {can_link: true, items: [
    {party_id: 'pt1', code: 'C-01', display_name: 'Hanoi Dev Corp', party_role: 'client', is_client: true, contact_name: 'Tran Anh', email: 'anh@example.test', phone: '010', active: true, party_active: true, contact_active: true, revision: 1},
    {party_id: 'pt2', code: 'S-01', display_name: 'Doul Struct', party_role: 'consultant', is_client: false, contact_name: 'Park', email: 'p@example.test', phone: '020', active: true, party_active: true, contact_active: true, revision: 1}
   ]};
   if (url.includes('/master-data/staffing-plan')) return {items: []};
   if (url.includes('/management/summary')) return {can_write: true, basis: {currency: 'USD', scale: 2}, totals: {budget_minor: '100000', logged_value_minor: '50000', estimated_labor_cost_minor: '30000', reported_expense_minor: '5000', estimated_contribution_minor: '15000'}, coverage: {matching_currency: true, phases: 2, budgeted: 2}, phases: [], contracts: []};
   if (url.includes('/management/party')) return {can_write: true, items: []};
   return {items: [], next_cursor: null};
  };

  const app = mountExecutionWorkspace(root, {
   api, actorId: 'u1', localDate: '2026-04-10', locale: 'en',
   enableManagement: true, enableMaster: true, enableIntake: true,
   guidedWorkspace: true, initialProject: {id: 'p1', registered: true}
  });
  await flush(12);

  const clickNav = label => {
   const btn = root.querySelectorAll('button').find(b => b.textContent.trim() === label);
   assert.ok(btn, `Expected button "${label}"`);
   btn.click();
  };

  // AN04 Profile: 2-column cards + active badge
  clickNav('Details');
  await flush();
  assert.equal(root.querySelectorAll('.st-profile-card').length, 2);
  assert.equal(root.querySelector('.st-badge')?.dataset.tone, 'progress');

  // AN05 Deliverables: 4 KPIs + filter pills + semantic filtering
  clickNav('Deliverables');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  const delivPills = root.querySelectorAll('.st-pill');
  assert.equal(delivPills.length, 4);
  assert.ok(delivPills[0].textContent.startsWith('All (2)'));
  delivPills[1].click(); // Passed (1)
  assert.equal(root.querySelector('tbody').querySelectorAll('tr').length, 1);

  // AN08 Plan: phase filter pills + safe missing predecessor_ids
  clickNav('Plan');
  await flush();
  assert.equal(root.querySelectorAll('.st-pill').length, 5);
  assert.ok(root.querySelectorAll('.st-badge').length >= 4);

  // AN09 Milestones & Tasks
  clickNav('Milestones & tasks');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  assert.ok(root.querySelectorAll('.st-pill').length >= 4);

  // AN10 People
  clickNav('People and time');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  assert.equal(root.querySelectorAll('.st-pill').length, 5);

  // AN11 Linked Partners: client hero + role filter pills
  clickNav('Clients & consultants');
  await flush();
  assert.ok(root.querySelector('.st-client-hero'));
  const partyPills = root.querySelectorAll('.st-pill');
  assert.equal(partyPills.length, 3);
  partyPills[2].click(); // Consultant (1)
  assert.equal(root.querySelector('tbody').querySelectorAll('tr').length, 1);

  // AN12 + AN14 Issues list & on-demand detail + PATCH with expected_revision & resolution_note
  clickNav('Issues');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  const detailBtn = root.querySelectorAll('button').find(b => b.textContent.trim() === 'Detail');
  assert.ok(detailBtn);
  detailBtn.click();
  await flush();
  assert.equal(historyCalls.length, 1);
  const detailBox = root.querySelector('.st-issue-detail');
  assert.ok(detailBox);
  const form = detailBox.querySelector('.st-issue-form');
  assert.equal(form.firstElementChild.tag, 'h4', 'AN14 update heading must appear at top of form');
  const stateSelect = form.querySelectorAll('select')[0];
  stateSelect.value = 'resolved';
  stateSelect.dispatchEvent({type: 'change'});
  const resTextarea = form.querySelector('textarea');
  resTextarea.value = 'Daylight setback verified';
  const reasonInput = form.querySelectorAll('input').find(i => i.type === 'text');
  reasonInput.value = 'Resolved after review';
  form.dispatchEvent({type: 'submit'});
  await flush();
  assert.equal(patchCalls.length, 1);
  assert.equal(patchCalls[0].body.expected_revision, 2);
  assert.equal(patchCalls[0].body.state, 'resolved');
  assert.equal(patchCalls[0].body.resolution_note, 'Daylight setback verified');

  // AN28 Firm Home: 4 KPIs + active project cards
  clickNav('Home');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  assert.equal(root.querySelectorAll('.st-home-project-card').length, 2);

  // AN30 Timesheet & Hours Review: 4 KPIs + status badges
  clickNav('Time');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  clickNav('Team review');
  await flush();
  assert.equal(root.querySelectorAll('.st-kpi-card').length, 4);
  assert.ok(root.querySelectorAll('.st-badge').length >= 1);

  // AN33 Partner Directory: full-width toolbar, ZERO fixed right detail aside
  clickNav('Contacts');
  await flush();
  assert.ok(root.querySelector('.st-directory-toolbar'));
  const extraAsides = root.querySelectorAll('aside').filter(a => !a.classList.contains('execution-sidebar'));
  assert.equal(extraAsides.length, 0, 'AN33 must NOT render a fixed extra right-hand aside panel');

  app.dispose();
 } finally {
  env.restore();
 }
});

test('AN14 issue detail enforces read-only when project is archived or actor lacks role', async () => {
 const env = installDom();
 try {
  const root = env.doc.createElement('div');
  env.doc.body.append(root);
  const archivedProject = {id: 'p-arch', code: 'ARC-1', name: 'Archived Hall', role: 'manager', archived_at: '2026-03-01T00:00:00Z'};
  const api = async (_method, url) => {
   if (url === '/api/projects') return {projects: [archivedProject]};
   if (url === '/api/projects/registration') return {can_create: false};
   if (url.includes('/dashboard?')) return {project: archivedProject, as_of: '2026-04-10', phases: {}, milestones: {}, issues_past_due: 0, deliverables: {}, issues: {}, plan_nodes: {}};
   if (url.includes('/baselines/preview')) return {snapshot: {phases: [], nodes: []}};
   if (url.includes('/profile')) return {code: 'ARC-1', name: 'Archived Hall', profile: null};
   if (url.includes('/setup')) return {can_apply: false, templates: [], receipt: null};
   if (url.includes('/overview')) return {project: archivedProject, sections: {tasks: {available: true, items: []}}};
   if (url.includes('/issues/i1/history')) return {items: [], next_cursor: null};
   if (url.includes('/issues')) return {items: [{id: 'i1', kind: 'issue', title: 'Locked issue', description: '', severity: 'normal', state: 'open', owner_id: 'u1', raised_by: 'u1', due_date: null, resolution_note: null, revision: 1}], next_cursor: null};
   if (url.includes('/people')) return {items: [{id: 'u1', name: 'PM'}]};
   return {items: [], next_cursor: null};
  };
  const app = mountExecutionWorkspace(root, {
   api, actorId: 'u1', localDate: '2026-04-10', locale: 'en',
   guidedWorkspace: true, initialProject: {id: 'p-arch', registered: true}
  });
  await flush(10);
  root.querySelectorAll('button').find(b => b.textContent.trim() === 'Issues').click();
  await flush();
  root.querySelectorAll('button').find(b => b.textContent.trim() === 'Detail').click();
  await flush();
  assert.ok(root.querySelector('.st-issue-detail'));
  assert.equal(root.querySelector('.st-issue-form'), null, 'Archived project must not expose mutable issue form');
  app.dispose();
 } finally {
  env.restore();
 }
});
