// Pure Node.js DOM unit verification for our 4 post-integrated non-policy fixes:
// 1. PRJ-G07/cancel#1: workspace.js formDialog Cancel + Escape restore trigger focus with 0 writes
// 2. PRJ-G14/cancel#0: workspace.js newProject Cancel + Close (x) restore trigger focus with 0 writes
// 3. PRJ-G11/block#0, PRJ-G11/drag#0, PRJ-G12/edit#0: rea-workflows.js dialog/openCell/openAllocations/openCopyWeekDialog restore trigger focus
// 4. PRJ-G08/reorder#0: master-data-ui.js assignedTeam Cancel restores focus to Edit/Reorder button
// 5. PRJ-G13/range#0: utilization-ui.js persists utilPreset ('3', '6', '12', 'custom') across unmount/remount
import test from 'node:test';
import assert from 'node:assert/strict';
import {mountExecutionWorkspace} from '../apps/web/project-execution/workspace.js';
import {createReaWorkflows} from '../apps/web/project-execution/rea-workflows.js';
import {createMasterUI} from '../apps/web/project-execution/master-data-ui.js';
import {drawMonthlyUtilization} from '../apps/web/project-execution/utilization-ui.js';

class DomNode{
 constructor(tag,text=''){
  this.tag=tag.toLowerCase();this.tagName=tag.toUpperCase();
  this.children=[];this.parentElement=null;this.attributes={};this.dataset={};
  this.style={setProperty(k,v){this[k]=v}};
  this._text=text==null?'':String(text);
  this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.open=false;
  this.options=[];this.selectedOptions=[];this.scrollTop=0;this.scrollLeft=0;
  this.tabIndex=0;
  const classes=new Set();
  this.classList={
   add:(...cs)=>cs.forEach(c=>classes.add(c)),
   remove:(...cs)=>cs.forEach(c=>classes.delete(c)),
   contains:c=>classes.has(c),
   toggle:(c,v)=>v===undefined?(classes.has(c)?classes.delete(c):classes.add(c)):(v?classes.add(c):classes.delete(c))
  };
  this._classes=classes;this._listeners=new Map();
 }
 get className(){return [...this._classes].join(' ')}
 set className(v){this._classes.clear();for(const c of String(v??'').split(/\s+/).filter(Boolean))this._classes.add(c)}
 get isConnected(){let n=this;while(n){if(n===globalThis.document?.body)return true;n=n.parentElement}return false}
 get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(''):this._text}
 set textContent(v){this.children=[];this._text=v==null?'':String(v)}
 get firstElementChild(){return this.children[0]??null}
 append(...nodes){
  for(const n of nodes){
   if(n==null)continue;
   const node=typeof n==='string'?new DomNode('#text',n):n;
   if(node.parentElement){const i=node.parentElement.children.indexOf(node);if(i>=0)node.parentElement.children.splice(i,1)}
   node.parentElement=this;this.children.push(node);
   if(this.tag==='select'&&node.tag==='option')this.options.push(node);
  }
 }
 prepend(...nodes){for(const n of [...nodes].reverse()){const node=typeof n==='string'?new DomNode('#text',n):n;node.parentElement=this;this.children.unshift(node)}}
 insertBefore(n,ref){const i=this.children.indexOf(ref);n.parentElement=this;if(i<0)this.children.push(n);else this.children.splice(i,0,n)}
 replaceChildren(...nodes){this.children=[];this.options=[];this.append(...nodes)}
 after(n){if(!this.parentElement)return;const i=this.parentElement.children.indexOf(this);n.parentElement=this.parentElement;this.parentElement.children.splice(i+1,0,n)}
 remove(){if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);this.parentElement=null}}
 showModal(){this.open=true;if(globalThis.document)globalThis.document.activeElement=this}
 close(){this.open=false;if(globalThis.document&&this.contains(globalThis.document.activeElement))globalThis.document.activeElement=globalThis.document.body}
 contains(target){let n=target;while(n){if(n===this)return true;n=n.parentElement}return false}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]??null}
 removeAttribute(k){delete this.attributes[k]}
 addEventListener(t,fn){if(!this._listeners.has(t))this._listeners.set(t,[]);this._listeners.get(t).push(fn)}
 removeEventListener(t,fn){const l=this._listeners.get(t);if(l){const i=l.indexOf(fn);if(i>=0)l.splice(i,1)}}
 dispatchEvent(ev){for(const fn of this._listeners.get(ev.type)??[])fn(ev);return true}
 click(){
  this.focus();
  this.onclick?.({preventDefault(){},stopPropagation(){}});
  for(const fn of this._listeners.get('click')??[])fn({preventDefault(){},stopPropagation(){}});
 }
 focus(){if(globalThis.document)globalThis.document.activeElement=this}
 checkValidity(){return true}
 reportValidity(){return true}
 getBoundingClientRect(){return {x:0,y:0,top:0,left:0,right:100,bottom:30,width:100,height:30}}
 scrollIntoView(){}
 closest(sel){let n=this;while(n){if(matchSel(n,sel))return n;n=n.parentElement}return null}
 querySelectorAll(sel){
  const parts=sel.split(',').map(s=>s.trim());
  const out=[];
  const walk=n=>{for(const c of n.children){if(parts.some(p=>matchSel(c,p)))out.push(c);walk(c)}};
  walk(this);return out;
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]??null}
}
function matchSel(n,sel){
 if(!sel)return false;
 if(sel.includes(' ')){
  const segs=sel.split(/\s+/);
  if(!matchSel(n,segs.at(-1)))return false;
  let p=n.parentElement,idx=segs.length-2;
  while(p&&idx>=0){if(matchSel(p,segs[idx]))idx--;p=p.parentElement}
  return idx<0;
 }
 const openReq=sel.endsWith('[open]');
 const base=openReq?sel.slice(0,-6):sel;
 if(openReq&&!n.open)return false;
 if(base.startsWith('.'))return n._classes.has(base.slice(1));
 const attr=base.match(/^\[([^=\]]+)(?:=["']?([^\]"']+)["']?)?\]$/);
 if(attr)return attr[2]===undefined?Object.hasOwn(n.attributes,attr[1]):n.attributes[attr[1]]===attr[2];
 return n.tag===base.toLowerCase();
}
function setupDom(t){
 const prev={doc:globalThis.document,win:globalThis.window,opt:globalThis.Option,node:globalThis.Node,raf:globalThis.requestAnimationFrame};
 const body=new DomNode('body');
 globalThis.document={
  body,activeElement:body,hidden:false,
  createElement:tag=>new DomNode(tag),
  createElementNS:(_,tag)=>new DomNode(tag),
  createTextNode:s=>new DomNode('#text',s),
  getElementById:id=>body.querySelectorAll('*').find(n=>n.id===id)??null,
  querySelector:sel=>body.querySelector(sel),
  addEventListener(){},removeEventListener(){}
 };
 globalThis.window={innerHeight:847,innerWidth:1920,confirm:()=>true,addEventListener(){},removeEventListener(){}};
 globalThis.Option=class extends DomNode{constructor(text,value=''){super('option',text);this.value=value}};
 globalThis.Node=DomNode;
 globalThis.requestAnimationFrame=fn=>fn();
 t.after(()=>{
  globalThis.document=prev.doc;globalThis.window=prev.win;globalThis.Node=prev.node;globalThis.requestAnimationFrame=prev.raf;
  if(prev.opt)globalThis.Option=prev.opt;else delete globalThis.Option;
 });
 const root=new DomNode('main');body.append(root);
 return root;
}
const settle=async()=>{for(let i=0;i<10;i++)await new Promise(r=>setTimeout(r,0))};

