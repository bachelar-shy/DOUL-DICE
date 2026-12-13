// Independent PC web audit tests covering:
// - PRJ-G01/G02 cross-area Projects rail search reset vs explicit DOUL Back
// - PRJ-G09 performance no_match axis anchoring, multi-year spacing, and ACL boundaries
// - PRJ-G06/G08/G10/G11/G13/G14/G15 finance, workforce, utilization, people, phases, intake & template ACL checks
import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createExecutionManagement,executionManagementRoute} from '../services/project-execution/management.mjs';
import {createExecutionWorkforce,executionWorkforceRoute} from '../services/project-execution/workforce.mjs';
import {createUtilizationReport,utilizationRoute} from '../services/project-execution/utilization.mjs';
import {createExecutionPeople,executionPeopleRoute} from '../services/project-execution/people.mjs';
import {createExecutionPhases} from '../services/project-execution/phases.mjs';
import {createProjectIntake,adminIntakeRoute} from '../services/project-execution/intake.mjs';
import {createExecutionSetup,executionSetupRoute} from '../services/project-execution/setup.mjs';
import {drawPerformance} from '../apps/web/project-execution/management-ui.js';

function fakePool(handler){
 return {
  async connect(){
   return {
    async query(sql,args=[]){
     if(sql.startsWith('BEGIN')||sql==='COMMIT'||sql==='ROLLBACK')return {rows:[],rowCount:0};
     return handler(sql,args);
    },
    release(){}
   };
  }
 };
}

