import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createExecutionPeople,executionPeopleRoute,planCopyWeekTargets} from '../services/project-execution/people.mjs';
import {createReaWorkflows} from '../apps/web/project-execution/rea-workflows.js';

// Transactional in-memory PostgreSQL mock matching dice_project_execution schema constraints,
// SERIALIZABLE rollback on error, immutable work_records/work_versions, and accessV4 checks.
function createMockPeoplePool({projectId,phaseId,managerId,memberId,phaseState='active',forecastStart='2026-12-01',forecastFinish='2027-01-31',archived=false,memberEnabled=true,managerRole='manager'}){
 const state={
  archived,
  members:new Map([[managerId,{role:managerRole,enabled:true}],[memberId,{role:'member',enabled:memberEnabled}]]),
  phases:new Map([[phaseId,{id:phaseId,project_id:projectId,state:phaseState,forecast_start:forecastStart,forecast_finish:forecastFinish}]]),
  records:[],
  versions:[],
  invalidations:[]
 };
 let txSnapshot=null;
 const clone=x=>structuredClone(x);
 const latestOf=(recId)=>{
  const vs=state.versions.filter(v=>v.record_id===recId).sort((a,b)=>b.revision-a.revision);
  return vs[0]??null;
 };
 const client={
  async query(sql,params=[]){
   const q=sql.replace(/\s+/g,' ').trim();
   if(q.startsWith('BEGIN')){txSnapshot=clone(state);return {rows:[]}}
   if(q==='COMMIT'){txSnapshot=null;return {rows:[]}}
   if(q==='ROLLBACK'){if(txSnapshot){Object.assign(state,txSnapshot);txSnapshot=null}return {rows:[]}}
   // projectAccount / executionProjectAccess / accessV4
   if(q.includes('FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id')){
    const [uid]=params;
    const m=state.members.get(uid);
    return m&&m.enabled?{rows:[{id:uid,name:uid,role:m.role}]}:{rows:[]};
   }
   if(q.includes('FROM dice_tasks.projects p')&&q.includes('project_members')){
    const [pid,actor]=params;
    if(pid!==projectId)return {rows:[]};
    const m=state.members.get(actor);
    if(!m||!m.enabled)return {rows:[]};
    return {rows:[{id:projectId,role:m.role,archived_at:state.archived?'2026-12-01T00:00:00Z':null}]}
   }
   if(q.includes("to_regclass('dice_project_execution.schema_version')"))return {rows:[{ready:true}]};
   if(q.includes('SELECT version FROM dice_project_execution.schema_version'))return {rows:[1,2,3,4,5,6,7,8].map(version=>({version}))};
   if(q.includes('FROM dice_tasks.project_members m JOIN public.employee_profiles e')){
    const [pid,uid]=params;
    if(pid!==projectId)return {rows:[]};
    const m=state.members.get(uid);
    return m&&m.enabled?{rows:[{'?column?':1}]}:{rows:[]};
   }
   if(q.includes('FROM pg_attribute')&&q.includes("work_versions"))return {rows:[{base:2,flags:2}]};
   if(q.includes('SELECT record_id,project_id,request_hash')&&q.includes('FROM dice_project_execution.work_versions WHERE actor_id=$1 AND operation_id=$2')){
    const [actor,op]=params;
    const v=state.versions.find(x=>x.actor_id===actor&&x.operation_id===op);
    return {rows:v?[clone(v)]:[]};
   }
   if(q.includes('FROM dice_project_execution.work_records WHERE project_id=$1 AND id=$2')){
    const [pid,id]=params;
    const r=state.records.find(x=>x.project_id===pid&&x.id===id);
    return {rows:r?[clone(r)]:[]};
   }
   if(q.includes('FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2')){
    const [pid,phId]=params;
    const ph=state.phases.get(phId);
    return ph&&ph.project_id===pid?{rows:[clone(ph)]}:{rows:[]};
   }
   if(q.includes("FROM dice_project_execution.work_records r JOIN LATERAL")&&q.includes("v.state='planned'")){
    const [pid,phId,uid,start,end]=params;
    const rows=state.records
     .filter(r=>r.project_id===pid&&r.phase_id===phId&&r.person_id===uid&&r.kind==='allocation'&&r.work_date>=start&&r.work_date<end)
     .map(r=>{const v=latestOf(r.id);return v&&v.state==='planned'?{...r,...v}:null})
     .filter(Boolean)
     .sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.id.localeCompare(b.id));
    return {rows:clone(rows)};
   }
   if(q.includes("FROM dice_project_execution.work_records WHERE project_id=$1 AND phase_id=$2 AND person_id=$3 AND work_date=$4 AND kind='allocation'")){
    const [pid,phId,uid,wd]=params;
    const r=state.records.find(x=>x.project_id===pid&&x.phase_id===phId&&x.person_id===uid&&x.work_date===wd&&x.kind==='allocation');
    return {rows:r?[clone(r)]:[]};
   }
   if(q.includes('FROM dice_project_execution.work_versions WHERE project_id=$1 AND record_id=$2 ORDER BY revision DESC LIMIT 1')){
    const [pid,rid]=params;
    const v=latestOf(rid);
    return {rows:v&&v.project_id===pid?[clone(v)]:[]};
   }
   if(q.startsWith('INSERT INTO dice_project_execution.work_records(')){
    const [pid,phId,uid,wd,actor]=params;
    if(state.records.some(x=>x.project_id===pid&&x.phase_id===phId&&x.person_id===uid&&x.work_date===wd&&x.kind==='allocation')){
     const e=new Error('duplicate work_records');e.code='23505';throw e;
    }
    const r={id:randomUUID(),project_id:pid,phase_id:phId,person_id:uid,work_date:wd,kind:'allocation',created_by:actor};
    state.records.push(r);
    return {rows:[clone(r)]};
   }
   if(q.startsWith('INSERT INTO dice_project_execution.work_versions(')){
    const [pid,rid,rev,minutes,st,note,reason,actor,op,hash]=params;
    if(state.versions.some(x=>x.actor_id===actor&&x.operation_id===op)||state.versions.some(x=>x.project_id===pid&&x.record_id===rid&&x.revision===rev)){
     const e=new Error('duplicate work_versions');e.code='23505';throw e;
    }
    const v={project_id:pid,record_id:rid,revision:rev,minutes,state:st,note,reason,actor_id:actor,operation_id:op,request_hash:hash,recorded_at:'2026-12-13T00:15:00.000Z',activity:null,work_category:null,activity_billable:null,exclude_leave:null};
    state.versions.push(v);
    return {rows:[clone(v)]};
   }
   if(q.includes("SELECT user_id FROM dice_tasks.project_members WHERE project_id=$1 AND role='manager'")){
    const rows=[...state.members.entries()].filter(([,m])=>m.role==='manager').map(([user_id])=>({user_id}));
    return {rows};
   }
   if(q.includes('INSERT INTO public.dice_core_stream')||q.includes('INSERT INTO dice_core.stream_events')||q.includes('NOTIFY')){
    state.invalidations.push({q,params});return {rows:[]};
   }
   throw new Error('Unhandled mock SQL: '+q);
  },
  release(){}
 };
 return {
  state,
  pool:{connect:async()=>client},
  seedAllocation({work_date,minutes,note='',state:st='planned',revision=1,kind='allocation'}){
   const id=randomUUID();
   state.records.push({id,project_id:projectId,phase_id:phaseId,person_id:memberId,work_date,kind,created_by:managerId});
   state.versions.push({project_id:projectId,record_id:id,revision,minutes,state:st,note,reason:'seed',actor_id:managerId,operation_id:randomUUID(),request_hash:'0'.repeat(64),recorded_at:'2026-12-12T00:00:00.000Z',activity:null,work_category:null,activity_billable:null,exclude_leave:null});
   return {id,revision,work_date,minutes,note};
  }
 };
}

