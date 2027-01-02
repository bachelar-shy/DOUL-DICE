import {createProjectRegistry,assertProjectAccess} from '../services/projects/registry.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createMailProjectLinks,mailProjectRoute} from '../services/mail/project-links.mjs';
import assert from 'node:assert/strict';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {startIsolatedPostgres} from './isolated-postgres.mjs';
import {createAttachmentCipher} from '../services/mail/attachment-crypto.mjs';
import {createNotificationDispatcher} from '../services/mail/notification-dispatch.mjs';
import {createMailboxAdministration} from '../services/mail/mailbox-administration.mjs';
import {publishTypedMailCard,createPostgresMessages} from '../services/postgres-messages.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {createInternalOfficeFixtureProvisioner,INTERNAL_OFFICE_ACCOUNTS,INTERNAL_OFFICE_AUTHORITY,internalOfficeTestEnabled} from '../services/mail/internal-office-test.mjs';
import {mailRoute} from '../services/mail/routes.mjs';
import {withModuleBrowser} from './browser-mail-fixture.mjs';
const {Pool}=createRequire(import.meta.url)('pg'),name='dice-mail-qa-'+randomBytes(6).toString('hex'),password=randomBytes(24).toString('hex');
let pool,rolePool,database;
const pass=s=>console.log('PASS '+s),rejects=(p,status)=>assert.rejects(p,{status});
const a='fixture-owner',b='fixture-member',d='fixture-admin',f='fixture-outsider',bot='fixture-bot',room='fixture-room',botRoom='fixture-bot-room';
const input={remoteMessageId:'provider-1',remoteThreadId:'thread-1',receivedAt:'2026-12-06T02:00:00Z',sender:'sender@example.test',subject:'Fixture mail',bodyText:'Fixture plain text',recipients:{to:['owner@example.test'],bcc:['hidden@example.test']}};
try{
 database=await startIsolatedPostgres({name,password,database:'dice'});
 pool=new Pool({...database.connectionOptions,max:8,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,250))}}
 for(const f of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1','tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','mail-schema-v1','mail-share-notes-v1'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 for(const [id,role] of [[a,'member'],[b,'member'],[d,'super_admin'],[f,'member']]){await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
 for(const person of INTERNAL_OFFICE_ACCOUNTS){await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[person.id]);await pool.query("INSERT INTO public.employee_profiles(user_id,role) VALUES($1,'member')",[person.id])}
 await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[bot]);
 await pool.query("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture room','group',$3),($2,'Fixture bot room','direct',$3)",[room,botRoom,a]);
 await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$3),($1,$4),($2,$3),($2,$5)',[room,botRoom,a,b,bot]);
 await pool.query('INSERT INTO dice_mail.bot_rooms(user_id,room_id,bot_actor_id) VALUES($1,$2,$3)',[a,botRoom,bot]);
 const mailbox=async(owner,remote,address)=>(await pool.query("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture','fixture',$2,$3) RETURNING id",[owner,remote,address])).rows[0].id;
 const mb=await mailbox(a,'owner','owner@example.test'),mb2=await mailbox(b,'member','member@example.test');
 const sender=(await pool.query("INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified) VALUES($1,'owner@example.test',true) RETURNING id",[mb])).rows[0].id;
 const otherSender=(await pool.query("INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified) VALUES($1,'member@example.test',true) RETURNING id",[mb2])).rows[0].id;
 // Test-only implementation of transaction-bound publisher. Production adapter must
 // additionally apply the existing core organization policy and room message rules.
 const adapter=async(c,r)=>{
  const id=randomUUID(),at=new Date().toISOString();
  await c.query('INSERT INTO public.messages(id,room_id,sender_id,client_id,text,created_at) VALUES($1,$2,$3,$4,$5,$6)',[id,r.roomId,r.actor,randomUUID(),r.fallback,at]);
  await c.query("INSERT INTO public.attachment_inventory VALUES($1,'[]','captured')",[id]);
  await c.query("INSERT INTO public.room_events(room_id,message_id,event_type,created_at,revision) VALUES($1,$2,'message.created',$3,0)",[r.roomId,id,at]);
  return {messageId:id}
 };
 const runtimePassword=randomBytes(24).toString('hex');await pool.query("CREATE ROLE dice_mail_runtime LOGIN PASSWORD '"+runtimePassword+"'");
 await pool.query(await readFile(new URL('../infra/postgres/mail-runtime-grants.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-internal-office-uat-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-draft-sources-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-attachments-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-attachment-encryption-v1.sql',import.meta.url),'utf8'));
 for(const f of ['mail-personal-organization-v1','mail-notification-retry-v1','mail-attachment-scan-v1','mail-auto-share-v1','mail-auto-share-scope-v2','mail-folders-smart-v1','mail-native-card-v1'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 // Only this disposable database grants its fake publisher core INSERT rights.
 await pool.query('GRANT INSERT ON public.messages,public.attachment_inventory,public.room_events TO dice_mail_runtime;GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_mail_runtime');
 rolePool=new Pool({...database.connectionOptions,user:'dice_mail_runtime',password:runtimePassword,max:8,connectionTimeoutMillis:2000});rolePool.on('error',()=>{});
 await assert.rejects(rolePool.query("UPDATE public.employee_profiles SET enabled=0"),{code:'42501'});
 await assert.rejects(rolePool.query("DELETE FROM dice_mail.messages"),{code:'42501'});
 await assert.rejects(rolePool.query("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES('qa-01','fixture','forbidden','forbidden','qa-01@forbidden.invalid')"),{code:'42501'});
 await assert.rejects(rolePool.query('DELETE FROM dice_mail.internal_deliveries'),{code:'42501'});
 const key1=randomBytes(32),key2=randomBytes(32),keys=new Map([['fixture-v1',key1],['fixture-v2',key2]]);
 const attachmentCipher=createAttachmentCipher({activeKeyId:'fixture-v1',resolveKey:async id=>keys.get(id)});
 const attachmentScanner=async()=>({verdict:'clean',engineVersion:'synthetic-fixture-v1'});
 const s=createPostgresMail(rolePool,{publishCard:adapter,attachmentCipher,attachmentScanner}),noChat=createPostgresMail(rolePool);
 assert.equal(await s.ready(),true);assert.deepEqual((await s.listMailboxes(d)).mailboxes,[]);await rejects(s.listMailboxes('unknown'),403);pass('J01 additive schema; reuse DICE account and mailbox scope; no admin content bypass');
 const received=await s.ingestFixture(mb,input),replay=await s.ingestFixture(mb,input);assert.equal(received.id,replay.id);assert.ok(replay.replayed);
 await rejects(s.ingestFixture(mb,{...input,subject:'tampered'}),409);
 const collision=await s.ingestFixture(mb2,input);assert.notEqual(collision.id,received.id);
 const concurrent=await Promise.all([s.ingestFixture(mb,{...input,remoteMessageId:'provider-2'}),s.ingestFixture(mb,{...input,remoteMessageId:'provider-2'})]);assert.equal(concurrent[0].id,concurrent[1].id);
 assert.equal((await s.getThread(a,(await s.getMessage(a,received.id)).threadId)).messages.length,2);
 assert.equal((await s.listMessages(a,mb,{query:'Fixture'})).messages.length,2);await rejects(s.getMessage(b,received.id),404);await rejects(s.getMessage(d,received.id),404);pass('J02 per-mailbox provider IDs, retry deduplication, thread and search ACL');
 const before=(await pool.query('SELECT count(*)::int n FROM dice_mail.bot_notifications WHERE mailbox_id=$1',[mb])).rows[0].n;
 await s.ingestFixture(mb,{...input,remoteMessageId:'history-1',initialSync:true});
 await s.ingestFixture(mb,{...input,remoteMessageId:'spam-1',folder:'spam'});
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.bot_notifications WHERE mailbox_id=$1',[mb])).rows[0].n,before);pass('J03 initial import and inbox-only notification suppression');
 const notification=received.notificationId;await rejects(noChat.publishNotification(notification),503);
 const posted=await s.publishNotification(notification),again=await s.publishNotification(notification);assert.equal(posted.chatMessageId,again.chatMessageId);assert.equal((await s.getNotification(a,notification)).kind,'mail_assistant');await rejects(s.getNotification(b,notification),404);
 assert.equal((await pool.query('SELECT text FROM public.messages WHERE id=$1',[posted.chatMessageId])).rows[0].text,'Mail Assistant');
 const detail=await s.getMessage(a,received.id);assert.equal(detail.isRead,false);assert.ok(detail.recipients.some(x=>x.kind==='bcc'));
 await s.setState(a,received.id,{expectedRevision:1,read:true},randomUUID());
 assert.equal((await pool.query('SELECT count(*)::int n FROM public.room_reads WHERE room_id=$1',[botRoom])).rows[0].n,0);
 const seq=(await pool.query('SELECT seq FROM public.messages WHERE id=$1',[posted.chatMessageId])).rows[0].seq;
 await pool.query('INSERT INTO public.room_reads(room_id,user_id,last_seq) VALUES($1,$2,$3)',[botRoom,a,seq]);
 assert.equal((await s.getMessage(a,received.id)).isRead,true);assert.equal((await s.getMessage(a,concurrent[0].id)).isRead,false);pass('J04 private bot publication, retry, generic core text, independent mail/chat read state');
 const state=await s.setState(a,received.id,{expectedRevision:2,starred:true},randomUUID());assert.equal(state.isStarred,true);await rejects(s.setState(a,received.id,{expectedRevision:2,read:false},randomUUID()),409);
 await rejects(s.setState(b,received.id,{expectedRevision:3,read:false},randomUUID()),404);pass('J05 explicit mail state, optimistic concurrency and private mailbox');
 const epoch=(await pool.query('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[room,a])).rows[0].epoch;
 const share={sourceVersion:1,roomIds:[room],membershipEpoch:epoch,confirmScope:true},op=randomUUID();
 await rejects(noChat.shareMail(a,received.id,share,randomUUID()),503);
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.shares')).rows[0].n,0);
 await rejects(s.shareMail(b,received.id,share,randomUUID()),404);
 const result=await s.shareMail(a,received.id,share,op),retry=await s.shareMail(a,received.id,share,op);assert.equal(result.targetId,retry.targetId);
 const shared=await s.getSharedMail(b,result.targetId);assert.equal(shared.subject,input.subject);assert.ok(!JSON.stringify(shared).includes('hidden@example.test'));assert.ok(!('mailboxId'in shared)&&!('recipients'in shared));await rejects(s.getSharedMail(f,result.targetId),404);assert.equal((await pool.query('SELECT text FROM public.messages WHERE id=$1',[result.chatMessageId])).rows[0].text,'Shared email');
 pass('J06 transactional card adapter, rollback on unavailable writer, share scope, Bcc excluded and idempotent posting');
 await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[room,f]);await rejects(s.getSharedMail(f,result.targetId),404);
 await pool.query('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[room,b]);await rejects(s.getSharedMail(b,result.targetId),404);
 await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[room,b]);await rejects(s.getSharedMail(b,result.targetId),404);
 const r2=await s.shareMail(a,received.id,share,randomUUID());assert.equal((await s.getSharedMail(b,r2.targetId)).subject,input.subject);
 await s.revokeShare(a,r2.targetId,{expectedRevision:1},randomUUID());await rejects(s.getSharedMail(b,r2.targetId),404);
 await pool.query('INSERT INTO public.group_policies(room_id,restrict_sharing) VALUES($1,1)',[room]);await rejects(s.shareMail(a,received.id,share,randomUUID()),403);pass('J07 join/rejoin epoch isolation, revocation and room restriction');
 // Independent rooms for multi-target isolation and rollback.
 const mr1='fixture-multi-a',mr2='fixture-multi-b',mr3='fixture-multi-c';
 for(const [rid,member] of [[mr1,b],[mr2,f],[mr3,d]]){
  await pool.query("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,$1,'group',$2)",[rid,a]);
  await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3)',[rid,a,member])
 }
 const target=async roomId=>({roomId,membershipEpoch:(await pool.query('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[roomId,a])).rows[0].epoch});
 const target1=await target(mr1),target2=await target(mr2),target3=await target(mr3);
 const multi={sourceVersion:1,targets:[target1,target2],note:'Fixture internal review',confirmScope:true},multiOp=randomUUID();
 const batch=await s.shareMail(a,received.id,multi,multiOp),againBatch=await s.shareMail(a,received.id,multi,multiOp);
 assert.deepEqual(batch,againBatch);assert.equal(batch.targets.length,2);assert.equal(new Set(batch.targets.map(t=>t.targetId)).size,2);
 const t1=batch.targets.find(t=>t.roomId===mr1),t2=batch.targets.find(t=>t.roomId===mr2);
 assert.equal((await s.getSharedMail(b,t1.targetId)).note,multi.note);assert.equal((await s.getSharedMail(f,t2.targetId)).note,multi.note);
 await rejects(s.getSharedMail(f,t1.targetId),404);await rejects(s.getSharedMail(b,t2.targetId),404);
 assert.ok(!JSON.stringify(await s.getSharedMail(b,t1.targetId)).includes('hidden@example.test'));
 assert.equal((await pool.query('SELECT text FROM public.messages WHERE id=$1',[t1.chatMessageId])).rows[0].text,'Shared email');
 await rejects(s.shareMail(a,received.id,{...multi,note:'different'},multiOp),409);
 await rejects(s.shareMail(a,received.id,{...multi,targets:[target1,target1]},randomUUID()),400);
 await rejects(s.shareMail(a,received.id,{...multi,targets:Array.from({length:11},(_,i)=>({roomId:'unused-'+i,membershipEpoch:target1.membershipEpoch}))},randomUUID()),400);
 const count=async()=> (await pool.query('SELECT (SELECT count(*) FROM dice_mail.shares)::int AS shares,(SELECT count(*) FROM dice_mail.share_targets)::int AS targets,(SELECT count(*) FROM public.messages)::int AS messages')).rows[0];
 const oldCount=await count();
 await pool.query('INSERT INTO public.group_policies(room_id,restrict_sharing) VALUES($1,1)',[mr3]);
 await rejects(s.shareMail(a,received.id,{...multi,targets:[target1,target3]},randomUUID()),403);assert.deepEqual(await count(),oldCount);
 const broken=createPostgresMail(rolePool,{publishCard:async(c,r)=>{if(r.roomId===mr2)throw Object.assign(Error('fixture failure'),{status:503});return adapter(c,r)}});
 const brokenOp=randomUUID();await rejects(broken.shareMail(a,received.id,multi,brokenOp),503);assert.deepEqual(await count(),oldCount);
 const recovered=await s.shareMail(a,received.id,multi,brokenOp);assert.equal(recovered.targets.length,2);
 await s.revokeShare(a,t1.targetId,{expectedRevision:1},randomUUID());await rejects(s.getSharedMail(b,t1.targetId),404);assert.equal((await s.getSharedMail(f,t2.targetId)).note,multi.note);
 pass('J13 multi-target atomic publication, note scope, cap, duplicate prevention, rollback and independent revocation');
 const draftInput={mailboxId:mb,senderIdentityId:sender,envelope:{to:['to@example.test'],subject:'Fixture draft'},bodyText:'Draft body'};
 await rejects(s.createDraft(a,{...draftInput,senderIdentityId:otherSender},randomUUID()),403);
 const draft=await s.createDraft(a,draftInput,randomUUID());await rejects(s.getDraft(b,draft.id),404);
 const next=await s.updateDraft(a,draft.id,{...draftInput,expectedRevision:1,bodyText:'Edited'},randomUUID());assert.equal(next.revision,2);
 await rejects(s.updateDraft(a,draft.id,{...draftInput,expectedRevision:1},randomUUID()),409);
 await assert.rejects(pool.query("UPDATE dice_mail.draft_versions SET body_text='forged'"),{code:'23514'});
 await rejects(s.queueDraft(a,draft.id,{expectedRevision:2,confirmRecipientHash:'incorrect'},randomUUID()),400);
 const job=await s.queueDraft(a,draft.id,{expectedRevision:2,confirmRecipientHash:next.recipientHash},randomUUID());assert.equal(job.fixtureOnly,true);
 await rejects(s.queueDraft(a,draft.id,{expectedRevision:2,confirmRecipientHash:next.recipientHash},randomUUID()),409);
 await s.cancelJob(a,job.jobId,{expectedRevision:1},randomUUID());assert.equal((await s.getDraft(a,draft.id)).state,'editing');
 await rejects(mailRoute(s,{actor:a,method:'POST',url:new URL('http://localhost/api/phase2/v1/mail/drafts/'+draft.id+'/send'),idempotencyKey:randomUUID(),body:async()=>({})}),503);pass('J08 immutable draft versions, sender scope, recipient review, fixture queue/cancel, no real send endpoint');
 // New source-specific draft: exact immutable source version, same verified mailbox.
 const replyMail=await s.ingestFixture(mb,{...input,remoteMessageId:'reply-source',subject:'Fixture reply source',recipients:{to:['owner@example.test','colleague@example.test'],cc:['cc@example.test'],bcc:['hidden@example.test']}});
 const replyInput={sourceVersion:1,senderIdentityId:sender,kind:'reply_all'},replyOp=randomUUID();
 const reply=await s.createReplyDraft(a,replyMail.id,replyInput,replyOp);
 assert.equal((await s.createReplyDraft(a,replyMail.id,replyInput,replyOp)).id,reply.id);
 assert.deepEqual(reply.envelope.to,['sender@example.test','colleague@example.test']);assert.deepEqual(reply.envelope.cc,['cc@example.test']);assert.deepEqual(reply.envelope.bcc,[]);
 assert.ok(!JSON.stringify(reply).includes('hidden@example.test'));
 assert.deepEqual(reply.source,{messageId:replyMail.id,sourceVersion:1,kind:'reply_all'});
 await rejects(s.createReplyDraft(a,replyMail.id,{...replyInput,senderIdentityId:otherSender},randomUUID()),403);
 await rejects(s.createReplyDraft(f,replyMail.id,replyInput,randomUUID()),404);
 await rejects(s.createReplyDraft(a,replyMail.id,{...replyInput,sourceVersion:2},randomUUID()),404);
 const forwarded=await s.createReplyDraft(a,replyMail.id,{...replyInput,kind:'forward'},randomUUID());assert.deepEqual(forwarded.envelope.to,[]);
 assert.equal(forwarded.source.kind,'forward');
 const revised=await s.updateDraft(a,reply.id,{expectedRevision:1,envelope:{...reply.envelope,subject:'Edited source draft'},bodyText:'Reviewed text'},randomUUID());
 assert.deepEqual(revised.source,reply.source);
 await assert.rejects(pool.query("UPDATE dice_mail.draft_sources SET kind='forward' WHERE draft_id=$1",[reply.id]),{code:'23514'});
 await rejects(s.queueDraft(a,forwarded.id,{expectedRevision:1,confirmRecipientHash:forwarded.recipientHash},randomUUID()),400);
 pass('J14 reply/reply-all/forward drafts, source version, identity, Bcc and provenance');
 // Delegated reader+sender can create a draft, but source read revocation prevents opening it.
 await pool.query('INSERT INTO dice_mail.mailbox_grants(mailbox_id,user_id,can_read,can_send,can_share) VALUES($1,$2,true,true,false)',[mb,f]);
 const delegated=await s.createReplyDraft(f,replyMail.id,{...replyInput,kind:'reply'},randomUUID());
 await pool.query('UPDATE dice_mail.mailbox_grants SET can_read=false WHERE mailbox_id=$1 AND user_id=$2',[mb,f]);
 await rejects(s.getDraft(f,delegated.id),404);assert.ok(!(await s.listDrafts(f,mb)).drafts.some(x=>x.id===delegated.id));
 await rejects(s.queueDraft(f,delegated.id,{expectedRevision:1,confirmRecipientHash:delegated.recipientHash},randomUUID()),404);
 pass('J15 delegated source read revocation and chat card grants do not grant reply authority');
 const p=await s.getPreferences(a,mb);await s.setPreferences(a,mb,{...p,newMailEnabled:false,expectedRevision:0},randomUUID());
 const muted=await s.ingestFixture(mb,{...input,remoteMessageId:'muted'});assert.equal(muted.notificationId,null);
 const via=await mailRoute(s,{actor:a,method:'GET',url:new URL('http://localhost/api/phase2/v1/mail/accounts')});assert.equal(via.mailboxes[0].id,mb);await pool.query('UPDATE public.employee_profiles SET enabled=0 WHERE user_id=$1',[b]);await rejects(s.listMailboxes(b),403);pass('J09 notification preference and session actor revalidation');
 await assert.rejects(pool.query("UPDATE dice_mail.message_versions SET subject='tampered'"),{code:'23514'});pass('J10 immutable original mail source versions');
 const fixture=await s.ingestFixture(mb,{...input,remoteMessageId:'browser-1',subject:'Browser fixture mail',bodyText:'<img src=x onerror=alert(1)> plain text'});
 const browserRoom='fixture-browser-share';await pool.query("INSERT INTO public.rooms(id,name,kind,created_by) VALUES($1,'Fixture browser share','group',$2)",[browserRoom,a]);await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2),($1,$3)',[browserRoom,a,f]);
 const browserEpoch=(await pool.query('SELECT epoch FROM public.member_epochs WHERE room_id=$1 AND user_id=$2',[browserRoom,a])).rows[0].epoch;
 await withModuleBrowser({actor:a,route:x=>mailRoute(s,x),shareTargets:[{id:browserRoom,name:'Fixture browser share',membershipEpoch:browserEpoch},{id:mr2,name:'Fixture second chat',membershipEpoch:target2.membershipEpoch}]},async(page,base)=>{
  await page.goto(base);await page.getByRole('button',{name:/Browser fixture mail/}).waitFor();await page.getByRole('button',{name:/Browser fixture mail/}).click();
  await page.locator('.dm-reader h2').filter({hasText:'Browser fixture mail'}).waitFor();assert.equal(await page.locator('.dm-reader img').count(),0);assert.ok((await page.locator('.dm-body').textContent()).includes('<img'));
  assert.equal((await s.getMessage(a,fixture.id)).isRead,true);await page.getByRole('button',{name:'Mark unread',exact:true}).click();await page.getByRole('button',{name:'Mark read',exact:true}).waitFor();assert.equal((await s.getMessage(a,fixture.id)).isRead,false);
  await page.getByRole('button',{name:'Share to chat',exact:true}).click();const picker=page.locator('.dm-share-picker');await picker.waitFor();assert.equal(await picker.getByRole('button',{name:'Share to chat',exact:true}).isEnabled(),false);
  await picker.getByRole('checkbox',{name:'Fixture browser share'}).check();assert.equal(await picker.getByRole('button',{name:'Share to chat',exact:true}).isEnabled(),true);
  await picker.getByRole('checkbox',{name:'Fixture browser share'}).uncheck();assert.equal(await picker.getByRole('button',{name:'Share to chat',exact:true}).isEnabled(),false);
  await picker.getByRole('checkbox',{name:'Fixture browser share'}).check();await picker.getByRole('checkbox',{name:'Fixture second chat'}).check();
  await picker.getByLabel('Leave a message').fill('Browser review note');
  await picker.getByRole('button',{name:'Share to chat',exact:true}).click();await picker.waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__lastShare?.targets?.length===2);
  const targets=await page.evaluate(()=>window.__lastShare.targets);for(const target of targets){const card=await s.getSharedMail(f,target.targetId);assert.equal(card.subject,'Browser fixture mail');assert.equal(card.note,'Browser review note')}

  await page.getByRole('button',{name:'Reply all',exact:true}).click();await page.locator('dialog').getByRole('button',{name:'Compose',exact:true}).click();
  await page.getByLabel('To',{exact:true}).waitFor();assert.equal(await page.getByLabel('To',{exact:true}).inputValue(),'sender@example.test');assert.equal(await page.getByLabel('Bcc',{exact:true}).inputValue(),'');
  await page.getByLabel('Message',{exact:true}).fill('Browser reviewed reply');await page.getByRole('button',{name:'Save draft',exact:true}).click();
  await page.getByRole('button',{name:/Re: Browser fixture mail/}).waitFor();
  await page.getByRole('button',{name:'Compose',exact:true}).click();await page.getByLabel('To',{exact:true}).fill('test@example.test');await page.getByLabel('Subject',{exact:true}).fill('Browser draft');await page.getByLabel('Message',{exact:true}).fill('Synthetic draft body');await page.getByRole('button',{name:'Save draft',exact:true}).click();await page.getByRole('button',{name:/Browser draft/}).waitFor();
  await page.setViewportSize({width:1000,height:700});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  await page.goto(base+'?locale=vi&dark=1');await page.getByRole('button',{name:'Soạn thư',exact:true}).waitFor();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
  await page.goto(base+'?notification='+notification+'&locale=ko');await page.locator('.dm-card-title').waitFor();assert.equal(await page.locator('.dm-card-title').textContent(),input.subject);
  const wide=await page.locator('.dm-card').boundingBox();assert.ok(wide.width<=607&&wide.width>=590);
  assert.equal(await page.locator('.dm-card-actions').evaluate(x=>getComputedStyle(x).flexDirection),'row');
  await page.locator('#cards').evaluate(x=>x.style.width='250px');
  const narrow=await page.locator('.dm-card').boundingBox();assert.ok(narrow.width<=250);
  assert.equal(await page.locator('.dm-card-actions').evaluate(x=>getComputedStyle(x).flexDirection),'column');
  assert.ok(!(await page.locator('.dm-card').textContent()).includes('hidden@example.test'));
 });
 pass('J11 Chrome inbox/read/draft, safe text, KR/VI/EN and responsive private bot card sample');
 pass('J12 Chrome multi-target picker selection, note and authorized recipient cards');
 pass('J16 Chrome source reply draft and explicit sender selection');
 // Test the actual card recipient viewer, without mailbox or sending access.
 const viewerMail=await s.ingestFixture(mb,{...input,remoteMessageId:'viewer-fixture',subject:'Fixture shared viewer',bodyText:'<b>safe plain text</b>'});
 const viewerShare=await s.shareMail(a,viewerMail.id,{sourceVersion:1,targets:[target2],note:'Viewer note',confirmScope:true},randomUUID());
 await withModuleBrowser({actor:f,route:x=>mailRoute(s,x)},async(page,base)=>{
  await page.goto(base+'?share='+viewerShare.targetId);
  await page.getByRole('heading',{name:'Fixture shared viewer',exact:true}).waitFor();
  assert.equal(await page.locator('dialog .dm-body').innerText(),'<b>safe plain text</b>');assert.equal(await page.locator('dialog .dm-body b').count(),0);
  assert.equal(await page.getByText('Viewer note',{exact:true}).count(),1);assert.equal(await page.getByRole('button',{name:'Reply',exact:true}).count(),0);
  await s.revokeShare(a,viewerShare.targetId,{expectedRevision:1},randomUUID());
  await page.reload();await page.getByText('Unavailable',{exact:true}).waitFor();
  assert.equal(await page.getByRole('heading',{name:'Fixture shared viewer',exact:true}).count(),0)
 });
 pass('J17 Chrome shared card detail uses fresh scoped DTO, safe text, no reply and revoked access');
 const attachmentData=[{name:'fixture-a.txt',mediaType:'text/plain',base64:Buffer.from('Synthetic attachment A').toString('base64')},{name:'fixture-b.txt',mediaType:'text/plain',base64:Buffer.from('Synthetic attachment B').toString('base64')}];
 const attMail=await s.ingestFixture(mb,{...input,remoteMessageId:'attachment-fixture',subject:'Fixture attachment mail',attachments:attachmentData});
 const attDetail=await s.getMessage(a,attMail.id),[fileA,fileB]=attDetail.attachments;
 assert.equal(attDetail.attachments.length,2);assert.ok(!JSON.stringify(attDetail).includes(attachmentData[0].base64));
 assert.equal((await s.getAttachment(a,attMail.id,fileA.id)).base64,attachmentData[0].base64);
 assert.equal((await s.ingestFixture(mb,{...input,remoteMessageId:'attachment-fixture',subject:'Fixture attachment mail',attachments:attachmentData})).id,attMail.id);
 await rejects(s.ingestFixture(mb,{...input,remoteMessageId:'attachment-fixture',subject:'Fixture attachment mail',attachments:[attachmentData[1]]}),409);
 await rejects(s.ingestFixture(mb,{...input,remoteMessageId:'invalid-attachment',attachments:[{...attachmentData[0],name:'../escape.txt'}]}),400);
 await rejects(s.getAttachment(f,attMail.id,fileA.id),404);
 await rejects(s.getAttachment(a,received.id,fileA.id),404);
 await assert.rejects(rolePool.query("UPDATE dice_mail.attachments SET filename='forged'"),{code:'42501'});
 pass('J18 fixture attachment immutable content and SHA-256, replay, source ACL and unsafe filename');
 const explicit=await s.shareMail(a,attMail.id,{sourceVersion:1,targets:[target2],attachmentIds:[fileA.id],confirmScope:true},randomUUID());
 const cardAttachment=await s.getSharedMail(f,explicit.targetId);assert.deepEqual(cardAttachment.attachments.map(x=>x.id),[fileA.id]);
 assert.equal((await s.getSharedAttachment(f,explicit.targetId,fileA.id)).base64,attachmentData[0].base64);
 await rejects(s.getSharedAttachment(f,explicit.targetId,fileB.id),404);await rejects(s.getSharedAttachment(b,explicit.targetId,fileA.id),403);
 await pool.query('UPDATE public.employee_profiles SET enabled=1 WHERE user_id=$1',[b]);await rejects(s.getSharedAttachment(b,explicit.targetId,fileA.id),404);
 await rejects(s.shareMail(a,received.id,{sourceVersion:1,targets:[target2],attachmentIds:[fileA.id],confirmScope:true},randomUUID()),404);
 const noAttachment=await s.shareMail(a,attMail.id,{sourceVersion:1,targets:[target2],confirmScope:true},randomUUID());
 assert.deepEqual((await s.getSharedMail(f,noAttachment.targetId)).attachments,[]);await rejects(s.getSharedAttachment(f,noAttachment.targetId,fileA.id),404);
 await s.revokeShare(a,explicit.targetId,{expectedRevision:1},randomUUID());await rejects(s.getSharedAttachment(f,explicit.targetId,fileA.id),404);
 pass('J19 attachment selection, target-scoped download, exclusion by default and revocation');
 let selectedAttachmentTarget;
 await withModuleBrowser({actor:a,route:x=>mailRoute(s,x),shareTargets:[{id:mr2,name:'Fixture second chat',membershipEpoch:target2.membershipEpoch}]},async(page,base)=>{
  await page.goto(base);await page.getByRole('button',{name:/Fixture attachment mail/}).click();
  await page.getByRole('button',{name:'Share to chat',exact:true}).click();const picker=page.locator('.dm-share-picker');
  await picker.getByRole('checkbox',{name:'Fixture second chat'}).check();await picker.getByRole('checkbox',{name:'fixture-a.txt'}).check();
  assert.equal(await picker.getByRole('checkbox',{name:'fixture-b.txt'}).isChecked(),false);
  await picker.getByRole('button',{name:'Share to chat',exact:true}).click();await picker.waitFor({state:'hidden'});
  await page.waitForFunction(()=>window.__lastShare?.targets?.length===1);selectedAttachmentTarget=await page.evaluate(()=>window.__lastShare.targets[0].targetId)
 });
 assert.deepEqual((await s.getSharedMail(f,selectedAttachmentTarget)).attachments.map(x=>x.id),[fileA.id]);
 await withModuleBrowser({actor:f,route:x=>mailRoute(s,x)},async(page,base)=>{
  await page.goto(base+'?share='+selectedAttachmentTarget);await page.getByText('fixture-a.txt · 1 KB',{exact:true}).waitFor();
  assert.equal(await page.getByText(/fixture-b.txt/).count(),0);
  const downloaded=page.waitForEvent('download');await page.getByRole('button',{name:'Download',exact:true}).click();
  const download=await downloaded;assert.equal(download.suggestedFilename(),'fixture-a.txt');const bytes=await readFile(await download.path());assert.equal(bytes.toString('base64'),attachmentData[0].base64)
 });
 pass('J20 Chrome explicit attachment share selection and integrity-verified recipient download');
 const stored=(await pool.query('SELECT fixture_bytes,encryption_key_id,encryption_nonce,encryption_tag,encrypted_bytes FROM dice_mail.attachments WHERE id=$1',[fileA.id])).rows[0];
 assert.equal(stored.fixture_bytes,null);assert.equal(stored.encryption_key_id,'fixture-v1');assert.equal(stored.encryption_nonce.length,12);assert.equal(stored.encryption_tag.length,16);assert.notDeepEqual(stored.encrypted_bytes,Buffer.from(attachmentData[0].base64,'base64'));
 await rejects(noChat.getAttachment(a,attMail.id,fileA.id),503);
 const wrong=createPostgresMail(rolePool,{attachmentCipher:createAttachmentCipher({activeKeyId:'fixture-v1',resolveKey:async()=>key2})});await rejects(wrong.getAttachment(a,attMail.id,fileA.id),503);
 await rejects(noChat.ingestFixture(mb,{...input,remoteMessageId:'no-key-attachment',attachments:[attachmentData[0]]}),503);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.messages WHERE remote_message_id='no-key-attachment'")).rows[0].n,0);
 const rotated=createPostgresMail(rolePool,{attachmentScanner,attachmentCipher:createAttachmentCipher({activeKeyId:'fixture-v2',resolveKey:async id=>keys.get(id)})});
 const later=await rotated.ingestFixture(mb,{...input,remoteMessageId:'rotated-attachment',attachments:[attachmentData[0]]});
 const laterFile=(await rotated.getMessage(a,later.id)).attachments[0];assert.equal((await rotated.getAttachment(a,later.id,laterFile.id)).base64,attachmentData[0].base64);
 assert.equal((await rotated.getAttachment(a,attMail.id,fileA.id)).base64,attachmentData[0].base64);
 assert.equal((await pool.query('SELECT encryption_key_id FROM dice_mail.attachments WHERE id=$1',[laterFile.id])).rows[0].encryption_key_id,'fixture-v2');
 pass('J21 authenticated encrypted fixture payload, missing/wrong key denial, atomic ingest and new-key rotation');

 const personal=(kind,value)=>({kind,value,active:true,expectedRevision:0});
 const labelInput=personal('label',{name:'Technical review',color:'blue'}),labelOp=randomUUID();
 const label=await s.personal.set(a,mb,null,labelInput,labelOp);
 assert.equal((await s.personal.set(a,mb,null,labelInput,labelOp)).id,label.id);
 const filter=await s.personal.set(a,mb,null,personal('filter',{name:'Review sender',field:'sender',match:'sender@example.test',labelId:label.id}),randomUUID());
 const incoming=await s.ingestFixture(mb,{...input,remoteMessageId:'personal-filter',subject:'Label filter review'});
 assert.equal((await s.personal.messageLabels(a,incoming.id)).labels[0].id,label.id);
 assert.ok((await s.personal.listLabelMessages(a,mb,label.id)).messageIds.includes(incoming.id));
 assert.deepEqual((await s.personal.list(b,mb2,'label')).entries,[]);
 await rejects(s.personal.set(b,mb2,null,personal('filter',{name:'Foreign',field:'subject',match:'x',labelId:label.id}),randomUUID()),404);
 const initial=await s.ingestFixture(mb,{...input,remoteMessageId:'personal-history',initialSync:true});assert.deepEqual((await s.personal.messageLabels(a,initial.id)).labels,[]);
 const link=await s.personal.setLabel(a,initial.id,label.id,{active:true,expectedRevision:0},randomUUID());assert.equal(link.revision,1);
 await s.personal.setLabel(a,initial.id,label.id,{active:false,expectedRevision:1},randomUUID());
 await rejects(s.personal.setLabel(a,initial.id,label.id,{active:true,expectedRevision:1},randomUUID()),409);
 const contact=await s.personal.set(a,mb,null,personal('contact',{name:'Vendor',address:'vendor@example.test'}),randomUUID());
 const signature=await s.personal.set(a,mb,null,personal('signature',{name:'Standard',bodyText:'Fixture signature'}),randomUUID());
 const template=await s.personal.set(a,mb,null,personal('template',{name:'Request',subject:'Please review',bodyText:'Fixture request'}),randomUUID());
 assert.equal((await s.personal.list(a,mb,'contact')).entries[0].id,contact.id);
 assert.equal((await s.personal.list(a,mb,'signature')).entries[0].id,signature.id);
 assert.equal((await s.personal.list(a,mb,'template')).entries[0].id,template.id);
 await assert.rejects(pool.query("UPDATE dice_mail.personal_history SET after_state='{}'"),{code:'23514'});
 pass('J22 personal labels and incoming filters, explicit assignment, contacts/signatures/templates, isolation and history');
 // New notifications after earlier mute tests; old queued fixtures are cancelled to isolate the worker test.
 const np=await s.getPreferences(a,mb);await s.setPreferences(a,mb,{...np,newMailEnabled:true,expectedRevision:np.revision},randomUUID());
 await pool.query("UPDATE dice_mail.bot_notifications SET state='cancelled' WHERE state='pending'");
 const retryMail=await s.ingestFixture(mb,{...input,remoteMessageId:'retry-notification'});
 let attempts=0;const failing=createNotificationDispatcher(rolePool,{authorize:async()=>true,publishNotification:async()=>{attempts++;throw Object.assign(Error('Synthetic transport'),{status:503})}});
 const firstTick=await failing.tick();assert.equal(firstTick.retried,1);assert.equal(attempts,1);
 assert.equal((await failing.tick()).processed,0);
 assert.equal((await pool.query('SELECT attempts FROM dice_mail.notification_retries WHERE notification_id=$1',[retryMail.notificationId])).rows[0].attempts,1);
 await pool.query('UPDATE dice_mail.notification_retries SET next_attempt_at=now() WHERE notification_id=$1',[retryMail.notificationId]);
 const dispatcher=createNotificationDispatcher(rolePool,{authorize:async()=>true,publishNotification:s.publishNotification});
 assert.equal((await dispatcher.tick()).posted,1);
 assert.equal((await dispatcher.tick()).processed,0);
 const notice=await s.getNotification(a,retryMail.notificationId);assert.ok(notice.chatMessageId);
 await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[botRoom,b]);
 await rejects(s.getNotification(a,retryMail.notificationId),404);
 await pool.query('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[botRoom,b]);
 const unauthorized=createNotificationDispatcher(rolePool,{authorize:async()=>false,publishNotification:s.publishNotification});await rejects(unauthorized.tick(),403);
 pass('J23 bounded bot retry/backoff, no duplicate posting, private room membership revalidation');
 const quarantine=createPostgresMail(rolePool,{attachmentCipher,attachmentScanner:async()=>({verdict:'quarantined',engineVersion:'synthetic-fixture-v1'})});
 const quarantined=await quarantine.ingestFixture(mb,{...input,remoteMessageId:'quarantined-attachment',attachments:[attachmentData[0]]});
 const blocked=(await s.getMessage(a,quarantined.id)).attachments[0];assert.equal(blocked.scanState,'quarantined');await rejects(s.getAttachment(a,quarantined.id,blocked.id),404);
 await rejects(s.shareMail(a,quarantined.id,{sourceVersion:1,targets:[target2],attachmentIds:[blocked.id],confirmScope:true},randomUUID()),422);
 const unscanned=createPostgresMail(rolePool,{attachmentCipher});
 const pendingFile=await unscanned.ingestFixture(mb,{...input,remoteMessageId:'unscanned-attachment',attachments:[attachmentData[0]]});
 const pendingMeta=(await s.getMessage(a,pendingFile.id)).attachments[0];assert.equal(pendingMeta.scanState,'unavailable');await rejects(s.getAttachment(a,pendingFile.id,pendingMeta.id),404);
 await assert.rejects(rolePool.query("UPDATE dice_mail.attachment_scan_results SET verdict='clean' WHERE attachment_id=$1",[blocked.id]),{code:'42501'});
 pass('J24 encrypted quarantined/unavailable files fail closed for downloads and sharing');
 // Explicit exact-sender future-sharing rule, native share and same-transaction receipt.
 const autoInput={sender:'automation@example.test',roomId:mr2,membershipEpoch:target2.membershipEpoch,confirmFutureShare:true};
 const ruleOp=randomUUID(),rule=await s.autoShare.create(a,mb,autoInput,ruleOp);
 assert.equal((await s.autoShare.create(a,mb,autoInput,ruleOp)).id,rule.id);
 await rejects(s.autoShare.create(a,mb,{...autoInput,confirmFutureShare:false},randomUUID()),400);
 await rejects(s.autoShare.create(f,mb,autoInput,randomUUID()),404);
 const autoMail=await s.ingestFixture(mb,{...input,remoteMessageId:'auto-share-source',sender:autoInput.sender});
 const jobs=(await pool.query('SELECT id FROM dice_mail.auto_share_jobs WHERE message_id=$1',[autoMail.id])).rows;assert.equal(jobs.length,1);
 await rejects(s.autoShare.publishJob(jobs[0].id,{authorize:async()=>false}),403);
 await rejects(noChat.autoShare.publishJob(jobs[0].id,{authorize:async()=>true}),503);
 assert.equal((await pool.query('SELECT state FROM dice_mail.auto_share_jobs WHERE id=$1',[jobs[0].id])).rows[0].state,'pending');
 const published=await s.autoShare.publishJob(jobs[0].id,{authorize:async()=>true});
 assert.equal((await s.autoShare.publishJob(jobs[0].id,{authorize:async()=>true})).targetId,published.targetId);
 assert.equal((await s.getSharedMail(f,published.targetId)).sender,autoInput.sender);
 await rejects(s.getSharedMail(b,published.targetId),404);
 const historic=await s.ingestFixture(mb,{...input,remoteMessageId:'auto-share-history',sender:autoInput.sender,initialSync:true});
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.auto_share_jobs WHERE message_id=$1',[historic.id])).rows[0].n,0);
 const disabledMail=await s.ingestFixture(mb,{...input,remoteMessageId:'auto-share-disable',sender:autoInput.sender});
 const queued=(await pool.query('SELECT id FROM dice_mail.auto_share_jobs WHERE message_id=$1',[disabledMail.id])).rows[0].id;
 await s.autoShare.disable(a,mb,rule.id,{expectedRevision:1},randomUUID());
 assert.equal((await s.autoShare.publishJob(queued,{authorize:async()=>true})).state,'cancelled');
 pass('J25 explicit exact-sender auto-share rules, initial import exclusion, same-transaction replay and disable');
 const audienceInput={...autoInput,sender:'audience-change@example.test'},audienceRule=await s.autoShare.create(a,mb,audienceInput,randomUUID());
 const audienceMail=await s.ingestFixture(mb,{...input,remoteMessageId:'audience-change-fixture',sender:audienceInput.sender});
 const audienceJob=(await pool.query('SELECT id FROM dice_mail.auto_share_jobs WHERE message_id=$1',[audienceMail.id])).rows[0];
 await pool.query('INSERT INTO public.members(room_id,user_id) VALUES($1,$2)',[mr2,b]);
 assert.equal((await s.autoShare.publishJob(audienceJob.id,{authorize:async()=>true})).state,'cancelled');
 await pool.query('DELETE FROM public.members WHERE room_id=$1 AND user_id=$2',[mr2,b]);
 await s.autoShare.disable(a,mb,audienceRule.id,{expectedRevision:1},randomUUID());
 pass('J38 automatic share fails closed when recipient audience expands');

 const mailboxAdmin=createMailboxAdministration(pool,{authorizeAdmin:async(c,actor)=>!!(await c.query("SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND role='super_admin'",[actor])).rows.length});
 await rejects(mailboxAdmin.grants(a,mb2),403);
 const grantPayload={canRead:true,canSend:false,canShare:false,revoked:false,expectedRevision:0};
 const mg=await mailboxAdmin.setGrant(d,mb2,f,grantPayload,randomUUID());assert.equal(mg.canRead,true);
 assert.equal((await s.getMessage(f,collision.id)).id,collision.id);
 await rejects(s.getMessage(d,collision.id),404);
 await mailboxAdmin.setGrant(d,mb2,f,{canRead:false,canSend:false,canShare:false,revoked:true,expectedRevision:1},randomUUID());
 await rejects(s.getMessage(f,collision.id),404);
 assert.equal((await mailboxAdmin.grants(d,mb2)).grants[0].revoked,true);
 pass('J26 authorized delegated mailbox administration, content permission separation and revoke');
 const labelList=await s.listMessages(a,mb,{folder:'all',labelId:label.id});assert.ok(labelList.messages.some(x=>x.id===incoming.id));
 assert.ok(!labelList.messages.some(x=>x.id===initial.id));
 await rejects(s.listMessages(b,mb2,{folder:'all',labelId:label.id}),404);
 await withModuleBrowser({actor:a,route:x=>mailRoute(s,x)},async(page,base)=>{
  await page.goto(base);await page.getByRole('button',{name:'Technical review',exact:true}).click();
  await page.getByRole('button',{name:/Label filter review/}).waitFor();
  await page.getByRole('button',{name:'Personal mail settings',exact:true}).click();await page.locator('dialog').getByLabel('Personal mail settings',{exact:true}).selectOption('signature');
  await page.locator('dialog').getByRole('button',{name:'Standard',exact:true}).waitFor();await page.locator('dialog').getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:'Compose',exact:true}).click();await page.locator('dialog').getByRole('button',{name:'Templates',exact:true}).click();await page.locator('dialog').getByLabel('Templates',{exact:true}).selectOption(template.id);
  assert.equal(await page.getByLabel('Subject',{exact:true}).inputValue(),'Please review');
  await page.locator('dialog').getByRole('button',{name:'Signatures',exact:true}).click();await page.locator('dialog').getByLabel('Signatures',{exact:true}).selectOption(signature.id);
  assert.ok((await page.getByLabel('Message',{exact:true}).inputValue()).includes('Fixture signature'));
  await page.locator('dialog').getByRole('button',{name:'Contacts',exact:true}).click();await page.locator('dialog').getByLabel('Contacts',{exact:true}).selectOption(contact.id);assert.equal(await page.getByLabel('To',{exact:true}).inputValue(),'vendor@example.test')
 });
 pass('J27 Chrome label query, personal settings and explicit template/signature/contact selection');
 await withModuleBrowser({actor:a,route:x=>mailRoute(s,x),shareTargets:[{id:mr2,name:'Fixture second chat',membershipEpoch:target2.membershipEpoch}]},async(page,base)=>{
  await page.goto(base);await page.waitForFunction(()=>!!document.querySelector('.dm-header select')?.value);await page.getByRole('button',{name:'Auto-share',exact:true}).click();
  const dialog=page.locator('dialog[open]');await dialog.getByLabel('From',{exact:true}).fill('browser-rule@example.test');await dialog.getByLabel('Chat',{exact:true}).selectOption(mr2);
  assert.equal(await dialog.getByRole('button',{name:'Save',exact:true}).isDisabled(),true);
  await dialog.getByLabel('Share future matching emails with this chat.',{exact:true}).check();await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await dialog.getByText('browser-rule@example.test → Fixture second chat',{exact:true}).waitFor();await dialog.getByRole('button',{name:'Disable',exact:true}).click();await dialog.getByText('browser-rule@example.test → Fixture second chat',{exact:true}).waitFor({state:'hidden'});
 });
 assert.ok((await s.autoShare.list(a,mb)).rules.some(x=>x.sender==='browser-rule@example.test'&&!x.enabled));
 pass('J28 Chrome explicit future auto-share consent, target choice and disable');
 const fs=s.foldersSmart,rootFolder=await fs.setFolder(a,mb,null,{active:true,name:'Projects folder',parentId:null,position:0,expectedRevision:0},randomUUID());
 const subFolder=await fs.setFolder(a,mb,null,{active:true,name:'Technical folder',parentId:rootFolder.id,position:0,expectedRevision:0},randomUUID());
 await rejects(fs.setFolder(a,mb,rootFolder.id,{active:true,name:rootFolder.name,parentId:subFolder.id,position:0,expectedRevision:1},randomUUID()),400);
 await rejects(fs.setFolder(b,mb2,null,{active:true,name:'Other folder',parentId:rootFolder.id,position:0,expectedRevision:0},randomUUID()),404);
 const folderMail=await s.ingestFixture(mb,{...input,remoteMessageId:'folder-message',subject:'Fixture filed mail'});
 const membership=await fs.moveMessage(a,folderMail.id,{folderId:subFolder.id,expectedRevision:0},randomUUID());assert.equal(membership.folderId,subFolder.id);
 assert.equal((await s.getMessage(a,folderMail.id)).folder,'inbox');
 assert.ok((await s.listMessages(a,mb,{folder:'all',customFolderId:subFolder.id})).messages.some(x=>x.id===folderMail.id));
 await rejects(fs.setFolder(a,mb,subFolder.id,{active:false,expectedRevision:1},randomUUID()),422);
 await rejects(s.listMessages(b,mb2,{folder:'all',customFolderId:subFolder.id}),404);
 await fs.moveMessage(a,folderMail.id,{folderId:null,expectedRevision:1},randomUUID());
 assert.equal((await s.listMessages(a,mb,{folder:'all',customFolderId:subFolder.id})).messages.length,0);
 pass('J29 nested private folder tree, cycle prevention, explicit filing and non-destructive removal');
 const smart=await fs.setSmart(a,mb,{enabled:true,expectedRevision:0},randomUUID());assert.equal(smart.enabled,true);
 const smartSource=await s.ingestFixture(mb,{...input,remoteMessageId:'smart-source',sender:'newsletter@example.test'});
 await fs.classify(a,smartSource.id,{bucket:'other',always:true,expectedRevision:1},randomUUID());
 assert.equal((await s.publishNotification(smartSource.notificationId)).state,'cancelled');
 const otherMail=await s.ingestFixture(mb,{...input,remoteMessageId:'smart-other',sender:'newsletter@example.test'});assert.equal(otherMail.notificationId,null);
 assert.equal((await fs.getClassification(a,otherMail.id)).bucket,'other');
 const priorityMail=await s.ingestFixture(mb,{...input,remoteMessageId:'smart-priority',sender:'unclassified@example.test'});assert.ok(priorityMail.notificationId);
 assert.ok((await s.listMessages(a,mb,{folder:'inbox',smartBucket:'other'})).messages.some(m=>m.id===otherMail.id));
 await fs.classify(a,otherMail.id,{bucket:'priority',always:false,expectedRevision:1},randomUUID());
 const stillOther=await s.ingestFixture(mb,{...input,remoteMessageId:'smart-other-again',sender:'newsletter@example.test'});assert.equal(stillOther.notificationId,null);
 assert.equal((await fs.getSmart(b,mb2)).enabled,false);
 pass('J30 Smart Inbox manual/explicit sender classification, safe default and notification suppression');
 // Actual native writer reuses core room locks/events/stream. Additional lock and
 // write grants exist only in this disposable fixture.
 await pool.query('GRANT UPDATE(id) ON public.rooms,public.users TO dice_mail_runtime;GRANT UPDATE(user_id) ON public.members TO dice_mail_runtime;GRANT UPDATE(epoch) ON public.member_epochs TO dice_mail_runtime');
 const nativeMail=createPostgresMail(rolePool,{publishCard:publishTypedMailCard,attachmentCipher,attachmentScanner});
 const nativeInput=await nativeMail.ingestFixture(mb,{...input,remoteMessageId:'typed-native-source',subject:'Fixture typed card',sender:'native-card@example.test'});
 const nativeShare=await nativeMail.shareMail(a,nativeInput.id,{sourceVersion:1,targets:[target2],confirmScope:true},randomUUID());
 const typed=await nativeMail.getChatCard(f,nativeShare.chatMessageId);assert.equal(typed.kind,'mail_share');assert.equal(typed.subject,'Fixture typed card');assert.ok(!Object.hasOwn(typed,'bodyText'));
 await rejects(nativeMail.getChatCard(b,nativeShare.chatMessageId),404);
 const core=createPostgresMessages(pool);const nativeHistory=await core.history(mr2,f,'0');assert.ok(nativeHistory.messages.some(m=>m.id===nativeShare.chatMessageId&&m.text==='Shared email'));
 assert.equal(nativeHistory.messages.find(m=>m.id===nativeShare.chatMessageId).typed_card_kind,'mail_share');
 await rejects(core.forward(mr2,f,{ids:[nativeShare.chatMessageId],revisions:[0],destinations:[mr2],kind:'individual',comment:'',operation_id:randomUUID()}),409);
 await rejects(core.edit(mr2,a,nativeShare.chatMessageId,{edit_id:randomUUID(),expected_revision:0,text:'Changed typed marker'}),409);
 const coreSearch=await core.searchGlobal(f,new URLSearchParams({q:'Fixture typed card',scope:'messages'}));assert.equal(coreSearch.messages.length,0);
 pass('J34 native card cannot be edited or forwarded through generic core; subject not exposed by core search');

 const nativeNotice=await nativeMail.publishNotification(nativeInput.notificationId);const noticeCard=await nativeMail.getChatCard(a,nativeNotice.chatMessageId);assert.equal(noticeCard.messageId,nativeInput.id);await rejects(nativeMail.getChatCard(f,nativeNotice.chatMessageId),404);
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.chat_card_refs')).rows[0].n,2);
 await assert.rejects(pool.query("UPDATE dice_mail.chat_card_refs SET kind='mail_assistant' WHERE chat_message_id=$1",[nativeShare.chatMessageId]),{code:'23514'});
 await withModuleBrowser({actor:f,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{await page.goto(base+'?chat-card='+nativeShare.chatMessageId);await page.getByRole('button',{name:'Fixture typed card',exact:true}).click();await page.locator('dialog[open]').getByText('Fixture plain text',{exact:true}).waitFor()});
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{await page.goto(base+'?chat-card='+nativeNotice.chatMessageId);await page.getByRole('button',{name:'Fixture typed card',exact:true}).click();assert.equal(await page.evaluate(()=>window.__openedMail),nativeInput.id)});
 await withModuleBrowser({actor:f,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base+'?chat-card='+nativeShare.chatMessageId);
  await page.getByRole('button',{name:'Fixture typed card',exact:true}).click();
  await page.locator('dialog[open]').getByText('Fixture plain text',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>window.__refreshCard()),true);
  await page.locator('dialog[open]').getByText('Fixture plain text',{exact:true}).waitFor();
  await nativeMail.revokeShare(a,nativeShare.targetId,{expectedRevision:1},randomUUID());
  assert.equal(await page.evaluate(()=>window.__refreshCard()),false);
  await page.getByText('Unavailable',{exact:true}).waitFor();
  assert.equal(await page.locator('dialog[open]').count(),0);
  assert.equal(await page.getByText('Fixture plain text',{exact:true}).count(),0);
  assert.equal(await page.getByRole('button',{name:'Fixture typed card',exact:true}).count(),0);
 });
 await rejects(nativeMail.getChatCard(f,nativeShare.chatMessageId),404);
 pass('J33 Chrome revalidation preserves valid viewer and removes card subject and open private detail after revocation');

 pass('J31 native transactional typed mail card publication, core history, scoped resolution and Chrome detail/deep-link');
 await withModuleBrowser({actor:a,route:x=>mailRoute(s,x)},async(page,base)=>{
  await page.goto(base);await page.getByRole('button',{name:'Personal folders',exact:true}).click();
  const dialog=page.locator('dialog[open]');await dialog.getByRole('button',{name:'New folder',exact:true}).click();
  await dialog.getByLabel('Name',{exact:true}).fill('Browser folder');await dialog.getByLabel('Parent folder',{exact:true}).selectOption(rootFolder.id);await dialog.getByRole('button',{name:'Save',exact:true}).click();
  await dialog.getByRole('button',{name:'Browser folder',exact:true}).waitFor();await dialog.getByRole('button',{name:'Close',exact:true}).click();
  await page.getByRole('button',{name:/Fixture filed mail/}).click();await page.getByRole('button',{name:'Move to folder',exact:true}).click();
  const created=(await fs.listFolders(a,mb)).folders.find(x=>x.name==='Browser folder');await page.locator('dialog[open]').getByLabel('Folder',{exact:true}).selectOption(created.id);await page.locator('dialog[open]').getByRole('button',{name:'Save',exact:true}).click();await page.locator('dialog[open]').waitFor({state:'hidden'});
  await page.getByRole('button',{name:'Browser folder',exact:true}).click();await page.getByRole('button',{name:/Fixture filed mail/}).waitFor();
  await page.getByRole('button',{name:/^Other \(\d+\)$/}).click();await page.getByRole('button',{name:/Fixture mail/}).first().waitFor();
 });
 assert.equal((await fs.getMembership(a,folderMail.id)).folderId,(await fs.listFolders(a,mb)).folders.find(x=>x.name==='Browser folder').id);
 pass('J32 Chrome nested folder creation and explicit filing, Smart Inbox Other navigation');
 await pool.query('CREATE ROLE dice_runtime NOLOGIN');
 for(const f of ['mail-project-links-v1','mail-project-links-grants'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 const registry=createProjectRegistry(pool),denyPolicy=new Set();
 const projectLinks=createMailProjectLinks(pool,{assertProjectAccess,assertMailSharePolicy:async(c,x)=>{if(denyPolicy.has(x.actor))throw Object.assign(Error('Fixture policy deny'),{status:403})}});
 const project=await registry.createProject(d,{code:'MAIL-QA',name:'Project Mail QA',members:[a,b,f]});
 const msg1=await nativeMail.ingestFixture(mb,{...input,remoteMessageId:'project-mail-qa1',subject:'Project link mail one'});
 const msg2=await nativeMail.ingestFixture(mb,{...input,remoteMessageId:'project-mail-qa2',subject:'Project link mail two'});
 const linkData={active:true,source_version:1,expected_revision:0,reason:'Project fixture'};
 const link1=await projectLinks.setLink(a,msg1.id,project.project_id,linkData,randomUUID());
 await projectLinks.setLink(a,msg2.id,project.project_id,linkData,randomUUID());
 const common=createProjectService(pool,{registry,adapters:{mail:projectLinks}});
 const first=await common.overview(a,project.project_id,new URLSearchParams('limit=1'));
 assert.equal(first.sections.mail.items.length,1);assert.ok(first.sections.mail.next_cursor);
 const second=await common.overview(a,project.project_id,new URLSearchParams({limit:'1',mail_after:first.sections.mail.next_cursor}));
 assert.equal(second.sections.mail.items.length,1);assert.equal(second.sections.mail.next_cursor,null);
 // f is a project member but not a mailbox delegate. Previous chat share does
 // not grant native source read or project association.
 assert.deepEqual((await common.overview(f,project.project_id)).sections.mail.items,[]);
 await rejects(projectLinks.getLinks(f,msg1.id),404);
 denyPolicy.add(a);assert.deepEqual((await common.overview(a,project.project_id)).sections.mail.items,[]);denyPolicy.delete(a);
 const renamed=await registry.updateProject(d,{id:project.project_id,expected_revision:1,name:'Renamed Project Mail QA',archived:false});
 assert.equal((await projectLinks.getLinks(a,msg1.id)).links[0].id,link1.id);
 const archived=await registry.updateProject(d,{id:project.project_id,expected_revision:renamed.revision,name:'Renamed Project Mail QA',archived:true,reason:'Archive fixture'});
 assert.equal((await common.overview(a,project.project_id)).sections.mail.items.length,2);
 await rejects(projectLinks.setLink(a,msg1.id,project.project_id,{active:false,expected_revision:1,reason:'Archive denial'},randomUUID()),403);
 const reopened=await registry.updateProject(d,{id:project.project_id,expected_revision:archived.revision,name:'Renamed Project Mail QA',archived:false,reason:'Reopen fixture'});
 pass('J35 common registry, scoped adapter pagination, native mailbox policy, rename/archive/reactivation');
 const route=x=>x.url.pathname.endsWith('/test-project-directory')?registry.list(x.actor):x.url.pathname.includes('/projects')?mailProjectRoute(projectLinks,x):mailRoute(nativeMail,x);
 await withModuleBrowser({actor:a,route},async(page,base)=>{
  await page.goto(base+'?projects');
  await page.getByRole('button',{name:'Project mail',exact:true}).click();
  await page.locator('dialog[open]').getByLabel('Project',{exact:true}).selectOption(project.project_id);
  await page.getByRole('button',{name:'Project link mail one · Source version 1',exact:true}).click();
  await page.locator('.dm-reader h2').getByText('Project link mail one',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Project links',exact:true}).click();
  await page.getByText('MAIL-QA · Renamed Project Mail QA · Source version 1',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Create project task',exact:true}).click();
  assert.deepEqual(await page.evaluate(()=>window.__taskSource),{module:'mail',object_id:msg1.id,revision:1,project_id:project.project_id,project_revision:reopened.revision,relation_revision:1});
  await page.getByRole('button',{name:'Project links',exact:true}).click();
  await page.getByRole('button',{name:'Create project event',exact:true}).click();
  assert.equal((await page.evaluate(()=>window.__eventSource)).object_id,msg1.id);
  await page.getByRole('button',{name:'Project links',exact:true}).click();
  const dlg=page.locator('dialog[open]');await dlg.getByLabel('Project',{exact:true}).selectOption(project.project_id);
  await dlg.getByLabel('Project links',{exact:true}).selectOption('unlink');await dlg.getByLabel('Reason',{exact:true}).fill('Fixture unlink');await dlg.getByRole('button',{name:'Save',exact:true}).click();
  await dlg.getByRole('button',{name:'Close',exact:true}).waitFor();
 });
 assert.equal((await projectLinks.getLinks(a,msg1.id)).links[0].active,false);
 assert.equal((await common.overview(a,project.project_id)).sections.mail.items.length,1);
 await registry.setProjectMembership(d,{project_id:project.project_id,user_id:a,enabled:false,expected_revision:reopened.revision});
 await rejects(common.overview(a,project.project_id),403);
 assert.equal((await projectLinks.getLinks(a,msg2.id)).links.length,0);
 assert.equal((await nativeMail.getMessage(a,msg2.id)).subject,'Project link mail two');
 pass('J36 Chrome project mailbox view and explicit links, pinned native Task/Event handoff, membership revocation preserves personal mail');
 // Filter-bound cursor uses database microsecond ordering, with stable UUID ties.
 const threaded=[];
 for(let n=0;n<3;n++)threaded.push(await nativeMail.ingestFixture(mb,{...input,remoteMessageId:'beta3-review-thread-'+n,remoteThreadId:'beta3-review-thread',receivedAt:'2026-12-06T08:00:00Z',subject:'Beta3 thread '+n}));
 for(const order of ['newest','oldest']){
  let cursor=null,ids=[];for(let i=0;i<4;i++){const r=await nativeMail.listMessages(a,mb,{folder:'inbox',query:'Beta3 thread',limit:1,order,after:cursor});ids.push(...r.messages.map(x=>x.id));cursor=r.nextCursor??null;if(!cursor)break}
  assert.equal(ids.length,3);assert.equal(new Set(ids).size,3)
 }
 const firstPage=await nativeMail.listMessages(a,mb,{folder:'inbox',query:'Beta3 thread',limit:1});
 await rejects(nativeMail.listMessages(a,mb,{folder:'inbox',query:'different query',limit:1,after:firstPage.nextCursor}),400);
 await rejects(nativeMail.listMessages(f,mb,{folder:'inbox',query:'Beta3 thread',limit:1,after:firstPage.nextCursor}),404);
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base+'?settings');await page.getByLabel('Email display order',{exact:true}).selectOption('group');
  await page.getByLabel('Display order',{exact:true}).selectOption('oldest');await page.getByLabel('Attachment placement',{exact:true}).selectOption('above');
  await page.getByRole('button',{name:'Save',exact:true}).first().click();await page.getByText('Saved',{exact:true}).first().waitFor();
  await page.reload();await page.getByLabel('Attachment placement',{exact:true}).waitFor();assert.equal(await page.getByLabel('Attachment placement',{exact:true}).inputValue(),'above');
  await page.goto(base);await page.getByLabel('Search mail',{exact:true}).fill('Beta3 thread');
  await page.locator('.dm-thread-group').getByText('Conversation · 3',{exact:true}).waitFor();
  const rows=page.locator('.dm-row');await rows.first().focus();await page.keyboard.press('ArrowDown');
  assert.equal(await rows.nth(1).evaluate(el=>el===document.activeElement),true);
  await page.keyboard.press('ArrowUp');assert.equal(await rows.first().evaluate(el=>el===document.activeElement),true);
  await page.locator('.dm-row').filter({hasText:'Beta3 thread 0'}).click();
  await page.getByRole('button',{name:'View conversation',exact:true}).click();
  await page.locator('dialog[open]').getByRole('button',{name:/Beta3 thread 2/}).click();await page.locator('.dm-reader h2').getByText('Beta3 thread 2',{exact:true}).waitFor();
  if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-conversation.png'});
 });
 pass('J39 query-bound stable cursor and browser grouping/sort/attachment-placement preference persistence, native conversation navigation and focused Up/Down keys');
 // Delegate sees only its currently authorized mailbox; revocation clears an
 // already open source and sensitive source dialog on host refresh.
 const g=await mailboxAdmin.grants(d,mb);
 const previousGrant=g.grants.find(x=>x.userId===f);
 const grant=await mailboxAdmin.setGrant(d,mb,f,{canRead:true,canSend:false,canShare:false,revoked:false,expectedRevision:previousGrant?.revision??0},randomUUID());
 await withModuleBrowser({actor:f,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base);await page.getByLabel('Search mail',{exact:true}).fill('Beta3 thread');
  await page.locator('.dm-row').filter({hasText:'Beta3 thread 0'}).click();
  await page.getByRole('button',{name:'View conversation',exact:true}).click();
  await page.locator('dialog[open]').getByRole('button',{name:/Beta3 thread 2/}).waitFor();
  await mailboxAdmin.setGrant(d,mb,f,{canRead:false,canSend:false,canShare:false,revoked:true,expectedRevision:grant.revision},randomUUID());
  await page.evaluate(()=>window.__mailModule.revalidate());
  assert.equal(await page.locator('dialog[open]').count(),0);assert.equal(await page.locator('.dm-reader h2').count(),0);
  assert.equal(await page.locator('.dm-row').filter({hasText:'Beta3 thread'}).count(),0);
 });
 pass('J40 browser mailbox grant revocation clears open native thread and reader on refresh');
 {
 await pool.query(await readFile(new URL('../infra/postgres/mail-draft-review-v2.sql',import.meta.url),'utf8'));
 const alias=(await pool.query("INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified) VALUES($1,'alias@example.test',true) RETURNING id",[mb])).rows[0].id;
 const disabledAlias=(await pool.query("INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified,enabled) VALUES($1,'disabled@example.test',true,false) RETURNING id",[mb])).rows[0].id;
 assert.ok((await pool.query('SELECT sender_identity_id FROM dice_mail.draft_version_senders WHERE draft_id=$1 AND revision=1',[draft.id])).rows[0].sender_identity_id===sender);
 const fwd=await nativeMail.createReplyDraft(a,attMail.id,{sourceVersion:1,senderIdentityId:sender,kind:'forward'},randomUUID());
 assert.equal(fwd.reviewReady,true);assert.equal(fwd.sourceAttachments.length,2);assert.deepEqual(fwd.attachments,[]);
 const input2={expectedRevision:1,mailboxId:mb,senderIdentityId:alias,envelope:{...fwd.envelope,to:['review@example.test']},bodyText:'Reviewed fixture',attachmentIds:[fileA.id]};
 await rejects(nativeMail.updateDraft(a,fwd.id,{...input2,senderIdentityId:otherSender},randomUUID()),403);
 await rejects(nativeMail.updateDraft(a,fwd.id,{...input2,senderIdentityId:disabledAlias},randomUUID()),403);
 await rejects(nativeMail.updateDraft(a,fwd.id,{...input2,attachmentIds:[blocked.id]},randomUUID()),404);
 const updateOp=randomUUID(),nextDraft=await nativeMail.updateDraft(a,fwd.id,input2,updateOp);
 assert.equal(nextDraft.senderIdentityId,alias);assert.deepEqual(nextDraft.attachments.map(x=>x.id),[fileA.id]);assert.notEqual(nextDraft.recipientHash,fwd.recipientHash);
 assert.equal((await nativeMail.updateDraft(a,fwd.id,input2,updateOp)).revision,2);
 await rejects(nativeMail.queueDraft(a,fwd.id,{expectedRevision:2,confirmRecipientHash:nextDraft.recipientHash},randomUUID()),422);
 assert.deepEqual((await pool.query('SELECT sender_identity_id FROM dice_mail.draft_version_senders WHERE draft_id=$1 ORDER BY revision',[fwd.id])).rows.map(x=>x.sender_identity_id),[sender,alias]);
 await assert.rejects(pool.query('DELETE FROM dice_mail.draft_version_attachments WHERE draft_id=$1',[fwd.id]),{code:'23514'});
 await rejects(nativeMail.getDraft(f,fwd.id),404);
 const remove=await nativeMail.updateDraft(a,fwd.id,{...input2,expectedRevision:2,attachmentIds:[]},randomUUID());assert.equal(remove.attachments.length,0);
 await rejects(nativeMail.queueDraft(a,fwd.id,{expectedRevision:3,confirmRecipientHash:fwd.recipientHash},randomUUID()),400);
 const fixtureJob=await nativeMail.queueDraft(a,fwd.id,{expectedRevision:3,confirmRecipientHash:remove.recipientHash},randomUUID());
 await rejects(nativeMail.updateDraft(a,fwd.id,{...input2,expectedRevision:3},randomUUID()),409);
 await nativeMail.cancelJob(a,fixtureJob.jobId,{expectedRevision:1},randomUUID());
 pass('J-W2-04 draft sender revision history, scanned source attachment references, replay and fixture-only queue guard');
 const moveFixture=await nativeMail.ingestFixture(mb,{...input,remoteMessageId:'worker2-move-fixture',subject:'Worker2 move fixture'});
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base+'?reference');
  await page.getByLabel('Search mail',{exact:true}).fill('Fixture attachment mail');
  await page.locator('.dm-row').filter({hasText:'Fixture attachment mail'}).click();
  await page.getByRole('button',{name:'Forward',exact:true}).click();await page.locator('dialog[open]').getByRole('button',{name:'Compose',exact:true}).click();
  const editor=page.locator('.dm-native-compose[open]');await editor.waitFor();
  await editor.getByLabel('From',{exact:true}).selectOption(alias);await editor.getByLabel('To',{exact:true}).fill('review@example.test');
  await editor.getByLabel('Subject',{exact:true}).fill('Worker2 reviewed attachment');
  await editor.getByLabel(fileA.name,{exact:true}).check();
  await editor.getByRole('button',{name:'Preview',exact:true}).click();
  const preview=editor.getByRole('region',{name:'Draft preview',exact:true});await preview.waitFor();
  assert.ok((await preview.innerText()).includes('alias@example.test'));assert.ok((await preview.innerText()).includes(fileA.name));
  if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-draft-preview.png'});
  await editor.getByRole('button',{name:'Save draft',exact:true}).click();await editor.waitFor({state:'hidden'});
  await page.getByLabel('Search mail',{exact:true}).fill('Worker2 reviewed attachment');
  await page.locator('.dm-row').filter({hasText:'Worker2 reviewed attachment'}).click();await editor.waitFor();
  assert.equal(await editor.getByLabel('From',{exact:true}).inputValue(),alias);assert.equal(await editor.getByLabel(fileA.name,{exact:true}).isChecked(),true);
  await editor.getByRole('button',{name:'Cancel',exact:true}).click();
  await page.locator('.dm-folders').getByRole('button',{name:'Inbox',exact:true}).click();
  await page.getByLabel('Search mail',{exact:true}).fill('Worker2 move fixture');await page.locator('.dm-row').filter({hasText:'Worker2 move fixture'}).click();
  await page.locator('.dm-reader-more summary').click();await page.locator('.dm-reader-more').getByRole('button',{name:'Trash',exact:true}).click();
  await page.locator('dialog[open]').getByRole('button',{name:'Confirm move',exact:true}).click();
  await page.locator('.dm-row').filter({hasText:'Worker2 move fixture'}).waitFor({state:'detached'});
  assert.equal((await nativeMail.getMessage(a,moveFixture.id)).folder,'trash');
  await page.locator('.dm-folders').getByRole('button',{name:'Trash',exact:true}).click();await page.locator('.dm-row').filter({hasText:'Worker2 move fixture'}).click();
  await page.locator('.dm-reader-more summary').click();await page.locator('.dm-reader-more').getByRole('button',{name:'Inbox',exact:true}).click();
  await page.locator('.dm-row').filter({hasText:'Worker2 move fixture'}).waitFor({state:'detached'});
  assert.equal((await nativeMail.getMessage(a,moveFixture.id)).folder,'inbox')
 });
 const uiDraft=(await nativeMail.listDrafts(a,mb)).drafts.find(x=>x.envelope.subject==='Worker2 reviewed attachment');
 assert.ok(uiDraft);assert.equal(uiDraft.senderIdentityId,alias);assert.deepEqual(uiDraft.attachments.map(x=>x.id),[fileA.id]);
 pass('J-W2-05 Chrome native draft preview and persisted source attachments, verified sender change, trash confirmation and inbox restore');
 const filtered=await nativeMail.listMessages(a,mb,{folder:'all',from:'SENDER@example.test',subject:'Fixture attachment mail',since:'2026-12-06T00:00:00Z',before:'2026-12-07T00:00:00Z',hasAttachments:'yes',limit:1});
 assert.equal(filtered.messages.length,1);assert.equal(filtered.messages[0].id,attMail.id);
 assert.equal((await nativeMail.listMessages(a,mb,{folder:'all',subject:'Fixture attachment mail',hasAttachments:'no'})).messages.length,0);
 assert.equal((await nativeMail.listMessages(a,mb,{folder:'all',subject:'Fixture attachment mail',since:'2026-12-07T00:00:00Z'})).messages.length,0);
 await rejects(nativeMail.listMessages(f,mb,{folder:'all',hasAttachments:'yes'}),404);
 await rejects(nativeMail.listMessages(a,mb,{since:'2026-12-07T00:00:00Z',before:'2026-12-06T00:00:00Z'}),400);
 const page1=await nativeMail.listMessages(a,mb,{folder:'all',from:'sender@example.test',limit:1});assert.ok(page1.nextCursor);
 await rejects(nativeMail.listMessages(a,mb,{folder:'all',from:'sender@example.test',subject:'Other',after:page1.nextCursor,limit:1}),400);
 const doomed=await nativeMail.createDraft(a,{...draftInput,envelope:{to:['review@example.test'],subject:'Explicit discard fixture'}},randomUUID());
 await rejects(nativeMail.discardDraft(a,doomed.id,{expectedRevision:1,confirm:false},randomUUID()),400);
 await rejects(nativeMail.discardDraft(a,doomed.id,{expectedRevision:2,confirm:true},randomUUID()),409);
 await rejects(nativeMail.discardDraft(f,doomed.id,{expectedRevision:1,confirm:true},randomUUID()),404);
 const discardOp=randomUUID(),discardData={expectedRevision:1,confirm:true};
 assert.equal((await nativeMail.discardDraft(a,doomed.id,discardData,discardOp)).state,'cancelled');
 assert.equal((await nativeMail.discardDraft(a,doomed.id,discardData,discardOp)).state,'cancelled');
 await rejects(nativeMail.updateDraft(a,doomed.id,{...draftInput,expectedRevision:1},randomUUID()),409);
 assert.ok(!(await nativeMail.listDrafts(a,mb)).drafts.some(d=>d.id===doomed.id));
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.draft_versions WHERE draft_id=$1',[doomed.id])).rows[0].n,1);
 pass('J-W2-06 advanced mailbox query before pagination, filter-bound cursor and explicit terminal draft discard with history');
 const uiDiscard=await nativeMail.createDraft(a,{...draftInput,envelope:{to:['review@example.test'],subject:'Browser discard fixture'}},randomUUID());
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base+'?reference');
  await page.getByRole('button',{name:'Filter',exact:true}).click();
  let dialog=page.locator('dialog[open]');await dialog.getByLabel('Exact sender address',{exact:true}).fill('sender@example.test');
  await dialog.getByLabel('Subject contains',{exact:true}).fill('Fixture attachment mail');
  await dialog.getByLabel('Received from (UTC)',{exact:true}).fill('2026-12-06');
  await dialog.getByLabel('Received before (UTC)',{exact:true}).fill('2026-12-07');
  await dialog.getByLabel('Attachments',{exact:true}).selectOption('yes');
  await dialog.getByRole('button',{name:'Apply filters',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.dm-row').length===1&&document.querySelector('.dm-row')?.textContent.includes('Fixture attachment mail'));
  assert.equal(await page.locator('.dm-row').count(),1);
  if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-advanced-search.png'});
  await page.getByRole('button',{name:'Filter (5)',exact:true}).click();await page.locator('dialog[open]').getByRole('button',{name:'Clear filters',exact:true}).click();
  await page.locator('.dm-folders').getByRole('button',{name:'Drafts',exact:true}).click();await page.getByLabel('Search mail',{exact:true}).fill('Browser discard fixture');
  await page.locator('.dm-row').filter({hasText:'Browser discard fixture'}).click();
  await page.locator('.dm-native-compose[open]').getByRole('button',{name:'Discard draft',exact:true}).click();
  await page.locator('dialog[open]').getByRole('button',{name:'Confirm discard',exact:true}).click();
  await page.locator('.dm-row').filter({hasText:'Browser discard fixture'}).waitFor({state:'detached'});
 });
 assert.equal((await nativeMail.getDraft(a,uiDiscard.id)).state,'cancelled');
 pass('J-W2-07 Chrome explicit advanced search, filter reset and confirmed discard of saved draft');
 await pool.query(await readFile(new URL('../infra/postgres/mail-draft-format-uploads-v1.sql',import.meta.url),'utf8'));
 const local=createPostgresMail(rolePool,{publishCard:publishTypedMailCard,attachmentCipher,attachmentScanner,authorizeDraftUpload:async(c,actor,mailbox)=>actor===a&&mailbox===mb});
 const bodyText='Reviewed body <img onerror=alert(1)>',formatRanges=[{start:0,end:8,styles:['bold','underline']}],upload={name:'local-fixture.txt',mediaType:'text/plain',base64:Buffer.from('synthetic local attachment').toString('base64')};
 const formatted={...draftInput,envelope:{to:['review@example.test'],subject:'Formatted upload fixture'},bodyText,formatRanges,newUploads:[upload]};
 await rejects(nativeMail.createDraft(a,formatted,randomUUID()),503);
 const malicious={...formatted,formatRanges:[{start:0,end:3,styles:['script']}]};await rejects(local.createDraft(a,malicious,randomUUID()),400);
 const blockedUpload=createPostgresMail(rolePool,{attachmentCipher,attachmentScanner:async()=>({verdict:'quarantined',engineVersion:'fixture-quarantine'}),authorizeDraftUpload:async()=>true});
 await rejects(blockedUpload.createDraft(a,formatted,randomUUID()),422);
 const key=randomUUID(),rich=await local.createDraft(a,formatted,key);
 assert.equal(rich.bodyText,bodyText);assert.deepEqual(rich.formatRanges,formatRanges);assert.equal(rich.uploads.length,1);assert.equal(rich.uploadAvailable,true);
 assert.equal((await local.createDraft(a,formatted,key)).id,rich.id);
 const id=rich.uploads[0].id;
 assert.equal((await local.getDraftUpload(a,rich.id,id)).base64,upload.base64);
 await rejects(local.getDraftUpload(f,rich.id,id),404);await rejects(nativeMail.getDraftUpload(a,rich.id,id),404);
 await rejects(local.queueDraft(a,rich.id,{expectedRevision:1,confirmRecipientHash:rich.recipientHash},randomUUID()),422);
 await rejects(local.updateDraft(a,rich.id,{...draftInput,expectedRevision:1,bodyText:'changed'},randomUUID()),400);
 const plain=await local.updateDraft(a,rich.id,{...draftInput,expectedRevision:1,bodyText,formatRanges:[],retainUploadIds:[]},randomUUID());
 assert.deepEqual(plain.formatRanges,[]);assert.deepEqual(plain.uploads,[]);await rejects(local.getDraftUpload(a,rich.id,id),404);
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.draft_uploads WHERE id=$1 AND encrypted_bytes<>$2',[id,Buffer.from(upload.base64,'base64')])).rows[0].n,1);
 await assert.rejects(rolePool.query('DELETE FROM dice_mail.draft_uploads'),{code:'42501'});
 pass('J-W2-08 bounded safe formatting and explicit encrypted scanned local draft files, no delivery, exact revision and ACL');
 await withModuleBrowser({actor:a,route:x=>mailRoute(local,x)},async(page,base)=>{
  await page.goto(base+'?reference');
  await page.getByRole('button',{name:'Compose',exact:true}).click();
  const editor=page.locator('.dm-native-compose[open]');await editor.getByLabel('To',{exact:true}).fill('review@example.test');
  await editor.getByLabel('Subject',{exact:true}).fill('Browser formatted fixture');
  const body=editor.getByLabel('Message',{exact:true});await body.fill('Test bold <img src=x onerror=alert(1)>');
  const normal=(await editor.boundingBox()).width;await editor.getByRole('button',{name:'Expand editor',exact:true}).click();assert.ok((await editor.boundingBox()).width>normal);assert.equal(await body.inputValue(),'Test bold <img src=x onerror=alert(1)>');assert.equal(await editor.getByLabel('Subject',{exact:true}).inputValue(),'Browser formatted fixture');
  if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-expanded-compose.png'});
  await editor.getByRole('button',{name:'Restore editor',exact:true}).click();assert.equal((await editor.boundingBox()).width,normal);assert.equal(await body.inputValue(),'Test bold <img src=x onerror=alert(1)>');
  await body.evaluate(el=>{el.focus();el.setSelectionRange(0,9)});
  const bold=editor.getByRole('button',{name:'Bold',exact:true});await bold.click();assert.equal(await bold.getAttribute('aria-pressed'),'true');await bold.click();assert.equal(await bold.getAttribute('aria-pressed'),'false');await bold.click();assert.equal(await bold.getAttribute('aria-pressed'),'true');
  await editor.getByLabel('Add files',{exact:true}).setInputFiles({name:'browser-fixture.txt',mimeType:'text/plain',buffer:Buffer.from('Synthetic file')});
  await editor.getByText('browser-fixture.txt',{exact:true}).waitFor();
  await editor.getByRole('button',{name:'Preview',exact:true}).click();
  const preview=editor.getByRole('region',{name:'Draft preview',exact:true});await preview.waitFor();
  assert.equal(await preview.locator('.dm-format-bold').innerText(),'Test bold');assert.equal(await preview.locator('img').count(),0);
  if(process.env.DICE_WORKER2_CAPTURE_DIR)await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-format-upload-review.png'});
  await editor.getByRole('button',{name:'Save draft',exact:true}).click();await editor.waitFor({state:'hidden'});
  await page.getByLabel('Search mail',{exact:true}).fill('Browser formatted fixture');
  await page.locator('.dm-row').filter({hasText:'Browser formatted fixture'}).click();await editor.waitFor();
  await editor.getByRole('button',{name:'Convert to plain text',exact:true}).click();let confirm=page.locator('dialog[open]').last();await confirm.getByRole('button',{name:'Cancel',exact:true}).click();await editor.getByRole('button',{name:'Preview',exact:true}).click();assert.equal(await editor.locator('.dm-format-bold').count(),1);await editor.getByRole('button',{name:'Back to draft',exact:true}).click();
  await editor.getByRole('button',{name:'Convert to plain text',exact:true}).click();confirm=page.locator('dialog[open]').last();await confirm.getByRole('button',{name:'Confirm plain text',exact:true}).click();await editor.getByRole('button',{name:'Preview',exact:true}).click();
  assert.equal(await editor.locator('.dm-format-bold').count(),0);
  await editor.getByRole('button',{name:'Save draft',exact:true}).click();await editor.waitFor({state:'hidden'});
 });
 const verified=(await local.listDrafts(a,mb)).drafts.find(x=>x.envelope.subject==='Browser formatted fixture');assert.ok(verified);assert.deepEqual(verified.formatRanges,[]);assert.equal(verified.uploads.length,1);
 pass('J-W2-09 Chrome passage format, safe text preview, file upload and lossless plain-text conversion');
 const importMail=createPostgresMail(rolePool,{publishCard:publishTypedMailCard,attachmentCipher,attachmentScanner,authorizeMailboxImport:async(c,actor,id)=>actor===a&&id===mb});
 const makeArchive=(id,subject='Imported fixture',body='Review archive body')=>['From sender@example.test Sun Dec  6 12:00:00 2026','From: sender@example.test','To: owner@example.test','Date: Sun, 06 Dec 2026 12:00:00 +0700','Message-ID: <'+id+'@example.test>','Subject: '+subject,'Content-Type: text/plain; charset=UTF-8','',''+body,''].join('\n');
 const archive=makeArchive('archive-fixture-1'),importKey=randomUUID(),np=(await pool.query('SELECT count(*)::int n FROM dice_mail.bot_notifications')).rows[0].n;
 assert.equal((await nativeMail.importCapabilities(a,mb)).mboxPlainImport,false);
 await rejects(nativeMail.importMbox(a,mb,{archive,confirm:true},randomUUID()),403);
 await rejects(importMail.importMbox(f,mb,{archive,confirm:true},randomUUID()),404);
 const imported=await importMail.importMbox(a,mb,{archive,confirm:true},importKey);assert.equal(imported.imported,1);
 assert.deepEqual(await importMail.importMbox(a,mb,{archive,confirm:true},importKey),imported);
 assert.equal((await importMail.importMbox(a,mb,{archive,confirm:true},randomUUID())).existing,1);
 assert.equal((await importMail.getMessage(a,imported.items[0].id)).folder,'archive');
 assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.bot_notifications')).rows[0].n,np);
 await rejects(importMail.importMbox(a,mb,{archive:makeArchive('archive-fixture-2')+makeArchive('archive-fixture-1','Changed original'),confirm:true},randomUUID()),409);
 assert.equal((await importMail.listMessages(a,mb,{folder:'archive',query:'Imported fixture'})).messages.filter(x=>x.subject==='Imported fixture').length,1);
 await rejects(importMail.importMbox(a,mb,{archive:archive.replace('text/plain','text/html'),confirm:true},randomUUID()),422);
 await withModuleBrowser({actor:a,route:x=>mailRoute(importMail,x)},async(page,base)=>{
  await page.goto(base+'?settings');await page.getByLabel('MBOX archive',{exact:true}).setInputFiles({name:'fixture.mbox',mimeType:'application/mbox',buffer:Buffer.from(makeArchive('archive-browser','Browser imported archive'))});
  await page.getByLabel('I reviewed this archive and destination',{exact:true}).check();await page.getByRole('button',{name:'Import into Archive',exact:true}).click();await page.getByText('Imported: 1 / Existing: 0',{exact:true}).waitFor();
 });
 pass('J-W2-10 approved fixture plain MBOX archive import, dedup, atomic conflict rollback, no notifications, browser settings');
 // Core native group creation is injected into the same transaction, with a
 // privileged fixture pool only for this test of the composed core adapter.
 const composed=createPostgresMail(pool,{publishCard:publishTypedMailCard,attachmentCipher,attachmentScanner,createShareGroup:core.createMeetingGroupInTransaction});
 const roomCount=async()=>Number((await pool.query('SELECT count(*) n FROM public.rooms')).rows[0].n);
 const groupData={sourceVersion:1,newGroup:{name:'New shared mail fixture',memberIds:[f],confirmAudience:true},confirmScope:true,attachmentIds:[],note:'Reviewed'};
 const beforeGroup=await roomCount();
 const brokenGroup=createPostgresMail(pool,{publishCard:async()=>{throw Object.assign(Error('Fixture failure'),{status:503})},createShareGroup:core.createMeetingGroupInTransaction});
 await rejects(brokenGroup.shareMail(a,received.id,groupData,randomUUID()),503);assert.equal(await roomCount(),beforeGroup);
 const groupOp=randomUUID(),newShare=await composed.shareMail(a,received.id,groupData,groupOp);
 assert.equal(await roomCount(),beforeGroup+1);assert.deepEqual(await composed.shareMail(a,received.id,groupData,groupOp),newShare);
 assert.equal(await roomCount(),beforeGroup+1);await rejects(composed.shareMail(a,received.id,{...groupData,newGroup:{...groupData.newGroup,memberIds:[b]}},groupOp),409);
 const st=newShare.targets[0];assert.deepEqual((await pool.query('SELECT user_id FROM public.members WHERE room_id=$1 ORDER BY user_id',[st.roomId])).rows.map(x=>x.user_id),[a,f].sort());
 assert.equal((await composed.getSharedMail(f,st.targetId)).sourceVersion,1);await rejects(composed.getSharedMail(b,st.targetId),404);await rejects(composed.getMessage(f,received.id),404);
 const directoryRoute=x=>x.url.pathname.endsWith('/test-share-directory')?{people:[{id:f,name:'Fixture reviewer'}]}:mailRoute(composed,x);
 await withModuleBrowser({actor:a,route:directoryRoute},async(page,base)=>{
  await page.goto(base+'?new-group');await page.getByLabel('Search mail',{exact:true}).fill('Browser fixture mail');await page.locator('.dm-row').filter({hasText:'Browser fixture mail'}).click();
  await page.getByRole('button',{name:'Share to chat',exact:true}).click();const dialog=page.locator('dialog[open]');
  await dialog.getByRole('button',{name:'Create new chat',exact:true}).click();await dialog.getByLabel('New chat name',{exact:true}).fill('Browser new chat fixture');await dialog.getByLabel('Fixture reviewer',{exact:true}).check();await dialog.getByLabel('I reviewed the selected people',{exact:true}).check();await dialog.getByRole('button',{name:'Share to chat',exact:true}).click();
  await page.waitForFunction(()=>!!window.__lastShare?.targets?.length);
 });
 pass('J-W2-11 native new group and typed card in one transaction, exact audience, replay, failed publication rollback, browser confirmation');
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  await page.goto(base+'?reference');await page.getByLabel('Search mail',{exact:true}).fill('Browser fixture mail');await page.locator('.dm-row').filter({hasText:'Browser fixture mail'}).click();await page.getByText('<img src=x onerror=alert(1)> plain text',{exact:true}).waitFor();
  await page.evaluate(()=>window.__mailModule.setConnectivity(false));await page.getByText('Offline - mail hidden until reauthorized',{exact:true}).waitFor();assert.equal(await page.locator('.dm-row').count(),0);assert.equal(await page.getByText('<img src=x onerror=alert(1)> plain text',{exact:true}).count(),0);
  await page.evaluate(()=>window.__mailModule.setConnectivity(true));await page.getByLabel('Search mail',{exact:true}).fill('Browser fixture mail');await page.locator('.dm-row').filter({hasText:'Browser fixture mail'}).waitFor();
 });
 pass('J-W2-12 connectivity loss clears mail list and reader, online re-fetches authorized data');
 await withModuleBrowser({actor:a,route:x=>mailRoute(nativeMail,x)},async(page,base)=>{
  const matrix=[];
  for(const locale of ['en','ko','vi'])for(const dark of [0,1]){
   await page.goto(base+'?notification='+notification+'&locale='+locale+'&dark='+dark);await page.locator('.dm-card-title').waitFor();
   for(const width of [605,476,300,276,235]){
    await page.locator('#cards').evaluate((x,w)=>x.style.width=w+'px',width);
    const m=await page.locator('.dm-card').evaluate(c=>({width:c.getBoundingClientRect().width,previewHeight:c.querySelector('.dm-card-preview').getBoundingClientRect().height,actions:getComputedStyle(c.querySelector('.dm-card-actions')).flexDirection,scrollWidth:c.scrollWidth,clientWidth:c.clientWidth}));
    assert.ok(m.width<=width+1&&m.width>=width-1);assert.ok(m.previewHeight<=90);assert.equal(m.actions,width<=300?'column':'row');assert.ok(m.scrollWidth<=m.clientWidth+1);
    matrix.push({locale,dark,availableColumn:width,...m});
   }
  }
  if(process.env.DICE_WORKER2_CAPTURE_DIR){const {writeFile}=await import('node:fs/promises');await writeFile(process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-card-responsive-matrix.json',JSON.stringify(matrix,null,2));await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/mail-assistant-narrow-vi-dark.png'})}
 });
 pass('J-W2-13 actual Chromium mail assistant responsive column matrix, KR/VI/EN and light/dark');

 assert.equal(internalOfficeTestEnabled({}),false);
 assert.equal(internalOfficeTestEnabled({mode:'pilot',profile:'dedicated-synthetic-uat',flag:'office-simulation-v1'}),true);
 for(const env of [
  {flag:'office-simulation-v1'},
  {mode:'fixture',profile:'dedicated-synthetic-uat',flag:'office-simulation-v1'},
  {mode:'pilot',profile:'other',flag:'office-simulation-v1'}
 ])assert.throws(()=>internalOfficeTestEnabled(env),/exact dedicated synthetic UAT server profile/);
 await rejects(createInternalOfficeFixtureProvisioner(pool).provision(),503);
 const provisionSql=await readFile(new URL('../infra/postgres/mail-internal-office-uat-provision-v1.sql',import.meta.url),'utf8');
 const runSql=async(target,sql)=>{const c=await target.connect();try{return await c.query(sql)}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}};
 const runAdminSql=sql=>runSql(pool,sql);
 await assert.rejects(runSql(rolePool,provisionSql),/Root migration\/admin role required/);
 await pool.query("UPDATE public.employee_profiles SET enabled=0 WHERE user_id='dice-uat-10'");
 await assert.rejects(runAdminSql(provisionSql),/Exact ten enabled synthetic Mail profiles required/);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailboxes WHERE authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,0);
 await pool.query("UPDATE public.employee_profiles SET enabled=1 WHERE user_id='dice-uat-10'");
 await pool.query("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES('dice-uat-10','fixture','unrelated-fixture','collision','dice-uat-10@office-simulation.dice-uat.invalid')");
 await assert.rejects(runAdminSql(provisionSql),/mailbox collision or sender mismatch/);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailboxes WHERE authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,0);
 await pool.query("DELETE FROM dice_mail.mailboxes WHERE authority='unrelated-fixture' AND remote_mailbox_id='collision'");
 await runAdminSql(provisionSql);await runAdminSql(provisionSql);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.internal_office_uat_provision_receipts WHERE profile='office-simulation-v1' AND account_count=10")).rows[0].n,1);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailboxes WHERE authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,10);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailbox_grants g JOIN dice_mail.mailboxes m ON m.id=g.mailbox_id WHERE m.authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,0);
 assert.equal((await pool.query("SELECT has_table_privilege('dice_mail_runtime','dice_mail.mailboxes','INSERT') AS mailbox_insert,has_table_privilege('dice_mail_runtime','dice_mail.sender_identities','INSERT') AS sender_insert,has_table_privilege('dice_mail_runtime','dice_mail.internal_office_uat_provision_receipts','SELECT') AS receipt_read")).rows[0].mailbox_insert,false);
 assert.equal((await pool.query("SELECT has_table_privilege('dice_mail_runtime','dice_mail.sender_identities','INSERT') AS sender_insert,has_table_privilege('dice_mail_runtime','dice_mail.internal_office_uat_provision_receipts','SELECT') AS receipt_read")).rows[0].sender_insert,false);
 assert.equal((await pool.query("SELECT has_table_privilege('dice_mail_runtime','dice_mail.internal_office_uat_provision_receipts','SELECT') AS receipt_read")).rows[0].receipt_read,false);
 const provisioner=createInternalOfficeFixtureProvisioner(pool,{enabled:true}),firstProvision=await provisioner.provision(),secondProvision=await provisioner.provision();
 assert.equal(firstProvision.mailboxes.length,10);assert.equal(firstProvision.mailboxes.filter(x=>x.existing).length,10);assert.equal(secondProvision.mailboxes.filter(x=>x.existing).length,10);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailboxes WHERE authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,10);
 assert.equal((await pool.query("SELECT count(*)::int n FROM dice_mail.mailbox_grants g JOIN dice_mail.mailboxes m ON m.id=g.mailbox_id WHERE m.authority=$1",[INTERNAL_OFFICE_AUTHORITY])).rows[0].n,0);
 const officeBoxes=new Map(firstProvision.mailboxes.map(x=>[x.id,x])),office=createPostgresMail(rolePool,{internalOfficeEnabled:true}),ordinary=createPostgresMail(rolePool);
 const officeDraft=async(actor,envelope,subject='Office fixture',bodyText='Synthetic internal mail')=>{
  const box=officeBoxes.get(actor),sender=(await office.listSenders(actor,box.mailboxId)).senders.find(x=>x.address===box.address);assert.ok(sender);
  return office.createDraft(actor,{mailboxId:box.mailboxId,senderIdentityId:sender.id,envelope:{...envelope,subject},bodyText},randomUUID())
 };
 const sendData=d=>({expectedRevision:d.revision,confirmRecipientHash:d.recipientHash});
 const counts=async()=>({messages:(await pool.query('SELECT count(*)::int n FROM dice_mail.messages')).rows[0].n,deliveries:(await pool.query('SELECT count(*)::int n FROM dice_mail.internal_deliveries')).rows[0].n,copies:(await pool.query('SELECT count(*)::int n FROM dice_mail.internal_delivery_copies')).rows[0].n});
 const beforeReject=await counts();
 for(const [field,value] of [['to',['outside@example.test']],['cc',['minh@office-simulation.dice-uat.invalid']],['bcc',['outside@example.test']]]){
  const invalid=await officeDraft('qa-01',{to:field==='to'?value:['qa-02@office-simulation.dice-uat.invalid'],cc:field==='cc'?value:[],bcc:field==='bcc'?value:[]},'Rejected recipient '+field);
  await rejects(office.sendInternalOfficeDraft('qa-01',invalid.id,sendData(invalid),randomUUID()),422);
 }
 assert.deepEqual(await counts(),beforeReject);
 const multi=await officeDraft('qa-01',{to:['qa-02@office-simulation.dice-uat.invalid'],cc:['qa-03@office-simulation.dice-uat.invalid'],bcc:['qa-04@office-simulation.dice-uat.invalid','qa-05@office-simulation.dice-uat.invalid']},'Bcc privacy fixture');
 const multiOp=randomUUID(),[sent,replay]=await Promise.all([office.sendInternalOfficeDraft('qa-01',multi.id,sendData(multi),multiOp),office.sendInternalOfficeDraft('qa-01',multi.id,sendData(multi),multiOp)]);
 assert.deepEqual(replay,sent);
 await rejects(office.sendInternalOfficeDraft('qa-01',multi.id,sendData(multi),randomUUID()),409);
 const senderView=await office.getMessage('qa-01',sent.messageId),toView=await office.getMessage('qa-02',(await office.listMessages('qa-02',officeBoxes.get('qa-02').mailboxId)).messages.find(x=>x.subject==='Bcc privacy fixture').id),ccView=await office.getMessage('qa-03',(await office.listMessages('qa-03',officeBoxes.get('qa-03').mailboxId)).messages.find(x=>x.subject==='Bcc privacy fixture').id),bcc4=await office.getMessage('qa-04',(await office.listMessages('qa-04',officeBoxes.get('qa-04').mailboxId)).messages.find(x=>x.subject==='Bcc privacy fixture').id),bcc5=await office.getMessage('qa-05',(await office.listMessages('qa-05',officeBoxes.get('qa-05').mailboxId)).messages.find(x=>x.subject==='Bcc privacy fixture').id);
 assert.equal(senderView.recipients.filter(x=>x.kind==='bcc').length,2);assert.equal(toView.recipients.some(x=>x.kind==='bcc'),false);assert.equal(ccView.recipients.some(x=>x.kind==='bcc'),false);
 assert.deepEqual(bcc4.recipients.filter(x=>x.kind==='bcc').map(x=>x.address),['qa-04@office-simulation.dice-uat.invalid']);assert.deepEqual(bcc5.recipients.filter(x=>x.kind==='bcc').map(x=>x.address),['qa-05@office-simulation.dice-uat.invalid']);
 await rejects(ordinary.sendInternalOfficeDraft('qa-01',multi.id,sendData(multi),randomUUID()),503);
 assert.equal((await ordinary.listDrafts('qa-01',officeBoxes.get('qa-01').mailboxId)).drafts.some(x=>x.id===multi.id),false);
 assert.equal((await pool.query('SELECT state FROM dice_mail.drafts WHERE id=$1',[multi.id])).rows[0].state,'sent');assert.equal((await ordinary.getDraft('qa-01',multi.id)).state,'sent');
 const self=await officeDraft('qa-03',{to:['qa-03@office-simulation.dice-uat.invalid']},'Self copy fixture'),selfSent=await office.sendInternalOfficeDraft('qa-03',self.id,sendData(self),randomUUID()),selfBox=officeBoxes.get('qa-03').mailboxId;
 const selfSentRows=(await office.listMessages('qa-03',selfBox,{folder:'sent'})).messages.filter(x=>x.subject==='Self copy fixture'),selfInboxRows=(await office.listMessages('qa-03',selfBox,{folder:'inbox'})).messages.filter(x=>x.subject==='Self copy fixture');
 assert.equal(selfSentRows.length,1);assert.equal(selfInboxRows.length,1);assert.notEqual(selfSentRows[0].id,selfInboxRows[0].id);assert.equal(selfSentRows[0].id,selfSent.messageId);assert.equal(selfSentRows[0].threadId,selfInboxRows[0].threadId);
 const threadSeed=await officeDraft('qa-01',{to:['qa-02@office-simulation.dice-uat.invalid']},'Thread seed fixture'),threadSeedSent=await office.sendInternalOfficeDraft('qa-01',threadSeed.id,sendData(threadSeed),randomUUID()),qa02Box=officeBoxes.get('qa-02').mailboxId;
 const threadSeedInbox=(await office.listMessages('qa-02',qa02Box,{folder:'inbox'})).messages.find(x=>x.subject==='Thread seed fixture'),qa02Sender=(await office.listSenders('qa-02',qa02Box)).senders.find(x=>x.address===officeBoxes.get('qa-02').address);
 const replyDraft=await office.createReplyDraft('qa-02',threadSeedInbox.id,{sourceVersion:1,kind:'reply',senderIdentityId:qa02Sender.id},randomUUID());assert.deepEqual(replyDraft.envelope.to,['qa-01@office-simulation.dice-uat.invalid']);
 const replySent=await office.sendInternalOfficeDraft('qa-02',replyDraft.id,sendData(replyDraft),randomUUID()),qa01Box=officeBoxes.get('qa-01').mailboxId,replyInbox=(await office.listMessages('qa-01',qa01Box,{folder:'inbox'})).messages.find(x=>x.id!==threadSeedSent.messageId&&x.subject==='Re: Thread seed fixture');
 assert.ok(replyInbox);assert.equal((await office.getMessage('qa-02',threadSeedInbox.id)).threadId,(await office.getMessage('qa-02',replySent.messageId)).threadId);assert.equal((await office.getMessage('qa-01',threadSeedSent.messageId)).threadId,(await office.getMessage('qa-01',replyInbox.id)).threadId);
 assert.equal((await office.getThread('qa-02',(await office.getMessage('qa-02',threadSeedInbox.id)).threadId)).messages.length,2);assert.equal((await office.getThread('qa-01',(await office.getMessage('qa-01',threadSeedSent.messageId)).threadId)).messages.length,2);
 const bcc4Sender=(await office.listSenders('qa-04',officeBoxes.get('qa-04').mailboxId)).senders.find(x=>x.address===officeBoxes.get('qa-04').address),bcc4Inbox=(await office.listMessages('qa-04',officeBoxes.get('qa-04').mailboxId,{folder:'inbox'})).messages.find(x=>x.subject==='Bcc privacy fixture'),bccReply=await office.createReplyDraft('qa-04',bcc4Inbox.id,{sourceVersion:1,kind:'reply_all',senderIdentityId:bcc4Sender.id},randomUUID());
 assert.equal([...bccReply.envelope.to,...bccReply.envelope.cc,...bccReply.envelope.bcc].includes('qa-05@office-simulation.dice-uat.invalid'),false);assert.equal(bccReply.bodyText.includes('qa-05@office-simulation.dice-uat.invalid'),false);
 const bccReplySent=await office.sendInternalOfficeDraft('qa-04',bccReply.id,sendData(bccReply),randomUUID());assert.equal((await office.getMessage('qa-04',bcc4Inbox.id)).threadId,(await office.getMessage('qa-04',bccReplySent.messageId)).threadId);
 const rollback=await officeDraft('qa-01',{to:['qa-06@office-simulation.dice-uat.invalid']},'Rollback office fixture'),rollbackOp=randomUUID(),beforeRollback=await counts();
 await pool.query("CREATE FUNCTION public.mail_uat_fail_recipient() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF (SELECT subject FROM dice_mail.message_versions WHERE message_id=NEW.message_id AND version=NEW.version)='Rollback office fixture' THEN RAISE EXCEPTION 'intentional disposable UAT failure'; END IF; RETURN NEW; END $$");
 await pool.query('CREATE TRIGGER mail_uat_fail_recipient BEFORE INSERT ON dice_mail.recipients FOR EACH ROW EXECUTE FUNCTION public.mail_uat_fail_recipient()');
 await assert.rejects(office.sendInternalOfficeDraft('qa-01',rollback.id,sendData(rollback),rollbackOp));
 await pool.query('DROP TRIGGER mail_uat_fail_recipient ON dice_mail.recipients;DROP FUNCTION public.mail_uat_fail_recipient()');
 assert.deepEqual(await counts(),beforeRollback);assert.equal((await office.getDraft('qa-01',rollback.id)).state,'editing');assert.equal((await pool.query('SELECT count(*)::int n FROM dice_mail.command_receipts WHERE actor_id=$1 AND operation_id=$2',['qa-01',rollbackOp])).rows[0].n,0);
 pass('J-W2-14 exact ten-account fixture provisioning, disabled-after-enable draft retention, To/Cc/Bcc rejection, Bcc privacy, idempotent delivery, self Inbox/Sent copies, reply threading and transaction rollback');
 await withModuleBrowser({actor:'qa-03',route:x=>mailRoute(office,x)},async(page,base)=>{
  await page.goto(base+'?internal-office');await page.getByRole('button',{name:'Compose',exact:true}).click();const editor=page.locator('.dm-compose[open]');
  await editor.getByLabel('To',{exact:true}).fill('dice-uat-08@office-simulation.dice-uat.invalid');await editor.getByLabel('Subject',{exact:true}).fill('Native internal UI fixture');await editor.getByLabel('Message',{exact:true}).fill('Sent by the existing DICE Mail composer.');
  await editor.getByRole('button',{name:'Send internally',exact:true}).click();await editor.waitFor({state:'hidden'});
 });
 const nativeReceipt=(await office.listMessages('dice-uat-08',officeBoxes.get('dice-uat-08').mailboxId)).messages.find(x=>x.subject==='Native internal UI fixture');assert.ok(nativeReceipt);
 await withModuleBrowser({actor:'dice-uat-08',route:x=>mailRoute(office,x)},async(page,base)=>{
  await page.goto(base+'?internal-office-inbox');await page.getByLabel('Search mail',{exact:true}).fill('Native internal UI fixture');await page.locator('.dm-row').filter({hasText:'Native internal UI fixture'}).click();await page.getByText('Sent by the existing DICE Mail composer.',{exact:true}).waitFor();
 });
 pass('J-W2-15 existing native Mail composer sends into disposable synthetic inbox and second native UI reads it back');




 }
 console.log('MAIL_FIXTURE_OK')
}finally{if(rolePool)await rolePool.end();if(pool)await pool.end();if(database)await database.close()}