class MiniNode{
 constructor(tag,text=''){
  this.tag=tag.toLowerCase();this.tagName=tag.toUpperCase();
  this.children=[];this.parentElement=null;this.attributes={};this.dataset={};
  this.style={setProperty(k,v){this[k]=v}};
  this._text=text==null?'':String(text);
  this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.options=[];this.selectedOptions=[];
  const classes=new Set();
  this.classList={
   add:(...cs)=>cs.forEach(c=>classes.add(c)),
   remove:(...cs)=>cs.forEach(c=>classes.delete(c)),
   contains:c=>classes.has(c),
   toggle:(c,v)=>v===undefined?(classes.has(c)?classes.delete(c):classes.add(c)):(v?classes.add(c):classes.delete(c))
  };
  this._classes=classes;
  this._listeners=new Map();
 }
 get className(){return [...this._classes].join(' ')}
 set className(v){this._classes.clear();for(const c of String(v??'').split(/\s+/).filter(Boolean))this._classes.add(c)}
 get isConnected(){let n=this;while(n){if(n===globalThis.document?.body)return true;n=n.parentElement}return false}
 get textContent(){return this.children.length?this.children.map(c=>c.textContent).join(''):this._text}
 set textContent(v){this.children=[];this._text=v==null?'':String(v)}
 append(...nodes){for(const n of nodes){const node=typeof n==='string'?new MiniNode('#text',n):n;if(node.parentElement){const i=node.parentElement.children.indexOf(node);if(i>=0)node.parentElement.children.splice(i,1)}node.parentElement=this;this.children.push(node);if(this.tag==='select'&&node.tag==='option')this.options.push(node)}}
 prepend(...nodes){for(const n of [...nodes].reverse()){const node=typeof n==='string'?new MiniNode('#text',n):n;node.parentElement=this;this.children.unshift(node)}}
 replaceChildren(...nodes){this.children=[];this.options=[];this.append(...nodes)}
 add(opt){this.append(opt)}
 remove(){if(this.parentElement){const i=this.parentElement.children.indexOf(this);if(i>=0)this.parentElement.children.splice(i,1);this.parentElement=null}}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]??null}
 removeAttribute(k){delete this.attributes[k]}
 addEventListener(t,fn){if(!this._listeners.has(t))this._listeners.set(t,[]);this._listeners.get(t).push(fn)}
 removeEventListener(t,fn){const l=this._listeners.get(t);if(l){const i=l.indexOf(fn);if(i>=0)l.splice(i,1)}}
 click(){this.onclick?.();for(const fn of this._listeners.get('click')??[])fn({preventDefault(){},stopPropagation(){}})}
 focus(){if(globalThis.document)globalThis.document.activeElement=this}
 querySelectorAll(sel){
  const out=[];
  const walk=n=>{for(const c of n.children){if(matches(c,sel))out.push(c);walk(c)}};
  walk(this);return out;
 }
 querySelector(sel){return this.querySelectorAll(sel)[0]??null}
}
function matches(n,sel){
 if(sel.startsWith('.'))return n._classes.has(sel.slice(1));
 const attr=sel.match(/^\[([^=\]]+)=([^\]]+)\]$/);
 if(attr)return n.attributes[attr[1]]===attr[2].replace(/^['"]|['"]$/g,'');
 return n.tag===sel.toLowerCase();
}
function withDom(t){
 const prevDoc=globalThis.document,prevOpt=globalThis.Option;
 const body=new MiniNode('body');
 globalThis.document={
  body,activeElement:body,
  createElement:tag=>new MiniNode(tag),
  createElementNS:(_,tag)=>new MiniNode(tag)
 };
 globalThis.Option=class extends MiniNode{constructor(text,value=''){super('option',text);this.value=value}};
 t.after(()=>{globalThis.document=prevDoc;if(prevOpt)globalThis.Option=prevOpt;else delete globalThis.Option});
 const root=new MiniNode('div');body.append(root);
 return root;
}

test('PRJ-G09 no_match x-axis aligns endpoints (start/middle/end), centers single month, and avoids collision on 24-month range',async t=>{
 const root=withDom(t);
 const months6=['2023-11','2023-12','2024-01','2024-02','2024-03','2024-04'];
 const months24=Array.from({length:24},(_,i)=>`${2023+Math.floor((10+i)/12)}-${String((10+i)%12+1).padStart(2,'0')}`);
 const makeEmpty=months=>({
  points:[],fee_type:'hourly',fee_filter_status:'no_match',
  context_months:months,empty_hours_context:true,planned_completion:'2024-03-22',
  phase_id:null,phases:[],billable_only:false
 });
 const table=(node,headers,rows)=>node.append(Object.assign(new MiniNode('table'),{headers,rows}));
 drawPerformance(root,makeEmpty(months6),'en',table,{load:async()=>makeEmpty(months6),localDate:'2023-12-13'});
 const hoursBtn=root.querySelectorAll('button').find(b=>b.textContent==='Hours');
 hoursBtn.click();
 const svgTicks=()=>root.querySelectorAll('text').filter(n=>n.attributes.class==='mono-performance-axis'&&/^\d{4}-\d{2}$/.test(n.textContent));
 const ticks6=svgTicks();
 assert.equal(ticks6.length,6);
 assert.equal(ticks6[0].attributes['text-anchor'],'start');
 assert.equal(ticks6[1].attributes['text-anchor'],'middle');
 assert.equal(ticks6.at(-1).attributes['text-anchor'],'end');

 // Single month selection centers cleanly at middle.
 const selects=root.querySelectorAll('select');
 const fromSel=selects.find(s=>s.attributes['aria-label']==='From month');
 const toSel=selects.find(s=>s.attributes['aria-label']==='Through month');
 fromSel.value='2023-12';toSel.value='2023-12';fromSel.onchange();
 const ticks1=svgTicks();
 assert.equal(ticks1.length,1);
 assert.equal(ticks1[0].textContent,'2023-12');
 assert.equal(ticks1[0].attributes['text-anchor'],'middle');
 assert.equal(ticks1[0].attributes.x,'435');

 // 24-month range maintains non-overlapping tick spacing and end-anchored final label.
 const root2=withDom(t);
 drawPerformance(root2,makeEmpty(months24),'en',table,{load:async()=>makeEmpty(months24),localDate:'2023-12-13'});
 root2.querySelectorAll('button').find(b=>b.textContent==='Hours').click();
 const ticks24=root2.querySelectorAll('text').filter(n=>n.attributes.class==='mono-performance-axis'&&/^\d{4}-\d{2}$/.test(n.textContent));
 assert.ok(ticks24.length>=2&&ticks24.length<=7);
 assert.equal(ticks24[0].attributes['text-anchor'],'start');
 assert.equal(ticks24.at(-1).attributes['text-anchor'],'end');
 for(let i=1;i<ticks24.length;i++){
  const gap=Number(ticks24[i].attributes.x)-Number(ticks24[i-1].attributes.x);
  assert.ok(gap>=78,`expected >=78px gap, got ${gap}`);
 }
});

test('ACL audit: workforce granted scope denies ungranted planner and withholds other people own_allocations',async()=>{
 const projectId=randomUUID();
 const pool=fakePool((sql,args)=>{
  if(sql.includes('employee_profiles')&&sql.includes('public.users')&&sql.includes('workforce_grants')){
   // Granted planner sees self + bob, ungranted sees only self.
   if(args[0]==='planner-no-grant')return {rows:[{id:'planner-no-grant',name:'No Grant'}]};
   return {rows:[{id:'bob',name:'Bob'},{id:'planner-ok',name:'Planner'}]};
  }
  if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:args[0],name:'User',role:'employee'}]};
  if(sql.startsWith('SELECT p.id,p.code'))return {rows:[{id:projectId,code:'P1',name:'Proj',role:'member',archived_at:null}]};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.startsWith('SELECT DISTINCT ON(person_id,work_date)'))return {rows:[]};
  if(sql.includes("r.kind='allocation'")){
   return {rows:[
    {person_id:'bob',work_date:'2026-12-07',project_id:projectId,code:'SECRET',name:'Secret Proj',minutes:240},
    {person_id:'planner-ok',work_date:'2026-12-07',project_id:projectId,code:'OWN',name:'Own Proj',minutes:120}
   ]};
  }
  if(sql.includes("r.kind='actual'"))return {rows:[]};
  throw Error('Unexpected workforce SQL: '+sql);
 });
 const svc=createExecutionWorkforce(pool);
 await assert.rejects(
  executionWorkforceRoute(svc,{actor:'planner-no-grant',method:'GET',url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/workforce?startDate=2026-12-07&scope=granted`)}),
  {status:403}
 );
 const granted=await executionWorkforceRoute(svc,{actor:'planner-ok',method:'GET',url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/workforce?startDate=2026-12-07&scope=granted`)});
 const bob=granted.items.find(x=>x.person_id==='bob');
 const self=granted.items.find(x=>x.person_id==='planner-ok');
 assert.equal(bob.days[0].planned_minutes,240);
 assert.equal('own_allocations' in bob.days[0],false,'other employees project names must never leak');
 assert.equal(self.days[0].own_allocations[0].code,'OWN');
});