test('PRJ-G14/cancel#0 & PRJ-G07/cancel#1: workspace newProject and formDialog restore trigger focus on Cancel, Close x, and Escape',async t=>{
 const root=setupDom(t);
 const writes=[];
 const project={id:'p1',code:'23001',name:'001 Fixed Fee Project',role:'manager',archived_at:null};
 const phase={id:'ph1',project_id:'p1',name:'Schematic Design',state:'active',forecast_start:'2023-11-01',forecast_finish:'2023-11-29',revision:1,phase_revision:1,fee_revision:1,fee_type:'fixed',linked_phase_id:null,budget:{budget_minor:'8100000',currency:'USD',scale:2},team_count:0};
 const api=async(method,url,data)=>{
  if(method!=='GET'){writes.push({method,url,data});return {}}
  if(url==='/api/projects')return {projects:[project]};
  if(url==='/api/projects/registration')return {can_create:true};
  if(url.startsWith('/api/admin/projects/intake'))return {clients:[],contacts:[],templates:[{key:'permitting',name:'Permitting',version:1,phaseNames:['Permit']}]};
  if(url==='/api/admin/projects')return {scope:'organization',accounts:[],projects:[project]};
  if(url.endsWith('/baselines/preview'))return {snapshot:{phases:[phase],nodes:[]}};
  if(url.includes('/dashboard?'))return {as_of:'2026-12-13',phases:{active:1},deliverables:{},milestones:{},plan_nodes:{},issues:{}};
  if(url.endsWith('/profile'))return {code:project.code,name:project.name,profile:{}};
  if(url.endsWith('/intake'))return {intake:{billable:true}};
  if(url.endsWith('/management/finance-access'))return {can_write:true};
  if(url.endsWith('/management/summary'))return {basis:{currency:'USD',scale:2},can_write:true,coverage:{matching_currency:true,budgeted:1,phases:1},totals:{budget_minor:'45000000',logged_value_minor:'3090000'},phases:[{id:'ph1',name:'Schematic Design',budget:phase.budget,budget_minor:'8100000',fee_used_percent:18}],contracts:[],expenses:[]};
  if(url.endsWith('/management/budget'))return {items:[],can_write:true};
  if(url.endsWith('/master-data/fee-plan'))return {plan:{revision:1,fee_type:'fixed',currency:'USD',scale:2,services_minor:'45000000',consultants_minor:'0',direct_minor:'0',source:'Fixture',allocations:[]},totals:{total_planned_minor:'45000000',allocated_minor:'8100000',unallocated_minor:'36900000'},phases:[phase],can_write:true,consultants:[]};
  if(url.endsWith('/phases/order'))return {revision:0,phase_ids:['ph1'],can_write:true};
  if(url.includes('/phases'))return {items:[phase],next_cursor:null};
  return {items:[]};
 };
 const app=mountExecutionWorkspace(root,{api,actorId:'mgr',localDate:'2026-12-13',guidedWorkspace:true,enableManagement:true,enableMaster:true,enableIntake:true,onAddProject:()=>{}});
 try{
 await settle();

 // 1. New project Cancel and x restore focus to add button
 const addBtn=root.querySelector('.execution-add-project');
 addBtn.click();await settle();
 const dlg1=root.querySelector('.mono-intake-dialog');
 assert.ok(dlg1&&dlg1.open);
 dlg1.querySelectorAll('button').find(b=>b.textContent==='Cancel').click();
 assert.equal(root.querySelector('.mono-intake-dialog'),null);
 assert.equal(document.activeElement,addBtn);

 addBtn.click();await settle();
 const dlg2=root.querySelector('.mono-intake-dialog');
 dlg2.querySelector('.mono-intake-dismiss').click();
 assert.equal(root.querySelector('.mono-intake-dialog'),null);
 assert.equal(document.activeElement,addBtn);

 // 2. Open project -> Budget -> Edit phase schedule -> Cancel and Escape restore focus
 root.querySelector('.mono-project-label').click();await settle();
 root.querySelectorAll('button').find(b=>b.textContent==='Budget').click();await settle();
 const schedBtn=root.querySelector('.mono-phase-schedule-link');
 assert.ok(schedBtn);
 schedBtn.click();
 const editDlg=root.querySelector('dialog');
 assert.ok(editDlg&&editDlg.open);
 editDlg.querySelectorAll('button').find(b=>b.textContent==='Cancel').click();
 assert.equal(root.querySelector('dialog'),null);
 assert.equal(document.activeElement,schedBtn);

 schedBtn.click();
 const editDlg2=root.querySelector('dialog');
 editDlg2.dispatchEvent({type:'cancel',preventDefault(){}});
 assert.equal(root.querySelector('dialog'),null);
 assert.equal(document.activeElement,schedBtn);
 assert.equal(writes.length,0);
 }finally{app.dispose()}
});

