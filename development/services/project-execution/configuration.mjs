// K-owned operational metadata and reusable QA checklist versions.
// All metadata explicitly project-visible. No contract data, permission grants or approvals.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV4,uuid,actorId,ver,str,reason,exact,digest,invalidate,bad,missing,conflict,unavailable,one,page,readLimit,writeConflict} from './v4-common.mjs';
const nullable=(v,n)=>v===null?null:str(v,n);
const pCols='project_id,revision,project_type,location_label,service_scope,note,actor_id,reason,recorded_at';
const tCols='id,project_id,template_id,revision,title,discipline,items,actor_id,reason,recorded_at';
const time=v=>new Date(v).toISOString();
const profileDto=r=>r?{...Object.fromEntries(pCols.split(',').map(k=>[k,r[k]])),revision:ver(Number(r.revision)),recorded_at:time(r.recorded_at)}:null;
const templateDto=r=>({...Object.fromEntries(tCols.split(',').map(k=>[k,r[k]])),revision:ver(Number(r.revision)),recorded_at:time(r.recorded_at)});
export async function accessV6(c,actor,project,write=false){
 const p=await accessV4(c,actor,project,{write,manager:write});
 const v=(await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',');
 if(!['1,2,3,4,5,6','1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes(v))throw unavailable();return p
}
async function currentProfile(c,p){return one(c,'SELECT '+pCols+' FROM dice_project_execution.profile_versions WHERE project_id=$1 ORDER BY revision DESC LIMIT 1',[p])}
async function currentTemplate(c,p,id){return one(c,'SELECT '+tCols+' FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND template_id=$2 ORDER BY revision DESC LIMIT 1',[p,id])}
function templateInput(d){
 exact(d,['expected_revision','title','discipline','items','reason']);
 if(!Array.isArray(d.items)||d.items.length<1||d.items.length>50)throw bad();
 const seen=new Set(),items=d.items.map(x=>{
  exact(x,['code','label','required']);
  const code=str(x.code,80);if(seen.has(code.toLowerCase())||typeof x.required!=='boolean')throw bad();seen.add(code.toLowerCase());
  return {code,label:str(x.label,240),required:x.required}
 });
 if(!items.some(x=>x.required))throw bad();
 return {expected_revision:ver(d.expected_revision,0),title:str(d.title,200),discipline:str(d.discipline,80),items,reason:reason(d.reason)}
}
// Used only in the same authorized review transaction. Exact project, current
// template version and full code set. Required checks cannot be N/A.
export async function validateTemplateReview(c,p,version,checklist,discipline){
 const t=await one(c,'SELECT '+tCols+' FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND id=$2',[p,uuid(version)]);
 if(!t)throw missing();
 const latest=await currentTemplate(c,p,t.template_id);if(latest.id!==t.id)throw conflict();
 if(t.discipline.toLowerCase()!==discipline.toLowerCase())throw bad();
 const results=new Map(checklist.map(x=>[x.code,x.result]));
 if(results.size!==t.items.length||t.items.some(x=>!results.has(x.code)||x.required&&results.get(x.code)==='not_applicable'))throw bad();
 return t.id
}
export function createExecutionConfiguration(pool,{transaction=null}={}){
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5})),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  profile:(actor,project)=>tx(async c=>{
   const p=await accessV6(c,actor,project);return {project_id:p.id,code:p.code,name:p.name,registry_revision:Number(p.revision),role:p.role,archived_at:p.archived_at?time(p.archived_at):null,profile:profileDto(await currentProfile(c,p.id))}
  }),
  saveProfile:async(actor,project,raw,operation)=>{
   exact(raw,['expected_revision','project_type','location_label','service_scope','note','reason']);
   const input={expected_revision:ver(raw.expected_revision,0),project_type:nullable(raw.project_type,100),location_label:nullable(raw.location_label,200),service_scope:nullable(raw.service_scope,2000),note:nullable(raw.note,1000),reason:reason(raw.reason)},op=uuid(operation);
   return write(async c=>{
    const p=await accessV6(c,actor,project,true),hash=digest({project:p.id,input});
    const old=await one(c,'SELECT '+pCols+',request_hash FROM dice_project_execution.profile_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();return profileDto(old)}
    const current=await currentProfile(c,p.id);if(Number(current?.revision??0)!==input.expected_revision)throw conflict();
    const r=await one(c,'INSERT INTO dice_project_execution.profile_versions(project_id,revision,project_type,location_label,service_scope,note,actor_id,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+pCols,[p.id,input.expected_revision+1,input.project_type,input.location_label,input.service_scope,input.note,actor,input.reason,op,hash]);
    await invalidate(c,p.id);return profileDto(r)
   })
  },
  profileHistory:(actor,project,{limit=20,before=null}={})=>tx(async c=>{
   const p=await accessV6(c,actor,project);if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();if(before!==null)ver(before);
   const {rows}=await c.query('SELECT '+pCols+' FROM dice_project_execution.profile_versions WHERE project_id=$1 AND ($2::bigint IS NULL OR revision<$2) ORDER BY revision DESC LIMIT $3',[p.id,before,limit+1]);
   const items=rows.slice(0,limit).map(profileDto);return {items,next_cursor:rows.length>limit?String(items.at(-1).revision):null}
  }),
  saveTemplate:async(actor,project,id,raw,operation)=>{
   const templateId=id===null?null:uuid(id),input=templateInput(raw),op=uuid(operation);
   return write(async c=>{
    const p=await accessV6(c,actor,project,true),hash=digest({project:p.id,templateId,input});
    const old=await one(c,'SELECT '+tCols+',request_hash FROM dice_project_execution.qa_template_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(old){if(old.project_id!==p.id||old.request_hash!==hash)throw conflict();return templateDto(old)}
    let target=templateId;
    if(target===null){if(input.expected_revision!==0)throw conflict();target=(await one(c,'INSERT INTO dice_project_execution.qa_templates(project_id,created_by) VALUES($1,$2) RETURNING id',[p.id,actor])).id}
    else{const current=await currentTemplate(c,p.id,target);if(!current)throw missing();if(Number(current.revision)!==input.expected_revision)throw conflict()}
    const r=await one(c,'INSERT INTO dice_project_execution.qa_template_versions(project_id,template_id,revision,title,discipline,items,actor_id,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+tCols,[p.id,target,input.expected_revision+1,input.title,input.discipline,JSON.stringify(input.items),actor,input.reason,op,hash]);
    await invalidate(c,p.id);return templateDto(r)
   })
  },
  templates:(actor,project,opts)=>tx(async c=>{
   const p=await accessV6(c,actor,project),{limit,after}=page(opts);
   const {rows}=await c.query('SELECT id FROM dice_project_execution.qa_templates WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
   const items=[];for(const r of rows.slice(0,limit))items.push(templateDto(await currentTemplate(c,p.id,r.id)));
   return {items,next_cursor:rows.length>limit?rows[limit-1].id:null}
  }),
  templateVersion:(actor,project,id)=>tx(async c=>{
   const p=await accessV6(c,actor,project),r=await one(c,'SELECT '+tCols+' FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND id=$2',[p.id,uuid(id)]);if(!r)throw missing();return templateDto(r)
  }),
  reviewTemplate:(actor,project,id)=>tx(async c=>{
   const p=await accessV6(c,actor,project),r=await one(c,'SELECT template_version_id FROM dice_project_execution.qa_review_template_refs WHERE project_id=$1 AND review_id=$2',[p.id,uuid(id)]);
   if(!await one(c,'SELECT 1 FROM dice_project_execution.deliverable_reviews WHERE project_id=$1 AND id=$2',[p.id,uuid(id)]))throw missing();
   return {template_version:r?templateDto(await one(c,'SELECT '+tCols+' FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND id=$2',[p.id,r.template_version_id])):null}
  })
 })
}
export async function executionConfigurationRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(profile|qa-templates|qa-template-versions|qa-review-templates)(?:\/([^/]+))?$/);if(!m)throw missing();
 const [,p,k,id]=m;
 if(k==='profile'){
  if(method==='GET'&&!id)return service.profile(actor,p);
  if(method==='PATCH'&&!id)return service.saveProfile(actor,p,await body(),operationId);
  if(method==='GET'&&id==='history'){const {limit}=readLimit(url.searchParams),b=url.searchParams.get('before');if(b!==null&&!/^[1-9][0-9]*$/.test(b))throw bad();return service.profileHistory(actor,p,{limit,before:b===null?null:ver(Number(b))})}
 }
 if(k==='qa-templates'){
  if(method==='GET'&&!id)return service.templates(actor,p,readLimit(url.searchParams));
  if(method==='POST'&&!id)return service.saveTemplate(actor,p,null,await body(),operationId);
  if(method==='PATCH'&&id)return service.saveTemplate(actor,p,id,await body(),operationId)
 }
 if(k==='qa-template-versions'&&method==='GET'&&id)return service.templateVersion(actor,p,id);
 if(k==='qa-review-templates'&&method==='GET'&&id)return service.reviewTemplate(actor,p,id);
 throw missing()
}
