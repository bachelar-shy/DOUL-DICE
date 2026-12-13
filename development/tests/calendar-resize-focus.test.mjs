import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import {mountCalendar} from '../apps/web/calendar/calendar-ui.js';
import {calendar,clock,events,zone} from '../../residual-output/fixtures.mjs';

const {parseHTML}=createRequire(import.meta.url)(process.env.LINKEDOM_PATH||'/opt/homebrew/lib/node_modules/openclaw/node_modules/linkedom');

async function mountGrid(t){
 const {document,window}=parseHTML('<html><body><main></main></body></html>');
 const root=document.querySelector('main');
 let resize;
 class ResizeObserver {
  constructor(callback){resize=callback}
  observe(){}
  disconnect(){}
 }
 Object.assign(globalThis,{document,window,ResizeObserver});
 t.after(()=>{for(const key of ['document','window','ResizeObserver'])delete globalThis[key]});
 let focusOptions;
 t.mock.method(window.HTMLElement.prototype,'focus',function(options){
  document.activeElement=this;
  focusOptions=options;
 });
 const items=events.map((e,i)=>({...e,id:'same"id',occurrenceKey:'occ-'+i,canEditOccurrence:true}));
 const fixture=calendar(items);
 const ui=mountCalendar(root,{now:()=>new Date(clock),zone,onOpenSettings(){},
  api:async(method,path)=>fixture.read({method,url:new URL(path,'http://127.0.0.1')})});
 t.after(()=>ui.dispose());
 await new Promise(resolve=>setImmediate(resolve));
 const grid=root.querySelector('.dc-grid');
 assert.deepEqual(fixture.denied,[]);
 assert.equal(grid.dataset.mode,'week',root.querySelector('.dc-status').textContent);
 const setWidth=width=>{
  Object.defineProperty(grid,'clientWidth',{configurable:true,value:width});
  resize();
 };
 setWidth(1200);
 return {root,grid,fixture,ui,items,setWidth,options:()=>focusOptions};
}

test('desktop lane redraw keeps the same occurrence and control focused without scrolling',async t=>{
 const {grid,fixture,ui,items,setWidth,options}=await mountGrid(t);
 grid.scrollTop=312;
 for(const [selector,width] of [['.dc-event',800],['.dc-resize-handle',1200]]){
  const before=grid.querySelectorAll(selector);
  assert.equal(before.length,2);
  before[1].focus();
  setWidth(width);
  const after=grid.querySelectorAll(selector);
  assert.ok(!before[1].isConnected);
  assert.ok(document.activeElement===after[1],selector+' lost its occurrence on redraw');
  assert.deepEqual(options(),{preventScroll:true});
  assert.equal(grid.scrollTop,312);
 }
 items.push({...events[1],id:'third'});
 await ui.refresh();
 grid.querySelectorAll('.dc-event')[1].focus();
 setWidth(800);
 assert.ok(document.activeElement===grid.querySelector('.dc-overflow-events'));
 setWidth(1200);
 assert.ok(document.activeElement===grid.querySelectorAll('.dc-event')[1]);
 assert.deepEqual(fixture.denied,[]);
});

test('desktop controls project the same Tuesday through day, month, week and Today',async t=>{
 const {root,grid,fixture}=await mountGrid(t);
 const select=async selector=>{
  root.querySelector(selector).click();
  await new Promise(resolve=>setImmediate(resolve));
 };
 const check=(anchor,mode,count)=>{
  assert.equal(grid.dataset.anchor,anchor);
  assert.equal(grid.dataset.mode,mode.toLowerCase());
  assert.equal(root.querySelector('.dc-modes [aria-pressed=true]').textContent,mode);
  assert.equal(root.querySelector('.dc-mini-day[aria-pressed=true]').getAttribute('aria-label'),anchor);
  assert.equal(grid.querySelectorAll('.dc-day').length,count);
 };
 const day='2026-12-08';
 check(day,'Week',7);
 for(const [index,mode,count] of [[1,'Day',1],[3,'Month',35],[2,'Week',7]]){
  await select('.dc-modes button:nth-child('+index+')');
  check(day,mode,count);
  assert.equal(grid.querySelectorAll('.dc-day[data-date="2026-12-08"] .dc-event').length,2);
 }
 await select('.dc-mini-day[aria-label="2026-12-31"]');
 await select('.dc-date-arrow[aria-label=Next]');
 check('2027-01-07','Week',7);
 await select('.dc-date-arrow[aria-label=Previous]');
 check('2026-12-31','Week',7);
 await select('.dc-today');
 check(day,'Week',7);
 assert.ok(grid.querySelector('.dc-day[data-today=true] .dc-current-time'));
 assert.deepEqual(fixture.denied,[]);
});
