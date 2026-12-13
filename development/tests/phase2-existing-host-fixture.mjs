import {createCalendarRelatedRecords} from '../services/calendar/related-records.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createPostgresTasks} from '../services/tasks/postgres-tasks.mjs';
import {createMailCalendarHandoffs} from '../services/mail/calendar-handoffs.mjs';
import {createMailTaskHandoffs} from '../services/mail/task-handoffs.mjs';
// Extension of the established disposable native Tasks fixture. No new
// identity mechanism, real accounts, provider access or operating-server state.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createPostgresCalendar,loadEvent} from '../services/calendar/postgres-calendar.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {publishTypedMailCard} from '../services/postgres-messages.mjs';
import {createCalendarProjectLinks} from '../services/calendar/project-links.mjs';
import {createTaskMilestoneProjection} from '../services/calendar/task-milestones.mjs';
import {createMailProjectLinks} from '../services/mail/project-links.mjs';
import {assertProjectAccess,createProjectRegistry} from '../services/projects/registry.mjs';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
export async function setupPhase2HostFixture({pool,runtimePool,owner,recipient}){
 const q=(sql,params=[])=>pool.query(sql,params),one=async(sql,params)=>(await q(sql,params)).rows[0];
 assert.equal((await one('SELECT current_database() AS db')).db,'dice_tasks_fixture');
 const schema=async f=>q(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 await q('CREATE ROLE dice_calendar_runtime NOLOGIN; CREATE ROLE dice_mail_runtime NOLOGIN; GRANT dice_calendar_runtime,dice_mail_runtime TO dice_runtime');
 await schema('meetings-schema-v1');if(!(await one("SELECT to_regclass('dice_projects.messenger_links') IS NOT NULL AS ok")).ok)await schema('projects-links-schema-v1');
 for(const m of ['calendar','mail']){await schema(m+'-schema-v1');await schema(m+'-runtime-grants');await schema(m+'-project-links-v1')}
 await schema('calendar-recurrence-v1');await q('CREATE EXTENSION btree_gist');await schema('calendar-resources-reminders-v1');
 for(const f of ['calendar-recurrence-rule-updates-v1','calendar-resource-admin-v1','calendar-preferences-transfer-v1','calendar-approval-occurrence-v1','calendar-event-checkin-v1','mail-share-notes-v1','mail-draft-sources-v1','mail-attachments-v1','mail-attachment-encryption-v1','mail-personal-organization-v1','mail-notification-retry-v1','mail-attachment-scan-v1','mail-auto-share-v1','mail-folders-smart-v1','mail-native-card-v1','phase2-core-card-read-grants-v1','calendar-project-links-grants','mail-project-links-grants'])await schema(f);
 await schema('mail-calendar-handoffs-v1');await schema('mail-task-handoffs-v1');await schema('calendar-related-records-v1');
 for(const f of ['calendar-view-options-v2','calendar-attendee-lifecycle-v2','calendar-event-references-v1','calendar-series-splits-v1','calendar-booking-offers-v1','calendar-checkin-challenges-v1','mail-auto-share-scope-v2','mail-draft-review-v2','mail-draft-format-uploads-v1'])await schema(f);
 const project=await createProjectRegistry(pool).createProject(owner,{code:'PHASE2-HOST-QA',name:'Fixture integrated project',members:[recipient]});
 const cal=createPostgresCalendar(pool),mail=createPostgresMail(pool,{publishCard:publishTypedMailCard});
 const ensured=await Promise.all(Array.from({length:4},()=>cal.ensurePersonal(owner)));assert.equal(new Set(ensured.map(x=>x.id)).size,1);assert.equal((await cal.listCalendars(owner)).calendars.length,1);assert.equal(ensured[0].ownerId,owner);await assert.rejects(cal.ensurePersonal('fixture-unknown-disabled'),{status:403});console.log('PASS H11 concurrent automatic personal calendar and authenticated owner isolation');
 const calendar=await cal.createCalendar(recipient,{name:'Fixture integrated Calendar',zone:'Asia/Bangkok'},randomUUID());
 const projectCalendar=await cal.createCalendar(recipient,{name:'Fixture project calendar',zone:'Asia/Bangkok',kind:'project',projectId:project.project_id},randomUUID());
 // Keep the pre-existing fixture away from the 10:15–15:00 interaction test slots at every execution hour.
 const fixtureDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const start=new Date(fixtureDay+'T18:00:00+07:00');
 const event=await cal.createEvent(recipient,calendar.id,{title:'Fixture integrated schedule',time:{allDay:false,zone:'Asia/Bangkok',startsAt:start.toISOString(),endsAt:new Date(+start+3600000).toISOString()}},randomUUID());
 const relatedEvent=await cal.createEvent(recipient,projectCalendar.id,{title:'Fixture related schedule',time:{allDay:false,zone:'Asia/Bangkok',startsAt:start.toISOString(),endsAt:new Date(+start+3600000).toISOString()}},randomUUID());
 const group='fixture-phase2-share-room',botRoom='fixture-phase2-bot-room',bot='fixture-phase2-mail-bot';
 await q("INSERT INTO public.users(id,name) VALUES($1,'Mail Assistant')",[bot]);
 await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture integrated share','group',$3),($2,'Fixture assistant','direct',$4)",[group,botRoom,owner,recipient]);
 await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$3),($1,$4),($2,$4),($2,$5)',[group,botRoom,owner,recipient,bot]);
 const relatedMessage='fixture-phase2-related-message',relatedMeeting=randomUUID();
 await q("INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,'Fixture related message',now())",[relatedMessage,group,recipient,randomUUID()]);
 const relatedEpoch=(await one('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[group,recipient])).epoch;
 await q("INSERT INTO public.dice_meetings(id,room_id,host_id,creator_id,operation_id,request_hash,title,kind,mode,state,starts_at) VALUES($1,$2,$3,$3,$4,'fixture','Fixture related meeting','meeting','video','scheduled',$5)",[relatedMeeting,group,recipient,randomUUID(),start.toISOString()]);
 await q("INSERT INTO public.dice_meeting_members(meeting_id,user_id,membership_epoch,media_id,role,state) VALUES($1,$2,$3,$4,'host','invited')",[relatedMeeting,recipient,relatedEpoch,randomUUID()]);
 const commonMessage=await createProjectService(pool,{registry:createProjectRegistry(pool),messengerLinks:true}).messengerLink(recipient,project.project_id,{kind:'message',room_id:group,message_id:relatedMessage,source_revision:0,active:true,expected_revision:0,reason:'Fixture explicit'});
 const calendarRelated=createCalendarRelatedRecords(runtimePool);
 await q('INSERT INTO dice_mail.bot_rooms(user_id,room_id,bot_actor_id) VALUES($1,$2,$3)',[recipient,botRoom,bot]);
 const mailbox=async who=>(await one("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture','phase2-host',$1,$2) RETURNING id",[who,who+'@example.test'])).id;
 const senderBox=await mailbox(owner),receiverBox=await mailbox(recipient);
 await q('INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified) VALUES($1,$2,true)',[receiverBox,recipient+'@example.test']);
 const mailInput=(subject,bodyText)=>({remoteMessageId:randomUUID(),remoteThreadId:randomUUID(),receivedAt:new Date().toISOString(),sender:'fixture@example.test',subject,bodyText,recipients:{to:['fixture@example.test']},folder:'inbox'});
 const sharedSubject='Fixture integrated shared email',sharedBody='Fixture shared email content';
 const source=await mail.ingestFixture(senderBox,mailInput(sharedSubject,sharedBody));
 const epoch=(await one('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[group,owner])).epoch;
 const share=await mail.shareMail(owner,source.id,{sourceVersion:1,targets:[{roomId:group,membershipEpoch:epoch}],confirmScope:true},randomUUID());
 const botSubject='Fixture integrated assistant email',botBody='Fixture assistant private content';
 const incoming=await mail.ingestFixture(receiverBox,mailInput(botSubject,botBody));
 assert.ok(incoming.notificationId);
 const posted=await mail.publishNotification(incoming.notificationId);assert.equal(posted.state,'posted');
 const ci=createCalendarProjectLinks(runtimePool,{assertProjectAccess}),mi=createMailProjectLinks(runtimePool,{assertProjectAccess,assertMailSharePolicy:async(c,x)=>{if(x.actor!==recipient||x.mailboxId!==receiverBox)throw Object.assign(Error('Fixture scope denied'),{status:403})}});
 await mi.setLink(recipient,incoming.id,project.project_id,{active:true,expected_revision:0,source_version:1,reason:'Host fixture'},randomUUID());
 const nativeTasks=createPostgresTasks(runtimePool,{clock:()=>new Date('2026-12-06T03:00:00Z')});
 const mailTaskHandoffs=createMailTaskHandoffs(runtimePool,{nativeTasks,mailLinks:mi,assertProjectAccess});
 const mailCalendarHandoffs=createMailCalendarHandoffs(runtimePool,{calendar:createPostgresCalendar(runtimePool),mailLinks:mi,assertProjectAccess,authorizeEventSource:async(c,actor,id)=>{const x=await loadEvent(c,id,actor);if(!x.detail)throw Object.assign(Error('Unavailable'),{status:404})}});

 const projection=createTaskMilestoneProjection(runtimePool,{assertProjectAccess});
 const phase2=createPhase2Routes({calendar:cal,mail,calendarLinks:ci,mailLinks:mi,milestones:projection,mailTaskHandoffs,mailCalendarHandoffs,calendarRelated,schemaCheck:async()=>!!(await one("SELECT to_regclass('dice_mail.chat_card_refs') IS NOT NULL AND to_regclass('dice_calendar.event_checkins') IS NOT NULL AS ok")).ok,chatTargets:async actor=>(await q("SELECT r.id,r.name,e.epoch FROM public.rooms r JOIN public.member_epochs e ON e.room_id=r.id WHERE e.user_id=$1 AND NOT EXISTS(SELECT 1 FROM public.group_policies p WHERE p.room_id=r.id AND p.restrict_sharing=1) AND NOT EXISTS(SELECT 1 FROM dice_mail.bot_rooms b WHERE b.room_id=r.id)",[actor])).rows.map(r=>({id:r.id,name:r.name,membershipEpoch:r.epoch}))});
 return {phase2,projectId:project.project_id,relatedEventId:relatedEvent.id,relatedEventTime:relatedEvent.time,relatedMessageId:commonMessage.id,relatedMeetingId:relatedMeeting,verifyRelated:async()=>{const v=await calendarRelated.list(recipient,relatedEvent.id);assert.equal(v.items.length,2);return v},projectCalendarId:projectCalendar.id,categoryId:project.category_id,verifyTask:async()=>{const r=await one("SELECT h.task_id,i.title FROM dice_mail.task_handoffs h JOIN dice_tasks.items i ON i.id=h.task_id WHERE h.message_id=$1",[incoming.id]);assert.equal(r.title,'Fixture reviewed mail task');return r.task_id},verifyEvent:async()=>{const r=await one("SELECT h.event_id,e.title,e.visibility FROM dice_mail.calendar_handoffs h JOIN dice_calendar.events e ON e.id=h.event_id WHERE h.message_id=$1",[incoming.id]);assert.equal(r.title,'Fixture reviewed mail event');assert.equal(r.visibility,'private');return r.event_id},projectAdapters:{calendar:ci,mail:mi},calendarId:calendar.id,eventId:event.id,sharedSubject,sharedBody,botSubject,botBody,group,botRoom,sourceId:source.id,shareId:share.targetId,chatMessageId:share.chatMessageId,botChatId:posted.chatMessageId,revoke:()=>mail.revokeShare(owner,share.targetId,{expectedRevision:1},randomUUID())}
}
export async function checkPhase2Workspace(page,f){
 // Uses the already authenticated browser page owned by the existing test.
 const {checkSharedRail}=await import('./lead-shared-rail-browser.mjs');await checkSharedRail(page,{phase2:true});
 await page.locator('#nav-projects').click();const projectWorkspace=page.locator('#phase2-workspace.dice-execution');await projectWorkspace.locator('.execution-project-row[data-project-id='+JSON.stringify(f.projectId)+']').click();await projectWorkspace.locator('nav').getByRole('button',{name:'Plan',exact:true}).click();await projectWorkspace.getByRole('table').getByText('Lead integrated phase', {exact:true}).waitFor();assert.equal(await projectWorkspace.getByRole('button',{name:'Add phase',exact:true}).count(),0);await projectWorkspace.locator('nav').getByRole('button',{name:'Overview',exact:true}).click();await projectWorkspace.getByRole('heading',{name:'Recorded states',exact:true}).waitFor();console.log('PASS LEAD_K authenticated Projects navigation, canonical member project and plan, dashboard, manager control hidden');
 if(f.v020Policy){await projectWorkspace.locator('.execution-more-menu summary').click();await projectWorkspace.getByRole('button',{name:'Contract drafts',exact:true}).click();await projectWorkspace.getByText('LEAD-020-IN',{exact:true}).waitFor();assert.equal(await projectWorkspace.getByRole('button',{name:'Add contract draft',exact:true}).count(),0);await projectWorkspace.getByRole('row').filter({hasText:'LEAD-020-IN'}).getByRole('button',{name:'Reported finance ledger',exact:true}).click();await projectWorkspace.getByText('IN-ALLOC',{exact:true}).waitFor();assert.equal(await projectWorkspace.getByRole('button',{name:'Add reported record',exact:true}).count(),0);await projectWorkspace.locator('.execution-more-menu summary').click();await projectWorkspace.getByRole('button',{name:'Cross-project workload',exact:true}).click();await projectWorkspace.getByRole('table').filter({hasText:'Work date'}).waitFor();const daily=projectWorkspace.locator('.mono-daily-utilization');await daily.waitFor();assert.equal(await daily.locator('.mono-daily-utilization-day').count(),7);assert.equal(await daily.locator('.mono-daily-utilization-lane').count(),21);assert.ok(await daily.locator('.mono-daily-utilization-lane[data-known=true]').count()>0);
 const workDay=projectWorkspace.getByLabel('Work date',{exact:true});await workDay.fill('2026-12-06');await workDay.dispatchEvent('change');await daily.locator('.mono-daily-utilization-day').filter({hasText:'2026-12-06'}).waitFor();
 const positive=daily.locator('.mono-daily-utilization-day').filter({hasText:'2026-12-06'});
 for(const [kind,n] of [['available','7.00'],['planned','9.00'],['actual','3.00']]){const bar=positive.locator('[data-kind='+kind+']');await bar.locator('small').getByText(n,{exact:true}).waitFor();assert.ok(parseFloat(await bar.locator('span').evaluate(e=>e.style.width))>0)}
 assert.ok(await daily.locator('.mono-daily-utilization-lane[data-known=false]').count()>0);if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/project-daily-utilization.png'});console.log('PASS PROJECT_DAILY_UTILIZATION recorded daily values and explicit unknowns');await f.v020Policy.revokeReader();await projectWorkspace.locator('.execution-more-menu summary').click();await projectWorkspace.getByRole('button',{name:'Contract drafts',exact:true}).click();await projectWorkspace.getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();assert.equal(await projectWorkspace.getByText('LEAD-020-IN',{exact:true}).count(),0);console.log('PASS V020_POLICY_UI authorized finance reader, reported ledger, own workload, revoked finance data removed');
  await projectWorkspace.locator('[data-mono-area=analytics]').click();await projectWorkspace.locator('[data-rea-view=firmUtilization]').click();
  const start=projectWorkspace.getByLabel('Start month',{exact:true}),period=projectWorkspace.getByLabel('Months',{exact:true});
  await start.fill('2026-11');await period.selectOption('1');await projectWorkspace.getByRole('button',{name:'Apply period',exact:true}).click();
  const kpi=projectWorkspace.locator('.mono-util-kpis');await kpi.locator('[data-metric=util] strong').getByText('50%',{exact:true}).waitFor();
  const chart=projectWorkspace.locator('.mono-util-month-chart');assert.equal(await chart.locator('[data-month="2026-11"] rect[data-series=billable]').getAttribute('data-minutes'),'900');assert.equal(await chart.locator('[data-month="2026-11"] [data-series=util]').getAttribute('data-rate'),'50');
  await chart.locator('[data-month="2026-11"]').focus();await chart.locator('.mono-util-point-detail').getByText(/2026-11.*Approved project hours: 15/).waitFor();
  if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/monthly-utilization-positive.png'});
  await start.fill('2026-12');await period.selectOption('1');await projectWorkspace.getByRole('button',{name:'Apply period',exact:true}).click();await kpi.locator('[data-metric=util] strong').getByText('Unknown',{exact:true}).waitFor();
  assert.equal(await chart.locator('[data-month="2026-12"] rect[data-series=billable]').getAttribute('data-minutes'),'180');assert.equal(await chart.locator('[data-series=util]').count(),0);
  if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/monthly-utilization-unknown.png'});
  await start.fill('2026-10');await projectWorkspace.getByRole('button',{name:'Apply period',exact:true}).click();await projectWorkspace.getByText('No recorded approved hours',{exact:true}).waitFor();
  assert.equal(await chart.locator('rect[data-series]').count(),0);
  await projectWorkspace.getByLabel('Period preset',{exact:true}).selectOption('6');await chart.locator('[data-month]').last().waitFor();assert.equal(await chart.locator('[data-month]').count(),6);assert.equal(await period.inputValue(),'6');
  const groupScope=projectWorkspace.getByLabel('Workforce scope',{exact:true});await f.v020Policy.grantWorkforce();await groupScope.selectOption('granted');await projectWorkspace.getByText('Authorized people: 2',{exact:true}).waitFor();
  if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/monthly-utilization-granted.png'});
  await f.v020Policy.revokeWorkforce();await projectWorkspace.getByRole('button',{name:'Apply period',exact:true}).click();await projectWorkspace.getByText('Unavailable or changed. Refresh and review.',{exact:true}).waitFor();assert.equal(await chart.count(),0);
  await groupScope.selectOption('own');await projectWorkspace.getByText('Authorized people: 1',{exact:true}).waitFor();console.log('PASS UTILIZATION_GRANTED_BROWSER authorized aggregate, revoked data cleared, own scope restored');
  console.log('PASS UTILIZATION_BROWSER positive, unknown, empty, period selection and accessible exact-value chart')
 }
 await page.locator('#nav-calendar').click();
 await page.locator('#phase2-workspace').getByText('Fixture integrated Calendar',{exact:true}).waitFor();
 await page.locator('#nav-mail').click();
 await page.locator('.dm-row').filter({hasText:f.botSubject}).waitFor();
 await page.locator('.dm-row').filter({hasText:f.botSubject}).click();
 await page.locator('.dm-reader').getByText(f.botBody,{exact:true}).waitFor();
 console.log('PASS H02 authenticated DICE host Calendar and Mail navigation and mailbox reader');
 const toolbar=page.locator('.dm-reader-actions');
 assert.ok(await toolbar.locator('button.dm-reader-icon').count()>=6);
 for(const control of await toolbar.locator('.dm-reader-icon').all()){
  assert.ok(await control.getAttribute('aria-label'));assert.equal(await control.locator('svg').count(),1);
  const box=await control.boundingBox();assert.ok(box&&box.width<=33&&box.height<=33,JSON.stringify(box))
 }
 const move=toolbar.locator('summary.dm-reader-icon');await move.focus();await move.press('Enter');
 await toolbar.locator('.dm-reader-more[open] .dm-reader-menu').waitFor();
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/mail-reader-move-menu.png'});
 await page.keyboard.press('Escape');await toolbar.locator('.dm-reader-more[open]').waitFor({state:'detached'});
 assert.equal(await move.evaluate(el=>el===document.activeElement),true);
 if(process.env.DICE_REA_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/mail-reader-compact-toolbar.png'});
 console.log('PASS MAIL_COMPACT_TOOLBAR accessible icon controls, menu keyboard open/close and focus return');
 const {captureMailParity}=await import('./rea-parity-capture.mjs');await captureMailParity(page);
 const popupPromise=page.waitForEvent('popup');await page.getByRole('button',{name:'Compose in new window',exact:true}).click();const mailPopup=await popupPromise;mailPopup.setDefaultTimeout(15000);
 try{const ed=mailPopup.locator('#mail-dedicated-compose dialog.dm-native-compose[open]');await ed.waitFor();assert.equal(await mailPopup.evaluate(()=>window.opener===null&&savedWebSession()===''),true);
  assert.equal(await mailPopup.locator('#app').isVisible(),false);
  await ed.getByLabel('To',{exact:true}).fill('fixture-recipient@example.test');await ed.getByLabel('Subject',{exact:true}).fill('Synthetic independent composer');await ed.getByLabel('Message',{exact:true}).fill('Independent draft fixture');
  if(process.env.DICE_REA_CAPTURE_DIR)await mailPopup.screenshot({path:process.env.DICE_REA_CAPTURE_DIR+'/mail-independent-composer.png'});
  const closed=mailPopup.waitForEvent('close',{timeout:15000});await ed.getByRole('button',{name:'Save draft',exact:true}).click();await closed;
 }finally{if(!mailPopup.isClosed())await mailPopup.close()}
 await page.locator('.dm-folders').getByRole('button',{name:'Drafts',exact:true}).click();await page.locator('.dm-row').filter({hasText:'Synthetic independent composer'}).waitFor();
 await page.locator('.dm-folders').getByRole('button',{name:'Inbox',exact:true}).click();
 console.log('PASS MAIL_INDEPENDENT_COMPOSER separate authenticated browser window, no token in tab storage and persisted draft');

 const {checkSharedSettings}=await import('./phase2-shared-settings-browser.mjs');await checkSharedSettings(page);
 await page.locator('#nav-messages').click();
 await page.locator('[data-room="'+f.group+'"]').first().click();
 const card=page.locator('.dice-native-mail-card .dm-card[data-kind=share]').filter({hasText:f.sharedSubject});
 await card.waitFor();
 const sizes=[];
 const timelineWidths=new Map();
 const timelineWidth=()=>page.locator('#timeline').evaluate(el=>{
  const style=getComputedStyle(el);
  return el.clientWidth-parseFloat(style.paddingInlineStart)-parseFloat(style.paddingInlineEnd);
 });
 for(const [width,expectedCardWidth] of [[1788,607],[1600,607],[1400,497],[1200,300],[1000,259]]){
  await page.setViewportSize({width,height:653});
  await page.waitForFunction(()=>document.querySelector('.dice-native-mail-card .dm-card-title')?.getBoundingClientRect().width>0);
  const box=await card.boundingBox();assert.ok(box&&box.width>=180&&box.x>=0&&box.x+box.width<=width+2,JSON.stringify({width,box}));
  assert.equal(Math.round(box.width),expectedCardWidth,`H03 card width at ${width}px`);
  sizes.push({width,cardWidth:Math.round(box.width),cardHeight:Math.round(box.height)});
  timelineWidths.set(width,await timelineWidth());
 }
 console.log('H03 measured '+JSON.stringify(sizes));

 // Recreate the two narrow timeline widths using the real divider at 1400px.
 const originalViewport=page.viewportSize(),splitter=page.locator('#list-divider');
 const resized=[];
 try{
  await page.setViewportSize({width:1400,height:653});
  let columnWidth=await timelineWidth();
  assert.equal(columnWidth,timelineWidths.get(1400));
  for(const [baseline,expectedCardWidth] of [[1200,300],[1000,259]]){
   const targetWidth=timelineWidths.get(baseline),delta=columnWidth-targetWidth;
   const divider=await splitter.boundingBox();
   assert.ok(delta>0&&divider,`H03 splitter can narrow the timeline to ${targetWidth}px`);
   const x=divider.x+divider.width/2,y=divider.y+100;
   await page.mouse.move(x,y);
   await page.mouse.down();
   await page.mouse.move(x+delta,y,{steps:10});
   await page.mouse.up();
   columnWidth=await timelineWidth();
   const geometry=await card.evaluate(el=>({viewportWidth:innerWidth,cardWidth:Math.round(el.getBoundingClientRect().width)}));
   assert.equal(geometry.viewportWidth,1400);
   assert.ok(Math.abs(columnWidth-targetWidth)<=1,JSON.stringify({columnWidth,targetWidth}));
   assert.equal(geometry.cardWidth,expectedCardWidth,JSON.stringify({columnWidth,...geometry}));
   resized.push({columnWidth,...geometry});
  }
 }finally{
  await splitter.press('Home');
  await page.setViewportSize(originalViewport);
 }
 assert.equal(await timelineWidth(),timelineWidths.get(originalViewport.width));
 console.log('PASS H03 shared card follows the timeline at fixed viewport '+JSON.stringify(resized));
 await card.getByRole('button',{name:f.sharedSubject,exact:true}).click();
 await page.locator('dialog[open]').getByText(f.sharedBody,{exact:true}).waitFor();
 await f.revoke();
 await page.waitForFunction(()=>!document.querySelector('.dice-native-mail-card dialog[open]')&&!!document.querySelector('.dice-native-mail-card .dm-card-unavailable'),{},{timeout:15000});
 assert.equal(await page.getByText(f.sharedBody,{exact:true}).count(),0);
 console.log('PASS H03 authenticated shared card responsive viewport and revocation '+JSON.stringify(sizes));
 await page.locator('[data-room="'+f.botRoom+'"]').first().click();
 const botCard=page.locator('.dice-native-mail-card .dm-card').filter({hasText:f.botSubject});
 await botCard.getByRole('button',{name:'Share to chat',exact:true}).click();
 const picker=page.locator('.dm-share-picker[open]');
 await picker.getByRole('checkbox',{name:'Fixture integrated share',exact:true}).check();
 await picker.getByRole('button',{name:'Share to chat',exact:true}).click();
 await picker.waitFor({state:'hidden'});
 await page.locator('[data-room="'+f.group+'"]').first().click();
 await page.locator('.dice-native-mail-card').getByRole('button',{name:f.botSubject,exact:true}).waitFor();
 console.log('PASS H05 Mail Assistant directly shares a reviewed message to selected native chat');
 await page.locator('[data-room="'+f.botRoom+'"]').first().click();
 await page.locator('.dice-native-mail-card').getByRole('button',{name:f.botSubject,exact:true}).click();
 await page.locator('.dm-reader').getByText(f.botBody,{exact:true}).waitFor();
 console.log('PASS H04 authenticated Mail Assistant deep link');
 await page.setViewportSize({width:1500,height:900});
 await page.getByRole('button',{name:'Project mail',exact:true}).click();
 await page.locator('dialog[open]').getByLabel('Project',{exact:true}).selectOption(f.projectId);
 await page.getByRole('button',{name:f.botSubject+' · Source version 1',exact:true}).click();
 await page.locator('.dm-reader h2').getByText(f.botSubject,{exact:true}).waitFor();
 await page.getByRole('button',{name:'Project links',exact:true}).click();
 await page.getByRole('button',{name:'Create project task',exact:true}).click();
 let form=page.locator('dialog[open]');
 await form.getByLabel('Title',{exact:true}).fill('Fixture reviewed mail task');
 await form.getByLabel('Task category',{exact:true}).selectOption(f.categoryId);
 await form.getByLabel('Deadline (Vietnam time)',{exact:true}).fill('2026-12-07T15:00');
 await form.getByLabel('I reviewed the source and entered details. The new item will be private.',{exact:true}).check();
 await form.getByLabel('I reviewed existing work.',{exact:true}).check();
 await form.getByRole('button',{name:'Confirm creation',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#app').dataset.nav==='tasks');
 const taskId=await f.verifyTask();assert.ok(taskId);
 await page.locator('#nav-mail').click();
 await page.locator('.dm-row').filter({hasText:f.botSubject}).click();
 await page.getByRole('button',{name:'Project links',exact:true}).click();
 await page.getByRole('button',{name:'Create project event',exact:true}).click();
 form=page.locator('dialog[open]');
 await form.getByLabel('Title',{exact:true}).fill('Fixture reviewed mail event');
 await form.getByLabel('Calendar',{exact:true}).selectOption(f.projectCalendarId);
 await form.getByLabel('Start (Vietnam time)',{exact:true}).fill('2026-12-07T15:00');
 await form.getByLabel('End (Vietnam time)',{exact:true}).fill('2026-12-07T16:00');
 await form.getByLabel('I reviewed the source and entered details. The new item will be private.',{exact:true}).check();
 await form.getByRole('button',{name:'Confirm creation',exact:true}).click();
 await page.waitForFunction(()=>document.querySelector('#app').dataset.nav==='calendar');
 assert.ok(await f.verifyEvent());
 console.log('PASS H06 authenticated project mail lookup, explicit native Task and Calendar creation, immutable source provenance');
 for(const [lang,calLabel,mailLabel,projectLabel] of [['ko','일정','메일','프로젝트'],['vi','Lịch','Thư','Dự án'],['en','Calendar','Mail','Project']]){
  await page.evaluate(l=>setUiPreference('language',l),lang);
  await page.locator('#nav-calendar').getByText(calLabel,{exact:true}).waitFor();
  await page.locator('.dc-sidebar').getByLabel(projectLabel,{exact:true}).selectOption(f.projectId);
  await page.locator('#nav-mail').click();
  await page.locator('#nav-mail').getByText(mailLabel,{exact:true}).waitFor();
  await page.locator('.dm-row').filter({hasText:f.botSubject}).waitFor();
  await page.locator('#nav-calendar').click();
 }
 console.log('PASS H07 native project Calendar and Mail language switches KR/VI/EN');
 const workspace=page.locator('#phase2-workspace');
 const calendarGrid=workspace.locator('.dc-grid:visible');
 const eventId=JSON.stringify(f.relatedEventId);
 const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'});
 const startDay=dayFormat.format(new Date(f.relatedEventTime.startsAt));
 const lastDay=dayFormat.format(new Date(Date.parse(f.relatedEventTime.endsAt)-1));
 const projectionDays=[...new Set([startDay,lastDay])];
 const selectRelatedProjection=async()=>{
  await workspace.locator('.dc-sidebar').getByLabel('Project',{exact:true}).selectOption(f.projectId);
  const days=calendarGrid.locator('.dc-day');
  await days.last().waitFor();
  const startCell=calendarGrid.locator('.dc-day[data-date='+JSON.stringify(startDay)+']');
  if(!await startCell.count()){
   await workspace.locator('.dc-mini-grid').getByRole('button',{name:startDay,exact:true}).click();
  }
  const eventSelector='button.dc-event[data-event-id='+eventId+']';
  const startProjection=startCell.locator(eventSelector);
  await startProjection.waitFor();
  const displayedDays=await days.evaluateAll(cells=>cells.map(cell=>cell.dataset.date));
  const projections=await calendarGrid.locator('.dc-day '+eventSelector+':visible').evaluateAll(buttons=>buttons.map(button=>({
   date:button.closest('.dc-day').dataset.date,title:button.textContent
  })));
  // A midnight split can also cross a week boundary.
  const expectedDays=projectionDays.filter(date=>date>=displayedDays[0]&&date<=displayedDays.at(-1));
  assert.deepEqual(projections.map(projection=>projection.date),expectedDays);
  for(const {title} of projections)assert.match(title,/ · Fixture related schedule$/);
  return startProjection;
 };
 for(const theme of ['dark','light']){
  await page.evaluate(v=>setUiPreference('theme',v),theme);
  await page.waitForFunction(v=>document.documentElement.dataset.theme===v,theme);
  await selectRelatedProjection();
  assert.ok(await calendarGrid.isVisible());
  await page.locator('#nav-mail').click();
  await page.getByRole('button',{name:'Project mail',exact:true}).waitFor();
  await page.getByRole('button',{name:'Project mail',exact:true}).click();
  await page.locator('dialog[open]').getByLabel('Project',{exact:true}).selectOption(f.projectId);
  await page.getByRole('button',{name:f.botSubject+' · Source version 1',exact:true}).waitFor();
  await page.locator('dialog[open]').getByRole('button',{name:'Close',exact:true}).click();
  await page.locator('#nav-calendar').click();
 }
 console.log('PASS H08 authenticated project picker and mail search in light/dark theme');
 await (await selectRelatedProjection()).click();
 const eventDetail=workspace.locator('dialog.dc-event-detail[open][data-event-source='+eventId+']');
 await eventDetail.getByRole('button',{name:'Related work, meetings and deliverables',exact:true}).click();
 const linkDialog=page.locator('dialog[open]');
 await linkDialog.getByLabel('Select source',{exact:true}).selectOption(f.relatedMessageId);
 await linkDialog.getByText('Reason',{exact:true}).locator('..').locator('input').fill('Fixture message link');
 await linkDialog.getByRole('button',{name:'Save',exact:true}).click();
 await linkDialog.getByRole('button',{name:/messenger · Fixture integrated share/}).waitFor();
 await linkDialog.getByLabel('Source type',{exact:true}).selectOption('meetings');
 await linkDialog.getByLabel('Select source',{exact:true}).selectOption(f.relatedMeetingId);
 await linkDialog.getByText('Reason',{exact:true}).locator('..').locator('input').fill('Fixture meeting link');
 await linkDialog.getByRole('button',{name:'Save',exact:true}).click();
 await linkDialog.getByRole('button',{name:/meetings · Fixture related meeting/}).waitFor();
 await f.verifyRelated();
 await linkDialog.getByRole('button',{name:/messenger · Fixture integrated share/}).click();
 await page.waitForFunction(()=>document.querySelector('#app').dataset.nav==='messages');
 console.log('PASS H09 authenticated related-record linking for Messenger/Meetings and native message navigation');


 await page.setViewportSize({width:1500,height:900});
 await page.locator('#nav-tasks').click();
}
