import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {csvRows} from '../services/project-execution/management-math.mjs';
import {monthRange,monthlyUtilization,personalLoggedUtilization} from '../services/project-execution/utilization-math.mjs';
import {mountExecutionWorkspace} from '../apps/web/project-execution/workspace.js';
import {createManagementUI,drawPerformance,reconcileAccounting} from '../apps/web/project-execution/management-ui.js';
import {createMasterUI} from '../apps/web/project-execution/master-data-ui.js';
import {createReaWorkflows} from '../apps/web/project-execution/rea-workflows.js';
const header='kind record_id contract_code direction date amount_minor currency scale tax_basis source_sha256 source_locator status parent_id second_parent_id revision project_id contract_id reference_code'.split(' ');
const p=randomUUID(),a=['invoice',randomUUID(),'=A','payable','2026-12-12','923456789012345678901234567899','VND',0,'net','d'.repeat(64),'a"b,c\nD','unverified_report',randomUUID(),null,1,p,randomUUID(),'A1'];
const b=a.with(1,randomUUID()).with(5,'1');
const base=csvRows([header,a,b]);
const compare=(...rows)=>reconcileAccounting(base,csvRows([header,...rows]),p);
test('accounting CSV is order-independent with quoted Unicode, newlines, commas, BOM and cell guards',()=>{
 assert.equal(reconcileAccounting(base,'\uFEFF'+csvRows([header,b,a]),p).matched,2);
 assert.equal(reconcileAccounting(base,csvRows([header,a,b].map(row=>row.toReversed())),p).matched,2);
 assert.deepEqual(compare(a,b.with(10,'공사비')).differences[0].changes,['source_locator']);
});
test('integer precision, only comparable records have monetary deltas',()=>{
 assert.equal(compare(a.with(5,'923456789012345678901234567900'),b).differences[0].delta_minor,'1');
 for(const [i,value] of [[6,'USD'],[7,2],[8,'gross'],[3,'receivable'],[16,randomUUID()],[0,'cash']])assert.equal(compare(a.with(i,value),b).differences[0].delta_minor,null);
 assert.deepEqual(compare(a,b.with(1,randomUUID())).differences.map(d=>d.changes[0]),['only_dice','only_file']);
});
test('duplicate, foreign project, rounded notation, bad encoding, quote and schema rejected',()=>{
 for(const file of [csvRows([header,a,a]),csvRows([header,a.with(15,randomUUID())]),csvRows([header,a.with(5,'1E10')]),base+'a"b',base+'"abc',base.replace('revision','amount_minor'),base.replace('D','\uFFFD'),''])assert.throws(()=>reconcileAccounting(base,file,p));
});

class FixtureElement {
 constructor(tag){this.tag=tag;this.children=[];this.attributes={};this.textContent='';this.files=[];this.style={};this.dataset={};this.value=''}
 get isConnected(){return this.tag==='main'||Boolean(this.parent?.isConnected)}
 get options(){return this.children}
 append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node)}}
 add(option){this.append(option)}
 replaceChildren(...nodes){for(const node of this.children)node.parent=null;this.children=[];this.append(...nodes)}
 remove(){this.parent.children=this.parent.children.filter(node=>node!==this);this.parent=null}
 setAttribute(key,value){this.attributes[key]=value}
 removeAttribute(key){delete this.attributes[key]}
 checkValidity(){return !this.required||Boolean(this.value)}
}
const descendants=node=>[node,...node.children.flatMap(descendants)];

function financeFixture(t,{holdExpense=false}={}){
 const panel=new FixtureElement('main'),exports=[],downloads=[];
 const expense=Promise.withResolvers();
 const expenseRequested=Promise.withResolvers();
 if(!holdExpense)expense.resolve({items:[]});
 globalThis.document={createElement(tag){
  const node=new FixtureElement(tag);
  if(tag==='a')node.click=()=>downloads.push(node.download);
  return node;
 }};
 t.after(()=>delete globalThis.document);
 let valid=true,closedDialogs=0;
 const ui=createManagementUI({locale:'en',project:{id:p,code:'A'},panel,isValid:()=>valid,path:(_,suffix)=>suffix,
  closeDialog(){closedDialogs++},
  api(method,path){
   assert.equal(method,'GET');
   if(path==='management/summary')return {contracts:[{contract_code:'ACC-FIXTURE',amount_scale:0,net_invoiced_minor:'630'}]};
   if(path==='management/expense'){expenseRequested.resolve();return expense.promise}
   if(path==='management/export'){
    const response=exports.shift();assert.ok(response,'Expected a queued export response');response.started.resolve();return response.promise;
   }
   assert.fail(path);
  },
  section(parent,title){const box=document.createElement('section');box.textContent=title;parent.append(box);return {box,header:box}},
  table(parent,headers,rows){const node=document.createElement('table');node.textContent=JSON.stringify([headers,rows]);parent.append(node)}
 });
 const nodes=()=>descendants(panel);
 return {render:()=>ui.financial('financials'),invalidate(){
  valid=false;const page=new FixtureElement('p');page.textContent='Another project';panel.replaceChildren(page)
 },downloads,
  expense,expenseRequested,closedDialogs:()=>closedDialogs,
  text:()=>nodes().map(node=>node.textContent).join('\n'),
  button:label=>nodes().find(node=>node.tag==='button'&&node.textContent===label),
  choose(csv=base){const input=nodes().find(node=>node.tag==='input');input.files=[new File([csv],'ledger.csv')];return input.onchange()},
  nextExport(){const response={...Promise.withResolvers(),started:Promise.withResolvers()};exports.push(response);return response}
 };
}
const denied=()=>Object.assign(Error('Finance grant revoked'),{status:403});

test('financial details stay hidden while the expense read awaits authorization',async t=>{
 const f=financeFixture(t,{holdExpense:true}),render=f.render();
 await f.expenseRequested.promise;
 assert.doesNotMatch(f.text(),/ACC-FIXTURE|630/);
 f.expense.reject(denied());
 await render;
 assert.doesNotMatch(f.text(),/ACC-FIXTURE|630|Reconcile CSV/);
 assert.match(f.text(),/Project-specific financial grant required/);
});

test('denial during reconciliation blocks a pending CSV download',async t=>{
 const f=financeFixture(t);
 await f.render();
 const pendingExport=f.nextExport(),download=f.button('Download review CSV').onclick();
 await pendingExport.started.promise;
 const revoked=f.nextExport(),review=f.choose();
 await revoked.started.promise;
 revoked.reject(denied());
 await review;
 assert.doesNotMatch(f.text(),/ACC-FIXTURE|630|Reconcile CSV/);
 pendingExport.resolve({csv:base});
 await download;
 assert.deepEqual(f.downloads,[]);
 assert.equal(f.closedDialogs(),1);
});

test('a superseded comparison failure preserves the newer result',async t=>{
 const f=financeFixture(t);
 await f.render();
 const older=f.nextExport(),first=f.choose();
 await older.started.promise;
 const newer=f.nextExport(),second=f.choose();
 await newer.started.promise;
 newer.resolve({csv:base});
 await second;
 assert.match(f.text(),/Matched 2 · Differences 0/);
 older.reject(Error('Connection interrupted'));
 await first;
 assert.match(f.text(),/Matched 2 · Differences 0/);
});

test('an export denial blocks an in-flight review save',async t=>{
 const f=financeFixture(t);
 await f.render();
 const snapshot=f.nextExport(),review=f.choose();
 snapshot.resolve({csv:base});
 await review;
 const verify=f.nextExport(),save=f.button('Save review').onclick();
 await verify.started.promise;
 const revoked=f.nextExport(),download=f.button('Download review CSV').onclick();
 revoked.reject(denied());
 await download;
 verify.resolve({csv:base});
 await save;
 assert.doesNotMatch(f.text(),/ACC-FIXTURE|630|Reconcile CSV/);
 assert.deepEqual(f.downloads,[]);
});

test('a save denial still clears finance after the user clears the review',async t=>{
 const f=financeFixture(t);
 await f.render();
 const snapshot=f.nextExport(),review=f.choose();
 snapshot.resolve({csv:base});
 await review;
 const verify=f.nextExport(),save=f.button('Save review').onclick();
 await verify.started.promise;
 f.button('Clear results').onclick();
 assert.match(f.text(),/ACC-FIXTURE/);
 verify.reject(denied());
 await save;
 assert.doesNotMatch(f.text(),/ACC-FIXTURE|Reconcile CSV/);
 assert.deepEqual(f.downloads,[]);
});

test('saving rechecks ledger contents and only downloads the current review once',async t=>{
 const f=financeFixture(t);
 t.mock.timers.enable({apis:['setTimeout']});
 await f.render();
 const snapshot=f.nextExport(),review=f.choose();
 snapshot.resolve({csv:base});
 await review;
 const changed=f.nextExport(),staleSave=f.button('Save review').onclick();
 changed.resolve({csv:csvRows([header,a,b.with(5,'2')])});
 await staleSave;
 assert.match(f.text(),/Ledger changed/);
 assert.deepEqual(f.downloads,[]);

 const fresh=f.nextExport(),freshReview=f.choose();
 fresh.resolve({csv:base});
 await freshReview;
 const verify=f.nextExport(),button=f.button('Save review'),save=button.onclick();
 await verify.started.promise;
 assert.equal(button.disabled,true);
 await button.onclick();
 verify.resolve({csv:base});
 await save;
 assert.deepEqual(f.downloads,[`DICE-review-${p}.json`]);
 assert.equal(button.disabled,false);
 t.mock.timers.runAll();
});

test('a revoked save from an old project cannot replace the new view',async t=>{
 const f=financeFixture(t);
 await f.render();
 const snapshot=f.nextExport(),review=f.choose();
 snapshot.resolve({csv:base});
 await review;
 const verify=f.nextExport(),save=f.button('Save review').onclick();
 await verify.started.promise;
 f.invalidate();
 verify.reject(denied());
 await save;
 assert.equal(f.text().trim(),'Another project');
 assert.deepEqual(f.downloads,[]);
 assert.equal(f.closedDialogs(),0);
});

test('a superseded performance request can still report revoked access',async t=>{
 const panel=new FixtureElement('main'),older=Promise.withResolvers(),newer=Promise.withResolvers();
 globalThis.document={createElement:tag=>new FixtureElement(tag)};
 globalThis.Option=class extends FixtureElement {
  constructor(text,value){super('option');this.textContent=text;this.value=value}
 };
 t.after(()=>{delete globalThis.document;delete globalThis.Option});
 const data={points:[]},load=(_,billableOnly)=>billableOnly?newer.promise:older.promise;
 let denials=0;
 drawPerformance(panel,data,'en',()=>{}, {load,deny(){denials++}});
 const wrapper=panel.children[0],scope=descendants(wrapper).find(node=>node.attributes['aria-label']==='Approved hours scope');
 scope.value='all';scope.onchange();
 scope.value='billable';scope.onchange();
 older.reject(denied());
 newer.resolve({...data,billable_only:true});
 await Promise.allSettled([older.promise,newer.promise]);
 assert.equal(denials,1);
 assert.equal(wrapper.isConnected,false);
});

// Mount the real workspace with just the DOM operations exercised by these routes.
class WorkspaceElement extends FixtureElement {
 classList={add(){},remove(){}};
 style={setProperty(){}};
 events=new EventTarget();
 get firstElementChild(){return this.children[0]}
 get parentElement(){return this.parent}
 addEventListener(...args){this.events.addEventListener(...args)}
 emit(name){this.events.dispatchEvent(new Event(name))}
 click(){this.emit('click');this.onclick?.()}
 showModal(){this.open=true}
 close(){this.open=false}
 prepend(node){node.parent=this;this.children.unshift(node)}
 insertBefore(node,before){node.parent=this;this.children.splice(this.children.indexOf(before),0,node)}
 querySelector(){return null}
}
const settle=()=>new Promise(resolve=>setImmediate(resolve));
async function mountedFinance(t,respond,management=false,locale='en'){
 const root=new WorkspaceElement('main'),downloads=[],unexpected=[];
 const project={id:p,name:'Studio',code:'A',role:'manager'};
 const projects=[project,{...project,id:'second',name:'Second studio',code:'B'}];
 globalThis.Node=WorkspaceElement;
 globalThis.window=new EventTarget();
 globalThis.document=Object.assign(new EventTarget(),{
  createElement(tag){
   const node=new WorkspaceElement(tag);
   if(tag==='a')node.click=()=>downloads.push(node.download);
   return node
  },
  createElementNS:(_,tag)=>new WorkspaceElement(tag)
 });
 const api=async(method,url)=>{
  if(url==='/api/projects')return {projects};
  const route=url.split('/execution/').at(-1);
  if(route==='baselines/preview')return {snapshot:{phases:[],nodes:[]}};
  if(route.startsWith('dashboard?'))return {phases:{},milestones:{},plan_nodes:{},deliverables:{},issues:{}};
  if(route==='profile')return {profile:{location_label:'Keep location'}};
  if(route.startsWith('setup?'))return {can_apply:false};
  if(route==='phases/order')return {phase_ids:[]};
  if(route==='people')return {items:[]};
  if(url.endsWith('/overview?limit=20'))return {project:projects.find(x=>url.startsWith('/api/projects/'+x.id+'/')),sections:{tasks:{available:true,items:[]}}};
  const response=respond(route,method);
  if(response===undefined){unexpected.push([method,route]);throw Error(route)}
  return response
 };
 const app=mountExecutionWorkspace(root,{api,actorId:'manager',localDate:'2026-12-12',locale,enableFinanceDrafts:true,
  enableManagement:management,guidedWorkspace:management,initialProject:{id:p,registered:true}});
 t.after(()=>{
  app.dispose();delete globalThis.document;delete globalThis.window;delete globalThis.Node;
  assert.deepEqual(unexpected,[])
 });
 await settle();
 const find=predicate=>descendants(root).find(predicate);
 return {downloads,find,button:label=>find(node=>node.tag==='button'&&node.textContent===label),
  text:()=>descendants(root).map(node=>node.textContent).join('\n'),
  focus:()=>window.dispatchEvent(new Event('focus'))}
}