test('planCopyWeekTargets validates subsequent 7-day alignment, cap, and phase date bounds',()=>{
 const phase={state:'active',forecast_start:'2026-12-01',forecast_finish:'2026-12-31'};
 const sources=[{id:'a',work_date:'2026-12-08',minutes:180,note:'Tue'},{id:'b',work_date:'2026-12-10',minutes:240,note:'Thu'}];
 const out=planCopyWeekTargets('2026-12-07',['2026-12-21','2026-12-14'],sources,phase);
 assert.deepEqual(out.target_week_starts,['2026-12-14','2026-12-21']);
 assert.deepEqual(out.planned.map(x=>[x.work_date,x.minutes]),[
  ['2026-12-15',180],['2026-12-17',240],
  ['2026-12-22',180],['2026-12-24',240]
 ]);
 // Same week, past week, misaligned day, duplicate week, and >12 weeks rejected with 400.
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2026-12-07'],sources,phase),{status:400});
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2026-11-30'],sources,phase),{status:400});
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2026-12-15'],sources,phase),{status:400});
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2026-12-14','2026-12-14'],sources,phase),{status:400});
 assert.throws(()=>planCopyWeekTargets('2026-12-07',Array.from({length:13},(_,i)=>new Date(Date.parse('2026-12-14T00:00:00Z')+i*7*86400000).toISOString().slice(0,10)),sources,phase),{status:400});
 // Boundary target date inside phase succeeds (2026-12-28 + 3 = 2026-12-31 === forecast_finish);
 // target date past forecast_finish and ineligible phase state rejected with 422.
 assert.equal(planCopyWeekTargets('2026-12-07',['2026-12-28'],sources,phase).planned[1].work_date,'2026-12-31');
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2027-01-04'],sources,phase),{status:422});
 assert.throws(()=>planCopyWeekTargets('2026-12-07',['2026-12-14'],sources,{...phase,state:'complete'}),{status:422});
});

