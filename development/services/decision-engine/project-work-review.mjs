// Trusted in-process boundary, not an HTTP inference or write endpoint.
import {interpretDecisionAnswers} from './provider-contract.mjs';
export const REVIEW_RULESET='doul.project-work-review.v2';
export function composeProjectWorkReview({context,assessment,existingTasks=[]}){
 if(!context||typeof context.source_hash!=='string'||!assessment||assessment.source_hash!==context.source_hash||assessment.project_decision_id!==context.decision_id||assessment.project_decision_revision!==context.decision_revision||assessment.project_id!==context.project_id||assessment.project_revision!==context.project_revision||typeof assessment.model_version!=='string'||!assessment.model_version.trim()||assessment.model_version.length>100)throw Object.assign(Error('Work evidence changed; reassess'),{status:409});
 const work=interpretDecisionAnswers(assessment.answers),likely=id=>work.answers[id].state==='likely';
 const suggestions=[];
 if(likely('new_work')){
  if(likely('own_action'))suggestions.push({kind:'new_action_review',project_id:context.project_id});
  if(likely('followup'))suggestions.push({kind:'new_followup_review',project_id:context.project_id});
  if(!likely('own_action')&&!likely('followup'))suggestions.push({kind:'clarify_responsibility',project_id:context.project_id})
 }
 if(likely('multiple_obligations'))suggestions.push({kind:'multiple_obligations_review',requires_separate_confirmation:true,exact_count_confirmed:false});
 if(likely('existing_task_change'))suggestions.push({kind:'existing_task_change_review',task_refs:existingTasks.map(t=>({task_id:t.task_id,revision:t.revision})),identity_confirmed:false});
 if(likely('explicit_urgency'))suggestions.push({kind:'schedule_or_risk_review',confirmed_risk:false});
 if(likely('missing_information')||work.review_reasons.length)suggestions.push({kind:'clarify_evidence',reasons:work.review_reasons});
 return {ruleset:REVIEW_RULESET,project_decision_id:context.decision_id,project_decision_revision:context.decision_revision,project_id:context.project_id,project_revision:context.project_revision,source:context.source,source_hash:context.source_hash,assessment_model:assessment.model_version,work,suggestions,requires_review:true,may_mutate:false,may_suppress_drafts:false}
}
