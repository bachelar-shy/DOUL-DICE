import {createHash,randomUUID} from 'node:crypto';
import {SignJWT} from 'jose';
const deny=()=>Object.assign(Error('Task delegation unavailable'),{status:403});
const scopes=new Set(['view','detail','replies','recurrence_preview','create','create_reconcile','edit_task','delete_prepare','delete_task','classify','recheck','done','extend','hold','resume','reopen','priority_set','plan_set','subtask_add','subtask_check','subtask_delete','reply_add','favorite_project','confirm','template_save','template_remove','filter_save','filter_remove','recurrence_create','recurrence_rule_save','recurrence_rule_state','assignment_accept','assignment_propose','assignment_decide']);
const text=(v,n=512)=>typeof v==='string'&&v.length>0&&v.length<=n;
const hash=b=>createHash('sha256').update(b).digest('hex');
// A service credential signs an exact user-scoped request, not a shared admin token.
// resolveSession must reauthorize a server-side DICE OIDC session and current
// linked Task account; never implement it using an ID supplied by the browser.
export function createTaskDelegationIssuer({privateKey,keyId,issuer,audience,resolveSession,clock=Date.now}={}){
 if(!privateKey||!text(keyId,128)||!text(issuer)||!text(audience)||typeof resolveSession!=='function')throw Error('Delegation configuration required');
 return Object.freeze({async sign({session,operation,body}={}){
  if(!scopes.has(operation)||!Buffer.isBuffer(body)||body.length>65536)throw deny();
  const proof=await resolveSession(session,{requireTask:true});
  if(!proof||!text(proof.issuer)||!text(proof.subject)||!text(proof.diceId,40)||!text(proof.taskId)||!Number.isSafeInteger(proof.linkRevision)||proof.linkRevision<1)throw deny();
  const now=Math.floor(clock()/1000);
  return new SignJWT({scope:operation,body_sha256:hash(body),oidc_iss:proof.issuer,oidc_sub:proof.subject,task_id:proof.taskId,link_revision:proof.linkRevision})
   .setProtectedHeader({alg:'RS256',typ:'dice-task-delegation+jwt',kid:keyId}).setIssuer(issuer).setAudience(audience).setSubject(proof.diceId).setIssuedAt(now).setNotBefore(now-1).setExpirationTime(now+20).setJti(randomUUID()).sign(privateKey);
 }});
}