test('drafts-only authority, cancelled save, downgrade and unchanged reader checks',async t=>{
 const saved=Promise.withResolvers();
 let writer=true,reads=0,checks=0,writes=0;
 const f=await mountedFinance(t,(route,method)=>{
  if(route==='contract-drafts'&&method==='POST'){writes++;return saved.promise}
  if(route==='contract-drafts?limit=1'){checks++;return {can_write:writer,items:[]}}
  if(route==='contract-drafts?limit=20'){
   reads++;
   return {can_write:writer,items:[{contract_code:'Reader contract',version:{amount_minor:'12345'}}]}
  }
 });
 f.button('Contract drafts').click();await settle();
 f.button('Add contract draft').click();
 const old=f.find(n=>n.tag==='form');
 old.emit('submit');assert.equal(writes,1);
 f.button('Cancel').click();f.button('Add contract draft').click();
 const replacement=f.find(n=>n.tag==='dialog');
 saved.resolve({});await settle();
 assert.ok(replacement.isConnected&&replacement.open);
 f.focus();await settle();
 assert.ok(replacement.isConnected);assert.equal(reads,1);
 writer=false;f.focus();await settle();
 assert.equal(replacement.isConnected,false);
 assert.equal(f.button('Add contract draft'),undefined);
 assert.equal(f.button('Edit'),undefined);
 assert.match(f.text(),/Reader contract/);
 f.focus();await settle();assert.equal(checks,3);assert.equal(reads,2)
});

test('a queued 403 beats a stale success and an outstanding CSV in the same view',async t=>{
 const check=Promise.withResolvers(),csv=Promise.withResolvers();
 let calls=0;
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return {can_write:false,contracts:[{contract_code:'Hidden contract'}]};
  if(route==='management/expense')return {can_write:false,items:[]};
  if(route==='management/export')return csv.promise;
  if(route==='management/finance-access')return ++calls===1?check.promise:Promise.reject(denied())
 },true);
 f.button('Financials').click();await settle();
 assert.match(f.text(),/Hidden contract/);
 f.button('Download review CSV').click();
 f.focus();document.dispatchEvent(new Event('visibilitychange'));f.focus();
 csv.resolve({csv:base});await settle();
 assert.equal(calls,1);assert.deepEqual(f.downloads,[]);
 check.resolve({can_write:false});await settle();
 assert.equal(calls,2);assert.deepEqual(f.downloads,[]);
 assert.ok(f.find(n=>n.textContent==='Project-specific financial grant required.'));
 assert.doesNotMatch(f.text(),/Hidden contract|Download review CSV/)
});

test('finance refresh shows the grant notice after a transient access check failure',async t=>{
 let revoked=false;
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return revoked?Promise.reject(denied()):{can_write:false,contracts:[{contract_code:'Hidden contract'}]};
  if(route==='management/expense')return {can_write:false,items:[]};
  if(route==='management/finance-access')return Promise.reject(Object.assign(Error('Service unavailable'),{status:503}))
 },true);
 f.button('Financials').click();await settle();
 assert.match(f.text(),/Hidden contract/);
 f.focus();await settle();
 assert.ok(f.find(n=>n.textContent==='Unavailable or changed. Refresh and review.'));
 assert.doesNotMatch(f.text(),/Hidden contract|Project-specific financial grant required/);
 revoked=true;f.button('Refresh').click();await settle();
 assert.ok(f.find(n=>n.textContent==='Project-specific financial grant required.'));
 assert.doesNotMatch(f.text(),/Hidden contract|Unavailable or changed/)
});

test('dashboard denial removes rendered values and suppresses a late summary without losing project data',async t=>{
 const late=Promise.withResolvers(),summary={basis:{scale:0,currency:'VND'},totals:{budget_minor:'84000',logged_value_minor:'21000'},
  coverage:{matching_currency:true,budgeted:1,phases:1}};
 let reads=0;
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return ++reads===1?summary:late.promise;
  if(route==='management/finance-access')return Promise.reject(denied())
 },true);
 const location=f.find(n=>n.textContent==='Keep location');
 assert.match(f.text(),/84,000 VND/);assert.match(f.text(),/21,000 VND/);
 assert.equal(f.find(n=>n.className==='mono-fee-ring').textContent,'25%');
 f.focus();await settle();
 assert.ok(location.isConnected);assert.doesNotMatch(f.text(),/84,000|21,000|25%/);
 assert.equal(f.find(n=>n.className==='mono-fee-ring'),undefined);
 f.button('Refresh').click();await settle();assert.equal(reads,2);
 f.focus();await settle();late.resolve(summary);await settle();
 assert.match(f.text(),/Keep location/);assert.doesNotMatch(f.text(),/84,000|21,000|25%/)
});

test('reader downgrade discards a delayed writer response and leaves the reader view mounted',async t=>{
 const old=Promise.withResolvers();
 let reads=0;
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return {can_write:true,contracts:[{contract_code:'Reader data'}]};
  if(route==='management/expense')return ++reads===1?old.promise:{can_write:false,items:[]};
  if(route==='management/finance-access')return {can_write:false}
 },true);
 f.button('Financials').click();await settle();assert.equal(reads,1);
 f.focus();await settle();
 const download=f.button('Download review CSV');
 assert.ok(download);assert.match(f.text(),/Reader data/);
 old.resolve({can_write:true,items:[]});await settle();
 f.focus();await settle();
 assert.equal(f.button('Add'),undefined);assert.equal(reads,2);
 assert.equal(f.button('Download review CSV'),download)
});

test('a pending PDF read cannot submit a preview after finance downgrade',async t=>{
 const bytes=Promise.withResolvers();
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return {can_write:true,phases:[],totals:{},coverage:{}};
  if(route==='management/budget')return {can_write:true,items:[]};
  if(route==='management/finance-access')return {can_write:false}
 },true);
 f.button('Budget').click();await settle();
 f.button('Import contract').click();
 const file=f.find(node=>node.type==='file');
 file.files=[{size:1,arrayBuffer:()=>bytes.promise}];
 const submit=f.find(node=>node.tag==='form').onsubmit(new Event('submit'));
 f.focus();await settle();
 assert.equal(file.isConnected,false);assert.equal(f.button('Import contract'),undefined);
 bytes.resolve(new ArrayBuffer(1));await submit
});

test('a delayed denial and CSV from the old project cannot affect the new dashboard',async t=>{
 const check=Promise.withResolvers(),csv=Promise.withResolvers();
 const f=await mountedFinance(t,route=>{
  if(route==='management/summary')return {can_write:false,contracts:[],basis:{scale:0,currency:'VND'},totals:{budget_minor:'12345'}};
  if(route==='management/expense')return {can_write:false,items:[]};
  if(route==='management/export')return csv.promise;
  if(route==='management/finance-access')return check.promise
 },true);
 f.button('Financials').click();await settle();
 f.button('Download review CSV').click();f.focus();
 const chooser=f.find(node=>node.tag==='select'&&node.attributes['aria-label']==='Project');
 chooser.value='second';chooser.emit('change');await settle();
 assert.match(f.text(),/12,345 VND/);
 check.reject(denied());csv.resolve({csv:base});await settle();
 assert.deepEqual(f.downloads,[]);assert.match(f.text(),/12,345 VND/)
});

test('Contract drafts revocation keeps localized unavailable notice while Budget, Profit and Financials keep grant notice',async t=>{
 const locales=[
  ['en','Contract drafts','Budget','Profit estimates','Financials','Overview','Unavailable or changed. Refresh and review.','Project-specific financial grant required.'],
  ['ko','계약 초안','예산','수익성 추정','재무 상세','개요','접근할 수 없거나 변경되었습니다. 다시 확인하세요.','프로젝트별 재무 조회 권한이 필요합니다.'],
  ['vi','Dự thảo hợp đồng','Ngân sách','Ước tính lợi nhuận','Tài chính','Tổng quan','Không thể truy cập hoặc đã thay đổi. Kiểm tra lại.','Cần quyền tài chính theo dự án.']
 ];
 for(const [locale,draftsLabel,budgetLabel,profitLabel,financialsLabel,overviewLabel,unavailableText,grantText] of locales){
  let revoked=false,lateDraft=null;
  const f=await mountedFinance(t,route=>{
   if(route==='contract-drafts?limit=20'){
    if(lateDraft){const next=lateDraft;lateDraft=null;return next.promise}
    return revoked?Promise.reject(denied()):{can_write:false,items:[{contract_code:'LEAD-020-IN',counterparty_label:'Client',direction:'receivable',version:{amount_minor:'1000',currency:'VND',amount_scale:0,tax_basis:'net',revision:1}}]}
   }
   if(route==='management/finance-access')return revoked?Promise.reject(denied()):{can_write:false};
   if(route==='management/summary')return revoked?Promise.reject(denied()):{can_write:false,basis:{scale:0,currency:'VND'},totals:{budget_minor:'1000',logged_value_minor:'200'},coverage:{matching_currency:true,budgeted:1,phases:1},phases:[],contracts:[]};
   if(route==='management/budget'||route==='management/expense')return revoked?Promise.reject(denied()):{can_write:false,items:[]};
   if(route==='management/performance')return revoked?Promise.reject(denied()):{points:[],phases:[]};
  },true,locale);
  f.button(draftsLabel).click();await settle();
  assert.match(f.text(),/LEAD-020-IN/);
  // Background revocation on Contract drafts clears data and shows localized unavailable notice, not finance grant notice.
  revoked=true;f.focus();await settle();
  assert.ok(f.find(n=>n.textContent===unavailableText));
  assert.equal(f.find(n=>n.textContent===grantText),undefined);
  assert.doesNotMatch(f.text(),/LEAD-020-IN/);
  // Direct open of Contract drafts after revocation (phase2-existing-host-fixture.mjs:80) retains unavailable notice and fails closed against stale loads.
  f.button(overviewLabel).click();await settle();
  const pendingDraft=Promise.withResolvers();lateDraft=pendingDraft;
  f.button(draftsLabel).click();await settle();
  f.focus();await settle();
  assert.ok(f.find(n=>n.textContent===unavailableText));
  assert.equal(f.find(n=>n.textContent===grantText),undefined);
  pendingDraft.resolve({can_write:false,items:[{contract_code:'LEAD-020-IN',counterparty_label:'Client',direction:'receivable',version:{amount_minor:'1000',currency:'VND',amount_scale:0,tax_basis:'net',revision:1}}]});
  await settle();
  assert.doesNotMatch(f.text(),/LEAD-020-IN/);
  f.button(overviewLabel).click();await settle();
  f.button(draftsLabel).click();await settle();
  assert.ok(f.find(n=>n.textContent===unavailableText));
  assert.equal(f.find(n=>n.textContent===grantText),undefined);
  assert.doesNotMatch(f.text(),/LEAD-020-IN/);
  // Budget, Profit estimates, and Financials after revocation (lead-project-rea-browser.mjs:352) retain localized grant notice.
  for(const viewLabel of [budgetLabel,profitLabel,financialsLabel]){
   f.find(n=>n.tag==='button'&&n.textContent===viewLabel&&n.parent?.tag==='nav').click();await settle();
   assert.ok(f.find(n=>n.textContent===grantText),`${locale} ${viewLabel}`);
   assert.equal(f.find(n=>n.textContent===unavailableText),undefined);
   assert.equal(f.find(n=>n.className==='mono-management-cards'),undefined);
   assert.doesNotMatch(f.text(),/1,000 VND|LEAD-020-IN/)
  }
 }
 // Drafts-only mode (enableManagement=false) also retains localized unavailable notice on 403 revocation.
 {
  const f=await mountedFinance(t,route=>{
   if(route==='contract-drafts?limit=20'||route==='contract-drafts?limit=1')return Promise.reject(denied())
  },false,'en');
  f.button('Contract drafts').click();await settle();
  assert.ok(f.find(n=>n.textContent==='Unavailable or changed. Refresh and review.'));
  assert.equal(f.find(n=>n.textContent==='Project-specific financial grant required.'),undefined)
 }
});

