import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {promisify} from 'node:util';
import {createAttachmentCipher} from '../services/mail/attachment-crypto.mjs';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';
import {mailRoute} from '../services/mail/routes.mjs';
import {withModuleBrowser} from './browser-mail-fixture.mjs';
const {Pool}=createRequire(import.meta.url)('pg'),run=promisify(execFile),name='dice-mail-qa-'+randomBytes(6).toString('hex'),password=randomBytes(24).toString('hex');
let pool,rolePool,started=false;
const pass=s=>console.log('PASS '+s),rejects=(p,status)=>assert.rejects(p,{status});
const a='fixture-owner',b='fixture-member',d='fixture-admin',f='fixture-outsider',bot='fixture-bot',room='fixture-room',botRoom='fixture-bot-room';
const input={remoteMessageId:'provider-1',remoteThreadId:'thread-1',receivedAt:'2026-12-06T02:00:00Z',sender:'sender@example.test',subject:'Fixture mail',bodyText:'Fixture plain text',recipients:{to:['owner@example.test'],bcc:['hidden@example.test']}};
try{
 await run('docker',['run','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','384m','--cpus','1','--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_mail_fixture','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});started=true;
 const port=(await run('docker',['port',name,'5432/tcp'])).stdout.trim();assert.match(port,/^127\.0\.0\.1:\d+$/);
 pool=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:'dice_mail_fixture',user:'postgres',password,max:8,connectionTimeoutMillis:2000});pool.on('error',()=>{});
 for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,250))}}
 for(const f of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1','tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','mail-schema-v1','mail-share-notes-v1'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
 for(const [id,role] of [[a,'member'],[b,'member'],[d,'super_admin'],[f,'member']]){await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,role])}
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
 await pool.query(await readFile(new URL('../infra/postgres/mail-draft-sources-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-attachments-v1.sql',import.meta.url),'utf8'));
 await pool.query(await readFile(new URL('../infra/postgres/mail-attachment-encryption-v1.sql',import.meta.url),'utf8'));
 // Only this disposable database grants its fake publisher core INSERT rights.
 await pool.query('GRANT INSERT ON public.messages,public.attachment_inventory,public.room_events TO dice_mail_runtime;GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_mail_runtime');
 rolePool=new Pool({host:'127.0.0.1',port:Number(port.split(':')[1]),database:'dice_mail_fixture',user:'dice_mail_runtime',password:runtimePassword,max:8,connectionTimeoutMillis:2000});rolePool.on('error',()=>{});
 await assert.rejects(rolePool.query("UPDATE public.employee_profiles SET enabled=0"),{code:'42501'});
 await assert.rejects(rolePool.query("DELETE FROM dice_mail.messages"),{code:'42501'});
 const key1=randomBytes(32),key2=randomBytes(32),keys=new Map([['fixture-v1',key1],['fixture-v2',key2]]);
 const attachmentCipher=createAttachmentCipher({activeKeyId:'fixture-v1',resolveKey:async id=>keys.get(id)});
 const s=createPostgresMail(rolePool,{publishCard:adapter,attachmentCipher}),noChat=createPostgresMail(rolePool);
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
 const rotated=createPostgresMail(rolePool,{attachmentCipher:createAttachmentCipher({activeKeyId:'fixture-v2',resolveKey:async id=>keys.get(id)})});
 const later=await rotated.ingestFixture(mb,{...input,remoteMessageId:'rotated-attachment',attachments:[attachmentData[0]]});
 const laterFile=(await rotated.getMessage(a,later.id)).attachments[0];assert.equal((await rotated.getAttachment(a,later.id,laterFile.id)).base64,attachmentData[0].base64);
 assert.equal((await rotated.getAttachment(a,attMail.id,fileA.id)).base64,attachmentData[0].base64);
 assert.equal((await pool.query('SELECT encryption_key_id FROM dice_mail.attachments WHERE id=$1',[laterFile.id])).rows[0].encryption_key_id,'fixture-v2');
 pass('J21 authenticated encrypted fixture payload, missing/wrong key denial, atomic ingest and new-key rotation');

 console.log('MAIL_FIXTURE_OK')
}finally{if(rolePool)await rolePool.end();if(pool)await pool.end();if(started)await run('docker',['rm','-f',name],{timeout:10000}).catch(()=>{})}