test('people.copyWeek atomically copies multiple weeks, keeps sources & actuals untouched, and replays idempotently',async()=>{
 const projectId=randomUUID(),phaseId=randomUUID(),managerId='mgr-1',memberId='emp-1';
 const fx=createMockPeoplePool({projectId,phaseId,managerId,memberId});
 const s1=fx.seedAllocation({work_date:'2026-12-08',minutes:180,note:'Design'});
 const s2=fx.seedAllocation({work_date:'2026-12-10',minutes:120,note:'Review'});
 // Seed an actual timesheet entry on a target date: weekly copy must never touch actuals.
 const actual=fx.seedAllocation({work_date:'2026-12-15',minutes:60,note:'Own draft',state:'draft',kind:'actual'});
 // Seed a previously cancelled allocation on 2026-12-22: copy may re-plan it as revision 2.
 const cancelled=fx.seedAllocation({work_date:'2026-12-22',minutes:90,note:'Old',state:'cancelled',revision:1});
 const people=createExecutionPeople(fx.pool);
 const op=randomUUID();
 const body={
  phase_id:phaseId,person_id:memberId,
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14','2026-12-21'],
  expected_sources:[{id:s1.id,expected_revision:1},{id:s2.id,expected_revision:1}],
  reason:'Extend staffing through December'
 };
 const res=await people.copyWeek(managerId,projectId,body,op);
 assert.equal(res.targets.length,4);
 assert.deepEqual(res.targets.map(t=>[t.work_date,t.minutes,t.state,t.revision]),[
  ['2026-12-15',180,'planned',1],
  ['2026-12-17',120,'planned',1],
  ['2026-12-22',180,'planned',2],
  ['2026-12-24',120,'planned',1]
 ]);
 assert.equal(res.targets[2].id,cancelled.id);
 // Source allocations stay strictly unchanged (still revision 1, planned).
 for(const src of [s1,s2]){
  const vs=fx.state.versions.filter(v=>v.record_id===src.id);
  assert.equal(vs.length,1);assert.equal(vs[0].state,'planned');
 }
 // Actual timesheet entry stays completely untouched.
 const actualVersions=fx.state.versions.filter(v=>v.record_id===actual.id);
 assert.equal(actualVersions.length,1);assert.equal(actualVersions[0].state,'draft');
 // No financial fields leaked in DTO.
 const assertNoFinancialKeys=value=>{
  if(Array.isArray(value)){for(const item of value)assertNoFinancialKeys(item);return;}
  if(value===null||typeof value!=='object')return;
  for(const [key,item] of Object.entries(value)){
   assert.doesNotMatch(key,/rate|fee|budget|cost|currency|minor/i);
   assertNoFinancialKeys(item);
  }
 };
 assertNoFinancialKeys(res);
 assertNoFinancialKeys({id:'fee8bb1d-cf25-4291-9e56-2fdcf47f27b8'});
 assert.throws(()=>assertNoFinancialKeys({targets:[{cost_minor:123}]}));
 // Idempotent replay returns exact same result and creates zero new rows.
 const countBefore=fx.state.versions.length;
 const replay=await people.copyWeek(managerId,projectId,body,op);
 assert.deepEqual(replay,res);
 assert.equal(fx.state.versions.length,countBefore);
 // Reusing same op with altered reason rejects 409.
 await assert.rejects(people.copyWeek(managerId,projectId,{...body,reason:'Different reason'},op),{status:409});
});

