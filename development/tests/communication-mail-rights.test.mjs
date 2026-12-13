import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPostgresMail} from '../services/mail/postgres-mail.mjs';

const [target,message,mailbox,share,attachment]=[1,2,3,4,5].map(n=>'00000000-0000-4000-8000-00000000000'+n);
function fixture(){
 const state={read:false,revoked:false,joined:true,sameEpoch:true,ownerEnabled:true,sharingRestricted:false};
 const one=row=>({rows:row?[row]:[]});
 const c={release(){},async query(sql,args){
  if(/^(BEGIN|COMMIT|ROLLBACK)/.test(sql))return one();
  assert.match(sql,/^SELECT /,'shared reads cannot mutate mailbox or Messenger state');
  if(sql.includes('public.employee_profiles'))return one(args[0]!=='fixture-owner'||state.ownerEnabled?{}:null);
  if(sql.includes('to_regclass'))return one({ok:sql.includes('chat_card_refs')});
  if(sql.includes('chat_card_refs'))return one(state.joined&&args[1]==='fixture-viewer'?{kind:'mail_share',room_id:'room',source_ref:target}:null);
  if(sql.includes('share_targets')){
   assert.match(sql,/g\.user_id=\$2.*e\.epoch=g\.membership_epoch.*t\.revoked_at IS NULL/);
   return one(args[1]==='fixture-viewer'&&state.joined&&state.sameEpoch&&!state.revoked?{
    room_id:'room',chat_message_id:'chat',source_message_id:message,source_version:1,actor_id:'fixture-owner',share_id:share,revision:1
   }:null);
  }
  if(sql.includes('public.messages'))return one({});
  if(sql.includes('group_policies'))return one(state.sharingRestricted?{}:null);
  if(sql.includes('SELECT mailbox_id FROM dice_mail.messages'))return one({mailbox_id:mailbox});
  if(sql.includes('SELECT * FROM dice_mail.messages'))return one({
   id:message,mailbox_id:mailbox,is_read:state.read,revision:2,received_at:'2026-12-13T00:00:00Z'
  });
  if(sql.includes('dice_mail.mailboxes'))return one({id:mailbox,owner_id:'fixture-owner',state:'active'});
  if(sql.includes('mailbox_grants')||sql.includes('dice_mail.recipients'))return one();
  if(sql.includes('dice_mail.message_versions'))return one({subject:'Fixture shared mail',body_text:'Fixture private body',version:1});
  assert.fail(sql);
 }};
 return {state,service:createPostgresMail({connect:async()=>c})};
}
test('Authorized chat and share reads leave mailbox read state isolated and omit mailbox authority',async()=>{
 const {state,service}=fixture(),viewer='fixture-viewer';
 const card=await service.getChatCard(viewer,'chat');
 const shared=await service.getSharedMail(viewer,target);
 assert.ok(!('bodyText' in card));
 assert.equal(shared.bodyText,'Fixture private body');
 for(const result of [card,shared]){
  assert.ok(!('isRead' in result));
  assert.ok(!('mailboxId' in result));
  assert.ok(!('recipients' in result));
 }
 assert.equal((await service.getMessage('fixture-owner',message)).isRead,false);
 state.read=true;
 assert.deepEqual(await service.getChatCard(viewer,'chat'),card);
 assert.equal((await service.getMessage('fixture-owner',message)).isRead,true);
 await assert.rejects(service.getMessage(viewer,message),{status:404});
});
test('Revocation, rejoin epoch, restrict-sharing policy, and owner disable all fail closed',async()=>{
 for(const [key,value] of [['revoked',true],['sameEpoch',false],['joined',false],['sharingRestricted',true],['ownerEnabled',false]]){
  const {state,service}=fixture(),viewer='fixture-viewer';
  assert.equal((await service.getSharedMail(viewer,target)).subject,'Fixture shared mail');
  state[key]=value;
  await assert.rejects(service.getChatCard(viewer,'chat'),{status:404});
  await assert.rejects(service.getSharedMail(viewer,target),{status:404});
  await assert.rejects(service.getSharedAttachment(viewer,target,attachment),{status:404});
  await assert.rejects(service.getSharedMail(viewer,target),{status:404});
 }
});
