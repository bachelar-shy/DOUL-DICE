import {createHash} from 'node:crypto';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV6,createExecutionConfiguration} from './configuration.mjs';
import {createExecutionPhases} from './phases.mjs';
import {createExecutionPlan} from './plan.mjs';
import {createExecutionDeliverables} from './deliverables.mjs';
import {setupTemplates} from './setup-templates.mjs';
import {actorId,uuid,exact,str,date,ver,digest,one,bad,missing,conflict,unavailable,writeConflict} from './v4-common.mjs';
const schema='dice_project_execution';
function childOperation(op,key){const h=createHash('sha256').update('dice/setup/v1/'+op+'/'+key).digest('hex');return [h.slice(0,8),h.slice(8,12),'4'+h.slice(13,16),'8'+h.slice(17,20),h.slice(20,32)].join('-')}
const nullable=(v,n)=>v===null?null:str(v,n);
async function setupState(c,p){
 const profile=await one(c,'SELECT revision,project_type,location_label,service_scope,note FROM '+schema+'.profile_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p.id]);
 const counts=await one(c,'SELECT (SELECT count(*)::int FROM '+schema+'.phases WHERE project_id=$1) AS phases,(SELECT count(*)::int FROM '+schema+'.plan_nodes WHERE project_id=$1) AS nodes,(SELECT count(*)::int FROM '+schema+'.deliverables WHERE project_id=$1) AS deliverables',[p.id]);
 const receipt=await one(c,'SELECT template_key,template_version,result FROM '+schema+'.setup_receipts WHERE project_id=$1',[p.id]);
 return {can_apply:p.role==='manager'&&!p.archived_at&&!receipt&&!counts.phases&&!counts.nodes&&!counts.deliverables,profile:profile?{...profile,revision:Number(profile.revision)}:null,counts,receipt:receipt??null}
}
function parse(raw){
 exact(raw,['template','locale','expected_profile_revision','location','scope','note','phases','qa']);
 const tpl=setupTemplates(raw.locale).find(x=>x.key===raw.template);if(!tpl||typeof raw.qa!=='boolean'||!Array.isArray(raw.phases)||!raw.phases.length||raw.phases.length>tpl.phases.length)throw bad();
 const seen=new Set(),codes=new Set(),names=new Set();
 const phases=raw.phases.map(x=>{
  exact(x,['key','name','start','finish','deliverables','plan_items']);const p=tpl.phases.find(y=>y.key===x.key);
  if(!p||seen.has(x.key)||!Array.isArray(x.deliverables)||x.deliverables.length>p.deliverables.length||typeof x.plan_items!=='boolean')throw bad();seen.add(x.key);
  const name=str(x.name,200),start=date(x.start),finish=date(x.finish);if(start&&finish&&start>finish||names.has(name.toLowerCase()))throw bad();names.add(name.toLowerCase());
  const items=x.deliverables.map(d=>{exact(d,['key','title']);const source=p.deliverables.find(y=>y.key===d.key);if(!source||codes.has(source.code))throw bad();codes.add(source.code);return {key:d.key,code:source.code,title:str(d.title,240),discipline:source.discipline}});
  return {key:x.key,name,start,finish,deliverables:items,plan_items:x.plan_items}
 });
 return {template:tpl.key,locale:raw.locale,expected_profile_revision:ver(raw.expected_profile_revision,0),location:nullable(raw.location,200),scope:nullable(raw.scope,2000),note:nullable(raw.note,1000),phases,qa:raw.qa}
}
export function createExecutionSetup(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5});
 return {
  get:(actor,project,locale)=>tx(async c=>{
   const p=await accessV6(c,actor,project);if(!(await one(c,"SELECT to_regclass('dice_project_execution.setup_receipts') IS NOT NULL AS ready")).ready)throw unavailable();
   return {...await setupState(c,p),templates:setupTemplates(locale)}
  }),
  apply:(actor,project,raw,operation)=>writeConflict(tx,async c=>{
   const d=parse(raw),op=uuid(operation),p=await accessV6(c,actor,project,true),hash=digest({project:p.id,input:d});
   const old=await one(c,'SELECT project_id,request_hash,result FROM '+schema+'.setup_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();return old.result}
   const state=await setupState(c,p);if(!state.can_apply||Number(state.profile?.revision??0)!==d.expected_profile_revision)throw conflict();
   const tpl=setupTemplates(d.locale).find(x=>x.key===d.template),transaction=fn=>fn(c),opts={transaction};
   const config=createExecutionConfiguration(pool,opts),phases=createExecutionPhases(pool,opts),plan=createExecutionPlan(pool,opts),docs=createExecutionDeliverables(pool,opts);
   const why='Initial project setup / '+tpl.key+' / v1';
   const profile=await config.saveProfile(actor,p.id,{expected_revision:d.expected_profile_revision,project_type:state.profile?.project_type??tpl.name,location_label:d.location,service_scope:d.scope,note:d.note,reason:why},childOperation(op,'profile'));
   const result={project_id:p.id,template:tpl.key,profile_revision:profile.revision,phases:0,plan_items:0,deliverables:0,qa_templates:0,phase_order:[]};
   const disciplines=new Set();
   for(const phase of d.phases){
    const saved=await phases.create(actor,p.id,{name:phase.name,forecast_start:phase.start,forecast_finish:phase.finish,reason:why},childOperation(op,'phase/'+phase.key));result.phases++;result.phase_order.push(saved.id);
    if(phase.plan_items){
     await plan.create(actor,p.id,{phase_id:saved.id,kind:'work_package',name:tpl.work_label+' — '+phase.name,forecast_start:phase.start,forecast_finish:phase.finish,reason:why},childOperation(op,'work/'+phase.key));
     await plan.create(actor,p.id,{phase_id:saved.id,kind:'milestone',name:tpl.milestone_label+' — '+phase.name,forecast_finish:phase.finish,reason:why},childOperation(op,'milestone/'+phase.key));result.plan_items+=2;
    }
    for(const x of phase.deliverables){await docs.register(actor,p.id,{phase_id:saved.id,code:x.code,title:x.title,discipline:x.discipline},childOperation(op,'deliverable/'+x.key));disciplines.add(x.discipline);result.deliverables++}
   }
   if(d.qa)for(const discipline of [...disciplines].sort()){
    await config.saveTemplate(actor,p.id,null,{expected_revision:0,title:tpl.qa_title+' / '+discipline,discipline,items:tpl.qa_items,reason:why},childOperation(op,'qa/'+discipline));result.qa_templates++;
   }
   await c.query('INSERT INTO '+schema+'.setup_receipts(project_id,actor_id,operation_id,request_hash,template_key,template_version,result) VALUES($1,$2,$3,$4,$5,1,$6)',[p.id,actor,op,hash,tpl.key,JSON.stringify(result)]);
   return result
  })
 }
}
export async function executionSetupRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/setup$/);if(!m)throw missing();
 if(method==='GET')return service.get(actor,m[1],url.searchParams.get('locale')??'en');
 if(method==='POST')return service.apply(actor,m[1],await body(),operationId);
 throw missing()
}
