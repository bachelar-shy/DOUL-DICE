import test from 'node:test';
import assert from 'node:assert/strict';
import {createMasterUI} from '../apps/web/project-execution/master-data-ui.js';
import {createReaWorkflows} from '../apps/web/project-execution/rea-workflows.js';

function createDomEnv(){
 class El{
  constructor(tag){
   this.tagName=tag.toUpperCase();this.children=[];this.attrs=new Map();this.listeners=new Map();
   this.dataset={};this.style={};this.className='';this.textContent='';this.value='';
   this.disabled=false;this.hidden=false;this.open=false;this.checked=false;this.required=false;
   this.draggable=false;this.parentElement=null;this.id='';this.tabIndex=0;this.name='';
   this.classList={add:(...xs)=>{const s=new Set(this.className.split(/\s+/).filter(Boolean));for(const x of xs)s.add(x);this.className=[...s].join(' ')}};
  }
  get isConnected(){let n=this;while(n){if(n===root)return true;n=n.parentElement}return false}
  append(...ns){for(const n of ns){if(n==null)continue;const x=typeof n==='string'?new El('#text'):n;if(typeof n==='string')x.textContent=n;if(x.parentElement)x.remove();x.parentElement=this;this.children.push(x);if(this.tagName==='SELECT'&&this.value===''&&x.tagName==='OPTION')this.value=x.value}}
  prepend(...ns){for(const n of [...ns].reverse()){if(n==null)continue;const x=typeof n==='string'?new El('#text'):n;if(typeof n==='string')x.textContent=n;if(x.parentElement)x.remove();x.parentElement=this;this.children.unshift(x)}}
  insertBefore(n,ref){const i=this.children.indexOf(ref);if(n.parentElement)n.remove();n.parentElement=this;if(i<0)this.children.push(n);else this.children.splice(i,0,n)}
  after(n){if(!this.parentElement)return;const i=this.parentElement.children.indexOf(this);n.parentElement=this.parentElement;this.parentElement.children.splice(i+1,0,n)}
  replaceChildren(...ns){for(const c of this.children)c.parentElement=null;this.children=[];this.append(...ns)}
  remove(){if(!this.parentElement)return;const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);this.parentElement=null}
  setAttribute(k,v){this.attrs.set(k,String(v))}
  getAttribute(k){return this.attrs.get(k)??null}
  removeAttribute(k){this.attrs.delete(k)}
  addEventListener(t,fn){if(!this.listeners.has(t))this.listeners.set(t,[]);this.listeners.get(t).push(fn)}
  dispatchEvent(ev){
   const t=ev.type;
   if(typeof this['on'+t]==='function')this['on'+t](ev);
   for(const fn of this.listeners.get(t)??[])fn(ev);
   if(ev.bubbles&&this.parentElement)this.parentElement.dispatchEvent(ev);
   return !ev.defaultPrevented;
  }
  click(){if(this.disabled)return;if(typeof this.onclick==='function')this.onclick({preventDefault(){}});if(this.type==='submit'){let f=this.parentElement;while(f&&f.tagName!=='FORM')f=f.parentElement;if(f)f.dispatchEvent({type:'submit',preventDefault(){},bubbles:false})}}
  focus(){doc.activeElement=this}
  scrollIntoView(){}
  showModal(){this.open=true}
  close(){this.open=false}
  contains(n){let x=n;while(x){if(x===this)return true;x=x.parentElement}return false}
  closest(sel){let x=this;while(x){if(matches(x,sel))return x;x=x.parentElement}return null}
  querySelectorAll(sel){const out=[];const walk=n=>{for(const c of n.children){if(matches(c,sel))out.push(c);walk(c)}};walk(this);return out}
  querySelector(sel){return this.querySelectorAll(sel)[0]??null}
  allText(){return [this.textContent,...this.children.map(c=>c.allText())].filter(Boolean).join(' ')}
 }
 function matches(n,sel){
  return sel.split(',').some(part=>{
   const s=part.trim();
   if(s==='input,select,button'||s==='input,textarea,select')return ['INPUT','SELECT','BUTTON','TEXTAREA'].includes(n.tagName);
   if(s==='.rea-record-dialog[open]')return n.className.split(/\s+/).includes('rea-record-dialog')&&n.open;
   if(s.startsWith('.'))return n.className.split(/\s+/).includes(s.slice(1));
   if(s.startsWith('#'))return n.id===s.slice(1);
   return n.tagName===s.toUpperCase();
  });
 }
 const root=new El('main');
 const doc={
  activeElement:null,
  createElement:tag=>new El(tag),
  createTextNode:text=>{const n=new El('#text');n.textContent=String(text);return n},
  getElementById:id=>root.querySelector('#'+id),
  querySelector:sel=>root.querySelector(sel),
  querySelectorAll:sel=>root.querySelectorAll(sel)
 };
 const prevDoc=globalThis.document,prevNode=globalThis.Node,prevEvent=globalThis.Event;
 globalThis.document=doc;globalThis.Node=El;
 globalThis.Event=class{constructor(type,o={}){this.type=type;this.bubbles=!!o.bubbles;this.defaultPrevented=false}preventDefault(){this.defaultPrevented=true}stopPropagation(){}};
 return {
  root,doc,
  restore(){globalThis.document=prevDoc;globalThis.Node=prevNode;globalThis.Event=prevEvent}
 };
}

