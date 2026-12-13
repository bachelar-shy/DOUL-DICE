// Focused unit regression for staffing/timesheet sticky row-header scroll-padding,
// compact card layout reset, and workspace.dispose() class cleanup.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {mountExecutionWorkspace} from '../apps/web/project-execution/workspace.js';

test('workspace.css guards sticky row headers with scroll-padding-left and resets mobile card layout under 600px', async () => {
 const css = await readFile(new URL('../apps/web/project-execution/workspace.css', import.meta.url), 'utf8');
 const staffSticky = css.match(/\.mono-staffing\s+\.rea-grid\s+tbody\s+th\{[^}]*max-width:(\d+)px/);
 assert.ok(staffSticky, 'staffing sticky th max-width rule must exist');
 const staffPad = css.match(/\.mono-staffing\.rea-grid-wrap\{[^}]*scroll-padding-left:(\d+)px/);
 assert.ok(staffPad, 'staffing grid wrapper must declare scroll-padding-left');
 assert.ok(Number(staffPad[1]) >= Number(staffSticky[1]), `staffing scroll-padding-left (${staffPad[1]}) must be >= th max-width (${staffSticky[1]})`);

 const baseStickyMax = css.match(/\.rea-grid\s+tbody\s+th\{[^}]*max-width:(\d+)px/);
 assert.ok(baseStickyMax, 'base sticky th max-width rule must exist');
 const timePad = css.match(/\.mono-timesheet\.rea-grid-wrap\{[^}]*scroll-padding-left:(\d+)px/);
 assert.ok(timePad, 'timesheet grid wrapper must declare scroll-padding-left');
 assert.ok(Number(timePad[1]) >= Number(baseStickyMax[1]), `timesheet scroll-padding-left (${timePad[1]}) must be >= th max-width (${baseStickyMax[1]})`);

 assert.match(css, /\.rea-grid-wrap\{scroll-padding-left:\d+px\}/);
 assert.match(css, /@media\(max-width:600px\)\{\.rea-reservations\s+\.rea-grid,\.mono-timesheet\s+\.rea-grid\{min-width:0\}\.mono-staffing\s+\.rea-grid\s+tbody\s+th,\.mono-timesheet\s+\.rea-grid\s+tbody\s+th,\.rea-grid\s+tbody\s+th,\.rea-grid\s+thead\s+th:first-child\{position:static;min-width:0;max-width:none\}\}/);
});

test('mountExecutionWorkspace.dispose clears shell grid classes so subsequent mounts are not squeezed into 64px/161px columns', async (t) => {
 const prev = {doc: globalThis.document, win: globalThis.window, node: globalThis.Node};
 class MiniEl {
  constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.dataset={};this.style={setProperty(){}};this._c=new Set();this.classList={add:(...xs)=>xs.forEach(x=>this._c.add(x)),remove:(...xs)=>xs.forEach(x=>this._c.delete(x)),contains:x=>this._c.has(x)}}
  get className(){return [...this._c].join(' ')}
  set className(v){this._c=new Set(String(v??'').split(/\s+/).filter(Boolean))}
  append(...ns){this.children.push(...ns)}
  insertBefore(n,ref){const i=this.children.indexOf(ref);if(i<0)this.children.push(n);else this.children.splice(i,0,n)}
  replaceChildren(...ns){this.children=[...ns]}
  querySelector(){return null}
  querySelectorAll(){return []}
  setAttribute(k,v){this.attributes[k]=String(v)}
  addEventListener(){}
  removeEventListener(){}
 }
 const root = new MiniEl('main');
 globalThis.document = {body: root, activeElement: root, hidden: false, createElement: tag => new MiniEl(tag), createTextNode: s => ({text: s}), addEventListener(){}, removeEventListener(){}};
 globalThis.window = {addEventListener(){}, removeEventListener(){}};
 globalThis.Node = MiniEl;
 t.after(() => { globalThis.document = prev.doc; globalThis.window = prev.win; globalThis.Node = prev.node; });

 const app = mountExecutionWorkspace(root, {api: async () => ({projects: []}), actorId: 'mgr', localDate: '2026-12-13', guidedWorkspace: true, enableManagement: true});
 try {
  assert.equal(root.classList.contains('dice-execution'), true);
  assert.equal(root.classList.contains('execution-guided'), true);
  assert.equal(root.classList.contains('execution-monograph'), true);
 } finally {
  app.dispose();
 }
 assert.equal(root.classList.contains('dice-execution'), false);
 assert.equal(root.classList.contains('execution-guided'), false);
 assert.equal(root.classList.contains('execution-monograph'), false);
 assert.equal(root.children.length, 0);
});
