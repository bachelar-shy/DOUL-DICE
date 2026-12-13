// Scope is derived from the authoritative project UUID. No client supplied ACL.
import {bad,denied,fail,uuid} from './validation.mjs';
export async function calendarProjectFilter(c,actor,q){
 if(!Object.hasOwn(q,'projectId'))return {enabled:false,projectId:null};
 const projectId=q.projectId===null?null:uuid(q.projectId);
 if(projectId&&!(await c.query('SELECT 1 FROM dice_tasks.project_members WHERE project_id=$1 AND user_id=$2',[projectId,actor])).rowCount)throw denied();
 if(!(await c.query("SELECT to_regclass('dice_calendar.event_project_links') IS NOT NULL AS ok")).rows[0].ok)throw fail(503,'Project links unavailable');
 return {enabled:true,projectId}
}
// Query uses native event/calendar aliases. The explicit relation is visible
// only when the current actor has detailed native rights, not free/busy alone.
export function calendarProjectPredicate(actorParam,projectParam){
 const a='$'+actorParam,p='$'+projectParam+'::uuid';
 const detail="(cal.owner_id="+a+" OR e.organizer_id="+a+" OR EXISTS(SELECT 1 FROM dice_calendar.attendees a WHERE a.event_id=e.id AND a.user_id="+a+" AND to_jsonb(a)->>'removed_at' IS NULL) OR (e.visibility<>'private' AND EXISTS(SELECT 1 FROM dice_calendar.calendar_grants g WHERE g.calendar_id=cal.id AND g.user_id="+a+" AND g.revoked_at IS NULL AND g.permission IN ('detail','edit'))))";
 const visibleLink="EXISTS(SELECT 1 FROM dice_calendar.event_project_links l JOIN dice_tasks.project_members pm ON pm.project_id=l.project_id AND pm.user_id="+a+" WHERE l.event_id=e.id AND l.active";
 return " AND "+detail+" AND (("+p+" IS NOT NULL AND (cal.project_id="+p+" OR "+visibleLink+" AND l.project_id="+p+"))) OR ("+p+" IS NULL AND cal.project_id IS NULL AND NOT "+visibleLink+")))";
}

// The invitation overlay is explicitly selected by the authenticated viewer.
// It never includes another user's invitations or adds calendar-level grants.
export function calendarSelectionPredicate(index,mode){
 const p='$'+index+'::uuid[]',invited="EXISTS(SELECT 1 FROM dice_calendar.attendees iv WHERE iv.event_id=e.id AND iv.user_id=$1 AND to_jsonb(iv)->>'removed_at' IS NULL)";
 if(mode==='only')return '(cardinality('+p+')>=0 AND '+invited+')';
 if(mode==='include')return '(e.calendar_id=ANY('+p+') OR '+invited+')';
 return '(cardinality('+p+')=0 OR e.calendar_id=ANY('+p+'))'
}