// Minimal DOM harness for G01 portfolio return, focus, scroll geometry, and actor isolation tests.
class PortfolioElement extends WorkspaceElement {
 constructor(tag){
  super(tag);this.className='';this.scrollTop=0;this.scrollLeft=0;
  this.classList={
   add:(...names)=>{const s=new Set(this.className.split(/\s+/).filter(Boolean));for(const n of names)s.add(n);this.className=[...s].join(' ')},
   remove:(...names)=>{const s=new Set(this.className.split(/\s+/).filter(Boolean));for(const n of names)s.delete(n);this.className=[...s].join(' ')},
   contains:name=>this.className.split(/\s+/).includes(name)
  };
 }
 focus(){if(this.isConnected)document.activeElement=this}
 replaceChildren(...nodes){
  const active=document.activeElement;
  if(active&&active!==document.body&&descendants(this).slice(1).includes(active))document.activeElement=document.body;
  super.replaceChildren(...nodes)
 }
 remove(){
  const active=document.activeElement;
  if(active&&active!==document.body&&descendants(this).includes(active))document.activeElement=document.body;
  super.remove()
 }
 append(...nodes){
  for(const node of nodes){
   if(node.parent)node.parent.children=node.parent.children.filter(c=>c!==node);
   node.parent=this;this.children.push(node)
  }
 }
 prepend(node){
  if(node.parent)node.parent.children=node.parent.children.filter(c=>c!==node);
  node.parent=this;this.children.unshift(node)
 }
 matches(sel){
  if(sel.startsWith('.'))return this.classList.contains(sel.slice(1));
  const m=/^\[([^=\]]+)="([^"]*)"\]$/.exec(sel);
  if(m){
   const [_,attr,val]=m;
   if(attr.startsWith('data-')){
    const key=attr.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
    return this.dataset[key]===val
   }
   return this.attributes[attr]===val
  }
  return this.tag===sel
 }
 querySelector(sel){
  if(sel==='.execution-side-head h2'){
   const head=descendants(this).find(n=>n.classList.contains('execution-side-head'));
   return head?descendants(head).find(n=>n.tag==='h2')??null:null
  }
  return descendants(this).slice(1).find(n=>n.matches(sel))??null
 }
 querySelectorAll(sel){return descendants(this).slice(1).filter(n=>n.matches(sel))}
 closest(sel){for(let n=this;n;n=n.parent)if(n.matches(sel))return n;return null}
 getBoundingClientRect(){return this._rect?this._rect():{top:0,bottom:40,left:0,right:100,width:100,height:40}}
 scrollIntoView(){this._scrolledIntoView?.()}
}

function portfolioHarness(t,{width=1320,height=720}={}){
 const storage=new Map();
 const body=new PortfolioElement('body');
 const root=new PortfolioElement('main');
 globalThis.Node=PortfolioElement;
 globalThis.window=Object.assign(new EventTarget(),{innerWidth:width,innerHeight:height});
 globalThis.localStorage={
  getItem:k=>storage.has(k)?storage.get(k):null,
  setItem:(k,v)=>storage.set(k,String(v)),
  removeItem:k=>storage.delete(k)
 };
 globalThis.requestAnimationFrame=fn=>setImmediate(fn);
 globalThis.document=Object.assign(new EventTarget(),{
  body,activeElement:body,
  createElement:tag=>new PortfolioElement(tag),
  createElementNS:(_,tag)=>new PortfolioElement(tag)
 });
 let currentApp=null;
 t.after(()=>{
  currentApp?.dispose();
  delete globalThis.document;delete globalThis.window;delete globalThis.Node;
  delete globalThis.localStorage;delete globalThis.requestAnimationFrame
 });
 const find=predicate=>descendants(root).find(predicate);
 const all=predicate=>descendants(root).filter(predicate);
 return {
  root,body,storage,
  mount(actorId,api){
   currentApp?.dispose();
   currentApp=mountExecutionWorkspace(root,{api,actorId,localDate:'2026-12-12',guidedWorkspace:true,enableManagement:true});
   return currentApp
  },
  find,all,
  row:id=>find(n=>n.classList.contains('mono-project-label')&&n.dataset.projectId===id),
  rows:()=>all(n=>n.classList.contains('mono-project-label')),
  current:()=>all(n=>n.attributes['aria-current']==='true'),
  search:()=>find(n=>n.tag==='input'&&n.type==='search'&&!n.hidden),
  sort:()=>find(n=>n.tag==='select'&&n.attributes['aria-label']==='Sort by'),
  chooser:()=>find(n=>n.tag==='select'&&n.attributes['aria-label']==='Project'),
  back:()=>find(n=>n.tag==='button'&&n.dataset.reaView==='portfolio'&&n.textContent==='Back to projects'),
  button:label=>find(n=>n.tag==='button'&&n.textContent===label),
  wrap:()=>find(n=>n.classList.contains('mono-gantt-wrap')),
  head:()=>find(n=>n.classList.contains('mono-gantt-head')),
  text:()=>descendants(root).map(n=>n.textContent).join('\n')
 }
}

test('G01 zero-result search on return after sole matching project is revoked and list refreshed',async t=>{
 const h=portfolioHarness(t);
 let list=[{id:'01',code:'P01',name:'Studio 01',role:'member'},{id:'09',code:'P09',name:'Studio 09',role:'member'}];
 const api=async(method,url)=>{
  assert.equal(method,'GET');
  if(url==='/api/projects')return {projects:list};
  if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
  if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
  if(url.endsWith('/profile'))return {profile:{}};
  if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
  return {items:[]}
 };
 h.mount('one',api);await settle();
 const q=h.search();assert.ok(q&&q.isConnected);
 q.value='Studio 09';q.oninput();
 assert.equal(h.rows().length,1);assert.ok(h.row('09'));
 h.row('09').focus();h.row('09').click();await settle();
 assert.equal(h.chooser().value,'09');
 // Revoke sole matching project and refresh list before returning.
 list=list.filter(x=>x.id!=='09');
 h.button('Refresh').click();await settle();
 assert.equal(h.chooser().options.some(o=>o.value==='09'),false);
 h.back().click();await settle();
 const returnedSearch=h.search();
 assert.ok(returnedSearch&&returnedSearch.isConnected&&!returnedSearch.hidden);
 assert.equal(returnedSearch.value,'Studio 09');
 assert.equal(document.activeElement,returnedSearch);
 assert.equal(h.current().length,0);
 assert.equal(h.rows().length,0);
 assert.match(h.text(),/No active accessible projects/)
});

test('G01 return after /baselines/preview explicit 403 without list refresh distinguishes denial from transient error',async t=>{
 const h=portfolioHarness(t);
 const list=[
  {id:'01',code:'P01',name:'Studio 01',role:'member'},
  {id:'09',code:'P09',name:'Studio 09',role:'member'}
 ];
 let mode='ok';
 const financeCalls=[];
 const api=async(method,url)=>{
  assert.equal(method,'GET');
  if(url==='/api/projects')return {projects:list};
  if(url.endsWith('/baselines/preview')){
   if(url.includes('/projects/09/')&&mode==='denied')throw Object.assign(Error('Forbidden'),{status:403});
   if(url.includes('/projects/09/')&&mode==='transient')throw Object.assign(Error('Service unavailable'),{status:503});
   return {snapshot:{phases:[],nodes:[]}}
  }
  if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
  if(url.endsWith('/management/summary')){
   financeCalls.push(url);
   if(url.includes('/projects/09/'))return {basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'999000',logged_value_minor:'888000'},phases:[],contracts:[]};
   return {basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'84000',logged_value_minor:'21000'},phases:[],contracts:[]}
  }
  if(url.endsWith('/profile'))return {profile:{}};
  if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
  return {items:[]}
 };
 h.mount('one',api);await settle();
 assert.ok(h.row('01')&&h.row('09'));
 // Case A: explicit 403 without list refresh while legitimate other row remains.
 h.row('09').focus();h.row('09').click();await settle();
 financeCalls.length=0;mode='denied';
 h.back().click();await settle();
 assert.equal(h.row('09'),undefined);
 assert.ok(h.row('01'));
 assert.equal(h.current().length,0);
 assert.equal(document.activeElement,h.search());
 assert.equal(financeCalls.some(u=>u.includes('/projects/09/')),false);
 assert.doesNotMatch(h.text(),/88%|999,000|Some authorized records could not be retrieved/);
 // Case B: explicit 403 on sole matching search project falls back to attached focused search.
 mode='ok';
 h.row('01').click();await settle();h.back().click();await settle();
 h.search().value='Studio 09';h.search().oninput();
 h.row('09').focus();h.row('09').click();await settle();
 financeCalls.length=0;mode='denied';
 h.back().click();await settle();
 const fallbackSearch=h.search();
 assert.ok(fallbackSearch&&fallbackSearch.isConnected&&!fallbackSearch.hidden);
 assert.equal(document.activeElement,fallbackSearch);
 assert.equal(h.current().length,0);
 assert.equal(h.rows().length,0);
 assert.equal(financeCalls.some(u=>u.includes('/projects/09/')),false);
 // Clearing search does not resurrect the 403-denied project in the current load.
 fallbackSearch.value='';fallbackSearch.oninput();
 assert.equal(h.row('09'),undefined);assert.ok(h.row('01'));
 // The separate Projects rail can clear the query, never the denial.
 mode='ok';h.button('Refresh').click();await settle();
 h.search().value='Studio 09';h.search().oninput();
 h.row('09').click();await settle();mode='denied';financeCalls.length=0;
 h.find(n=>n.dataset.monoArea==='projects').click();await settle();
 assert.equal(h.search().value,'');assert.equal(h.rows().length,1);assert.ok(h.row('01'));
 assert.equal(h.row('09'),undefined);assert.equal(h.current().length,0);
 assert.equal(document.activeElement,h.search());
 assert.equal(financeCalls.some(u=>u.includes('/projects/09/')),false);
 // Case C: transient 503 is distinguished from 403 and preserves row, unavailable indicator, and selection/focus.
 mode='ok';
 h.button('Refresh').click();await settle();
 h.row('09').focus();h.row('09').click();await settle();
 financeCalls.length=0;mode='transient';
 h.back().click();await settle();
 assert.ok(h.row('09'));
 assert.equal(document.activeElement,h.row('09'));
 assert.equal(h.current().length,1);
 assert.equal(h.current()[0].dataset.projectId,'09');
 assert.equal(financeCalls.some(u=>u.includes('/projects/09/')),false);
 assert.match(h.text(),/Unavailable \/ incomplete/);
 assert.match(h.text(),/Some authorized records could not be retrieved/)
});

test('G01 compact 520x600 sticky-header gantt scroll/focus on return and after chooser switch',async t=>{
 const h=portfolioHarness(t,{width:520,height:600});
 const list=Array.from({length:16},(_,i)=>{const id=String(i+1).padStart(2,'0');return {id,code:'P'+id,name:'Studio '+id,role:'member'}});
 const api=async(method,url)=>{
  assert.equal(method,'GET');
  if(url==='/api/projects')return {projects:list};
  if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
  if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
  if(url.endsWith('/profile'))return {profile:{}};
  if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
  return {items:[]}
 };
 // Compute live 520x600 sticky-header gantt rects on every gantt element created by the workspace.
 const wrapTopDoc=351,wrapHeight=364,headHeight=58,rowHeight=52;
 const origCreate=document.createElement;
 document.createElement=tag=>{
  const node=origCreate(tag);
  let st=0;
  Object.defineProperty(node,'scrollTop',{
   get:()=>st,
   set:v=>{
    if(node.classList.contains('mono-gantt-wrap')){
     const rows=node.querySelectorAll('.mono-project-label').length;
     const max=Math.max(0,rows*rowHeight+headHeight-wrapHeight);
     st=Math.max(0,Math.min(max,v))
    }else st=Math.max(0,v)
   },
   configurable:true
  });
  node._rect=()=>{
   const top=wrapTopDoc-h.root.scrollTop;
   if(node.classList.contains('mono-gantt-wrap'))return {top,bottom:top+wrapHeight,left:10,right:510,width:500,height:wrapHeight};
   if(node.classList.contains('mono-gantt-head'))return {top,bottom:top+headHeight,left:10,right:510,width:500,height:headHeight};
   if(node.classList.contains('mono-project-label')){
    const wrap=node.closest('.mono-gantt-wrap'),rows=wrap?wrap.querySelectorAll('.mono-project-label'):[];
    const idx=rows.indexOf(node),rTop=top+headHeight+idx*rowHeight-(wrap?.scrollTop??0);
    return {top:rTop,bottom:rTop+rowHeight,left:10,right:250,width:240,height:rowHeight}
   }
   return {top:0,bottom:40,left:0,right:100,width:100,height:40}
  };
  node._scrolledIntoView=()=>{
   const rect=node.getBoundingClientRect();
   if(rect.bottom>window.innerHeight)h.root.scrollTop+=rect.bottom-window.innerHeight;
   else if(rect.top<0)h.root.scrollTop=Math.max(0,h.root.scrollTop+rect.top)
  };
  return node
 };
 h.mount('one',api);await settle();
 h.sort().value='codeDesc';h.sort().onchange();
 h.wrap().scrollTop+=h.row('09').getBoundingClientRect().top-h.head().getBoundingClientRect().bottom-30;
 h.wrap().scrollLeft=80;
 const saved=[h.wrap().scrollTop,h.wrap().scrollLeft];
 assert.ok(saved[0]>0&&saved[1]===80);
 // Direct return to row 09 preserves scroll offsets and keeps row 09 focused below sticky header.
 h.row('09').focus();h.row('09').click();await settle();
 h.back().click();await settle();
 assert.equal(document.activeElement,h.row('09'));
 assert.equal(h.current().length,1);assert.equal(h.current()[0].dataset.projectId,'09');
 assert.deepEqual([h.wrap().scrollTop,h.wrap().scrollLeft],saved);
 const r09=h.row('09').getBoundingClientRect(),head09=h.head().getBoundingClientRect(),wrap09=h.wrap().getBoundingClientRect();
 assert.ok(r09.top>=head09.bottom&&r09.bottom<=window.innerHeight&&r09.bottom<=wrap09.bottom+1,JSON.stringify({r09,head09,wrap09}));
 // Chooser switch downward to bottom row 01 (below wrap.bottom and innerHeight) scrolls into view cleanly below sticky header.
 h.row('09').focus();h.row('09').click();await settle();
 h.chooser().value='01';h.chooser().emit('change');await settle();
 h.back().click();await settle();
 assert.equal(document.activeElement,h.row('01'));
 assert.equal(h.current().length,1);assert.equal(h.current()[0].dataset.projectId,'01');
 const r01=h.row('01').getBoundingClientRect(),head01=h.head().getBoundingClientRect(),wrap01=h.wrap().getBoundingClientRect();
 assert.ok(r01.top>=head01.bottom&&r01.bottom<=window.innerHeight&&r01.bottom<=wrap01.bottom+1,JSON.stringify({r01,head01,wrap01}));
 // Chooser switch upward to top row 16 (above sticky header) scrolls cleanly below sticky header.
 h.row('01').focus();h.row('01').click();await settle();
 h.chooser().value='16';h.chooser().emit('change');await settle();
 h.back().click();await settle();
 assert.equal(document.activeElement,h.row('16'));
 assert.equal(h.current().length,1);assert.equal(h.current()[0].dataset.projectId,'16');
 const r16=h.row('16').getBoundingClientRect(),head16=h.head().getBoundingClientRect(),wrap16=h.wrap().getBoundingClientRect();
 assert.ok(r16.top>=head16.bottom&&r16.bottom<=window.innerHeight&&r16.bottom<=wrap16.bottom+1,JSON.stringify({r16,head16,wrap16}));
 document.createElement=origCreate
});

