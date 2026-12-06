import {createExecutionRoutes} from './routes.mjs';
// Optional policy-controlled capabilities remain closed in the first integration.
export function createProjectExecutionHost(pool,{mailEvidence=null}={}){
 const handle=createExecutionRoutes(pool,{mailEvidence});
 return Object.freeze({handle,async ready(){try{const {rows:[r]}=await pool.query('SELECT array_agg(version ORDER BY version) AS versions FROM dice_project_execution.schema_version');return JSON.stringify(r.versions)===JSON.stringify([1,2,3,4,5,6,7,8])}catch(e){if(['42P01','3F000','42501'].includes(e.code))return false;throw e}}})
}