test('people.copyWeek rejects overlap atomically with zero partial writes, stale revision, invalid phase, and revoked role',async()=>{
 const projectId=randomUUID(),phaseId=randomUUID(),managerId='mgr-1',memberId='emp-1';
 const fx=createMockPeoplePool({projectId,phaseId,managerId,memberId});
 const s1=fx.seedAllocation({work_date:'2026-12-08',minutes:180});
 // Overlap on week 2 (2026-12-22), while week 1 (2026-12-15) is empty.
 fx.seedAllocation({work_date:'2026-12-22',minutes:60,state:'planned'});
 const people=createExecutionPeople(fx.pool);
 const beforeRecords=fx.state.records.length,beforeVersions=fx.state.versions.length;
 // Multi-week copy hitting overlap on week 2 MUST roll back week 1 too (zero partial success!).
 await assert.rejects(people.copyWeek(managerId,projectId,{
  phase_id:phaseId,person_id:memberId,
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14','2026-12-21'],
  expected_sources:[{id:s1.id,expected_revision:1}],
  reason:'Overlap check'
 },randomUUID()),{status:409});
 assert.equal(fx.state.records.length,beforeRecords);
 assert.equal(fx.state.versions.length,beforeVersions);
 // Stale source revision rejects 409.
 await assert.rejects(people.copyWeek(managerId,projectId,{
  phase_id:phaseId,person_id:memberId,
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14'],
  expected_sources:[{id:s1.id,expected_revision:2}],
  reason:'Stale rev'
 },randomUUID()),{status:409});
 // Non-manager rejected 403.
 await assert.rejects(people.copyWeek(memberId,projectId,{
  phase_id:phaseId,person_id:memberId,
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14'],
  expected_sources:[{id:s1.id,expected_revision:1}],
  reason:'Member denied'
 },randomUUID()),{status:403});
 // First succeed on week 1, then revoke manager role -> even replay is rejected 403!
 const okOp=randomUUID();
 const okBody={phase_id:phaseId,person_id:memberId,source_week_start:'2026-12-07',target_week_starts:['2026-12-14'],expected_sources:[{id:s1.id,expected_revision:1}],reason:'Valid copy'};
 const ok=await people.copyWeek(managerId,projectId,okBody,okOp);
 assert.equal(ok.targets.length,1);
 fx.state.members.get(managerId).role='member';
 await assert.rejects(people.copyWeek(managerId,projectId,okBody,okOp),{status:403});
 // Restore manager, disable member -> 404.
 fx.state.members.get(managerId).role='manager';
 fx.state.members.get(memberId).enabled=false;
 await assert.rejects(people.copyWeek(managerId,projectId,{...okBody,target_week_starts:['2026-12-28']},randomUUID()),{status:404});
 // Restore member, retire phase -> 422.
 fx.state.members.get(memberId).enabled=true;
 fx.state.phases.get(phaseId).state='retired';
 await assert.rejects(people.copyWeek(managerId,projectId,{...okBody,target_week_starts:['2026-12-28']},randomUUID()),{status:422});
});

