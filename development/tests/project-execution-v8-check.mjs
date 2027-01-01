import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {withPgTransaction} from '../services/postgres-workspace.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
import {createProjectExecutionHost} from '../services/project-execution/host.mjs';
import {createExecutionFinanceReports} from '../services/project-execution/finance-reports.mjs';
import {createExecutionWorkforce} from '../services/project-execution/workforce.mjs';
import {createExecutionMeetingLinks,meetingLinksReady} from '../services/project-execution/meeting-links.mjs';
import {createExecutionDecisionContext} from '../services/project-execution/decision-context.mjs';
const rejects=(p,status)=>assert.rejects(p,{status});
export async function checkExecutionV8({pool,runtimePool,schema,manager,member,admin,outsider,disabled,P,Q,phase,otherPhase,k3,k4,v7}){
 const reports=createExecutionFinanceReports(runtimePool),workforce=createExecutionWorkforce(runtimePool),meetings=createExecutionMeetingLinks(runtimePool),decision=createExecutionDecisionContext();
 const offMeetingHost=createProjectExecutionHost(runtimePool),onMeetingHost=createProjectExecutionHost(runtimePool,{meetingLinksMode:'native_typed'});
 assert.equal(offMeetingHost.capabilities.meeting_links,undefined);assert.equal(onMeetingHost.capabilities.meeting_links,true);
 assert.equal(await meetings.ready(),false);assert.equal(await onMeetingHost.meetingLinks.ready(),false);
 const meetingUrl=new URL('http://fixture/api/projects/'+P+'/execution/meeting-links');
 await rejects(offMeetingHost.handle({actor:manager,method:'GET',url:meetingUrl}),404);
 await rejects(onMeetingHost.handle({actor:manager,method:'GET',url:meetingUrl}),503);
 await rejects(reports.list(manager,P,v7.commercial.id),503);await rejects(workforce.weekly(manager,P,'2026-12-14'),503);await rejects(meetings.listOwn(manager,P),503);
 await schema('project-execution-schema-v8');await schema('meetings-project-links-k-candidate-v1');
 // Standalone fixture native authority grants match only the required reads.
 await pool.query('GRANT SELECT ON public.dice_meetings,public.dice_meeting_members TO dice_runtime');
 assert.equal(await meetings.ready(),true);assert.equal(await onMeetingHost.meetingLinks.ready(),true);
 // Disposable fixture only: prove startup readiness denies each missing dependency grant. Roll back the privilege probe.
 for(const revoke of ['REVOKE SELECT ON dice_tasks.project_members FROM dice_runtime','REVOKE UPDATE ON public.dice_core_stream FROM dice_runtime']){
  const check=await pool.connect();try{await check.query('BEGIN');await check.query(revoke);await check.query('SET LOCAL ROLE dice_runtime');assert.equal(await meetingLinksReady(check),false);}
  finally{await check.query('ROLLBACK');check.release()}
 }
 assert.equal(await meetings.ready(),true);
 const q=(s,p=[])=>pool.query(s,p);
 const [financial,staff,source]=await Promise.all([
  (async()=>{
   const draft={direction:'receivable',counterparty_label:'Synthetic client',contract_code:'V8-LEDGER',version:{expected_revision:0,amount_minor:'1000',currency:'VND',amount_scale:0,tax_basis:'net',source_sha256:'a'.repeat(64),clause_locator:'Fixture claim clause',effective_date:'2026-12-01',terms_note:'Declared fixture terms',reason:'Test only'}};
   const contract=await v7.finance.create(manager,P,draft,op()),id=contract.id;
   const mk=(event_kind,amount,code,parent=null,second=null,patch={})=>({contract_revision:1,event_kind,reference_code:code,event_date:'2026-12-10',due_date:null,period_start:null,period_end_exclusive:null,amount_minor:String(amount),parent_id:parent,second_parent_id:second,evidence_sha256:'b'.repeat(64),evidence_locator:'Synthetic evidence '+code,...patch});
   const add=(...args)=>reports.record(manager,P,id,mk(...args),op());
   await rejects(reports.list(member,P,id),403);await rejects(reports.list(admin,P,id),403);await rejects(reports.list(manager,Q,id),403);
   const advance=await add('advance',200,'ADV-01');
   const claim=await add('claim',800,'CL-01',null,null,{period_start:'2026-12-01',period_end_exclusive:'2026-12-10'});
   const cert=await add('certification',700,'CERT-01',claim.id);
   await rejects(add('certification',101,'CERT-OVER',claim.id),422);
   await rejects(add('claim',50,'OVERLAP',null,null,{period_start:'2026-12-02',period_end_exclusive:'2026-12-09'}),422);
   await rejects(add('advance_recovery',201,'OVER-ADV',cert.id,advance.id),422);
   await add('advance_recovery',100,'REC-01',cert.id,advance.id);
   const hold=await add('retention_hold',70,'HOLD-01',cert.id);
   await add('deduction',10,'DED-01',cert.id);
   await add('retention_release',20,'REL-01',cert.id,hold.id);
   await rejects(add('retention_release',51,'OVER-REL',cert.id,hold.id),422);
   const invoice=await add('invoice',500,'INV-01',cert.id,null,{due_date:'2026-12-30'});
   const cash=await add('cash',300,'CASH-01');
   const raw=mk('allocation',250,'ALLOC-01',invoice.id,cash.id),key=op(),allocated=await reports.record(manager,P,id,raw,key);
   assert.deepEqual(await reports.record(manager,P,id,raw,key),allocated);
   await rejects(reports.record(manager,P,id,{...raw,amount_minor:'251'},key),409);
   await rejects(add('allocation',51,'OVER-CASH',invoice.id,cash.id),422);
   await add('allocation_reversal',20,'REV-01',allocated.id);
   await rejects(add('allocation_reversal',231,'OVER-REV',allocated.id),422);
   await add('credit',40,'CREDIT-01',invoice.id);
   await rejects(add('credit',231,'OVER-CREDIT',invoice.id),422);
   const view=await reports.list(manager,P,id,{limit:50}),a=view.summary.amounts;
   assert.equal(a.claimed,'800');assert.equal(a.certified,'700');assert.equal(a.uncertified,'100');assert.equal(a.advance_unrecovered,'100');assert.equal(a.retention_balance,'50');assert.equal(a.net_due,'540');assert.equal(a.net_invoiced,'460');assert.equal(a.allocated,'230');assert.equal(a.invoice_outstanding,'230');assert.equal(a.unallocated_cash,'70');assert.equal(a.unbilled_due,'80');assert.equal(a.contract_remaining,'300');
   assert.equal(view.summary.payment_authorized,false);assert.equal(view.summary.profit_status,'not_computable_without_complete_costs');
   await rejects(v7.finance.update(manager,P,id,{...draft.version,expected_revision:1,amount_minor:'699'},op()),409);
   await rejects(v7.finance.update(manager,P,id,{...draft.version,expected_revision:1,currency:'USD'},op()),409);
   const amended=await v7.finance.update(manager,P,id,{...draft.version,expected_revision:1,amount_minor:'1200',source_sha256:'c'.repeat(64),effective_date:'2026-12-11',reason:'Declared amendment'},op());
   assert.equal(amended.version.revision,2);await rejects(add('claim',100,'STALE'),409);
   const extra=await reports.record(manager,P,id,mk('claim',100,'CL-02',null,null,{contract_revision:2,event_date:'2026-12-12'}),op());
   assert.equal(extra.contract_revision,2);
   const newer=await reports.list(manager,P,id,{limit:1});assert.equal(newer.summary.amounts.contract_remaining,'500');assert.ok(newer.next_cursor);
   await rejects(reports.record(manager,P,id,mk('claim',1,'EARLY',null,null,{contract_revision:2}),op()),422);
   const url=new URL('http://fixture/api/projects/'+P+'/execution/contract-drafts/'+id+'/reports');
   await rejects(createExecutionRoutes(runtimePool)({actor:manager,method:'GET',url}),404);
   const route=createExecutionRoutes(runtimePool,{enableFinanceDrafts:true});assert.equal((await route({actor:manager,method:'GET',url})).summary.amounts.claimed,'900');
   await assert.rejects(runtimePool.query('UPDATE dice_project_execution.finance_reports SET amount_minor=1'),{code:'42501'});
   await assert.rejects(q('DELETE FROM dice_project_execution.finance_reports WHERE id=$1',[claim.id]),{code:'23514'});
   console.log('PASS K39 restricted reported claim/certification/adjustment/invoice/cash/credit/allocation ledger, exact amendment and balance bounds');
   return {contract:id,claim:claim.id,summary:(await reports.list(manager,P,id,{limit:50})).summary}
  })(),
  (async()=>{
   const d='2026-12-15',raw={work_date:d,expected_revision:0,capacity_minutes:480,leave_minutes:120};
   const key=op(),v=await workforce.save(manager,P,raw,key);assert.deepEqual(await workforce.save(manager,P,raw,key),v);
   await rejects(workforce.save(manager,Q,raw,key),409);await rejects(workforce.save(member,Q,raw,op()),403);await rejects(workforce.save(manager,P,{...raw,leave_minutes:481},op()),400);
   await Promise.all([[P,phase,240],[Q,otherPhase,180]].map(([p,phase_id,minutes])=>k4.people.create(manager,p,{phase_id,person_id:manager,work_date:d,kind:'allocation',minutes,note:'Synthetic organization allocation',reason:'Fixture'},op())));
   const start='2026-12-14',own=await workforce.weekly(manager,P,start),day=own.items[0].days[1];
   assert.equal(day.available_minutes,360);assert.equal(day.planned_minutes,420);assert.equal(day.excess_minutes,60);assert.equal(day.own_allocations.length,2);assert.equal(day.multiple_projects,true);assert.equal(own.items[0].days[0].multiple_projects,false);
   await rejects(workforce.weekly(member,P,start,'granted'),403);
   await q('INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES($1,$2,$3)',[member,manager,admin]);
   const grant=await workforce.weekly(member,P,start,'granted'),g=grant.items.find(x=>x.person_id===manager).days[1];
   assert.equal(g.multiple_projects,true);assert.equal(g.planned_minutes,420);assert.equal(g.excess_minutes,60);assert.ok(!Object.hasOwn(g,'own_allocations'));assert.ok(!JSON.stringify(grant).includes(Q));
   await workforce.save(manager,Q,{...raw,expected_revision:1,leave_minutes:0},op());
   assert.equal((await workforce.weekly(manager,Q,start)).items[0].days[1].excess_minutes,0);
   await workforce.save(manager,Q,{...raw,expected_revision:2,leave_minutes:null},op());
   assert.equal((await workforce.weekly(manager,Q,start)).items[0].days[1].available_minutes,null);
   await workforce.save(manager,P,{...raw,expected_revision:3,leave_minutes:120},op());
   await q('DELETE FROM dice_project_execution.workforce_grants WHERE planner_id=$1 AND person_id=$2',[member,manager]);
   await rejects(workforce.weekly(member,P,start,'granted'),403);
   await assert.rejects(runtimePool.query('INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES($1,$2,$3)',[member,manager,admin]),{code:'42501'});
   await rejects(createExecutionRoutes(runtimePool)({actor:manager,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/workforce?startDate='+start)}),404);
   console.log('PASS K40 own cross-project allocations, declared leave and capacity, explicit aggregate planner grant, hidden project identities and revocation');
   return {start,day:d,expected:(await workforce.weekly(manager,P,start))}
  })(),
  (async()=>{
   const room='k8-meeting-'+op(),m=op(),unlinked=op(),title='Synthetic linked meeting';
   await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture meeting room','group',$2)",[room,manager]);
   await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3),($1,$4)',[room,manager,member,outsider]);
   for(const id of [m,unlinked]){
    await q("INSERT INTO public.dice_meetings(id,room_id,host_id,creator_id,operation_id,request_hash,title,kind,mode,state) VALUES($1,$2,$3,$3,$4,$5,$6,'meeting','video','ended')",[id,room,manager,op(),'a'.repeat(64),id===m?title:'Unlinked synthetic meeting']);
    for(const who of [manager,member])await q("INSERT INTO public.dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state) SELECT $1,$2,epoch,$3,$4,'left' FROM public.member_epochs WHERE room_id=$5 AND user_id=$2",[id,who,op(),who===manager?'host':'member',room]);
   }
   const input={expected_revision:0,active:true,source_version:1,reason:'Explicit synthetic relation'},key=op();
   await rejects(meetings.change(member,P,m,input,op()),404);await rejects(meetings.change(outsider,P,m,input,op()),403);
   const first=await meetings.change(manager,P,m,input,key);assert.deepEqual(await meetings.change(manager,P,m,input,key),first);
   await rejects(offMeetingHost.handle({actor:member,method:'GET',url:meetingUrl}),404);
   await rejects(offMeetingHost.handle({actor:manager,method:'GET',url:new URL(meetingUrl.href+'/candidates')}),404);
   await rejects(offMeetingHost.handle({actor:manager,method:'PATCH',url:new URL(meetingUrl.href+'/'+m),operationId:op(),body:async()=>input}),404);
   assert.equal((await onMeetingHost.handle({actor:member,method:'GET',url:meetingUrl})).items[0].object_id,m);
   await rejects(onMeetingHost.handle({actor:outsider,method:'GET',url:meetingUrl}),403);
   const list=await meetings.listOwn(member,P);assert.equal(list.items.length,1);assert.equal(list.items[0].object_id,m);assert.equal(list.items[0].title,title);assert.ok(!JSON.stringify(list).includes(unlinked));
   const common=createProjectService(runtimePool,{adapters:{meetings}});assert.equal((await common.overview(member,P)).sections.meetings.items[0].object_id,m);
   await rejects(common.overview(outsider,P),403);assert.deepEqual(await meetings.listOwn(manager,Q),{items:[],next_cursor:null});
   await q('UPDATE public.dice_meetings SET version=2 WHERE id=$1',[m]);
   assert.deepEqual(await meetings.listOwn(member,P),{items:[],next_cursor:null});
   await rejects(meetings.change(manager,P,m,input,key),409);
   const updated=await meetings.change(manager,P,m,{...input,source_version:2,expected_revision:1},op());
   assert.equal(updated.revision,2);
   await q('INSERT INTO public.group_policies(room_id,restrict_sharing) VALUES($1,1) ON CONFLICT(room_id) DO UPDATE SET restrict_sharing=1',[room]);
   assert.deepEqual(await meetings.listOwn(member,P),{items:[],next_cursor:null});
   assert.deepEqual(await onMeetingHost.handle({actor:member,method:'GET',url:meetingUrl}),{items:[],next_cursor:null});
   await q('UPDATE public.group_policies SET restrict_sharing=0 WHERE room_id=$1',[room]);
   await q("UPDATE public.dice_meeting_members SET state='removed' WHERE meeting_id=$1 AND user_id=$2",[m,member]);
   assert.deepEqual(await meetings.listOwn(member,P),{items:[],next_cursor:null});
   await q("UPDATE public.dice_meeting_members SET state='left' WHERE meeting_id=$1 AND user_id=$2",[m,member]);
   await q('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[room,manager]);
   await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[room,manager]);
   assert.deepEqual(await meetings.listOwn(member,P),{items:[],next_cursor:null});
   await q('UPDATE public.dice_meeting_members mm SET membership_epoch=e.epoch FROM public.member_epochs e WHERE mm.meeting_id=$1 AND mm.user_id=$2 AND e.user_id=$2 AND e.room_id=$3',[m,manager,room]);
   await meetings.change(manager,P,m,{...input,source_version:2,expected_revision:2},op());
   assert.equal((await meetings.listOwn(member,P)).items[0].object_id,m);
   // A previous host epoch cannot enumerate even an unlinked meeting. Restore
   // explicit native host admission for the separate browser candidate.
   assert.ok(!(await meetings.candidates(manager,P)).items.some(x=>x.meeting_id===unlinked));
   await q('UPDATE public.dice_meeting_members mm SET membership_epoch=e.epoch FROM public.member_epochs e WHERE mm.meeting_id=$1 AND mm.user_id=$2 AND e.user_id=$2 AND e.room_id=$3',[unlinked,manager,room]);
   assert.ok((await meetings.candidates(manager,P)).items.some(x=>x.meeting_id===unlinked&&!x.active));
   assert.deepEqual((await meetings.candidates(member,P)).items,[]);
   await assert.rejects(runtimePool.query('DELETE FROM public.dice_meeting_project_link_versions'),{code:'42501'});
   console.log('PASS K41 explicit native meeting project links, host/participant epochs, current exact version, restricted room and source revocation');
   const node=(await q('SELECT id,revision FROM dice_project_execution.plan_nodes WHERE project_id=$1 ORDER BY id LIMIT 1',[P])).rows[0];
   const ref={project_id:P,kind:'plan_node',object_id:node.id,revision:Number(node.revision),purpose:'internal_review'};
   const load=(actor,r)=>withPgTransaction(runtimePool,c=>decision(c,actor,r));
   const value=await load(member,ref);assert.equal(value.object_id,node.id);assert.equal(value.external_export_authorized,false);assert.equal(value.mutation_authorized,false);
   await rejects(load(outsider,ref),403);await rejects(load(admin,ref),403);await rejects(load(member,{...ref,revision:ref.revision+1}),409);
   await rejects(load(manager,{...ref,project_id:Q}),404);await rejects(load(member,{...ref,kind:'finance'}),400);await rejects(load(member,{...ref,purpose:'external_model'}),400);
   assert.ok(!Object.hasOwn(value,'text'));
   console.log('PASS K42 typed internal K context, exact revision, native project ACL and no financial/external model access');
   return {meeting:m,title,reference:ref,context:value}
  })()
 ]);
 return {reports,workforce,meetings,decision,financial,staff,source}
}
