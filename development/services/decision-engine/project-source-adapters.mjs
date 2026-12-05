// Read-only native source adapter. The existing native access semantics are
// required even when the requesting user is a project member.
import {authorizeTaskSource} from '../postgres-messages.mjs';
import {taskSources} from '../tasks/native-view.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const missing=()=>fail(404,'Decision source unavailable');
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export function createProjectSourceLoader({assertProjectAccess,calendar=null,mail=null}={}){
 if(typeof assertProjectAccess!=='function')throw new TypeError('Project contract required');
 return async(c,actor,ref)=>{
  await assertProjectAccess(c,null,actor,{write:false});
  let row;
  if(ref.module==='messenger'){
   const base=await one(c,'SELECT room_id FROM public.messages WHERE id=$1',[ref.object_id]);if(!base)throw missing();
   const revision=await authorizeTaskSource(c,base.room_id,actor,ref.object_id,{expectedRevision:ref.revision});
   row=await one(c,'SELECT COALESCE((SELECT text FROM public.message_edits WHERE message_id=m.id ORDER BY revision DESC LIMIT 1),m.text) AS text FROM public.messages m WHERE m.id=$1',[ref.object_id]);
   return {...ref,revision,text:row.text}
  }
  if(ref.module==='tasks'){
   row=await one(c,`SELECT i.id,i.owner_id,i.title,i.revision,cat.project_id,a.requester_id
   FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id
   WHERE i.id=$1 AND i.deleted_at IS NULL AND (i.owner_id=$2 OR a.requester_id=$2)`,[ref.object_id,actor]);
   if(!row)throw missing();await assertProjectAccess(c,row.project_id,actor,{write:false});
   if((await taskSources(c,row.id,actor)).restricted)throw missing();
   // Only the authorized title, not comments, assignment rosters or attachment content.
   return {...ref,revision:Number(row.revision),text:row.title}
  }
  if(ref.module==='meetings'){
   row=await one(c,`SELECT m.title,m.version FROM public.dice_meetings m JOIN public.dice_meeting_members mm ON mm.meeting_id=m.id AND mm.user_id=$2
   JOIN public.member_epochs e ON e.room_id=m.room_id AND e.user_id=mm.user_id AND e.epoch=mm.membership_epoch
   JOIN public.members mem ON mem.room_id=e.room_id AND mem.user_id=e.user_id
   WHERE m.id=$1 AND mm.state NOT IN ('removed','denied')`,[ref.object_id,actor]);
   if(!row)throw missing();
   // Meeting title only. Recording/transcript/attendance access is not inferred.
   return {...ref,revision:Number(row.version),text:row.title}
  }
  if(ref.module==='calendar'&&typeof calendar?.decisionSource==='function')return calendar.decisionSource(c,actor,ref);
  if(ref.module==='mail'&&typeof mail?.decisionSource==='function')return mail.decisionSource(c,actor,ref);
  throw fail(503,'Source module unavailable')
 }
}