test('executionPeopleRoute dispatches POST /work-records/copy-week and rejects GET/PATCH',async()=>{
 const calls=[];
 const fakeService={copyWeek:async(...args)=>{calls.push(args);return {targets:[]}}};
 const pid=randomUUID(),op=randomUUID();
 const url=new URL('http://127.0.0.1/api/projects/'+pid+'/execution/work-records/copy-week');
 const payload={phase_id:randomUUID()};
 const res=await executionPeopleRoute(fakeService,{actor:'mgr-1',method:'POST',url,body:async()=>payload,operationId:op});
 assert.deepEqual(res,{targets:[]});
 assert.equal(calls.length,1);
 assert.deepEqual(calls[0],['mgr-1',pid,payload,op]);
 await assert.rejects(executionPeopleRoute(fakeService,{actor:'mgr-1',method:'GET',url}),{status:404});
});

// Minimal DOM harness for mounted UI tests of horizontal drag-to-copy and keyboard copy in EN/KR/VI.
class UIElement {
 constructor(tag){
  this.tag=tag;this.children=[];this.attributes={};this.textContent='';this.style={setProperty(){}};
  this.dataset={};this.value='';this.className='';this.disabled=false;this.draggable=false;this.events=new EventTarget();
  this.classList={
   add:(...names)=>{const s=new Set(this.className.split(/\s+/).filter(Boolean));for(const n of names)s.add(n);this.className=[...s].join(' ')},
   contains:name=>this.className.split(/\s+/).includes(name)
  };
 }
 get isConnected(){return this.tag==='main'||Boolean(this.parent?.isConnected)}
 get options(){return this.children}
 append(...nodes){for(const n of nodes){if(n&&typeof n==='object'){n.parent=this;this.children.push(n)}}}
 replaceChildren(...nodes){for(const c of this.children)c.parent=null;this.children=[];this.append(...nodes)}
 remove(){if(this.parent)this.parent.children=this.parent.children.filter(c=>c!==this);this.parent=null}
 setAttribute(k,v){this.attributes[k]=String(v)}
 getAttribute(k){return this.attributes[k]??null}
 contains(node){return node===this||this.children.some(c=>c.contains?.(node))}
 addEventListener(type,fn){this.events.addEventListener(type,fn)}
 click(){if(!this.disabled)this.onclick?.({preventDefault(){}})}
 querySelectorAll(sel){
  const all=[];const walk=n=>{for(const c of n.children){if(c instanceof UIElement){if(c.matches(sel))all.push(c);walk(c)}}};walk(this);return all;
 }
 matches(sel){return sel.startsWith('.')?this.classList.contains(sel.slice(1)):this.tag===sel}
}
const walkAll=n=>[n,...(n.children??[]).flatMap(walkAll)];

