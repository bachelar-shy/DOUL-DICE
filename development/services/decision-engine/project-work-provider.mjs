// Optional trusted in-process bridge to the A-H governed provider transport.
// No default transport, credentials, automatic network access or operational write.
import {workDecisionRequest,interpretDecisionAnswers} from './provider-contract.mjs';
export function createProjectWorkProvider({service,assess,authorize}={}){
 if(!service||typeof service.prepareWorkEvidence!=='function'||typeof service.recordWorkAdvisory!=='function'||typeof service.claimWorkAssessment!=='function'||typeof assess!=='function'||typeof authorize!=='function')throw TypeError('Approved provider and authorization adapter required');
 return Object.freeze({
  async propose({actor,decisionId,decisionRevision,projectId,language,now,taskRefs=[],operationId}){
   if(typeof operationId!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(operationId))throw Object.assign(Error('Operation ID required'),{status:400});
   // Approval, budget, data residency and audit remain owned by host A-H adapter.
   const context=await service.prepareWorkEvidence(actor,decisionId,decisionRevision,projectId);
   if(context.text.length>1500)throw Object.assign(Error('Source exceeds approved judgment scope'),{status:422});
   const request=workDecisionRequest({text:context.text,language,now});
   if(await authorize({actor,source:context.source,sourceHash:context.source_hash,projectId:context.project_id,operationId})!==true)throw Object.assign(Error('Provider not authorized'),{status:403});
   const claim=await service.claimWorkAssessment(actor,decisionId,decisionRevision,projectId,{language,sourceHash:context.source_hash,taskRefs,operationId});
   if(claim.replayed)return claim.advisory;
   // Failed or ambiguous calls leave a durable receipt and require a new
   // explicitly authorized operation. No implicit retry or duplicate quota use.
   const result=await assess(request,{actor,sourceHash:context.source_hash,operationId});
   if(!result||typeof result.model_version!=='string'||!result.model_version.trim()||result.model_version.length>100)throw TypeError('Missing model provenance');
   interpretDecisionAnswers(result.answers);
   const assessment={source_hash:context.source_hash,project_decision_id:context.decision_id,project_decision_revision:context.decision_revision,project_id:context.project_id,project_revision:context.project_revision,model_version:result.model_version,answers:result.answers};
   // Revalidate original source and selection after external assessment. Persist evidence
   // only; the native task draft/confirmation workflow remains the authority.
   return service.recordWorkAdvisory(actor,decisionId,decisionRevision,projectId,assessment,taskRefs,operationId,{language,fingerprint:claim.fingerprint})
  }
 })
}