test('G01 per-user roundtrip and deferred old return resolving after dispose/remount prevent cross-user leakage',async t=>{
 const h=portfolioHarness(t);
 const oneProjects=[{id:'01',code:'P01',name:'Alpha One',role:'member'},{id:'09',code:'P09',name:'Secret Nine',role:'member'}];
 const twoProjects=[{id:'02',code:'P02',name:'Beta Two',role:'member'}];
 const deferredReturn=Promise.withResolvers();
 let holdOneReturn=false;
 const postDisposeFinanceCalls=[];
 let disposedOne=false;
 const makeApi=(actor,projects)=>async(method,url)=>{
  assert.equal(method,'GET');
  if(url==='/api/projects')return {projects};
  if(url.endsWith('/baselines/preview')){
   if(actor==='one'&&holdOneReturn)return deferredReturn.promise;
   return {snapshot:{phases:[],nodes:[]}}
  }
  if(url.includes('/dashboard?'))return {as_of:'2026-12-12',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
  if(url.endsWith('/management/summary')){
   if(actor==='one'&&disposedOne)postDisposeFinanceCalls.push(url);
   return {basis:{currency:'VND',scale:0},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'50000',logged_value_minor:'25000'},phases:[],contracts:[]}
  }
  if(url.endsWith('/profile'))return {profile:{}};
  if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
  return {items:[]}
 };
 // User one sets sort=codeDesc, searches, opens 09, starts returning with deferred preview.
 h.mount('one',makeApi('one',oneProjects));await settle();
 h.sort().value='codeDesc';h.sort().onchange();
 h.search().value='Secret';h.search().oninput();
 h.row('09').focus();h.row('09').click();await settle();
 holdOneReturn=true;
 h.back().click();await settle();
 // Dispose user one while its return is still pending, mount user two.
 disposedOne=true;
 h.mount('two',makeApi('two',twoProjects));await settle();
 assert.equal(h.sort().value,'az');
 assert.equal(h.search().value,'');
 assert.equal(h.current().length,0);
 assert.ok(h.row('02'));assert.equal(h.row('09'),undefined);
 // User two sets its own sort, search, opens 02, and returns.
 h.sort().value='za';h.sort().onchange();
 h.search().value='Beta';h.search().oninput();
 h.row('02').focus();h.row('02').click();await settle();
 h.back().click();await settle();
 assert.equal(document.activeElement,h.row('02'));
 assert.equal(h.current().length,1);assert.equal(h.current()[0].dataset.projectId,'02');
 // Now resolve user one's old deferred return after dispose/remount.
 deferredReturn.resolve({snapshot:{phases:[],nodes:[]}});await settle();
 assert.deepEqual(postDisposeFinanceCalls,[]);
 assert.equal(h.row('09'),undefined);
 assert.ok(h.row('02'));
 assert.equal(h.search().value,'Beta');
 assert.equal(h.sort().value,'za');
 assert.equal(document.activeElement,h.row('02'));
 assert.equal(h.current().length,1);assert.equal(h.current()[0].dataset.projectId,'02');
 assert.doesNotMatch(h.text(),/Secret Nine|Alpha One/);
 // Roundtrip back to user one: user one restores its own persisted sort, with no search/selection/data from user two.
 holdOneReturn=false;disposedOne=false;
 h.mount('one',makeApi('one',oneProjects));await settle();
 assert.equal(h.sort().value,'codeDesc');
 assert.equal(h.search().value,'');
 assert.equal(h.current().length,0);
 assert.ok(h.row('01')&&h.row('09'));
 assert.equal(h.row('02'),undefined);
 assert.doesNotMatch(h.text(),/Beta Two/);
 // Deferred old return rejecting with 403 after dispose/remount cannot clear or hijack the newly mounted user.
 const deferredReject=Promise.withResolvers();
 let holdReject=false;
 const rejectApi=async(method,url)=>{
  if(holdReject&&url.endsWith('/baselines/preview')&&url.includes('/projects/09/'))return deferredReject.promise;
  return makeApi('one',oneProjects)(method,url)
 };
 h.mount('one',rejectApi);await settle();
 h.row('09').focus();h.row('09').click();await settle();
 holdReject=true;
 h.back().click();await settle();
 h.mount('two',makeApi('two',twoProjects));await settle();
 h.row('02').focus();
 deferredReject.reject(denied());await settle();
 assert.ok(h.row('02'));assert.equal(document.activeElement,h.row('02'));
 assert.equal(h.sort().value,'za');assert.doesNotMatch(h.text(),/Unavailable|Secret Nine/)
});

test('G07 inline phase editor preserves all fields, linked_phase_id excludes self, posts linked phase and restores focus on Escape',async t=>{
 const saved=Object.fromEntries(['document','window','Node'].map(k=>[k,globalThis[k]]));
 t.after(()=>Object.assign(globalThis,saved));
 const body=new PortfolioElement('body');
 const root=new PortfolioElement('main');body.append(root);
 globalThis.Node=FixtureElement;
 globalThis.document={body,activeElement:body,createElement:tag=>new PortfolioElement(tag),createTextNode:text=>({textContent:String(text),children:[]}),querySelector:sel=>root.querySelector(sel),getElementById:id=>descendants(root).find(n=>n.id===id)??null};
 globalThis.window={innerWidth:1920,innerHeight:847,addEventListener(){},removeEventListener(){}};
 const posts=[];
 const plan={fee_type:'hybrid',currency:'VND',scale:0,revision:1,services_minor:'20000000',consultants_minor:'3000000',direct_minor:'1000000',source:'Synthetic fee schedule'};
 const feeData={can_write:true,plan,totals:{total_planned_minor:'24000000',allocated_minor:'10000000',unallocated_minor:'10000000'},phases:[
  {id:'p1',name:'Schematic Design',phase_type:'Design',fee_type:'fixed',fee_revision:1,budget_revision:1,linked_phase_id:null,forecast_start:'2026-12-01',forecast_finish:'2026-12-20',budget:{budget_minor:'10000000',bill_rate_minor:'1000000',cost_rate_minor:'400000',source:'Synthetic fee schedule'}},
  {id:'p2',name:'Design Development',phase_type:'Design',fee_type:'fixed',fee_revision:1,budget_revision:0,linked_phase_id:null,forecast_start:'2026-12-21',forecast_finish:'2027-01-10',budget:null},
  {id:'p3',name:'Permitting',phase_type:'Permit',fee_type:'hourly',fee_revision:1,budget_revision:0,linked_phase_id:null,forecast_start:'2027-01-11',forecast_finish:'2027-01-31',budget:null}
 ]};
 const dialogs=[];
 let refreshed=0;
 const ui=createMasterUI({
  locale:'en',localDate:'2026-12-12',isValid:()=>true,refresh:()=>{refreshed++},
  openDialog:d=>dialogs.push(d),closeDialog:()=>{},
  section:(parent,title)=>{const box=new PortfolioElement('section'),header=new PortfolioElement('header');box.append(header);parent.append(box);return {box,header}},
  table:()=>{}
  ,api:async(method,url,body)=>{
   if(method==='GET'&&url.endsWith('/fee-plan'))return feeData;
   if(method==='GET'&&url.endsWith('/phases/order'))return {can_write:false,revision:1,phase_ids:['p1','p2','p3']};
   if(method==='POST'){posts.push({url,body});return {ok:true}}
   return null
  }
 });
 await ui.feePlan(root,{id:'proj-1',role:'manager',archived_at:null});
 const editBtn=descendants(root).find(n=>n.tag==='button'&&n.textContent==='Edit phase fee');
 assert.ok(editBtn);
 editBtn.click();
 assert.equal(dialogs.length,0);
 const form=descendants(root).find(n=>n.classList.contains('mono-phase-inline-form'));
 assert.ok(form);
 const fields=descendants(form).find(n=>n.classList.contains('mono-phase-inline-fields'));
 assert.equal(fields.children.length,9);
 const linked=descendants(form).find(n=>n.tag==='select'&&n.attributes['aria-label']==='Linked phase');
 assert.ok(linked);
 assert.deepEqual(linked.children.map(o=>o.value),['','p2','p3']);
 // Escape cancels without posting and restores focus to Edit phase fee button.
 form.events.dispatchEvent(Object.assign(new Event('keydown'),{key:'Escape'}));
 assert.equal(descendants(root).find(n=>n.classList.contains('mono-phase-inline-form')),undefined);
 assert.equal(posts.length,0);
 assert.equal(document.activeElement,editBtn);
 // Reopen, pick linked phase p2, switch to hourly, fill budget + reason, submit.
 editBtn.click();
 const form2=descendants(root).find(n=>n.classList.contains('mono-phase-inline-form'));
 const linked2=descendants(form2).find(n=>n.tag==='select'&&n.attributes['aria-label']==='Linked phase');
 const hourlyRadio=descendants(form2).find(n=>n.type==='radio'&&n.value==='hourly');
 const budgetInput=descendants(form2).find(n=>n.attributes['aria-label']==='Phase budget (minor units, net)');
 const reasonInput=descendants(form2).find(n=>n.attributes['aria-label']==='Reason');
 linked2.value='p2';
 hourlyRadio.checked=true;hourlyRadio.emit('change');
 budgetInput.value='12000000';form2.emit('input');
 assert.equal(descendants(form2).find(n=>n.classList.contains('mono-phase-percent')).textContent,'60.0%');
 reasonInput.value='Linked hourly allocation';
 await form2.onsubmit({preventDefault(){}});
 assert.equal(posts.length,1);
 assert.match(posts[0].url,/\/master-data\/phases\/p1$/);
 assert.equal(posts[0].body.value.linked_phase_id,'p2');
 assert.equal(posts[0].body.value.fee_type,'hourly');
 assert.equal(posts[0].body.value.budget_minor,'12000000');
 assert.equal(refreshed,1);
});