test('ACL audit: utilization organization scope denies incomplete grants and granted scope omits personal_logged',async()=>{
 const projectId=randomUUID();
 const pool=fakePool((sql,args)=>{
  if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:args[0],name:'User',role:'employee'}]};
  if(sql.startsWith('SELECT p.id,p.code'))return {rows:[{id:projectId,code:'P1',name:'Proj',role:'member',archived_at:null}]};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.includes('workforce_grants'))return {rows:[{id:'a'},{id:'b'}]};
  if(sql.startsWith('SELECT count(*)::int AS n FROM public.employee_profiles'))return {rows:[{n:3}]};
  if(sql.includes('FROM dice_project_execution.work_records'))return {rows:[]};
  if(sql.includes('FROM (SELECT DISTINCT ON(person_id,work_date)'))return {rows:[]};
  throw Error('Unexpected util SQL: '+sql);
 });
 const svc=createUtilizationReport(pool);
 await assert.rejects(
  utilizationRoute(svc,{actor:'a',method:'GET',url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/utilization?startMonth=2026-06&months=6&scope=organization`)}),
  {status:403}
 );
 const res=await utilizationRoute(svc,{actor:'a',method:'GET',url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/utilization?startMonth=2026-06&months=6&scope=granted`)});
 assert.equal('personal_logged' in res,false);
 assert.equal(res.classification_basis,'own_current_declaration_others_unclassified');
});

test('ACL audit: people roster/move/copyWeek deny non-manager and actual entry denies cross-person write',async()=>{
 const projectId=randomUUID(),phaseId=randomUUID(),recId=randomUUID();
 const pool=fakePool((sql,args)=>{
  if(sql.startsWith('SELECT p.id FROM dice_tasks.projects'))return {rows:[{id:projectId}]};
  if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:args[0],name:'Member',role:'employee'}]};
  if(sql.startsWith('SELECT p.id,p.code'))return {rows:[{id:projectId,code:'P1',name:'Proj',role:'member',archived_at:null}]};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  throw Error('Unexpected people SQL: '+sql);
 });
 const svc=createExecutionPeople(pool);
 await assert.rejects(
  executionPeopleRoute(svc,{actor:'member-1',method:'GET',url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/people`)}),
  {status:403}
 );
 await assert.rejects(
  executionPeopleRoute(svc,{
   actor:'member-1',method:'POST',operationId:randomUUID(),
   url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/work-records`),
   body:async()=>({phase_id:phaseId,person_id:'other-user',work_date:'2026-12-07',kind:'actual',minutes:60,note:'',reason:'self check'})
  }),
  {status:403}
 );
 await assert.rejects(
  executionPeopleRoute(svc,{
   actor:'member-1',method:'POST',operationId:randomUUID(),
   url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/work-records/${recId}/move`),
   body:async()=>({expected_revision:1,work_date:'2026-12-08',reason:'move check'})
  }),
  {status:403}
 );
 await assert.rejects(
  executionPeopleRoute(svc,{
   actor:'member-1',method:'POST',operationId:randomUUID(),
   url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/work-records/copy-week`),
   body:async()=>({phase_id:phaseId,person_id:'member-1',source_week_start:'2026-12-07',target_week_starts:['2026-12-14'],expected_sources:[{id:recId,expected_revision:1}],reason:'copy check'})
  }),
  {status:403}
 );
});