test('PRJ-G11/block#0, G11/drag#0, G12/edit#0: rea-workflows dialogs restore focus to triggering staffing and timesheet cells',async t=>{
 const root=setupDom(t);
 const project={id:'p1',code:'STF-1',name:'Staffing Fixture',role:'manager',archived_at:null};
 const phase={id:'ph1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2027-01-31'};
 const allocs=['08','15','22'].map(day=>({id:'a'+day,project_id:'p1',phase_id:'ph1',person_id:'u1',
  work_date:'2026-12-'+day,kind:'allocation',state:'planned',minutes:300,revision:1}));
 const actuals=[{id:'w1',project_id:'p1',phase_id:'ph1',person_id:'u1',work_date:'2026-12-08',kind:'actual',state:'draft',minutes:90,note:'',revision:1,activity:'Modeling',work_category:'project',activity_billable:true}];
 let dlg=null;
 const openDialog=d=>{if(dlg){dlg.close();dlg.remove()}dlg=d;root.append(d);d.showModal()};
 const closeDialog=()=>{if(dlg){dlg.close();dlg.remove();dlg=null}};
 const api=async(method,url)=>{
  if(method!=='GET')throw Error('Unexpected write');
  if(url.includes('/weekly-staffing')){
   const start_date=new URL('http://x'+url).searchParams.get('startDate');
   const capacity={'2026-12-07':600,'2026-12-14':300,'2026-12-21':240}[start_date];
   const days=Array.from({length:7},(_,i)=>({available_minutes:capacity==null?null:i===1?capacity:0}));
   return {project_id:'p1',scope:'active_project_members',start_date,items:[{person_id:'u1',days}]};
  }
  if(url.includes('/phases/order'))return {phase_ids:['ph1']};
  if(url.includes('/phases'))return {items:[phase],next_cursor:null};
  if(url.includes('/work-records'))return {items:[...allocs,...actuals],next_cursor:null};
  if(url.includes('/people'))return {items:[{id:'u1',name:'Ada'}]};
  if(url.includes('/intake'))return {intake:{billable:true}};
  return null;
 };
 const wf=createReaWorkflows({api,actorId:'u1',locale:'en',localDate:'2026-12-08',shellNavigation:true,enableIntake:true,getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},refresh(){},openDialog,closeDialog,isValid:()=>true,state:{week:'2026-12-07',timeWeek:'2026-12-07',staffDetailId:'p1',staffExpanded:{p1:['ph1']}}});

 // Staffing cell -> openAllocations -> Close -> focus back on cell
 await wf.reservations(root);
 const cells=root.querySelectorAll('.rea-reservation-cell'),staffCell=cells[0];
 assert.deepEqual(cells.map(n=>n.dataset.weekStart),['2026-12-07','2026-12-14','2026-12-21','2026-12-28']);
 assert.deepEqual(cells.map(n=>n.querySelector('strong').textContent),['5:00','5:00','5:00','+']);
 assert.deepEqual(cells.map(n=>n.dataset.excess==='true'),[false,false,true,false]);
 assert.deepEqual(cells.map(n=>n.getAttribute('aria-description')),[
  'Reserved 5:00 · Declared capacity 10:00 · 50%',
  'Reserved 5:00 · Declared capacity 5:00 · 100%',
  'Reserved 5:00 · Declared capacity 4:00 · 125% · Overbooked',
  'Declared capacity Unknown (0/7)'
 ]);
 staffCell.click();
 assert.ok(dlg&&dlg.open);
 dlg.querySelectorAll('button').find(b=>b.textContent==='Close').click();
 assert.equal(document.activeElement,staffCell);

 // Staffing cell -> openAllocations -> Copy week -> Escape -> focus back on cell
 staffCell.click();
 dlg.querySelectorAll('button').find(b=>b.textContent==='Copy week to next weeks').click();
 assert.ok(dlg.classList.contains('mono-staff-copy-dialog'));
 dlg.dispatchEvent({type:'cancel',preventDefault(){}});
 assert.equal(document.activeElement,staffCell);

 // Timesheet cell -> openCell -> Escape -> focus back on cell
 root.replaceChildren();
 await wf.timesheet(root);
 const timeCell=root.querySelectorAll('.rea-hour-cell').find(b=>b.dataset.state==='draft');
 timeCell.click();
 assert.ok(dlg&&dlg.open);
 dlg.dispatchEvent({type:'cancel',preventDefault(){}});
 assert.equal(document.activeElement,timeCell);

 // Empty timesheet cell -> editRecord dialog -> Cancel -> focus back on cell
 const emptyCell=root.querySelector('.rea-hour-cell');
 emptyCell.click();
 assert.ok(dlg&&dlg.open);
 dlg.querySelectorAll('button').find(b=>b.textContent==='Cancel').click();
 assert.equal(document.activeElement,emptyCell);
});

