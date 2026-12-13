import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import test from 'node:test';
import vm from 'node:vm';
import {captureClock,markup,mount,projectedTasks,setup,today,web} from './uiqa-neon-004-fixture.mjs';

const require=createRequire(import.meta.url);
const {parseHTML}=require(process.env.LINKEDOM_PATH||'/opt/homebrew/lib/node_modules/openclaw/node_modules/linkedom');

test('Tasks service projects deadlines at the capture clock and across local midnight',async()=>{
 const current=await projectedTasks(today);
 const previous=await projectedTasks(captureClock);
 assert.equal(current.yesterday.display_status,'overdue');
 assert.equal(current.tomorrow.display_status,'active');
 assert.equal(current.now.display_status,'active');
 assert.equal(current.held.display_status,'hold');
 assert.equal(current.done.display_status,'done');
 assert.equal(current.summary.summary_only,true);
 assert.equal(current.summary.display_status,undefined);
 for(const id of ['capturedSunday','capturedMonday']){
  assert.equal(previous[id].display_status,'active');
  assert.equal(current[id].display_status,'overdue');
 }
});

test('Tasks board preserves status, permission, selection, focus and scrolling',async()=>{
 const {window,document}=parseHTML(markup);
 const {HTMLElement,HTMLSelectElement}=window;
 const value=Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value');
 if(!value.set)Object.defineProperty(HTMLSelectElement.prototype,'value',{
  ...value,set(v){for(const option of this.options)option.toggleAttribute('selected',option.value===v)}
 });
 Object.defineProperty(document,'activeElement',{value:document.body,writable:true});
 HTMLElement.prototype.focus=function(){document.activeElement=this};
 const reveals=[];
 HTMLElement.prototype.scrollIntoView=function(options){
  reveals.push({id:this.dataset.taskId,block:options.block,pages:document.getElementById('tasks-pager').textContent});
 };
 const context=vm.createContext({window,document,matchMedia:()=>({matches:true}),fixtureRows:await projectedTasks(today)});
 vm.runInContext(setup+"\nconst t=s=>s,uiLanguage=()=> 'en';",context);
 for(const name of ['tasks-management-ui.js','tasks-ui.js'])vm.runInContext(web(name),context);
 vm.runInContext('('+mount+')(fixtureRows)',context);
 const one=selector=>document.querySelector(selector);
 const row=id=>one('[data-task-id="'+id+'"]');
 const list=one('#tasks-list');
 one('.task-view-switch button:last-child').onclick();
 assert.equal(row('yesterday').closest('.task-board-column').dataset.status,'overdue');
 assert.equal(row('tomorrow').closest('.task-board-column').dataset.status,'active');
 assert.equal(row('summary').draggable,false);
 assert.equal(row('yesterday').draggable,true);
 assert.equal(vm.runInContext("taskBoardMoveAction(fixtureRows.summary,'hold',true)",context),null);
 assert.equal(vm.runInContext("taskBoardMoveAction(fixtureRows.yesterday,'hold',true)",context),'hold');
 const dataTransfer={setData(){}};
 const drag=(target,type)=>{
  const e=new window.Event(type,{bubbles:true,cancelable:true});
  e.dataTransfer=dataTransfer;
  target.dispatchEvent(e);
  return e;
 };
 const hold=one('[data-status=hold]');
 drag(row('yesterday'),'dragstart');
 assert.equal(drag(hold,'dragover').defaultPrevented,true);
 assert.equal(drag(hold,'drop').defaultPrevented,true);
 assert.equal(JSON.stringify(window.fixtureMoves),'[{"id":"yesterday","action":"hold"}]');
 drag(row('summary'),'dragstart');
 assert.equal(drag(hold,'drop').defaultPrevented,false);
 assert.equal(window.fixtureMoves.length,1);
 list.scrollLeft=54;
 row('last').focus();
 row('last').onclick();
 assert.equal(document.activeElement,row('last'));
 assert.equal(row('last').getAttribute('aria-pressed'),'true');
 assert.equal(list.scrollLeft,54);
 assert.equal(one('#tasks-detail h2').textContent,'Last fixture task');
 one('.task-view-switch button:first-child').onclick();
 assert.equal(list.dataset.presentation,'list');
 assert.equal(document.activeElement,one('.task-view-switch button:first-child'));
 assert.deepEqual(reveals,[{id:'last',block:'nearest',pages:'Previous page1 / 2Next page'}]);
 row('yesterday').onclick();
 assert.equal(reveals.at(-1).id,'yesterday');
});