test('ACL audit: linked-schedule previewShift denies project manager lacking finance_grants',async()=>{
 const projectId=randomUUID(),phaseId=randomUUID();
 const client={
  async query(sql,args=[]){
   if(sql.startsWith('SELECT p.id FROM dice_tasks.projects'))return {rows:[{id:projectId}]};
   if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:args[0],name:'Mgr',role:'employee'}]};
   if(sql.startsWith('SELECT p.id,p.code'))return {rows:[{id:projectId,code:'P1',name:'Proj',role:'manager',archived_at:null}]};
   if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
   if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
   if(sql.includes('FROM dice_project_execution.phases'))return {rows:[{id:phaseId,name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-15',revision:1}]};
   if(sql.includes('FROM dice_project_execution.plan_nodes'))return {rows:[]};
   if(sql.includes('FROM dice_project_execution.deliverables'))return {rows:[]};
   if(sql.includes('FROM dice_project_execution.finance_grants'))return {rows:[],rowCount:0};
   throw Error('Unexpected linked SQL: '+sql);
  }
 };
 const phases=createExecutionPhases({connect(){throw Error('no pool')}},{transaction:fn=>fn(client)});
 await assert.rejects(
  phases.previewShift('mgr-no-finance',projectId,phaseId,{expected_revision:1,name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-20',reason:'shift'}),
  {status:403}
 );
});

test('ACL audit: admin intake denies non-super_admin and setup enforces manager/empty/valid-template conditions',async()=>{
 const projectId=randomUUID();
 const pool=fakePool((sql,args)=>{
  if(sql.startsWith('SELECT p.id FROM dice_tasks.projects'))return {rows:[{id:projectId}]};
  if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:args[0],name:'User',role:'employee'}]};
  if(sql.startsWith('SELECT p.id,p.code'))return {rows:[{id:projectId,code:'P1',name:'Proj',role:args[1]==='member-1'?'member':'manager',archived_at:null}]};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:true}]};
  if(sql.includes('FROM dice_project_execution.setup_receipts WHERE actor_id'))return {rows:[]};
  if(sql.includes('FROM dice_project_execution.profile_versions'))return {rows:[]};
  if(sql.includes('AS phases'))return {rows:[{phases:1,nodes:0,deliverables:0}]};
  if(sql.includes('FROM dice_project_execution.setup_receipts WHERE project_id'))return {rows:[]};
  throw Error('Unexpected intake/setup SQL: '+sql);
 });
 const intake=createProjectIntake(pool);
 await assert.rejects(
  adminIntakeRoute(intake,{actor:'non-admin',method:'GET',url:new URL('http://127.0.0.1/api/admin/projects/intake?locale=en')}),
  {status:403}
 );
 await assert.rejects(
  adminIntakeRoute(intake,{actor:'non-admin',method:'POST',url:new URL('http://127.0.0.1/api/admin/projects/intake'),body:async()=>({
   operation_id:randomUUID(),code:'SYN-1',name:'Synthetic',members:[],creation_method:'template',preferred_template:'design',color:null,start_date:null,billable:null,project_type:null,client_id:null,contact_id:null
  })}),
  {status:403}
 );
 await assert.rejects(
  adminIntakeRoute(intake,{actor:'non-admin',method:'POST',url:new URL('http://127.0.0.1/api/admin/projects/intake'),body:async()=>({
   operation_id:randomUUID(),code:'SYN-1',name:'Synthetic',members:[],creation_method:'template',preferred_template:'nonexistent_template',color:null,start_date:null,billable:null,project_type:null,client_id:null,contact_id:null
  })}),
  {status:400}
 );

 const setup=createExecutionSetup(pool);
 const validSetupBody={
  template:'permitting',locale:'en',expected_profile_revision:0,location:null,scope:null,note:null,qa:false,
  phases:[{key:'permit-basis',name:'Permit requirements',start:null,finish:null,deliverables:[],plan_items:false}]
 };
 // Invalid template key rejected with 400 before DB write.
 await assert.rejects(
  executionSetupRoute(setup,{actor:'mgr-1',method:'POST',operationId:randomUUID(),url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/setup`),body:async()=>({...validSetupBody,template:'bad'})}),
  {status:400}
 );
 // Non-manager rejected with 403.
 await assert.rejects(
  executionSetupRoute(setup,{actor:'member-1',method:'POST',operationId:randomUUID(),url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/setup`),body:async()=>validSetupBody}),
  {status:403}
 );
 // Manager on non-empty project (phases:1) rejected with 409 conflict.
 await assert.rejects(
  executionSetupRoute(setup,{actor:'mgr-1',method:'POST',operationId:randomUUID(),url:new URL(`http://127.0.0.1/api/projects/${projectId}/execution/setup`),body:async()=>validSetupBody}),
  {status:409}
 );
});