test('PRJ-G08/reorder#0: assignedTeam Cancel restores focus to Edit team allocation button',async t=>{
 const root=setupDom(t);
 const budget={budget_minor:'100000',currency:'USD',scale:2};
 const candidates=['A','B'].map(name=>({...budget,name,person_id:name,eligible:true,billing_minor:'1000',role_name:'QA',role_id:'r'+name}));
 const data={budget,can_write:true,budget_revision:1,rate_as_of:'2026-12-12',candidates,plan:{revision:1,items:candidates.map(c=>({...c,budget_minor:'1000',mode:'minutes',amount:60,planned_minutes:60}))}};
 const api=async(method,url)=>{
  if(method!=='GET')throw Error('Unexpected write');
  if(url.endsWith('/order'))return null;
  if(url.endsWith('/fee-plan'))return {plan:{...budget,services_minor:'100000'},totals:{total_planned_minor:'100000',allocated_minor:'100000',unallocated_minor:'0'},phases:[{id:'p',name:'Design',budget}]};
  return data;
 };
 await createMasterUI({locale:'en',api,localDate:'2026-12-12',isValid:()=>true,section:box=>({box}),table:()=>{}}).feePlan(root,{id:'project'});
 await settle();
 root.querySelector('.mono-team-toggle').click();
 await settle();
 root.querySelectorAll('button').find(b=>b.textContent==='Edit team allocation').click();
 const order=()=>root.querySelectorAll('.mono-team-grip').map(n=>n.getAttribute('aria-label').split(' / ').at(-1));
 assert.deepEqual(order(),['A','B']);
 const grip=root.querySelector('.mono-team-grip');
 grip.onkeydown({key:'ArrowDown',preventDefault(){}});
 assert.deepEqual(order(),['B','A']);
 assert.ok(document.activeElement===grip);
 const cancelBtn=root.querySelector('.mono-team-form').querySelectorAll('button').find(b=>b.textContent==='Cancel');
 cancelBtn.click();
 assert.equal(document.activeElement.textContent,'Edit team allocation');
 document.activeElement.click();
 assert.deepEqual(order(),['A','B']);
});

