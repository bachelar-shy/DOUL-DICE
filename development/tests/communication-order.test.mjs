import {test} from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {sample,id,view} from './communication-order-fixture.mjs';
import {parseViewQuery} from '../services/tasks/view-query.mjs';
const path='/api/tasks/view?scope=all&sort=custom';
const ordered=(ids,extra='',rows)=>view('A',path+extra,'POST',{order:ids},rows);
const ids=result=>result.tasks.map(r=>r.id);
test('Custom is a read over owned rows, before pagination, with stable fallback and no actor override',async()=>{
 const rows=[...sample('A',101),...sample('B')],order=[id(10001),id(101),id(404),id(2)];
 const first=await ordered(order,'',rows),second=await ordered(order,'&active_page=2',rows);
 assert.deepEqual(ids(first).slice(0,4),[101,2,1,3].map(id));
 assert.deepEqual(ids(second),[id(100)]);
 assert.deepEqual(first.active_page.custom_order,ids(first).concat(ids(second)));
 assert.deepEqual(ids(await view('B',path,'POST',{order:[id(2),id(1)]})),[10001,10002,10003].map(id));
 assert.deepEqual(ids(await view('A',path)),[1,2,3].map(id));
 assert.deepEqual(ids(await view('A',path.replace('custom','priority'))),[2,1,3].map(id));
 const narrowed=await ordered([id(3)],'&q=Task+2');
 assert.deepEqual(ids(narrowed),[id(2)]);assert.ok(!('custom_order'in narrowed.active_page));
});
test('reject malformed preferences, out-of-scope ranks and attempts to override the actor',async()=>{
 for(const order of [[id(1),id(1)],[null],['bad'],[{}],Array.from({length:801},(_,i)=>id(i))])
  await assert.rejects(ordered(order),{status:400});
 for(const body of [{actor:'B',order:[]},{order:null},{}])await assert.rejects(view('A',path,'POST',body),{status:400});
 for(const scope of ['assigned-to','assigned-by','project:'+id(1),'deleted','completed','today','calendar','linked'])
  assert.throws(()=>parseViewQuery(new URLSearchParams({scope,sort:'custom'})),{status:400});
 await assert.rejects(view('A',path.replace('custom','due'),'POST',{order:[]}),{status:400});
 assert.equal((await ordered([],'',sample('A',801))).active_page.custom_order,null);
 assert.ok(Buffer.byteLength(JSON.stringify({order:sample('A',800).map(x=>x.id)}))<32768);
});
const code=['tasks-ui','tasks-management-ui'].map(n=>readFileSync(new URL('../apps/web/v018/'+n+'.js',import.meta.url),'utf8')).join('\n');
function client(store,actor='A',rows=[...sample(),...sample('B')]){
 const controls={'tasks-error':{},'tasks-search':{value:''},'tasks-list':{querySelectorAll:()=>[]},'tasks-detail':{querySelectorAll:()=>[]}};
 const context={window:{},document:{documentElement:{dataset:{}},querySelector:()=>null,addEventListener(){}},$:id=>controls[id],
  person:{id:actor},uiLanguage:()=> 'en',t:x=>x,URLSearchParams,clearTimeout,localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},
  api:(p,m,d)=>view(actor,p,m,structuredClone(d),rows)};
 return runInNewContext(code+`
 renderTaskView=()=>{};
 nativeTasksEnabled=true;restoreTaskSort();
 ({load:loadTaskView,rows:taskRows,sort:()=>taskSort,move:reorderTask,eligible:customTaskRow,
  board(){taskPresentation='board';return loadTaskView()},
  setSort(s){taskSort=s;return loadTaskView()},
  setFilter(f){taskFilter=f;return loadTaskView()},
  setBusy(v){taskBusy=v},switchActor(){person={id:'B'}},error:()=>$('tasks-error').textContent})`,context)
}
test('List C,A,B persists after a fresh session, survives ordinary sorts and cannot affect B',async()=>{
 const store=new Map([['dice.tasks.order.v1:enabled:A','true']]),a=client(store);await a.load();
 const [first,,last]=a.rows();a.move(last,first,false);
 assert.deepEqual(a.rows().map(r=>r.id),[3,1,2].map(id));
 const next=client(store);await next.load();assert.equal(next.sort(),'custom');
 assert.deepEqual(next.rows().map(r=>r.id),[3,1,2].map(id));
 await next.setSort('due');assert.deepEqual(next.rows().map(r=>r.id),[1,2,3].map(id));
 assert.equal(next.eligible(next.rows()[0]),false);
 await next.setSort('custom');assert.deepEqual(next.rows().map(r=>r.id),[3,1,2].map(id));
 const b=client(store,'B');await b.load();assert.equal(b.sort(),'due');
 await b.setSort('custom');assert.deepEqual(b.rows().map(r=>r.id),[10001,10002,10003].map(id));
 b.move(b.rows()[0],b.rows()[2],true);assert.deepEqual(b.rows().map(r=>r.id),[10002,10003,10001].map(id));
 await next.load();assert.deepEqual(next.rows().map(r=>r.id),[3,1,2].map(id));
 assert.ok(!JSON.stringify([...store]).includes('Task '));
});
test('Board slots are separate, preserve other columns and never change status or revision',async()=>{
 const store=new Map(),rows=sample('A',4);rows[1].status='hold';
 const a=client(store,'A',rows);await a.setSort('custom');await a.board();
 const [first,held,,last]=a.rows();a.move(last,held,false);assert.equal(store.size,0);
 a.move(last,first,false);await a.load();
 assert.deepEqual(a.rows().map(r=>[r.id,r.status,r.revision]),[4,2,1,3].map(i=>[id(i),i===2?'hold':'active',1]));
 const list=client(store,'A',rows);await list.setSort('custom');
 assert.deepEqual(list.rows().map(r=>r.id),[1,2,3,4].map(id));
});
test('Neither endpoint may be foreign, restricted, stale, blocked or missing a revision',async()=>{
 const store=new Map(),a=client(store);await a.setSort('custom');
 const [first,,last]=a.rows();
 for(const patch of [{source_restricted:true},{summary_only:true},{revision:null},{user:'B'},{project_archived:true},{deleted_at:'yesterday'},{status:'done'}]){
  const original={...first};Object.assign(first,patch);
  a.move(last,first,false);a.move(first,last,true);assert.equal(store.size,0);
  for(const k in patch)first[k]=original[k]
 }
 a.setBusy(true);a.move(last,first,false);a.setBusy(false);
 await a.load();a.move(last,first,false);
 a.switchActor();a.move(a.rows()[2],a.rows()[0],false);
 assert.equal(store.size,0);
});
test('Corrupt storage, quota denial and stale tab writes cannot produce a false successful reorder',async()=>{
 const key='dice.tasks.order.v1:list:A',store=new Map([[key,'bad']]),a=client(store);await a.setSort('custom');
 store.set=()=>{throw Error('quota')};a.move(a.rows()[2],a.rows()[0],false);
 assert.match(a.error(),/Could not save/);assert.deepEqual(a.rows().map(r=>r.id),[1,2,3].map(id));
 delete store.set;const saved=JSON.stringify([2,1,3].map(id));store.set(key,saved);
 a.move(a.rows()[2],a.rows()[0],false);assert.equal(store.get(key),saved);
});