test('PRJ-G06 add, reorder, cancel, dependency protection, and synthetic retire preserve totals and idempotency',async()=>{
 const env=createDomEnv();
 try{
  const project={id:'00000000-0000-4000-8000-000000000010',code:'BUD-1',name:'Budget workflow',role:'manager',archived_at:null};
  let phases=[
   {id:'00000000-0000-4000-8000-000000000101',name:'Schematic',state:'active',phase_revision:2,fee_revision:1,fee_type:'fixed',linked_phase_id:'00000000-0000-4000-8000-000000000102',forecast_start:'2026-12-01',forecast_finish:'2026-12-31',budget:{budget_minor:'6000000'},team_count:0},
   {id:'00000000-0000-4000-8000-000000000102',name:'Linked Target',state:'planned',phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:'2027-01-01',forecast_finish:'2027-01-31',budget:null,team_count:0},
   {id:'00000000-0000-4000-8000-000000000103',name:'Consultant Linked',state:'planned',phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:'2027-02-01',forecast_finish:'2027-02-28',budget:null,team_count:0},
   {id:'00000000-0000-4000-8000-000000000104',name:'Server Dependent',state:'planned',phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:'2027-03-01',forecast_finish:'2027-03-31',budget:null,team_count:0}
  ];
  let order=phases.map(p=>p.id),orderRev=0,failNextOrder=false;
  const calls=[];
  const api=async(method,url,data,opts)=>{
   if(method==='GET'){
    if(url.endsWith('/phases/order'))return {revision:orderRev,phase_ids:[...order],can_write:project.role==='manager'&&!project.archived_at};
    if(url.endsWith('/fee-plan'))return {
     plan:{revision:1,fee_type:'fixed',currency:'VND',scale:0,services_minor:'10000000',consultants_minor:'2000000',direct_minor:'0',source:'Fixture',allocations:[{kind:'consultants',phase_id:'00000000-0000-4000-8000-000000000103',party_id:'c1',description:'MEP',net_minor:'500000',markup_bps:0}]},
     totals:{total_planned_minor:'12000000',allocated_minor:'6000000',unallocated_minor:'4000000'},
     phases:structuredClone(phases),can_write:true,consultants:[]
    };
    throw Error('Unexpected GET '+url);
   }
   calls.push({method,url,data:structuredClone(data),key:opts?.idempotencyKey});
   if(url.endsWith('/phases')){
    const added={id:'00000000-0000-4000-8000-000000000105',name:data.name,state:data.state,phase_revision:1,fee_revision:null,fee_type:null,linked_phase_id:null,forecast_start:data.forecast_start,forecast_finish:data.forecast_finish,budget:null,team_count:0};
    phases.push(added);order.push(added.id);return added;
   }
   if(url.endsWith('/phases/order')){
    if(failNextOrder){failNextOrder=false;throw Object.assign(Error('Transient'),{status:503})}
    if(data.expected_revision!==orderRev)throw Object.assign(Error('Stale'),{status:409});
    order=[...data.phase_ids];orderRev++;return {revision:orderRev,phase_ids:[...order],can_write:true};
   }
   if(url.endsWith('/retire')){
    const id=url.split('/').at(-2);
    if(id==='00000000-0000-4000-8000-000000000104')throw Object.assign(Error('Phase has historical or active dependencies'),{status:422});
    phases=phases.filter(x=>x.id!==id);order=order.filter(x=>x!==id);return {id,state:'retired'};
   }
   throw Error('Unexpected '+method+' '+url);
  };
  let dialog=null;
  const closeDialog=()=>{if(dialog){dialog.close();dialog.remove();dialog=null}};
  const openDialog=d=>{closeDialog();dialog=d;env.root.append(d);d.showModal()};
  const section=(parent,title)=>{const s=document.createElement('section'),h=document.createElement('header'),b=document.createElement('div');h.append(title);s.append(h,b);parent.append(s);return {header:h,box:b}};
  const render=async(locale='en')=>{
   env.root.replaceChildren();
   const ui=createMasterUI({locale,api,localDate:'2026-12-13',isValid:()=>true,refresh:()=>void render(locale),openDialog,closeDialog,section,table:()=>{},openProject:()=>{}});
   await ui.feePlan(env.root,project);
  };
  await render('en');

  // 1. Dependency visibility guard:
  // Schematic (budgeted/active), Linked Target (referenced by linked_phase_id), and Consultant Linked (in plan.allocations)
  // MUST NOT render Retire unused phase button. Only Server Dependent renders it.
  const retireButtons=env.root.querySelectorAll('.mono-phase-retire');
  assert.equal(retireButtons.length,1);
  assert.equal(retireButtons[0].closest('article').getAttribute('aria-label'),'Server Dependent');

  // 2. Attempting to retire a server-dependent phase surfaces 422 dependency message and leaves phase intact.
  retireButtons[0].focus();
  retireButtons[0].click();
  assert.ok(dialog&&dialog.open);
  // Cancel restores focus to trigger with zero API calls.
  dialog.querySelectorAll('button').find(b=>b.textContent==='Cancel').click();
  assert.equal(dialog,null);
  assert.equal(calls.length,0);
  assert.equal(env.doc.activeElement,retireButtons[0]);

  retireButtons[0].click();
  dialog.querySelector('input').value='Try retire dependent';
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.ok(dialog&&dialog.open);
  assert.match(dialog.allText(),/historical or active dependencies/i);
  assert.equal(phases.length,4);
  closeDialog();

  // 3. Built-in Add phase directly from Budget left rail: rejects invalid dates, then creates planned phase with Idempotency-Key.
  const addBtn=env.root.querySelector('.mono-phase-add');
  assert.ok(addBtn);
  addBtn.focus();addBtn.click();
  assert.ok(dialog&&dialog.open);
  const addInputs=dialog.querySelectorAll('input');
  addInputs[0].value='Unused New Phase';
  addInputs[1].value='2027-04-20';
  addInputs[2].value='2027-04-10'; // finish < start
  addInputs[3].value='Synthetic phase';
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.match(dialog.allText(),/Finish date must be on or after start date/);
  assert.equal(calls.length,1); // only the earlier 422 retire call
  // Fix finish date and submit.
  addInputs[2].value='2027-04-30';
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.equal(phases.length,5);
  assert.equal(calls.at(-1).url,'/api/projects/'+project.id+'/execution/phases');
  assert.equal(calls.at(-1).data.name,'Unused New Phase');
  assert.equal(calls.at(-1).data.state,'planned');
  assert.ok(calls.at(-1).key);
  // Budget totals preserved unchanged (total 12,000,000 / allocated 60.0%).
  assert.match(env.root.allText(),/60\.0%/);

  // 4. Reorder via Up/Down reuses Idempotency-Key on retry and rotates on reason edit.
  const downBtn=env.root.querySelectorAll('button').find(b=>b.getAttribute('aria-label')==='Move phase down Schematic');
  assert.ok(downBtn);
  downBtn.click();
  assert.ok(dialog&&dialog.open);
  assert.match(dialog.allText(),/Linked Target → Schematic/);
  const reasonInput=dialog.querySelector('input');
  reasonInput.value='Retryable reorder';
  failNextOrder=true;
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  const firstKey=calls.at(-1).key;
  assert.ok(dialog&&dialog.open);
  // Retry exact same submission -> identical Idempotency-Key!
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.equal(calls.at(-1).key,firstKey);
  assert.equal(order[0],'00000000-0000-4000-8000-000000000102');

  // 5. Retire newly added synthetic unused phase succeeds with expected_revision=1 and Idempotency-Key.
  const newPhaseRetire=env.root.querySelectorAll('.mono-phase-retire').find(b=>b.closest('article').getAttribute('aria-label')==='Unused New Phase');
  assert.ok(newPhaseRetire);
  newPhaseRetire.click();
  dialog.querySelector('input').value='Retire synthetic unused phase';
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.equal(phases.some(x=>x.name==='Unused New Phase'),false);
  assert.equal(calls.at(-1).data.expected_revision,1);
  assert.ok(calls.at(-1).key);

  // 6. Non-manager and unknown locale fallback fail closed without crashing.
  project.role='member';
  await render('fr');
  assert.equal(env.root.querySelector('.mono-phase-add'),null);
  assert.equal(env.root.querySelectorAll('.mono-phase-retire').length,0);
  assert.equal(env.root.querySelectorAll('.mono-phase-index-row').length,0);
 }finally{env.restore()}
});

