import {withPgTransaction} from '../postgres-workspace.mjs';
import {conflict,denied,fail} from './validation.mjs';

export const INTERNAL_OFFICE_SCOPE='DICE-UAT-20270102-Office-Simulation';
export const INTERNAL_OFFICE_AUTHORITY='dice-uat-office-simulation-v1';
export const INTERNAL_OFFICE_ACCOUNTS=Object.freeze([
 Object.freeze({id:'qa-01',address:'qa-01@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'qa-02',address:'qa-02@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'qa-03',address:'qa-03@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'qa-04',address:'qa-04@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'qa-05',address:'qa-05@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'qa-06',address:'qa-06@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'dice-uat-07',address:'dice-uat-07@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'dice-uat-08',address:'dice-uat-08@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'dice-uat-09',address:'dice-uat-09@office-simulation.dice-uat.invalid'}),
 Object.freeze({id:'dice-uat-10',address:'dice-uat-10@office-simulation.dice-uat.invalid'})
]);
const ACCOUNT_BY_ADDRESS=new Map(INTERNAL_OFFICE_ACCOUNTS.map(x=>[x.address,x]));

export function internalOfficeTestEnabled(env=process.env){
 const mode=env.DICE_MODE,profile=env.DICE_SERVER_PROFILE,flag=env.DICE_MAIL_INTERNAL_UAT;
 if(flag===undefined||flag==='off')return false;
 if(mode==='pilot'&&profile==='dedicated-synthetic-uat'&&flag==='office-simulation-v1')return true;
 throw new Error('Internal Mail requires the exact dedicated synthetic UAT server profile and explicit feature flag');
}

export function resolveInternalOfficeRecipient(address){
 if(typeof address!=='string')return null;
 return ACCOUNT_BY_ADDRESS.get(address.trim().toLowerCase())??null;
}

export function createInternalOfficeFixtureProvisioner(pool,{enabled=false}={}){
 if(!pool||typeof pool.query!=='function'||typeof pool.connect!=='function')throw TypeError('Provisioner requires a PostgreSQL pool');
 if(typeof enabled!=='boolean')throw TypeError('Provisioner gate must be boolean');
 return {enabled,async provision(){
  if(!enabled)throw fail(503,'Internal Mail fixture provisioning is disabled');
  return withPgTransaction(pool,async c=>{
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['dice-mail-internal-office-provision-v1']);
   for(const person of INTERNAL_OFFICE_ACCOUNTS){
    if(!(await c.query('SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[person.id])).rows.length)throw denied();
   }
   const result=[];
   for(const person of INTERNAL_OFFICE_ACCOUNTS){
    const remote='office-simulation-v1:'+person.id;
    const existing=(await c.query("SELECT id,owner_id,address,state FROM dice_mail.mailboxes WHERE provider='fixture' AND authority=$1 AND remote_mailbox_id=$2",[INTERNAL_OFFICE_AUTHORITY,remote])).rows[0];
    if(existing){
     if(existing.owner_id!==person.id||existing.address!==person.address||existing.state!=='active')throw conflict();
     const sender=(await c.query('SELECT id,verified,enabled FROM dice_mail.sender_identities WHERE mailbox_id=$1 AND address=$2',[existing.id,person.address])).rows[0];
     if(!sender||sender.verified!==true||sender.enabled!==true)throw conflict();
     result.push({id:person.id,mailboxId:existing.id,address:person.address,existing:true});continue;
    }
    if((await c.query('SELECT 1 FROM dice_mail.mailboxes WHERE lower(address)=lower($1) LIMIT 1',[person.address])).rows.length)throw conflict();
    const {rows:[mailbox]}=await c.query("INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address) VALUES($1,'fixture',$2,$3,$4) RETURNING id",[person.id,INTERNAL_OFFICE_AUTHORITY,remote,person.address]);
    const {rows:[sender]}=await c.query('INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified,enabled) VALUES($1,$2,true,true) RETURNING id',[mailbox.id,person.address]);
    result.push({id:person.id,mailboxId:mailbox.id,senderIdentityId:sender.id,address:person.address,existing:false});
   }
   return {scope:INTERNAL_OFFICE_SCOPE,mailboxes:result};
  },{isolation:'SERIALIZABLE'});
 }}
}
