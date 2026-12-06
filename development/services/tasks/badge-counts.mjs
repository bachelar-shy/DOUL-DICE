// Navigation badge describes the actor's own actionable Tasks, not the
// current filtered page or the contents of any linked original message.
export async function ownTaskBadgeCounts(c,actor,now){
 const day=new Date(+now+7*3600000).toISOString().slice(0,10);
 const tomorrow=new Date(+new Date(day+'T00:00:00+07:00')+86400000).toISOString();
 const {rows:[row]}=await c.query(
  "SELECT count(*) FILTER (WHERE i.due_at<$2::timestamptz)::int AS overdue,count(*) FILTER (WHERE i.due_at<$3::timestamptz)::int AS due_today_or_overdue FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id LEFT JOIN dice_tasks.projects p ON p.id=cat.project_id WHERE i.owner_id=$1 AND i.deleted_at IS NULL AND i.status='active' AND (cat.project_id IS NULL OR (p.archived_at IS NULL AND EXISTS(SELECT 1 FROM dice_tasks.project_members m WHERE m.project_id=cat.project_id AND m.user_id=$1)))",
  [actor,now.toISOString(),tomorrow]);
 return {overdue:row.overdue,due_today_or_overdue:row.due_today_or_overdue,day,zone:'Asia/Ho_Chi_Minh'}
}
