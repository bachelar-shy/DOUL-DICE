// Independent K composition. The common host must supply authenticated session
// actor and validated operation ID; this module does not mount itself.
import {createExecutionPhases,executionPhaseRoute} from './phases.mjs';
import {createExecutionPlan,executionPlanRoute} from './plan.mjs';
import {createExecutionBaselines,executionBaselineRoute} from './baselines.mjs';
import {createExecutionTaskLinks,executionTaskLinkRoute} from './task-links.mjs';
import {createExecutionDeliverables,executionDeliverableRoute} from './deliverables.mjs';
import {createExecutionIssues,executionIssueRoute} from './issues.mjs';
import {createExecutionPeople,executionPeopleRoute} from './people.mjs';
import {createExecutionFileRefs,executionFileRefRoute} from './file-refs.mjs';
import {createExecutionConfiguration,executionConfigurationRoute} from './configuration.mjs';
import {createExecutionOverview,executionOverviewRoute} from './overview.mjs';
import {createExecutionPeerReview,executionPeerReviewRoute} from './peer-review.mjs';
import {createExecutionAvailability,executionAvailabilityRoute} from './availability.mjs';
import {createExecutionFinanceDrafts,executionFinanceDraftRoute} from './finance-drafts.mjs';
import {createExecutionCorrespondence,executionCorrespondenceRoute} from './correspondence.mjs';
import {createExecutionFinanceReports,executionFinanceReportRoute} from './finance-reports.mjs';
import {createExecutionWorkforce,executionWorkforceRoute} from './workforce.mjs';
import {createUtilizationReport,utilizationRoute} from './utilization.mjs';
import {executionMeetingLinkRoute} from './meeting-links.mjs';
import {createExecutionSetup,executionSetupRoute} from './setup.mjs';
import {createExecutionManagement,executionManagementRoute} from './management.mjs';
import {createProjectIntake,projectIntakeRoute} from './intake.mjs';
import {createMasterData,projectMasterRoute} from './master-data.mjs';
import {actorId,missing,uuid,bad} from './v3-common.mjs';
export function createExecutionRoutes(pool,{enableFinanceDrafts=false,mailEvidence=null,enableWorkforce=false,meetingLinks=null,enableManagement=false,enableMaster=false,enableIntake=false}={}){
 if(meetingLinks!==null&&(typeof meetingLinks!=='object'||typeof meetingLinks.listOwn!=='function'||typeof meetingLinks.candidates!=='function'||typeof meetingLinks.change!=='function'))throw TypeError('Invalid meeting links adapter');
 const routes=[
  ...(enableIntake===true?[[/^intake$/,projectIntakeRoute,createProjectIntake(pool)]]:[]),
  ...(enableMaster===true?[[/^master-data\//,projectMasterRoute,createMasterData(pool)]]:[]),
  ...(enableManagement===true?[[/^management\//,executionManagementRoute,createExecutionManagement(pool)]]:[]),
  [/^setup$/,executionSetupRoute,createExecutionSetup(pool)],
  ...(enableFinanceDrafts===true?[[/^contract-drafts\/[^/]+\/reports$/,executionFinanceReportRoute,createExecutionFinanceReports(pool)]]:[]),
  ...(enableWorkforce===true?[[/^workforce$/,executionWorkforceRoute,createExecutionWorkforce(pool)]]:[]),
  ...(enableWorkforce===true&&enableIntake===true&&enableManagement===true?[[/^utilization$/,utilizationRoute,createUtilizationReport(pool)]]:[]),
  ...(meetingLinks?[[/^meeting-links(?:\/|$)/,executionMeetingLinkRoute,meetingLinks]]:[]),
  ...(mailEvidence?[[/^review-packets\/[^/]+\/correspondence$/,executionCorrespondenceRoute,createExecutionCorrespondence(pool,mailEvidence)]]:[]),
  [/^deliverables\/[^/]+\/revisions\/[^/]+\/peer-review$/,executionPeerReviewRoute,createExecutionPeerReview(pool)],
  [/^availability$/,executionAvailabilityRoute,createExecutionAvailability(pool)],
  ...(enableFinanceDrafts===true?[[/^contract-drafts(?:\/|$)/,executionFinanceDraftRoute,createExecutionFinanceDrafts(pool)]]:[]),
  [/^(dashboard|weekly-staffing)$/,executionOverviewRoute,createExecutionOverview(pool)],
  [/^(profile|qa-templates|qa-template-versions|qa-review-templates)(?:\/|$)/,executionConfigurationRoute,createExecutionConfiguration(pool)],
  [/^phases(?:\/|$)/,executionPhaseRoute,createExecutionPhases(pool)],
  [/^plan-nodes\/[^/]+\/tasks(?:\/|$)/,executionTaskLinkRoute,createExecutionTaskLinks(pool)],
  [/^(plan-nodes|milestones)(?:\/|$)/,executionPlanRoute,createExecutionPlan(pool)],
  [/^baselines(?:\/|$)/,executionBaselineRoute,createExecutionBaselines(pool)],
  [/^(deliverables|review-packets)(?:\/|$)/,executionDeliverableRoute,createExecutionDeliverables(pool)],
  [/^issues(?:\/|$)/,executionIssueRoute,createExecutionIssues(pool)],
  [/^(people|work-records)(?:\/|$)/,executionPeopleRoute,createExecutionPeople(pool)],
  [/^revisions\/[^/]+\/file-refs(?:\/eligible)?$/,executionFileRefRoute,createExecutionFileRefs(pool)]
 ];
 return async request=>{
  actorId(request.actor);
  const m=request.url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(.+)$/);
  if(!m)throw missing();uuid(m[1]);
  if(!['GET','POST','PATCH'].includes(request.method))throw missing();
  if(request.method!=='GET'){uuid(request.operationId);if(typeof request.body!=='function')throw bad()}
  const found=routes.find(([pattern])=>pattern.test(m[2]));if(!found)throw missing();
  return found[1](found[2],request)
 }
}
