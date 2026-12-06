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
 return Object.freeze({provider,status:budget.status})
}
