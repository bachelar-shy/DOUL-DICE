import {createExecutionRoutes} from './routes.mjs';
import {createManagementAccess,managementAccessRoute} from './management-access.mjs';
// Policy modes are explicit; none grants access to any particular person.
export function createProjectExecutionHost(pool,{mailEvidence=null,financeMode='off',workforceMode='off',managementMode='off'}={}){
 if(!['off','internal_review'].includes(managementMode)||managementMode==='internal_review'&&financeMode!=='internal_records')throw Error('Unsupported management policy');
 if(!['off','internal_records'].includes(financeMode)||!['off','self_declared'].includes(workforceMode))throw Error('Unsupported project operating policy');
 const capabilities=Object.freeze({finance_records:financeMode==='internal_records',workforce_declarations:workforceMode==='self_declared',management:managementMode==='internal_review'});
 const handle=createExecutionRoutes(pool,{mailEvidence,enableFinanceDrafts:capabilities.finance_records,enableWorkforce:capabilities.workforce_declarations,enableManagement:capabilities.management});
 const access=capabilities.management?createManagementAccess(pool):null;
 return Object.freeze({handle,capabilities,handleManagementAccess:access?(request=>managementAccessRoute(access,request)):null,async ready(){try{const {rows:[r]}=await pool.query('SELECT array_agg(version ORDER BY version) AS versions FROM dice_project_execution.schema_version');return JSON.stringify(r.versions)===JSON.stringify([1,2,3,4,5,6,7,8])&&(await pool.query("SELECT to_regclass('dice_projects.registration_requests') IS NOT NULL AND to_regclass('dice_project_execution.setup_receipts') IS NOT NULL AS ready")).rows[0].ready===true&&(!capabilities.management||(await pool.query("SELECT to_regclass('dice_project_execution.management_versions') IS NOT NULL AND to_regclass('dice_project_execution.management_access_events') IS NOT NULL AND to_regprocedure('dice_project_execution.set_management_access(text,text,uuid,text,text,text,text,text,uuid,text)') IS NOT NULL AS ready")).rows[0].ready===true)}catch(e){if(['42P01','3F000','42501'].includes(e.code))return false;throw e}}})
}
