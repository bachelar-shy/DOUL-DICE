import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,bool,address,str,hash} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export async function autoShareReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.auto_share_rules') IS NOT NULL AS ready")).ready}
const dto=r=>({id:r.id,mailboxId:r.mailbox_id,sender:r.sender_address,roomId:r.room_id,membershipEpoch:r.membership_epoch,enabled:r.enabled,revision:Number(r.revision),reviewRequired:!r.audience_hash});
async function audienceHash(c,room){
 const {rows}=await c.query('SELECT e.user_id,e.epoch FROM public.member_epochs e JOIN public.employee_profiles p ON p.user_id=e.user_id AND p.enabled=1 WHERE e.room_id=$1 ORDER BY e.user_id COLLATE "C"',[room]);
 if(!rows.length||rows.length>500)throw denied();
 return hash(rows.map(r=>[r.user_id,r.epoch]))
}
export async function queueAutoShares(c,mb,id,input){
 if(!await autoShareReady(c)||input.initialSync||input.folder!=='inbox'||mb.provider!=='fixture')return;
 // At most one job per message/room; each job pins the approved rule revision.
 await c.query(`INSERT INTO dice_mail.auto_share_jobs(mailbox_id,message_id,room_id,rule_id,rule_revision)
 SELECT $1,$2,r.room_id,r.id,r.revision FROM (
 SELECT DISTINCT ON(room_id) * FROM dice_mail.auto_share_rules WHERE mailbox_id=$1 AND actor_id=$3 AND enabled AND to_jsonb(auto_share_rules)->>'audience_hash' IS NOT NULL AND lower(sender_address)=lower($4) ORDER BY room_id,id
 ) r ON CONFLICT(mailbox_id,message_id,room_id) DO NOTHING`,[mb.id,id,mb.owner_id,input.sender])
}
export function createAutoShareService(pool,{account,mailbox,message,version,roomAccess,command,activity,shareInTransaction}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function access(c,actor,id,write=false){await account(c,actor);if(!await autoShareReady(c))throw fail(503,'Auto share unavailable');const mb=await mailbox(c,id,actor,'share',write);if(mb.owner_id!==actor||mb.provider!=='fixture')throw denied();return mb}
 async function get(c,actor,mb,id){await access(c,actor,mb);const r=await one(c,'SELECT * FROM dice_mail.auto_share_rules WHERE id=$1 AND mailbox_id=$2 AND actor_id=$3',[uuid(id),mb,actor]);if(!r)throw missing();return r}
 return Object.freeze({
  list:(actor,mb)=>tx(async c=>{await access(c,actor,mb);const {rows}=await c.query('SELECT * FROM dice_mail.auto_share_rules WHERE mailbox_id=$1 AND actor_id=$2 ORDER BY id LIMIT 301',[mb,actor]);if(rows.length>300)throw fail(422,'Rule history limit');return {rules:rows.map(dto)}}),
  create:(actor,mb,input,op)=>tx(c=>command(c,actor,op,'auto_share.create',[mb,input],async key=>{
   const box=await access(c,actor,mb,true),sender=address(input.sender),room=str(input.roomId,200),epoch=str(input.membershipEpoch,32);
   if(input.confirmFutureShare!==true||!/^[a-f0-9]{32}$/.test(epoch))throw bad('Explicit future share scope required');
   await roomAccess(c,room,actor,epoch);
   if(!(await one(c,"SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dice_mail' AND table_name='auto_share_rules' AND column_name='audience_hash') AS ok")).ok)throw fail(503,'Current audience consent unavailable');
   const scope=await audienceHash(c,room);

   // This fixture supports only exact sender and internal eligible chats.
   if(await one(c,'SELECT 1 FROM dice_mail.bot_rooms WHERE room_id=$1',[room]))throw denied();
   const existing=(await c.query('SELECT room_id,enabled FROM dice_mail.auto_share_rules WHERE mailbox_id=$1 AND actor_id=$2',[mb,actor])).rows;
   if(existing.length>=300||new Set([...existing.filter(x=>x.enabled).map(x=>x.room_id),room]).size>5)throw fail(422,'Rule or target limit');
   if(await one(c,'SELECT 1 FROM dice_mail.auto_share_rules WHERE mailbox_id=$1 AND actor_id=$2 AND room_id=$3 AND lower(sender_address)=lower($4) AND enabled',[mb,actor,room,sender]))throw conflict();
   const r=await one(c,'INSERT INTO dice_mail.auto_share_rules(mailbox_id,actor_id,sender_address,room_id,membership_epoch,audience_hash) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[mb,actor,sender,room,epoch,scope]);await activity(c,box,actor,key,'mail.auto_share_rule_created',{ruleId:r.id,roomId:room});return {ref:{id:r.id},value:dto(r)}
  },async ref=>dto(await get(c,actor,mb,ref.id)))),
  disable:(actor,mb,id,input,op)=>tx(c=>command(c,actor,op,'auto_share.disable',[mb,id,input],async key=>{
   const box=await access(c,actor,mb,true),r=await get(c,actor,mb,id);if(!r.enabled||rev(input.expectedRevision)!==Number(r.revision))throw conflict();
   const next=await one(c,'UPDATE dice_mail.auto_share_rules SET enabled=false,revision=revision+1 WHERE id=$1 RETURNING *',[id]);await activity(c,box,actor,key,'mail.auto_share_rule_disabled',{ruleId:id});return {ref:{id},value:dto(next)}
  },async ref=>dto(await get(c,actor,mb,ref.id)))),
  // Host must separately authorize this internal worker; no HTTP worker route.
  publishJob:(id,{authorize}={})=>tx(async c=>{
   if(typeof authorize!=='function'||await authorize()!==true)throw denied();
   if(!await autoShareReady(c))throw fail(503,'Auto share unavailable');
   const i=await one(c,'SELECT mailbox_id FROM dice_mail.auto_share_jobs WHERE id=$1',[uuid(id)]);if(!i)throw missing();
   // Same mailbox-first lock order as ingestion and manual share.
   const mb=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1 FOR UPDATE',[i.mailbox_id]);
   const j=await one(c,'SELECT * FROM dice_mail.auto_share_jobs WHERE id=$1 FOR UPDATE',[id]);if(j.state!=='pending')return {id,state:j.state,targetId:j.target_id};
   const r=await one(c,'SELECT * FROM dice_mail.auto_share_rules WHERE id=$1',[j.rule_id]);
   let allowed=!!r&&r.enabled&&Number(r.revision)===Number(j.rule_revision)&&r.mailbox_id===j.mailbox_id&&r.room_id===j.room_id&&r.actor_id===mb.owner_id;
   if(allowed)try{await access(c,r.actor_id,mb.id);const {m}=await message(c,j.message_id,r.actor_id,'share');const v=await version(c,m.id,1);allowed=m.folder==='inbox'&&v.sender_address.toLowerCase()===r.sender_address.toLowerCase();if(allowed){await roomAccess(c,r.room_id,r.actor_id,r.membership_epoch);allowed=!!r.audience_hash&&r.audience_hash===await audienceHash(c,r.room_id)}}catch(e){if(![403,404].includes(e.status))throw e;allowed=false}
   if(!allowed){await c.query("UPDATE dice_mail.auto_share_jobs SET state='cancelled' WHERE id=$1",[id]);return {id,state:'cancelled',targetId:null}}
   // Existing share command, same transaction. No attachment auto-sharing.
   const result=await shareInTransaction(c,r.actor_id,j.message_id,{sourceVersion:1,targets:[{roomId:r.room_id,membershipEpoch:r.membership_epoch}],confirmScope:true},id);
   await c.query("UPDATE dice_mail.auto_share_jobs SET state='posted',target_id=$2 WHERE id=$1",[id,result.targetId]);return {id,state:'posted',targetId:result.targetId}
  })
 })
}
