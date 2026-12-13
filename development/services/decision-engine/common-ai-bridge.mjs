import {createApprovedWorkAssessor} from './approved-assessor.mjs';
import {createProjectWorkProvider} from './project-work-provider.mjs';
// Explicit trusted host injection only. Default source disclosure is denied.
// The host supplies its existing A-H SDK client and createAiBudget instance;
// this module neither initializes an SDK nor creates a second ledger.
export function createCommonProjectAssessment({service,client,budget,model,mode='responses',approveSourceTransfer}={}){
 if(typeof budget?.reserve!=='function'||typeof budget?.record!=='function'||typeof approveSourceTransfer!=='function')throw TypeError('Common AI runtime and explicit source approval required');
 return createProjectWorkProvider({service,authorize:approveSourceTransfer,assess:createApprovedWorkAssessor({client,model,mode,reserve:args=>budget.reserve(args),record:args=>budget.record(args)})})
}