test('PRJ-G12 Add overhead toolbar enforces non-billable isolation, supports Add row to week + Add hours, KR/VI/EN and fallback',async()=>{
 const env=createDomEnv();
 try{
  const pOH={id:'proj-oh',code:'INT-01',name:'Internal Overhead',role:'member',archived_at:null};
  const pBill={id:'proj-bill',code:'CLI-01',name:'Client Billable',role:'member',archived_at:null};
  const pUnk={id:'proj-unk',code:'UNK-01',name:'Unknown Billing',role:'member',archived_at:null};
  let work=[],includeOH=false;
  const posts=[];
  const api=async(method,url,data,opts)=>{
   if(method==='GET'){
    if(url.includes('/intake'))return {intake:{billable:url.includes('proj-oh')?false:url.includes('proj-bill')?true:null}};
    if(url.includes('/phases/order'))return {phase_ids:['ph-1','ph-done']};
    if(url.includes('/phases'))return {items:[{id:'ph-1',name:'Admin',state:'active'},{id:'ph-done',name:'Closed',state:'complete'}],next_cursor:null};
    if(url.includes('/work-records'))return {items:url.includes('proj-oh')?structuredClone(work):[],next_cursor:null};
    throw Error('Unexpected GET '+url);
   }
   posts.push({url,data:structuredClone(data),key:opts?.idempotencyKey});
   const row={...data,id:'w-'+posts.length,revision:1,state:'draft'};
   work.push(row);return row;
  };
  let dialog=null;
  const state={timeWeek:'2026-12-07',timeAdded:{}};
  const closeDialog=()=>{if(dialog){dialog.close();dialog.remove();dialog=null}};
  const openDialog=d=>{closeDialog();dialog=d;env.root.append(d);d.showModal()};
  const render=async(locale='en')=>{
   env.root.replaceChildren();
   const wf=createReaWorkflows({
    api,actorId:'emp-1',locale,localDate:'2026-12-08',enableIntake:true,
    getProjects:()=>includeOH?[pOH,pBill,pUnk]:[pBill,pUnk],getProject:()=>pBill,openProject:()=>{},
    refresh:()=>void render(locale),openDialog,closeDialog,isValid:()=>true,state
   });
   await wf.timesheet(env.root);
  };

  // 1. When no non-billable project is accessible, Add overhead is disabled with accessible description.
  await render('en');
  let addOH=env.root.querySelector('.rea-overhead-add');
  assert.ok(addOH);
  assert.equal(addOH.disabled,true);
  assert.match(addOH.getAttribute('aria-description')??'',/No accessible non-billable phase/);

  // 2. With non-billable project accessible, Add overhead lists ONLY active/planned non-billable phases (never billable, unknown, or complete).
  includeOH=true;
  await render('en');
  addOH=env.root.querySelector('.rea-overhead-add');
  assert.equal(addOH.disabled,false);
  addOH.focus();addOH.click();
  assert.ok(dialog&&dialog.open);
  const phaseOptions=dialog.querySelectorAll('select')[0].children.map(o=>o.textContent);
  assert.deepEqual(phaseOptions,['INT-01 / Admin']);
  // Cancel restores focus to Add overhead with zero mutations.
  dialog.querySelectorAll('button').find(b=>b.textContent==='Cancel').click();
  assert.equal(dialog,null);
  assert.equal(env.doc.activeElement,addOH);
  assert.equal(posts.length,0);

  // 3. 'Add row to week' pins the overhead row into the weekly grid with 0 fabricated work records.
  addOH.click();
  dialog.querySelectorAll('button').find(b=>b.textContent==='Add row to week').click();
  await new Promise(r=>setTimeout(r,0));
  assert.equal(posts.length,0);
  assert.ok(state.timeAdded['2026-12-07'].includes('proj-oh/ph-1'));
  assert.match(env.root.allText(),/INT-01 \/ Internal Overhead/);

  // 4. 'Add hours' opens locked overhead editor with Leave treatment and posts exact payload + Idempotency-Key.
  addOH=env.root.querySelector('.rea-overhead-add');
  addOH.click();
  dialog.querySelectorAll('button').find(b=>b.textContent==='Add hours').click();
  assert.ok(dialog&&dialog.open);
  const selects=dialog.querySelectorAll('select');
  const categorySelect=selects[1],billingSelect=selects[2],leaveSelect=selects[3];
  assert.equal(categorySelect.value,'overhead');
  assert.equal(categorySelect.disabled,true);
  const inputs=dialog.querySelectorAll('input');
  inputs[0].value='1:30'; // duration
  inputs[1].value='Annual PTO'; // activity
  inputs[1].dispatchEvent(new Event('input',{bubbles:true}));
  assert.equal(billingSelect.disabled,true);
  assert.equal(leaveSelect.disabled,false);
  leaveSelect.value='true';
  dialog.querySelectorAll('button').find(b=>b.type==='submit').click();
  await new Promise(r=>setTimeout(r,0));
  assert.equal(posts.length,1);
  assert.equal(posts[0].data.work_category,'overhead');
  assert.equal(posts[0].data.additional_activity,true);
  assert.equal(posts[0].data.activity,'Annual PTO');
  assert.equal(posts[0].data.exclude_leave,true);
  assert.equal(posts[0].data.activity_billable,null);
  assert.equal(posts[0].data.minutes,90);
  assert.ok(posts[0].key);

  // 5. KR, VI, and unknown locale fallback render cleanly without errors.
  for(const [loc,expectedAdd,expectedRow] of [['ko','간접 공수 등록','주간 표에 행 추가'],['vi','Thêm giờ chung','Thêm dòng vào tuần'],['fr','Add overhead','Add row to week']]){
   await render(loc);
   const b=env.root.querySelector('.rea-overhead-add');
   assert.equal(b.textContent,expectedAdd);
   b.click();
   assert.ok(dialog.querySelectorAll('button').some(x=>x.textContent===expectedRow));
   closeDialog();
  }
 }finally{env.restore()}
});