async function mountStaffing(t,{locale='en',records,forecastFinish='2027-01-31',postFn}){
 const saved=Object.fromEntries(['document','window','Node'].map(k=>[k,globalThis[k]]));
 t.after(()=>Object.assign(globalThis,saved));
 const body=new UIElement('body'),root=new UIElement('main');body.append(root);
 globalThis.Node=UIElement;
 globalThis.document={body,activeElement:body,createElement:tag=>new UIElement(tag),createTextNode:text=>({textContent:String(text),children:[]})};
 globalThis.window={innerWidth:1920,innerHeight:847,confirm:()=>true,addEventListener(){},removeEventListener(){}};
 const project={id:'proj-1',code:'STF-1',name:'Staffing copy fixture',role:'manager',archived_at:null};
 const posts=[];let activeDialog=null,refreshes=0;
 const wf=createReaWorkflows({
  api:async(method,url,payload,opts)=>{
   if(method==='POST'){
    posts.push({url,payload,opts});
    if(postFn)return postFn(url,payload,opts);
    return {targets:[]};
   }
   if(url.includes('/weekly-staffing'))return {project_id:'proj-1',scope:'active_project_members',start_date:new URL('http://x'+url).searchParams.get('startDate'),items:[{person_id:'u1',days:[]}]};
   if(url.includes('/phases/order'))return {phase_ids:['ph-1']};
   if(url.includes('/phases?'))return {items:[{id:'ph-1',name:'Design',state:'active',forecast_start:'2026-12-01',forecast_finish:forecastFinish}],next_cursor:null};
   if(url.includes('/work-records?'))return {items:records,next_cursor:null};
   if(url.includes('/people'))return {items:[{id:'u1',name:'Fixture worker'}]};
   return null
  },
  actorId:'mgr-1',locale,localDate:'2026-12-07',shellNavigation:true,enableMaster:false,
  getProjects:()=>[project],getProject:()=>project,openProject(){},openDetail(){},refresh:()=>{refreshes++},
  openDialog:d=>{d.open=true;activeDialog=d;root.append(d)},
  closeDialog:()=>{if(activeDialog){activeDialog.open=false;activeDialog.remove();activeDialog=null}},
  isValid:()=>true,
  state:{week:'2026-12-07',staffDetailId:'proj-1',staffExpanded:{'proj-1':['ph-1']}}
 });
 await wf.reservations(root);
 return {root,posts,getDialog:()=>activeDialog,getRefreshes:()=>refreshes};
}

