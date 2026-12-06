// Read-only projection; never create a Calendar event or duplicate a Task.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {taskSources} from '../tasks/native-view.mjs';
import {bad,fail,uuid,range} from './validation.mjs';
export function createTaskMilestoneProjection(pool,{assertProjectAccess}={}){
 if(typeof assertProjectAccess!=='function')throw new TypeError('Common Project Contract adapter required');
 return async(actor,query)=>withPgTransaction(pool,async c=>{
  await assertProjectAccess(c,null,actor,{write:false});
  const [start,end,zone]=range(query),hasProjectFilter=Object.hasOwn(query,'projectId'),p=query.projectId==null?null:uuid(query.projectId);
  if(p)await assertProjectAccess(c,p,actor,{write:false});
  const {rows}=await c.query(`SELECT i.id,i.title,i.revision,i.owner_id,i.due_at,cat.project_id,
    a.requester_id,a.revision AS assignment_revision,a.state,a.requested_due,a.committed_due,a.proposed_due,
    EXISTS(SELECT 1 FROM dice_tasks.requester_checks x WHERE x.check_item_id=i.id) AS requester_check
    FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id
    LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id
    WHERE i.deleted_at IS NULL AND i.status<>'done'
    AND (NOT $6::boolean OR cat.project_id IS NOT DISTINCT FROM $2::uuid)
    AND (cat.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1))
    AND (i.owner_id=$1 OR a.requester_id=$1 OR i.visibility='project')
    AND (i.due_at>=($3::date::timestamp AT TIME ZONE $5) AND i.due_at<($4::date::timestamp AT TIME ZONE $5)
      OR ((i.owner_id=$1 OR a.requester_id=$1) AND EXISTS(SELECT 1 FROM unnest(ARRAY[a.requested_due,a.committed_due,a.proposed_due]) AS t(due)
      WHERE due>=($3::date::timestamp AT TIME ZONE $5) AND due<($4::date::timestamp AT TIME ZONE $5))))
    ORDER BY i.id LIMIT 501`,[actor,p,start,end,zone,hasProjectFilter]);
  if(rows.length>500)throw fail(422,'Narrow task milestone range');
  const bounds=(await c.query('SELECT ($1::date::timestamp AT TIME ZONE $3) AS start,($2::date::timestamp AT TIME ZONE $3) AS end',[start,end,zone])).rows[0];
  const items=[];
  for(const r of rows){
   if((await taskSources(c,r.id,actor)).restricted)continue;
   const participant=r.owner_id===actor||r.requester_id===actor;
   const values=[[r.requester_check?'check':'execution',r.due_at]];
   if(participant&&['pending','accepted','proposed'].includes(r.state)){
    values.push(['requested',r.requested_due],['committed',r.committed_due]);
    if(r.state==='proposed')values.push(['proposed',r.proposed_due])
   }
   for(const [kind,due] of values)if(due&&due>=bounds.start&&due<bounds.end)items.push({
    id:'task:'+r.id+':'+kind,taskId:r.id,projectId:r.project_id,taskRevision:Number(r.revision),
    milestoneKind:kind,assignmentRevision:kind==='execution'||kind==='check'||!participant?null:Number(r.assignment_revision),
    title:r.title,dueAt:due.toISOString(),readOnly:true,summaryOnly:!participant
   })
  }
  items.sort((a,b)=>a.dueAt.localeCompare(b.dueAt)||a.id.localeCompare(b.id));return {milestones:items}
 },{isolation:'SERIALIZABLE'})
}

// Explicit unassigned filter is distinct from omission (all authorized Tasks).
export async function taskMilestoneRoute(projection,{actor,method,url}){
 if(method!=='GET'||url.pathname!=='/api/phase2/v1/calendar/task-milestones')throw fail(404,'Not found');
 const q={startDate:url.searchParams.get('startDate'),endDateExclusive:url.searchParams.get('endDateExclusive'),zone:url.searchParams.get('zone')};
 if(url.searchParams.has('projectId'))q.projectId=url.searchParams.get('projectId')==='unassigned'?null:url.searchParams.get('projectId');
 return projection(actor,q)
}
