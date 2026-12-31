import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {mountExecutionWorkspace} from '../apps/web/project-execution/workspace.js';

const phase2HostSource=(await readFile(new URL('../apps/web/v018/phase2-host.js',import.meta.url),'utf8'))
 .replaceAll("import('/ui/phase2/project-execution/workspace.js')","__testImport('/ui/phase2/project-execution/workspace.js')");

class MockElement {
 constructor(tag,doc){
  this.tag=tag.toLowerCase();
  this.tagName=tag.toUpperCase();
  this.ownerDocument=doc;
  this.children=[];
  this.parent=null;
  this.parentElement=null;
  this.attributes={};
  this.dataset={};
  this.style={setProperty(k,v){this[k]=v}};
  this.listeners={};
  this.textContent='';
  this.value='';
  this.type='';
  this.id='';
  this.hidden=false;
  this.disabled=false;
  this.open=false;
  this.scrollTop=0;
  this.scrollLeft=0;
  this.clientWidth=1200;
  this.clientLeft=0;
  this.classList={
   set:new Set(),
   add:(...c)=>{for(const x of c)this.classList.set.add(x);this._syncClass()},
   remove:(...c)=>{for(const x of c)this.classList.set.delete(x);this._syncClass()},
   toggle:(c,force)=>{const on=force===undefined?!this.classList.set.has(c):Boolean(force);on?this.classList.set.add(c):this.classList.set.delete(c);this._syncClass()},
   contains:c=>this.classList.set.has(c)
  };
 }
 _syncClass(){this._className=[...this.classList.set].join(' ')}
 get className(){return this._className??''}
 set className(v){this.classList.set=new Set(String(v||'').split(/\s+/).filter(Boolean));this._syncClass()}
 get firstElementChild(){return this.children.find(c=>c instanceof MockElement)??null}
 get isConnected(){return this.tag==='body'||this.tag==='head'||Boolean(this.parent?.isConnected)}
 get options(){return this.children.filter(c=>c.tag==='option')}
 contains(node){
  for(let cur=node;cur;cur=cur.parentElement??cur.parent)if(cur===this)return true;
  return false;
 }
 append(...nodes){
  for(const node of nodes){
   if(typeof node==='string'){this.textContent+=node;continue}
   if(node.parent)node.remove();
   node.parent=this;node.parentElement=this;
   this.children.push(node);
   if(this.tag==='select'&&node.tag==='option'&&this.value==='')this.value=node.value;
  }
 }
 prepend(...nodes){
  for(const node of [...nodes].reverse()){
   if(node.parent)node.remove();
   node.parent=this;node.parentElement=this;
   this.children.unshift(node);
  }
 }
 insertBefore(node,ref){
  if(node.parent)node.remove();
  node.parent=this;node.parentElement=this;
  const i=this.children.indexOf(ref);
  if(i<0)this.children.push(node);else this.children.splice(i,0,node);
 }
 replaceChildren(...nodes){
  for(const c of this.children){c.parent=null;c.parentElement=null}
  this.children=[];
  this.append(...nodes);
 }
 remove(){
  if(!this.parent)return;
  this.parent.children=this.parent.children.filter(c=>c!==this);
  this.parent=null;this.parentElement=null;
 }
 setAttribute(k,v){this.attributes[k]=String(v);if(k==='id')this.id=String(v)}
 getAttribute(k){return this.attributes[k]??null}
 removeAttribute(k){delete this.attributes[k]}
 addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
 removeEventListener(type,fn){if(this.listeners[type])this.listeners[type]=this.listeners[type].filter(x=>x!==fn)}
 dispatchEvent(event){
  for(const fn of this.listeners[event.type]??[])fn(event);
 }
 click(){
  if(this.disabled)return;
  const e={target:this,currentTarget:this,preventDefault(){}};
  this.onclick?.(e);
  for(const fn of this.listeners.click??[])fn(e);
 }
 emit(type){
  const e={target:this,currentTarget:this,preventDefault(){}};
  this['on'+type]?.(e);
  for(const fn of this.listeners[type]??[])fn(e);
 }
 focus(){
  if(this.ownerDocument)this.ownerDocument.activeElement=this;
  const ev={type:'focusin',target:this};
  for(let cur=this;cur;cur=cur.parent)cur.dispatchEvent(ev);
 }
 showModal(){this.open=true}
 close(){this.open=false;this.emit('close')}
 checkValidity(){return !this.required||Boolean(this.value)}
 getBoundingClientRect(){return {top:40,bottom:80,left:20,right:220,width:200,height:40}}
 scrollIntoView(){}
 closest(sel){
  for(let cur=this;cur;cur=cur.parent)if(matchesSelector(cur,sel))return cur;
  return null;
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]??null}
 querySelectorAll(sel){
  const parts=sel.split(',').map(s=>s.trim()).filter(Boolean);
  const out=[];
  const walk=node=>{
   for(const c of node.children){
    if(c instanceof MockElement){
     if(parts.some(p=>matchesSelector(c,p)))out.push(c);
     walk(c);
    }
   }
  };
  walk(this);
  return out;
 }
}