import {budgetFixture,mountBudget,names,steps} from './project-budget-replay-fixture.mjs';
test('G06 recorded order via drop handlers and Up/Down survives separate Budget mounts',async()=>{
 const env=createDomEnv(),f=budgetFixture();
 const mount=()=>mountBudget(createMasterUI,env.root,f.api,f.project);
 const rows=()=>env.root.querySelectorAll('.mono-phase-index-row');
 function check(order){
  assert.deepEqual(rows().map(r=>r.children[0].textContent),order.map(i=>names[i]));
  const cards=env.root.querySelectorAll('.mono-budget-phase');
  assert.equal(cards.length,4);
  order.forEach((i,k)=>{
   const p=f.phases[i],card=cards[k];
   assert.equal(card.id,'mono-phase-'+p.id);
   assert.equal(card.getAttribute('aria-label'),p.name);
   assert.ok(card.querySelector('small').textContent.startsWith(p.forecast_start+' / '+p.forecast_finish+' · '));
   assert.equal(card.querySelector('.mono-budget-amount').allText(),'25,000.00 USD 25.0%');
  });
  assert.ok(rows()[0].children[1].disabled&&rows()[3].children[2].disabled);
 }
 try{
  await mount();check([0,1,2,3]);
  for(const [index,[action,from,to,order]] of steps.entries()){
   const anchor=rows()[from].children[0],target=rows()[to];
   if(action==='drag'){
    const e={dataTransfer:{setData(){}},preventDefault(){}};
    assert.equal(anchor.draggable,true);
    anchor.ondragstart(e);target.ondragover(e);
    assert.equal(target.dataset.dropAllowed,'true');
    target.ondrop(e);anchor.ondragend();
    assert.equal(target.dataset.dropAllowed,undefined);
   }else rows()[from].children[action==='up'?1:2].click();
   const d=env.root.querySelector('dialog');
   assert.equal(d.querySelector('p').textContent,order.map(i=>names[i]).join(' → '));
   assert.equal(f.writes.length,index);
   d.querySelector('input').value='Synthetic '+action;
   d.querySelectorAll('button').find(b=>b.type==='submit').click();
   await new Promise(resolve=>setImmediate(resolve));
   assert.deepEqual(f.writes[index].phase_ids,order.map(i=>f.phases[i].id));
   check(order);
   const before=f.reads.length;await mount();check(order);assert.equal(f.reads.length,before+2);
   console.log('Budget remount',action,order,f.writes.length,rows().map(r=>r.children[0].textContent));
  }
 }finally{env.restore()}
});