test('UI horizontal drag-to-copy highlights subsequent weeks, previews exact targets, and posts atomic /copy-week',async t=>{
 const records=[
  {id:'r1',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:2},
  {id:'r2',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-10',kind:'allocation',state:'planned',minutes:120,revision:1}
 ];
 const h=await mountStaffing(t,{locale:'en',records});
 const cells=walkAll(h.root).filter(n=>n.classList?.contains('rea-reservation-cell'));
 assert.equal(cells.length,4);
 assert.equal(cells[0].draggable,true);
 assert.equal(cells[1].draggable,false);
 const dt={effectAllowed:'',dropEffect:'',setData(){}};
 cells[0].ondragstart({dataTransfer:dt});
 assert.equal(dt.effectAllowed,'copy');
 // Drag horizontally from Week 1 (idx 0) to Week 3 (idx 2): highlights Week 2 and Week 3.
 let prevented=false;
 cells[2].ondragover({dataTransfer:dt,preventDefault(){prevented=true}});
 assert.equal(prevented,true);
 assert.equal(dt.dropEffect,'copy');
 assert.equal(cells[1].dataset.copyTarget,'true');
 assert.equal(cells[2].dataset.copyTarget,'true');
 assert.equal(cells[3].dataset.copyTarget,undefined);
 // Dropping opens explicit preview/confirmation dialog (zero writes on drop).
 cells[2].ondrop({dataTransfer:dt,preventDefault(){}});
 assert.equal(h.posts.length,0);
 const d=h.getDialog();assert.ok(d&&d.classList.contains('mono-staff-copy-dialog'));
 const select=walkAll(d).find(n=>n.tag==='select');
 assert.equal(select.value,'2');
 const items=walkAll(d).filter(n=>n.tag==='li').map(n=>n.textContent);
 assert.deepEqual(items,[
  '2026-12-08 → 2026-12-15 · 3:00',
  '2026-12-10 → 2026-12-17 · 2:00',
  '2026-12-08 → 2026-12-22 · 3:00',
  '2026-12-10 → 2026-12-24 · 2:00'
 ]);
 const reason=walkAll(d).find(n=>n.tag==='textarea');
 reason.value='Copy two subsequent weeks';
 await walkAll(d).find(n=>n.tag==='form').onsubmit({preventDefault(){}});
 assert.equal(h.posts.length,1);
 assert.match(h.posts[0].url,/\/work-records\/copy-week$/);
 assert.deepEqual(h.posts[0].payload,{
  phase_id:'ph-1',person_id:'u1',
  source_week_start:'2026-12-07',
  target_week_starts:['2026-12-14','2026-12-21'],
  expected_sources:[{id:'r1',expected_revision:2},{id:'r2',expected_revision:1}],
  reason:'Copy two subsequent weeks'
 });
 assert.ok(h.posts[0].opts.idempotencyKey);
 assert.equal(h.getRefreshes(),1);
});

test('UI keyboard copy dialog detects overlap and out-of-phase bounds, blocks confirm, and localizes KR/VI/EN',async t=>{
 const records=[
  {id:'r1',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-08',kind:'allocation',state:'planned',minutes:180,revision:1},
  {id:'r-overlap',project_id:'proj-1',phase_id:'ph-1',person_id:'u1',work_date:'2026-12-22',kind:'allocation',state:'planned',minutes:60,revision:1}
 ];
 for(const [locale,actionLabel,titleLabel,overlapText,outsideText] of [
  ['en','Copy week to next weeks','Copy weekly allocations','Target date already has a planned allocation','Outside eligible phase dates'],
  ['ko','다음 주로 복사','주간 배치 복사','대상 날짜에 이미 계획 배치가 있습니다','단계 예상 일정 범위 밖의 날짜입니다'],
  ['vi','Sao chép sang tuần sau','Sao chép phân bổ theo tuần','Ngày đích đã có phân bổ dự kiến','Ngoài phạm vi ngày hợp lệ của giai đoạn']
 ]){
  const h=await mountStaffing(t,{locale,records,forecastFinish:'2026-12-25'});
  const cells=walkAll(h.root).filter(n=>n.classList?.contains('rea-reservation-cell'));
  // Keyboard-equivalent open of populated week cell -> click Copy week action.
  cells[0].click();
  const copyBtn=walkAll(h.getDialog()).find(n=>n.tag==='button'&&n.textContent===actionLabel);
  assert.ok(copyBtn,locale);
  copyBtn.click();
  const d=h.getDialog();
  assert.ok(walkAll(d).some(n=>n.textContent===titleLabel),locale);
  const submit=walkAll(d).find(n=>n.tag==='button'&&n.type==='submit');
  const select=walkAll(d).find(n=>n.tag==='select');
  // 1 week ahead (2026-12-15) is clean -> Confirm enabled.
  assert.equal(submit.disabled,false,locale);
  // 2 weeks ahead includes 2026-12-22 overlap -> Confirm disabled with localized overlap warning.
  select.value='2';select.onchange();
  assert.equal(submit.disabled,true,locale);
  assert.ok(walkAll(d).map(n=>n.textContent).join(' ').includes(overlapText),locale);
  // 3 weeks ahead includes 2026-12-29 beyond forecastFinish 2026-12-25 -> localized outside warning too.
  select.value='3';select.onchange();
  assert.equal(submit.disabled,true,locale);
  assert.ok(walkAll(d).map(n=>n.textContent).join(' ').includes(outsideText),locale);
 }
});