function matchesSelector(el,sel){
 if(!el||!(el instanceof MockElement))return false;
 const segs=sel.trim().match(/(?:[^\s\[]|\[[^\]]*\])+/g)??[];
 if(segs.length>1){
  if(!matchesSimple(el,segs.at(-1)))return false;
  let cur=el.parent;
  for(let i=segs.length-2;i>=0;i--){
   while(cur&&!matchesSimple(cur,segs[i]))cur=cur.parent;
   if(!cur)return false;
   cur=cur.parent;
  }
  return true;
 }
 return matchesSimple(el,segs[0]??sel);
}

function matchesSimple(el,sel){
 if(sel==='*')return true;
 const tokens=sel.match(/([.#]?[a-zA-Z0-9_-]+|\[[^\]]+\])/g)??[];
 if(!tokens.length)return false;
 for(const tok of tokens){
  if(tok.startsWith('.')){if(!el.classList.contains(tok.slice(1)))return false}
  else if(tok.startsWith('#')){if(el.id!==tok.slice(1))return false}
  else if(tok.startsWith('[')){
   const m=/^\[([^=\]]+)(?:="([^"]*)")?\]$/.exec(tok);
   if(!m)return false;
   const [,attr,val]=m;
   const actual=attr.startsWith('data-')
    ? el.dataset[attr.slice(5).replace(/-([a-z])/g,(_,c)=>c.toUpperCase())]
    : attr==='type'?el.type:el.attributes[attr];
   if(val===undefined){if(actual===undefined||actual===null)return false}
   else if(String(actual??'')!==val)return false;
  }else{
   if(el.tag!==tok.toLowerCase())return false;
  }
 }
 return true;
}

const settle=async(n=25)=>{for(let i=0;i<n;i++)await new Promise(r=>setImmediate(r))};

function createHostHarness(t,{apiHandler,initialPerson={id:'user-a',name:'Alice'},initialToken='tok-a1',tokenless=false,capabilities}){
 const saved={};
 for(const k of ['document','window','localStorage','sessionStorage','Node','requestAnimationFrame'])saved[k]=globalThis[k];
 let cleanup=()=>{};
 t.after(()=>{cleanup();Object.assign(globalThis,saved)});

 const localStore=new Map(),sessionStore=new Map();
 const makeStorage=map=>({
  getItem:k=>map.has(k)?map.get(k):null,
  setItem:(k,v)=>map.set(k,String(v)),
  removeItem:k=>map.delete(k),
  clear:()=>map.clear(),
  keys:()=>[...map.keys()],
  entries:()=>[...map.entries()]
 });
 const localStorage=makeStorage(localStore);
 const sessionStorage=makeStorage(sessionStore);

 const docListeners={};
 const winListeners={};
 const doc={
  head:null,
  body:null,
  activeElement:null,
  documentElement:null,
  createElement(tag){return new MockElement(tag,doc)},
  createElementNS(_,tag){return new MockElement(tag,doc)},
  createTextNode(text){const n=new MockElement('#text',doc);n.textContent=String(text);return n},
  getElementById(id){return doc.body.querySelector('#'+id)},
  querySelector(sel){return doc.head.querySelector(sel)??doc.body.querySelector(sel)},
  addEventListener(type,fn){(docListeners[type]??=[]).push(fn)},
  removeEventListener(type,fn){if(docListeners[type])docListeners[type]=docListeners[type].filter(x=>x!==fn)},
  dispatchEvent(ev){for(const fn of docListeners[ev.type]??[])fn(ev)}
 };
 doc.head=new MockElement('head',doc);
 doc.body=new MockElement('body',doc);
 doc.documentElement=new MockElement('html',doc);
 doc.activeElement=doc.body;

 const app=doc.createElement('div');app.id='app';app.dataset.nav='messages';
 const wsRoot=doc.createElement('div');wsRoot.id='phase2-workspace';
 const timeline=doc.createElement('div');timeline.id='timeline';
 const navMessages=doc.createElement('button');navMessages.id='nav-messages';
 const navCalendar=doc.createElement('button');navCalendar.id='nav-calendar';
 const navMail=doc.createElement('button');navMail.id='nav-mail';
 const navProjects=doc.createElement('button');navProjects.id='nav-projects';
 doc.body.append(app,wsRoot,timeline,navMessages,navCalendar,navMail,navProjects);

 const win={
  innerWidth:1920,
  innerHeight:847,
  addEventListener(type,fn){(winListeners[type]??=[]).push(fn)},
  removeEventListener(type,fn){if(winListeners[type])winListeners[type]=winListeners[type].filter(x=>x!==fn)},
  dispatchEvent(ev){for(const fn of winListeners[ev.type]??[])fn(ev)},
  diceSettingsUi:{
   settingsNode:(tag,text)=>{const n=doc.createElement(tag);if(text)n.textContent=text;return n},
   settingNames:()=>({calendar:'Calendar',mail:'Mail'}),
   unready:()=>'Unavailable',
   activeSetting:()=>true
  },
  diceRegisterSettingsSection(){},
  confirm:()=>true
 };

 globalThis.document=doc;
 globalThis.window=win;
 globalThis.localStorage=localStorage;
 globalThis.sessionStorage=sessionStorage;
 globalThis.Node=MockElement;
 globalThis.requestAnimationFrame=fn=>{fn();return 1};

 const requests=[];
 let currentApi=apiHandler;
 const api=async(path,method='GET',data,options)=>{
  requests.push({method,path,actor:ctx.person?.id??null});
  return currentApi(method,path,data,options);
 };

 const info=capabilities??{
  phase2:{calendar:false,mail:false},
  project_execution:true,
  project_execution_capabilities:{
   management:true,
   master_data:false,
   intake:true,
   finance_records:false,
   workforce_declarations:true
  }
 };

 const ctx=vm.createContext({
  window:win,
  document:doc,
  localStorage,
  sessionStorage,
  crypto:globalThis.crypto,
  Intl:globalThis.Intl,
  Event:globalThis.Event,
  CustomEvent:globalThis.CustomEvent,
  URLSearchParams:globalThis.URLSearchParams,
  requestAnimationFrame:globalThis.requestAnimationFrame,
  console:globalThis.console,
  person:initialPerson,
  ...(tokenless?{}:{token:initialToken}),
  appInfo:Promise.resolve(info),
  rendered:new Map(),
  api,
  uiLanguage:()=>'en',
  versionedStaticUiPath:p=>p,
  icon:k=>doc.createElement('span'),
  textNode:(tag,cls,text)=>{const n=doc.createElement(tag);n.className=cls;n.textContent=text;return n},
  t:s=>s,
  notify(){},
  $:id=>doc.getElementById(id),
  showNavigation(view){
   app.dataset.nav=view;
   doc.dispatchEvent(new Event('dice-navigation-change'));
  },
  __testImport:async specifier=>{
   if(specifier==='/ui/phase2/project-execution/workspace.js')return {mountExecutionWorkspace};
   throw Error('Unexpected dynamic import: '+specifier);
  }
 });

 const script=new vm.Script(phase2HostSource,{filename:'phase2-host.js'});
 script.runInContext(ctx);
 cleanup=()=>ctx.showNavigation('messages');

 return {
  ctx,doc,win,app,wsRoot,navProjects,navMessages,requests,localStore,sessionStore,
  setApi(fn){currentApi=fn},
  async navigate(view,{focusNav=false}={}){
   if(focusNav&&view==='projects')navProjects.focus();
   if(focusNav&&view==='messages')navMessages.focus();
   ctx.showNavigation(view);
   await settle();
  },
  setSession(person,token){ctx.person=person;ctx.token=token},
  broadcastLogout(id){
   win.dispatchEvent({type:'storage',key:'dice.auth.logout.v1',newValue:JSON.stringify({id,at:Date.now()})});
  },
  search:()=>wsRoot.querySelector('.mono-list-header input[type="search"]')??wsRoot.querySelector('input[type="search"]'),
  sort:()=>wsRoot.querySelector('.mono-project-controls select'),
  rows:()=>wsRoot.querySelectorAll('.mono-project-label'),
  row:id=>wsRoot.querySelectorAll('.mono-project-label').find(x=>x.dataset.projectId===id),
  wrap:()=>wsRoot.querySelector('.mono-gantt-wrap')??wsRoot.querySelector('.rea-grid-wrap'),
  areaBtn:id=>wsRoot.querySelector('[data-mono-area="'+id+'"]'),
  backBtn:()=>wsRoot.querySelector('[data-rea-view="portfolio"]'),
  text:()=>wsRoot.querySelectorAll('*').map(x=>x.textContent).join('\n')
 };
}

function makeSyntheticApi(getProjects,{onRequest,failProjects=null,deferProjects=null}={}){
 return async(method,url)=>{
  onRequest?.(method,url);
  assert.equal(method,'GET');
  if(url==='/api/projects'){
   if(deferProjects){const p=deferProjects();if(p)return p}
   if(failProjects){const err=failProjects();if(err)throw err}
   return {projects:getProjects()};
  }
  if(url.endsWith('/baselines/preview')){
   return {snapshot:{phases:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',revision:1}],nodes:[]}};
  }
  if(url.includes('/dashboard?')){
   return {as_of:'2026-12-13',phases:{active:1},deliverables:{rework:0,reject:0},milestones:{past_forecast:0},plan_nodes:{},issues:{},issues_past_due:0};
  }
  if(url.endsWith('/management/summary')){
   return {basis:{currency:'USD',scale:2},coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'100000',logged_value_minor:'25000'},phases:[],contracts:[]};
  }
  if(url.endsWith('/intake'))return {intake:{billable:true}};
  if(url.endsWith('/profile'))return {profile:{}};
  if(url.includes('/phases/order'))return {phase_ids:['ph1']};
  if(url.includes('/phases'))return {items:[{id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',revision:1}],next_cursor:null};
  if(url.includes('/work-records'))return {items:[],next_cursor:null};
  if(url.includes('/people'))return {items:[{id:'user-a',name:'Alice'}]};
  if(url.includes('/weekly-staffing'))return {project_id:url.split('/')[3],scope:'active_project_members',start_date:new URL('http://x'+url).searchParams.get('startDate'),items:[]};
  if(url.includes('/utilization?')){
   const u=new URL('http://x'+url);
   return {
    scope:'own_active_accessible_projects',
    authorized_people:1,
    totals:{approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:null,coverage_days:0,calendar_days:30,approved_utilization_percent:null,declared_billable_share_percent:null},
    rows:[{month:u.searchParams.get('startMonth'),approved_minutes:0,billable_minutes:0,nonbillable_minutes:0,unknown_minutes:0,available_minutes:null,coverage_days:0,calendar_days:30,approved_utilization_percent:null,declared_billable_share_percent:null}]
   };
  }
  if(url==='/api/projects/registration')return {can_create:false,requests:[],next_offset:null};
  if(url.endsWith('/management/party'))return {items:[{id:'pt1',payload:{role:'client',name:'Acme Client',contact:'Kim',email:'a@example.test',phone:'010',active:true}},{id:'pt2',payload:{role:'consultant',name:'Beta Consultant',contact:'Lee',email:'b@example.test',phone:'011',active:true}}]};
  if(url.endsWith('/master-data/parties'))return {items:[]};
  if(url.endsWith('/master-data/roles'))return {items:[]};
  if(url.endsWith('/plan'))return {phases:[],nodes:[],predecessors:[]};
  return {items:[]};
 };
}

test('P02 same-session round trip Projects->Messenger->Projects restores query, period, scroll, focus, preserves sort and keeps queries memory-only',async t=>{
 const projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 const h=createHostHarness(t,{apiHandler:makeSyntheticApi(()=>projects)});
 await settle();

 // Enter Projects, set sort=codeDesc, query='Fixture Alpha' (1 row), shift period, scroll, focus row p1.
 await h.navigate('projects',{focusNav:true});
 assert.equal(h.rows().length,2);
 h.sort().value='codeDesc';h.sort().emit('change');
 h.search().value='Fixture Alpha';h.search().emit('input');
 assert.equal(h.rows().length,1);
 assert.equal(h.rows()[0].dataset.projectId,'p1');
 // Change time scale to week and advance period once.
 const scaleSel=h.wsRoot.querySelector('[data-timeline-action="scale"]');
 scaleSel.value='week';scaleSel.emit('change');
 h.wsRoot.querySelector('[data-timeline-action="next"]').click();
 const periodCaptionBefore=h.wsRoot.querySelector('.mono-date-band').title;
 h.wrap().scrollTop=140;h.wrap().scrollLeft=64;
 h.row('p1').focus();

 // Verify sidebar scroll capture & restore alongside gantt scroll.
 const sidebarEl=h.wsRoot.querySelector('.execution-sidebar');
 sidebarEl.scrollTop=75;
 // Leave Projects for Messenger -> workspace disposed.
 await h.navigate('messages',{focusNav:true});
 assert.equal(h.wsRoot.children.length,0);
 assert.equal((h.wsRoot.listeners.focusin??[]).length,0,'dispose must remove focusin listener from root');

 // Verify no private query or project data leaked to localStorage/sessionStorage; only sort preference exists.
 assert.equal(h.sessionStore.size,0);
 assert.deepEqual([...h.localStore.keys()],['dice.projects.sort.v1.user-a']);
 assert.equal(h.localStore.get('dice.projects.sort.v1.user-a'),'codeDesc');

 // Measure requests on return: Projects -> Messenger -> Projects.
 const reqStart=h.requests.length;
 await h.navigate('projects',{focusNav:true});
 const roundTripReqs=h.requests.slice(reqStart);
 const dirReqs=roundTripReqs.filter(r=>r.path==='/api/projects');
 assert.equal(dirReqs.length,1,'Must fetch fresh authoritative /api/projects exactly once on return');
 assert.equal(h.search().value,'Fixture Alpha','Query must restore instead of resetting to empty');
 assert.equal(h.rows().length,1,'Filtered query Fixture Alpha must still yield 1 row');
 assert.equal(h.rows()[0].dataset.projectId,'p1');
 assert.equal(h.sort().value,'codeDesc','Persisted user-scoped sort codeDesc must remain');
 assert.equal(h.wsRoot.querySelector('[data-timeline-action="scale"]').value,'week');
 assert.equal(h.wsRoot.querySelector('.mono-date-band').title,periodCaptionBefore,'Timeline period must restore');
 assert.equal(h.wrap().scrollTop,140,'Gantt vertical scroll must restore');
 assert.equal(h.wrap().scrollLeft,64,'Gantt horizontal scroll must restore');
 assert.equal(h.wsRoot.querySelector('.execution-sidebar').scrollTop,75,'Sidebar vertical scroll must restore');
 assert.equal(h.doc.activeElement===h.row('p1'),true,'Focus must restore to previously focused project row');
 console.log('P02 portfolio roundtrip',JSON.stringify({directoryRequests:dirReqs.length,totalRequests:roundTripReqs.length,rows:h.rows().length,query:h.search().value,sort:h.sort().value,scroll:[h.wrap().scrollTop,h.wrap().scrollLeft],focusProjectId:h.doc.activeElement?.dataset?.projectId??null}));

 // Focus non-stealing: if user moves focus elsewhere before async restore finishes, do not steal focus.
 const otherControl=h.doc.createElement('button');otherControl.id='other-control';h.doc.body.append(otherControl);
 await h.navigate('messages',{focusNav:true});
 h.ctx.showNavigation('projects');
 otherControl.focus();
 await settle();
 assert.equal(h.doc.activeElement===otherControl,true,'Restore must not steal focus if user already moved focus elsewhere');
 assert.equal(h.wrap().scrollTop,140,'Scroll still restores even when focus moved elsewhere');
});

test('P02 project detail route, Back navigation, explicit area rail reset, and global period tabs restore cleanly',async t=>{
 const projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 const h=createHostHarness(t,{apiHandler:makeSyntheticApi(()=>projects)});
 await settle();

 // Filter -> open p1 -> switch to Plan tab -> Messenger -> Projects -> stays on p1 Plan without portfolio fan-out.
 await h.navigate('projects');
 h.sort().value='codeDesc';h.sort().emit('change');
 h.search().value='Fixture Alpha';h.search().emit('input');
 h.row('p1').click();await settle();
 const planBtn=h.wsRoot.querySelectorAll('nav button').find(b=>b.textContent==='Plan');
 planBtn.click();await settle();
 assert.equal(planBtn.getAttribute('aria-pressed'),'true');

 await h.navigate('messages');
 const reqBeforeDetailReturn=h.requests.length;
 await h.navigate('projects');
 const detailReturnReqs=h.requests.slice(reqBeforeDetailReturn).map(r=>r.path);
 assert.equal(detailReturnReqs.filter(p=>p==='/api/projects').length,1);
 assert.equal(detailReturnReqs.some(p=>p.includes('/projects/p2/')),false,'Restoring detail route must not fan out to unrelated project p2');
 console.log('P02 detail roundtrip',JSON.stringify({requests:detailReturnReqs.length,p2Requests:detailReturnReqs.filter(p=>p.includes('/projects/p2/')).length}));
 const restoredPlanBtn=h.wsRoot.querySelectorAll('nav button').find(b=>b.textContent==='Plan');
 assert.equal(restoredPlanBtn.getAttribute('aria-pressed'),'true');

 // Back to projects still restores filtered portfolio (Fixture Alpha, 1 row).
 h.backBtn().click();await settle();
 assert.equal(h.search().value,'Fixture Alpha');
 assert.equal(h.rows().length,1);
 assert.equal(h.row('p1').getAttribute('aria-current'),'true');

 // Explicit Projects area rail click inside module clears search and shows 2 rows while keeping codeDesc.
 h.row('p1').click();await settle();
 h.areaBtn('projects').click();await settle();
 assert.equal(h.search().value,'');
 assert.equal(h.rows().length,2);
 assert.equal(h.sort().value,'codeDesc');

 // Leaving after explicit reset and returning keeps the cleared search (does not resurrect Fixture Alpha).
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.search().value,'');
 assert.equal(h.rows().length,2);
 assert.equal(h.sort().value,'codeDesc');

 // Global period tab: Timesheet next week -> Messenger -> Projects restores Timesheet and shifted week.
 h.areaBtn('time').click();await settle();
 const weekBefore=h.wsRoot.querySelector('.mono-timesheet-bar strong').textContent;
 h.wsRoot.querySelector('.mono-timesheet-bar button[aria-label="Next"]').click();await settle();
 const weekShifted=h.wsRoot.querySelector('.mono-timesheet-bar strong').textContent;
 assert.notEqual(weekShifted,weekBefore);
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.wsRoot.querySelector('.mono-timesheet-bar strong').textContent,weekShifted);

 // Global utilization preset -> Messenger -> Projects restores preset.
 h.areaBtn('analytics').click();await settle();
 const utilNav=h.wsRoot.querySelector('[data-rea-view="firmUtilization"]');
 utilNav.click();await settle();
 const presetSel=h.wsRoot.querySelector('select[aria-label="Period preset"]');
 presetSel.value='3';presetSel.emit('change');await settle();
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.wsRoot.querySelector('select[aria-label="Period preset"]').value,'3');

 // Explicit diceInitialProject deep-link takes precedence over restored state.
 await h.navigate('messages');
 h.win.diceInitialProject={id:'p2',start:'manual'};
 await h.navigate('projects');
 const activeOverviewBtn=h.wsRoot.querySelectorAll('nav button').find(b=>b.textContent==='Overview');
 assert.equal(activeOverviewBtn.getAttribute('aria-pressed'),'true','diceInitialProject must open requested project detail');
 assert.equal(h.wsRoot.querySelector('header h2').textContent,'Fixture Beta');
});

test('P02 logout and account switch discard in-memory state and prevent cross-actor leakage',async t=>{
 const aliceProjects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 const bobProjects=[
  {id:'p9',code:'29009',name:'Bob Private Project',role:'member',archived_at:null}
 ];
 const h=createHostHarness(t,{
  apiHandler:makeSyntheticApi(()=>h.ctx.person?.id==='user-b'?bobProjects:aliceProjects),
  initialPerson:{id:'user-a',name:'Alice'},
  initialToken:'tok-a1'
 });
 await settle();

 // Alice filters to Fixture Alpha, sets codeDesc, leaves to Messenger.
 await h.navigate('projects');
 h.sort().value='codeDesc';h.sort().emit('change');
 h.search().value='Fixture Alpha';h.search().emit('input');
 assert.equal(h.rows().length,1);
 await h.navigate('messages');

 // Logout broadcast + session clear, then Alice logs back in with new token -> must start fresh (no stale query).
 h.broadcastLogout('user-a');
 h.setSession(null,'');
 await h.navigate('messages');
 h.setSession({id:'user-a',name:'Alice'},'tok-a2');
 await h.navigate('projects');
 assert.equal(h.search().value,'','Logout + re-login must not restore private query');
 assert.equal(h.rows().length,2);
 assert.equal(h.sort().value,'codeDesc','User-scoped sort preference still applies for Alice');

 // Alice sets private query again -> switches to Bob -> switches back to Alice.
 h.search().value='Fixture Alpha';h.search().emit('input');
 await h.navigate('messages');
 h.setSession({id:'user-b',name:'Bob'},'tok-b1');
 await h.navigate('projects');
 assert.equal(h.search().value,'','Bob must not inherit Alice query');
 assert.equal(h.sort().value,'az','Bob must not inherit Alice sort');
 assert.equal(h.rows().length,1);
 assert.equal(h.rows()[0].dataset.projectId,'p9');
 assert.doesNotMatch(h.text(),/Fixture Alpha|Fixture Beta/);

 // Switch back to Alice -> her prior in-memory session state was discarded on account switch.
 await h.navigate('messages');
 h.setSession({id:'user-a',name:'Alice'},'tok-a3');
 await h.navigate('projects');
 assert.equal(h.search().value,'','Account switch must clear prior actor in-memory state');
 assert.equal(h.rows().length,2);
 assert.doesNotMatch(h.text(),/Bob Private Project/);

 // Direct workspace mount rejects mismatched actorId initialState.
 const directRoot=h.doc.createElement('main');h.doc.body.append(directRoot);
 const direct=mountExecutionWorkspace(directRoot,{
  api:makeSyntheticApi(()=>bobProjects),
  actorId:'user-b',
  localDate:'2026-12-13',
  guidedWorkspace:true,
  enableManagement:true,
  initialState:{actorId:'user-a',tab:'dashboard',projectId:'p1',rea:{timelineQuery:'Leaked'}}
 });
 await settle();
 assert.equal(directRoot.querySelector('.mono-list-header input[type="search"]').value,'');
 assert.equal(directRoot.querySelectorAll('.mono-project-label').length,1);
 direct.dispose();
});

test('P02 revoked project or downgraded role is discarded on return without stale rendering',async t=>{
 let projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 const h=createHostHarness(t,{apiHandler:makeSyntheticApi(()=>projects)});
 await settle();

 // Open p1 Plan tab, leave to Messenger.
 await h.navigate('projects');
 h.row('p1').click();await settle();
 h.wsRoot.querySelectorAll('nav button').find(b=>b.textContent==='Plan').click();await settle();
 await h.navigate('messages');

 // Revoke p1 on server before returning to Projects.
 projects=[{id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}];
 const reqStart=h.requests.length;
 await h.navigate('projects');
 const afterRevokeReqs=h.requests.slice(reqStart).map(r=>r.path);
 assert.equal(afterRevokeReqs.some(p=>p.includes('/projects/p1/')),false,'Must not query revoked project p1');
 assert.equal(h.rows().length,1,'Must fall back to portfolio showing only authorized project p2');
 assert.equal(h.rows()[0].dataset.projectId,'p2');
 assert.doesNotMatch(h.text(),/Fixture Alpha/);

 // Manager-only route (reservations) downgraded to member -> falls back to portfolio.
 projects=[{id:'p2',code:'24002',name:'Fixture Beta',role:'manager',archived_at:null}];
 await h.navigate('messages');
 await h.navigate('projects');
 h.areaBtn('staff').click();await settle();
 const resBtn=h.wsRoot.querySelector('[data-rea-view="reservations"]');
 resBtn.click();await settle();
 await h.navigate('messages');
 projects=[{id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}];
 await h.navigate('projects');
 assert.equal(h.rows().length,1,'Downgraded member must fall back to portfolio');
 assert.equal(h.rows()[0].dataset.projectId,'p2');

 // Explicit 403 on /api/projects clears stored state and renders unavailable notice.
 h.search().value='Fixture Beta';h.search().emit('input');
 await h.navigate('messages');
 h.setApi(makeSyntheticApi(()=>projects,{failProjects:()=>Object.assign(Error('Forbidden'),{status:403})}));
 await h.navigate('projects');
 assert.match(h.text(),/Unavailable/);
 assert.equal(h.rows().length,0);
 await h.navigate('messages');
 h.setApi(makeSyntheticApi(()=>projects));
 await h.navigate('projects');
 assert.equal(h.search().value,'','403 revocation must discard previously saved query');
});

test('P02 rapid module switching and transient failed API race preserve safety and avoid stale overwrites',async t=>{
 const projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 let deferred=null;
 let failNext=false;
 const h=createHostHarness(t,{
  apiHandler:makeSyntheticApi(()=>projects,{
   deferProjects:()=>deferred?deferred.promise:null,
   failProjects:()=>failNext?Object.assign(Error('Temporary 500'),{status:500}):null
  })
 });
 await settle();

 // Establish valid state: Fixture Alpha (1 row), scroll 90.
 await h.navigate('projects');
 h.search().value='Fixture Alpha';h.search().emit('input');
 h.wrap().scrollTop=90;
 await h.navigate('messages');

 // Rapid switch: Projects (deferred /api/projects) -> Messenger BEFORE it resolves -> Projects (fast).
 deferred=Promise.withResolvers();
 h.ctx.showNavigation('projects');
 await settle(5);
 h.ctx.showNavigation('messages');
 await settle(5);
 const staleDeferred=deferred;
 deferred=null;
 await h.navigate('projects');
 // Now resolve the stale deferred response from the disposed mount with bogus data.
 staleDeferred.resolve({projects:[{id:'p99',code:'99999',name:'Stale Race',role:'member',archived_at:null}]});
 await settle();
 assert.equal(h.search().value,'Fixture Alpha','Incomplete mount must not clobber saved state during rapid switch');
 assert.equal(h.rows().length,1);
 assert.equal(h.rows()[0].dataset.projectId,'p1');
 assert.equal(h.wrap().scrollTop,90);
 assert.doesNotMatch(h.text(),/Stale Race/);

 // Transient 500 failure on return must not render stale rows; subsequent recovery restores state cleanly.
 await h.navigate('messages');
 failNext=true;
 await h.navigate('projects');
 assert.match(h.text(),/Unavailable/);
 assert.equal(h.rows().length,0);
 assert.doesNotMatch(h.text(),/Fixture Alpha|Fixture Beta/);
 await h.navigate('messages');
 failNext=false;
 await h.navigate('projects');
 assert.equal(h.search().value,'Fixture Alpha');
 assert.equal(h.rows().length,1);
 assert.equal(h.rows()[0].dataset.projectId,'p1');
});

test('P02 review fixes: rapid tab switch during initial render, untracked focus clear, and one-shot restore generation guard',async t=>{
 const projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 let previewGate=Promise.withResolvers();
 const baseApi=makeSyntheticApi(()=>projects);
 const h=createHostHarness(t,{
  apiHandler:async(method,url)=>{
   if(url.endsWith('/baselines/preview')&&previewGate)return previewGate.promise;
   return baseApi(method,url);
  }
 });
 await settle();

 // Start Projects; directory loads, portfolio preview is still pending -> click Time area immediately.
 h.ctx.showNavigation('projects');
 await settle(6);
 h.areaBtn('time').click();
 await settle();
 assert.ok(h.wsRoot.querySelector('.mono-timesheet-bar'),'Timesheet should render while old portfolio preview is pending');
 // Resolve superseded portfolio preview late.
 const oldGate=previewGate;previewGate=null;
 oldGate.resolve({snapshot:{phases:[],nodes:[]}});
 await settle();
 // Leave to Messenger and return -> must restore Timesheet (ready must not be stuck false!).
 await h.navigate('messages');
 await h.navigate('projects');
 assert.ok(h.wsRoot.querySelector('.mono-timesheet-bar'),'Ready must become true after superseded initial render so Timesheet restores');

 // Untracked focus inside root clears lastFocus so stale project row is NOT refocused on return.
 h.areaBtn('projects').click();await settle();
 h.row('p1').focus();
 const refreshBtn=h.wsRoot.querySelectorAll('header button').find(b=>b.textContent==='Refresh');
 refreshBtn.focus();
 await h.navigate('messages',{focusNav:true});
 await h.navigate('projects',{focusNav:true});
 assert.equal(h.doc.activeElement===h.row('p1'),false,'Untracked focus inside root must clear prior tracked lastFocus');
});

test('P02 review fixes: ordinary member firmClients/firmConsultants restore, firmRoles masterAdmin downgrade, revoked detail clears query and invalid staffDetail',async t=>{
 let projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'manager',archived_at:null}
 ];
 let canCreate=false;
 const baseApi=makeSyntheticApi(()=>projects);
 const h=createHostHarness(t,{
  capabilities:{
   phase2:{calendar:false,mail:false},
   project_execution:true,
   project_execution_capabilities:{management:true,master_data:true,intake:true,finance_records:false,workforce_declarations:true}
  },
  apiHandler:async(method,url)=>{
   if(url==='/api/projects/registration')return {can_create:canCreate,requests:[],next_offset:null};
   return baseApi(method,url);
  }
 });
 await settle();

 // Ordinary member (canCreate=false) opens Contacts -> Clients & Consultants -> Messenger -> Projects restores both.
 await h.navigate('projects');
 h.areaBtn('contacts').click();await settle();
 assert.equal(h.wsRoot.querySelector('[data-rea-view="firmClients"]').getAttribute('aria-pressed'),'true');
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.wsRoot.querySelector('[data-rea-view="firmClients"]').getAttribute('aria-pressed'),'true','Ordinary member must restore firmClients');
 h.wsRoot.querySelector('[data-rea-view="firmConsultants"]').click();await settle();
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.wsRoot.querySelector('[data-rea-view="firmConsultants"]').getAttribute('aria-pressed'),'true','Ordinary member must restore firmConsultants');

 // masterAdmin opens firmRoles -> downgraded to non-admin -> falls back to portfolio.
 canCreate=true;
 h.wsRoot.querySelectorAll('header button').find(b=>b.textContent==='Refresh').click();await settle();
 h.areaBtn('staff').click();await settle();
 h.wsRoot.querySelector('[data-rea-view="firmRoles"]').click();await settle();
 assert.equal(h.wsRoot.querySelector('[data-rea-view="firmRoles"]').getAttribute('aria-pressed'),'true');
 await h.navigate('messages');
 canCreate=false;
 await h.navigate('projects');
 assert.equal(h.rows().length,2,'Downgraded firmRoles must fall back to portfolio');

 // Filter Fixture Alpha -> open p1 detail -> revoke p1 -> return must clear old Fixture Alpha query and show p2.
 h.search().value='Fixture Alpha';h.search().emit('input');
 assert.equal(h.rows().length,1);
 h.row('p1').click();await settle();
 await h.navigate('messages');
 projects=[{id:'p2',code:'24002',name:'Fixture Beta',role:'manager',archived_at:null}];
 await h.navigate('projects');
 assert.equal(h.search().value,'','Revoked detail fallback must clear stale search query');
 assert.equal(h.rows().length,1,'Authorized p2 must be visible after revoked p1 fallback');
 assert.equal(h.rows()[0].dataset.projectId,'p2');

 // Invalid staffDetailId fallback clears staffQuery/staffFilter when p1 is revoked while p2 remains managed.
 projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'manager',archived_at:null}
 ];
 await h.navigate('messages');
 await h.navigate('projects');
 h.areaBtn('staff').click();await settle();
 h.wsRoot.querySelector('[data-rea-view="reservations"]').click();await settle();
 const staffSearch=h.wsRoot.querySelector('.mono-staff-project-toolbar input[type="search"]');
 staffSearch.value='Alpha';staffSearch.emit('input');
 h.wsRoot.querySelector('.mono-staff-project-card[data-project-id="p1"]').click();await settle();
 await h.navigate('messages');
 projects=[{id:'p2',code:'24002',name:'Fixture Beta',role:'manager',archived_at:null}];
 await h.navigate('projects');
 const restoredStaffSearch=h.wsRoot.querySelector('.mono-staff-project-toolbar input[type="search"]');
 assert.equal(restoredStaffSearch.value,'','Revoked staffDetailId fallback must clear stale staffQuery');
 assert.equal(h.wsRoot.querySelectorAll('.mono-staff-project-card').length,1);
 assert.equal(h.wsRoot.querySelector('.mono-staff-project-card').dataset.projectId,'p2');
});

