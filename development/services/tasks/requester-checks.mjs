// Independent execution and requester review. No inferred technical approval.
import {taskHistory} from './level1-history.mjs';
export async function createRequesterCheck(c,{assignment,row,actor,checkDue,assigneeName,links},{deadlineEvent,event,captureSourceFiles}){
 const {rows:[check]}=await c.query("INSERT INTO dice_tasks.items(category_id,owner_id,created_by,title,kind,visibility,counterparty,due_at) VALUES($1,$2,$2,$3,'followup','private',$4,$5) RETURNING *",[row.category_id,actor,row.title,assigneeName.slice(0,100),checkDue]);
 await c.query('INSERT INTO dice_tasks.requester_checks(assignment_id,check_item_id) VALUES($1,$2)',[assignment.id,check.id]);
 await deadlineEvent(c,check.id,actor,'check',checkDue);
 for(const link of links){
  await c.query('INSERT INTO dice_tasks.message_links(item_id,room_id,message_id,edit_revision,linked_by) VALUES($1,$2,$3,$4,$5)',[check.id,link.roomId,link.messageId,link.revision||null,actor]);
  await captureSourceFiles(c,check.id,actor,link)
 }
 await event(c,check,actor,'requester_check_created',{assignment_id:assignment.id,action_item_id:row.id,...taskHistory({after:check})});
 return check.id
}
export async function requesterCheckLink(c,itemId){
 const {rows:[r]}=await c.query('SELECT a.id AS assignment_id,a.item_id AS action_item_id,a.requester_id,a.assignee_id,a.state,a.revision AS assignment_revision,a.requested_due,a.committed_due,a.proposed_due,a.proposal_note,i.status AS action_status,u.name AS assignee_name FROM dice_tasks.requester_checks x JOIN dice_tasks.assignments a ON a.id=x.assignment_id JOIN dice_tasks.items i ON i.id=a.item_id JOIN public.users u ON u.id=a.assignee_id WHERE x.check_item_id=$1',[itemId]);
 return r||null
}
