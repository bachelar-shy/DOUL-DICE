// No automatic discovery or reuse of another app's credentials. The operator
// explicitly enables the shared provider and supplies a service credential via
// the approved server environment. No network call is made during startup.
import {createAiBudget} from './budget.mjs';
import {createDoulDraftProvider} from '../decision-engine/draft-provider.mjs';
export async function createDoulAI({config,pool,sdkFactory}={}){
 if(config==null||config.enabled===false)return null;
 if(config.enabled!==true||config.manualNoteOnly!==true||config.dataTransferApproved!==true||typeof config.responsesModel!=='string'||!config.responsesModel.trim()||typeof config.shadowDecisions!=='boolean')throw Error('Explicit approved AI configuration required');
 const budget=createAiBudget(pool,{dailyCalls:config.dailyCalls,monthlyCalls:config.monthlyCalls});
 if(!await budget.ready())throw Error('AI budget migration not ready');
 const create=sdkFactory??(async()=>{const {default:OpenAI}=await import('openai');return new OpenAI({baseURL:'https://api.openai.com/v1',maxRetries:0,timeout:12000})});
 const client=await create();
 const provider=createDoulDraftProvider({client,model:config.responsesModel,allowShadow:config.shadowDecisions,reserve:budget.reserve,record:budget.record});
 // Project evidence is a separate opt-in. The integration owner supplies
 // the source transfer policy; do not reuse the manual-note approval.
 const projectAssessmentFor=async(service,{approveSourceTransfer,mode='responses'}={})=>{
  if(config.projectSourceTransferApproved!==true||typeof approveSourceTransfer!=='function')throw Object.assign(Error('Project evidence transfer not approved'),{status:403});
  if(!['responses','decisions'].includes(mode))throw Error('Invalid project assessment mode');
  const model=mode==='responses'?config.responsesModel:config.projectDecisionsModel;
  if(typeof model!=='string'||!model.trim()||typeof client?.[mode]?.create!=='function')throw Object.assign(Error('Project assessment transport unavailable'),{status:503});
  const {createCommonProjectAssessment}=await import('../decision-engine/common-ai-bridge.mjs');
  return createCommonProjectAssessment({service,client,budget,model,mode,approveSourceTransfer})
 };
 return Object.freeze({provider,status:budget.status,projectAssessmentFor})
}
