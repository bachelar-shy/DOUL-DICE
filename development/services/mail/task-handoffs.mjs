import {withPgTransaction} from '../postgres-workspace.mjs';
import {mailHandoffStoreReady} from './handoff-readiness.mjs';
import {taskSources} from '../tasks/native-view.mjs';
import {bad,conflict,fail,missing,object,uuid,rev,str,hash} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export function createMailTaskHandoffs(pool,{nativeTasks,mailLinks,assertProjectAccess}={}){
 if(typeof nativeTasks?.createReviewedTask!=='function'||typeof mailLinks?.assertLinkedSource!=='function'||typeof assertProjectAccess!=='function')throw TypeError('Approved common transaction adapters required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const storeReady=c=>mailHandoffStoreReady(c,'dice_mail.task_handoffs');
 async function ready(c){if(!await storeReady(c))throw fail(503,'Mail Task handoff unavailable')}
 async function create(actor,messageId,projectId,raw,operationId){
  const m=uuid(messageId),p=uuid(projectId),op=uuid(operationId),d=object(raw);
  if(d.confirm!==true||d.acknowledgeExisting!==true||!['action','followup'].includes(d.task_type))throw bad();
  const sourceVersion=rev(d.source_version),relationRevision=rev(d.relation_revision),projectRevision=rev(d.project_revision),category=uuid(d.category);
  if(d.task_type==='followup'&&!d.actor?.trim())throw bad();
  const data={create_request_id:op,title:str(d.title,300),category,task_type:d.task_type,visibility:'private',preset:'custom',custom:str(d.due,40),actor:str(d.actor??'',100,0)};
  const fingerprint=hash([m,p,sourceVersion,relationRevision,projectRevision,data]);let pinned;
  return nativeTasks.createReviewedTask(actor,data,undefined,{
   async before(c,n){
    await ready(c);const project=await assertProjectAccess(c,p,actor,{write:true});
    const cat=await one(c,'SELECT project_id FROM dice_tasks.categories WHERE id=$1 AND enabled',[category]);
    if(Number(project.revision)!==projectRevision||!cat||cat.project_id!==p||n.categoryId!==category||n.visibility!=='private'||n.assigned)throw conflict();
    const link=await mailLinks.assertLinkedSource(c,actor,m,p,sourceVersion,{write:true});if(link.revision!==relationRevision)throw conflict();
    const prior=await one(c,'SELECT * FROM dice_mail.task_handoffs WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(prior&&prior.fingerprint!==fingerprint)throw conflict();
    pinned={link,prior};
   },
   async after(c,result){
    if(!pinned)throw conflict();
    if(result.replayed){if(!pinned.prior||pinned.prior.task_id!==result.created_task_id)throw conflict();return}
    if(pinned.prior)throw conflict();
    await c.query('INSERT INTO dice_mail.task_handoffs(actor_id,operation_id,project_id,project_revision,link_id,relation_revision,message_id,source_version,task_id,fingerprint) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[actor,op,p,projectRevision,pinned.link.id,relationRevision,m,sourceVersion,result.created_task_id,fingerprint])
   }
  })
 }
 async function get(actor,taskId){return tx(async c=>{
  await ready(c);await assertProjectAccess(c,null,actor);const r=await one(c,'SELECT h.* FROM dice_mail.task_handoffs h JOIN dice_tasks.items i ON i.id=h.task_id JOIN dice_tasks.categories cat ON cat.id=i.category_id WHERE h.task_id=$1 AND h.actor_id=$2 AND i.owner_id=$2 AND i.deleted_at IS NULL AND cat.project_id=h.project_id',[uuid(taskId),actor]);if(!r)throw missing();
  await assertProjectAccess(c,r.project_id,actor);
  if((await taskSources(c,r.task_id,actor)).restricted)throw missing();
  const link=await mailLinks.assertLinkedSource(c,actor,r.message_id,r.project_id,Number(r.source_version));if(link.id!==r.link_id)throw missing();
  return {taskId:r.task_id,projectId:r.project_id,source:{module:'mail',object_id:r.message_id,revision:Number(r.source_version)},relationRevision:Number(r.relation_revision)}
 })}
 return Object.freeze({ready:()=>storeReady(pool),create,get})
}
export async function mailTaskHandoffRoute(service,{actor,method,url,body,idempotencyKey}){
 const create=url.pathname.match(/^\/api\/phase2\/v1\/mail\/messages\/([^/]+)\/projects\/([^/]+)\/tasks$/);
 if(create&&method==='POST')return service.create(actor,create[1],create[2],await body(),idempotencyKey);
 const get=url.pathname.match(/^\/api\/phase2\/v1\/mail\/task-handoffs\/([^/]+)$/);
 if(get&&method==='GET')return service.get(actor,get[1]);
 throw missing()
}
