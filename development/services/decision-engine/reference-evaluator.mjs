// Explicitly authorized, synthetic-only evaluation runner. Inject a governed
// assessor; no default network or credentials. Checkpoint scores, not source text.
import {randomUUID} from 'node:crypto';
import {expandReferenceCorpus} from './reference-corpus.mjs';
import {workDecisionRequest,interpretDecisionAnswers} from './provider-contract.mjs';
import {evaluateHeldoutCalibration} from './calibration-report.mjs';
export async function evaluateSyntheticReferences({corpus,assess,authorize,actor,now,modelVersion,maxRequests,runId,policy}={}){
 if(typeof assess!=='function'||typeof authorize!=='function'||typeof actor!=='string'||!actor||typeof modelVersion!=='string'||!modelVersion||typeof runId!=='string'||!runId||!Number.isSafeInteger(maxRequests)||maxRequests<1||maxRequests>200||!Number.isFinite(Date.parse(now)))throw TypeError('Explicit benchmark configuration required');
 const split=expandReferenceCorpus(corpus),total=split.development.length+split.holdout.length;
 if(total>maxRequests)throw Object.assign(Error('Benchmark exceeds request budget'),{status:429});
 if(await authorize({actor,runId,referenceKind:'synthetic',modelVersion,requests:total})!==true)throw Object.assign(Error('Benchmark not authorized'),{status:403});
 const output={development:[],holdout:[]};let attempted=0;
 for(const kind of ['development','holdout'])for(const item of split[kind]){
  const {text,...reference}=item;let scores={},status='unavailable';
  attempted++;
  try{const result=await assess(workDecisionRequest({text,language:item.language,now}),{actor,operationId:randomUUID()});
   if(result?.model_version!==modelVersion)throw Error('Model version mismatch');
   interpretDecisionAnswers(result.answers);
   scores=Object.fromEntries(result.answers.map(a=>[a.name,a.type==='predicate'?a.probability:null]));status='received'
  }catch(e){if(e?.status===429||e?.status===403)return {runId,modelVersion,attempted,total,status:'stopped_by_policy',records:output,calibration:null,automaticPromotion:false}}
  output[kind].push({...reference,scores,status})
 }
 return {runId,modelVersion,attempted,total,status:'evaluated_synthetic_only',records:output,calibration:evaluateHeldoutCalibration({development:output.development,holdout:output.holdout,provenance:{model_version:modelVersion,dataset_version:corpus.version,reference_kind:'synthetic'},policy}),automaticPromotion:false}
}