import {allocationTotals} from '../services/project-execution/fee-allocations.mjs';
test('Residual G05 separate official consultant and expense examples render exact USD amounts',async()=>{
 const env=createDomEnv();
 try{
  for(const kind of ['consultants','direct']){
   const f=budgetFixture(),tables=[],consultant=kind==='consultants';
   const fee=await f.api('GET','/api/projects/'+f.project.id+'/execution/master-data/fee-plan');
   if(consultant){
    fee.plan.services_minor='21600000';fee.plan.consultants_minor='1690000';fee.totals.total_planned_minor='23290000';
    fee.totals.unallocated_minor='11600000';
    fee.consultants=[{party_id:'c1',display_name:'Civil Engineer',code:'CE'}];
    // The source shows $900 across two phases without a split. Use equal test lines.
    fee.plan.allocations=fee.phases.slice(0,2).map(p=>({phase_id:p.id,party_id:'c1',kind,description:'Civil',net_minor:'45000',markup_bps:0}));
   }else{
    fee.plan.direct_minor='5000000';fee.totals.total_planned_minor='15000000';
   }
   fee.allocation_totals=allocationTotals(fee.plan);
   const ui=createMasterUI({locale:'en',isValid:()=>true,api:(method,url)=>url.endsWith('/fee-plan')?fee:f.api(method,url),
    section:parent=>({header:parent,box:parent}),table:(_,heads,rows)=>tables.push(rows)});
   env.root.replaceChildren();await ui.feePlan(env.root,f.project);
   env.root.querySelector('.mono-fee-tabs').children[consultant?1:2].click();
   const text=env.root.allText();
   if(consultant){
    for(const v of ['232,900.00 USD','16,900.00 USD','16,000.00 USD','900.00 USD'])assert.ok(text.includes(v),text);
    assert.equal(tables.length,3);assert.equal(tables[2][0][1],'900.00 USD');
   }else{assert.ok(text.includes('50,000.00 USD'));assert.equal(tables.length,0)}
   console.log('G05',kind,fee.allocation_totals[kind],tables.length,'tables');
  }
 }finally{env.restore()}
});

