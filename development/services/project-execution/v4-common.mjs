import {executionProjectAccess} from './project-access.mjs';
import {uuid,actorId,denied,unavailable,bad,missing,conflict,ver,page,exact,reason,digest,invalidate,hex,fail} from './v3-common.mjs';
export {uuid,actorId,denied,unavailable,bad,missing,conflict,ver,page,exact,reason,digest,invalidate,hex,fail};
export const str=(v,n,empty=false)=>{if(typeof v!=='string'||v.includes('\0')||v.trim().length>n||(!empty&&!v.trim()))throw bad();return v.trim()};
export const date=v=>{if(v===null)return null;if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||v<'1900-01-01')throw bad();const t=new Date(v+'T00:00:00Z');if(Number.isNaN(t.getTime())||t.toISOString().slice(0,10)!==v)throw bad();return v};
export async function accessV4(c,actor,project,{write=false,manager=false}={}){
 const p=await executionProjectAccess(c,uuid(project),actorId(actor),{write});
 if(!p||(manager&&p.role!=='manager'))throw denied();
 const {rows:[r]}=await c.query("SELECT to_regclass('dice_project_execution.schema_version') IS NOT NULL AS ready");
 if(!r?.ready)throw unavailable();
 const v=(await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',');
 if(!['1,2,3,4','1,2,3,4,5','1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes(v))throw unavailable();
 return p
}
export const one=async(c,s,args=[])=> (await c.query(s,args)).rows[0];
export const readLimit=q=>{const l=q.get('limit');if(l!==null&&!/^[1-9][0-9]?$/.test(l))throw bad();return {limit:l===null?20:Number(l),after:q.get('after')}};
export async function writeConflict(tx,fn){try{return await tx(fn)}catch(e){if(e.code==='23505')throw conflict();throw e}}
