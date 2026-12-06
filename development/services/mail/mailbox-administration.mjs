// Separate administrative authority. Never infer access to mailbox contents.
// No real-provider delegation, aliases, credentials or sending policy here.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,bool,str,hash} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const dto=r=>({mailboxId:r.mailbox_id,userId:r.user_id,canRead:r.can_read,canSend:r.can_send,canShare:r.can_share,revoked:!!r.revoked_at,revision:Number(r.revision)});
export function createMailboxAdministration(pool,{authorizeAdmin}={}){
 if(typeof authorizeAdmin!=='function')throw TypeError('Authoritative mailbox administrator required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function access(c,actor,id,write=false){
  if(!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[actor])||await authorizeAdmin(c,actor,id)!==true)throw denied();
  const mb=await one(c,'SELECT * FROM dice_mail.mailboxes WHERE id=$1'+(write?' FOR UPDATE':''),[uuid(id)]);
  if(!mb||mb.provider!=='fixture')throw missing();return mb
 }
 return {
  grants:(actor,id)=>tx(async c=>{await access(c,actor,id);const {rows}=await c.query('SELECT * FROM dice_mail.mailbox_grants WHERE mailbox_id=$1 ORDER BY user_id LIMIT 201',[id]);if(rows.length>200)throw fail(422,'Narrow grant scope');return {grants:rows.map(dto)}}),
  setGrant:(actor,id,userId,data,op)=>tx(async c=>{
   const mb=await access(c,actor,id,true);if(mb.state!=='active')throw conflict();userId=str(userId,200);op=uuid(op);
   if(userId===mb.owner_id||!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[userId]))throw bad();
   const canRead=bool(data.canRead),canSend=bool(data.canSend),canShare=bool(data.canShare),revoked=bool(data.revoked);
   if(canShare&&!canRead||revoked&&(canRead||canSend||canShare)||!revoked&&!canRead&&!canSend)throw bad();
   const expected=rev(data.expectedRevision,0),fingerprint=hash(['mail.admin.grant',id,userId,data]);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['mail:'+actor+':'+op]);
   const oldReceipt=await one(c,'SELECT fingerprint FROM dice_mail.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   const old=await one(c,'SELECT * FROM dice_mail.mailbox_grants WHERE mailbox_id=$1 AND user_id=$2',[id,userId]);
   if(oldReceipt){if(oldReceipt.fingerprint!==fingerprint||!old)throw conflict();return dto(old)}
   if(Number(old?.revision??0)!==expected||!old&&revoked)throw conflict();
   const row=await one(c,'INSERT INTO dice_mail.mailbox_grants(mailbox_id,user_id,can_read,can_send,can_share,revoked_at) VALUES($1,$2,$3,$4,$5,CASE WHEN $6 THEN now() END) ON CONFLICT(mailbox_id,user_id) DO UPDATE SET can_read=EXCLUDED.can_read,can_send=EXCLUDED.can_send,can_share=EXCLUDED.can_share,revoked_at=EXCLUDED.revoked_at,revision=dice_mail.mailbox_grants.revision+1 RETURNING *',[id,userId,canRead,canSend,canShare,revoked]);
   await c.query('INSERT INTO dice_mail.activity(mailbox_id,actor_id,operation_id,kind,details) VALUES($1,$2,$3,$4,$5)',[id,actor,op,'mail.admin_grant_changed',JSON.stringify({before:old?dto(old):null,after:dto(row)})]);
   await c.query('INSERT INTO dice_mail.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fingerprint,JSON.stringify({id,userId})]);
   for(const uid of [...new Set([userId,mb.owner_id])])await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[uid]);
   return dto(row)
  })
 }
}
