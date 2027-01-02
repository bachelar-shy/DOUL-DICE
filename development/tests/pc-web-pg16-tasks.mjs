import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile,mkdtemp,rm,mkdir,writeFile,realpath} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';import {DatabaseSync} from 'node:sqlite';
import {createDice} from '../services/server.mjs';import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {promisify} from 'node:util';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {createDocumentRepository} from '../services/documents/repository.mjs';
const {Pool}=createRequire(import.meta.url)('pg'),run=promisify(execFile);
await withIsolatedPcWebDatabase('/Users/automation/.colima/doul-ci/docker.sock',async({pool:isolatedPool,openPool,container,database:fixtureDb,docker})=>{
const password=isolatedPool.options.password;
const checks=[];function pass(s){checks.push(s);console.log('PASS '+s)}
let started=false,pool,runtimePool,seed,svc,dir;
const now=new Date('2026-12-06T03:00:00Z'),later=h=>new Date(+now+h*3600000).toISOString();
const rejects=(p,status)=>assert.rejects(p,{status});
const a='fixture-admin',b='fixture-worker',c='fixture-colleague',d='fixture-outsider';
const general='00000000-0000-4000-8000-000000000001';
try{
 pool=isolatedPool;
 for(const f of ['compatibility-schema-v15.sql','core-schema-v16.sql','workspace-schema-v17.sql','stream-notify-v18.sql'])await pool.query(await readFile(new URL('../infra/postgres/'+f,import.meta.url),'utf8'));
 const provider=async input=>{
  assert.deepEqual(input.own,[]);return {drafts:[{title:'Synthetic AI proposal',task_type:'action',category:general,due:'2026-12-07T15:00'}],operations:[]}
 };
 let service=createPostgresTasks(pool,{clock:()=>now,draftProvider:provider});
 assert.equal(await service.ready(),false);
 for(const [id,name,role] of [[a,'Fixture admin','super_admin'],[b,'Fixture worker','member'],[c,'Fixture colleague','member'],[d,'Fixture outsider','member']]){
  await pool.query('INSERT INTO public.users(id,name) VALUES($1,$2)',[id,name]);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])
 }
 await pool.query(await readFile(new URL('../infra/postgres/tasks-schema-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/tasks-schema-v2.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/tasks-schema-v3.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/tasks-schema-v4.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/tasks-description-v1.sql',import.meta.url),'utf8'));
 const runtimePassword=randomBytes(24).toString('hex');
 await pool.query("CREATE ROLE dice_runtime LOGIN PASSWORD '"+runtimePassword+"'");
 await pool.query("GRANT USAGE ON SCHEMA public TO dice_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO dice_runtime; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_runtime");
 await pool.query(await readFile(new URL('../infra/postgres/tasks-runtime-grants.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/projects-links-schema-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/project-registration-requests-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/ai-schema-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/documents-schema-v1.sql',import.meta.url),'utf8'));
 runtimePool=openPool('dice_runtime',runtimePassword);runtimePool.on('error',()=>{});
 service=createPostgresTasks(runtimePool,{clock:()=>now,draftProvider:provider,projectLinks:true});
 assert.equal((await runtimePool.query('SELECT current_user AS u')).rows[0].u,'dice_runtime');
 await assert.rejects(runtimePool.query('UPDATE dice_tasks.schema_version SET version=99'),{code:'42501'});
 await assert.rejects(runtimePool.query('DELETE FROM dice_tasks.events'),{code:'42501'});
 pass('restricted native Tasks runtime role, immutable audit and schema privileges');
 const {checkAiBudget}=await import('./ai-budget-pg-check.mjs');await checkAiBudget({pool,runtimePool,now,pass});

 assert.equal(await service.ready(),true);
 const {rows:[count]}=await pool.query('SELECT count(*)::int n FROM dice_tasks.items');assert.equal(count.n,0);
 assert.equal((await service.catalog(b)).me.id,b);await rejects(service.catalog('unknown'),403);pass('additive schema, empty task data, native DICE account authority');
 await rejects(service.createProject(b,{code:'X',name:'X',members:[]}),403);
 const p=await service.createProject(a,{code:'SYN-1',name:'Synthetic project',members:[b,c]});
 assert.ok((await service.catalog(b)).categories.some(x=>x.id===p.category_id));
 assert.ok(!(await service.catalog(d)).categories.some(x=>x.id===p.category_id));pass('project administration and member scope');
 const {checkTaskBadgeCounts}=await import('./task-badge-pg-check.mjs');await checkTaskBadgeCounts({pool,actor:a,member:b,other:d,project:p.project_id,category:p.category_id,general,now,pass});
 const mk=(overrides={})=>({title:'Synthetic task',category:general,task_type:'action',preset:'2',create_request_id:randomUUID(),...overrides});
 const input=mk({title:'Private project task',category:p.category_id});
 const first=await service.command(b,'create',input),id=first.created_task_id;
 assert.equal((await service.command(b,'create',input)).created_task_id,id);
 await rejects(service.command(b,'create',{...input,title:'Changed'}),409);
 await rejects(service.command(d,'create',mk({category:p.category_id})),403);
 assert.ok(!(await service.list(a)).rows.some(x=>x.id===id));await rejects(service.detail(a,id),404);
 assert.ok(!(await service.list(c)).rows.some(x=>x.id===id));pass('private task, admin privacy, create idempotency and altered replay rejection');
 const shared=await service.command(b,'create',mk({title:'Shared project task',category:p.category_id,visibility:'project'}));
 const summary=(await service.list(c)).rows.find(x=>x.id===shared.created_task_id);assert.equal(summary.summary_only,true);assert.equal(summary.revision,undefined);
 await rejects(service.detail(c,shared.created_task_id),404);assert.ok(!(await service.list(d)).rows.some(x=>x.id===shared.created_task_id));pass('project summary is scoped; no full record access');
 const retry=mk({title:'Concurrent retries'});const same=await Promise.all([service.command(b,'create',retry),service.command(b,'create',retry)]);assert.equal(same[0].created_task_id,same[1].created_task_id);pass('concurrent create retries converge');
 const cmd=(operation,data)=>service.command(b,operation,{id,...data});
 await cmd('edit_task',{expected_revision:1,title:'Edited task',category:p.category_id});
 const results=await Promise.allSettled([cmd('priority_set',{expected_revision:2,priority:'high'}),cmd('plan_set',{expected_revision:2,planned_on:'2026-12-07'})]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.status,409);
 let info=await service.detail(b,id),revision=info.task.revision;
 await cmd('plan_set',{expected_revision:revision,planned_on:'2026-12-07'});info=await service.detail(b,id);assert.equal(info.task.planned_on,'2026-12-07');pass('optimistic concurrency and local planned dates');
 await cmd('extend',{expected_revision:info.task.revision,preset:'custom',custom:'2026-12-06T18:30',note:'Synthetic schedule change'});
 info=await service.detail(b,id);assert.equal(info.task.due,'2026-12-06T11:30:00.000Z');assert.equal(info.deadlines.length,2);
 await cmd('hold',{expected_revision:info.task.revision,reason:'Synthetic hold'});info=await service.detail(b,id);assert.equal(info.task.status,'hold');
 await cmd('resume',{expected_revision:info.task.revision});info=await service.detail(b,id);pass('deadline changes, Vietnam local time and hold/resume');
 await cmd('subtask_add',{expected_revision:info.task.revision,title:'Synthetic subtask'});info=await service.detail(b,id);
 await cmd('subtask_check',{expected_revision:info.task.revision,subtask_id:info.subtasks[0].id,checked:true});info=await service.detail(b,id);assert.equal(info.subtasks[0].done,true);
 const reply={id,request_id:randomUUID(),text:'Synthetic comment'};
 await service.command(b,'reply_add',reply);await service.command(b,'reply_add',reply);
 await rejects(service.command(b,'reply_add',{...reply,text:'Changed'}),409);
 info=await service.detail(b,id);assert.equal(info.comments.length,1);assert.equal(info.events.find(x=>x.kind==='reply_add').details.comment_id,info.comments[0].id);assert.equal(info.events.find(x=>x.kind==='subtask_add').details.subtask.initial.title,'Synthetic subtask');assert.equal(info.events.find(x=>x.kind==='subtask_check').details.subtask.before.done,false);assert.equal(info.events.find(x=>x.kind==='subtask_check').details.subtask.after.done,true);pass('subtasks and idempotent replies with child provenance');
 await cmd('done',{expected_revision:info.task.revision});info=await service.detail(b,id);assert.equal(info.task.status,'done');
 await cmd('reopen',{expected_revision:info.task.revision});info=await service.detail(b,id);assert.equal(info.task.status,'active');assert.equal(info.task.completed_at,null);
 const createdEvent=info.events.find(e=>e.kind==='created'),editedEvent=info.events.find(e=>e.kind==='edit_task'),extendedEvent=info.events.find(e=>e.kind==='extend');
 assert.equal(createdEvent.details.history_version,1);assert.equal(createdEvent.details.initial.title,'Private project task');
 assert.deepEqual(editedEvent.details.changes.title,{before:'Private project task',after:'Edited task'});
 assert.equal(extendedEvent.details.changes.due_at.after,'2026-12-06T11:30:00.000Z');
 assert.equal(info.events.find(e=>e.kind==='done').details.changes.status.after,'done');
 assert.equal(info.events.find(e=>e.kind==='reopen').details.changes.status.after,'active');
 assert.ok(info.events.every(e=>typeof e.event_id==='string'&&e.details.history_version===1));
 assert.equal(info.history_integrity.complete,true);assert.equal(info.history_integrity.revision,info.task.revision);
 assert.equal(new Set(info.events.map(e=>e.event_id)).size,info.events.length);
 pass('Level 1 initial state and append-only before/after audit with stable event IDs');
 assert.ok(info.events.some(e=>e.kind==='done'));await assert.rejects(pool.query('DELETE FROM dice_tasks.events WHERE item_id=$1',[id]),{code:'23514'});pass('completion/reopen and append-only history');
 await pool.query("INSERT INTO public.rooms(id,name,kind,created_by) VALUES('fixture-room','Synthetic source room','group',$1)",[a]);
 await pool.query("INSERT INTO public.members(room_id,user_id) VALUES('fixture-room',$1),('fixture-room',$2)",[a,b]);
 await pool.query("INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES('fixture-message','fixture-room',$1,$2,'Synthetic message',$3)",[a,randomUUID(),now.toISOString()]);
 const fileBytes=Buffer.from('Synthetic drawing revision');
 const fileHash=createHash('sha256').update(fileBytes).digest('hex'),fileMeta={part:0,filename:'fixture-drawing.txt',mime:'text/plain',size:fileBytes.length,sha256:fileHash};
 await pool.query("INSERT INTO public.message_attachments(message_id,filename,mime,size,sha256,content) VALUES('fixture-message',$1,$2,$3,$4,$5)",[fileMeta.filename,fileMeta.mime,fileMeta.size,fileHash,fileBytes]);
 await pool.query("INSERT INTO public.attachment_inventory(message_id,expected_json,provenance) VALUES('fixture-message',$1,'captured')",[JSON.stringify([fileMeta])]);
 const source=[{roomId:'fixture-room',messageId:'fixture-message',revision:0}];
 const assigned=mk({title:'Synthetic assignment',category:p.category_id,task_type:'followup',assign_employee:b,requested_due:later(3)});
 await rejects(service.command(b,'create',{...assigned,assign_employee:a}),403);
 await rejects(service.command(a,'create',{...assigned,assign_employee:c},source),403);
 await rejects(service.command(a,'create',{...assigned,create_request_id:randomUUID()},[{...source[0],revision:1}]),409);
 const made=await service.command(a,'create',assigned,source);const aid=made.created_task_id;
 const checkId=made.requester_check_id;assert.ok(checkId&&checkId!==aid);
 assert.equal((await service.command(a,'create',assigned,source)).requester_check_id,checkId);
 let requesterCheck=await service.detail(a,checkId);assert.equal(requesterCheck.task.task_type,'followup');assert.equal(requesterCheck.task.due,later(2));assert.equal(requesterCheck.requester_check.action_item_id,aid);
 await rejects(service.detail(b,checkId),404);
 await service.command(a,'recheck',{id:checkId,expected_revision:1,preset:'4',outcome:'waiting'});
 requesterCheck=await service.detail(a,checkId);assert.equal(requesterCheck.task.due,later(4));assert.equal((await service.detail(b,aid)).task.due,later(3));

 const before=await service.detail(b,aid);assert.equal(before.assignment.state,'pending');assert.equal(before.sources[0].revision,0);assert.equal(before.task.user,b);
 assert.equal(before.source_files.length,1);assert.equal(before.source_files[0].sha256,fileHash);assert.equal(before.source_files[0].message_revision,0);
 await assert.rejects(pool.query('UPDATE dice_tasks.source_files SET filename=$2 WHERE item_id=$1',[aid,'other.txt']),{code:'23514'});
 await pool.query("UPDATE public.message_attachments SET sha256=$1 WHERE message_id='fixture-message'",['a'.repeat(64)]);
 assert.deepEqual((await service.detail(b,aid)).source_files,[]);
 await pool.query("UPDATE public.message_attachments SET sha256=$1 WHERE message_id='fixture-message'",[fileHash]);
 assert.equal((await service.detail(b,aid)).source_files[0].sha256,fileHash);
 pass('Level 1 immutable attachment version provenance; stale hash is not exposed');

 await rejects(service.command(b,'done',{id:aid,expected_revision:before.task.revision}),409);
 await rejects(service.command(a,'assignment_accept',{assignment_id:before.assignment.id,assignment_revision:1}),403);
 await service.command(b,'assignment_accept',{assignment_id:before.assignment.id,assignment_revision:1});
 const proposal=await service.command(b,'assignment_propose',{assignment_id:before.assignment.id,assignment_revision:2,due:later(6),note:'Synthetic negotiation'});
 await rejects(service.command(b,'assignment_decide',{assignment_id:before.assignment.id,assignment_revision:3,approve:true}),403);
 await service.command(a,'assignment_decide',{assignment_id:before.assignment.id,assignment_revision:3,approve:true});
 const committed=await service.detail(b,aid);assert.equal(committed.assignment.state,'accepted');assert.equal(committed.assignment.requested_due,later(3));assert.equal(committed.assignment.committed_due,later(6));assert.equal(committed.task.due,later(6));
 const acceptedHistory=committed.events.find(e=>e.kind==='assignment_accept').details.assignment.changes;
 assert.deepEqual(acceptedHistory.state,{before:'pending',after:'accepted'});
 const agreedHistory=committed.events.find(e=>e.kind==='assignment_decide').details.assignment.changes;
 assert.equal(agreedHistory.committed_due.after,later(6));
 assert.equal(committed.events.find(e=>e.kind==='created').details.assignment.initial.requester_id,a);
 await service.command(b,'done',{id:aid,expected_revision:committed.task.revision});assert.equal((await service.detail(a,aid)).task.status,'done');pass('assignment acceptance, negotiation, authority checks, completion');
 const assignedView=await service.view(a,new URLSearchParams('scope=assigned-by'));
 assert.ok(assignedView.tasks.some(x=>x.id===checkId&&x.requester_check===true&&x.linked_action_id===aid));
 assert.ok(!assignedView.tasks.some(x=>x.id===aid));
 requesterCheck=await service.detail(a,checkId);assert.equal(requesterCheck.task.status,'active');assert.equal(requesterCheck.requester_check.action_status,'done');assert.equal(requesterCheck.task.due,later(4));
 await service.command(a,'done',{id:checkId,expected_revision:requesterCheck.task.revision});
 assert.equal((await service.detail(a,checkId)).task.status,'done');pass('independent requester check deadline, access and completion');
 const cancelled=await service.command(a,'create',mk({title:'Fixture cancel request',task_type:'followup',assign_employee:b,requested_due:later(5)}));
 const cancelledInfo=await service.detail(b,cancelled.created_task_id);
 await rejects(service.command(b,'assignment_cancel',{assignment_id:cancelledInfo.assignment.id,assignment_revision:1,note:'Not authorized'}),403);
 await service.command(a,'assignment_cancel',{assignment_id:cancelledInfo.assignment.id,assignment_revision:1,note:'Fixture withdrawal'});
 const cancelledAfter=await service.detail(b,cancelled.created_task_id);assert.equal(cancelledAfter.assignment.state,'cancelled');assert.equal(cancelledAfter.task.status,'hold');
 await rejects(service.command(b,'resume',{id:cancelled.created_task_id,expected_revision:cancelledAfter.task.revision}),409);
 assert.equal((await service.detail(a,cancelled.requester_check_id)).task.status,'active');
 pass('assignment withdrawal is terminal for execution; tracking remains explicit');
 // Reassignment of a new request must not alter its original accountable ID,
 // expose previous comments to the replacement, or claim prior acceptance.
 const moving=await service.command(a,'create',mk({title:'Fixture reassign request',category:p.category_id,task_type:'followup',assign_employee:b,requested_due:later(5)}),source);
 const movingInfo=await service.detail(b,moving.created_task_id);
 const move={assignment_id:movingInfo.assignment.id,assignment_revision:1,assignee:c,request_id:randomUUID(),requested_due:later(7),check_due:later(4),note:'Fixture responsibility change'};
 await rejects(service.command(b,'assignment_reassign',move),403);
 await rejects(service.command(a,'assignment_reassign',move),403);
 assert.equal((await service.detail(b,moving.created_task_id)).assignment.state,'pending');
 await pool.query("INSERT INTO public.members(room_id,user_id) VALUES('fixture-room',$1)",[c]);
 const moved=await service.command(a,'assignment_reassign',move);
 assert.notEqual(moved.created_task_id,moving.created_task_id);assert.notEqual(moved.requester_check_id,moving.requester_check_id);
 assert.equal((await service.command(a,'assignment_reassign',move)).created_task_id,moved.created_task_id);
 await rejects(service.command(a,'assignment_reassign',{...move,note:'Changed'}),409);
 await rejects(service.command(a,'assignment_reassign',{...move,request_id:randomUUID()}),409);
 const prior=await service.detail(b,moving.created_task_id),replacement=await service.detail(c,moved.created_task_id);
 assert.equal(prior.assignment.state,'cancelled');assert.equal(prior.task.user,b);assert.equal(prior.task.status,'hold');
 assert.equal(replacement.assignment.state,'pending');assert.equal(replacement.task.user,c);assert.equal(replacement.task.due,later(7));assert.equal(replacement.source_files[0].sha256,fileHash);
 assert.equal((await service.detail(a,moving.requester_check_id)).task.status,'hold');
 assert.equal((await service.detail(a,moved.requester_check_id)).task.due,later(4));
 assert.equal(prior.events.find(e=>e.kind==='assignment_reassigned').details.replacement_item_id,moved.created_task_id);
 assert.equal(replacement.events.find(e=>e.kind==='assignment_replacement_created').details.previous_item_id,moving.created_task_id);
 assert.equal(prior.history_integrity.complete,true);assert.equal(replacement.history_integrity.complete,true);
 await rejects(service.detail(b,moved.created_task_id),404);
 pass('atomic reassignment, pinned source ACL, idempotency, old execution and independent tracking history');


 await pool.query("DELETE FROM public.members WHERE room_id='fixture-room' AND user_id=$1",[b]);const restricted=await service.detail(b,aid);assert.deepEqual(restricted.sources,[]);assert.deepEqual(restricted.source_files,[]);assert.equal(restricted.task.source_restricted,true);assert.deepEqual(restricted.comments,[]);assert.deepEqual(restricted.events,[]);
 assert.equal((await service.detail(a,aid)).sources.length,1);
 const hiddenSearch=await service.view(b,new URLSearchParams('scope=completed&q=Synthetic%20assignment'));
 assert.ok(!hiddenSearch.archive.rows.some(x=>x.id===aid));assert.equal(hiddenSearch.archive.total,0);
 pass('source access rechecked after membership removal');
 await service.setProjectMembership(a,{project_id:p.project_id,user_id:b,enabled:false,expected_revision:1});
 await rejects(service.detail(b,id),403);assert.ok(!(await service.list(b)).rows.some(x=>x.id===id));
 await pool.query('UPDATE public.employee_profiles SET enabled=0 WHERE user_id=$1',[c]);await rejects(service.list(c),403);pass('project and account revocation');
 const stream=(await pool.query('SELECT revision FROM public.dice_core_stream WHERE user_id=$1',[b])).rows[0];assert.ok(Number(stream.revision)>1);
 const reopened=createPostgresTasks(runtimePool,{clock:()=>now});assert.equal((await reopened.detail(a,aid)).task.status,'done');pass('durable DICE stream and repository restart persistence');
 // Exercise the actual password-authenticated DICE server in the same disposable PG fixture.
 dir=await mkdtemp(join(tmpdir(),'dice-native-task-api-'));const database=join(dir,'identity.sqlite'),pw=randomBytes(24).toString('hex');
 seed=createDice({database,mode:'pilot'});await seed.provisionBatch([a,b,c,d].map(id=>({id,name:id,password:pw})));await seed.start();await seed.close();seed=null;
 const db=new DatabaseSync(database);db.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run();db.close();
 const core=createPostgresMessages(runtimePool);
 let phase2Fixture=null;
 if(process.env.DICE_PHASE2_HOST_FIXTURE==='1'){
  const {setupPhase2HostFixture}=await import('./phase2-existing-host-fixture.mjs');
  phase2Fixture=await setupPhase2HostFixture({pool,runtimePool,owner:a,recipient:b});
  service=createPostgresTasks(runtimePool,{clock:()=>now,draftProvider:provider,projectLinks:true,projectAdapters:phase2Fixture.projectAdapters});
 }

 let projectExecution=null;if(phase2Fixture){for(let v=1;v<=8;v++)await pool.query(await readFile(new URL('../infra/postgres/project-execution-schema-v'+v+'.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-setup-receipts-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-management-schema-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-master-data-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-fee-allocations-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-phase-team-plan-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-hourly-drafts-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-intake-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-work-activity-v1.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-work-classification-v2.sql',import.meta.url),'utf8'));await pool.query(await readFile(new URL('../infra/postgres/project-execution-workflow-v1.sql',import.meta.url),'utf8'));
 const {createMasterData}=await import('../services/project-execution/master-data.mjs'),master=createMasterData(runtimePool),fixtureRole=randomUUID();
 await master.saveRole(a,fixtureRole,{expected_revision:0,value:{code:'FIXTURE-TEAM-PLAN',display_name:'Fixture plan architect',active:true,reason:'Synthetic team fee test'}},randomUUID());
 await master.saveRate(a,fixtureRole,{effective_from:'2025-01-01',currency:'VND',scale:0,billing_minor:'600000',reason:'Synthetic team fee test'},randomUUID());
 await master.assignRole(a,{person_id:b,effective_from:'2025-01-01',role_id:fixtureRole,reason:'Synthetic team fee test'},randomUUID());
 await pool.query("INSERT INTO public.departments(id,name,parent_id) VALUES('fixture-design-parent','Fixture design',NULL),('fixture-design-child','Fixture architecture','fixture-design-parent')");
 await pool.query("UPDATE public.employee_profiles SET department_id='fixture-design-child' WHERE user_id=$1",[b]);
 const {createProjectExecutionHost}=await import('../services/project-execution/host.mjs');projectExecution=createProjectExecutionHost(runtimePool,{financeMode:'internal_records',workforceMode:'self_declared',managementMode:'internal_review',masterMode:'internal_review',intakeMode:'internal_review'});assert.equal(await projectExecution.ready(),true);await assert.rejects(runtimePool.query('UPDATE dice_project_execution.schema_version SET version=8'),{code:'42501'});}
 const documents=createDocumentRepository(runtimePool);
 const legacyMigrationFixture=process.env.DICE_STANDARD_WEB_CACHE_FIXTURE==='3';
 const configuredCacheFixture=process.env.DICE_STANDARD_WEB_CACHE_FIXTURE==='2'||legacyMigrationFixture;
 let legacyServer,legacyArtifact;
 const standardCacheFixture=process.env.DICE_STANDARD_WEB_CACHE_FIXTURE==='1'||configuredCacheFixture;
 if(standardCacheFixture)assert.ok(phase2Fixture&&projectExecution&&process.env.DICE_CHROME_PATH,'Standard cache test needs the isolated Phase 2 browser fixture');
 let cacheOptions=standardCacheFixture?{standardWebCache:'postgres-fixture',standardWebGeneration:7}:{};
 if(configuredCacheFixture){
  const {loadDesktopUiRoutes}=await import('../services/desktop-ui-routes.mjs');
  const {createWebUiRelease}=await import('../services/web-ui-cache.mjs');
  const artifact=createWebUiRelease(loadDesktopUiRoutes());
  const artifactDirectory=join(await realpath(dir),'web-release-artifacts');
  await mkdir(artifactDirectory,{mode:0o700});
  await writeFile(join(artifactDirectory,artifact.build+'.json'),JSON.stringify(artifact),{flag:'wx',mode:0o600});
  const retainedBuilds=[];
  if(legacyMigrationFixture){
   const stage=await realpath(process.env.DICE_LEGACY_TEST_SOURCE||'');
   assert.ok(stage.includes('/.packaging-research/')&&stage.endsWith('/legacy-runtime-stage/development'),'Require an isolated source-only legacy snapshot');
   const {pathToFileURL}=await import('node:url');
   legacyServer=(await import(pathToFileURL(join(stage,'services/server.mjs')).href)).createDice;
   legacyArtifact=createWebUiRelease(loadDesktopUiRoutes(stage));
   assert.notEqual(artifact.build,legacyArtifact.build);
   await writeFile(join(artifactDirectory,legacyArtifact.build+'.json'),JSON.stringify(legacyArtifact),{flag:'wx',mode:0o600});
   retainedBuilds.push(legacyArtifact.build);
  }
  cacheOptions={standardWebCache:'configured-release',standardWebRelease:{schema:1,generation:7,activeBuild:artifact.build,artifactDirectory,retainedBuilds,...(legacyArtifact?{legacyBuild:legacyArtifact.build}:{})}};
 }
 const pilotOptions={database,mode:'pilot',uiVersion:'v024',...cacheOptions,mobilePreview:process.env.DICE_ANDROID_PREVIEW==='1'?'postgres-fixture':false,postgresCore:core,postgresWebFixture:true,postgresPasswordIdentity:true,postgresDomainAdmin:true,nativeTasks:service,documentService:documents,projectExecution,...(phase2Fixture?{phase2:phase2Fixture.phase2}:{})};
 if(legacyMigrationFixture){
  const {standardWebCache,standardWebRelease,...legacyOptions}=pilotOptions;
  svc=legacyServer(legacyOptions);
 }else svc=createDice(pilotOptions);
 const base=await svc.start();
 if(standardCacheFixture){
  const {checkStandardCachePilotBrowser}=await import('./standard-cache-pilot-browser.mjs');
  const {withCacheRollingOrigin}=await import('./standard-cache-rolling-origin.mjs');
  const second=createDice({...pilotOptions,postgresCore:createPostgresMessages(runtimePool),
   nativeTasks:createPostgresTasks(runtimePool,{clock:()=>now,draftProvider:provider,projectLinks:true,projectAdapters:phase2Fixture.projectAdapters}),
   ...(configuredCacheFixture?{standardWebRelease:{...cacheOptions.standardWebRelease,generation:8}}:{standardWebGeneration:8})});
  try{
   const next=await second.start();
   await withCacheRollingOrigin(base,next,async({origin,advanceGeneration})=>{
    const options={base:origin,actor:b,credential:pw,phase2Fixture,advanceGeneration};
    if(legacyMigrationFixture){
     const {checkLegacyCacheMigrationBrowser}=await import('./standard-cache-legacy-browser.mjs');
     return checkLegacyCacheMigrationBrowser({...options,legacyArtifact,activeBuild:cacheOptions.standardWebRelease.activeBuild});
    }
    return checkStandardCachePilotBrowser(options);
   });
  }finally{await second.close()}
  return; // focused cache run; normal integrated regression below is unchanged
 }
 const request=async(path,token,status=200,data)=>{
  const response=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(10000)});
  const result=await response.json();assert.equal(response.status,status,path+' '+JSON.stringify(result.error||''));return result
 };
 const login=async user=>(await request('/api/auth/login',null,200,{user,password:pw})).token;
 const tokenA=await login(a),tokenB=await login(b),tokenD=await login(d);
 if(phase2Fixture){const {checkRegistration}=await import('./lead-project-registration-check.mjs');await checkRegistration({request,pool,runtimePool,member:b,tokenA,tokenB,tokenD,pass});const {checkProjectSetup}=await import('./lead-project-setup-check.mjs');const {projectId:copyProject}=await checkProjectSetup({service,base,request,pool,runtimePool,actor:a,member:b,tokenA,tokenB,tokenD,pass});phase2Fixture.createTeamCopyDestination=async()=>{const res=await fetch(base+'/api/projects/'+copyProject+'/execution/phases',{method:'POST',headers:{Authorization:'Bearer '+tokenA,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({name:'Team copy destination',state:'planned',forecast_start:'2026-12-01',forecast_finish:'2026-12-31'})});assert.equal(res.status,200,await res.text())}}
 assert.equal((await request('/api/info')).tasks_native_api,true);
 assert.equal((await request('/api/info')).documents_v1,true);
 const docProject=await service.createProject(a,{code:'DOC-FIXTURE',name:'Document fixture',members:[b]});
 const {checkDocuments}=await import('./documents-pg-check.mjs');
 const documentProof=await checkDocuments({repo:documents,pool,runtimePool,request,actor:a,member:b,other:d,tokenA,tokenB,tokenD,project:docProject,pass});

 if(phase2Fixture){
  assert.equal((await request('/api/info')).phase2.mail,true);
  assert.equal((await request('/api/info')).project_execution,true);const kp='/api/projects/'+phase2Fixture.projectId+'/execution/';await request(kp+'phases',null,401);await request(kp+'phases',tokenD,403);const kcreate=await fetch(base+kp+'phases',{method:'POST',headers:{Authorization:'Bearer '+tokenA,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({name:'Lead integrated phase'})});assert.equal(kcreate.status,200,await kcreate.text());assert.ok((await request(kp+'phases',tokenB)).items.some(x=>x.name==='Lead integrated phase'));const kdenied=await fetch(base+kp+'phases',{method:'POST',headers:{Authorization:'Bearer '+tokenB,'Content-Type':'application/json','Idempotency-Key':randomUUID()},body:JSON.stringify({name:'Denied member change'})});assert.equal(kdenied.status,403);assert.deepEqual((await request('/api/info')).project_execution_capabilities,{finance_records:true,workforce_declarations:true,management:true,master_data:true,intake:true});pass('LEAD_K canonical project membership, restricted runtime create/read');const {checkV020Policy}=await import('./lead-v020-policy-check.mjs');phase2Fixture.v020Policy=await checkV020Policy({base,pool,project:phase2Fixture.projectId,actor:a,member:b,other:d,tokenA,tokenB,tokenD});
  await request('/api/phase2/v1/mail/accounts',null,401);
  assert.ok((await request('/api/phase2/v1/calendars',tokenB)).calendars.some(x=>x.id===phase2Fixture.calendarId));
  await request('/api/phase2/v1/mail/messages/'+phase2Fixture.sourceId,tokenB,404);
  assert.equal((await request('/api/phase2/v1/mail/chat-cards/'+phase2Fixture.chatMessageId,tokenB)).subject,phase2Fixture.sharedSubject);
  await request('/api/phase2/v1/mail/chat-cards/'+phase2Fixture.botChatId,tokenD,404);
  assert.ok(Array.isArray((await request('/api/projects',tokenB)).projects));
  pass('H01 real DICE HTTP session, scoped mail card and mailbox denial, common project API');
 }

 assert.equal((await request('/api/info')).tasks_sample,undefined);
 await request('/api/tasks/access',null,401);
 await request('/api/dev/login',null,404,{user:a});
 assert.equal((await request('/api/tasks/catalog',tokenB)).me.id,b);
 const posted=await request('/api/tasks/action',tokenB,200,{action:'create',data:mk({title:'HTTP task',owner_id:a,actor_id:a})});
 const actual=await request('/api/tasks/detail?id='+posted.created_task_id,tokenB);assert.equal(actual.task.user,b);
 await request('/api/tasks/detail?id='+posted.created_task_id,tokenA,404);
 await request('/api/tasks/detail?id='+posted.created_task_id,tokenD,404);
 await request('/api/admin/tasks/projects',tokenB,403,{code:'HTTP-1',name:'Not allowed',members:[]});
 const newProject=await request('/api/admin/tasks/projects',tokenA,200,{code:'HTTP-1',name:'HTTP project',members:[b]});
 assert.ok((await request('/api/tasks/catalog',tokenB)).categories.some(x=>x.id===newProject.category_id));
 await request('/api/tasks/action',tokenB,200,{action:'done',data:{id:posted.created_task_id,expected_revision:1}});
 assert.equal((await request('/api/tasks/detail?id='+posted.created_task_id,tokenB)).task.status,'done');
 const v=await request('/api/tasks/view',tokenB);
 assert.equal(v.native,true);assert.equal(v.me.id,b);
 assert.ok(v.archive.rows.some(x=>x.id===posted.created_task_id));
 assert.ok(!(await request('/api/tasks/view',tokenA)).archive.rows.some(x=>x.id===posted.created_task_id));
 const saved=await service.command(b,'create',mk({title:'Native preferences'})),sid=saved.created_task_id;
 await service.command(b,'template_save',{task_id:sid,name:'Fixture template'});
 await service.command(b,'filter_save',{name:'Fixture filter',mode:'today',kind:'all',sort:'due',compact:true,query:''});
 await service.command(b,'favorite_project',{id:newProject.category_id,favorite:true});
 const preferences=await service.view(b,new URLSearchParams());
 assert.ok(preferences.task_templates.some(x=>x.name==='Fixture template'));
 assert.ok(preferences.saved_filters.some(x=>x.name==='Fixture filter'));
 assert.ok(preferences.favorite_projects.includes(newProject.category_id));
 assert.equal((await service.view(a,new URLSearchParams())).task_templates.length,0);
 await rejects(service.command(a,'template_remove',{id:preferences.task_templates[0].id}),404);
 pass('native view and owner-scoped preferences');
 const recurrence={source_id:sid,expected_revision:1,first_due:'2027-01-31T15:30',frequency:'monthly',count:3,mode:'batch'};
 const preview=await service.previewRecurrence(b,recurrence);assert.deepEqual(preview.preview_dates,['2027-01-31T15:30','2027-02-28T15:30','2027-03-31T15:30']);
 const series={...recurrence,series_request_id:randomUUID(),preview_dates:preview.preview_dates};
 await rejects(service.command(b,'recurrence_create',{...series,preview_dates:['2027-01-31T15:30']}),409);
 const madeSeries=await service.command(b,'recurrence_create',series);assert.equal(madeSeries.created_ids.length,3);
 assert.equal((await service.command(b,'recurrence_create',series)).created_task_id,madeSeries.created_task_id);
 const afterSeries=await service.view(b,new URLSearchParams());assert.equal(afterSeries.tasks.filter(x=>x.title==='Native preferences').length,4);
 await rejects(service.previewRecurrence(a,recurrence),404);
 pass('atomic recurrence batch, month-end, preview and replay');
 const rr={source_id:sid,expected_revision:1,mode:'rule',frequency:'weekly',first_due:'2026-12-06T15:00',last_due:'2026-12-13T15:00'};
 const rrPreview=await service.previewRecurrence(b,rr);
 const rrId=randomUUID(),rrData={...rr,rule_id:rrId,preview_dates:rrPreview.preview_dates};
 const firstRule=await service.command(b,'recurrence_rule_save',rrData);assert.equal(firstRule.revision,1);
 assert.equal((await service.command(b,'recurrence_rule_save',rrData)).replayed,true);
 await rejects(service.command(a,'recurrence_rule_save',rrData),404);
 await rejects(service.command(b,'recurrence_rule_save',{...rrData,last_due:'2026-12-20T15:00'}),409);
 let rv=await service.view(b,new URLSearchParams());
 assert.equal(rv.recurrence_rules.find(x=>x.id===rrId).generated,0);
 assert.equal((await service.view(a,new URLSearchParams())).recurrence_rules.length,0);
 const secondWorker=createPostgresTasks(runtimePool,{clock:()=>now});
 const ticks=await Promise.all([service.tickRecurrences(),secondWorker.tickRecurrences()]);
 assert.equal(ticks.reduce((n,r)=>n+r.created,0),1);
 rv=await service.view(b,new URLSearchParams());let rule=rv.recurrence_rules.find(x=>x.id===rrId);
 assert.equal(rule.generated,1);assert.equal(rule.revision,2);
 await rejects(service.command(b,'recurrence_rule_state',{id:rrId,state:'paused',expected_revision:1}),409);
 await service.command(b,'recurrence_rule_state',{id:rrId,state:'paused',expected_revision:2});
 const laterWorker=createPostgresTasks(runtimePool,{clock:()=>new Date('2026-12-13T03:00Z')});
 assert.equal((await laterWorker.tickRecurrences()).created,0);
 await service.command(b,'recurrence_rule_state',{id:rrId,state:'active',expected_revision:3});
 assert.equal((await laterWorker.tickRecurrences()).created,1);
 assert.equal((await laterWorker.tickRecurrences()).created,0);
 rule=(await service.view(b,new URLSearchParams())).recurrence_rules.find(x=>x.id===rrId);
 assert.equal(rule.state,'complete');assert.equal(rule.generated,2);
 pass('persistent recurrence, restart and multi-worker idempotency, pause/resume');


 const prepared=await service.command(b,'delete_prepare',{id:sid,expected_revision:1});
 await service.command(b,'delete_task',{id:sid,expected_revision:1,confirmation:prepared.delete_confirmation,note:'Fixture deletion'});
 const deleted=await service.view(b,new URLSearchParams());
 assert.ok(deleted.deleted_history.rows.some(x=>x.id===sid&&x.delete_reason==='Fixture deletion'));
 assert.ok(!deleted.tasks.some(x=>x.id===sid));
 assert.equal((await service.detail(b,sid)).task.deleted_at!==null,true);
 pass('confirmed deletion and history');
 const adminView=await request('/api/admin/tasks/projects',tokenA);
 assert.ok(adminView.projects.some(x=>x.id===newProject.project_id&&x.members.some(m=>m.user_id===b)));
 assert.ok(!JSON.stringify(adminView).includes('HTTP task'));
 await request('/api/admin/tasks/projects',tokenB,403);
 assert.ok((await request('/api/me',tokenA)).capabilities.includes('tasks_admin'));
 assert.ok(!(await request('/api/me',tokenB)).capabilities.includes('tasks_admin'));
 pass('admin project inventory and private content separation');
 const cat=await request('/api/admin/tasks/categories',tokenA,200,{name:'Fixture technical review',project_id:newProject.project_id});
 await request('/api/admin/tasks/categories',tokenB,403,{name:'Unauthorized',project_id:null});
 await request('/api/admin/tasks/categories',tokenA,409,{name:'FIXTURE TECHNICAL REVIEW',project_id:newProject.project_id});
 assert.ok((await request('/api/tasks/catalog',tokenB)).categories.some(x=>x.id===cat.id));
 assert.ok(!(await request('/api/tasks/catalog',tokenD)).categories.some(x=>x.id===cat.id));
 const categorized=await service.command(b,'create',mk({category:cat.id,title:'Existing categorized task'}));
 await request('/api/admin/tasks/categories',tokenA,200,{id:cat.id,name:'Fixture review revised',enabled:false,expected_revision:1});
 await request('/api/admin/tasks/categories',tokenA,409,{id:cat.id,name:'Stale rename',enabled:true,expected_revision:1});
 await request('/api/admin/tasks/categories',tokenA,409,{id:general,name:'General',enabled:false,expected_revision:1});
 assert.ok(!(await request('/api/tasks/catalog',tokenB)).categories.some(x=>x.id===cat.id));
 await rejects(service.command(b,'create',mk({category:cat.id})),403);
 await service.command(b,'edit_task',{id:categorized.created_task_id,title:'Edited existing categorized task',category:cat.id,expected_revision:1});
 assert.equal((await service.detail(b,categorized.created_task_id)).task.title,'Edited existing categorized task');
 const inv=await request('/api/admin/tasks/projects',tokenA);assert.equal(inv.categories.find(x=>x.id===cat.id).enabled,false);
 assert.ok(!JSON.stringify(inv).includes('Edited existing categorized task'));
 pass('admin category creation, uniqueness, scope, disable without losing existing work');
 const guardSource=await service.command(b,'create',mk({category:newProject.category_id,title:'Fixture revoked recurrence'}));
 const guardRule={source_id:guardSource.created_task_id,expected_revision:1,frequency:'daily',first_due:'2026-12-06T15:00',last_due:'2026-12-07T15:00',mode:'rule'};
 const guardPreview=await service.previewRecurrence(b,guardRule),guardId=randomUUID();
 await service.command(b,'recurrence_rule_save',{...guardRule,rule_id:guardId,preview_dates:guardPreview.preview_dates});
 const projectRev=(await service.adminProjects(a)).projects.find(x=>x.id===newProject.project_id).revision;
 await service.setProjectMembership(a,{project_id:newProject.project_id,user_id:b,enabled:false,expected_revision:projectRev});
 assert.equal((await service.tickRecurrences()).created,0);
 const storedGuard=(await pool.query('SELECT state FROM dice_tasks.recurrence_rules WHERE id=$1',[guardId])).rows[0];
 assert.equal(storedGuard.state,'paused');
 assert.ok(!(await service.view(b,new URLSearchParams())).recurrence_rules.some(x=>x.id===guardId));
 await service.setProjectMembership(a,{project_id:newProject.project_id,user_id:b,enabled:true,expected_revision:projectRev+1});
 pass('recurrence generation pauses when project access is revoked');
 const archiveRev=(await service.adminProjects(a)).projects.find(x=>x.id===newProject.project_id).revision;
 await request('/api/admin/tasks/projects',tokenB,403,{id:newProject.project_id,name:'Unauthorized',archived:true,reason:'Not authorized',expected_revision:archiveRev});
 await request('/api/admin/tasks/projects',tokenA,200,{id:newProject.project_id,name:'Fixture archived project',archived:true,reason:'Fixture archive',expected_revision:archiveRev});
 assert.equal((await service.detail(b,guardSource.created_task_id)).task.project_archived,true);
 await rejects(service.command(b,'create',mk({category:newProject.category_id})),403);
 await rejects(service.command(b,'done',{id:guardSource.created_task_id,expected_revision:1}),403);
 assert.ok(!(await service.catalog(b)).categories.some(x=>x.id===newProject.category_id));
 await request('/api/admin/tasks/projects',tokenA,200,{id:newProject.project_id,name:'HTTP project',archived:false,reason:'Fixture reactivation',expected_revision:archiveRev+1});
 assert.equal((await service.detail(b,guardSource.created_task_id)).task.project_archived,false);
 pass('administrator project archive/reactivation preserves read-only history');
 const scopedRev=(await service.adminProjects(a)).projects.find(x=>x.id===newProject.project_id).revision;
 await request('/api/admin/tasks/membership-role',tokenB,403,{project_id:newProject.project_id,user_id:b,role:'manager',reason:'Unauthorized',expected_revision:scopedRev});
 await request('/api/admin/tasks/membership-role',tokenA,200,{project_id:newProject.project_id,user_id:b,role:'manager',reason:'Fixture delegation',expected_revision:scopedRev});
 assert.ok((await request('/api/me',tokenB)).capabilities.includes('tasks_admin'));
 const scoped=await request('/api/admin/tasks/projects',tokenB);
 assert.equal(scoped.scope,'project');assert.deepEqual(scoped.projects.map(x=>x.id),[newProject.project_id]);assert.ok(!scoped.accounts.some(x=>x.id===d));assert.ok(!scoped.categories.some(x=>x.id===general));
 const managedCat=await request('/api/admin/tasks/categories',tokenB,200,{name:'Scoped category',project_id:newProject.project_id});
 await request('/api/admin/tasks/categories',tokenB,200,{id:managedCat.id,name:'Scoped category renamed',enabled:true,expected_revision:1});
 await request('/api/admin/tasks/categories',tokenB,403,{name:'Unauthorized global',project_id:null});
 await request('/api/admin/tasks/categories',tokenB,403,{name:'Unauthorized other project',project_id:p.project_id});
 await request('/api/admin/tasks/membership',tokenB,403,{project_id:newProject.project_id,user_id:d,enabled:true,expected_revision:scopedRev+1});
 await request('/api/admin/tasks/projects',tokenB,403,{id:newProject.project_id,name:'Unauthorized lifecycle',archived:true,reason:'Unauthorized',expected_revision:scopedRev+1});
 await request('/api/admin/tasks/membership-role',tokenA,200,{project_id:newProject.project_id,user_id:b,role:'member',reason:'Fixture delegation revoked',expected_revision:scopedRev+1});
 await request('/api/admin/tasks/projects',tokenB,403);assert.ok(!(await request('/api/me',tokenB)).capabilities.includes('tasks_admin'));
 pass('explicit project manager category authority, cross-project denial and immediate role revocation');



 const duplicate=await service.command(b,'create',mk({title:'Synthetic AI proposal'}));
 const beforeAnalysis=(await service.view(b,new URLSearchParams())).active_page.total;
 const analyzed=await request('/api/tasks/analyze',tokenB,200,{text:'Synthetic manual note',language:'en'});
 assert.equal(analyzed.drafts[0].requires_confirmation,true);
 assert.ok(analyzed.drafts[0].possible_duplicates.some(x=>x.id===duplicate.created_task_id));
 assert.equal((await service.view(b,new URLSearchParams())).active_page.total,beforeAnalysis);
 const disabledDrafts=createPostgresTasks(runtimePool,{clock:()=>now});assert.equal(disabledDrafts.draftEnabled,false);
 await rejects(disabledDrafts.analyzeDraft(b,{text:'Synthetic note',language:'en'}),404);
 pass('authenticated draft proposal does not register work; provider disabled by default');

 // Independent authorized attachment reference for browser verification.
 await pool.query("INSERT INTO public.members(room_id,user_id) VALUES('fixture-room',$1)",[b]);
 const browserSource=await service.command(b,'create',mk({title:'Fixture browser attachment'}),source);
 // Real DB paging regression: more than a page of authorized records.
 for(let i=0;i<101;i++)await service.command(b,'create',mk({title:'Fixture search batch '+i,preset:'custom',custom:'2026-12-20T15:00'}));
 const lateSearch=await service.command(b,'create',mk({title:'Fixture unique late-page target',preset:'custom',custom:'2026-12-21T15:00'}));
 const found=await service.view(b,new URLSearchParams('scope=all&q=unique%20late-page'));
 assert.equal(found.active_page.total,1);assert.equal(found.tasks[0].id,lateSearch.created_task_id);
 const calendar=await service.view(b,new URLSearchParams('scope=calendar&month=2026-12'));
 assert.equal(calendar.calendar_counts['2026-12-20'],101);
 assert.ok(calendar.active_page.pages>1);assert.equal(calendar.tasks.length,100);
 const dayView=await service.view(b,new URLSearchParams('scope=calendar&month=2026-12&date=2026-12-20&active_page=2'));
 assert.equal(dayView.active_page.total,101);assert.equal(dayView.tasks.length,1);
 const filteredSource=await service.view(b,new URLSearchParams('scope=all&q=unique%20late-page&source_room=fixture-room'));
 assert.ok(filteredSource.source_cards[browserSource.created_task_id]);assert.equal(filteredSource.tasks.length,1);
 assert.deepEqual(found.badge_counts,dayView.badge_counts);assert.deepEqual((await request('/api/tasks/view?scope=all&q=unique%20late-page',tokenB)).badge_counts,found.badge_counts);
 pass('server-side search and calendar across pages, independent authorized source cards');
 const {checkCommonProjects}=await import('./common-projects-pg-check.mjs');
 await checkCommonProjects({pool,service,actor:a,member:b,other:d,now,pass,phase2Adapters:!!phase2Fixture});
 const commonList=await request('/api/projects',tokenB);
 assert.equal(commonList.contract_version,1);
 const projectId=commonList.projects.find(x=>x.code==='COMMON-PROJ-FIXTURE').id;
 const commonAdmin=await request('/api/admin/projects',tokenA),legacyAdmin=await request('/api/admin/tasks/projects',tokenA);
 assert.deepEqual(commonAdmin,legacyAdmin);
 assert.ok((await request('/api/me',tokenA)).capabilities.includes('projects_admin'));
 await request('/api/projects/'+projectId+'/overview',tokenD,403);
 await request('/api/projects/'+projectId+'/overview',null,401);
 assert.equal((await request('/api/projects/'+projectId+'/overview',tokenB)).project.id,projectId);
 pass('authenticated common project API and old/new admin alias identity');


 if(process.env.DICE_ANDROID_ROUND5==='1'&&phase2Fixture){phase2Fixture.round5Categories=[];for(const suffix of ['A','B']){const data={name:'Round5 fixture category '+suffix,project_id:phase2Fixture.projectId};const category=await service.createCategory(a,data);phase2Fixture.round5Categories.push({...category,...data})}}
 if(process.env.DICE_ANDROID_PREVIEW==='1'){const {checkMobileHost}=await import('./android-mobile-host-check.mjs');await checkMobileHost({base,actor:b,credential:pw,phase2Fixture});}
 if(process.env.DICE_CHROME_PATH){
  const {checkNativeTaskBrowser}=await import('./browser-native-tasks-check.mjs');
  await checkNativeTaskBrowser({base,actor:b,credential:pw,adminActor:a,adminCredential:pw,phase2Fixture});
 }
 if(process.env.DICE_TEST_PERSONAL_ORDER==='1'){
  const rankList='/api/tasks/view?scope=all&sort=custom&order_view=list';
  const rankBoard=rankList.replace('order_view=list','order_view=board');
  const saveRank='/api/tasks/personal-order';
  assert.equal((await request(rankList,tokenB)).active_page.order_revision,null);
  await pool.query(await readFile(new URL('../infra/postgres/task-personal-order-v1.sql',import.meta.url),'utf8'));
  const snapshot=await request(rankList,tokenB),{custom_order:before,order_revision:revision}=snapshot.active_page;
  assert.equal(revision,0);
  const candidates=snapshot.tasks.filter(task=>task.status==='active'&&!task.project_archived&&!task.source_restricted&&
   !snapshot.assignments[task.id]&&+new Date(task.due)>+now);
  assert.ok(candidates.length>=3);
  const [first,middle,last]=candidates;
  const move={id:last.id,target:first.id,after:false,presentation:'list',revision};
  await request(saveRank,null,401,move);
  await request(saveRank,tokenD,409,move);
  await request(saveRank,tokenB,400,{...move,actor:d});
  const concurrent=await Promise.all([
   request(saveRank,tokenB,200,move).then(()=>200).catch(error=>{if(error.actual===409)return 409;throw error}),
   request(saveRank,tokenB,200,{...move,id:middle.id}).then(()=>200).catch(error=>{if(error.actual===409)return 409;throw error})
  ]);
  assert.deepEqual(concurrent.sort(),[200,409]);
  const fresh=await login(b);
  const after=await request(rankList,fresh);
  assert.equal(after.active_page.order_revision,1);
  assert.equal((await request(rankList,tokenB)).tasks[0].id,after.tasks[0].id);
  assert.ok(after.active_page.custom_order.indexOf(last.id)<before.indexOf(last.id)||
   after.active_page.custom_order.indexOf(middle.id)<before.indexOf(middle.id));
  assert.deepEqual((await request(rankBoard,fresh)).active_page.custom_order,before);
  await request(saveRank,fresh,200,{...move,presentation:'board'});
  assert.deepEqual((await request(rankList,fresh)).active_page.custom_order,after.active_page.custom_order);
  assert.equal((await request(rankList,tokenD)).active_page.order_revision,0);
  assert.equal((await service.detail(b,last.id)).task.revision,last.revision);
  await assert.rejects(runtimePool.query('DELETE FROM dice_tasks.personal_order'),{code:'42501'});
  // Roll back the additive table inside this disposable synthetic database.
  await pool.query('DROP TABLE dice_tasks.personal_order');
  const rolledBack=await request(rankList,fresh);
  assert.equal(rolledBack.active_page.order_revision,null);
  assert.deepEqual(rolledBack.active_page.custom_order,before);
  pass('PC PERSONAL ORDER authenticated isolated rank, concurrent revisions, separate board, and rollback');
 }
 await request('/api/auth/logout',tokenB,200,{});
 await request('/api/tasks/items',tokenB,401);
 pass('authenticated DICE HTTP API, actor spoofing denied, admin boundary, logout revocation');
 // Rehearse an actual database restore in the disposable test container only.
 const archiveName='/tmp/native-tasks-restore.pgdump',restoredName='dice_tasks_restore_fixture';
 assert.match(container,/^[a-f0-9]{64}$/);
 await docker(['exec',container,'pg_dump','-U','postgres','-d',fixtureDb,'-Fc','--no-owner','--no-privileges','-f',archiveName]);
 await docker(['exec',container,'createdb','-U','postgres',restoredName]);
 await docker(['exec',container,'pg_restore','-U','postgres','-d',restoredName,'--no-owner','--no-privileges','--exit-on-error',archiveName]);
 const restored=openPool('postgres',password,restoredName);
 try{
  const tables=['schema_version','projects','project_members','categories','items','assignments','requester_checks','deadline_events','subtasks','comments','message_links','source_files','events','command_receipts','admin_events','templates','saved_filters','favorites','delete_confirmations','recurrence_rules','recurrence_slots'];
  for(const t of tables){
   const sql='SELECT count(*)::int AS n,md5(COALESCE(string_agg(to_jsonb(t)::text,E\'\\n\' ORDER BY to_jsonb(t)::text),\'\')) AS digest FROM dice_tasks.'+t+' t';
   assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows,t)
  }
  for(const t of ['schema_version','call_budget','daily_usage']){
   const sql="SELECT count(*)::int AS n,md5(COALESCE(string_agg(to_jsonb(t)::text,'|' ORDER BY to_jsonb(t)::text),'')) AS digest FROM dice_ai."+t+" t";
   assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows,t)
  }
  for(const t of ['schema_version','messenger_links','link_events']){
   const sql="SELECT count(*)::int AS n,md5(COALESCE(string_agg(to_jsonb(t)::text,'|' ORDER BY to_jsonb(t)::text),'')) AS digest FROM dice_projects."+t+" t";
   assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows,t)
  }
  for(const t of ['schema_version','documents','versions']){
   const sql="SELECT count(*)::int AS n,md5(COALESCE(string_agg(to_jsonb(t)::text,'|' ORDER BY to_jsonb(t)::text),'')) AS digest FROM dice_documents."+t+" t";
   assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows,t)
  }
  if(phase2Fixture){
   for(const t of ['schema_version','phases','work_records','work_versions','workforce_day_versions','management_versions','project_intake_versions','phase_team_plan_versions','project_party_versions','project_fee_versions','phase_fee_versions','phase_order_versions']){
    const sql="SELECT count(*)::int n,md5(COALESCE(string_agg(to_jsonb(t)::text,'|' ORDER BY to_jsonb(t)::text),'')) digest FROM dice_project_execution."+t+" t";
    assert.deepEqual((await restored.query(sql)).rows,(await pool.query(sql)).rows,t)
   }
   const {createUtilizationReport}=await import('../services/project-execution/utilization.mjs');
   const args=[b,phase2Fixture.projectId,'2026-11',2];const before=await createUtilizationReport(pool).read(...args);
   // The later authenticated Monograph timesheet flow approves an additional
   // 150 minutes. Verify that independent fixture record, then include it only
   // when its date belongs to the report period (the browser uses local today).
   const extra=(await pool.query(`SELECT r.work_date::text AS day,v.minutes,v.state FROM dice_project_execution.work_records r
    JOIN LATERAL (SELECT minutes,state,note FROM dice_project_execution.work_versions WHERE project_id=r.project_id AND record_id=r.id ORDER BY revision DESC LIMIT 1) v ON true
    WHERE r.person_id=$1 AND r.kind='actual' AND v.note='Monograph workflow browser fixture'`,[b])).rows;
   assert.equal(extra.length,process.env.DICE_CHROME_PATH?1:0);if(extra.length){assert.equal(extra[0].state,'approved');assert.equal(extra[0].minutes,150)}
   const expected=1080+(extra[0]&&extra[0].day>='2026-11-01'&&extra[0].day<'2027-01-01'?150:0);
   assert.equal(before.totals.approved_minutes,expected);assert.deepEqual(await createUtilizationReport(restored).read(...args),before);
   console.log('PASS PROJECT_RESTORE exact project, staffing, fee, intake and utilization data digests')
  }
  const restoredDocuments=createDocumentRepository(restored);
  assert.equal((await restoredDocuments.readVersion(documentProof.member,documentProof.id,1)).content_base64,documentProof.original);
  await rejects(restoredDocuments.detail(d,documentProof.id),404);
  const serviceRestored=createPostgresTasks(restored,{clock:()=>now,projectLinks:true});assert.equal(await serviceRestored.ready(),true);
  const restoredCheck=await serviceRestored.detail(a,checkId);assert.equal(restoredCheck.task.status,'done');assert.equal(restoredCheck.requester_check.action_item_id,aid);
  await rejects(serviceRestored.detail(d,checkId),403);
  assert.equal((await serviceRestored.view(b,new URLSearchParams('scope=all&q=unique%20late-page'))).tasks[0].id,lateSearch.created_task_id);
  await assert.rejects(restored.query('UPDATE dice_tasks.events SET kind=$2 WHERE item_id=$1',[checkId,'changed']),{code:'23514'});
 }finally{await restored.end()}
 pass('actual disposable PostgreSQL archive restore, row digests, authority and immutable audit');

 console.log(JSON.stringify({passed:true,checks:checks.length,legacySampleImported:false,domainBridgeCreated:false}));
}finally{if(seed)await seed.close();if(svc)await svc.close();if(runtimePool)await runtimePool.end();if(pool)await pool.end();if(dir)await rm(dir,{recursive:true,force:true})}

},{database:'dice_tasks_fixture'});