test('G07/G09 CSS density, Performance control alignment, and lead-project-rea-browser capture selectors stay aligned',async()=>{
 const css=await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8');
 const hostBrowser=await readFile(new URL('./lead-project-rea-browser.mjs',import.meta.url),'utf8');
 const managementUi=await readFile(new URL('../apps/web/project-execution/management-ui.js',import.meta.url),'utf8');
 const utilUi=await readFile(new URL('../apps/web/project-execution/utilization-ui.js',import.meta.url),'utf8');
 // Compact 3-column desktop inline phase editor with 2-column (1100px) and 1-column (800px) responsive stacking.
 assert.match(css,/\.mono-phase-inline-fields\{[^}]*grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
 assert.match(css,/@media\(max-width:1100px\)\{\.execution-monograph \.mono-phase-inline-fields\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}\}/);
 assert.match(css,/@media\(max-width:800px\)\{\.execution-monograph \.mono-phase-inline-fields\{grid-template-columns:1fr\}\}/);
 // Performance filter stays grouped with right-aligned Fee/Hours controls without margin-left:auto splitting them.
 assert.match(css,/\.mono-performance-controls\{[^}]*justify-content:flex-end/);
 assert.doesNotMatch(css,/\.mono-performance-filter\{[^}]*margin:0 0 0 auto/);
 // Capture selectors match actual rendered SVG classes and include empty timesheet + populated utilization captures.
 assert.match(managementUi,/classList\.add\('mono-performance-svg'\)/);
 assert.match(utilUi,/className='mono-util-month-chart'/);
 assert.match(hostBrowser,/charts:'svg\.mono-performance-svg,\.mono-util-month-chart svg,/);
 assert.doesNotMatch(hostBrowser,/svg\.mono-performance-chart/);
 assert.match(hostBrowser,/capture\(p,'mono-timesheet-empty'\)/);
 assert.match(hostBrowser,/capture\(p,'mono-utilization-populated'\)/);
 assert.match(hostBrowser,/getByLabel\('Linked phase',\{exact:true\}\)\.selectOption\(\{label:'Permit requirements'\}\)/);
});

test('G13 utilization confirms Monograph logged billable / eligible-excluding-PTO formula distinct from approved / capacity',()=>{
 const range=monthRange('2026-11',1);
 // 180 min billable + 60 min non-billable + 120 min explicitly excluded PTO = 360 logged; eligible = 240 -> 75%.
 const logged=personalLoggedUtilization(range,[{month:'2026-11',logged_minutes:360,logged_billable_minutes:180,logged_excluded_minutes:120,logged_unclassified_minutes:0}]);
 assert.equal(logged.totals.eligible_minutes,240);
 assert.equal(logged.totals.nonbillable_minutes,60);
 assert.equal(logged.totals.excluded_minutes,120);
 assert.equal(logged.totals.utilization_percent,75);
 // Any unclassified logged time fails closed (rate withheld).
 const unknown=personalLoggedUtilization(range,[{month:'2026-11',logged_minutes:360,logged_billable_minutes:180,logged_excluded_minutes:120,logged_unclassified_minutes:60}]);
 assert.equal(unknown.totals.utilization_percent,null);
 // Capacity-based monthly utilization remains separate: 240 approved / 480 available (full 30-day coverage) = 50%.
 const cap=monthlyUtilization(range,[{month:'2026-11',billable_minutes:180,nonbillable_minutes:60,unknown_minutes:0}],[{month:'2026-11',coverage_days:30,available_minutes:480}],1);
 assert.equal(cap.totals.approved_utilization_percent,50);
 assert.equal(cap.totals.declared_billable_share_percent,75);
});

test('G11 staffing timeline drag moves existing reservation via /move and never silently copies across weeks',async t=>{
 const saved=Object.fromEntries(['document','window','Node'].map(k=>[k,globalThis[k]]));
 t.after(()=>Object.assign(globalThis,saved));
 const body=new PortfolioElement('body');
 const root=new PortfolioElement('main');body.append(root);
 globalThis.Node=FixtureElement;
 globalThis.document={body,activeElement:body,createElement:tag=>new PortfolioElement(tag),createTextNode:text=>({textContent:String(text),children:[]}),querySelector:sel=>root.querySelector(sel)};
 globalThis.window={innerWidth:1920,innerHeight:847,confirm:()=>true,addEventListener(){},removeEventListener(){}};
 const project={id:'proj-staff',code:'STF-1',name:'Staffing fixture',role:'manager',archived_at:null};
 const posts=[];
 let activeDialog=null;
 const state={week:'2026-12-07',staffDetailId:'proj-staff',staffExpanded:{'proj-staff':['ph-1']}};
 const wf=createReaWorkflows({
  api:async(method,url,payload)=>{
   if(method==='POST'){posts.push({url,payload});return {ok:true}}
   if(url.includes('/weekly-staffing'))return {project_id:'proj-staff',scope:'active_project_members',start_date:new URL('http://x'+url).searchParams.get('startDate'),items:[{person_id:'u1',days:[]}]};
   if(url.includes('/phases/order'))return {phase_ids:['ph-1']};
   if(url.includes('/phases?'))return {items:[{id:'ph-1',name:'Permit',state:'active',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'}],next_cursor:null};
   if(url.includes('/work-records?'))return {items:[{id:'rec-1',project_id:'proj-staff',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:2}],next_cursor:null};
   if(url.includes('/people'))return {items:[{id:'u1',name:'Fixture worker'}]};
   return null
  },
  actorId:'mgr-1',locale:'en',localDate:'2026-12-07',shellNavigation:true,enableMaster:false,
  getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},refresh(){},
  openDialog:d=>{d.open=true;activeDialog=d;root.append(d)},closeDialog:()=>{if(activeDialog){activeDialog.open=false;activeDialog.remove();activeDialog=null}},
  isValid:()=>true,state
 });
 await wf.reservations(root);
 const personRow=descendants(root).find(n=>n.classList.contains('mono-staff-timeline-row')&&n.dataset.personId==='u1');
 assert.ok(personRow);
 const track=descendants(personRow).find(n=>n.classList.contains('mono-staff-timeline-track'));
 track.getBoundingClientRect=()=>({x:0,y:0,width:280,height:34,left:0,top:0,right:280,bottom:34});
 const block=descendants(personRow).find(n=>n.classList.contains('mono-staff-day-block')&&n.dataset.date==='2026-12-08');
 assert.ok(block&&block.draggable===true);
 const dt={effectAllowed:'',dropEffect:'',setData(){}};
 block.ondragstart({dataTransfer:dt});
 assert.equal(dt.effectAllowed,'move');
 // Drag onto 2026-12-09 (index 2 of 28 -> clientX = 25 out of 280).
 let prevented=false;
 track.ondragover({clientX:25,dataTransfer:dt,preventDefault(){prevented=true}});
 assert.equal(prevented,true);
 assert.equal(dt.dropEffect,'move');
 track.ondrop({clientX:25,dataTransfer:dt,preventDefault(){}});
 assert.ok(activeDialog);
 assert.match(descendants(activeDialog).map(n=>n.textContent).join(' '),/Move allocation date/);
 assert.match(descendants(activeDialog).map(n=>n.textContent).join(' '),/2026-12-08 → 2026-12-09/);
 const reason=descendants(activeDialog).find(n=>n.tag==='textarea');
 reason.value='Move reservation date';
 await descendants(activeDialog).find(n=>n.tag==='form').onsubmit({preventDefault(){}});
 assert.equal(posts.length,1);
 assert.match(posts[0].url,/\/work-records\/rec-1\/move$/);
 assert.equal(posts[0].payload.work_date,'2026-12-09');
});

// December 13 comparison fixtures. These exercise the mounted UI through the
// lightweight DOM above. No layout, native input or database claims.
function residualWorkspace(t,api,config={}){
 let app;
 t.after(()=>app?.dispose());
 const h=portfolioHarness(t,{width:1920,height:847});
 const make=tag=>{
  const n=new PortfolioElement(tag);
  n.getAttribute=k=>n.attributes[k]??null;
  n.classList.toggle=(k,force)=>force?n.classList.add(k):n.classList.remove(k);
  Object.defineProperty(n,'selectedOptions',{get:()=>n.children.filter(c=>c.value===n.value)});
  return n;
 };
 document.createElement=make;
 document.createTextNode=text=>Object.assign(make('text'),{textContent:text});
 app=mountExecutionWorkspace(h.root,{api,actorId:'prj-test',localDate:'2026-12-13',locale:'en',guidedWorkspace:true,enableManagement:true,...config});
 return h;
}
function fixtureRead(url,projects){
 if(url==='/api/projects')return {projects:structuredClone(projects)};
 if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[],nodes:[]}};
 if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
 if(url.endsWith('/profile'))return {profile:{}};
 if(url.includes('/overview?'))return {sections:{tasks:{available:true,items:[]}}};
 return {items:[]};
}
test('Residual G01-G03 original search tokens, 33 rows, ring and day reset',async t=>{
 const projects=Array.from({length:33},(_,i)=>({id:String(i+1),name:i?'Fixture '+i:'001 Fixed Fee Project',code:String(23001+i),role:'member'}));
 const h=residualWorkspace(t,async(method,url)=>{
  assert.equal(method,'GET');
  if(url.endsWith('/management/summary')){
   const id=url.split('/')[3];
   if(id==='3')throw denied();
   return {basis:{currency:'USD',scale:2},coverage:{matching_currency:true,budgeted:1,phases:1},
    totals:{budget_minor:id==='2'?'100000':'45000000',logged_value_minor:id==='2'?'100001':'3090000'},phases:[],contracts:[]};
  }
  return fixtureRead(url,projects);
 });
 await settle();
 assert.equal(h.rows().length,33);
 assert.equal(h.sort().value,'az');
 const rings=['1','2','3'].map(id=>h.row(id).querySelector('.mono-fee-ring').textContent);
 console.log('G02 approved time ratio, excess, restricted',rings);
 assert.deepEqual(rings,['6%','>100%','—']);
 assert.deepEqual([450000,455900].map(x=>Math.round(30900*100/x)),[7,7]);
 const scale=h.find(n=>n.attributes['aria-label']==='Time scale');scale.value='day';scale.onchange();
 h.button('Today').click();
 const firstDay=()=>h.find(n=>n.classList.contains('mono-date-band')).title.slice(0,10);
 const current=()=>h.all(n=>n.classList.contains('mono-current')).length;
 h.button('>').click();h.button('>').click();
 assert.equal(current(),0);
 console.log('G03 pan',firstDay());h.button('Today').click();
 assert.equal(current(),1);assert.equal(firstDay(),'2026-11-23');assert.equal(h.rows().length,33);
 console.log('G03 Today',firstDay(),current(),h.sort().value);
 const search=value=>{const q=h.search();q.focus();q.value=value;q.oninput()};
 search('rea_no_match_20261213');await settle();assert.equal(h.rows().length,0);
 console.log('G03 empty',h.search().value,'date header',!!h.head(),'Today',!!h.button('Today'),'focus',document.activeElement===h.search());
 assert.ok(h.head()&&h.button('Today'));assert.equal(current(),1);
 assert.equal(h.current().length,0);assert.equal(document.activeElement,h.search());
 assert.match(h.text(),/PROJECTS \(0\)/);
 assert.equal(h.all(n=>n.classList.contains('mono-fee-ring')).length,0);
 h.button('Today').click();assert.ok(h.head());assert.equal(h.rows().length,0);
 search('001 fixed fee project');await settle();assert.equal(h.rows().length,1);
 h.row('1').click();await settle();h.back().click();await settle();
 console.log('G01 Back to projects',h.rows().length,h.sort().value,h.search().value);
 // DOUL Back restores the exact query. The original capture used the Projects sidebar.
 assert.equal(h.search().value,'001 fixed fee project');assert.equal(h.sort().value,'az');assert.equal(h.rows().length,1);
 h.row('1').click();await settle();
 const projectsRail=()=>h.find(n=>n.dataset.monoArea==='projects');
 projectsRail().click();await settle();
 assert.equal(h.search().value,'');assert.equal(h.sort().value,'az');assert.equal(h.rows().length,33);
 assert.equal(document.activeElement,h.row('1'));assert.deepEqual(h.current(),[h.row('1')]);
 h.sort().value='codeDesc';h.sort().onchange();
 search('001 fixed fee project');await settle();
 h.row('1').click();await settle();projectsRail().click();await settle();
 assert.equal(h.search().value,'');assert.equal(h.sort().value,'codeDesc');assert.equal(h.rows().length,33);
 assert.equal(document.activeElement,h.row('1'));
 console.log('G01 Projects sidebar clears query, 33 rows, az and codeDesc retained');
});
test('Residual G09 Dec 2023 original Fee values, minute quantization and no-point distinction',t=>{
 const h=portfolioHarness(t);
 const previous=globalThis.Option;
 globalThis.Option=class extends PortfolioElement {constructor(text,value){super('option');this.textContent=text;this.value=value}};
 t.after(()=>{if(previous)globalThis.Option=previous;else delete globalThis.Option});
 const make=document.createElement;
 document.createElement=tag=>Object.assign(make(tag),{selectedOptions:[]});
 const point={month:'2023-12',scenario_fee_minor:'18319355',staffed_minor:'580000',logged_minor:'3090000',invoiced_minor:'0',
  staffed_minutes:1920,logged_minutes:16200,scenario_hours_minutes:Math.round(1599.89*60)};
 let monthly;
 const draw=points=>{h.root.replaceChildren();monthly=null;drawPerformance(h.root,{basis:{scale:2,currency:'USD'},budget_minor:'45000000',points},'en',(_,heads,rows)=>{monthly={heads,rows}})};
 draw([point]);
 const hover=()=>{
  h.find(n=>n.tag==='circle'&&n.attributes['data-series']==='logged').emit('pointerenter');
  const tick=h.find(n=>n.tag==='text'&&n.textContent===point.month);
  assert.equal(tick.attributes['text-anchor'],'middle');
  assert.equal(tick.attributes.x,h.find(n=>n.tag==='circle').attributes.cx);
  const detail=h.find(n=>n.classList.contains('mono-performance-detail')).textContent;
  console.log('G09 pointerenter',detail,monthly.rows[0]);
  for(const value of monthly.rows[0])assert.ok(detail.includes(value));
 };
 hover();assert.deepEqual(monthly.rows[0],['2023-12','5,800.00 USD','30,900.00 USD','0.00 USD','450,000.00 USD','183,193.55 USD']);
 h.button('Hours').click();hover();
 assert.deepEqual(monthly.rows[0],['2023-12','32.00 h','270.00 h','1599.88 h']);
 assert.ok(!monthly.heads.some(s=>/invoice/i.test(s)));
 draw([]);assert.equal(monthly,null);assert.equal(h.all(n=>n.tag==='svg').length,0);
 assert.match(h.text(),/No recorded period data/);
 console.log('G09 underlying points=[] no graph or table');
});
test('Residual G07 phase schedule changes name then Cancel and Budget revisit',async t=>{
 const projects=[{id:'1',code:'23001',name:'001 Fixed Fee Project',role:'manager'}],writes=[];
 const phases=[['Schematic Design','2023-11-01','2023-11-29','8100000'],['Design Development','2023-11-30','2024-01-11','14400000'],['Construction Documentation','2024-01-12','2024-03-22','22500000']]
  .map(([name,forecast_start,forecast_finish,budget_minor],i)=>({id:'ph'+i,name,forecast_start,forecast_finish,budget:{budget_minor},state:'planned',phase_revision:1,fee_type:'fixed'}));
 let reads=0;
 const h=residualWorkspace(t,async(method,url)=>{
  if(method!=='GET'){writes.push(url);throw Error(url)}
  if(url.endsWith('/fee-plan')){
   reads++;return {can_write:true,phases:structuredClone(phases),plan:{currency:'USD',scale:2,services_minor:'45000000',consultants_minor:'590000',direct_minor:'0',allocations:[]},
    totals:{total_planned_minor:'45590000',allocated_minor:'45000000',unallocated_minor:'0'}};
  }
  if(url.endsWith('/phases/order'))return {phase_ids:phases.map(p=>p.id),can_write:true,revision:1};
  if(url.endsWith('/management/summary'))return {can_write:true,basis:{currency:'USD',scale:2},totals:{budget_minor:'45000000'},coverage:{matching_currency:true,budgeted:3,phases:3},phases:[],contracts:[]};
  return fixtureRead(url,projects);
 },{enableMaster:true});
 await settle();h.row('1').click();await settle();h.button('Budget').click();await settle();
 const check=()=>{
  const card=h.find(n=>n.id==='mono-phase-ph0');
  assert.ok(card);
  const text=descendants(card).map(n=>n.textContent).join(' ');
  for(const s of ['Schematic Design','2023-11-01 / 2023-11-29','81,000.00 USD','18.0%'])assert.ok(text.includes(s),text);
  assert.doesNotMatch(text,/draft unsaved/);
 };
 check();h.button('Edit phase schedule').click();
 const d=h.find(n=>n.tag==='dialog'&&n.open);
 const name=descendants(d).find(n=>n.value==='Schematic Design');
 name.value+=' - REA draft unsaved';name.emit('input');
 descendants(d).find(n=>n.textContent==='Cancel').click();
 assert.ok(!d.isConnected);check();
 h.button('Overview').click();await settle();h.button('Budget').click();await settle();check();
 assert.equal(reads,2);assert.deepEqual(writes,[]);
 console.log('G07 Cancel schedule, revisit',reads,'GETs',writes.length,'writes');
});

test('Residual G14-G15 dismissal, validation, template, lost receipt and 503 handoff',async t=>{
 const projects=[{id:'1',code:'EXISTING-01',name:'Fixture',role:'manager'}];
 const posts=[],receipts=new Map(),template={key:'permitting',name:'Permitting',phaseNames:['Design','Permit']};
 let failRead=false,failures=0,requests=0;
 const api=async(method,url,body)=>{
  const path=url.split('?')[0];
  if(method==='POST'){
   posts.push(structuredClone(body));
   if(path!=='/api/admin/projects/intake')throw Error(path);
   const key=body.operation_id;
   if(!receipts.has(key)){
    receipts.set(key,{project_id:'2'});projects.push({id:'2',code:body.code,name:body.name,role:'manager'});
    return {};
   }
   failRead=true;return receipts.get(key);
  }
  if(url==='/api/projects'&&failRead){failRead=false;failures++;throw Object.assign(Error('interrupted'),{status:503})}
  if(path==='/api/projects/registration')return {can_create:true};
  if(path==='/api/admin/projects/intake')return {clients:[],contacts:[],templates:[template,{key:'review',name:'Review',phaseNames:['Review','Close']}]};
  if(path==='/api/admin/projects')return {scope:'organization',accounts:[],projects:structuredClone(projects)};
  if(path.endsWith('/setup'))return {can_apply:true,profile:{},templates:[{...template,phases:template.phaseNames.map(name=>({key:name,name,deliverables:[]}))}]};
  if(path.endsWith('/intake'))return {intake:{preferred_template:'permitting'}};
  return fixtureRead(url,projects);
 };
 const h=residualWorkspace(t,api,{enableMaster:true,enableIntake:true,onAddProject:()=>requests++});
 await settle();
 const dialog=()=>h.find(n=>n.open&&n.className==='mono-intake-dialog');
 const add=async()=>{h.find(n=>n.classList.contains('execution-add-project')).click();await settle();assert.ok(dialog())};
 const pick=pred=>descendants(dialog()).find(pred);
 const button=label=>pick(n=>n.tag==='button'&&n.textContent===label);
 const input=label=>pick(n=>n.attributes['aria-label']===label);
 const submit=()=>pick(n=>n.tag==='form').onsubmit({preventDefault(){}});
 for(const label of ['Cancel','×']){await add();button(label).click();assert.equal(dialog(),undefined)}
 await add();
 const contract=pick(n=>n.value==='contract_review');contract.checked=true;contract.emit('change');await submit();
 let byteReads=0;
 const pdf=pick(n=>n.type==='file');pdf.files=[{name:'oversize.pdf',size:2097153,arrayBuffer(){byteReads++}}];
 pdf.onchange();button('Extract fields').click();await settle();
 assert.match(h.text(),/Extraction failed/);assert.equal(byteReads,0);assert.equal(posts.length,0);
 button('Back').click();
 const manual=pick(n=>n.value==='manual');manual.checked=true;manual.emit('change');
 await submit();await submit();
 input('Project name').value='Template Handoff Project';input('Project code').value='EXISTING-01';
 await submit();assert.equal(document.activeElement,input('Project code'));
 button('Back').click();await submit();
 assert.equal(input('Project name').value,'Template Handoff Project');assert.equal(input('Project code').value,'EXISTING-01');
 button('Back').click();
 const method=pick(n=>n.value==='template');method.checked=true;method.emit('change');await submit();
 const templatePicker=()=>pick(n=>n.tag==='select'&&n.children.some(v=>v.value==='permitting'));
 const picker=templatePicker();
 picker.value='review';picker.emit('change');
 assert.equal(pick(n=>n.className==='mono-phase-preview').textContent,'Review → Close');
 picker.value='permitting';picker.emit('change');
 assert.equal(pick(n=>n.className==='mono-phase-preview').textContent,'Design → Permit');
 button('Back').click();await submit();
 assert.equal(templatePicker().value,'permitting');
 assert.equal(pick(n=>n.className==='mono-phase-preview').textContent,'Design → Permit');
 assert.equal(posts.length,0);input('Project code').value='SYN-TPL-01';await submit();
 assert.match(h.text(),/Save status unknown/);await submit();
 assert.equal(failures,1);assert.equal(posts.length,2);assert.deepEqual(posts[0],posts[1]);assert.ok(posts[0].operation_id);
 assert.equal(posts[0].preferred_template,'permitting');assert.equal(receipts.size,1);
 h.button('Open settings').click();await settle();
 const setup=h.find(n=>n.open&&n.className==='execution-setup-dialog');assert.ok(setup);
 assert.equal(setup.querySelector('select').value,'permitting');
 assert.equal(posts.length,2);assert.equal(requests,0);
 console.log('G14/G15 dismiss, empty, duplicate, Back and preview before POST. Identical attempts',posts.length,'receipts',receipts.size,'503',failures,'setup',setup.open);
});
test('Residual G15 member handoff never queries admin intake',async t=>{
 let requests=0;const privileged=[];
 const h=residualWorkspace(t,async(method,url)=>{
  if(url.startsWith('/api/admin/')||method!=='GET')privileged.push(url);
  if(url==='/api/projects/registration')return {can_create:false};
  return fixtureRead(url,[]);
 },{enableMaster:true,enableIntake:true,onAddProject:()=>requests++});
 await settle();h.find(n=>n.classList.contains('execution-add-project')).click();await settle();
 assert.equal(requests,1);assert.deepEqual(privileged,[]);assert.equal(h.find(n=>n.open),undefined);
});

import {drawMonthlyUtilization} from '../apps/web/project-execution/utilization-ui.js';
import {weeklyUtilization} from '../services/project-execution/management-math.mjs';
import {drawUtilization} from '../apps/web/project-execution/management-ui.js';
test('Residual G13 official May inputs and missing capacity, period and denied-scope clearance',async t=>{
 const h=portfolioHarness(t);
 const make=document.createElement;
 document.createElement=tag=>Object.assign(make(tag),{checkValidity(){return Boolean(this.value)}});
 // S0187 aggregate May 2022. S0185 May 2023 has only the billable value,
 // so leave the available hours and utilization rate unknown.
 const may=monthlyUtilization(monthRange('2022-05',1),[{month:'2022-05',billable_minutes:18000,nonbillable_minutes:42000}],[],10);
 assert.equal(may.totals.declared_billable_share_percent,30);
 assert.equal(may.totals.approved_utilization_percent,null);
 const data=monthlyUtilization(monthRange('2023-05',2),[{month:'2023-05',billable_minutes:213435}],[],30);
 const state={utilMonth:'2023-05',utilCount:2,utilScope:'granted'},calls=[];
 let rows;
 await drawMonthlyUtilization(h.root,{path:'/test',state,locale:'en',isValid:()=>true,localDate:'2026-12-13',
  table:(_,labels,r)=>{rows=r},api:async(method,url)=>{
   calls.push(url);if(calls.length>1)throw denied();
   return {...data,scope:'granted_active_project_aggregate',authorized_people:30};
  }});
 const mark=h.find(n=>n.attributes['data-month']==='2023-05');
 mark.emit('pointerenter');
 const detail=()=>h.find(n=>n.className==='mono-util-point-detail').textContent;
 assert.match(detail(),/3,557.25/);assert.match(detail(),/Unknown/);assert.equal(rows[0][2],'3,557.25');
 console.log('G13 May 2022 share',may.totals.declared_billable_share_percent,'May 2023',detail());
 const pointer=detail();h.find(n=>n.attributes['data-month']==='2023-06').emit('focus');
 assert.notEqual(detail(),pointer);mark.emit('focus');assert.equal(detail(),pointer);
 const preset=h.find(n=>n.attributes['aria-label']==='Period preset');preset.value='6';preset.onchange();
 assert.equal(h.all(n=>n.tag==='svg').length,0);await settle();
 assert.match(calls[1],/startMonth=2026-06&months=6&scope=granted/);
 assert.doesNotMatch(h.text(),/3,557.25/);assert.match(h.text(),/Unavailable/);
 console.log('G13 grant denied after period change',calls,'stale SVGs',h.all(n=>n.tag==='svg').length);
});
test('Residual G11 People weekly hours, daily conflicts and unknown availability',t=>{
 const h=portfolioHarness(t);
 const people=[1455,1710,1440,2190,1635,2700].map((planned,i)=>{
  const days=Array.from({length:7},(_,d)=>({date:'2026-12-'+(14+d),available_minutes:d<5?480:0,
   planned_minutes:d<5?planned/5:0,approved_minutes:0,excess_minutes:d<5?Math.max(0,planned/5-480):0,multiple_projects:d===0}));
  return {person_id:'u'+i,name:'Fixture '+i,days,utilization:weeklyUtilization(days)};
 });
 const peoplePayload=JSON.stringify(people);
 drawUtilization(h.root,people,'en',()=>{});
 assert.equal(JSON.stringify(people),peoplePayload);
 const legend=h.find(n=>n.classList.contains('mono-utilization-key'));
 assert.deepEqual(legend.children.map(n=>n.textContent),['Approved project hours / declared available hours','Planned hours / declared available hours']);
 const ratioLanes=h.all(n=>n.classList.contains('mono-utilization-lane'));
 assert.equal(ratioLanes[0].dataset.kind,'approved');assert.match(ratioLanes[0].children[1].textContent,/^Approved:/);
 assert.equal(ratioLanes[1].dataset.kind,'planned');assert.match(ratioLanes[1].children[1].textContent,/^Planned:/);
 for(const [locale,approved,planned,unknown,zero] of [['ko','승인','계획','미확인','0%'],['vi','Đã duyệt','Kế hoạch','Chưa rõ','0%']]){
  const localized=new PortfolioElement('main');
  drawUtilization(localized,[{person_id:'localized',name:'Synthetic',days:[],utilization:{approved_project_percent:null,planned_percent:0}}],locale,()=>{});
  const lanes=descendants(localized).filter(n=>n.classList.contains('mono-utilization-lane'));
  assert.equal(lanes[0].dataset.kind,'approved');assert.equal(lanes[0].children[1].textContent,approved+': '+unknown);
  assert.equal(lanes[1].dataset.kind,'planned');assert.equal(lanes[1].children[1].textContent,planned+': '+zero);
 }
 const select=h.find(n=>n.attributes['aria-label']==='Employee');select.value='u5';select.onchange();
 assert.equal(people[5].utilization.planned_percent,112.5);
 assert.match(h.text(),/Multiple projects · Over capacity \+1.00 h/);
 const keys=people.map(p=>p.utilization.planned_minutes/60);
 assert.deepEqual(keys,[24.25,28.5,24,36.5,27.25,45]);
 console.log('G11 synthetic weekly hours on 40h basis',keys,'planned rates',people.map(p=>p.utilization.planned_percent));
 people[0].days[0].available_minutes=null;select.value='u0';select.onchange();
 assert.ok(h.find(n=>n.dataset.kind==='available'&&n.dataset.known==='false'));
 assert.doesNotMatch(h.text(),/Over capacity/);
});

test('PRJ-04 ratio legend, lanes and table agree and daily hours retain their own order',async t=>{
 const h=portfolioHarness(t);
 const day={date:'2026-12-06',available_minutes:420,planned_minutes:540,approved_minutes:180,excess_minutes:120};
 const incomplete=[day,{date:'2026-12-07',available_minutes:null,planned_minutes:null,approved_minutes:0}];
 const people=[{person_id:'a',name:'Sample',days:incomplete,utilization:weeklyUtilization(incomplete)},
  {person_id:'b',name:'Full week',days:[],utilization:{approved_project_percent:25,planned_percent:125}}];
 let table;
 drawUtilization(h.root,people,'en',(_,headers,rows)=>{table={headers,rows}});
 const key=h.root.querySelector('.mono-utilization-key').children;
 const labels=key.map(n=>n.textContent);
 assert.deepEqual(table.headers.slice(4,6),labels);
 assert.deepEqual(table.rows.map(r=>r.slice(4,6)),[['Unknown','Unknown'],['25%','125%']]);
 assert.deepEqual(key.map(n=>n.dataset.kind),['approved','planned']);
 for(const [i,lane] of h.root.querySelectorAll('.mono-utilization-lane').entries()){
  assert.equal(lane.dataset.kind,key[i%2].dataset.kind);
  assert.equal(lane.attributes.role,'img');
  assert.equal(lane.attributes['aria-label'],labels[i%2]+': '+table.rows[Math.floor(i/2)][4+i%2]);
 }
 const picker=h.find(n=>n.attributes['aria-label']==='Employee');picker.value='a';picker.onchange();
 assert.deepEqual(h.root.querySelectorAll('.mono-daily-utilization-lane').map(n=>n.attributes['aria-label']),
  ['Available: 7.00','Staffed: 9.00','Approved project hours: 3.00','Available: Unknown','Staffed: Unknown','Approved project hours: 0.00']);
 assert.match(h.text(),/Over capacity \+2\.00 h/);
 const css=await readFile(new URL('../apps/web/project-execution/workspace.css',import.meta.url),'utf8');
 assert.match(css,/\.mono-utilization-key span:before\{[^}]*background:var\(--series\)/);
 assert.match(css,/\.mono-utilization-fill\{[^}]*background:var\(--series\)/);
 assert.doesNotMatch(css,/\.mono-utilization-key [^{]*nth-child/);
});

test('PRJ-02 portfolio distinguishes zero, missing basis, denied access and failed reads on refresh',async t=>{
 const projects=['zero','missing','denied','failed','revoked'].map(id=>({id,code:id,name:'Fixture',role:'member'}));
 let revoked=false;
 const h=residualWorkspace(t,async(method,url)=>{
  assert.equal(method,'GET');
  if(!url.endsWith('/management/summary'))return fixtureRead(url,projects);
  const id=url.split('/')[3];
  if(id==='denied'||id==='revoked'&&revoked)throw denied();
  if(id==='failed')throw Object.assign(Error('Temporary failure'),{status:503});
  return {coverage:{matching_currency:true,phases:1,budgeted:id==='missing'?0:1},
   totals:{budget_minor:'10000',logged_value_minor:id==='zero'?'0':'2500'},phases:[]};
 });
 await settle();
 const description=id=>h.row(id).attributes['aria-description'];
 assert.equal(description('zero'),'Approved time value / budget 0%');
 assert.equal(description('revoked'),'Approved time value / budget 25%');
 for(const [id,status] of [['missing','No usable budget basis'],['denied','Financial access restricted'],['failed','Financial data unavailable']]){
  assert.equal(h.row(id).querySelector('.mono-fee-state')?.textContent,status);
  assert.equal(description(id),'Approved time value / budget · '+status);
 }
 revoked=true;h.button('Refresh').click();await settle();
 assert.equal(description('revoked'),description('denied'));
 assert.doesNotMatch(h.text(),/25%/);
 assert.equal(h.row('revoked').querySelector('.mono-fee-ring').title,description('denied'));
});

test('PRJ-02 approved-time ratio basis is visible in English, Korean and Vietnamese',async t=>{
 const projects=[{id:'basis',code:'BASIS',name:'Synthetic ratio basis',role:'member'}];
 const expected=[
  ['en','Approved time value / project budget','Approved time value / budget'],
  ['ko','승인 공수 환산액 / 프로젝트 예산','승인 공수 환산액 / 예산'],
  ['vi','Giá trị giờ đã duyệt / ngân sách dự án','Giá trị giờ đã duyệt / ngân sách']
 ];
 for(const [locale,label,metric] of expected)await t.test(locale,async t=>{
  const summary={basis:{currency:'USD',scale:2},totals:{budget_minor:'10000',logged_value_minor:'600'},coverage:{matching_currency:true,budgeted:1,phases:1}},before=JSON.stringify(summary);
  const h=residualWorkspace(t,async(method,url)=>{
   if(url.endsWith('/management/summary'))return summary;
   return fixtureRead(url,projects)
  },{locale});
  await settle();
  assert.equal(h.root.querySelector('.mono-fee-key')?.textContent,metric);
  const row=h.row('basis');
  assert.equal(row.attributes['aria-label'],'BASIS / Synthetic ratio basis');
  assert.equal(row.attributes['aria-description'],metric+' 6%');
  assert.equal(row.querySelector('.mono-fee-ring').attributes['aria-label'],metric+' 6%');
  row.click();await settle();
  const ring=h.find(n=>n.classList.contains('mono-fee-ring'));
  assert.equal(ring.textContent,'6%');assert.equal(ring.attributes['aria-label'],label+' 6%');
  assert.ok(h.text().includes(label),`${locale}: visible ratio basis`);
  assert.equal(JSON.stringify(summary),before);
 });
});

test('PRJ-03 no-match months differ from real zero and unknown values',async t=>{
 const h=portfolioHarness(t),rows=[];
 const previous=globalThis.Option;
 globalThis.Option=class extends PortfolioElement{constructor(text,value){super('option');this.textContent=text;this.value=value}};
 t.after(()=>{if(previous)globalThis.Option=previous;else delete globalThis.Option});
 const make=document.createElement;document.createElement=tag=>Object.assign(make(tag),{selectedOptions:[]});
 const data={basis:{scale:2,currency:'USD'},points:[
  {month:'2026-10',staffed_minutes:'0',logged_minutes:'0',scenario_hours_minutes:null},
  {month:'2026-11',staffed_minutes:'0',logged_minutes:null,scenario_hours_minutes:null},
  {month:'2026-12',staffed_minutes:'180',logged_minutes:'150',scenario_hours_minutes:'360'}
 ]};
 const before=JSON.stringify(data);
 const load=async(_,only,type)=>type?{points:[],fee_type:type,fee_filter_status:'no_match',empty_hours_context:true,context_months:data.points.map(p=>p.month)}:data;
 drawPerformance(h.root,{...data,points:data.points.slice(0,2)},'en',(_,headers,values)=>rows.push({headers,values}),{load});
 h.button('Hours').click();
 assert.deepEqual(rows.at(-1).values,[['2026-10','0.00 h','0.00 h'],['2026-11','0.00 h','Unknown']]);
 const choice=h.find(n=>n.attributes['aria-label']==='Fee type');
 choice.value='hourly';choice.onchange();await settle();
 assert.deepEqual(rows.at(-1).values,data.points.map(p=>[p.month,...Array(3).fill('No matching records')]));
 assert.equal(h.root.querySelectorAll('circle').length,0);
 assert.ok(h.button('Monthly CSV').disabled);
 choice.value='';choice.onchange();await settle();
 assert.deepEqual(rows.at(-1).values,[['2026-10','0.00 h','0.00 h','Unknown'],['2026-11','0.00 h','Unknown','Unknown'],['2026-12','3.00 h','2.50 h','6.00 h']]);
 assert.equal(h.button('Monthly CSV').disabled,false);
 assert.match(h.root.querySelector('circle').attributes['aria-label'],/Staffed: 0\.00 h.*Illustrative planned hours: Unknown/);
 assert.equal(JSON.stringify(data),before);
});

test('PRJ-05 selected month has locale-neutral visible YYYY-MM alongside the native picker',async t=>{
 const expected=[['en','Selected month (YYYY-MM)','Start month','Unknown'],['ko','선택한 월 (YYYY-MM)','시작 월','미확인'],['vi','Tháng đã chọn (YYYY-MM)','Tháng bắt đầu','Chưa rõ']];
 for(const [locale,label,start,unknown] of expected){
  const h=portfolioHarness(t),calls=[],state={};
  const report={scope:'own_active_accessible_projects',authorized_people:1,rows:[{month:'2026-11',approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:0,coverage_days:30,calendar_days:30,approved_utilization_percent:null,declared_billable_share_percent:null}],totals:{approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:0,coverage_days:30,calendar_days:30,approved_utilization_percent:null,declared_billable_share_percent:null}};
  const digest=JSON.stringify(report);
  const api=async(method,url)=>{
   calls.push([method,url,JSON.stringify(report)]);
   if(calls.length===1)return structuredClone(report);
   const month=new URL(url,'http://127.0.0.1').searchParams.get('startMonth'),full=month==='2026-11';
   const row={...report.totals,month,approved_minutes:full?900:180,billable_minutes:full?900:180,
    available_minutes:full?1800:null,coverage_days:full?30:1,calendar_days:full?30:31,approved_utilization_percent:full?50:null};
   return {...report,rows:[row],totals:row}
  };
  await drawMonthlyUtilization(h.root,{api,path:'/synthetic/utilization',locale,localDate:'2026-12-13',state,table:(parent,headers,values)=>parent.append(Object.assign(document.createElement('table'),{headers,values})),isValid:()=>true});
  const month=h.find(n=>n.tag==='input'&&n.type==='month');
  const basis=h.find(n=>n.classList.contains('mono-util-month-basis'));
  assert.ok(month&&basis,locale);assert.equal(basis.textContent,label+': '+month.value);
  assert.equal(month.attributes['aria-label'],start);
  assert.equal(calls[0][1],'/synthetic/utilization?startMonth='+encodeURIComponent(state.utilMonth)+'&months=6&scope=own');
  assert.equal(calls[0][2],digest);
  const count=h.root.querySelectorAll('select').find(n=>n.options.length===12);
  count.value='1';count.onchange();
  for(const [value,approved,coverage,rate] of [['2026-11','15','30/30','50%'],['2026-12','3','1/31',unknown]]){
   month.value=value;month.oninput();assert.equal(basis.textContent,label+': '+value);
   assert.equal(h.root.querySelector('table'),null);
   h.root.querySelector('form').onsubmit({preventDefault(){}});await settle();
   assert.equal(calls.at(-1)[1],'/synthetic/utilization?startMonth='+value+'&months=1&scope=own');
   const [row]=h.root.querySelector('table').values;
   assert.deepEqual([row[0],row[1],row[6],row[7]],[value,approved,coverage,rate]);
   const point=h.find(n=>n.attributes['data-month']===value);
   assert.ok(point.attributes['aria-label'].endsWith(value+' '+approved+' '+rate));
   assert.ok(h.root.querySelector('.mono-util-point-detail').textContent.includes(coverage));
  }
 }
});
test('Residual G03 Today from Dec 14 with 33 projects and A-Z',async t=>{
 const h=portfolioHarness(t),state={timelineScale:'day',timelineStart:'2026-12-14',timelineSort:'az'};
 const projects=Array.from({length:33},(_,i)=>({id:String(i),code:'P'+i,role:'member',name:'Demo '+i}));
 await createReaWorkflows({api:async(_,url)=>fixtureRead(url,projects),state,shellNavigation:true,
  locale:'en',localDate:'2026-12-13',getProjects:()=>projects,isValid:()=>true}).portfolio(h.root,null,()=>{});
 assert.equal(h.all(n=>n.classList.contains('mono-current')).length,0);
 h.button('Today').click();
 assert.equal(state.timelineStart,'2026-11-23');assert.equal(h.rows().length,33);assert.equal(h.sort().value,'az');
 const marker=h.find(n=>n.classList.contains('mono-current'));assert.match(marker.title,/2026-12-13/);
 console.log('G03 2026-12-14 ->',state.timelineStart,marker.title,marker.style.left,'of track',h.rows().length,state.timelineSort);
});

test('Residual G04 overlap, clipped dates, milestone and finance denial on the same plan',async t=>{
 const h=portfolioHarness(t);
 const projects=['authorized','restricted'].map(id=>({id,name:id,code:id,role:'member'}));
 const phases=[['A','2023-11-01','2023-11-29'],['B','2023-11-20','2024-01-11']]
  .map(([id,forecast_start,forecast_finish])=>({id,name:id,forecast_start,forecast_finish,state:'active'}));
 const nodes=[{id:'M',kind:'milestone',name:'Review',forecast_finish:'2023-11-29'}];
 const state={timelineScale:'day',timelineStart:'2023-10-30'};
 await createReaWorkflows({api:async(_,url)=>{
  if(url.endsWith('/baselines/preview'))return {snapshot:{phases,nodes}};
  if(url.endsWith('/management/summary')){
   if(url.includes('/restricted/'))throw denied();
   return {phases:[{id:'A',approved_minutes:120,fee_used_percent:45}]};
  }
  return fixtureRead(url,projects);
 },state,shellNavigation:true,enableManagement:true,locale:'en',localDate:'2026-12-13',getProjects:()=>projects,isValid:()=>true}).portfolio(h.root,null,()=>{});
 for(const id of ['authorized','restricted']){
  const row=h.row(id).parentElement,bars=row.querySelectorAll('.mono-phase-bar');
  assert.deepEqual(bars.map(b=>b.style.top),['9px','31px']);
  assert.equal(bars[1].style.width,'50%');
  assert.equal(row.querySelector('.mono-milestone').title,'Review / 2023-11-29');
  assert.equal(row.querySelectorAll('.mono-gantt-money').length,id==='authorized'?1:0);
  for(const bar of bars)assert.equal(bar.attributes['aria-description'],bar.title);
  if(id==='authorized')assert.match(bars[0].title,/45%.*2:00/);
  else assert.doesNotMatch(bars[0].title,/45%|2:00/);
  console.log('G04',id,bars.map(b=>[b.title,b.style.left,b.style.width,b.style.top]));
 }
});
test('Residual G10 G11 staff card search respects manager scope and active-phase filters',async t=>{
 const h=portfolioHarness(t),calls=[];
 const projects=['One','Two','Three','Restricted'].map((name,i)=>({id:String(i),name,code:'S'+i,role:i===3?'member':'manager'}));
 await createReaWorkflows({api:async(_,url)=>{calls.push(url);if(url.endsWith('/phases/order'))return {phase_ids:['ph']};return {items:url.includes('/1/')?[{id:'ph',state:'active'}]:[],next_cursor:null}},
  state:{},shellNavigation:true,locale:'en',localDate:'2026-12-13',getProjects:()=>projects,getProject:()=>null,isValid:()=>true}).reservations(h.root);
 const cards=()=>h.all(n=>n.className==='mono-staff-project-card').map(n=>n.dataset.projectId);
 assert.equal(calls.length,6);assert.ok(calls.every(s=>!s.includes('/3/')));
 assert.deepEqual(cards(),['0','1','2']);
 const q=h.find(n=>n.type==='search'),f=h.find(n=>n.tag==='select');
 q.value='Two';q.oninput();assert.deepEqual(cards(),['1']);
 q.value='rea_no_match_20261213';q.oninput();assert.deepEqual(cards(),[]);
 q.value='';q.oninput();f.value='empty';f.onchange();assert.deepEqual(cards(),['0','2']);
 f.value='active';f.onchange();assert.deepEqual(cards(),['1']);
 console.log('G10 manager cards 3 -> 1 -> 0, empty 2, active 1. Member-only project requests 0');
});

test('G09 Hours no-match retains calendar and labeled rows, clears to real values and denies stale access',async t=>{
 const h=portfolioHarness(t),prior=globalThis.Option;
 globalThis.Option=class extends PortfolioElement{constructor(text,value){super('option');this.textContent=text;this.value=value}};
 t.after(()=>{if(prior)globalThis.Option=prior;else delete globalThis.Option});
 const make=document.createElement;
 document.createElement=tag=>Object.assign(make(tag),{selectedOptions:[]});
 const dates=['2023-11','2023-12','2024-01','2024-02','2024-03','2024-04'];
 const all={phase_id:null,phases:[],billable_only:false,planned_completion:'2024-03-22',basis:{currency:'USD',scale:2},budget_minor:'45000000',
  points:dates.map(month=>({month,staffed_minutes:'1920',logged_minutes:'16200',scenario_hours_minutes:'95993',logged_minor:'3090000'}))};
 const empty={points:[],fee_type:'hourly',fee_filter_status:'no_match',context_months:dates,empty_hours_context:true,planned_completion:all.planned_completion};
 let override,denials=0,read=[];
 const load=async(id,only,type)=>{read.push([id,only,type]);if(override)return override();return type?empty:all};
 drawPerformance(h.root,all,'en',(node,headers,rows)=>node.append(Object.assign(make('table'),{headers,rows})),{load,localDate:'2023-12-13',deny(){denials++}});
 const choice=h.find(n=>n.attributes['aria-label']==='Fee type');
 const choose=async v=>{choice.value=v;choice.onchange();await settle()};
 const table=()=>h.find(n=>n.tag==='table');
 const count=cls=>h.all(n=>n.classList.contains(cls)||n.attributes.class===cls).length;
 h.button('Hours').click();
 await choose('hourly');
 assert.deepEqual(read.at(-1),['',false,'hourly']);
 assert.equal(count('mono-performance-svg'),1);assert.ok(count('mono-performance-axis')>=6);
 assert.equal(count('mono-performance-key'),3);
 assert.deepEqual(h.all(n=>n.attributes['data-calendar']).map(n=>n.attributes['data-calendar']),['completion','today']);
 assert.equal(h.all(n=>n.tag==='circle').length,0);
 assert.match(h.text(),/No results/);
 assert.deepEqual(table().rows,dates.map(m=>[m,'No matching records','No matching records','No matching records']));
 assert.ok(h.button('Monthly CSV').disabled);
 h.button('Fee').click();assert.equal(table(),undefined);assert.doesNotMatch(h.text(),/450,000|30,900/);
 h.button('Hours').click();await choose('');
 assert.equal(table().rows[1][2],'270.00 h');assert.ok(h.all(n=>n.tag==='circle').length>0);
 override=()=>({...empty,empty_hours_context:false});await choose('hourly');assert.equal(table(),undefined);
 override=()=>({fee_type:'fixed',points:[],fee_filter_status:'unclassified'});await choose('fixed');
 assert.match(h.text(),/classification unavailable/);assert.equal(count('mono-performance-svg'),0);
 override=()=>({fee_type:'hourly',points:[],fee_filter_status:'absent'});await choose('hourly');
 assert.equal(count('mono-performance-svg'),0);assert.equal(table(),undefined);
 override=()=>{throw denied()};await choose('');
 assert.equal(denials,1);assert.equal(count('mono-performance'),0);
});

test('G03 compact Today reveals the marker beyond the pinned list and keeps toolbar focus',async t=>{
 const h=portfolioHarness(t,{width:520,height:600});
 const projects=Array.from({length:33},(_,i)=>({id:String(i),code:'P'+i,name:'Demo '+i,role:'member'}));
 const state={timelineScale:'day',timelineStart:'2026-12-14'};
 // Synthetic client rects for a 500px scrollport, 240px sticky list and 1010px day axis.
 const make=document.createElement;
 document.createElement=tag=>{
  const n=make(tag);
  n.clientLeft=0;n.clientWidth=500;
  n._rect=()=>{
   const rect=(left,width)=>({left,width,right:left+width});
   if(n.classList.contains('mono-gantt-wrap'))return rect(10,500);
   if(n.classList.contains('mono-list-header'))return rect(10,240);
   if(n.classList.contains('mono-current'))return rect(250+1010*parseFloat(n.style.left)/100-h.wrap().scrollLeft,1010/42);
   return rect(10,100);
  };
  return n;
 };
 await createReaWorkflows({api:async(_,url)=>fixtureRead(url,projects),state,shellNavigation:true,
  locale:'en',localDate:'2026-12-13',getProjects:()=>projects,isValid:()=>true}).portfolio(h.root,null,()=>{});
 h.wrap().scrollTop=110;
 const today=h.button('Today');today.focus();today.click();
 assert.equal(h.wrap().scrollTop,110);
 const marker=h.root.querySelector('.mono-current').getBoundingClientRect();
 assert.ok(marker.left>=250&&marker.right<=510,'Dec 13 outside the visible timeline');
 assert.equal(state.timelineStart,'2026-11-23');
 assert.ok(document.activeElement===h.button('Today'),'Today lost focus');
 for(const label of ['>','<']){
  const control=h.button(label);control.focus();control.click();
  assert.ok(document.activeElement===h.button(label),label+' lost focus');
 }
 const scale=()=>h.find(n=>n.attributes['aria-label']==='Time scale');
 scale().focus();scale().value='week';scale().onchange();
 assert.ok(document.activeElement===scale());assert.equal(scale().value,'week');
});

test('G02 project badges stay legible on intake colors and preserve exact excess labels',async t=>{
 const h=portfolioHarness(t);
 const colors=['#16A34A','#EA580C','#2563EB','#7C3AED','#64748B'];
 const projects=colors.map((color,i)=>({id:String(i),name:'Fixture',role:'member',code:'P'+i,color}));
 await createReaWorkflows({api:async(method,url)=>{
  assert.equal(method,'GET');
  const project=projects[Number(url.split('/')[3])];
  if(url.endsWith('/intake'))return {intake:{color:project.color}};
  if(url.endsWith('/management/summary'))return {coverage:{matching_currency:true,phases:1,budgeted:1},
   totals:{budget_minor:'10000',logged_value_minor:project.id==='0'?'10001':'12500'},phases:[]};
  return fixtureRead(url,projects);
 },state:{},shellNavigation:true,enableIntake:true,enableManagement:true,locale:'en',localDate:'2026-12-13',
 getProjects:()=>projects,isValid:()=>true}).portfolio(h.root,null,()=>{});
 const luminance=hex=>hex.slice(1).match(/../g).reduce((sum,pair,i)=>{
  const c=parseInt(pair,16)/255;
  return sum+[.2126,.7152,.0722][i]*(c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
 },0);
 for(const {id,color} of projects){
  const row=h.row(id),badge=row.querySelector('.mono-project-code'),ring=row.querySelector('.mono-fee-ring');
  const label=id==='0'?'>100%':'125%';
  assert.equal(ring.textContent,label);assert.equal(ring.attributes['aria-label'],'Approved time value / budget '+label);
  assert.equal(badge.style.background,color);
  const a=luminance(color),b=luminance(badge.style.color);
  const ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
  assert.ok(ratio>=4.5,color+' contrast '+ratio);
 }
});

test('G01 area rail follows the active route and clears a stale Projects query',async t=>{
 const projects=[{id:'1',name:'Demo',code:'P1',role:'manager'}];
 const writes=[];
 const h=residualWorkspace(t,async(method,url)=>{
  if(method!=='GET')writes.push(method);
  if(url.endsWith('/management/summary'))return {contracts:[],phases:[],totals:{},coverage:{}};
  if(url.endsWith('/phases/order'))return {phase_ids:[]};
  return fixtureRead(url,projects)
 });
 await settle();
 h.sort().value='codeDesc';h.sort().onchange();h.search().value='no match';h.search().oninput();
 assert.equal(h.rows().length,0);
 for(const id of ['staff','time','home','money','analytics','contacts','projects']){
  h.find(n=>n.dataset.monoArea===id).click();await settle();
  const active=h.all(n=>n.dataset.monoArea&&n.attributes['aria-pressed']==='true');
  assert.deepEqual(active.map(n=>n.dataset.monoArea),[id]);
 }
 assert.equal(h.search().value,'');assert.equal(h.rows().length,1);assert.equal(h.sort().value,'codeDesc');
 assert.deepEqual(writes,[]);
});

test('G04 detail phase edges ignore the center, cancel previews and recheck access before review',async t=>{
 const {phaseEdges}=await import('../apps/web/project-execution/monograph-shell.js');
 const h=portfolioHarness(t),bar=document.createElement('button'),status=document.createElement('p');
 h.root.append(bar,status);status.textContent='Original';
 const phase={id:'p',name:'Phase',revision:7,forecast_start:'2026-02-25',forecast_finish:'2026-03-02'};
 const reviews=[];let allowed=true,capture=null;
 Object.assign(bar,{title:'Phase',style:{left:'20%',width:'30%'},_rect:()=>({left:140,width:210}),
  setPointerCapture:id=>{capture=id},hasPointerCapture:id=>capture===id,releasePointerCapture:()=>{capture=null}});
 phaseEdges({bar,track:{clientWidth:700},phase,min:Date.parse('2026-02-21'),max:Date.parse('2026-03-13'),
  locale:'en',status,canEdit:()=>allowed,review:draft=>reviews.push(draft)});
 const event=clientX=>({clientX,pointerId:1,button:0,isPrimary:true,preventDefault(){}});
 bar.onpointerdown(event(245));assert.equal(capture,null);
 bar.onpointerdown(event(142));bar.onpointermove(event(107));assert.match(status.textContent,/2026-02-24/);
 bar.onkeydown({key:'Escape',preventDefault(){}});bar.onpointerup(event(107));
 assert.equal(capture,null);assert.equal(bar.style.left,'20%');assert.equal(status.textContent,'Original');
 bar.onpointerdown(event(348));bar.onpointerup(event(418));
 assert.deepEqual(reviews,[{...phase,forecast_finish:'2026-03-04'}]);
 bar.onpointerdown(event(142));allowed=false;bar.onpointerup(event(107));
 assert.equal(reviews.length,1);assert.equal(capture,null);
});

test('G09 pending Hours filters clear prior values and CSV contains only rechecked rows',async t=>{
 const h=portfolioHarness(t),prior=globalThis.Option,downloads=[];
 globalThis.Option=class extends PortfolioElement{constructor(text,value){super('option');this.textContent=text;this.value=value}};
 t.after(()=>{if(prior)globalThis.Option=prior;else delete globalThis.Option});
 const make=document.createElement;
 document.createElement=tag=>{
  const n=Object.assign(make(tag),{selectedOptions:[]});
  if(tag==='a')n.click=()=>downloads.push(n.download);
  return n;
 };
 const blobs=[];
 t.mock.method(URL,'createObjectURL',blob=>{blobs.push(blob);return 'blob:fixture'});
 const data={points:[{month:'2023-12',staffed_minutes:1920,logged_minutes:16200,scenario_hours_minutes:95993}]};
 const pending=Promise.withResolvers();
 let response=pending.promise;
 drawPerformance(h.root,data,'en',(node,headers,rows)=>node.append(Object.assign(make('table'),{headers,rows})),{load:()=>response});
 const filter=h.find(n=>n.attributes['aria-label']==='Fee type'),csv=h.button('Monthly CSV');
 h.button('Hours').click();assert.equal(h.root.querySelector('table').rows[0][2],'270.00 h');
 filter.value='hourly';filter.onchange();
 assert.ok(csv.disabled);assert.equal(h.root.querySelector('table'),null);assert.equal(h.root.querySelector('svg'),null);
 pending.resolve({points:[],fee_filter_status:'no_match',fee_type:'hourly',empty_hours_context:true,context_months:['2023-12']});
 await settle();assert.ok(csv.disabled);assert.deepEqual(downloads,[]);
 response=data;filter.value='';filter.onchange();await settle();
 assert.equal(csv.disabled,false);
 response={points:[{...data.points[0],logged_minutes:60}]};
 csv.click();await settle();assert.deepEqual(downloads,[]);
 assert.equal(h.root.querySelector('table').rows[0][2],'1.00 h');
 csv.click();await settle();
 assert.deepEqual(downloads,['DICE-performance-hours.csv']);
 const text=await blobs[0].text();
 assert.match(text,/"2023-12","32.00 h","1.00 h","1599.88 h"/);
 assert.doesNotMatch(text,/270\.00|No matching records/);
});
