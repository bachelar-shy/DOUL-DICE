import {parseMboxArchive} from './mbox-import.mjs';
import {loadDraftContent,storeDraftContent,readDraftUpload,draftContentReady} from './draft-content.mjs';
import {createFoldersSmart,foldersSmartReady,classifyIncoming,notificationAllowedBySmart} from './folders-smart.mjs';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {replyDraftContent} from './reply-envelope.mjs';
import {createPersonalOrganization,applyPersonalFilters,personalReady} from './personal-organization.mjs';
import {createAutoShareService,queueAutoShares} from './auto-share.mjs';
import {attachmentsReady,normalizeFixtureAttachments,insertFixtureAttachments,nativeAttachments,selectedAttachments,sharedAttachments,readFixtureAttachment} from './attachments.mjs';
import {fail,bad,denied,missing,conflict,object,uuid,str,choice,rev,bool,address,instant,hash,recipients,envelope} from './validation.mjs';
import {INTERNAL_OFFICE_AUTHORITY,INTERNAL_OFFICE_ACCOUNTS,resolveInternalOfficeRecipient} from './internal-office-test.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const iso=x=>x==null?null:new Date(x).toISOString();
async function account(c,id){if(typeof id!=='string'||!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[id]))throw denied()}
async function mailbox(c,id,actor,cap='read',write=false){
 const r=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1'+(write?' FOR UPDATE':''),[uuid(id)]);if(!r||r.state!=='active')throw missing();
 if(r.owner_id===actor)return r;
 const g=await one(c,'SELECT can_read,can_send,can_share FROM dice_mail.mailbox_grants WHERE mailbox_id=$1 AND user_id=$2 AND revoked_at IS NULL',[r.id,actor]);
 if(!g?.['can_'+cap])throw missing();return r
}
export async function message(c,id,actor,cap='read',write=false){
 const i=await one(c,'SELECT mailbox_id FROM dice_mail.messages WHERE id=$1',[uuid(id)]);if(!i)throw missing();
 const mb=await mailbox(c,i.mailbox_id,actor,cap,write);
 const m=await one(c,'SELECT * FROM dice_mail.messages WHERE id=$1'+(write?' FOR UPDATE':''),[id]);if(!m)throw missing();return {mb,m}
}
export async function version(c,id,n=1){const v=await one(c,'SELECT * FROM dice_mail.message_versions WHERE message_id=$1 AND version=$2',[id,n]);if(!v)throw missing();return v}
const state=m=>({id:m.id,folder:m.folder,isRead:m.is_read,isStarred:m.is_starred,revision:Number(m.revision)});
function summary(m,v){return {...state(m),mailboxId:m.mailbox_id,threadId:m.thread_id,sourceVersion:Number(v.version),receivedAt:iso(m.received_at),subject:v.subject,sender:v.sender_address,preview:v.body_text.slice(0,500)}}
const card=(m,v)=>({kind:'mail_share',schemaVersion:1,sourceVersion:Number(v.version),subject:v.subject,sender:v.sender_address,receivedAt:iso(m.received_at),preview:v.body_text.slice(0,500)});
async function detail(c,id,actor){const {m,mb}=await message(c,id,actor);await account(c,mb.owner_id);const v=await version(c,id);return {...summary(m,v),bodyText:v.body_text,attachments:await nativeAttachments(c,id,1),recipients:(await c.query('SELECT kind,address FROM dice_mail.recipients WHERE message_id=$1 AND version=1 ORDER BY ordinal',[id])).rows}}
async function bump(c,ids){for(const id of [...new Set(ids)].sort())await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[id])}
async function audience(c,mb){return [mb.owner_id,...(await c.query('SELECT user_id FROM dice_mail.mailbox_grants WHERE mailbox_id=$1 AND revoked_at IS NULL AND can_read',[mb.id])).rows.map(x=>x.user_id)]}
async function activity(c,mb,actor,op,kind,details){await c.query('INSERT INTO dice_mail.activity(mailbox_id,actor_id,operation_id,kind,details) VALUES($1,$2,$3,$4,$5)',[mb.id,actor,op,kind,JSON.stringify(details)]);await bump(c,await audience(c,mb))}
async function command(c,actor,op,kind,data,work,replay){
 await account(c,actor);op=uuid(op);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['mail:'+actor+':'+op]);
 const fp=hash([kind,data]),old=await one(c,'SELECT fingerprint,result FROM dice_mail.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(old){if(old.fingerprint!==fp)throw conflict();return replay(old.result)}
 const r=await work(op);await c.query('INSERT INTO dice_mail.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify(r.ref)]);return r.value
}
async function pref(c,mb,actor){return await one(c,'SELECT * FROM dice_mail.notification_preferences WHERE user_id=$1 AND mailbox_id=$2',[actor,mb])??{new_mail_enabled:true,scope:'inbox',banner:true,sound:true,show_preview:false,revision:0}}
const prefDto=x=>({newMailEnabled:x.new_mail_enabled,scope:x.scope,banner:x.banner,sound:x.sound,showPreview:x.show_preview,revision:Number(x.revision)});
async function checkSender(c,mb,id){if(!await one(c,'SELECT 1 FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND id=$2 AND verified AND enabled',[mb,uuid(id)]))throw denied()}
async function draftSourceReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.draft_sources') IS NOT NULL AS ready")).ready}
async function draftReviewReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.draft_version_senders') IS NOT NULL AND to_regclass('dice_mail.draft_version_attachments') IS NOT NULL AS ready")).ready}
async function draft(c,id,actor,write=false){
 const i=await one(c,'SELECT mailbox_id FROM dice_mail.drafts WHERE id=$1 AND owner_id=$2',[uuid(id),actor]);if(!i)throw missing();
 const mb=await mailbox(c,i.mailbox_id,actor,'send',write);
 const d=await one(c,'SELECT * FROM dice_mail.drafts WHERE id=$1 AND owner_id=$2'+(write?' FOR UPDATE':''),[id,actor]);if(!d)throw missing();
 const v=await one(c,'SELECT * FROM dice_mail.draft_versions WHERE draft_id=$1 AND revision=$2',[id,d.revision]);
 const source=await draftSourceReady(c)?await one(c,'SELECT * FROM dice_mail.draft_sources WHERE draft_id=$1',[id]):null;
 if(source){await account(c,mb.owner_id);await mailbox(c,mb.id,actor,'read');await version(c,source.message_id,Number(source.source_version))}
 const reviewReady=await draftReviewReady(c);let attachments=[],sourceAttachments=[];
 if(reviewReady){
  const pinned=await one(c,'SELECT mailbox_id,sender_identity_id FROM dice_mail.draft_version_senders WHERE draft_id=$1 AND revision=$2',[d.id,d.revision]);
  if(!pinned||pinned.mailbox_id!==d.mailbox_id||pinned.sender_identity_id!==d.sender_identity_id)throw fail(503,'Draft identity evidence unavailable');
  if(source){
   sourceAttachments=(await nativeAttachments(c,source.message_id,Number(source.source_version))).filter(a=>a.scanState==='clean');
   const refs=(await c.query('SELECT attachment_id FROM dice_mail.draft_version_attachments WHERE draft_id=$1 AND revision=$2 ORDER BY attachment_id',[d.id,d.revision])).rows;
   attachments=sourceAttachments.filter(a=>refs.some(r=>r.attachment_id===a.id));
   if(attachments.length!==refs.length)throw fail(422,'Draft source attachment unavailable');
  }
 }
 return {mb,d,v,source,reviewReady,attachments,sourceAttachments,...await loadDraftContent(c,d.id,Number(d.revision))}
}
const draftDto=({d,v,source,reviewReady=false,attachments=[],sourceAttachments=[],contentReady=false,formatRanges=[],uploads=[],uploadAvailable=false})=>({id:d.id,mailboxId:d.mailbox_id,senderIdentityId:d.sender_identity_id,state:d.internal_sent_at?'sent':d.state,revision:Number(d.revision),envelope:v.envelope,bodyText:v.body_text,recipientHash:hash({senderIdentityId:d.sender_identity_id,envelope:v.envelope}),reviewReady,attachments,sourceAttachments,contentReady,formatRanges,uploads,uploadAvailable,...(source?{source:{messageId:source.message_id,sourceVersion:Number(source.source_version),kind:source.kind}}:{})});
async function storeDraft(c,id,n,data,{mailboxId,senderId,source=null,attachmentIds=[],previous=null,cipher=null,scanner=null,approved=false}){
 const e=envelope(data.envelope),bodyText=str(data.bodyText??'',100000,0),ready=await draftReviewReady(c);
 if(!Array.isArray(attachmentIds))throw bad();
 if(attachmentIds.length&&(!ready||!source))throw fail(422,'Only explicitly selected, scanned source attachments can be reused');
 const refs=attachmentIds.length?await selectedAttachments(c,source.message_id,Number(source.source_version),attachmentIds):[];
 if(refs.some(a=>a.scanState!=='clean'))throw fail(422,'Clean scan evidence required');
 await c.query('INSERT INTO dice_mail.draft_versions(draft_id,revision,envelope,body_text,content_hash) VALUES($1,$2,$3,$4,$5)',[id,n,JSON.stringify(e),bodyText,hash([e,bodyText])]);
 if(ready){
  await c.query('INSERT INTO dice_mail.draft_version_senders(draft_id,revision,mailbox_id,sender_identity_id) VALUES($1,$2,$3,$4)',[id,n,mailboxId,senderId]);
  for(const a of refs)await c.query('INSERT INTO dice_mail.draft_version_attachments(draft_id,revision,attachment_id,source_message_id,source_version) VALUES($1,$2,$3,$4,$5)',[id,n,a.id,source.message_id,source.source_version]);
 }
 const ranges=data.formatRanges??previous?.formatRanges??[];
 if(previous?.formatRanges?.length&&data.formatRanges===undefined&&bodyText!==previous.v.body_text)throw bad('Explicit formatting conversion required');
 await storeDraftContent(c,{draftId:id,revision:n,bodyText,ranges,retain:data.retainUploadIds??previous?.uploads?.map(x=>x.id)??[],raw:data.newUploads??[],previousUploads:previous?.uploads??[],sourceFiles:refs,cipher,scanner,approved});

}
async function roomAccess(c,room,actor,epoch){const r=await one(c,"SELECT r.kind,m.epoch FROM public.rooms r JOIN public.member_epochs m ON m.room_id=r.id WHERE r.id=$1 AND m.user_id=$2",[str(room,200),actor]);if(!r||r.epoch!==epoch)throw denied();if(await one(c,'SELECT 1 FROM public.group_policies WHERE room_id=$1 AND restrict_sharing=1',[room]))throw denied();return r}
async function chatActive(c,room,actor,id){return !!await one(c,'SELECT 1 FROM public.messages m WHERE m.id=$1 AND m.room_id=$2 AND NOT EXISTS(SELECT 1 FROM public.message_recalls r WHERE r.message_id=m.id) AND NOT EXISTS(SELECT 1 FROM public.message_visibility v WHERE v.message_id=m.id AND v.user_id=$3)',[id,room,actor])}
async function shared(c,id,actor){
 const x=await one(c,'SELECT t.*,s.source_message_id,s.source_version,s.actor_id,COALESCE(to_jsonb(s)->>\'note\',\'\') AS note FROM dice_mail.share_targets t JOIN dice_mail.shares s ON s.id=t.share_id JOIN dice_mail.share_grants g ON g.target_id=t.id AND g.user_id=$2 JOIN public.member_epochs e ON e.room_id=t.room_id AND e.user_id=g.user_id AND e.epoch=g.membership_epoch WHERE t.id=$1 AND t.revoked_at IS NULL AND g.revoked_at IS NULL',[uuid(id),actor]);if(!x||!await chatActive(c,x.room_id,actor,x.chat_message_id))throw missing();
 if(await one(c,'SELECT 1 FROM public.group_policies WHERE room_id=$1 AND restrict_sharing=1',[x.room_id]))throw missing();
 const m=await one(c,'SELECT * FROM dice_mail.messages WHERE id=$1',[x.source_message_id]);try{await account(c,x.actor_id);const mb=await mailbox(c,m.mailbox_id,x.actor_id,'share');await account(c,mb.owner_id)}catch(e){if([403,404].includes(e.status))throw missing();throw e}const v=await version(c,m.id,x.source_version);
 return {targetId:id,chatMessageId:x.chat_message_id,roomId:x.room_id,...card(m,v),bodyText:v.body_text,note:x.note,attachments:await sharedAttachments(c,x.share_id),revision:Number(x.revision)}
}
async function getJob(c,id,actor){const j=await one(c,'SELECT j.*,d.mailbox_id FROM dice_mail.send_jobs j JOIN dice_mail.drafts d ON d.id=j.draft_id WHERE j.id=$1 AND j.actor_id=$2',[uuid(id),actor]);if(!j)throw missing();await mailbox(c,j.mailbox_id,actor,'send');return {jobId:j.id,draftId:j.draft_id,state:j.state,notBefore:iso(j.not_before),revision:Number(j.revision),fixtureOnly:true}}
// Adapter contracts are intentionally not mounted in production. publishCard must perform
// core posting/policy checks and write message+events+inventory in the SAME transaction.
// Only a synthetic fixture provider is currently accepted. No external send worker exists.
export function createPostgresMail(pool,{publishCard=null,attachmentCipher=null,attachmentScanner=null,authorizeDraftUpload=null,authorizeMailboxImport=null,createShareGroup=null,internalOfficeEnabled=false}={}){
 if(typeof internalOfficeEnabled!=='boolean')throw TypeError('Internal Office Mail gate must be boolean');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const read=(actor,fn)=>tx(async c=>{await account(c,actor);return fn(c)});
 async function uploadAllowed(c,actor,mb){
  return !!attachmentCipher&&typeof attachmentScanner==='function'&&typeof authorizeDraftUpload==='function'&&await draftContentReady(c)&&await authorizeDraftUpload(c,actor,mb.id)===true
 }
 async function viewDraft(c,id,actor){const x=await draft(c,id,actor);return draftDto({...x,uploadAvailable:await uploadAllowed(c,actor,x.mb)})}

 async function publish(c,request){if(typeof publishCard!=='function')throw fail(503,'Transactional chat adapter unavailable');const r=await publishCard(c,request);if(!r||typeof r.messageId!=='string'||!await one(c,'SELECT 1 FROM public.messages WHERE id=$1 AND room_id=$2 AND sender_id=$3 AND text=$4',[r.messageId,request.roomId,request.actor,request.fallback]))throw fail(503,'Card publication failed');return r.messageId}
 async function shareInTransaction(c,actor,id,data,op){return command(c,actor,op,'mail.share',[id,data],async key=>{
   const {mb}=await message(c,id,actor,'share',true);
   if(data.confirmScope!==true||data.sourceVersion!==1)throw bad('Review source scope');
   const attachments=await selectedAttachments(c,id,1,data.attachmentIds);
   await account(c,mb.owner_id);
   const note=str(data.note??'',2000,0);
   let targets;
   if(data.newGroup!==undefined){
    if(typeof createShareGroup!=='function')throw fail(503,'Transactional new chat adapter unavailable');
    if(data.targets!==undefined||data.roomIds!==undefined||data.membershipEpoch!==undefined)throw bad();
    await mailbox(c,mb.id,actor,'read');const g=object(data.newGroup),name=str(g.name,100),ids=g.memberIds;
    if(g.confirmAudience!==true||!Array.isArray(ids)||ids.length<1||ids.length>20||ids.includes(actor)||new Set(ids).size!==ids.length)throw bad();
    const members=ids.map(x=>str(x,200)).sort();for(const member of members)await account(c,member);
    // Native group policy/organization capacity and creation run within the
    // same transaction as the card, source grants and command receipt.
    const created=await createShareGroup(c,actor,{name,members});
    const roomId=created?.room?.id;if(!roomId||created.replayed===true)throw fail(503,'New group unavailable');
    const actual=(await c.query('SELECT user_id,epoch FROM public.member_epochs WHERE room_id=$1 ORDER BY user_id',[roomId])).rows;
    if(JSON.stringify(actual.map(x=>x.user_id).sort())!==JSON.stringify([actor,...members].sort()))throw denied();
    const native=actual.find(x=>x.user_id===actor);if(!native)throw denied();
    targets=[{roomId,membershipEpoch:native.epoch}]
   }else if(data.targets!==undefined){
    if(data.roomIds!==undefined||data.membershipEpoch!==undefined||!Array.isArray(data.targets)||data.targets.length<1||data.targets.length>10)throw bad();
    targets=data.targets.map(t=>({roomId:str(object(t).roomId,200),membershipEpoch:str(t.membershipEpoch,32)}));
   }else{
    if(!Array.isArray(data.roomIds)||data.roomIds.length!==1)throw bad('Provide an epoch for each target');
    targets=[{roomId:str(data.roomIds[0],200),membershipEpoch:str(data.membershipEpoch,32)}]
   }
   if(new Set(targets.map(t=>t.roomId)).size!==targets.length||targets.some(t=>!/^[a-f0-9]{32}$/.test(t.membershipEpoch)))throw bad();
   targets.sort((a,b)=>a.roomId.localeCompare(b.roomId));
   for(const t of targets)await roomAccess(c,t.roomId,actor,t.membershipEpoch);
   if(note&&!await one(c,"SELECT 1 FROM information_schema.columns WHERE table_schema='dice_mail' AND table_name='shares' AND column_name='note'"))throw fail(503,'Share notes unavailable');
   const s=note?await one(c,'INSERT INTO dice_mail.shares(source_message_id,source_version,actor_id,operation_id,note) VALUES($1,1,$2,$3,$4) RETURNING id',[id,actor,key,note]):await one(c,'INSERT INTO dice_mail.shares(source_message_id,source_version,actor_id,operation_id) VALUES($1,1,$2,$3) RETURNING id',[id,actor,key]);
   for(const a of attachments)await c.query('INSERT INTO dice_mail.share_attachments(share_id,attachment_id,source_message_id,source_version) VALUES($1,$2,$3,1)',[s.id,a.id,id]);
   const results=[];
   // Atomic batch: if any target fails, all cards, grants and receipts roll back.
   for(const t of targets){
    const target=await one(c,'SELECT gen_random_uuid() AS id');
    const msg=await publish(c,{actor,roomId:t.roomId,membershipEpoch:t.membershipEpoch,kind:'mail_share',ref:target.id,fallback:'Shared email'});
    await roomAccess(c,t.roomId,actor,t.membershipEpoch);
    await c.query('INSERT INTO dice_mail.share_targets(id,share_id,room_id,chat_message_id) VALUES($1,$2,$3,$4)',[target.id,s.id,t.roomId,msg]);
    await c.query('INSERT INTO dice_mail.share_grants(target_id,user_id,membership_epoch) SELECT $1,e.user_id,e.epoch FROM public.member_epochs e JOIN public.employee_profiles p ON p.user_id=e.user_id AND p.enabled=1 WHERE e.room_id=$2',[target.id,t.roomId]);
    results.push({targetId:target.id,roomId:t.roomId,chatMessageId:msg});
   }
   await activity(c,mb,actor,key,'mail.shared',{shareId:s.id,targets:results,sourceVersion:1,hasNote:!!note,attachmentCount:attachments.length});
   const members=(await c.query('SELECT DISTINCT user_id FROM public.members WHERE room_id=ANY($1::text[])',[targets.map(t=>t.roomId)])).rows;
   await bump(c,members.map(x=>x.user_id));
   return {ref:{ids:results.map(t=>t.targetId),shareId:s.id},value:{shareId:s.id,targets:results,...(results.length===1?results[0]:{})}}
  },async ref=>{
   const results=[];
   for(const id of ref.ids??[ref.id]){const x=await shared(c,id,actor);results.push({targetId:x.targetId,roomId:x.roomId,chatMessageId:x.chatMessageId})}
   return {shareId:ref.shareId??null,targets:results,...(results.length===1?results[0]:{})}
  })}
 async function ingestFixtureIn(c,mb,data){
   const d=object(data);if(d.html!=null)throw fail(422,'Only synthetic plain text is supported');
   const attachments=normalizeFixtureAttachments(d.attachments);if(attachments.length&&!await attachmentsReady(c))throw fail(503,'Attachments unavailable');
   const input={remoteMessageId:str(d.remoteMessageId,500),remoteThreadId:str(d.remoteThreadId,500),rfcMessageId:d.rfcMessageId==null?null:str(d.rfcMessageId,500),receivedAt:instant(d.receivedAt),folder:choice(d.folder??'inbox',['inbox','sent','archive','spam']),sender:address(d.sender),subject:str(d.subject??'',998,0),bodyText:str(d.bodyText??'',100000,0),...recipients(d.recipients??{}),initialSync:bool(d.initialSync??false)};
   const fp=hash({...input,initialSync:undefined,...(attachments.length?{attachments:attachments.map(({bytes,...a})=>a)}:{})}),old=await one(c,'SELECT id,source_hash FROM dice_mail.messages WHERE mailbox_id=$1 AND remote_message_id=$2',[mb.id,input.remoteMessageId]);
   if(old){if(old.source_hash!==fp)throw conflict();return {id:old.id,replayed:true}}
   const thread=await one(c,'INSERT INTO dice_mail.threads(mailbox_id,remote_thread_id) VALUES($1,$2) ON CONFLICT(mailbox_id,remote_thread_id) DO UPDATE SET remote_thread_id=EXCLUDED.remote_thread_id RETURNING id',[mb.id,input.remoteThreadId]);
   const m=await one(c,'INSERT INTO dice_mail.messages(mailbox_id,thread_id,remote_message_id,rfc_message_id,source_hash,received_at,folder,is_read) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[mb.id,thread.id,input.remoteMessageId,input.rfcMessageId,fp,input.receivedAt,input.folder,input.folder==='sent']);
   await c.query('INSERT INTO dice_mail.message_versions(message_id,version,subject,sender_address,body_text) VALUES($1,1,$2,$3,$4)',[m.id,input.subject,input.sender,input.bodyText]);
   await insertFixtureAttachments(c,m.id,1,attachments,attachmentCipher,attachmentScanner);
   let ordinal=0;for(const kind of ['to','cc','bcc'])for(const a of input[kind])await c.query('INSERT INTO dice_mail.recipients(message_id,version,ordinal,kind,address) VALUES($1,1,$2,$3,$4)',[m.id,ordinal++,kind,a]);
   if(!input.initialSync&&input.folder==='inbox')await applyPersonalFilters(c,mb,{id:m.id,sender:input.sender,subject:input.subject});
   const smartBucket=input.folder==='inbox'&&!input.initialSync?await classifyIncoming(c,mb,m.id,input.sender):'priority';
   await queueAutoShares(c,mb,m.id,input);
   const p=await pref(c,mb.id,mb.owner_id);let notificationId=null;
   if(!input.initialSync&&smartBucket==='priority'&&!['sent','spam','trash'].includes(input.folder)&&p.new_mail_enabled&&(p.scope==='all'||input.folder==='inbox'))notificationId=(await one(c,'INSERT INTO dice_mail.bot_notifications(mailbox_id,message_id,user_id,source_version) VALUES($1,$2,$3,1) RETURNING id',[mb.id,m.id,mb.owner_id])).id;
   await activity(c,mb,null,null,'mail.received',{messageId:m.id,sourceVersion:1,initialSync:input.initialSync,notificationId});return {id:m.id,replayed:false,notificationId}
 }
 return {
  autoShare:createAutoShareService(pool,{account,mailbox,message,version,roomAccess,command,activity,shareInTransaction}),
  foldersSmart:createFoldersSmart(pool,{account,mailbox,message,version,command,bump}),
  personal:createPersonalOrganization(pool,{account,mailbox,message,command,bump}),
  ready:async()=>{try{if(!await one(pool,'SELECT 1 FROM dice_mail.schema_version WHERE version=1'))return false;if(!internalOfficeEnabled)return true;return !!(await one(pool,"SELECT to_regclass('dice_mail.internal_deliveries') IS NOT NULL AND to_regclass('dice_mail.internal_delivery_copies') IS NOT NULL AND EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dice_mail' AND table_name='drafts' AND column_name='internal_sent_at') AS ok")).ok}catch(e){if(['42P01','3F000'].includes(e.code))return false;throw e}},
  listMailboxes:actor=>read(actor,async c=>({mailboxes:(await c.query("SELECT m.id,m.address,m.provider,m.revision::int FROM dice_mail.mailboxes m LEFT JOIN dice_mail.mailbox_grants g ON g.mailbox_id=m.id AND g.user_id=$1 AND g.revoked_at IS NULL WHERE m.state='active' AND (m.owner_id=$1 OR g.can_read OR g.can_send) ORDER BY m.address,m.id",[actor])).rows})),
  listMessages:(actor,mbId,q={})=>read(actor,async c=>{
   const mb=await mailbox(c,mbId,actor);await account(c,mb.owner_id);
   const folder=choice(q.folder??'inbox',['inbox','sent','archive','trash','spam','all']),needle=str(q.query??'',200,0),limit=q.limit==null?100:Number(q.limit);if(!Number.isSafeInteger(limit)||limit<1||limit>100)throw bad();
   const labelId=q.labelId==null?null:uuid(q.labelId),params=[mbId,folder,needle,q.unread===true,limit+1,q.starred===true];
   let labels='';
   if(labelId){
    if(!await personalReady(c))throw fail(503,'Labels unavailable');
    if(!await one(c,"SELECT 1 FROM dice_mail.personal_entries WHERE id=$1 AND mailbox_id=$2 AND user_id=$3 AND kind='label' AND active",[labelId,mbId,actor]))throw missing();
    params.push(labelId,actor);labels=' AND EXISTS(SELECT 1 FROM dice_mail.personal_labels l WHERE l.message_id=m.id AND l.label_id=$7 AND l.user_id=$8 AND l.active)'
   }
   if(q.customFolderId!=null||q.smartBucket!=null){
    if(!await foldersSmartReady(c))throw fail(503,'Folders or Smart Inbox unavailable');
    if(q.customFolderId!=null){const fid=uuid(q.customFolderId);if(!await one(c,'SELECT 1 FROM dice_mail.custom_folders WHERE id=$1 AND mailbox_id=$2 AND user_id=$3 AND active',[fid,mbId,actor]))throw missing();const n=params.length+1;params.push(fid,actor);labels+=' AND m.folder NOT IN (\'trash\',\'spam\') AND EXISTS(SELECT 1 FROM dice_mail.custom_folder_memberships f WHERE f.message_id=m.id AND f.folder_id=$'+n+' AND f.user_id=$'+(n+1)+')'}
    if(q.smartBucket!=null){const bucket=choice(q.smartBucket,['priority','other']);if(!await one(c,'SELECT 1 FROM dice_mail.smart_preferences WHERE mailbox_id=$1 AND user_id=$2 AND enabled',[mbId,actor]))throw conflict();const n=params.length+1;params.push(actor,bucket);labels+=" AND m.folder='inbox' AND COALESCE((SELECT s.bucket FROM dice_mail.smart_classifications s WHERE s.message_id=m.id AND s.user_id=$"+n+"),'priority')=$"+(n+1)}
   }
   // Exact sender, subject substring, date range and attachment existence
   // are composed with the existing native mailbox/folder ACL before LIMIT.
   const from=q.from==null||q.from===''?null:address(q.from).toLowerCase(),subject=str(q.subject??'',200,0),since=q.since==null||q.since===''?null:instant(q.since),before=q.before==null||q.before===''?null:instant(q.before),files=choice(q.hasAttachments??'any',['any','yes','no']);
   if(since&&before&&Date.parse(since)>=Date.parse(before))throw bad('Invalid search date range');
   if(from){params.push(from);labels+=' AND lower(v.sender_address)=$'+params.length}
   if(subject){params.push(subject);labels+=' AND strpos(lower(v.subject),lower($'+params.length+'))>0'}
   if(since){params.push(since);labels+=' AND m.received_at >= $'+params.length+'::timestamptz'}
   if(before){params.push(before);labels+=' AND m.received_at < $'+params.length+'::timestamptz'}
   if(files!=='any'){
    if(!await attachmentsReady(c))throw fail(503,'Attachment search unavailable');
    labels+=' AND '+(files==='no'?'NOT ':'')+'EXISTS(SELECT 1 FROM dice_mail.attachments a WHERE a.message_id=m.id AND a.source_version=v.version)'
   }
   const order=choice(q.order??'newest',['newest','oldest']),direction=order==='newest'?'DESC':'ASC';
   const cursorScope=hash([actor,mbId,folder,needle,q.unread===true,q.starred===true,labelId,q.customFolderId??null,q.smartBucket??null,order,from,subject,since,before,files]);
   if(q.after!=null){
    if(typeof q.after!=='string'||q.after.length>512||!/^[A-Za-z0-9_-]+$/.test(q.after))throw bad();
    let cursor;try{cursor=JSON.parse(Buffer.from(q.after,'base64url').toString('utf8'))}catch{throw bad()}
    if(!Array.isArray(cursor)||cursor.length!==3||cursor[0]!==cursorScope||typeof cursor[1]!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/.test(cursor[1])||!Number.isFinite(Date.parse(cursor[1])))throw bad();
    const n=params.length+1;params.push(cursor[1],uuid(cursor[2]));
    labels+=" AND (m.received_at "+(order==='newest'?'<':'>')+" $"+n+"::timestamptz OR (m.received_at=$"+n+"::timestamptz AND m.id>$"+(n+1)+"::uuid))";
   }
   const {rows}=await c.query("SELECT m.*,v.version,v.subject,v.sender_address,v.body_text,to_char(m.received_at AT TIME ZONE 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.US\"Z\"') AS received_cursor FROM dice_mail.messages m JOIN dice_mail.message_versions v ON v.message_id=m.id AND v.version=1 WHERE m.mailbox_id=$1 AND ($2='all' OR m.folder=$2) AND ($3='' OR strpos(lower(v.subject),lower($3))>0 OR strpos(lower(v.sender_address),lower($3))>0 OR strpos(lower(v.body_text),lower($3))>0) AND (NOT $4::boolean OR NOT m.is_read) AND (NOT $6::boolean OR m.is_starred)"+labels+" ORDER BY m.received_at "+direction+",m.id LIMIT $5",params);
   const last=rows[limit-1],more=rows.length>limit;
   return {messages:rows.slice(0,limit).map(r=>summary(r,r)),more,...(more?{nextCursor:Buffer.from(JSON.stringify([cursorScope,last.received_cursor,last.id])).toString('base64url')}:{})}
  }),
  getMessage:(actor,id)=>read(actor,c=>detail(c,id,actor)),
  getThread:(actor,id)=>read(actor,async c=>{const t=await one(c,'SELECT mailbox_id FROM dice_mail.threads WHERE id=$1',[uuid(id)]);if(!t)throw missing();await mailbox(c,t.mailbox_id,actor);const {rows}=await c.query('SELECT id FROM dice_mail.messages WHERE thread_id=$1 ORDER BY received_at,id LIMIT 101',[id]);const messages=[];for(const x of rows.slice(0,100))messages.push(await detail(c,x.id,actor));return {messages,more:rows.length>100}}),
  // Trusted internal adapter; never expose via an HTTP route. No real provider data accepted.
  ingestFixture:(mbId,data)=>tx(async c=>{
   const mb=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1 FOR UPDATE',[uuid(mbId)]);if(!mb||mb.provider!=='fixture'||mb.state!=='active')throw denied();await account(c,mb.owner_id);
   return ingestFixtureIn(c,mb,data)
  }),
  importMbox:(actor,mbId,data,op)=>tx(c=>command(c,actor,op,'mail.import_mbox',[mbId,hash(data?.archive??null),data?.confirm],async key=>{
   const mb=await mailbox(c,mbId,actor,'read',true);
   if(mb.owner_id!==actor||mb.provider!=='fixture'||data.confirm!==true||typeof authorizeMailboxImport!=='function'||await authorizeMailboxImport(c,actor,mb.id)!==true)throw denied();
   const messages=parseMboxArchive(data.archive),items=[];
   for(const input of messages)items.push(await ingestFixtureIn(c,mb,input));
   await activity(c,mb,actor,key,'mail.archive_imported',{format:'mboxrd-plain-v1',archiveHash:hash(data.archive),items:items.map(x=>({id:x.id,replayed:x.replayed})),initialSync:true});
   return {ref:{mailboxId:mb.id,items},value:{imported:items.filter(x=>!x.replayed).length,existing:items.filter(x=>x.replayed).length,items,fixtureOnly:true}}
  },async ref=>{
   const mb=await mailbox(c,ref.mailboxId,actor);if(mb.owner_id!==actor||data.confirm!==true||typeof authorizeMailboxImport!=='function'||await authorizeMailboxImport(c,actor,mb.id)!==true)throw missing();
   return {imported:ref.items.filter(x=>!x.replayed).length,existing:ref.items.filter(x=>x.replayed).length,items:ref.items,fixtureOnly:true}
  })),
  importCapabilities:(actor,id)=>read(actor,async c=>{const mb=await mailbox(c,id,actor);return {mboxPlainImport:mb.owner_id===actor&&mb.provider==='fixture'&&typeof authorizeMailboxImport==='function'&&await authorizeMailboxImport(c,actor,mb.id)===true,pstImport:false,externalAccounts:false}}),
  setState:(actor,id,data,op)=>tx(c=>command(c,actor,op,'mail.state',[id,data],async key=>{
   const {mb,m}=await message(c,id,actor,'read',true);if(rev(data.expectedRevision)!==Number(m.revision))throw conflict();
   const read=data.read===undefined?m.is_read:bool(data.read),star=data.starred===undefined?m.is_starred:bool(data.starred),folder=data.folder===undefined?m.folder:choice(data.folder,['inbox','archive','trash','spam']);
   if(data.read===undefined&&data.starred===undefined&&data.folder===undefined)throw bad();
   const next=await one(c,'UPDATE dice_mail.messages SET is_read=$2,is_starred=$3,folder=$4,revision=revision+1 WHERE id=$1 RETURNING *',[id,read,star,folder]);
   await activity(c,mb,actor,key,'mail.state_changed',{before:state(m),after:state(next)});return {ref:{id},value:state(next)}
  },async ref=>state((await message(c,ref.id,actor)).m))),
  getPreferences:(actor,mb)=>read(actor,async c=>{await mailbox(c,mb,actor);return prefDto(await pref(c,mb,actor))}),
  setPreferences:(actor,mbId,data,op)=>tx(c=>command(c,actor,op,'mail.preferences',[mbId,data],async key=>{
   const mb=await mailbox(c,mbId,actor,'read',true),old=await pref(c,mbId,actor);if(rev(data.expectedRevision,0)!==Number(old.revision))throw conflict();
   const x={newMailEnabled:bool(data.newMailEnabled),scope:choice(data.scope,['inbox','all']),banner:bool(data.banner),sound:bool(data.sound),showPreview:bool(data.showPreview)};
   const p=await one(c,'INSERT INTO dice_mail.notification_preferences(user_id,mailbox_id,new_mail_enabled,scope,banner,sound,show_preview) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(user_id,mailbox_id) DO UPDATE SET new_mail_enabled=EXCLUDED.new_mail_enabled,scope=EXCLUDED.scope,banner=EXCLUDED.banner,sound=EXCLUDED.sound,show_preview=EXCLUDED.show_preview,revision=dice_mail.notification_preferences.revision+1 RETURNING *',[actor,mbId,x.newMailEnabled,x.scope,x.banner,x.sound,x.showPreview]);
   await activity(c,mb,actor,key,'mail.preferences_changed',{before:prefDto(old),after:prefDto(p)});return {ref:{id:mbId},value:prefDto(p)}
  },async ref=>{await mailbox(c,ref.id,actor);return prefDto(await pref(c,ref.id,actor))})),
  publishNotification:id=>tx(async c=>{
   const i=await one(c,'SELECT mailbox_id FROM dice_mail.bot_notifications WHERE id=$1',[uuid(id)]);if(!i)throw missing();
   const mb=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1 FOR UPDATE',[i.mailbox_id]);
   const n=await one(c,'SELECT * FROM dice_mail.bot_notifications WHERE id=$1 FOR UPDATE',[id]);if(n.state!=='pending')return {id,state:n.state,chatMessageId:n.chat_message_id};
   if(mb.state!=='active'||mb.owner_id!==n.user_id)throw denied();await account(c,n.user_id);
   const p=await pref(c,mb.id,n.user_id),m=await one(c,'SELECT folder FROM dice_mail.messages WHERE id=$1',[n.message_id]);if(!p.new_mail_enabled||p.scope==='inbox'&&m.folder!=='inbox'||['trash','spam','sent'].includes(m.folder)||!await notificationAllowedBySmart(c,mb,n.message_id)){await c.query("UPDATE dice_mail.bot_notifications SET state='cancelled' WHERE id=$1",[id]);return {id,state:'cancelled'}}
   const b=await one(c,'SELECT * FROM dice_mail.bot_rooms WHERE user_id=$1',[n.user_id]);if(!b)throw fail(503,'Private bot room not provisioned');
   const a=(await c.query('SELECT user_id FROM public.members WHERE room_id=$1 ORDER BY user_id',[b.room_id])).rows.map(x=>x.user_id);
   if(a.length!==2||!a.includes(n.user_id)||!a.includes(b.bot_actor_id))throw denied();
   const msg=await publish(c,{actor:b.bot_actor_id,roomId:b.room_id,kind:'mail_assistant',ref:id,fallback:'Mail Assistant'});
   await c.query("UPDATE dice_mail.bot_notifications SET state='posted',room_id=$2,chat_message_id=$3 WHERE id=$1",[id,b.room_id,msg]);
   await activity(c,mb,null,null,'mail.notification_posted',{notificationId:id,chatMessageId:msg});return {id,state:'posted',chatMessageId:msg}
  }),
  getNotification:(actor,id)=>read(actor,async c=>{const n=await one(c,"SELECT * FROM dice_mail.bot_notifications WHERE id=$1 AND user_id=$2 AND state='posted'",[uuid(id),actor]);if(!n||!await chatActive(c,n.room_id,actor,n.chat_message_id)||!await one(c,'SELECT 1 FROM public.members WHERE room_id=$1 AND user_id=$2',[n.room_id,actor]))throw missing();const {m,mb}=await message(c,n.message_id,actor);await account(c,mb.owner_id);const bot=await one(c,'SELECT bot_actor_id FROM dice_mail.bot_rooms WHERE user_id=$1 AND room_id=$2',[actor,n.room_id]);const members=(await c.query('SELECT user_id FROM public.members WHERE room_id=$1',[n.room_id])).rows.map(r=>r.user_id);if(!bot||members.length!==2||!members.includes(actor)||!members.includes(bot.bot_actor_id))throw missing();return {...card(m,await version(c,m.id,n.source_version)),kind:'mail_assistant',notificationId:id,chatMessageId:n.chat_message_id}}),
  shareCapabilities:(actor,id)=>read(actor,async c=>{await message(c,id,actor,'share');return {newGroup:typeof createShareGroup==='function'&&typeof publishCard==='function'}}),
  shareMail:(actor,id,data,op)=>tx(c=>shareInTransaction(c,actor,id,data,op)),
  getSharedMail:(actor,id)=>read(actor,c=>shared(c,id,actor)),
  getChatCard:(actor,chatMessageId)=>read(actor,async c=>{
   if(typeof chatMessageId!=='string'||chatMessageId.length>200)throw bad();
   if(!(await one(c,"SELECT to_regclass('dice_mail.chat_card_refs') IS NOT NULL AS ok")).ok)throw missing();
   const r=await one(c,'SELECT x.* FROM dice_mail.chat_card_refs x JOIN public.members m ON m.room_id=x.room_id AND m.user_id=$2 WHERE x.chat_message_id=$1',[chatMessageId,actor]);
   if(!r||!await chatActive(c,r.room_id,actor,chatMessageId)||await one(c,'SELECT 1 FROM public.group_policies WHERE room_id=$1 AND restrict_sharing=1',[r.room_id]))throw missing();
   if(r.kind==='mail_share'){const v=await shared(c,r.source_ref,actor);if(v.chatMessageId!==chatMessageId)throw missing();const {bodyText,...preview}=v;return preview}
   const n=await one(c,"SELECT * FROM dice_mail.bot_notifications WHERE id=$1 AND user_id=$2 AND state='posted' AND chat_message_id=$3",[r.source_ref,actor,chatMessageId]);if(!n)throw missing();
   const {m,mb}=await message(c,n.message_id,actor);await account(c,mb.owner_id);
   const bot=await one(c,'SELECT bot_actor_id FROM dice_mail.bot_rooms WHERE user_id=$1 AND room_id=$2',[actor,r.room_id]);const members=(await c.query('SELECT user_id FROM public.members WHERE room_id=$1',[r.room_id])).rows;
   if(!bot||members.length!==2||!members.some(x=>x.user_id===bot.bot_actor_id)||!members.some(x=>x.user_id===actor))throw missing();
   return {...card(m,await version(c,m.id,n.source_version)),kind:'mail_assistant',notificationId:n.id,chatMessageId,messageId:m.id}
  }),

  getAttachment:(actor,messageId,attachmentId)=>read(actor,async c=>{
   const {mb}=await message(c,messageId,actor);await account(c,mb.owner_id);
   return readFixtureAttachment(c,attachmentId,await nativeAttachments(c,messageId,1),attachmentCipher)
  }),
  getSharedAttachment:(actor,targetId,attachmentId)=>read(actor,async c=>{
   const v=await shared(c,targetId,actor);return readFixtureAttachment(c,attachmentId,v.attachments,attachmentCipher)
  }),
  revokeShare:(actor,id,data,op)=>tx(c=>command(c,actor,op,'mail.revoke',[id,data],async key=>{
   const t=await one(c,'SELECT t.*,s.actor_id,s.source_message_id FROM dice_mail.share_targets t JOIN dice_mail.shares s ON s.id=t.share_id WHERE t.id=$1 FOR UPDATE OF t',[uuid(id)]);if(!t||t.actor_id!==actor)throw missing();if(t.revoked_at||rev(data.expectedRevision)!==Number(t.revision))throw conflict();
   await c.query('UPDATE dice_mail.share_targets SET revoked_at=now(),revision=revision+1 WHERE id=$1',[id]);const m=await one(c,'SELECT mailbox_id FROM dice_mail.messages WHERE id=$1',[t.source_message_id]);const mb=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1',[m.mailbox_id]);
   await activity(c,mb,actor,key,'mail.share_revoked',{targetId:id,before:{revoked:false},after:{revoked:true}});await bump(c,(await c.query('SELECT user_id FROM public.members WHERE room_id=$1',[t.room_id])).rows.map(x=>x.user_id));const value={targetId:id,revoked:true,revision:Number(t.revision)+1};return {ref:value,value}
  },async ref=>{if(!await one(c,'SELECT 1 FROM dice_mail.share_targets t JOIN dice_mail.shares s ON s.id=t.share_id WHERE t.id=$1 AND s.actor_id=$2',[id,actor]))throw missing();return ref})),
  getDraftUpload:(actor,id,uploadId)=>read(actor,async c=>{const x=await draft(c,id,actor);if(!x.uploads.some(u=>u.id===uploadId)||!await uploadAllowed(c,actor,x.mb))throw missing();return readDraftUpload(c,id,Number(x.d.revision),uploadId,attachmentCipher)}),
  draftContentCapabilities:(actor,id)=>read(actor,async c=>{const mb=await mailbox(c,id,actor,'send');return {contentReady:await draftContentReady(c),uploadAvailable:await uploadAllowed(c,actor,mb),internalDeliveryAvailable:internalOfficeEnabled&&INTERNAL_OFFICE_ACCOUNTS.some(x=>x.id===actor)&&mb.provider==='fixture'&&mb.authority===INTERNAL_OFFICE_AUTHORITY&&mb.remote_mailbox_id==='office-simulation-v1:'+actor&&mb.owner_id===actor}}),
  listSenders:(actor,id)=>read(actor,async c=>{await mailbox(c,id,actor,'send');return {senders:(await c.query('SELECT id,address FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND verified AND enabled ORDER BY address',[id])).rows}}),
  createDraft:(actor,data,op)=>tx(c=>command(c,actor,op,'draft.create',data,async key=>{
   const mb=await mailbox(c,data.mailboxId,actor,'send',true);await checkSender(c,mb.id,data.senderIdentityId);if(data.attachments?.length||data.attachmentIds?.length||data.replyToMessageId)throw fail(422,'Attachment/reply draft not implemented');
   const d=await one(c,'INSERT INTO dice_mail.drafts(mailbox_id,owner_id,sender_identity_id) VALUES($1,$2,$3) RETURNING id',[mb.id,actor,data.senderIdentityId]);await storeDraft(c,d.id,1,data,{mailboxId:mb.id,senderId:data.senderIdentityId,cipher:attachmentCipher,scanner:attachmentScanner,approved:data.newUploads?.length?await uploadAllowed(c,actor,mb):false});
   await activity(c,mb,actor,key,'mail.draft_created',{draftId:d.id,revision:1});return {ref:{id:d.id},value:await viewDraft(c,d.id,actor)}
  },async ref=>await viewDraft(c,ref.id,actor))),
  createReplyDraft:(actor,id,data,op)=>tx(c=>command(c,actor,op,'draft.from_source',[id,data],async key=>{
   if(!await draftSourceReady(c))throw fail(503,'Reply draft unavailable');
   const {mb,m}=await message(c,id,actor,'read',true);
   await account(c,mb.owner_id);await mailbox(c,mb.id,actor,'send');await checkSender(c,mb.id,data.senderIdentityId);
   const n=rev(data.sourceVersion),v=await version(c,id,n),kind=choice(data.kind,['reply','reply_all','forward']);
   if(data.attachments?.length||data.attachmentIds?.length)throw fail(422,'Select source attachments in the saved draft');
   const own=(await c.query('SELECT address FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND verified',[mb.id])).rows.map(x=>x.address);
   const rs=(await c.query("SELECT kind,address FROM dice_mail.recipients WHERE message_id=$1 AND version=$2 AND kind IN ('to','cc') ORDER BY ordinal",[id,n])).rows;
   const initial=replyDraftContent({kind,subject:v.subject,sender:v.sender_address,bodyText:v.body_text,receivedAt:iso(m.received_at),recipients:rs,ownAddresses:[mb.address,...own],folder:m.folder});
   const d=await one(c,'INSERT INTO dice_mail.drafts(mailbox_id,owner_id,sender_identity_id) VALUES($1,$2,$3) RETURNING id',[mb.id,actor,data.senderIdentityId]);
   await storeDraft(c,d.id,1,initial,{mailboxId:mb.id,senderId:data.senderIdentityId});
   await c.query('INSERT INTO dice_mail.draft_sources(draft_id,mailbox_id,message_id,source_version,kind) VALUES($1,$2,$3,$4,$5)',[d.id,mb.id,id,n,kind]);
   await activity(c,mb,actor,key,'mail.source_draft_created',{draftId:d.id,messageId:id,sourceVersion:n,kind});
   return {ref:{id:d.id},value:await viewDraft(c,d.id,actor)}
  },async ref=>await viewDraft(c,ref.id,actor))),
  getDraft:(actor,id)=>read(actor,async c=>await viewDraft(c,id,actor)),
  listDrafts:(actor,mbId)=>read(actor,async c=>{await mailbox(c,mbId,actor,'send');const sql=internalOfficeEnabled?"SELECT id FROM dice_mail.drafts WHERE mailbox_id=$1 AND owner_id=$2 AND internal_sent_at IS NULL AND state IN ('editing','queued','scheduled') ORDER BY id LIMIT 101":"SELECT id FROM dice_mail.drafts WHERE mailbox_id=$1 AND owner_id=$2 AND state IN ('editing','queued','scheduled') ORDER BY id LIMIT 101";const {rows}=await c.query(sql,[mbId,actor]);const drafts=[];for(const r of rows.slice(0,100)){try{drafts.push(await viewDraft(c,r.id,actor))}catch(e){if(![403,404].includes(e.status))throw e}}return {drafts,more:rows.length>100}}),
  updateDraft:(actor,id,data,op)=>tx(c=>command(c,actor,op,'draft.update',[id,data],async key=>{
   const current=await draft(c,id,actor,true),{mb,d,v,source,reviewReady,attachments}=current;if(d.state!=='editing'||d.internal_sent_at||rev(data.expectedRevision)!==Number(d.revision))throw conflict();
   if(data.attachments?.length)throw fail(422,'Direct draft upload unavailable');
   if(data.mailboxId!=null&&data.mailboxId!==d.mailbox_id)throw bad('Draft mailbox cannot change');
   const senderId=data.senderIdentityId??d.sender_identity_id;
   if(senderId!==d.sender_identity_id&&!reviewReady)throw fail(422,'Draft identity change unavailable');
   await checkSender(c,mb.id,senderId);
   const attachmentIds=data.attachmentIds??attachments.map(a=>a.id);
   await storeDraft(c,id,Number(d.revision)+1,data,{mailboxId:mb.id,senderId,source,attachmentIds,previous:current,cipher:attachmentCipher,scanner:attachmentScanner,approved:data.newUploads?.length?await uploadAllowed(c,actor,mb):false});
   await c.query('UPDATE dice_mail.drafts SET revision=revision+1,sender_identity_id=$2 WHERE id=$1',[id,senderId]);
   await activity(c,mb,actor,key,'mail.draft_updated',{draftId:id,beforeRevision:Number(d.revision),afterRevision:Number(d.revision)+1,beforeHash:v.content_hash,beforeSenderId:d.sender_identity_id,afterSenderId:senderId,attachmentCount:attachmentIds.length});return {ref:{id},value:await viewDraft(c,id,actor)}
  },async ref=>await viewDraft(c,ref.id,actor))),
  discardDraft:(actor,id,data,op)=>tx(c=>command(c,actor,op,'draft.discard',[id,data],async key=>{
   const {mb,d}=await draft(c,id,actor,true);
   if(data.confirm!==true)throw bad('Explicit discard confirmation required');
   if(d.state!=='editing'||d.internal_sent_at||rev(data.expectedRevision)!==Number(d.revision))throw conflict();
   // Discard is a terminal state, not a physical delete. Keep the native
   // immutable revision and source history. No queued delivery is cancelled here.
   await c.query("UPDATE dice_mail.drafts SET state='cancelled' WHERE id=$1",[id]);
   await activity(c,mb,actor,key,'mail.draft_discarded',{draftId:id,revision:Number(d.revision)});
   return {ref:{id},value:{id,state:'cancelled',revision:Number(d.revision)}}
  },async ref=>{const {d}=await draft(c,ref.id,actor);if(d.state!=='cancelled')throw conflict();return {id:d.id,state:d.state,revision:Number(d.revision)}})),
  queueDraft:(actor,id,data,op)=>tx(c=>command(c,actor,op,'draft.queue_fixture',[id,data],async key=>{
   const {mb,d,v,attachments,uploads,formatRanges}=await draft(c,id,actor,true);if(d.state!=='editing'||d.internal_sent_at||rev(data.expectedRevision)!==Number(d.revision))throw conflict();await checkSender(c,mb.id,d.sender_identity_id);if(attachments.length||uploads.length||formatRanges.length)throw fail(422,'Rich text and attachments are draft-only; delivery unavailable');
   if(!Object.values({to:v.envelope.to,cc:v.envelope.cc,bcc:v.envelope.bcc}).flat().length||data.confirmRecipientHash!==draftDto({d,v}).recipientHash)throw bad('Review recipients');
   const at=data.notBefore==null?new Date():new Date(instant(data.notBefore)),status=+at>Date.now()?'scheduled':'queued';if(+at>Date.now()+366*86400000)throw bad('Schedule too far');
   const j=await one(c,'INSERT INTO dice_mail.send_jobs(draft_id,draft_revision,actor_id,operation_id,not_before,state) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,d.revision,actor,key,at,status]);
   await c.query('UPDATE dice_mail.drafts SET state=$2 WHERE id=$1',[id,status]);await activity(c,mb,actor,key,'mail.fixture_job_queued',{draftId:id,jobId:j.id,revision:Number(d.revision),state:status});return {ref:{id:j.id},value:await getJob(c,j.id,actor)}
  },ref=>getJob(c,ref.id,actor))),
  sendInternalOfficeDraft:async(actor,id,data,op)=>{
   if(!internalOfficeEnabled||!INTERNAL_OFFICE_ACCOUNTS.some(x=>x.id===actor))throw fail(503,'Internal Mail delivery is disabled');
   return tx(c=>command(c,actor,op,'draft.send_internal_office',[id,data],async key=>{
   const {mb,d,v,source,attachments,uploads,formatRanges}=await draft(c,id,actor,true);
   if(mb.provider!=='fixture'||mb.authority!==INTERNAL_OFFICE_AUTHORITY||mb.owner_id!==actor||mb.remote_mailbox_id!=='office-simulation-v1:'+actor||d.internal_sent_at||d.state!=='editing'||rev(data.expectedRevision)!==Number(d.revision))throw conflict();
   if(data.confirmRecipientHash!==draftDto({d,v}).recipientHash)throw bad('Review recipients');
   if(attachments.length||uploads.length||formatRanges.length)throw fail(422,'Internal synthetic mail accepts plain text only');
   const e=envelope(v.envelope),all=[...e.to.map(address=>['to',address]),...e.cc.map(address=>['cc',address]),...e.bcc.map(address=>['bcc',address])];
   if(!all.length||all.length>10)throw bad('Select one or more synthetic recipients');
   const resolved=all.map(([kind,raw])=>{const target=resolveInternalOfficeRecipient(raw);if(!target)throw fail(422,'Recipients must be in the approved synthetic mailbox set');return {kind,address:target.address,id:target.id}});
   const targets=new Map();
   for(const target of resolved){
    await account(c,target.id);
    const row=await one(c,"SELECT id,owner_id,address FROM dice_mail.mailboxes WHERE provider='fixture' AND authority=$1 AND remote_mailbox_id=$2 AND state='active'",[INTERNAL_OFFICE_AUTHORITY,'office-simulation-v1:'+target.id]);
    if(!row||row.owner_id!==target.id||row.address!==target.address)throw fail(503,'Synthetic recipient mailbox is not provisioned');
    const sender=await one(c,'SELECT id FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND address=$2 AND verified AND enabled',[row.id,target.address]);
    if(!sender)throw fail(503,'Synthetic recipient mailbox identity is unavailable');
    targets.set(target.id,{...target,mailboxId:row.id});
   }
   await checkSender(c,mb.id,d.sender_identity_id);
   const senderAddress=(await one(c,'SELECT address FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND id=$2',[mb.id,d.sender_identity_id]))?.address;
   if(senderAddress!==INTERNAL_OFFICE_ACCOUNTS.find(x=>x.id===actor)?.address)throw denied();
   const recipientsByMailbox=new Map();
   for(const target of resolved){const bucket=recipientsByMailbox.get(target.id)??[];bucket.push(target);recipientsByMailbox.set(target.id,bucket)}
   let remoteThreadId='internal-office:'+actor+':'+key;
   if(source){
    const origin=await one(c,'SELECT t.remote_thread_id FROM dice_mail.internal_delivery_copies dc JOIN dice_mail.messages m ON m.id=dc.message_id AND m.mailbox_id=dc.mailbox_id JOIN dice_mail.threads t ON t.id=m.thread_id AND t.mailbox_id=m.mailbox_id WHERE dc.message_id=$1 AND dc.mailbox_id=$2 AND dc.owner_id=$3',[source.message_id,mb.id,actor]);
    const parts=origin?.remote_thread_id?.split(':')??[];
    if(parts.length!==3||parts[0]!=='internal-office'||!INTERNAL_OFFICE_ACCOUNTS.some(x=>x.id===parts[1]))throw fail(422,'Reply source is outside verified synthetic internal mail');
    uuid(parts[2]);remoteThreadId=origin.remote_thread_id;
   }
   const copies=[{mailboxId:mb.id,ownerId:actor,folder:'sent',visible:resolved}];
   for(const [recipientId,items] of recipientsByMailbox){
    const hasBcc=items.some(x=>x.kind==='bcc');
    const visible=resolved.filter(x=>x.kind!=='bcc'||hasBcc&&x.id===recipientId);
    copies.push({mailboxId:targets.get(recipientId).mailboxId,ownerId:recipientId,folder:'inbox',visible});
   }
   const sentMessageId=(await one(c,'SELECT gen_random_uuid() id')).id,at=new Date();
   for(const copy of copies){
    let thread=await one(c,'INSERT INTO dice_mail.threads(mailbox_id,remote_thread_id) VALUES($1,$2) ON CONFLICT(mailbox_id,remote_thread_id) DO NOTHING RETURNING id',[copy.mailboxId,remoteThreadId]);
    if(!thread)thread=await one(c,'SELECT id FROM dice_mail.threads WHERE mailbox_id=$1 AND remote_thread_id=$2',[copy.mailboxId,remoteThreadId]);if(!thread)throw conflict();
    const messageId=copy.folder==='sent'?sentMessageId:(await one(c,'SELECT gen_random_uuid() id')).id;
    copy.messageId=messageId;
    const remote='internal-office:'+actor+':'+key+':'+copy.ownerId+':'+copy.folder,rfc='<'+actor+'-'+key+'-'+copy.ownerId+'@office-simulation.dice-uat.invalid>';
    await c.query('INSERT INTO dice_mail.messages(id,mailbox_id,thread_id,remote_message_id,rfc_message_id,source_hash,received_at,folder) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[messageId,copy.mailboxId,thread.id,remote,rfc,hash([key,id,Number(d.revision),copy.ownerId]),at,copy.folder]);
    await c.query('INSERT INTO dice_mail.message_versions(message_id,version,subject,sender_address,body_text) VALUES($1,1,$2,$3,$4)',[messageId,e.subject,(await one(c,'SELECT address FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND id=$2',[mb.id,d.sender_identity_id])).address,v.body_text]);
    for(let ordinal=0;ordinal<copy.visible.length;ordinal++){const item=copy.visible[ordinal];await c.query('INSERT INTO dice_mail.recipients(message_id,version,ordinal,kind,address) VALUES($1,1,$2,$3,$4)',[messageId,ordinal,item.kind,item.address])}
   }
   const delivery=await one(c,'INSERT INTO dice_mail.internal_deliveries(draft_id,draft_revision,actor_id,operation_id,sent_message_id,recipient_count) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,d.revision,actor,key,sentMessageId,resolved.length]);
   for(const copy of copies)await c.query('INSERT INTO dice_mail.internal_delivery_copies(delivery_id,mailbox_id,owner_id,message_id,folder) VALUES($1,$2,$3,$4,$5)',[delivery.id,copy.mailboxId,copy.ownerId,copy.messageId,copy.folder]);
   await c.query("UPDATE dice_mail.drafts SET internal_sent_at=now(),state='sent' WHERE id=$1",[id]);
   await activity(c,mb,actor,key,'mail.internal_office_sent',{draftId:id,revision:Number(d.revision),recipientCount:resolved.length});
   await bump(c,copies.map(x=>x.ownerId).filter(ownerId=>ownerId!==actor));
   const value={id,state:'sent',revision:Number(d.revision),messageId:sentMessageId,recipientCount:resolved.length};return {ref:value,value}
  },async ref=>{const row=await one(c,'SELECT actor_id FROM dice_mail.internal_deliveries WHERE draft_id=$1 AND operation_id=$2',[id,uuid(op)]);if(!row||row.actor_id!==actor)throw missing();return ref}))
  },
  getJob:(actor,id)=>read(actor,c=>getJob(c,id,actor)),
  cancelJob:(actor,id,data,op)=>tx(c=>command(c,actor,op,'job.cancel',[id,data],async key=>{
   const info=await getJob(c,id,actor);const {mb,d}=await draft(c,info.draftId,actor,true);
   const j=await one(c,'SELECT * FROM dice_mail.send_jobs WHERE id=$1 FOR UPDATE',[id]);if(!['queued','scheduled'].includes(j.state)||rev(data.expectedRevision)!==Number(j.revision))throw conflict();
   await c.query("UPDATE dice_mail.send_jobs SET state='cancelled',revision=revision+1 WHERE id=$1",[id]);await c.query("UPDATE dice_mail.drafts SET state='editing' WHERE id=$1",[d.id]);await activity(c,mb,actor,key,'mail.fixture_job_cancelled',{jobId:id,before:j.state,after:'cancelled'});return {ref:{id},value:await getJob(c,id,actor)}
  },ref=>getJob(c,ref.id,actor)))
 }
}
