import {createExecutionRoutes} from './routes.mjs';
// Policy modes are explicit; none grants access to any particular person.
export function createProjectExecutionHost(pool,{mailEvidence=null,financeMode='off',workforceMode='off'}={}){
 if(!['off','internal_records'].includes(financeMode)||!['off','self_declared'].includes(workforceMode))throw Error('Unsupported project operating policy');
 const capabilities=Object.freeze({finance_records:financeMode==='internal_records',workforce_declarations:workforceMode==='self_declared'});
 const handle=createExecutionRoutes(pool,{mailEvidence,enableFinanceDrafts:capabilities.finance_records,enableWorkforce:capabilities.workforce_declarations});
 return Object.freeze({handle,capabilities,async ready(){try{const {rows:[r]}=await pool.query('SELECT array_agg(version ORDER BY version) AS versions FROM dice_project_execution.schema_version');return JSON.stringify(r.versions)===JSON.stringify([1,2,3,4,5,6,7,8])&&(await pool.query("SELECT to_regclass('dice_projects.registration_requests') IS NOT NULL AND to_regclass('dice_project_execution.setup_receipts') IS NOT NULL AS ready")).rows[0].ready===true}catch(e){if(['42P01','3F000','42501'].includes(e.code))return false;throw e}}})
}
