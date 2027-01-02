import {createHash} from 'node:crypto';
import {authorizeTaskSource} from '../postgres-messages.mjs';
import {loadPersonalOrder} from './personal-order.mjs';
import {loadTaskPreferences} from './task-preferences.mjs';
import {visibleRules} from './recurrence-rules.mjs';
import {parseViewQuery,filterViewRows} from './view-query.mjs';
import {requesterCheckLink} from './requester-checks.mjs';
import {ownTaskBadgeCounts} from './badge-counts.mjs';
const iso=v=>v==null?null:new Date(v).toISOString();
const local=v=>v==null?null:new Date(+new Date(v)+7*3600000).toISOString().slice(0,19)+'+07:00';
const safePage=v=>Math.min(100000,Math.max(1,Number.isSafeInteger(Number(v))?Number(v):1));
const hiddenTitle='Source access unavailable';
export async function taskSources(c,itemId,actor){
 const {rows}=await c.query('SELECT room_id,message_id,edit_revision FROM dice_tasks.message_links WHERE item_id=$1 ORDER BY linked_at,message_id',[itemId]);const sources=[];let restricted=false;
 for(const l of rows){try{const current=await authorizeTaskSource(c,l.room_id,actor,l.message_id);sources.push({roomId:l.room_id,messageId:l.message_id,revision:Number(l.edit_revision??0),current_revision:current})}catch(e){if(![403,404,409].includes(e.status))throw e;restricted=true}}
 return {sources:restricted?[]:sources,restricted,linked:rows.length>0}
}
export function maskTask(row){
 return {...row,title:hiddenTitle,description:'',actor:'',counterparty:'',source_restricted:true};
}
const projection="SELECT i.*,i.planned_on::text AS planned_on,cat.name AS category_name,cat.project_id,proj.archived_at AS project_archived_at,u.name AS owner_name,a.requester_id,rc.check_item_id AS requester_check_id,oc.assignment_id AS tracked_assignment_id,EXISTS(SELECT 1 FROM dice_tasks.message_links ml WHERE ml.item_id=i.id) AS has_source,a.id AS assignment_id,a.assignee_id,a.state AS assignment_state,a.requested_due AS assignment_requested,a.committed_due AS assignment_committed,a.proposed_due AS assignment_proposed,a.proposal_note,a.revision AS assignment_revision,rq.name AS requester_name,asgn.name AS assignee_name FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.projects proj ON proj.id=cat.project_id JOIN public.users u ON u.id=i.owner_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id LEFT JOIN public.users rq ON rq.id=a.requester_id LEFT JOIN public.users asgn ON asgn.id=a.assignee_id LEFT JOIN dice_tasks.requester_checks rc ON rc.assignment_id=a.id LEFT JOIN dice_tasks.requester_checks oc ON oc.check_item_id=i.id ";
const visibility="(cat.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1)) AND (i.owner_id=$1 OR a.requester_id=$1 OR i.visibility='project')";
const ownedActive="i.deleted_at IS NULL AND i.status<>'done' AND i.owner_id=$1";
export async function ownedActiveOrderRows(c,actor){
 const {rows}=await c.query(projection+' WHERE '+visibility+' AND '+ownedActive+' ORDER BY i.id LIMIT 5001',[actor]);
 return rows;
}
async function page(c,actor,where,pageNum,size,order){
 const count=await c.query('SELECT count(*)::int AS n FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id WHERE '+visibility+' AND '+where,[actor]);
 const total=count.rows[0].n,pages=Math.max(1,Math.ceil(total/size)),p=Math.min(safePage(pageNum),pages);
 const {rows}=await c.query(projection+' WHERE '+visibility+' AND '+where+' ORDER BY '+order+' LIMIT $2 OFFSET $3',[actor,size,(p-1)*size]);
 return {page:p,pages,total,rows}
}
export async function nativeView(c,actor,me,now,query,dto,order){
 const {rows:cats}=await c.query('SELECT cat.id,cat.name,cat.project_id FROM dice_tasks.categories cat LEFT JOIN dice_tasks.projects p ON p.id=cat.project_id WHERE cat.enabled AND (cat.project_id IS NULL OR (p.archived_at IS NULL AND EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=p.id AND m.user_id=$1))) ORDER BY cat.name,cat.id',[actor]);
 const presentation=query.get('order_view');
 const filter=parseViewQuery(query,order);
 if(presentation!==null&&(filter?.sort!=='custom'||order!==undefined))throw Object.assign(Error('Invalid task order'),{status:400});
 const personal=presentation===null?null:await loadPersonalOrder(c,actor,presentation);
 if(personal)filter.order=personal.order;
 async function loadPage(scope,where,pageNum,size,order){
  const selected=filter&&(filter.scope===scope||scope==='active'&&!['completed','deleted','linked'].includes(filter.scope));
  if(!selected)return page(c,actor,where,pageNum,size,order);
  if(scope==='active'&&filter.scope==='all'&&filter.kind==='all'&&filter.sort==='custom'){
   const rows=await ownedActiveOrderRows(c,actor);
   return filterViewRows(rows,{filter,actor,now,authorize:id=>taskSources(c,id,actor),scope,size,pageNum});
  }
  const params=[actor],conds=[visibility,where];
  if(['all','today','upcoming','calendar','assigned-to'].includes(filter.scope))conds.push('i.owner_id=$1');
  if(filter.scope.startsWith('project:')){params.push(filter.scope.slice(8));conds.push('i.category_id=$'+params.length+'::uuid')}
  if(filter.scope==='assigned-to')conds.push('a.id IS NOT NULL');
  if(filter.scope==='assigned-by')conds.push('((a.requester_id=$1 AND rc.check_item_id IS NULL) OR (i.owner_id=$1 AND oc.assignment_id IS NOT NULL))');
  if(filter.kind!=='all'){params.push(filter.kind);conds.push('i.kind=$'+params.length)}
  const {rows}=await c.query(projection+' WHERE '+conds.join(' AND ')+' ORDER BY i.id LIMIT 5001',params);
  return filterViewRows(rows,{filter,actor,now,authorize:id=>taskSources(c,id,actor),scope,size,pageNum});
 }
 const active=await loadPage('active',"i.deleted_at IS NULL AND i.status<>'done'",query.get('active_page'),100,'i.due_at,i.id');
 const archive=await loadPage('completed',"i.deleted_at IS NULL AND i.status='done' AND (i.owner_id=$1 OR a.requester_id=$1)",query.get('page'),20,'i.completed_at DESC,i.id');
 const deleted=await loadPage('deleted',"i.deleted_at IS NOT NULL AND i.owner_id=$1",query.get('deleted_page'),20,'i.deleted_at DESC,i.id');
 const assignments={},source_sets={},source_cards={};
 async function mapRows(rows){
  const out=[];
  const participant=rows.filter(r=>r.owner_id===actor||r.requester_id===actor).map(r=>r.id);
  const {rows:subs}=await c.query('SELECT id,item_id,title,position,done FROM dice_tasks.subtasks WHERE item_id=ANY($1::uuid[]) AND deleted_at IS NULL ORDER BY position',[participant]);
  const {rows:dates}=await c.query("SELECT DISTINCT ON(item_id,kind) item_id,kind,due_at FROM dice_tasks.deadline_events WHERE item_id=ANY($1::uuid[]) AND kind IN ('requested','committed') ORDER BY item_id,kind,id DESC",[participant]);
  for(const r of rows){
   if(r.owner_id!==actor&&r.requester_id!==actor){out.push({id:r.id,category:r.category_id,category_name:r.category_name,project_id:r.project_id,user:r.owner_id,user_name:r.owner_name,title:r.title,status:r.status,display_status:r.status,task_type:r.kind,due:local(r.due_at),summary_only:true});continue}
   const source=await taskSources(c,r.id,actor);
   let row={...dto(r,now),due:local(r.due_at),delete_reason:r.delete_reason,subtasks:subs.filter(s=>s.item_id===r.id),requested_due:local(dates.find(d=>d.item_id===r.id&&d.kind==='requested')?.due_at),promise_due:local(dates.find(d=>d.item_id===r.id&&d.kind==='committed')?.due_at),source_linked:source.linked,assigned_by:r.assignment_id?r.requester_id:null,assigned_by_name:r.requester_name,linked_action_id:r.assignment_id&&r.requester_id===actor&&!r.requester_check_id?r.id:null,requester_check:!!r.tracked_assignment_id};
   if(source.restricted)row={...maskTask(row),subtasks:[],delete_reason:null};
   if(r.assignment_id)assignments[r.id]={id:r.assignment_id,action_id:r.id,requester:r.requester_id,requester_name:r.requester_name,assignee:r.assignee_id,assignee_name:r.assignee_name,state:r.assignment_state,requested_due:local(r.assignment_requested),committed_due:local(r.assignment_committed),proposed_due:local(r.assignment_proposed),proposal_note:source.restricted?null:r.proposal_note,revision:Number(r.assignment_revision),action_status:r.status};
   if(r.tracked_assignment_id){
    const tracked=await requesterCheckLink(c,r.id);
    if(tracked&&tracked.requester_id===actor){
     row.linked_action_id=tracked.action_item_id;row.requested_due=local(tracked.requested_due);row.promise_due=local(tracked.committed_due);
     assignments[r.id]={id:tracked.assignment_id,action_id:tracked.action_item_id,requester:actor,requester_name:me.name,assignee:tracked.assignee_id,assignee_name:tracked.assignee_name,state:tracked.state,requested_due:local(tracked.requested_due),committed_due:local(tracked.committed_due),proposed_due:local(tracked.proposed_due),proposal_note:source.restricted?null:tracked.proposal_note,revision:Number(tracked.assignment_revision),action_status:tracked.action_status}
    }
   }
   if(source.sources.length&&!r.deleted_at&&!(r.requester_id===actor&&r.requester_check_id)){source_sets[r.id]=source.sources;source_cards[r.id]=row}
   out.push(row)
  }
  return out
 }
 active.rows=await mapRows(active.rows);archive.rows=await mapRows(archive.rows);deleted.rows=await mapRows(deleted.rows);
 // Source cards remain available independently from the current list page.
 const sourceRoom=query.get('source_room')||'',linked=query.get('linked_id')||'';
 let sourceCardsMore=false;
 if(sourceRoom.length>200||linked.length>36)throw Object.assign(Error('Invalid task filter'),{status:400});
 if(sourceRoom){
  const {rows}=await c.query(projection+' WHERE '+visibility+" AND (i.owner_id=$1 OR a.requester_id=$1) AND i.deleted_at IS NULL AND EXISTS(SELECT 1 FROM dice_tasks.message_links ml WHERE ml.item_id=i.id AND ml.room_id=$2) ORDER BY i.updated_at DESC,i.id LIMIT 101",[actor,sourceRoom]);
  sourceCardsMore=rows.length>100;await mapRows(rows.slice(0,100))
 }
 if(linked&&/^[0-9a-f-]{36}$/i.test(linked)){
  const {rows}=await c.query(projection+' WHERE '+visibility+" AND (i.owner_id=$1 OR a.requester_id=$1) AND i.deleted_at IS NULL AND i.id::text=$2",[actor,linked]);
  await mapRows(rows)
 }

 const prefs=await loadTaskPreferences(c,actor,cats.map(x=>x.id));
 const candidates=me.role==='super_admin'?(await c.query('SELECT u.id,u.name FROM public.users u JOIN public.employee_profiles e ON e.user_id=u.id WHERE e.enabled=1 AND u.id<>$1 ORDER BY u.name,u.id LIMIT 201',[actor])).rows:[];
 const result={native:true,badge_counts:await ownTaskBadgeCounts(c,actor,now),server_filtered:!!filter,source_cards_more:sourceCardsMore,calendar_counts:active.calendar_counts||{},me,now:local(now),categories:cats.map(x=>({...x,kind:x.project_id?'project':'general'})),project_categories:cats.filter(x=>x.project_id),tasks:active.rows,project_tasks:active.rows.filter(x=>x.project_id),active_page:{page:active.page,pages:active.pages,total:active.total,...(presentation!==null?{order_revision:personal?.revision??null}:{}),...('custom_order'in active?{custom_order:active.custom_order}:{})},archive,deleted_history:deleted,assignments,source_sets,source_cards,assignment_candidates:candidates,...prefs,recurrence_rules:await visibleRules(c,actor,cats.map(x=>x.id))};
 const snapshot={...result};delete snapshot.now;
 result.task_revision=createHash('sha256').update(JSON.stringify(snapshot)).digest('hex');return result
}
