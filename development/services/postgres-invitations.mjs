// Invitation approval and single-use redemption. The recipient chooses their
// password; no initial password, raw invite token, or mail delivery is stored.
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {withPgTransaction} from './postgres-workspace.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const one=async(c,sql,args=[])=>(await c.query(sql,args)).rows[0];
const accountId=x=>typeof x==='string'&&/^[a-z][a-z0-9_-]{2,39}$/.test(x)&&!['minh','jiwon'].includes(x);
const validString=(x,n,required=false)=>typeof x==='string'&&x.trim().length<=n&&(!required||!!x.trim())&&!/[\u0000-\u001f\u007f]/.test(x);
const digest=x=>createHash('sha256').update(x).digest('hex');
const tokenOk=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(x);
const fields=(d,keys)=>{if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length!==keys.length||keys.some(k=>!Object.hasOwn(d,k)))throw fail(400,'Invalid invitation fields')};
export async function invitationsAvailable(c){
 const r=await one(c,"SELECT to_regclass('dice_invitations') IS NOT NULL AS present");return r.present
}
const listSQL="SELECT id,account_id,name,department_id,job_title,revision,CASE WHEN state='approved' AND expires_at<=now() THEN 'expired' ELSE state END AS state,created_at,updated_at,expires_at,requested_by,approved_by,registration_status FROM dice_invitations";
export async function listInvitations(c){
 if(!await invitationsAvailable(c))return {available:false,invitations:[]};
 return {available:true,invitations:(await c.query(listSQL+" ORDER BY CASE WHEN state IN ('pending','approved') THEN 0 ELSE 1 END,updated_at DESC,id LIMIT 200")).rows}
}
async function checkTarget(c,account,dep){
 if(await one(c,'SELECT 1 FROM users WHERE id=$1',[account]))throw fail(409,'Account already exists');
 if(dep!==null&&(typeof dep!=='string'||dep.length>80||!await one(c,'SELECT 1 FROM departments WHERE id=$1',[dep])))throw fail(400,'Invalid department')
}
export async function modifyInvitation(c,d,actor,check){
 if(!await invitationsAvailable(c))throw fail(503,'Invitation migration required');
 const action=d?.action;
 if(action==='request'){
  fields(d,['action','account_id','name','department_id','job_title']);
  if(!accountId(d.account_id)||!validString(d.name,80,true)||!validString(d.job_title,100))throw fail(400,'Invalid invitation fields');
  await checkTarget(c,d.account_id,d.department_id);
  if(await one(c,"SELECT 1 FROM dice_invitations WHERE account_id=$1 AND state IN ('pending','approved')",[d.account_id]))throw fail(409,'An active invitation already exists');
  if(Number((await one(c,"SELECT count(*) n FROM dice_invitations WHERE state IN ('pending','approved')")).n)>=1000)throw fail(409,'Invitation limit reached');
  const id=randomUUID();check();
  await c.query("INSERT INTO dice_invitations(id,account_id,name,department_id,job_title,state,requested_by) VALUES($1,$2,$3,$4,$5,'pending',$6)",[id,d.account_id,d.name.trim(),d.department_id,d.job_title.trim(),actor]);
  return {audit:{action:'invitation.request',target:id,details:{account_id:d.account_id}},result:await listInvitations(c)}
 }
 if(!['approve','rotate','reject','revoke'].includes(action))throw fail(400,'Invalid invitation action');
 fields(d,['action','id','revision']);
 if(!uuid(d.id)||!Number.isSafeInteger(d.revision)||d.revision<1)throw fail(400,'Invalid invitation fields');
 const old=await one(c,'SELECT * FROM dice_invitations WHERE id=$1 FOR UPDATE',[d.id]);
 if(!old||old.revision!==d.revision)throw fail(409,'Invitation changed. Refresh and try again.');
 if(action==='approve'&&old.state!=='pending'||action==='rotate'&&old.state!=='approved'||action==='reject'&&old.state!=='pending'||action==='revoke'&&!['pending','approved'].includes(old.state))throw fail(409,'Invitation action unavailable');
 let token=null;
 if(action==='approve'||action==='rotate'){
  await checkTarget(c,old.account_id,old.department_id);
  token=randomBytes(32).toString('hex');check();
  await c.query("UPDATE dice_invitations SET state='approved',approved_by=$1,token_hash=$2,expires_at=now()+interval '24 hours',revision=revision+1,updated_at=now() WHERE id=$3",[actor,digest(token),old.id]);
 }else{
  check();await c.query("UPDATE dice_invitations SET state=$1,token_hash=NULL,expires_at=NULL,revision=revision+1,updated_at=now() WHERE id=$2",[action==='reject'?'rejected':'revoked',old.id])
 }
 return {audit:{action:'invitation.'+action,target:old.id,details:{account_id:old.account_id}},result:{...await listInvitations(c),...(token?{issued:{id:old.id,token,expires_in_seconds:86400}}:{})}}
}
export async function redeemInvitation(pool,data,{lock,audit,notify,stage,activate}){
 fields(data,['token','password']);
 if(!tokenOk(data.token)||typeof data.password!=='string'||data.password.length<12||Buffer.byteLength(data.password,'utf8')>256)throw fail(400,'Invalid invitation or password');
 const tokenHash=digest(data.token);
 // The token is consumed in the same domain transaction that publishes the
 // account. SQLite is staged disabled until the PG transaction commits.
 let result=await withPgTransaction(pool,async c=>{
  await lock(c);
  if(!await invitationsAvailable(c))throw fail(503,'Invitation migration required');
  const invite=await one(c,"SELECT * FROM dice_invitations WHERE token_hash=$1 AND state='approved' AND expires_at>now() FOR UPDATE",[tokenHash]);
  if(!invite)throw fail(404,'Invitation is invalid or expired');
  const approver=await one(c,"SELECT 1 FROM employee_profiles WHERE user_id=$1 AND enabled=1 AND role IN ('super_admin','org_admin')",[invite.approved_by]);
  if(!approver)throw fail(409,'Invitation requires administrator review');
  await checkTarget(c,invite.account_id,invite.department_id);
  await c.query('INSERT INTO users(id,name) VALUES($1,$2)',[invite.account_id,invite.name]);
  await c.query("INSERT INTO employee_profiles(user_id,department_id,job_title,role,enabled) VALUES($1,$2,$3,'member',1)",[invite.account_id,invite.department_id,invite.job_title]);
  await c.query("UPDATE dice_invitations SET state='consumed',token_hash=NULL,expires_at=NULL,registration_status='review_required',consumed_at=now(),updated_at=now(),revision=revision+1 WHERE id=$1",[invite.id]);
  await audit(c,invite.account_id,'invitation.redeem',invite.id,{approved_by:invite.approved_by});
  await notify(c);
  // Stable invitation ID permits retry only of this invitation's own disabled
  // staged identity if the domain transaction was interrupted before commit.
  await stage({id:invite.account_id,name:invite.name,password:data.password},invite.id);
  return {id:invite.id,account_id:invite.account_id,registration_status:'review_required'}
 },{maxAttempts:1});
 try{
  await withPgTransaction(pool,async c=>{
   await lock(c);const p=await one(c,'SELECT role,enabled FROM employee_profiles WHERE user_id=$1',[result.account_id]);
   if(!p||p.role!=='member'||Number(p.enabled)!==1)throw fail(409,'Registration requires review');
   const inv=await one(c,"SELECT id FROM dice_invitations WHERE id=$1 AND state='consumed' AND account_id=$2 FOR UPDATE",[result.id,result.account_id]);
   if(!inv)throw fail(409,'Registration requires review');
   // Domain commit already succeeded. Local activation is idempotently
   // recognizable from its lifecycle audit, if this final status write fails.
   await activate(result.account_id,result.id);
   await c.query("UPDATE dice_invitations SET registration_status='ready',updated_at=now() WHERE id=$1",[result.id]);
  },{maxAttempts:1});
  result.registration_status='ready';
 }catch{}
 return {account_id:result.account_id,registration_status:result.registration_status}
}
