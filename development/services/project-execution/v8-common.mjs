import {accessV7} from './peer-review.mjs';
import {unavailable} from './v4-common.mjs';
export async function accessV8(c,actor,project,{write=false,manager=false}={}){
 const p=await accessV7(c,actor,project,{write,manager});
 if((await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',')!=='1,2,3,4,5,6,7,8')throw unavailable();
 return p
}