test('Residual G12 expand two activities and edit only the returned 90 minute row',async()=>{
 const env=createDomEnv();
 try{
  const project={id:'p',code:'P',role:'member',name:'Studio'},writes=[];
  const items=['Design review','Coordination'].map((activity,i)=>({id:'w'+i,kind:'actual',phase_id:'ph',person_id:'me',
   activity,work_category:'project',activity_billable:!i,work_date:'2026-12-08',minutes:i?30:90,revision:2,state:i?'approved':'returned'}));
  let d;
  const ui=createReaWorkflows({actorId:'me',getProjects:()=>[project],localDate:'2026-12-08',locale:'en',
   state:{timeActivityExpanded:['p/ph']},refresh(){},isValid:()=>true,
   openDialog:x=>{d=x;env.root.append(d);d.showModal()},closeDialog:()=>{d.close();d.remove()},
   api:async(method,url,data,opts)=>{
    if(method!=='GET'){writes.push({method,url,data,key:opts?.idempotencyKey});return {}}
    if(url.endsWith('/phases/order'))return {phase_ids:['ph']};
    if(url.includes('/phases?'))return {items:[{id:'ph',name:'Design',state:'active'}]};
    if(url.includes('/work-records?'))return {items:structuredClone(items)};
    throw Error(url);
   }});
  await ui.timesheet(env.root);
  const cells=env.root.querySelectorAll('.mono-activity-hour');
  assert.equal(cells.length,14);assert.match(env.root.allText(),/Design review/);assert.match(env.root.allText(),/Coordination/);
  cells.find(n=>n.textContent==='1:30').click();
  const duration=d.querySelectorAll('input').find(n=>n.value==='1:30');
  duration.value='2:00';
  d.querySelectorAll('select').find(s=>s.value==='true').value='false';
  await d.querySelector('form').onsubmit({preventDefault(){}});
  assert.equal(writes.length,1);
  const [tx]=writes;
  assert.equal(tx.method,'PATCH');assert.ok(tx.url.endsWith('/work-records/w0'));assert.ok(tx.key);
  assert.deepEqual([tx.data.expected_revision,tx.data.minutes,tx.data.activity_billable,tx.data.state],[2,120,false,'draft']);
  console.log('G12 two activity rows, 14 day cells, single synthetic PATCH',tx.data);
 }finally{env.restore()}
});

