// Provider is injected by trusted server configuration. The default has no
// external transport, cannot write tasks, and never reads chat history.
import {normalizeProjectSelection,scopeDraftCategories,resolveDraftProject} from '../decision-engine/project-context.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid task draft request');
const unavailable=()=>fail(503,'Task draft analysis unavailable');
const languageAllowed=['ko','vi','en'];
const kinds=['action','followup','unsure'];
const validText=(s,max,min=0)=>typeof s==='string'&&s.trim().length>=min&&s.trim().length<=max&&!s.includes('\0');
function date(v,now){
 if(v==null)return null;
 if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v))return null;
 const t=Date.parse(v+':00+07:00');
 if(!Number.isFinite(t)||new Date(t+7*3600000).toISOString().slice(0,16)!==v||t<=+now||t>+now+366*86400000)return null;
 return v
}
export function createTaskDraftAnalyzer({provider,catalog,clock=()=>new Date()}={}){
 if(provider==null)return null;
 if(typeof provider!=='function'||typeof catalog!=='function')throw Error('Invalid task draft provider configuration');
 const active=new Set();
 return async (actor,data)=>{
  if(!data||!validText(data.text,1500,1)||!languageAllowed.includes(data.language))throw bad();
  // Explicit manual note only. Never silently upload existing tasks, room or employee history.
  if(active.has(actor)||active.size>=4)throw fail(429,'Task analysis already running');
  active.add(actor);
  try{
  const project=normalizeProjectSelection(data.project_id);
  const initial=scopeDraftCategories(await catalog(actor),project);
  if(initial.length>200)throw unavailable();
  const initialIds=new Set(initial.map(c=>c.id));
  const now=clock();
  let result;
  try{
   result=await provider({text:data.text.trim(),language:data.language,now:new Date(+now+7*3600000).toISOString().slice(0,19)+'+07:00',categories:initial.map(c=>({id:c.id,name:c.name,kind:c.project_id?'project':'general'})),own:[]})
  }catch{throw unavailable()}
  const current=scopeDraftCategories(await catalog(actor),project),ids=new Set(current.map(c=>c.id));
  if(!result||!Array.isArray(result.drafts)||result.drafts.length>5||!Array.isArray(result.operations)||result.operations.length>5)throw unavailable();
  const drafts=result.drafts.map(d=>{
   if(!d||!validText(d.title,300,1)||!kinds.includes(d.task_type)||!(d.category===null||typeof d.category==='string'&&initialIds.has(d.category)&&ids.has(d.category)))throw unavailable();
   return {title:d.title.trim(),task_type:d.task_type,category:d.category,project_id:resolveDraftProject(d.category,initial,current),due:date(d.due,now),actor:d.task_type==='followup'&&validText(d.actor,100,1)?d.actor.trim():null,requested_due:d.task_type==='followup'?date(d.requested_due,now):null,promise_due:d.task_type==='followup'?date(d.promise_due,now):null,requires_confirmation:true}
  });
  // Other operations are flagged for separate manual review, never executable
  // commands and never returned with an unvalidated target ID.
  const advisory=result.decision_advisory;
  const shadow=advisory?.ruleset&&advisory.may_mutate===false&&advisory.requires_review===true?{evaluated:true,ruleset:advisory.ruleset}:null;
  return {drafts,other_operations:result.operations.length,requires_confirmation:true,...(shadow?{decision_shadow:shadow}:{})}
  }finally{active.delete(actor)}
 }
}
