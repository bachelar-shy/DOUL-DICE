import {createHash} from 'node:crypto';
import {bumpProjectUsers} from '../projects/registry.mjs';
import {executionProjectAccess} from './project-access.mjs';
export const fail=(status,message)=>Object.assign(Error(message),{status});
export const bad=()=>fail(400,'Invalid execution request'),denied=()=>fail(403,'Execution access unavailable'),missing=()=>fail(404,'Execution reference unavailable'),conflict=()=>fail(409,'Execution reference changed; refresh and retry'),unavailable=()=>fail(503,'Execution feature unavailable');
export const uuid=v=>{if(typeof v!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v))throw bad();return v.toLowerCase()};
export const actorId=v=>{if(typeof v!=='string'||!v.trim())throw denied();return v};
export const reason=v=>{if(typeof v!=='string'||!v.trim()||v.trim().length>500||v.includes('\0'))throw bad();return v.trim()};
export const ver=(v,min=1)=>{if(!Number.isSafeInteger(v)||v<min)throw bad();return v};
export const digest=v=>createHash('sha256').update(canonical(v)).digest('hex');
function canonical(v){if(v===null||typeof v!=='object')return JSON.stringify(v);if(Array.isArray(v))return '['+v.map(canonical).join(',')+']';return '{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+canonical(v[k])).join(',')+'}'}
export const hex=v=>{if(typeof v!=='string'||!/^[0-9a-f]{64}$/.test(v))throw bad();return v};
export function exact(d,keys){if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(d).length!==keys.length||!keys.every(k=>Object.hasOwn(d,k)))throw bad();return d}
export async function accessV3(c,actor,project,write=false){
 const p=await executionProjectAccess(c,uuid(project),actorId(actor),{write});
 if(!p||(write&&p.role!=='manager'))throw denied();
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_project_execution.schema_version') IS NOT NULL AS ready");
 if(!r?.ready)throw unavailable();
 const versions=(await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',');
 if(!['1,2,3','1,2,3,4','1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes(versions))throw unavailable();
 return p
}
export async function invalidate(c,project,audience=null){
 const {rows}=await c.query('SELECT m.user_id FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND e.enabled=1 AND ($2::text[] IS NULL OR m.user_id=ANY($2::text[]))',[project,audience]);
 await bumpProjectUsers(c,rows.map(x=>x.user_id))
}
export function page(options={}){const limit=options.limit??20;if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();return {limit,after:options.after==null?null:uuid(options.after)}}