// Mount actual list listeners over lightweight DOM nodes. Playwright separately
// checks browser drag behavior, element geometry and focus after repaint.
test('list listeners honor pointer halves and keyboard, board cross-column drop still opens Hold',async()=>{
 const store=new Map(),dialogs=[];
 const el=()=>({dataset:{},children:[],value:'',classList:{toggle(){}},scrollTop:0,
  replaceChildren(...xs){this.children=xs},append(...xs){this.children.push(...xs)},setAttribute(){},focus(){},
  addEventListener(type,fn){this[type]=e=>{e.type=type;fn(e)}},getBoundingClientRect:()=>({top:10,height:40}),querySelectorAll:()=>[]});
 const controls=Object.fromEntries(['tasks-filters','tasks-projects','tasks-detail','tasks-list','tasks-error','tasks-search'].map(k=>[k,el()]));
 const env={window:{},document:{documentElement:{dataset:{}},createElement:el,querySelector:()=>null,addEventListener(){}},
  $:id=>controls[id],person:{id:'A'},uiLanguage:()=> 'en',t:x=>x,icon:el,textNode:el,URLSearchParams,clearTimeout,
  localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},api:(p,m,d)=>view('A',p,m,structuredClone(d)),dialogs};
 const api=runInNewContext(code+`
  nativeTasksEnabled=true;taskSort='custom';
  renderTaskListTools=renderTaskCalendar=renderTaskSavedControls=renderTaskPaging=renderTaskDetail=()=>{};
  openTaskLifecycle=(row,action)=>dialogs.push(action);
  ({load:loadTaskView,board(){taskPresentation='board';return loadTaskView()}})`,env);
 const list=controls['tasks-list'];
 const event=()=>({clientY:12,dataTransfer:{setData(){}},preventDefault(){this.prevented=true},stopPropagation(){this.stopped=true}});
 await api.load();
 const [a,,c]=list.children,e=event();c.dragstart(e);a.dragover(e);assert.equal(a.dataset.taskInsert,'before');a.drop(e);
 assert.ok(e.stopped&&e.prevented);
 const order=()=>list.children.map(el=>el.dataset.taskId);
 assert.deepEqual(order(),[3,1,2].map(id));
 list.children[1].keydown({...event(),key:'ArrowUp',altKey:true});assert.deepEqual(order(),[1,3,2].map(id));
 const after={...event(),clientY:48};list.children[0].dragstart(after);list.children[2].drop(after);
 assert.deepEqual(order(),[3,2,1].map(id));
 await api.board();
 const [,active]=list.children;
 active.children[3].dragstart(event());active.children[1].drop(event());
 assert.deepEqual(list.children[1].children.slice(1).map(el=>el.dataset.taskId),[3,1,2].map(id));
 const [,repainted,newHold]=list.children;
 repainted.children[1].dragstart(event());newHold.drop(event());assert.deepEqual(dialogs,['hold']);
});
test('ordinary sorts remain independent and custom rank cannot make a filtered list writable',async()=>{
 const rows=sample();rows[2].title='A first';rows[0].status='hold';
 for(const [sort,indices] of Object.entries({due:[1,2,3],title:[3,1,2],priority:[2,1,3],urgency:[2,3,1]})){
  assert.deepEqual(ids(await view('A',path.replace('custom',sort),'GET',undefined,rows)),indices.map(id));
 }
 const filtered=await ordered([id(3),id(1),id(2)],'&kind=action',rows);
 assert.deepEqual(ids(filtered),[3,1,2].map(id));assert.equal(filtered.active_page.custom_order,undefined);
});
