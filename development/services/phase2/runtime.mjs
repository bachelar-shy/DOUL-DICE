// Explicit web rollout composition. The provider boundary remains closed until
// approved external adapters, encrypted content storage and policy are ready.
import {createPostgresCalendar,loadEvent} from '../calendar/postgres-calendar.mjs';
import {createPostgresMail} from '../mail/postgres-mail.mjs';
import {publishTypedMailCard} from '../postgres-messages.mjs';
import {createCalendarProjectLinks} from '../calendar/project-links.mjs';
import {createMailProjectLinks} from '../mail/project-links.mjs';
import {createTaskMilestoneProjection} from '../calendar/task-milestones.mjs';
import {createCalendarRelatedRecords} from '../calendar/related-records.mjs';
import {createMailTaskHandoffs} from '../mail/task-handoffs.mjs';
import {createMailCalendarHandoffs} from '../mail/calendar-handoffs.mjs';
import {createProjectDecisionService} from '../decision-engine/project-decision-service.mjs';
import {createProjectSourceLoader} from '../decision-engine/project-source-adapters.mjs';
import {createExecutionDecisionContext,executionDecisionContextReady} from '../project-execution/decision-context.mjs';
import {assertProjectAccess} from '../projects/registry.mjs';
import {createPhase2Routes} from './routes.mjs';
const denied=()=>Object.assign(Error('Mail source not approved for project sharing'),{status:403});
export function createPhase2Runtime(pool,{attachmentCipher=null,fixtureAuthority=null,internalOfficeEnabled=false,executionContextMode='off',executionContext=null}={}){
 if(typeof internalOfficeEnabled!=='boolean')throw TypeError('Internal Mail UAT enablement must be an explicit boolean');
 if(!['off','internal_review'].includes(executionContextMode))throw Error('Unsupported decision execution context policy');
 if(executionContext!==null&&executionContextMode!=='internal_review')throw Error('Execution context adapter requires explicit internal_review policy');
 if(executionContext!==null&&typeof executionContext!=='function')throw TypeError('Trusted execution context adapter required');
 const executionContextEnabled=executionContextMode==='internal_review';
 const resolvedExecutionContext=executionContextEnabled?(executionContext??createExecutionDecisionContext()):null;
 const calendar=createPostgresCalendar(pool),mail=createPostgresMail(pool,{publishCard:publishTypedMailCard,attachmentCipher,internalOfficeEnabled});
 const ci=createCalendarProjectLinks(pool,{assertProjectAccess});
 const mi=createMailProjectLinks(pool,{assertProjectAccess,assertMailSharePolicy:async(c,x)=>{
  if(!fixtureAuthority)throw denied();
  const {rows}=await c.query("SELECT 1 FROM dice_mail.mailboxes mb WHERE mb.id=$1 AND mb.provider='fixture' AND mb.authority=$2 AND mb.state='active' AND (mb.owner_id=$3 OR EXISTS (SELECT 1 FROM dice_mail.mailbox_grants g WHERE g.mailbox_id=mb.id AND g.user_id=$3 AND g.revoked_at IS NULL AND CASE WHEN $4='write' THEN g.can_share ELSE g.can_read END))",[x.mailboxId,fixtureAuthority,x.actor,x.operation]);
  if(!rows.length)throw denied();
 }});
 const decision=createProjectDecisionService(pool,{assertProjectAccess,loadSource:createProjectSourceLoader({assertProjectAccess,calendar:ci,mail:mi}),loadExecutionContext:resolvedExecutionContext});
 return Object.freeze({projectAdapters:{calendar:ci,mail:mi},mount(nativeTasks){
  if(!nativeTasks)throw Error('Native Tasks required');
  return createPhase2Routes({calendar,mail,calendarLinks:ci,mailLinks:mi,milestones:createTaskMilestoneProjection(pool,{assertProjectAccess}),decision,nativeTasks,executionContextEnabled,executionContextReady:executionContextEnabled?()=>executionDecisionContextReady(pool):null,mailTaskHandoffs:createMailTaskHandoffs(pool,{nativeTasks,mailLinks:mi,assertProjectAccess}),mailCalendarHandoffs:createMailCalendarHandoffs(pool,{calendar,mailLinks:mi,assertProjectAccess,authorizeEventSource:async(c,actor,id)=>{if(!(await loadEvent(c,id,actor)).detail)throw Object.assign(Error('Unavailable'),{status:404})}}),calendarRelated:createCalendarRelatedRecords(pool),schemaCheck:async()=> (await pool.query("SELECT to_regclass('dice_mail.chat_card_refs') IS NOT NULL AND to_regclass('dice_calendar.event_checkins') IS NOT NULL AND to_regclass('dice_project_decision.runs') IS NOT NULL AND to_regclass('dice_ai.call_budget') IS NOT NULL AS ok")).rows[0].ok,chatTargets:async actor=>(await pool.query("SELECT r.id,r.name,e.epoch FROM public.rooms r JOIN public.member_epochs e ON e.room_id=r.id WHERE e.user_id=$1 AND NOT EXISTS(SELECT 1 FROM public.group_policies p WHERE p.room_id=r.id AND p.restrict_sharing=1) AND NOT EXISTS(SELECT 1 FROM dice_mail.bot_rooms b WHERE b.room_id=r.id)",[actor])).rows.map(r=>({id:r.id,name:r.name,membershipEpoch:r.epoch}))});
 }});
}