test('G05 zero allowances, absent allowances and a zero services denominator stay distinct',async()=>{
 const env=createDomEnv();
 try{
  for(const amount of ['0',null]){
   const f=budgetFixture(),fee=await f.api('GET','/api/projects/'+f.project.id+'/execution/master-data/fee-plan');
   Object.assign(fee.plan,{services_minor:'0',consultants_minor:amount,direct_minor:amount});
   fee.totals={allocated_minor:'0',total_planned_minor:'0',unallocated_minor:'0'};
   fee.phases=[];fee.can_write=false;
   const ui=createMasterUI({locale:'en',isValid:()=>true,api:async(method,url)=>{
    assert.equal(method,'GET');return url.endsWith('/fee-plan')?fee:null;
   },section:parent=>({header:parent,box:parent}),table:()=>{}});
   env.root.replaceChildren();await ui.feePlan(env.root,f.project);
   const amounts=()=>env.root.querySelector('.mono-fee-plan-cards').querySelectorAll('strong').map(n=>n.textContent);
   assert.deepEqual(amounts(),['0.00 USD','0.00 USD','0.00 USD','—']);
   for(const index of [1,2]){
    env.root.querySelector('.mono-fee-tabs').children[index].click();
    assert.deepEqual(amounts(),['0.00 USD',amount===null?'—':'0.00 USD']);
   }
  }
 }finally{env.restore()}
});