test('P02 review fixes: null/non-string/empty token fail-closed, legacy tokenless fixture, and refresh 500/401/recovery',async t=>{
 const projects=[
  {id:'p1',code:'24001',name:'Fixture Alpha',role:'manager',archived_at:null},
  {id:'p2',code:'24002',name:'Fixture Beta',role:'member',archived_at:null}
 ];
 let failErr=null;
 const h=createHostHarness(t,{
  apiHandler:makeSyntheticApi(()=>projects,{failProjects:()=>failErr})
 });
 await settle();

 // 1. Refresh transient 500 preserves previous valid snapshot; 401/403 revokes; subsequent authorized refresh clears accessRevoked.
 await h.navigate('projects');
 h.search().value='Fixture Alpha';h.search().emit('input');
 assert.equal(h.rows().length,1);
 failErr=Object.assign(Error('Transient 500'),{status:500});
 h.wsRoot.querySelectorAll('header button').find(b=>b.textContent==='Refresh').click();
 await settle();
 assert.match(h.text(),/Unavailable/);
 await h.navigate('messages');
 failErr=null;
 await h.navigate('projects');
 assert.equal(h.search().value,'Fixture Alpha','Transient 500 on Refresh must preserve previous valid snapshot');
 assert.equal(h.rows().length,1);

 // 401 on Refresh sets accessRevoked -> authorized Refresh on same mount clears accessRevoked so new state saves.
 failErr=Object.assign(Error('Unauthorized'),{status:401});
 h.wsRoot.querySelectorAll('header button').find(b=>b.textContent==='Refresh').click();
 await settle();
 assert.match(h.text(),/Unavailable/);
 failErr=null;
 h.wsRoot.querySelectorAll('header button').find(b=>b.textContent==='Refresh').click();
 await settle();
 assert.equal(h.rows().length,1);
 h.search().value='Fixture Beta';h.search().emit('input');
 assert.equal(h.rows().length,1);
 assert.equal(h.rows()[0].dataset.projectId,'p2');
 await h.navigate('messages');
 await h.navigate('projects');
 assert.equal(h.search().value,'Fixture Beta','Successful authorized Refresh must clear accessRevoked');

 // 2. null, empty, non-string, or cleared-to-undefined token must fail closed for saving and restoring.
 for(const badToken of [null,'',123,undefined]){
  h.setSession({id:'user-a',name:'Alice'},'tok-good');
  await h.navigate('projects');
  h.search().value='Fixture Alpha';h.search().emit('input');
  h.setSession({id:'user-a',name:'Alice'},badToken);
  await h.navigate('messages');
  await h.navigate('projects');
  assert.equal(h.search().value,'','Invalid token ('+String(badToken)+') must fail closed and not restore');
 }

 // 3. Legacy tokenless fixture (no token binding in host scope) still works keyed by actorId.
 const legacy=createHostHarness(t,{
  apiHandler:makeSyntheticApi(()=>projects),
  initialPerson:{id:'legacy-1',name:'Legacy'},
  tokenless:true
 });
 await settle();
 await legacy.navigate('projects');
 legacy.search().value='Fixture Alpha';legacy.search().emit('input');
 await legacy.navigate('messages');
 await legacy.navigate('projects');
 assert.equal(legacy.search().value,'Fixture Alpha','Legacy tokenless fixture must still restore for same actor');
 await legacy.navigate('messages');
 legacy.ctx.person={id:'legacy-2',name:'Other'};
 await legacy.navigate('projects');
 assert.equal(legacy.search().value,'','Legacy tokenless fixture must clear on actor change');
});
