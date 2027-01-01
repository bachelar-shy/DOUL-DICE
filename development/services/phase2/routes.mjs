import {calendarRelatedRoute} from '../calendar/related-records.mjs';
import {mailCalendarHandoffRoute} from '../mail/calendar-handoffs.mjs';
import {mailTaskHandoffRoute} from '../mail/task-handoffs.mjs';
import {calendarRoute} from '../calendar/routes.mjs';
import {mailRoute} from '../mail/routes.mjs';
import {calendarProjectRoute} from '../calendar/project-links.mjs';
import {mailProjectRoute} from '../mail/project-links.mjs';
import {taskMilestoneRoute} from '../calendar/task-milestones.mjs';
import {projectDecisionRoute} from '../decision-engine/project-decision-routes.mjs';
const unavailable=()=>Object.assign(Error('Module unavailable'),{status:503});
const missing=()=>Object.assign(Error('Not found'),{status:404});
// All services are injected by an approved host. This router never creates
// independent identities, roles, sessions, schedulers or provider accounts.
export function createPhase2Routes({calendar,mail,calendarLinks,mailLinks,milestones,decision,nativeTasks,provider=null,schemaCheck,chatTargets=null,mailCalendarHandoffs=null,mailTaskHandoffs=null,calendarRelated=null,executionContextEnabled=false,executionContextReady=null}={}){
 if(!calendar||!mail||typeof schemaCheck!=='function')throw TypeError('Explicit Phase 2 services and schema gate required');
 for(const handoff of [mailCalendarHandoffs,mailTaskHandoffs])if(handoff&&typeof handoff.ready!=='function')throw TypeError('Explicit Mail handoff schema gate required');
 if(typeof executionContextEnabled!=='boolean')throw TypeError('Explicit execution context flag required');
 if(executionContextEnabled&&typeof executionContextReady!=='function')throw TypeError('Explicit execution context schema gate required');
 const capabilities=Object.freeze({calendar:true,mail:true,project_decision:!!decision,project_links:!!(calendarLinks&&mailLinks),task_milestones:typeof milestones==='function',chat_targets:typeof chatTargets==='function',provider_assessment:!!provider,mail_calendar_handoff:!!mailCalendarHandoffs,mail_task_handoff:!!mailTaskHandoffs,calendar_related:!!calendarRelated,...(executionContextEnabled?{decision_execution_context:true}:{})});
 return Object.freeze({capabilities,
  async ready(){return await schemaCheck()===true&&await calendar.ready()===true&&await mail.ready()===true&&(!calendarLinks||await calendarLinks.ready())&&(!mailLinks||await mailLinks.ready())&&(!calendarRelated||await calendarRelated.ready())&&(!mailCalendarHandoffs||await mailCalendarHandoffs.ready()===true)&&(!mailTaskHandoffs||await mailTaskHandoffs.ready()===true)&&(!executionContextEnabled||await executionContextReady()===true)},
  async handle(ctx){
   const p=ctx.url.pathname,method=ctx.method;if(!p.startsWith('/api/phase2/v1/'))throw missing();
   if(typeof ctx.actor!=='string'||!ctx.actor)throw Object.assign(Error('Login required'),{status:401});
   if(!['GET','POST','PATCH'].includes(method))throw Object.assign(Error('Method not allowed'),{status:405});
   if(method!=='GET'&&(typeof ctx.idempotencyKey!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(ctx.idempotencyKey)))throw Object.assign(Error('Operation ID required'),{status:400});
   if(p==='/api/phase2/v1/mail/chat-targets'&&method==='GET'){if(!chatTargets)throw unavailable();return {targets:await chatTargets(ctx.actor)}}
   if(p==='/api/phase2/v1/calendar/task-milestones'){if(!milestones)throw unavailable();return taskMilestoneRoute(milestones,ctx)}
   if(/^\/api\/phase2\/v1\/mail\/(?:calendar-handoffs\/[^/]+|messages\/[^/]+\/projects\/[^/]+\/calendar-events)$/.test(p)){if(!mailCalendarHandoffs)throw unavailable();return mailCalendarHandoffRoute(mailCalendarHandoffs,ctx)}
   if(/^\/api\/phase2\/v1\/mail\/(?:task-handoffs\/[^/]+|messages\/[^/]+\/projects\/[^/]+\/tasks)$/.test(p)){if(!mailTaskHandoffs)throw unavailable();return mailTaskHandoffRoute(mailTaskHandoffs,ctx)}
   if(/^\/api\/phase2\/v1\/mail\/projects\/[^/]+\/messages$/.test(p)){if(!mailLinks)throw unavailable();return mailProjectRoute(mailLinks,ctx)}
   if(/^\/api\/phase2\/v1\/calendar\/events\/[^/]+\/related(?:\/candidates)?$/.test(p)){if(!calendarRelated)throw unavailable();return calendarRelatedRoute(calendarRelated,ctx)}
   if(/^\/api\/phase2\/v1\/calendar\/events\/[^/]+\/projects(?:\/[^/]+)?$/.test(p)){if(!calendarLinks)throw unavailable();return calendarProjectRoute(calendarLinks,ctx)}
   if(/^\/api\/phase2\/v1\/mail\/(messages|threads)\/[^/]+\/projects(?:\/[^/]+)?$/.test(p)){if(!mailLinks)throw unavailable();return mailProjectRoute(mailLinks,ctx)}
   if(/^\/api\/phase2\/v1\/(project-decisions|project-work-advisories|project-task-handoffs)(?:\/|$)/.test(p)){if(!decision)throw unavailable();return projectDecisionRoute(decision,ctx,{nativeTasks,provider,enableExecutionContext:executionContextEnabled})}
   if(/^\/api\/phase2\/v1\/(calendar|calendars)(?:\/|$)/.test(p))return calendarRoute(calendar,ctx);
   if(/^\/api\/phase2\/v1\/mail(?:\/|$)/.test(p))return mailRoute(mail,ctx);
   throw missing()
  }
 })
}
