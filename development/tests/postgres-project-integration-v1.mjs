import {createDoulAI} from '../services/ai/runtime.mjs';
import {createCalendarRelatedRecords,calendarRelatedRoute} from '../services/calendar/related-records.mjs';
import {createMailTaskHandoffs,mailTaskHandoffRoute} from '../services/mail/task-handoffs.mjs';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {createApprovedWorkAssessor} from '../services/decision-engine/approved-assessor.mjs';
import {createCommonProjectAssessment} from '../services/decision-engine/common-ai-bridge.mjs';
import {createAiBudget} from '../services/ai/budget.mjs';
import {createDoulDraftProvider} from '../services/decision-engine/draft-provider.mjs';
import {projectDecisionRoute} from '../services/decision-engine/project-decision-routes.mjs';
import {withDecisionBrowser} from './browser-project-decision-fixture.mjs';
import {createProjectWorkProvider} from '../services/decision-engine/project-work-provider.mjs';
import {createProjectDecisionService} from '../services/decision-engine/project-decision-service.mjs';
import {createProjectSourceLoader} from '../services/decision-engine/project-source-adapters.mjs';
import {assertProjectAccess,createProjectRegistry} from '../services/projects/registry.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createPostgresCalendar,loadEvent} from '../services/calendar/postgres-calendar.mjs';
import {createCalendarProjectLinks,calendarProjectRoute} from '../services/calendar/project-links.mjs';
import {createTaskMilestoneProjection,taskMilestoneRoute} from '../services/calendar/task-milestones.mjs';
import {calendarRoute} from '../services/calendar/routes.mjs';
import {withModuleBrowser as withCalendarBrowser} from './browser-calendar-fixture.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {createAttachmentCipher} from '../services/mail/attachment-crypto.mjs';
import {createMailProjectLinks,mailProjectRoute} from '../services/mail/project-links.mjs';
import {createMailCalendarHandoffs,mailCalendarHandoffRoute} from '../services/mail/calendar-handoffs.mjs';
const {Pool}=createRequire(import.meta.url)('pg'),run=promisify(execFile);
const name='dice-project-qa-'+randomBytes(6).toString('hex'),password=randomBytes(24).toString('hex');
const a='fixture-owner',b='fixture-member',outsider='fixture-outsider',admin='fixture-admin',c='fixture-colleague';
const pass=s=>console.log('PASS '+s),rejects=(p,status)=>assert.rejects(p,{status}),op=randomUUID;
let pool,runtimePool,started=false;
try{
 await run('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2','--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_project_fixture','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});started=true;
 const port=(await run('docker',['port',name,'5432/tcp'])).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:'dice_project_fixture',user:'postgres',password,max:8,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,250))}}
 const q=(sql,args=[])=>pool.query(sql,args),one=async(sql,args=[])=>(await q(sql,args)).rows[0];
 const schema=async f=>q(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 const external=async(key,f)=>schema(f);
 for(const f of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1','tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','tasks-description-v1'])await schema(f);
 const runtimePassword=randomBytes(24).toString('hex');
 await q("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+runtimePassword+"'");
 await q('CREATE ROLE dice_calendar_runtime NOLOGIN; CREATE ROLE dice_mail_runtime NOLOGIN');
 await external('common','projects-links-schema-v1');
 for(const m of ['calendar','mail']){await external(m,m+'-schema-v1');await external(m,m+'-project-links-v1')}
 await external('calendar','calendar-recurrence-v1');await external('mail','mail-share-notes-v1');await external('mail','mail-draft-sources-v1');await external('mail','mail-attachments-v1');await external('mail','mail-attachment-encryption-v1');await q('CREATE EXTENSION btree_gist');await external('calendar','calendar-resources-reminders-v1');
 for(const f of ['calendar-recurrence-rule-updates-v1','calendar-resource-admin-v1','calendar-preferences-transfer-v1','calendar-approval-occurrence-v1'])await external('calendar',f);
 for(const f of ['mail-personal-organization-v1','mail-notification-retry-v1','mail-attachment-scan-v1','mail-auto-share-v1','mail-folders-smart-v1','mail-native-card-v1'])await external('mail',f);
 await schema('project-decision-schema-v1');await schema('project-decision-runtime-grants');await schema('project-work-advisories-v1');await schema('project-reviewed-task-handoff-v1');await schema('project-work-assessment-claims-v2');await schema('project-obligation-reviews-v1');await schema('project-obligation-task-handoffs-v1');
 await schema('tasks-runtime-grants');
 await schema('calendar-event-checkin-v1');await schema('phase2-core-card-read-grants-v1');
 await schema('ai-schema-v1');
 // Existing shared runtime capabilities needed for FOR SHARE and stream invalidation.
 // Fixture-only grants; not a change to production role privileges.
 await q('GRANT USAGE ON SCHEMA public TO dice_runtime;GRANT SELECT ON ALL TABLES IN SCHEMA public TO dice_runtime;GRANT UPDATE(enabled) ON public.employee_profiles TO dice_runtime;GRANT UPDATE(id) ON public.rooms,public.users TO dice_runtime;GRANT UPDATE(user_id) ON public.members TO dice_runtime;GRANT UPDATE(epoch) ON public.member_epochs TO dice_runtime;GRANT INSERT,UPDATE ON public.dice_core_stream TO dice_runtime');
 for(const m of ['calendar','mail'])await external(m,m+'-project-links-grants');
 await schema('mail-calendar-handoffs-v1');await schema('mail-task-handoffs-v1');await schema('calendar-related-records-v1');
 runtimePool=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:'dice_project_fixture',user:'dice_runtime',password:runtimePassword,max:5,connectionTimeoutMillis:2000});runtimePool.on('error',()=>{});
 assert.equal((await runtimePool.query('SELECT current_user AS u')).rows[0].u,'dice_runtime');
 for(const [id,role] of [[a,'member'],[b,'member'],[c,'member'],[outsider,'member'],[admin,'super_admin']]){await q('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);await q('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
 const registry=createProjectRegistry(pool);
 const p1=await registry.createProject(admin,{code:'ALPHA-01',name:'Alpha Factory',members:[a,b,c]});
 const p2=await registry.createProject(admin,{code:'BETA-02',name:'Beta Tower',members:[a,b]});
 const p3=await registry.createProject(admin,{code:'GAMMA-03',name:'Hidden Project',members:[outsider]});
 const P=p1.project_id,Q=p2.project_id,R=p3.project_id;
 const fixtureKey=randomBytes(32),attachmentCipher=createAttachmentCipher({activeKeyId:'integration-fixture',resolveKey:async id=>id==='integration-fixture'?fixtureKey:undefined});
 const cal=createPostgresCalendar(pool),mail=createPostgresMail(pool,{attachmentCipher,attachmentScanner:async()=>({verdict:'clean',engineVersion:'integration-fixture'})});
 const ci=createCalendarProjectLinks(pool,{assertProjectAccess});
 // This synthetic policy adapter is deliberately not the production policy.
 const denyPolicy=new Set();
 const mi=createMailProjectLinks(pool,{assertProjectAccess,assertMailSharePolicy:async(c,x)=>{if(denyPolicy.has(x.actor))throw Object.assign(Error('Fixture policy deny'),{status:403})}});
 const proj=createProjectService(pool,{registry,messengerLinks:true,adapters:{calendar:ci,mail:mi}});
 const range={startDate:'2026-12-06',endDateExclusive:'2026-12-08',zone:'Asia/Bangkok'};
 const time={allDay:false,zone:'Asia/Bangkok',startsAt:'2026-12-06T09:00:00+07:00',endsAt:'2026-12-06T10:00:00+07:00'};
 const personal=await cal.createCalendar(a,{name:'Personal',zone:'Asia/Bangkok'},op());
 const scoped=await cal.createCalendar(a,{name:'Alpha project calendar',kind:'project',projectId:P,zone:'Asia/Bangkok'},op());
 const e=await cal.createEvent(a,personal.id,{title:'ALPHA-01 and BETA-02 review',time},op());
 const inherited=await cal.createEvent(a,scoped.id,{title:'Alpha inherited milestone',time},op());
 assert.deepEqual((await ci.getLinks(a,e.id)).links,[]);
 assert.equal((await ci.getLinks(a,inherited.id)).links[0].inherited,true);
 assert.equal((await ci.listProject(a,P)).items.length,1);
 const attach={active:true,expected_revision:0,source_revision:1,reason:'Fixture reviewed'};
 const firstOp=op(),link=await ci.setLink(a,e.id,P,attach,firstOp);
 assert.equal((await ci.setLink(a,e.id,P,attach,firstOp)).id,link.id);
 await rejects(ci.setLink(a,e.id,P,{...attach,reason:'changed'},firstOp),409);
 await ci.setLink(a,e.id,Q,attach,op());assert.equal((await ci.getLinks(a,e.id)).links.length,2);
 await rejects(ci.setLink(a,e.id,R,attach,op()),403);
 await rejects(ci.setLink(a,inherited.id,P,attach,op()),422);
 assert.equal((await ci.listProject(a,P)).items.length,2);
 assert.equal((await ci.listProject(b,P)).items.length,0);
 assert.equal((await ci.listProject(admin,P)).items.length,0);pass('IP01 canonical UUID, unassigned, multiple links, inherited calendar, no project/admin content grant');
 await cal.setGrant(a,personal.id,b,{permission:'busy',expectedRevision:0},op());
 assert.equal((await ci.listProject(b,P)).items.length,0);
 await cal.setGrant(a,personal.id,b,{permission:'detail',expectedRevision:1},op());
 assert.equal((await ci.listProject(b,P)).items[0].object_id,e.id);
 const edited=await cal.updateEvent(a,e.id,{expectedRevision:1,patch:{title:'ALPHA-01 and BETA-02 updated'}},op());
 const current=(await ci.listProject(a,P)).items.find(x=>x.object_id===e.id);
 assert.equal(current.revision,2);assert.equal(current.source_revision,1);assert.equal(current.relation_id,link.id);
 await rejects(ci.setLink(a,e.id,P,{...attach,expected_revision:1},op()),409);
 const update=await ci.setLink(a,e.id,P,{...attach,expected_revision:1,source_revision:2},op());assert.equal(update.id,link.id);
 const detached=await ci.setLink(a,e.id,Q,{active:false,expected_revision:1,reason:'Fixture unlink'},op());assert.equal(detached.active,false);
 const relink=await ci.setLink(a,e.id,Q,{...attach,expected_revision:2,source_revision:2},op());assert.equal(relink.id,detached.id);
 assert.equal((await one('SELECT count(*)::int n FROM dice_calendar.project_link_events WHERE link_id=$1',[link.id])).n,2);
 await assert.rejects(q('DELETE FROM dice_calendar.event_project_links WHERE id=$1',[link.id]),{code:'23514'});
 pass('IP02 native busy/detail gate, stable revision-pinned identity, edit/relink and immutable audit');
 const pg=await ci.listProject(a,P,{limit:1});assert.equal(pg.items.length,1);assert.equal(pg.next_cursor,pg.items[0].object_id);const pg2=await ci.listProject(a,P,{limit:1,after:pg.next_cursor});assert.equal(pg2.items.length,1);assert.notEqual(pg2.items[0].object_id,pg.items[0].object_id);
 const mb=(await one("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture','fixture','owner','owner@example.test') RETURNING id",[a])).id;
 const mailData={remoteMessageId:'message1',remoteThreadId:'thread1',receivedAt:'2026-12-06T02:00:00Z',sender:'sender@example.test',subject:'ALPHA-01 / BETA-02 submittal',bodyText:'ALPHA-01 execution needs follow-up',recipients:{to:['owner@example.test'],bcc:['hidden@example.test']}};
 const m1=await mail.ingestFixture(mb,mailData),m2=await mail.ingestFixture(mb,{...mailData,remoteMessageId:'message2',subject:'Unlinked message'});
 const thread=(await mail.getMessage(a,m1.id)).threadId;
 const ma={active:true,expected_revision:0,source_version:1,reason:'Fixture reviewed'};
 assert.deepEqual((await mi.getLinks(a,m1.id)).links,[]);
 const ml=await mi.setLink(a,m1.id,P,ma,op());await mi.setLink(a,m1.id,Q,ma,op());
 assert.equal((await mi.getThreadProjects(a,thread)).projects.length,2);
 assert.ok((await mi.getThreadProjects(a,thread)).projects.every(p=>p.messages.length===1&&p.messages[0].message_id===m1.id));
 assert.equal((await mi.listProject(a,P)).items[0].object_id,m1.id);
 assert.equal((await mi.listProject(b,P)).items.length,0);assert.equal((await mi.listProject(admin,P)).items.length,0);
 await rejects(mi.setLink(b,m1.id,P,{...ma,expected_revision:1},op()),404);
 await rejects(mi.setLink(a,m2.id,P,{...ma,source_version:999},op()),404);
 assert.ok(!JSON.stringify(await mi.listProject(a,P)).includes('hidden@example.test'));pass('JP01 pinned message version, multiple projects, derived thread scope and mailbox privacy');
 await q('INSERT INTO dice_mail.mailbox_grants(mailbox_id,user_id,can_read,can_send,can_share) VALUES($1,$2,true,false,false)',[mb,b]);
 assert.equal((await mi.listProject(b,P)).items.length,1);await rejects(mi.setLink(b,m1.id,P,{...ma,expected_revision:1},op()),404);
 denyPolicy.add(b);assert.equal((await mi.listProject(b,P)).items.length,0);denyPolicy.delete(b);
 await mail.setState(a,m1.id,{expectedRevision:1,read:true},op());
 const listed=(await mi.listProject(a,P)).items[0];assert.equal(listed.source_version,1);assert.equal(listed.revision,2);
 const unlinked=await mi.setLink(a,m1.id,Q,{active:false,expected_revision:1,reason:'Fixture unlinked'},op());
 assert.equal((await mi.getThreadProjects(a,thread)).projects.length,1);
 assert.equal((await mi.setLink(a,m1.id,Q,{...ma,expected_revision:2},op())).id,unlinked.id);
 assert.equal((await one('SELECT count(*)::int n FROM dice_mail.project_link_events WHERE link_id=$1',[ml.id])).n,1);
 await assert.rejects(q('UPDATE dice_mail.project_link_events SET reason=\'forged\''),{code:'23514'});pass('JP02 native delegation read/write, current policy, immutable version independent of read state, unlink/relink');
 // Existing Tasks source is projected, not copied into Calendar.
 const task=(await one("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,due_at) VALUES($1,$2,$2,'ALPHA-01 execution','action','project','2026-12-06T04:00:00Z') RETURNING id",[p1.category_id,a])).id;
 await q("INSERT INTO dice_tasks.assignments(item_id,requester_id,assignee_id,state,previous_state,requested_due,committed_due,proposed_due,proposal_note) VALUES($1,$2,$3,'proposed','accepted','2026-12-06T03:00:00Z','2026-12-06T04:00:00Z','2026-12-06T05:00:00Z','Fixture proposal')",[task,b,a]);
 const projectMilestones=createTaskMilestoneProjection(pool,{assertProjectAccess});
 const countBefore=(await one('SELECT count(*)::int n FROM dice_calendar.events')).n;
 const milestones=await projectMilestones(a,{...range,projectId:P});
 assert.deepEqual(new Set(milestones.milestones.map(x=>x.milestoneKind)),new Set(['execution','requested','committed','proposed']));
 assert.ok(milestones.milestones.every(x=>x.taskId===task&&x.readOnly));
 assert.equal((await projectMilestones(c,{...range,projectId:P})).milestones.length,1);
 assert.equal((await projectMilestones(a,{...range,projectId:null})).milestones.length,0);
 assert.ok((await projectMilestones(a,range)).milestones.some(x=>x.taskId===task));
 assert.equal((await one('SELECT count(*)::int n FROM dice_calendar.events')).n,countBefore);
 await rejects(projectMilestones(outsider,{...range,projectId:P}),403);pass('IP03 read-only Task milestones, summary-only project scope, no duplicate Calendar rows');
 await withCalendarBrowser({actor:a,route:x=>x.url.pathname.endsWith('/task-milestones')?taskMilestoneRoute(projectMilestones,x):calendarRoute(cal,x)},async(page,base)=>{
  await page.goto(base+'?tasks=1');await page.getByRole('button',{name:'Task deadlines',exact:true}).click();
  await page.getByText(/ALPHA-01 execution · requested/).waitFor();
  await page.locator('dialog').getByRole('button',{name:'Edit',exact:true}).first().click();await page.waitForFunction(()=>!!window.__taskHandoff);
  assert.equal((await page.evaluate(()=>window.__taskHandoff)).id,task)
 });
 assert.equal((await one('SELECT count(*)::int n FROM dice_calendar.events')).n,countBefore);
 pass('K10 Chrome native Task deadline projection with explicit navigation handoff and no event clone');

 const room='fixture-room',message='fixture-message',meeting=op();
 await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture room','group',$2)",[room,a]);
 await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3)',[room,a,b]);
 await q("INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,'ALPHA-01 and BETA-02 design change','2026-12-06T00:00:00Z')",[message,room,a,op()]);
 await q("INSERT INTO public.dice_meetings(id,room_id,host_id,creator_id,operation_id,request_hash,title,kind,mode,state,starts_at) VALUES($1,$2,$3,$3,$4,'fixture','ALPHA-01 meeting','meeting','video','scheduled','2026-12-06T05:00:00Z')",[meeting,room,a,op()]);
 const epoch=(await one('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[room,a])).epoch;
 await q("INSERT INTO public.dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state) VALUES($1,$2,$3,$4,'host','invited')",[meeting,a,epoch,op()]);
 const commonMessage=await proj.messengerLink(a,P,{kind:'message',room_id:room,message_id:message,source_revision:0,active:true,expected_revision:0,reason:'Fixture'});
 const relatedRecords=createCalendarRelatedRecords(runtimePool);
 const attachRelated={project_id:P,kind:'messenger',source_id:commonMessage.id,source_revision:0,event_revision:2,expected_revision:0,active:true,reason:'Fixture explicit source'};
 const relatedOp=op(),messageRelation=await relatedRecords.change(a,e.id,attachRelated,relatedOp);
 assert.equal((await relatedRecords.change(a,e.id,attachRelated,relatedOp)).id,messageRelation.id);
 await rejects(relatedRecords.change(a,e.id,{...attachRelated,reason:'Changed'},relatedOp),409);
 const meetingRelation=await relatedRecords.change(a,e.id,{...attachRelated,kind:'meetings',source_id:meeting,source_revision:1},op());
 assert.equal((await relatedRecords.list(a,e.id)).items.length,2);
 assert.ok((await relatedRecords.candidates(a,e.id,P,'meetings')).items.some(x=>x.source_id===meeting));
 await rejects(relatedRecords.list(c,e.id),404);
 await rejects(relatedRecords.change(b,e.id,attachRelated,op()),403);
 await assert.rejects(runtimePool.query('DELETE FROM dice_calendar.event_message_link_history'),{code:'42501'});
 pass('I38 explicit native Messenger/Meetings references, exact revisions, operation replay and native/project ACL');

 const overview=await proj.overview(a,P,new URLSearchParams('limit=20'));
 assert.equal(overview.sections.calendar.items.length,2);assert.equal(overview.sections.mail.items.length,1);assert.equal(overview.sections.messages.items.length,1);assert.equal(overview.sections.tasks.items.length,1);assert.equal(overview.sections.meetings.available,false);
 const o2=await proj.overview(c,P);assert.equal(o2.sections.calendar.items.length,0);assert.equal(o2.sections.mail.items.length,0);assert.equal(o2.sections.tasks.items.length,1);
 assert.equal((await proj.overview(admin,P)).sections.mail.items.length,0);
 await rejects(proj.overview(outsider,P),403);pass('K01 actual A-H overview with I/J adapters, project/native ACL, unavailable not empty');
 const loader=createProjectSourceLoader({assertProjectAccess,calendar:ci,mail:mi});
 const engine=createProjectDecisionService(pool,{assertProjectAccess,loadSource:loader,loadMetadata:async(c,actor,ids)=>Object.fromEntries(ids.filter(id=>id===P||id===Q).map(id=>[id,{aliases:['Blue Park'],clients:['Fixture client'],revision:'fixture-v1'}]))});
 const refs=[{module:'mail',object_id:m1.id,revision:1},{module:'calendar',object_id:e.id,revision:2},{module:'messenger',object_id:message,revision:0},{module:'meetings',object_id:meeting,revision:1},{module:'tasks',object_id:task,revision:1}];
 const results=[];for(const r of refs){const d=await engine.propose(a,r,op());assert.ok(d.candidates.some(x=>x.project_id===P));assert.equal(d.may_mutate,false);assert.ok(!d.candidates.some(x=>x.project_id===R));results.push(d)}
 assert.equal(results[0].assessment,'multiple_candidates');assert.equal(results[1].assessment,'multiple_candidates');
 await rejects(engine.propose(b,refs[3],op()),404);await rejects(engine.propose(c,refs[0],op()),404);await rejects(engine.propose(c,refs[4],op()),404);
 assert.equal((await one('SELECT count(*)::int n FROM dice_project_decision.runs')).n,5);pass('DP01 authorized native sources in all five modules, multi-project and no hidden project candidates');
 const decision=results[0],pRev=Number((await one('SELECT revision FROM dice_tasks.projects WHERE id=$1',[P])).revision);
 const review={expected_revision:1,outcome:'selected',selected_projects:[{project_id:P,project_revision:pRev}]};
 const reviewOp=op(),reviewed=await engine.review(a,decision.id,review,reviewOp);
 assert.equal(reviewed.revision,2);assert.equal(reviewed.review_history[0].selected_projects[0].project_id,P);assert.equal((await engine.review(a,decision.id,review,reviewOp)).revision,2);
 const context=await engine.prepareWorkEvidence(a,decision.id,2,P);
 assert.equal(context.project_id,P);assert.equal(context.source.object_id,m1.id);
 const assessment={source_hash:context.source_hash,project_decision_id:decision.id,project_decision_revision:2,project_id:P,project_revision:context.project_revision,model_version:'fixture-scores-v1',answers:[{name:'new_work',type:'predicate',probability:.99},{name:'own_action',type:'predicate',probability:.95},{name:'existing_task_change',type:'predicate',probability:.95},{name:'explicit_urgency',type:'predicate',probability:.91}]};
 const taskCount=(await one('SELECT count(*)::int n FROM dice_tasks.items')).n;
 const work=await engine.reviewWork(a,decision.id,2,P,assessment,[{task_id:task,revision:1}]);
 assert.ok(work.suggestions.some(x=>x.kind==='new_action_review'));
 assert.deepEqual(work.suggestions.find(x=>x.kind==='existing_task_change_review').task_refs,[{task_id:task,revision:1}]);
 assert.equal(work.suggestions.find(x=>x.kind==='schedule_or_risk_review').confirmed_risk,false);
 assert.equal(work.may_mutate,false);assert.equal((await one('SELECT count(*)::int n FROM dice_tasks.items')).n,taskCount);
 await rejects(engine.reviewWork(a,decision.id,2,P,{...assessment,source_hash:'stale'}),409);
 await rejects(engine.reviewWork(a,decision.id,2,Q,assessment),409);
 await rejects(engine.reviewWork(a,decision.id,2,P,assessment,[{task_id:task,revision:999}]),409);
 pass('DP04 reviewed project-to-work handoff, explicit source/task revision checks, mixed advice and no Task writes');
 const evidenceTime='2026-12-06T06:00:00Z';
 const otherTask=await one("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,due_at) VALUES($1,$2,$2,'ALPHA-01 execution','action','private','2026-12-06T03:00:00Z') RETURNING id",[p2.category_id,a]);
 const privateTask=await one("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,due_at) VALUES($1,$2,$2,'ALPHA-01 execution','action','private','2026-12-06T03:00:00Z') RETURNING id",[p1.category_id,c]);
 const found=await engine.findExistingWork(a,decision.id,2,P,{asOf:evidenceTime});
 assert.deepEqual(found.candidates.map(x=>x.task_id),[task]);
 assert.deepEqual(found.outstanding_deadline_evidence.map(x=>x.task_id),[task]);
 assert.equal(found.candidates[0].identity_confirmed,false);assert.equal(found.outstanding_deadline_evidence[0].confirmed_risk,false);
 assert.ok(!JSON.stringify(found).includes(otherTask.id)&&!JSON.stringify(found).includes(privateTask.id));
 await rejects(engine.findExistingWork(a,decision.id,1,P,{asOf:evidenceTime}),409);
 await rejects(engine.findExistingWork(a,decision.id,2,Q,{asOf:evidenceTime}),409);
 await rejects(engine.findExistingWork(a,decision.id,2,P,{asOf:'not-time'}),400);
 // Keep synthetic records; subsequent fixture checks do not count these private tasks.
 pass('DP06 native authorized task evidence, lexical retrieval, overdue review and cross-project/private exclusion');
 const advisoryOp=op(),advisory=await engine.recordWorkAdvisory(a,decision.id,2,P,assessment,[{task_id:task,revision:1}],advisoryOp);
 assert.equal((await engine.recordWorkAdvisory(a,decision.id,2,P,assessment,[{task_id:task,revision:1}],advisoryOp)).id,advisory.id);
 assert.equal((await engine.getWorkAdvisory(a,advisory.id)).source_hash,context.source_hash);
 assert.ok(!JSON.stringify(advisory).includes('ALPHA-01 execution needs follow-up'));
 await rejects(engine.getWorkAdvisory(b,advisory.id),404);
 await rejects(engine.recordWorkAdvisory(a,decision.id,2,P,{...assessment,model_version:'changed'},[{task_id:task,revision:1}],advisoryOp),409);
 await assert.rejects(q("UPDATE dice_project_decision.work_advisories SET model_version='forged'"),{code:'23514'});
 let calls=0;
 const deniedProvider=createProjectWorkProvider({service:engine,authorize:async()=>false,assess:async()=>{calls++;throw Error('unexpected')}});
 const providerInput={actor:a,decisionId:decision.id,decisionRevision:2,projectId:P,language:'en',now:'2026-12-06T06:00:00Z',taskRefs:[{task_id:task,revision:1}],operationId:op()};
 await rejects(deniedProvider.propose(providerInput),403);assert.equal(calls,0);
 const provider=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:async request=>{calls++;assert.ok(request.input.includes('ALPHA-01'));return {model_version:'synthetic-provider-v1',answers:assessment.answers}}});
 const providerResult=await provider.propose(providerInput);assert.equal(calls,1);assert.equal(providerResult.assessment_model,'synthetic-provider-v1');assert.equal(providerResult.may_mutate,false);
 pass('DP07 immutable advisory journal, idempotency, authorized provider boundary and synthetic model provenance');
 {
  // One durable provider attempt per actor/operation across independent bridge
  // instances, with native source and exact project/task revision revalidation.
  let invoked=0,release,entered;
  const gate=new Promise(r=>release=r),started=new Promise(r=>entered=r);
  const assessor=async()=>{invoked++;entered();await gate;return {model_version:'synthetic-claim-test',answers:assessment.answers}};
  const p1=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:assessor});
  const p2=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:assessor});
  const payload={...providerInput,operationId:op()},first=p1.propose(payload);
  await started;
  try{await rejects(p2.propose({...payload,now:'2026-12-06T06:00:01Z'}),409);assert.equal(invoked,1)}finally{release()}
  const committed=await first;
  assert.equal((await p2.propose({...payload,now:'2026-12-06T06:01:00Z'})).id,committed.id);assert.equal(invoked,1);
  await rejects(p2.propose({...payload,language:'vi'}),409);
  await rejects(p2.propose({...payload,taskRefs:[]}),409);
  let simultaneousCalls=0;
  const immediate=async()=>{simultaneousCalls++;return {model_version:'synthetic-claim-test',answers:assessment.answers}};
  const p3=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:immediate}),p4=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:immediate});
  const parallelPayload={...payload,operationId:op()};
  const parallel=await Promise.allSettled([p3.propose(parallelPayload),p4.propose(parallelPayload)]);
  assert.equal(simultaneousCalls,1);assert.ok(parallel.some(x=>x.status==='fulfilled'));assert.ok(parallel.every(x=>x.status==='fulfilled'||x.reason.status===409));

  await rejects(p2.propose({...payload,operationId:op(),taskRefs:[{task_id:task,revision:999}]}),409);assert.equal(invoked,1);
  let failedCalls=0;
  const failed=createProjectWorkProvider({service:engine,authorize:async()=>true,assess:async()=>{failedCalls++;throw Object.assign(Error('Synthetic uncertain response'),{status:503})}});
  const uncertain={...payload,operationId:op()};
  await rejects(failed.propose(uncertain),503);await rejects(failed.propose(uncertain),409);assert.equal(failedCalls,1);
  await rejects(failed.propose({...uncertain,operationId:advisoryOp}),409);assert.equal(failedCalls,1);
  await assert.rejects(q('DELETE FROM dice_project_decision.assessment_claims'),{code:'23514'});
  pass('D-W2-02 durable provider command receipt, concurrent claim, completed replay, stale scope and unknown-response no-retry')
 }

 const risk=await engine.getRiskReview(a,advisory.id,{asOf:'2026-12-07T06:00:00Z'});
 assert.equal(risk.project_id,P);assert.equal(risk.project_risk_complete,false);assert.equal(risk.may_mutate,false);
 assert.ok(risk.signals.some(x=>x.kind==='outstanding_deadline_review'&&x.task_id===task));
 assert.ok(risk.signals.every(x=>x.confirmed_risk===false));
 await rejects(engine.getRiskReview(b,advisory.id,{asOf:'2026-12-07T06:00:00Z'}),404);
 await rejects(engine.getRiskReview(a,advisory.id,{asOf:'invalid'}),400);
 pass('DP08 scoped source risk review and live deadline evidence without risk registration');
 await withDecisionBrowser({actor:a,service:engine,decisionId:decision.id,advisoryId:advisory.id,projectNames:{[P]:'Alpha Factory',[Q]:'Beta Tower'}},async(page,base)=>{
  await page.goto(base);await page.getByRole('heading',{name:'Risk review',exact:true}).waitFor();await page.getByRole('button',{name:'Open native Task draft',exact:true}).click();await page.waitForFunction(()=>!!window.__draftHandoff);
  const handoff=await page.evaluate(()=>window.__draftHandoff);assert.equal(handoff.projectId,P);assert.equal(handoff.confirmInNativeWorkflow,true);
  assert.equal((await engine.get(a,decision.id)).revision,2);
 });
 // Separate run: edit a proposed selection by using the real review endpoint.
 const uiDecision=await engine.propose(a,refs[0],op());
 await withDecisionBrowser({actor:a,service:engine,decisionId:uiDecision.id,advisoryId:null,projectNames:{[P]:'Alpha Factory',[Q]:'Beta Tower'}},async(page,base)=>{
  await page.goto(base);await page.getByRole('checkbox',{name:/Alpha Factory/}).check();await page.getByRole('button',{name:'Save review',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('input[type=checkbox]:checked').length===1);
  // Wait for actual committed review before correcting it.
  for(let i=0;i<40&&(await engine.get(a,uiDecision.id)).revision!==2;i++)await new Promise(r=>setTimeout(r,50));
  assert.equal((await engine.get(a,uiDecision.id)).revision,2);
  await page.getByRole('button',{name:'Unassigned',exact:true}).click();
  for(let i=0;i<40&&(await engine.get(a,uiDecision.id)).revision!==3;i++)await new Promise(r=>setTimeout(r,50));
  assert.equal((await engine.get(a,uiDecision.id)).review_history.at(-1).outcome,'unassigned')
 });
 pass('DP09 Chrome project selection/correction, authorized risk review and native draft handoff without operational writes');
 {
  const packet=await engine.getObligationReviews(a,advisory.id);
  assert.equal(packet.source_hash,context.source_hash);assert.equal(packet.coverage_complete,false);assert.deepEqual(packet.items,[]);
  const beforeCount=(await one('SELECT count(*)::int n FROM dice_tasks.items')).n;
  const start=packet.source_text.indexOf('ALPHA-01');assert.ok(start>=0);const end=start+'ALPHA-01'.length;
  const base={obligationId:op(),expectedRevision:0,start,end,disposition:'action',sourceHash:packet.source_hash,decisionRevision:2,projectRevision:packet.project_revision,confirm:true},key=op();
  await rejects(engine.saveObligationReview(a,advisory.id,{...base,confirm:false},op()),400);
  await rejects(engine.saveObligationReview(a,advisory.id,{...base,end:packet.source_text.length+1},op()),400);
  await rejects(engine.saveObligationReview(a,advisory.id,{...base,sourceHash:'stale'},op()),409);
  await rejects(engine.saveObligationReview(b,advisory.id,base,op()),404);
  const saved=await engine.saveObligationReview(a,advisory.id,base,key);
  assert.equal(saved.items[0].excerpt,'ALPHA-01');assert.equal(saved.items[0].revision,1);
  assert.equal((await engine.saveObligationReview(a,advisory.id,base,key)).items[0].revision,1);
  await rejects(engine.saveObligationReview(a,advisory.id,{...base,obligationId:op()},op()),409);
  const change={...base,expectedRevision:1,disposition:'clarify'};
  const parallel=await Promise.allSettled([engine.saveObligationReview(a,advisory.id,change,op()),engine.saveObligationReview(a,advisory.id,{...change,disposition:'deferred'},op())]);
  assert.equal(parallel.filter(x=>x.status==='fulfilled').length,1);assert.ok(parallel.filter(x=>x.status==='rejected').every(x=>x.reason.status===409));
  await assert.rejects(q('DELETE FROM dice_project_decision.obligation_reviews'),{code:'23514'});
  assert.equal((await one('SELECT count(*)::int n FROM dice_tasks.items')).n,beforeCount);
  await withDecisionBrowser({actor:a,service:engine,decisionId:decision.id,advisoryId:advisory.id,projectNames:{[P]:'Alpha Factory'}},async(page,baseURL)=>{
   await page.goto(baseURL);await page.getByRole('button',{name:'Review individual source passages',exact:true}).click();
   const dialog=page.locator('dialog[data-obligation-review][open]'),src=dialog.getByLabel('Original evidence (select passage)',{exact:true});
   await page.waitForFunction(()=>document.querySelector('dialog textarea')?.value.includes('ALPHA-01'));
   const text=await src.inputValue(),second=text.indexOf('BETA-02');assert.ok(second>=0);
   await src.evaluate((el,range)=>{el.focus();el.setSelectionRange(range[0],range[1]);el.dispatchEvent(new Event('select'))},[second,second+7]);
   await dialog.getByLabel('Review disposition',{exact:true}).selectOption('followup');
   await dialog.getByLabel('I confirm the selected passage and disposition.',{exact:true}).check();
   await dialog.getByRole('button',{name:'Save review item',exact:true}).click();
   await dialog.locator('section').getByText('BETA-02',{exact:true}).waitFor();
   const current=await engine.getObligationReviews(a,advisory.id);assert.equal(current.items.length,2);assert.ok(current.items.some(x=>x.excerpt==='BETA-02'&&x.disposition==='followup'));
   if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/decision-individual-review.png'});
   await dialog.getByRole('button',{name:'Exit',exact:true}).click()
  });
  assert.equal((await one('SELECT count(*)::int n FROM dice_tasks.items')).n,beforeCount);
  pass('D-W2-03 individual source span dispositions, revision and concurrent update, browser manual selection, no task writes')
 }





 await rejects(engine.review(a,decision.id,{...review,selected_projects:[{project_id:R,project_revision:1}]},op()),409);
 await rejects(engine.review(a,decision.id,{...review,expected_revision:2,selected_projects:[{project_id:R,project_revision:1}]},op()),403);
 const corrected=await engine.review(a,decision.id,{expected_revision:2,outcome:'unassigned',selected_projects:[]},op());assert.equal(corrected.review_history.length,2);
 await rejects(engine.prepareWorkEvidence(a,decision.id,2,P),409);
 const unassignedContext=await engine.prepareWorkEvidence(a,decision.id,3,null);assert.equal(unassignedContext.project_id,null);
 await rejects(engine.reviewWork(a,decision.id,3,null,{...assessment,project_decision_revision:3,project_id:null,project_revision:null},[{task_id:task,revision:1}]),404);
 await rejects(engine.getWorkAdvisory(a,advisory.id),409);
 await rejects(engine.getRiskReview(a,advisory.id,{asOf:'2026-12-07T06:00:00Z'}),409);
 pass('DP05 stale review and explicit unassigned scope; no cross-project existing task inference');
 assert.equal((await one('SELECT count(*)::int n FROM dice_mail.message_project_links')).n,2);
 await assert.rejects(q('UPDATE dice_project_decision.candidates SET score=0'),{code:'23514'});
 pass('DP02 review/correction, authorized IDs, stale revision and no operational association mutation');
 await q('INSERT INTO public.message_edits(message_id,revision,edit_id,text,edited_at) VALUES($1,1,$2,$3,$4)',[message,op(),'Revised source','2026-12-06T01:00:00Z']);
 await rejects(engine.get(a,results[2].id),409);
 assert.equal((await relatedRecords.list(a,e.id)).items.find(x=>x.module==='messenger').source_changed,true);

 await q('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[room,a]);await rejects(engine.get(a,results[3].id),404);
 assert.deepEqual((await relatedRecords.list(a,e.id)).items,[]);
 pass('I39 current source edit and membership-epoch revocation do not leak related record metadata');

 await q('DELETE FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2',[Q,a]);
 const filtered=await engine.get(a,decision.id);assert.ok(!filtered.candidates.some(x=>x.project_id===Q));
 assert.ok(!(await ci.getLinks(a,e.id)).links.some(x=>x.project_id===Q));
 await rejects(ci.listProject(a,Q),403);pass('DP03 source edit, meeting epoch loss, project membership revocation and filtered decision history');
 // Verify the actual common-role transaction, including narrow grants, not only the owner fixture.
 const ciRole=createCalendarProjectLinks(runtimePool,{assertProjectAccess});
 const miRole=createMailProjectLinks(runtimePool,{assertProjectAccess,assertMailSharePolicy:async()=>{}});
 const commonRole=createProjectService(runtimePool,{messengerLinks:true,adapters:{calendar:ciRole,mail:miRole}});
 assert.equal((await commonRole.overview(a,P)).sections.mail.items.length,1);
 assert.equal((await commonRole.overview(a,P)).sections.calendar.items.length,2);
 const detachedRole=await ciRole.setLink(a,e.id,P,{active:false,expected_revision:2,reason:'Role fixture'},op());
 assert.equal(detachedRole.active,false);
 await ciRole.setLink(a,e.id,P,{active:true,expected_revision:3,source_revision:2,reason:'Role fixture'},op());
 const mailRole=await miRole.setLink(a,m1.id,P,{active:false,expected_revision:1,reason:'Role fixture'},op());
 assert.equal(mailRole.active,false);await miRole.setLink(a,m1.id,P,{...ma,expected_revision:2},op());
 const roleEngine=createProjectDecisionService(runtimePool,{assertProjectAccess,loadSource:createProjectSourceLoader({assertProjectAccess,calendar:ciRole,mail:miRole})});
 const roleProposal=await roleEngine.propose(a,refs[0],op());assert.ok(roleProposal.candidates.some(x=>x.project_id===P));
 await roleEngine.review(a,roleProposal.id,{expected_revision:1,outcome:'unassigned',selected_projects:[]},op());
 const roleContext=await roleEngine.prepareWorkEvidence(a,roleProposal.id,2,null);
 const roleAssessment={...assessment,project_decision_id:roleProposal.id,project_decision_revision:2,project_id:null,project_revision:null,source_hash:roleContext.source_hash};
 const roleAdvisory=await roleEngine.recordWorkAdvisory(a,roleProposal.id,2,null,roleAssessment,[],op());
 assert.equal((await roleEngine.getWorkAdvisory(a,roleAdvisory.id)).id,roleAdvisory.id);
 await assert.rejects(runtimePool.query("UPDATE dice_project_decision.work_advisories SET model_version='forged'"),{code:'42501'});

 await assert.rejects(runtimePool.query('DELETE FROM dice_mail.project_link_events'),{code:'42501'});
 await assert.rejects(runtimePool.query('UPDATE dice_project_decision.candidates SET score=0'),{code:'42501'});
 await assert.rejects(runtimePool.query("UPDATE dice_calendar.events SET title='forged'"),{code:'42501'});
 pass('K04 restricted common-role read/write adapters and immutable audit grants');
 // Repeating occurrences reference the same linked event, not new project objects.
 const recurrence=await cal.recurrence.create(a,e.id,{expectedRevision:2,rule:{frequency:'daily',count:3}},op());
 assert.equal(recurrence.eventId,e.id);
 const rangeOccurrences=(await cal.listEvents(a,{...range,endDateExclusive:'2026-12-09',calendarIds:[personal.id]})).events;
 assert.equal(rangeOccurrences.length,3);assert.ok(rangeOccurrences.every(x=>x.id===e.id));
 assert.equal((await proj.overview(a,P)).sections.calendar.items.filter(x=>x.object_id===e.id).length,1);
 await cal.recurrence.exception(a,e.id,'2026-12-07',{expectedEventRevision:2,expectedSeriesRevision:1,expectedRevision:0,state:'cancelled'},op());
 assert.equal((await cal.listEvents(a,{...range,endDateExclusive:'2026-12-09',calendarIds:[personal.id]})).events.length,2);
 assert.equal((await ci.getLinks(a,e.id)).links.find(x=>x.project_id===P).source_revision,2);
 pass('K05 latest recurrence schema, stable native project reference and no duplicate overview objects');
 // A new share card grants only its existing target scope, never project or mailbox access.
 const mailShareRoom='fixture-new-mail-share';
 await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture sharing','group',$2)",[mailShareRoom,a]);
 await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3)',[mailShareRoom,a,outsider]);
 const mailShareEpoch=(await one('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[mailShareRoom,a])).epoch;
 const sharing=createPostgresMail(pool,{attachmentCipher,publishCard:async(c,r)=>{
  const id=op();await c.query("INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,'2026-12-06T01:00:00Z')",[id,r.roomId,r.actor,op(),r.fallback]);return {messageId:id}
 }});
 const sent=await sharing.shareMail(a,m1.id,{sourceVersion:1,targets:[{roomId:mailShareRoom,membershipEpoch:mailShareEpoch}],note:'Fixture project-related note',confirmScope:true},op());
 assert.equal((await sharing.getSharedMail(outsider,sent.targetId)).note,'Fixture project-related note');
 await rejects(sharing.getMessage(outsider,m1.id),404);await rejects(mi.getLinks(outsider,m1.id),404);
 assert.equal((await proj.overview(a,P)).sections.mail.items.length,1);
 pass('K06 mail share notes, separate chat-card grant and original project link scope');
 const sender=(await one("INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified) VALUES($1,'owner@example.test',true) RETURNING id",[mb])).id;
 const draft=await mail.createReplyDraft(a,m1.id,{kind:'reply_all',sourceVersion:1,senderIdentityId:sender},op());
 assert.equal(draft.source.messageId,m1.id);assert.deepEqual(draft.envelope.bcc,[]);
 await rejects(mail.createReplyDraft(outsider,m1.id,{kind:'reply',sourceVersion:1,senderIdentityId:sender},op()),404);
 assert.equal((await proj.overview(a,P)).sections.mail.items.length,1);
 assert.equal((await one('SELECT count(*)::int n FROM dice_mail.message_project_links')).n,2);
 const avail=await cal.availability(a,{...range,calendarIds:[personal.id,scoped.id]});
 assert.equal(avail.calendars.length,2);assert.equal(avail.personAvailabilityComplete,false);
 pass('K07 source draft migration and availability projection preserve project objects and grants');
 const attached=await mail.ingestFixture(mb,{...mailData,remoteMessageId:'integration-attachment',attachments:[{name:'fixture.txt',mediaType:'text/plain',base64:'YWJj'}]});
 const attachment=(await mail.getMessage(a,attached.id)).attachments[0];
 await mi.setLink(a,attached.id,P,{...ma},op());
 const card=await sharing.shareMail(a,attached.id,{sourceVersion:1,targets:[{roomId:mailShareRoom,membershipEpoch:mailShareEpoch}],attachmentIds:[attachment.id],confirmScope:true},op());
 assert.equal((await sharing.getSharedAttachment(outsider,card.targetId,attachment.id)).base64,'YWJj');
 await rejects(mail.getAttachment(outsider,attached.id,attachment.id),404);await rejects(mi.getLinks(outsider,attached.id),404);
 // Keep original overview counts stable by explicitly unlinking only this synthetic new relation.
 await mi.setLink(a,attached.id,P,{active:false,expected_revision:1,reason:'Fixture integrated scope'},op());
 const resource=(await one("INSERT INTO dice_calendar.resources(name,kind) VALUES('Integration room','room') RETURNING id")).id;
 await q('INSERT INTO dice_calendar.resource_grants(resource_id,user_id) VALUES($1,$2)',[resource,a]);
 const booking=await cal.resources.reserve(a,inherited.id,{resourceId:resource,expectedEventRevision:1},op());
 assert.equal(booking.eventId,inherited.id);assert.equal((await proj.overview(a,P)).sections.calendar.items.length,2);
 await cal.resources.release(a,booking.id,{expectedRevision:1},op());
 pass('K08 attachment and resource migrations preserve native project relations and scoped source access');
 const encryptedRow=await one('SELECT fixture_bytes,encryption_key_id FROM dice_mail.attachments WHERE id=$1',[attachment.id]);
 assert.equal(encryptedRow.fixture_bytes,null);assert.equal(encryptedRow.encryption_key_id,'integration-fixture');
 await rejects(createPostgresMail(pool).getAttachment(a,attached.id,attachment.id),503);
 assert.equal((await sharing.getSharedAttachment(outsider,card.targetId,attachment.id)).base64,'YWJj');
 pass('K09 encrypted shared attachment remains independent of project access and fails closed without a key');




 // Same common runtime role and actual native Tasks transaction, not a callback-only draft.
 const handoffRun=await roleEngine.propose(a,{module:'mail',object_id:attached.id,revision:1},op());
 await roleEngine.review(a,handoffRun.id,{expected_revision:1,outcome:'selected',selected_projects:[{project_id:P,project_revision:pRev}]},op());
 const mockClient={responses:{create:async body=>({status:'completed',model:'fixture-approved-responses',output_text:JSON.stringify({answers:assessment.answers})})}};
 const budget=createAiBudget(runtimePool,{dailyCalls:2,monthlyCalls:2,clock:()=>new Date('2026-12-06T02:00:00Z')});
 assert.equal(await budget.ready(),true);
 const draftProvider=createDoulDraftProvider({client:{responses:{create:async body=>{assert.equal(body.store,false);return {status:'completed',output_text:'{"drafts":[],"operations":[]}',usage:{input_tokens:4,output_tokens:2}}}}},model:'fixture-draft',reserve:budget.reserve,record:budget.record});
 await draftProvider({text:'Synthetic manual note',language:'en',now:'2026-12-06T09:00:00+07:00',categories:[]});
 const governedProvider=createCommonProjectAssessment({service:roleEngine,client:mockClient,budget,model:'fixture-approved-responses',approveSourceTransfer:async({actor,source})=>actor===a&&source.module==='mail'});

 const assessmentOp=op();
 const hAdvisory=await projectDecisionRoute(roleEngine,{actor:a,method:'POST',url:new URL('http://localhost/api/phase2/v1/project-decisions/'+handoffRun.id+'/assess'),body:async()=>({decisionRevision:2,projectId:P,language:'en',confirmProvider:true}),idempotencyKey:assessmentOp},{provider:governedProvider});
 assert.equal(hAdvisory.assessment_model,'fixture-approved-responses');
 assert.equal((await governedProvider.propose({actor:a,decisionId:handoffRun.id,decisionRevision:2,projectId:P,language:'en',now:new Date().toISOString(),operationId:assessmentOp})).id,hAdvisory.id);

 assert.equal((await budget.status()).reserved.daily,2);
 assert.equal((await budget.status()).usage.find(x=>x.kind==='responses').received,2);
 assert.equal(await budget.reserve({kind:'decisions'}),false);
 await rejects(governedProvider.propose({actor:a,decisionId:handoffRun.id,decisionRevision:2,projectId:P,language:'en',now:new Date().toISOString(),operationId:op()}),429);
 pass('DP12 common A-H budget shared by manual draft and project assessment; quota blocks further calls');
 const runtimeConfig={enabled:true,manualNoteOnly:true,dataTransferApproved:true,responsesModel:'fixture-model',shadowDecisions:false,dailyCalls:2,monthlyCalls:2};
 const mockSdk={responses:{create:async()=>{throw Error('No provider network in fixture')}}};
 const defaultRuntime=await createDoulAI({config:runtimeConfig,pool:runtimePool,sdkFactory:async()=>mockSdk});
 await rejects(defaultRuntime.projectAssessmentFor(roleEngine,{approveSourceTransfer:async()=>true}),403);
 const approvedRuntime=await createDoulAI({config:{...runtimeConfig,projectSourceTransferApproved:true},pool:runtimePool,sdkFactory:async()=>mockSdk});
 await rejects(approvedRuntime.projectAssessmentFor(roleEngine,{approveSourceTransfer:async()=>true,mode:'decisions'}),503);
 const approvedBridge=await approvedRuntime.projectAssessmentFor(roleEngine,{approveSourceTransfer:async()=>false});
 await rejects(approvedBridge.propose({actor:a,decisionId:handoffRun.id,decisionRevision:2,projectId:P,language:'en',now:new Date().toISOString(),operationId:op()}),403);
 pass('DP13 shared runtime composition requires separate source transfer approval and available SDK; no network');


 const nativeTasks=createPostgresTasks(runtimePool),due=new Date(Date.now()+86400000).toISOString();
 const handoffPayload={title:'Manually confirmed work',category:p1.category_id,task_type:'action',due,decisionRevision:2,confirm:true,acknowledgeExisting:true};
 await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,{...handoffPayload,confirm:false},op(),nativeTasks),400);
 await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,{...handoffPayload,category:p2.category_id},op(),nativeTasks),409);
 await rejects(roleEngine.createConfirmedTask(b,hAdvisory.id,handoffPayload,op(),nativeTasks),404);
 const createOp=op(),createdTask=await roleEngine.createConfirmedTask(a,hAdvisory.id,handoffPayload,createOp,nativeTasks);
 assert.equal((await roleEngine.createConfirmedTask(a,hAdvisory.id,handoffPayload,createOp,nativeTasks)).created_task_id,createdTask.created_task_id);
 await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,{...handoffPayload,title:'Changed'},createOp,nativeTasks),409);
 const nativeDetail=await nativeTasks.detail(a,createdTask.created_task_id);assert.equal(nativeDetail.task.title,handoffPayload.title);
 assert.equal((await roleEngine.getTaskHandoff(a,createdTask.created_task_id)).source.object_id,attached.id);
 await rejects(roleEngine.getTaskHandoff(b,createdTask.created_task_id),404);
 await assert.rejects(runtimePool.query("UPDATE dice_project_decision.task_handoffs SET source_hash=repeat('a',64)"),{code:'42501'});
 pass('DP10 governed provider adapter and atomic native Task creation, category guard, audit and replay');
 await withDecisionBrowser({actor:a,service:roleEngine,decisionId:handoffRun.id,advisoryId:hAdvisory.id,projectNames:{[P]:'Alpha Factory'},nativeTasks,enableConfirmedTask:true,taskCategories:[{id:p1.category_id,name:'Alpha Factory',project_id:P}]},async(page,base)=>{
  await page.goto(base);await page.getByRole('button',{name:'Create reviewed task',exact:true}).click();const form=page.locator('dialog[open]');
  await form.getByLabel('Task title',{exact:true}).fill('Browser confirmed task');
  await form.getByLabel('Deadline (with time zone)',{exact:true}).fill(due);
  assert.equal(await form.getByRole('button',{name:'Confirm task creation',exact:true}).isDisabled(),true);
  await form.getByLabel('I reviewed existing work candidates and confirm creation of a new task.',{exact:true}).check();await form.getByRole('button',{name:'Confirm task creation',exact:true}).click();
  await page.waitForFunction(()=>!!window.__createdTask);const id=await page.evaluate(()=>window.__createdTask);assert.equal((await nativeTasks.detail(a,id)).task.title,'Browser confirmed task');
 });
 {
  const packet=await roleEngine.getObligationReviews(a,hAdvisory.id);assert.ok(packet.source_text.length>6);
  const payload={obligationId:op(),expectedRevision:0,start:0,end:5,disposition:'action',sourceHash:packet.source_hash,decisionRevision:packet.decision_revision,projectRevision:packet.project_revision,confirm:true};
  const reviewed=await roleEngine.saveObligationReview(a,hAdvisory.id,payload,op()),item=reviewed.items.find(x=>x.id===payload.obligationId);
  const request={...handoffPayload,title:'Obligation-confirmed fixture',obligation:{id:item.id,revision:item.revision}};
  await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,{...request,obligation:{id:item.id,revision:2}},op(),nativeTasks),409);
  await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,{...request,task_type:'followup'},op(),nativeTasks),409);
  const count=Number((await one('SELECT count(*) n FROM dice_tasks.items')).n);
  const operation=op(),created=await roleEngine.createConfirmedTask(a,hAdvisory.id,request,operation,nativeTasks);
  assert.equal((await roleEngine.createConfirmedTask(a,hAdvisory.id,request,operation,nativeTasks)).created_task_id,created.created_task_id);
  await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,request,op(),nativeTasks),409);
  await rejects(roleEngine.saveObligationReview(a,hAdvisory.id,{...payload,expectedRevision:1,disposition:'deferred'},op()),409);
  assert.equal(Number((await one('SELECT count(*) n FROM dice_tasks.items')).n),count+1);
  const link=await roleEngine.getTaskHandoff(a,created.created_task_id);assert.deepEqual(link.obligation,{id:item.id,revision:1});
  assert.equal((await roleEngine.getObligationReviews(a,hAdvisory.id)).items[0].task_handoff.task_id,created.created_task_id);
  await assert.rejects(runtimePool.query('DELETE FROM dice_project_decision.obligation_task_handoffs'),{code:'42501'});
  const rest={...payload,obligationId:op(),start:5,end:Math.min(15,packet.source_text.length),disposition:'followup'};
  await roleEngine.saveObligationReview(a,hAdvisory.id,rest,op());
  await withDecisionBrowser({actor:a,service:roleEngine,decisionId:handoffRun.id,advisoryId:hAdvisory.id,projectNames:{[P]:'Alpha Factory'},nativeTasks,enableConfirmedTask:true,taskCategories:[{id:p1.category_id,name:'Alpha Factory',project_id:P}]},async(page,base)=>{
   await page.goto(base);await page.getByRole('button',{name:'Review individual source passages',exact:true}).click();
   const dlg=page.locator('dialog[data-obligation-review][open]');await dlg.getByRole('button',{name:'Create reviewed task',exact:true}).click();
   const form=page.locator('dialog[open]');assert.equal(await form.getByLabel('Task type',{exact:true}).inputValue(),'followup');
   await form.getByLabel('Task title',{exact:true}).fill('Browser obligation task');
   await form.getByLabel('Counterparty',{exact:true}).fill('Fixture colleague');
   await form.getByLabel('Deadline (with time zone)',{exact:true}).fill(due);
   await form.getByLabel('I reviewed existing work candidates and confirm creation of a new task.',{exact:true}).check();
   await form.getByRole('button',{name:'Confirm task creation',exact:true}).click();
   await page.waitForFunction(()=>!!window.__createdTask);
   assert.equal((await nativeTasks.detail(a,await page.evaluate(()=>window.__createdTask))).task.title,'Browser obligation task');
  });
  assert.equal((await roleEngine.getObligationReviews(a,hAdvisory.id)).items.filter(x=>x.task_handoff?.task_id).length,2);
  pass('D-W2-04 exact reviewed obligation to native private Task with one-per-item receipt, review freeze and Chrome follow-up')
 }
 await roleEngine.review(a,handoffRun.id,{expected_revision:2,outcome:'unassigned',selected_projects:[]},op());
 await rejects(roleEngine.createConfirmedTask(a,hAdvisory.id,handoffPayload,op(),nativeTasks),409);
 await rejects(roleEngine.getObligationReviews(a,hAdvisory.id),409);
 pass('DP11 Chrome explicit confirmation creates native Task, stale review blocks subsequent creation');
 await q('UPDATE dice_tasks.projects SET archived_at=now(),revision=revision+1 WHERE id=$1',[P]);
 assert.equal((await proj.overview(a,P)).sections.calendar.items.length,2);
 await rejects(ci.setLink(a,e.id,P,{active:false,expected_revision:2,reason:'Archive denied'},op()),403);
 await rejects(mi.setLink(a,m1.id,P,{active:false,expected_revision:1,reason:'Archive denied'},op()),403);
 assert.equal((await engine.get(a,decision.id)).candidates.length,0);
 pass('K02 archive retains authorized historical links but prevents association writes and active suggestions');
 const via=await calendarProjectRoute(ci,{actor:a,method:'GET',url:new URL('http://localhost/api/phase2/v1/calendar/events/'+e.id+'/projects')});assert.ok(via.links.length>=1);
 const mailVia=await mailProjectRoute(mi,{actor:a,method:'GET',url:new URL('http://localhost/api/phase2/v1/mail/threads/'+thread+'/projects')});assert.ok(mailVia.projects.length>=1);
 pass('K03 module route adapters work against common registry');
 const phase2=createPhase2Routes({calendar:cal,mail,calendarLinks:ci,mailLinks:mi,milestones:createTaskMilestoneProjection(pool,{assertProjectAccess}),decision:roleEngine,nativeTasks,schemaCheck:async()=>true});
 assert.equal(await phase2.ready(),true);
 const dispatch=(actor,path,method='GET',data={},idempotencyKey)=>phase2.handle({actor,method,url:new URL('http://localhost/api/phase2/v1'+path),body:async()=>data,idempotencyKey});
 assert.ok((await dispatch(a,'/calendars')).calendars.some(x=>x.id===personal.id));
 assert.ok((await dispatch(a,'/mail/accounts')).mailboxes.some(x=>x.id===mb));
 await rejects(dispatch(null,'/mail/accounts'),401);
 await rejects(dispatch(outsider,'/mail/messages/'+m1.id),404);
 await rejects(dispatch(a,'/mail/messages/'+m1.id+'/state','PATCH',{expectedRevision:1,read:true}),400);
 await rejects(dispatch(a,'/unknown'),404);
 assert.equal((await dispatch(a,'/calendar/events/'+e.id+'/projects')).links.length,via.links.length);
 pass('H01 integrated route dispatch, fail-closed session and operation boundary, native source ACL');

 // Atomic Mail -> Calendar handoff with the common restricted transaction role.
 const eventProject=await registry.createProject(admin,{code:'HANDOFF-QA',name:'Handoff fixture',members:[a,b]});
 const hp=eventProject.project_id;
 const ownedCalendar=await cal.createCalendar(a,{name:'Handoff calendar',kind:'project',projectId:hp,zone:'Asia/Bangkok'},op());
 const hmail=await mail.ingestFixture(mb,{...mailData,remoteMessageId:'handoff-calendar-qa',subject:'Source for manually reviewed event'});
 const handoffLink=await mi.setLink(a,hmail.id,hp,{active:true,expected_revision:0,source_version:1,reason:'Fixture explicit relation'},op());
 const runtimeCalendar=createPostgresCalendar(runtimePool),runtimeMailLinks=createMailProjectLinks(runtimePool,{assertProjectAccess,assertMailSharePolicy:async(c,x)=>{if(denyPolicy.has(x.actor))throw Object.assign(Error('Fixture policy deny'),{status:403})}});
 const handoffs=createMailCalendarHandoffs(runtimePool,{calendar:runtimeCalendar,mailLinks:runtimeMailLinks,assertProjectAccess,authorizeEventSource:async(c,actor,id)=>{const x=await loadEvent(c,id,actor);if(!x.detail)throw Object.assign(Error('Not found'),{status:404})}});
 const eventInput={confirm:true,source_version:1,project_revision:1,relation_revision:handoffLink.revision,calendar_id:ownedCalendar.id,title:'User-entered private deadline',time};
 const route=(actor,data,key)=>mailCalendarHandoffRoute(handoffs,{actor,method:'POST',url:new URL('http://localhost/api/phase2/v1/mail/messages/'+hmail.id+'/projects/'+hp+'/calendar-events'),body:async()=>data,idempotencyKey:key});
 await rejects(route(a,{...eventInput,confirm:false},op()),400);
 await rejects(route(a,{...eventInput,project_revision:2},op()),409);
 await rejects(route(a,{...eventInput,calendar_id:personal.id},op()),409);
 await rejects(route(b,eventInput,op()),404);
 const taskHandoffs=createMailTaskHandoffs(runtimePool,{nativeTasks,mailLinks:runtimeMailLinks,assertProjectAccess});
 const taskData={confirm:true,acknowledgeExisting:true,source_version:1,project_revision:1,relation_revision:handoffLink.revision,category:eventProject.category_id,title:'Manually reviewed mail task',task_type:'action',due:new Date(Date.now()+86400000).toISOString()};
 await rejects(taskHandoffs.create(a,hmail.id,hp,{...taskData,category:p1.category_id},op()),409);
 await rejects(taskHandoffs.create(a,hmail.id,hp,{...taskData,confirm:false},op()),400);
 const taskOp=op(),createdMailTask=await taskHandoffs.create(a,hmail.id,hp,taskData,taskOp);
 assert.equal((await taskHandoffs.create(a,hmail.id,hp,taskData,taskOp)).created_task_id,createdMailTask.created_task_id);
 await rejects(taskHandoffs.create(a,hmail.id,hp,{...taskData,title:'Changed'},taskOp),409);
 assert.equal((await taskHandoffs.get(a,createdMailTask.created_task_id)).source.object_id,hmail.id);
 await rejects(taskHandoffs.get(b,createdMailTask.created_task_id),404);
 const eventOp=op(),createdEvent=await route(a,eventInput,eventOp);
 assert.equal((await route(a,eventInput,eventOp)).id,createdEvent.id);
 await rejects(route(a,{...eventInput,title:'Changed input'},eventOp),409);
 assert.equal((await cal.getEvent(a,createdEvent.id)).visibility,'private');
 assert.equal((await cal.getEvent(a,createdEvent.id)).description,'');
 await rejects(cal.getEvent(b,createdEvent.id),404);
 assert.deepEqual((await handoffs.get(a,createdEvent.id)).source,{module:'mail',object_id:hmail.id,revision:1});
 await rejects(handoffs.get(b,createdEvent.id),404);
 denyPolicy.add(a);await rejects(handoffs.get(a,createdEvent.id),403);await rejects(route(a,eventInput,eventOp),403);denyPolicy.delete(a);
 await mi.setLink(a,hmail.id,hp,{active:false,expected_revision:1,reason:'Explicit unlink'},op());
 await rejects(handoffs.get(a,createdEvent.id),404);await rejects(route(a,eventInput,eventOp),404);
 await rejects(taskHandoffs.get(a,createdMailTask.created_task_id),404);await rejects(taskHandoffs.create(a,hmail.id,hp,taskData,taskOp),404);
 assert.equal((await nativeTasks.detail(a,createdMailTask.created_task_id)).task.title,taskData.title);
 await assert.rejects(runtimePool.query('DELETE FROM dice_mail.task_handoffs'),{code:'42501'});
 pass('J37 atomic reviewed Mail -> native Task, replay, exact category and source revocation, immutable provenance');

 assert.equal((await cal.getEvent(a,createdEvent.id)).title,eventInput.title);
 assert.equal((await one('SELECT count(*)::int n FROM dice_mail.calendar_handoffs')).n,1);
 await assert.rejects(runtimePool.query('DELETE FROM dice_mail.calendar_handoffs'),{code:'42501'});
 pass('K11 Mail -> Calendar atomic private event, exact source/relation/project revision, replay, native ACL, revocation and immutable provenance');
 // Verify the actual combined fixture archive, including the new typed handoff
 // and shared AI budget, not just the former baseline schema.
 assert.match(name,/^dice-project-qa-[a-f0-9]{12}$/);
 const restoredName='dice_project_restore_fixture',archive='/tmp/dice-project-restore-fixture.pgdump';
 const tableList=async db=>(await db.query("SELECT schemaname,tablename FROM pg_tables WHERE schemaname='public' OR schemaname LIKE 'dice_%' ORDER BY schemaname,tablename")).rows;
 const digest=async(db,t)=>{const quoted=x=>'"'+x.replaceAll('"','""')+'"';const rows=(await db.query('SELECT to_jsonb(t)::text AS row FROM '+quoted(t.schemaname)+'.'+quoted(t.tablename)+' t ORDER BY to_jsonb(t)::text COLLATE "C"')).rows;return [rows.length,createHash('sha256').update(JSON.stringify(rows.map(r=>r.row))).digest('hex')]};
 const tables=await tableList(pool),before=[];for(const t of tables)before.push(await digest(pool,t));
 await run('docker',['exec',name,'pg_dump','-U','postgres','-d','dice_project_fixture','-Fc','-f',archive],{timeout:30000});
 await run('docker',['exec',name,'createdb','-U','postgres',restoredName],{timeout:10000});
 await run('docker',['exec',name,'pg_restore','-U','postgres','-d',restoredName,'--exit-on-error',archive],{timeout:40000});
 const restored=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:restoredName,user:'postgres',password,max:2,connectionTimeoutMillis:2000});
 const restoredRuntime=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:restoredName,user:'dice_runtime',password:runtimePassword,max:2,connectionTimeoutMillis:2000});
 try{
  assert.deepEqual(await tableList(restored),tables);
  for(const [i,t] of tables.entries())assert.deepEqual(await digest(restored,t),before[i],t.schemaname+'.'+t.tablename);
  assert.equal((await createPostgresTasks(restoredRuntime).detail(a,createdTask.created_task_id)).task.title,handoffPayload.title);
  assert.equal((await createPostgresCalendar(restoredRuntime).getEvent(a,createdEvent.id)).title,eventInput.title);
  await rejects(createPostgresCalendar(restoredRuntime).getEvent(b,createdEvent.id),404);
  assert.equal((await createAiBudget(restoredRuntime,{dailyCalls:2,monthlyCalls:2,clock:()=>new Date('2026-12-06T02:00:00Z')}).status()).reserved.daily,2);
  await assert.rejects(restoredRuntime.query('DELETE FROM dice_mail.calendar_handoffs'),{code:'42501'});
  const recoveredTasks=createPostgresTasks(restoredRuntime),recoveredMail=createPostgresMail(restored,{attachmentCipher});
  assert.equal(await recoveredTasks.ready(),true);
  assert.equal((await recoveredTasks.detail(a,createdTask.created_task_id)).task.title,handoffPayload.title);
  await rejects(recoveredTasks.detail(b,createdTask.created_task_id),404);
  assert.equal((await recoveredMail.getSharedAttachment(outsider,card.targetId,attachment.id)).base64,'YWJj');
  await rejects(recoveredMail.getAttachment(outsider,attached.id,attachment.id),404);
  await rejects(createPostgresMail(restored).getAttachment(a,attached.id,attachment.id),503);
  await assert.rejects(restoredRuntime.query("UPDATE dice_project_decision.task_handoffs SET source_hash=repeat('b',64)"),{code:'42501'});
  await assert.rejects(restored.query("DELETE FROM dice_calendar.event_versions"),{code:'23514'});
  const priv=await restoredRuntime.query("SELECT has_column_privilege(current_user,'dice_mail.chat_card_refs','kind','SELECT') AS marker,has_column_privilege(current_user,'dice_mail.chat_card_refs','source_ref','SELECT') AS source");
  assert.deepEqual(priv.rows[0],{marker:true,source:false});
  pass('R02 combined restore '+tables.length+' tables exact row SHA256, new handoff, AI budget and native ACL');
 }finally{await restoredRuntime.end();await restored.end()}
 console.log('PROJECT_INTEGRATION_FIXTURE_OK')
}finally{if(runtimePool)await runtimePool.end();if(pool)await pool.end();if(started)await run('docker',['rm','-f',name],{timeout:10000}).catch(()=>{})}
