// Scoped synthetic integration of native Mail, Tasks, Calendar and common Projects.
import assert from 'node:assert/strict';
import {randomUUID,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {createPostgresCalendar,loadEvent} from '../services/calendar/postgres-calendar.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {createMailTaskHandoffs} from '../services/mail/task-handoffs.mjs';
import {createMailCalendarHandoffs} from '../services/mail/calendar-handoffs.mjs';
import {createMailProjectLinks} from '../services/mail/project-links.mjs';
import {createCalendarProjectLinks} from '../services/calendar/project-links.mjs';
import {createProjectRegistry,assertProjectAccess} from '../services/projects/registry.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
const op=randomUUID,a='pc-fixture-owner',b='pc-fixture-member',admin='pc-fixture-admin';
const pass=s=>console.log('PASS '+s),rejects=(p,status)=>assert.rejects(p,{status});
await withIsolatedPcWebDatabase(process.argv[2],async({pool,openPool})=>{
 const q=(sql,args=[])=>pool.query(sql,args),one=async(sql,args=[])=>(await q(sql,args)).rows[0];
 const schema=async name=>q(await readFile(new URL('../infra/postgres/'+name+'.sql',import.meta.url),'utf8'));
 for(const name of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1','tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','tasks-description-v1'])await schema(name);
 const runtimePassword=randomBytes(24).toString('hex');await q("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+runtimePassword+"'");await q('CREATE ROLE dice_calendar_runtime NOLOGIN; CREATE ROLE dice_mail_runtime NOLOGIN');
 await schema('projects-links-schema-v1');for(const m of ['calendar','mail']){await schema(m+'-schema-v1');await schema(m+'-project-links-v1')}
 for(const n of ['calendar-recurrence-v1','mail-share-notes-v1','mail-draft-sources-v1','mail-attachments-v1','mail-attachment-encryption-v1'])await schema(n);await q('CREATE EXTENSION btree_gist');
 for(const n of ['calendar-resources-reminders-v1','calendar-recurrence-rule-updates-v1','calendar-resource-admin-v1','calendar-preferences-transfer-v1','calendar-approval-occurrence-v1','mail-personal-organization-v1','mail-notification-retry-v1','mail-attachment-scan-v1','mail-auto-share-v1','mail-folders-smart-v1','mail-native-card-v1','tasks-runtime-grants','calendar-event-checkin-v1','phase2-core-card-read-grants-v1'])await schema(n);
 // Same synthetic grants as the established combined integration fixture. Not production policy.
 await q('GRANT USAGE ON SCHEMA public TO dice_runtime;GRANT SELECT ON ALL TABLES IN SCHEMA public TO dice_runtime;GRANT UPDATE(enabled) ON public.employee_profiles TO dice_runtime;GRANT UPDATE(id) ON public.rooms,public.users TO dice_runtime;GRANT UPDATE(user_id) ON public.members TO dice_runtime;GRANT UPDATE(epoch) ON public.member_epochs TO dice_runtime;GRANT INSERT,UPDATE ON public.dice_core_stream TO dice_runtime');
 for(const m of ['calendar','mail'])await schema(m+'-project-links-grants');for(const n of ['mail-calendar-handoffs-v1','mail-task-handoffs-v1','calendar-related-records-v1'])await schema(n);
 for(const [id,role] of [[a,'member'],[b,'member'],[admin,'super_admin']]){await q('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);await q('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
 const registry=createProjectRegistry(pool),p=await registry.createProject(admin,{code:'PC-QA-01',name:'PC handoff QA',members:[a,b]}),p2=await registry.createProject(admin,{code:'PC-QA-02',name:'PC other QA',members:[a,b]});const P=p.project_id;
 const cal=createPostgresCalendar(pool),mail=createPostgresMail(pool),denyPolicy=new Set();
 const policy=async(c,x)=>{if(denyPolicy.has(x.actor))throw Object.assign(Error('Fixture policy deny'),{status:403})};
 const mi=createMailProjectLinks(pool,{assertProjectAccess,assertMailSharePolicy:policy});
 const mb=(await one("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture','fixture','owner','owner@example.test') RETURNING id",[a])).id;
 const m=await mail.ingestFixture(mb,{remoteMessageId:'pc-handoff-source',remoteThreadId:'pc-handoff-thread',receivedAt:'2026-12-13T02:00:00Z',sender:'sender@example.test',subject:'Private fixture source',bodyText:'Synthetic body must not be copied',recipients:{to:['owner@example.test'],bcc:['hidden@example.test']}});
 const l=await mi.setLink(a,m.id,P,{active:true,expected_revision:0,source_version:1,reason:'Fixture explicit review'},op());
 const owned=await cal.createCalendar(a,{name:'Fixture project calendar',kind:'project',projectId:P,zone:'Asia/Bangkok'},op());const personal=await cal.createCalendar(a,{name:'Fixture personal calendar',zone:'Asia/Bangkok'},op());
 const compose=runtime=>{const nativeTasks=createPostgresTasks(runtime),calendar=createPostgresCalendar(runtime),mailLinks=createMailProjectLinks(runtime,{assertProjectAccess,assertMailSharePolicy:policy}),calendarLinks=createCalendarProjectLinks(runtime,{assertProjectAccess});const task=createMailTaskHandoffs(runtime,{nativeTasks,mailLinks,assertProjectAccess}),event=createMailCalendarHandoffs(runtime,{calendar,mailLinks,assertProjectAccess,authorizeEventSource:async(c,actor,id)=>{if(!(await loadEvent(c,id,actor)).detail)throw Object.assign(Error('Unavailable'),{status:404})}});return {nativeTasks,calendar,mailLinks,calendarLinks,task,event,router:createPhase2Routes({calendar,mail:createPostgresMail(runtime),schemaCheck:async()=>true,calendarLinks,mailLinks,mailTaskHandoffs:task,mailCalendarHandoffs:event})}};
 const runtime=openPool('dice_runtime',runtimePassword),s=compose(runtime);assert.equal((await runtime.query('SELECT current_user AS actor')).rows[0].actor,'dice_runtime');
 assert.equal(await s.task.ready(),true);assert.equal(await s.event.ready(),true);pass('actual handoff migrations and runtime privileges');
 const due=new Date(Date.now()+86400000).toISOString(),time={allDay:false,zone:'Asia/Bangkok',startsAt:'2026-12-14T03:00:00Z',endsAt:'2026-12-14T04:00:00Z'};
 const base={confirm:true,source_version:1,project_revision:p.revision,relation_revision:l.revision};const td={...base,acknowledgeExisting:true,category:p.category_id,title:'Reviewed task',task_type:'action',due};const ed={...base,calendar_id:owned.id,title:'Reviewed calendar event',time};
 const call=(actor,kind,data,key)=>s.router.handle({actor,method:'POST',url:new URL('http://localhost/api/phase2/v1/mail/messages/'+m.id+'/projects/'+P+'/'+kind),body:async()=>data,idempotencyKey:key});
 await rejects(call(a,'tasks',{...td,category:p2.category_id},op()),409);await rejects(call(a,'calendar-events',{...ed,calendar_id:personal.id},op()),409);await rejects(call(b,'tasks',td,op()),404);await rejects(call(a,'tasks',{...td,confirm:false},op()),400);await rejects(call(a,'calendar-events',{...ed,confirm:false},op()),400);pass('invalid confirmation, wrong category/calendar and unauthorized actor denied');
 const taskOp=op(),eventOp=op();const [t1,t2]=await Promise.all([call(a,'tasks',td,taskOp),call(a,'tasks',td,taskOp)]);assert.equal(t1.created_task_id,t2.created_task_id);const [e1,e2]=await Promise.all([call(a,'calendar-events',ed,eventOp),call(a,'calendar-events',ed,eventOp)]);assert.equal(e1.id,e2.id);pass('concurrent same-operation replay returns one native object each');
 await rejects(call(a,'tasks',{...td,title:'changed'},taskOp),409);await rejects(call(a,'calendar-events',{...ed,title:'changed'},eventOp),409);
 for(const [table,where,params] of [['dice_mail.task_handoffs','actor_id=$1',[a]],['dice_mail.calendar_handoffs','actor_id=$1',[a]],['dice_tasks.items','category_id=$1',[p.category_id]],['dice_calendar.events','calendar_id=$1',[owned.id]]])assert.equal((await one('SELECT count(*)::int n FROM '+table+' WHERE '+where,params)).n,1,table);pass('native rows and immutable handoff records exactly one each');
 const reopened=compose(openPool('dice_runtime',runtimePassword));assert.equal((await reopened.nativeTasks.detail(a,t1.created_task_id)).task.title,td.title);const ev=await reopened.calendar.getEvent(a,e1.id);assert.equal(ev.title,ed.title);assert.equal(ev.description,'');assert.equal(ev.visibility,'private');assert.equal((await reopened.task.get(a,t1.created_task_id)).source.object_id,m.id);assert.equal((await reopened.event.get(a,e1.id)).source.object_id,m.id);pass('new independent connection pool reads persisted native objects and provenance');
 const overview=createProjectService(runtime,{adapters:{calendar:s.calendarLinks,mail:s.mailLinks}});const o=await overview.overview(a,P);assert.ok(o.sections.tasks.items.some(x=>x.object_id===t1.created_task_id));assert.ok(o.sections.calendar.items.some(x=>x.object_id===e1.id));assert.ok(o.sections.mail.items.some(x=>x.object_id===m.id));const other=await overview.overview(b,P);assert.equal(other.sections.tasks.items.length,0);assert.equal(other.sections.calendar.items.length,0);assert.equal(other.sections.mail.items.length,0);pass('common project ID aggregation and native privacy');
 // Inject a failure after native creation but before the provenance write commits.
 const snapshot=async()=>({counts:await Promise.all(['dice_tasks.items','dice_calendar.events','dice_mail.task_handoffs','dice_mail.calendar_handoffs'].map(async table=>[table,(await one('SELECT count(*)::int n FROM '+table)).n])),stream:(await q('SELECT * FROM public.dice_core_stream ORDER BY user_id')).rows});
 const before=await snapshot(),taskFault=op(),eventFault=op(),tdFault={...td,title:'Rollback reviewed task'},edFault={...ed,title:'Rollback reviewed event'};
 await q(`CREATE FUNCTION dice_mail.pc_fixture_abort_handoff() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'Synthetic provenance insertion failure' USING ERRCODE='P0001'; END $$`);
 await q('CREATE TRIGGER pc_fixture_abort_handoff BEFORE INSERT ON dice_mail.task_handoffs FOR EACH ROW EXECUTE FUNCTION dice_mail.pc_fixture_abort_handoff()');
 await q('CREATE TRIGGER pc_fixture_abort_handoff BEFORE INSERT ON dice_mail.calendar_handoffs FOR EACH ROW EXECUTE FUNCTION dice_mail.pc_fixture_abort_handoff()');
 try{
  await assert.rejects(call(a,'tasks',tdFault,taskFault),{code:'P0001'});assert.deepEqual(await snapshot(),before);
  await assert.rejects(call(a,'calendar-events',edFault,eventFault),{code:'P0001'});assert.deepEqual(await snapshot(),before);
 }finally{
  await q('DROP TRIGGER pc_fixture_abort_handoff ON dice_mail.task_handoffs');await q('DROP TRIGGER pc_fixture_abort_handoff ON dice_mail.calendar_handoffs');await q('DROP FUNCTION dice_mail.pc_fixture_abort_handoff()');
 }
 const tf=await call(a,'tasks',tdFault,taskFault),ef=await call(a,'calendar-events',edFault,eventFault);assert.equal((await call(a,'tasks',tdFault,taskFault)).created_task_id,tf.created_task_id);assert.equal((await call(a,'calendar-events',edFault,eventFault)).id,ef.id);
 const after=await snapshot();assert.deepEqual(after.counts,before.counts.map(([table,n])=>[table,n+1]));pass('forced provenance insertion failures roll back native objects and streams; same-operation retry succeeds once');
 await rejects(s.task.get(b,t1.created_task_id),404);await rejects(s.event.get(b,e1.id),404);denyPolicy.add(a);await rejects(s.task.get(a,t1.created_task_id),403);await rejects(s.event.get(a,e1.id),403);await rejects(call(a,'tasks',td,taskOp),403);await rejects(call(a,'calendar-events',ed,eventOp),403);denyPolicy.delete(a);pass('policy revocation hides links and rejects operation replay');
 await mi.setLink(a,m.id,P,{active:false,expected_revision:l.revision,reason:'Fixture unlink'},op());await rejects(s.task.get(a,t1.created_task_id),404);await rejects(s.event.get(a,e1.id),404);await rejects(call(a,'tasks',td,taskOp),404);await rejects(call(a,'calendar-events',ed,eventOp),404);assert.equal((await s.nativeTasks.detail(a,t1.created_task_id)).task.title,td.title);assert.equal((await s.calendar.getEvent(a,e1.id)).title,ed.title);pass('source unlink removes provenance access without deleting manually entered native work');
 await assert.rejects(runtime.query('DELETE FROM dice_mail.task_handoffs'),{code:'42501'});await assert.rejects(runtime.query('DELETE FROM dice_mail.calendar_handoffs'),{code:'42501'});pass('restricted runtime cannot delete provenance');
 console.log('PC_WEB_CROSS_MODULE_OK');
});
