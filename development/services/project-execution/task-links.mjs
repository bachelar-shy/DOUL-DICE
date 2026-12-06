// Typed WBS-to-Task association. Existing Tasks remain the only authority.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV3,uuid,ver,reason,exact,digest,invalidate,page,missing,conflict,bad,actorId} from './v3-common.mjs';
const tables=['dice_mail.task_handoffs','dice_project_decision.task_handoffs'];
async function sourceGuard(c){
 // Deliberately conservative until native Mail/Decision/Messenger ACL adapters
 // are integrated: source-derived Tasks cannot be linked or disclosed here.
 // Fixed schema identifiers only; no user-controlled SQL identifiers.
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_mail.task_handoffs') IS NOT NULL AS mail,to_regclass('dice_project_decision.task_handoffs') IS NOT NULL AS decision");
 let where=" AND NOT EXISTS(SELECT 1 FROM dice_tasks.message_links ml WHERE ml.item_id=i.id) AND NOT EXISTS(SELECT 1 FROM dice_tasks.requester_checks rc WHERE rc.check_item_id=i.id)";
 for(const [enabled,table] of [[r.mail,tables[0]],[r.decision,tables[1]]])if(enabled)where+=" AND NOT EXISTS(SELECT 1 FROM "+table+" src WHERE src.task_id=i.id)";
 return where
}
const nativeJoin=' JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id';
const linkCols='l.id,l.project_id,l.node_id,l.task_id,l.node_revision,l.task_revision,l.revision,l.active';
const dto=r=>({id:r.id,project_id:r.project_id,node_id:r.node_id,task_id:r.task_id,node_revision:ver(Number(r.node_revision)),task_revision:ver(Number(r.task_revision)),revision:ver(Number(r.revision)),active:r.active});
async function node(c,project,id){
 const {rows:[r]}=await c.query('SELECT id,revision FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=$2',[project,id]);if(!r)throw missing();return r
}
async function participantTask(c,actor,project,id){
 const guard=await sourceGuard(c);
 const {rows:[r]}=await c.query('SELECT i.id,i.owner_id,i.visibility,i.revision,a.requester_id FROM dice_tasks.items i'+nativeJoin+' WHERE i.id=$1 AND cat.project_id=$2 AND i.deleted_at IS NULL AND (i.owner_id=$3 OR a.requester_id=$3)'+guard+' FOR SHARE OF i',[id,project,actor]);
 if(!r)throw missing();return r
}
async function mutate(c,actor,project,nodeId,taskId,d,op){
 const p=await accessV3(c,actor,project,true),n=await node(c,p.id,nodeId),t=await participantTask(c,actor,p.id,taskId);
 const fp=digest({project:p.id,nodeId,taskId,d});
 const {rows:[receipt]}=await c.query('SELECT project_id,request_hash,after_state FROM dice_project_execution.node_task_link_events WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(receipt){if(receipt.project_id!==p.id||receipt.request_hash!==fp)throw conflict();return receipt.after_state}
 if(ver(Number(n.revision))!==d.node_revision||ver(Number(t.revision))!==d.task_revision)throw conflict();
 const {rows:[old]}=await c.query('SELECT '+linkCols+' FROM dice_project_execution.node_task_links l WHERE project_id=$1 AND node_id=$2 AND task_id=$3 FOR UPDATE',[p.id,nodeId,taskId]);
 const before=old?dto(old):null;
 if((before?.revision??0)!==d.expected_revision||(!before&&!d.active)||(before&&before.active===d.active&&(!d.active||(before.node_revision===d.node_revision&&before.task_revision===d.task_revision))))throw conflict();
 let id;
 if(!before){
  ({rows:[{id}]}=await c.query('INSERT INTO dice_project_execution.node_task_links(project_id,node_id,task_id,node_revision,task_revision,active,changed_by) VALUES($1,$2,$3,$4,$5,true,$6) RETURNING id',[p.id,nodeId,taskId,d.node_revision,d.task_revision,actor]))
 }else{
  id=before.id;await c.query('UPDATE dice_project_execution.node_task_links SET node_revision=$3,task_revision=$4,active=$5,revision=revision+1,changed_by=$6,changed_at=clock_timestamp() WHERE project_id=$1 AND id=$2',[p.id,id,d.node_revision,d.task_revision,d.active,actor])
 }
 const {rows:[r]}=await c.query('SELECT '+linkCols+' FROM dice_project_execution.node_task_links l WHERE project_id=$1 AND id=$2',[p.id,id]),after=dto(r);
 await c.query('INSERT INTO dice_project_execution.node_task_link_events(project_id,link_id,revision,actor_id,operation_id,request_hash,before_state,after_state,reason) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)',[p.id,id,after.revision,actor,op,fp,before?JSON.stringify(before):null,JSON.stringify(after),d.reason]);
 await invalidate(c,p.id,t.visibility==='project'?null:[t.owner_id,t.requester_id].filter(Boolean));return after
}
async function list(c,actor,project,nodeId,opts){
 const p=await accessV3(c,actor,project);await node(c,p.id,nodeId);const {limit,after}=page(opts);const guard=await sourceGuard(c);
 // Native source visibility and current category checked BEFORE limit/paging.
 const {rows}=await c.query('SELECT '+linkCols+',i.revision AS current_task_revision,i.title,i.status,i.due_at,i.owner_id,a.requester_id,n.revision AS current_node_revision FROM dice_project_execution.node_task_links l JOIN dice_project_execution.plan_nodes n ON n.project_id=l.project_id AND n.id=l.node_id JOIN dice_tasks.items i ON i.id=l.task_id'+nativeJoin+' WHERE l.project_id=$1 AND l.node_id=$2 AND l.active AND cat.project_id=l.project_id AND i.deleted_at IS NULL AND (i.owner_id=$3 OR a.requester_id=$3 OR i.visibility=\'project\') AND ($4::uuid IS NULL OR l.id>$4)'+guard+' ORDER BY l.id LIMIT $5',[p.id,nodeId,actor,after,limit+1]);
 const items=rows.slice(0,limit).map(r=>({...dto(r),current_task_revision:ver(Number(r.current_task_revision)),current_node_revision:ver(Number(r.current_node_revision)),source_changed:Number(r.task_revision)!==Number(r.current_task_revision)||Number(r.node_revision)!==Number(r.current_node_revision),task:{module:'tasks',object_id:r.task_id,project_id:p.id,revision:ver(Number(r.current_task_revision)),title:r.title,status:r.status,due:new Date(r.due_at).toISOString(),summary_only:r.owner_id!==actor&&r.requester_id!==actor}}));
 return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
}
export function createExecutionTaskLinks(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  list:(actor,project,nodeId,opts)=>tx(c=>list(c,actor,project,uuid(nodeId),opts)),
  change:async(actor,project,nodeId,taskId,raw,operation)=>{
   const d=exact(raw,['active','expected_revision','node_revision','task_revision','reason']);if(typeof d.active!=='boolean')throw bad();
   const input={active:d.active,expected_revision:ver(d.expected_revision,0),node_revision:ver(d.node_revision),task_revision:ver(d.task_revision),reason:reason(d.reason)};
   try{return await tx(c=>mutate(c,actor,project,uuid(nodeId),uuid(taskId),input,uuid(operation)))}catch(e){if(e.code==='23505')throw conflict();throw e}
  }
 })
}
export async function executionTaskLinkRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/plan-nodes\/([^/]+)\/tasks(?:\/([^/]+))?$/);if(!m)throw missing();
 if(method==='GET'&&!m[3]){
  const l=url.searchParams.get('limit');if(l!==null&&!/^[1-9][0-9]?$/.test(l))throw bad();
  return service.list(actor,m[1],m[2],{limit:l===null?20:Number(l),after:url.searchParams.get('after')})
 }
 if(method==='POST'&&m[3])return service.change(actor,m[1],m[2],m[3],await body(),operationId);
 throw missing()
}
