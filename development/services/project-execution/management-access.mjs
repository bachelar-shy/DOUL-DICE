import {withPgTransaction} from '../postgres-workspace.mjs';
import {projectAccount} from '../projects/registry.mjs';
import {exact,uuid,str,digest,denied,bad,conflict,missing,one,writeConflict} from './v4-common.mjs';
const schema='dice_project_execution';
async function admin(c,actor){if((await projectAccount(c,actor)).role!=='super_admin')throw denied()}
export function createManagementAccess(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return Object.freeze({
  list:actor=>tx(async c=>{
   await admin(c,actor);
   const finance=(await c.query("SELECT g.project_id,p.code,p.name AS project_name,g.user_id,u.name,g.capability FROM "+schema+".finance_grants g JOIN dice_tasks.projects p ON p.id=g.project_id JOIN public.users u ON u.id=g.user_id ORDER BY p.code,u.name LIMIT 1001")).rows;
   const workforce=(await c.query("SELECT g.planner_id,a.name AS planner_name,g.person_id,b.name AS person_name FROM "+schema+".workforce_grants g JOIN public.users a ON a.id=g.planner_id JOIN public.users b ON b.id=g.person_id ORDER BY a.name,b.name LIMIT 1001")).rows;
   if(finance.length>1000||workforce.length>1000)throw conflict();
   const events=(await c.query('SELECT id,actor_id,kind,project_id,grantee_id,subject_id,previous_capability,next_capability,reason,recorded_at FROM '+schema+'.management_access_events ORDER BY recorded_at DESC,id LIMIT 100')).rows;
   return {finance,workforce,events}
  }),
  change:async(actor,raw)=>{
   exact(raw,['kind','project_id','grantee_id','subject_id','expected','capability','reason','operation_id']);
   const k=raw.kind,project=raw.project_id===null?null:uuid(raw.project_id),grantee=str(raw.grantee_id,200),subject=raw.subject_id===null?null:str(raw.subject_id,200),why=str(raw.reason,500),op=uuid(raw.operation_id);
   const options=k==='finance'?['none','reader','drafter']:k==='workforce'?['none','granted']:null;
   if(!options||!options.includes(raw.expected)||!options.includes(raw.capability)||raw.expected===raw.capability||k==='finance'&&(project===null||subject!==null)||k==='workforce'&&(project!==null||subject===null||subject===grantee))throw bad();
   if(actor===grantee)throw denied();
   const hash=digest({k,project,grantee,subject,expected:raw.expected,capability:raw.capability,why});
   try{return await writeConflict(tx,async c=>{await admin(c,actor);const r=await one(c,'SELECT '+schema+'.set_management_access($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) AS event_id',[actor,k,project,grantee,subject,raw.expected,raw.capability,why,op,hash]);return {event_id:r.event_id}})}catch(e){if(e.code==='42501')throw denied();if(e.code==='22023')throw bad();throw e}
  }
 })
}
export async function managementAccessRoute(service,{actor,method,body}){if(method==='GET')return service.list(actor);if(method==='POST')return service.change(actor,await body());throw missing()}
