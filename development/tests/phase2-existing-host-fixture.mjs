// Extension of the established disposable native Tasks fixture. No new
// identity mechanism, real accounts, provider access or operating-server state.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createPostgresCalendar} from '../services/calendar/postgres-calendar.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {publishTypedMailCard} from '../services/postgres-messages.mjs';
import {createCalendarProjectLinks} from '../services/calendar/project-links.mjs';
import {createTaskMilestoneProjection} from '../services/calendar/task-milestones.mjs';
import {createMailProjectLinks} from '../services/mail/project-links.mjs';
import {assertProjectAccess} from '../services/projects/registry.mjs';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
export async function setupPhase2HostFixture({pool,runtimePool,owner,recipient}){
 const q=(sql,params=[])=>pool.query(sql,params),one=async(sql,params)=>(await q(sql,params)).rows[0];
 assert.equal((await one('SELECT current_database() AS db')).db,'dice_tasks_fixture');
 const schema=async f=>q(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 await q('CREATE ROLE dice_calendar_runtime NOLOGIN; CREATE ROLE dice_mail_runtime NOLOGIN');
 await schema('meetings-schema-v1');await schema('projects-links-schema-v1');
 for(const m of ['calendar','mail']){await schema(m+'-schema-v1');await schema(m+'-project-links-v1')}
 await schema('calendar-recurrence-v1');await q('CREATE EXTENSION btree_gist');await schema('calendar-resources-reminders-v1');
 for(const f of ['calendar-recurrence-rule-updates-v1','calendar-resource-admin-v1','calendar-preferences-transfer-v1','calendar-approval-occurrence-v1','calendar-event-checkin-v1','mail-share-notes-v1','mail-draft-sources-v1','mail-attachments-v1','mail-attachment-encryption-v1','mail-personal-organization-v1','mail-notification-retry-v1','mail-attachment-scan-v1','mail-auto-share-v1','mail-folders-smart-v1','mail-native-card-v1','phase2-core-card-read-grants-v1','calendar-project-links-grants','mail-project-links-grants'])await schema(f);
 const cal=createPostgresCalendar(pool),mail=createPostgresMail(pool,{publishCard:publishTypedMailCard});
 const calendar=await cal.createCalendar(recipient,{name:'Fixture integrated Calendar',zone:'Asia/Bangkok'},randomUUID());
 const start=new Date(Date.now()+3600000);
 const event=await cal.createEvent(recipient,calendar.id,{title:'Fixture integrated schedule',time:{allDay:false,zone:'Asia/Bangkok',startsAt:start.toISOString(),endsAt:new Date(+start+3600000).toISOString()}},randomUUID());
 const group='fixture-phase2-share-room',botRoom='fixture-phase2-bot-room',bot='fixture-phase2-mail-bot';
 await q("INSERT INTO public.users(id,name) VALUES($1,'Mail Assistant')",[bot]);
 await q("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture integrated share','group',$3),($2,'Fixture assistant','direct',$4)",[group,botRoom,owner,recipient]);
 await q('INSERT INTO public.members(room_id,user_id) VALUES($1,$3),($1,$4),($2,$4),($2,$5)',[group,botRoom,owner,recipient,bot]);
 await q('INSERT INTO dice_mail.bot_rooms(user_id,room_id,bot_actor_id) VALUES($1,$2,$3)',[recipient,botRoom,bot]);
 const mailbox=async who=>(await one("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture','phase2-host',$1,$2) RETURNING id",[who,who+'@example.test'])).id;
 const senderBox=await mailbox(owner),receiverBox=await mailbox(recipient);
 const mailInput=(subject,bodyText)=>({remoteMessageId:randomUUID(),remoteThreadId:randomUUID(),receivedAt:new Date().toISOString(),sender:'fixture@example.test',subject,bodyText,recipients:{to:['fixture@example.test']},folder:'inbox'});
 const sharedSubject='Fixture integrated shared email',sharedBody='Fixture shared email content';
 const source=await mail.ingestFixture(senderBox,mailInput(sharedSubject,sharedBody));
 const epoch=(await one('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[group,owner])).epoch;
 const share=await mail.shareMail(owner,source.id,{sourceVersion:1,targets:[{roomId:group,membershipEpoch:epoch}],confirmScope:true},randomUUID());
 const botSubject='Fixture integrated assistant email',botBody='Fixture assistant private content';
 const incoming=await mail.ingestFixture(receiverBox,mailInput(botSubject,botBody));
 assert.ok(incoming.notificationId);
 const posted=await mail.publishNotification(incoming.notificationId);assert.equal(posted.state,'posted');
 const ci=createCalendarProjectLinks(runtimePool,{assertProjectAccess}),mi=createMailProjectLinks(runtimePool,{assertProjectAccess,assertMailSharePolicy:async()=>{throw Object.assign(Error('External mail policy not enabled'),{status:403})}});
 const projection=createTaskMilestoneProjection(runtimePool,{assertProjectAccess});
 const phase2=createPhase2Routes({calendar:cal,mail,calendarLinks:ci,mailLinks:mi,milestones:projection,schemaCheck:async()=>!!(await one("SELECT to_regclass('dice_mail.chat_card_refs') IS NOT NULL AND to_regclass('dice_calendar.event_checkins') IS NOT NULL AS ok")).ok,chatTargets:async actor=>(await q("SELECT r.id,r.name,e.epoch FROM public.rooms r JOIN public.member_epochs e ON e.room_id=r.id WHERE e.user_id=$1 AND NOT EXISTS(SELECT 1 FROM public.group_policies p WHERE p.room_id=r.id AND p.restrict_sharing=1) AND NOT EXISTS(SELECT 1 FROM dice_mail.bot_rooms b WHERE b.room_id=r.id)",[actor])).rows.map(r=>({id:r.id,name:r.name,membershipEpoch:r.epoch}))});
 return {phase2,projectAdapters:{calendar:ci,mail:mi},calendarId:calendar.id,eventId:event.id,sharedSubject,sharedBody,botSubject,botBody,group,botRoom,sourceId:source.id,shareId:share.targetId,chatMessageId:share.chatMessageId,botChatId:posted.chatMessageId,revoke:()=>mail.revokeShare(owner,share.targetId,{expectedRevision:1},randomUUID())}
}
export async function checkPhase2Workspace(page,f){
 // Uses the already authenticated browser page owned by the existing test.
 await page.locator('#nav-calendar').click();
 await page.locator('#phase2-workspace').getByText('Fixture integrated Calendar',{exact:true}).waitFor();
 await page.locator('#nav-mail').click();
 await page.locator('.dm-row').filter({hasText:f.botSubject}).waitFor();
 await page.locator('.dm-row').filter({hasText:f.botSubject}).click();
 await page.locator('.dm-reader').getByText(f.botBody,{exact:true}).waitFor();
 console.log('PASS H02 authenticated DICE host Calendar and Mail navigation and mailbox reader');
 await page.locator('#nav-messages').click();
 await page.locator('[data-room="'+f.group+'"]').first().click();
 const card=page.locator('.dice-native-mail-card .dm-card').filter({hasText:f.sharedSubject});
 await card.waitFor();
 const sizes=[];
 for(const width of [1788,1600,1400,1200,1000]){
  await page.setViewportSize({width,height:653});
  await page.waitForFunction(()=>document.querySelector('.dice-native-mail-card .dm-card-title')?.getBoundingClientRect().width>0);
  const box=await card.boundingBox();assert.ok(box&&box.width>=180&&box.x>=0&&box.x+box.width<=width+2,JSON.stringify({width,box}));
  sizes.push({width,cardWidth:Math.round(box.width),cardHeight:Math.round(box.height)})
 }
 console.log('H03 measured '+JSON.stringify(sizes));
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
 await page.locator('#nav-tasks').click();
}