test('PRJ-G13/range#0: utilization preset persists across unmount and remount',async t=>{
 const root=setupDom(t);
 const state={};
 const makeResp=q=>{
  const sp=new URL('http://x'+q).searchParams,n=Number(sp.get('months')||6),start=sp.get('startMonth');
  const [y,m]=start.split('-').map(Number);
  const rows=Array.from({length:n},(_,i)=>{
   const idx=y*12+m-1+i;
   return {month:`${Math.floor(idx/12)}-${String(idx%12+1).padStart(2,'0')}`,approved_minutes:60,billable_minutes:60,nonbillable_minutes:0,unknown_minutes:0,available_minutes:120,approved_utilization_percent:50,declared_billable_share_percent:100,coverage_days:30,calendar_days:30};
  });
  return {scope:'own_active_accessible_projects',authorized_people:1,totals:{approved_minutes:60*n,billable_minutes:60*n,nonbillable_minutes:0,unknown_minutes:0,available_minutes:120*n,approved_utilization_percent:50,coverage_days:30*n,calendar_days:30*n},rows};
 };
 const mount=async()=>{
  root.replaceChildren();
  await drawMonthlyUtilization(root,{api:async(_,u)=>makeResp(u),path:'/u',locale:'en',localDate:'2026-12-13',state,table:()=>{},isValid:()=>true});
 };
 await mount();
 const preset=()=>root.querySelectorAll('select').find(s=>s.attributes['aria-label']==='Period preset');
 const count=()=>root.querySelectorAll('select').find(s=>s.attributes['aria-label']==='Months');
 const month=()=>root.querySelector('input');

 preset().value='3';preset().onchange();await settle();
 assert.equal(state.utilPreset,'3');
 assert.equal(state.utilCount,3);
 assert.equal(state.utilMonth,'2026-09');

 // Unmount and remount (simulate area switch and revisit)
 await mount();
 assert.equal(preset().value,'3');
 assert.equal(count().value,'3');
 assert.equal(month().value,'2026-09');

 // Custom month edit switches preset back to custom and persists across revisit
 month().value='2026-06';month().oninput();
 assert.equal(preset().value,'custom');
 assert.equal(state.utilPreset,'custom');
 root.querySelector('form').onsubmit({preventDefault(){}});await settle();
 await mount();
 assert.equal(preset().value,'custom');
 assert.equal(month().value,'2026-06');
});
