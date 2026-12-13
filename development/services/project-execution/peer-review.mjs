// Independent review assignments: manager designates another active member for the exact revision.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV4,uuid,actorId,ver,str,reason,exact,digest,invalidate,bad,missing,conflict,denied,unavailable,one,writeConflict} from './v4-common.mjs';
export async function accessV7(c,actor,project,{write=false,manager=false}={}){
 const p=await accessV4(c,actor,project,{write,manager});
 if(!['1,2,3,4,5,6,7','1,2,3,4,5,6,7,8'].includes((await c.query('SELECT version FROM dice_project_execution.schema_version ORDER BY version')).rows.map(x=>Number(x.version)).join(',')))throw unavailable();
 return p
}
const cols='project_id,deliverable_id,revision_id,assignment_version,reviewer_id,template_version_id,assigned_by,reason,recorded_at';
const dto=r=>r?{...Object.fromEntries(cols.split(',').map(k=>[k,r[k]])),assignment_version:ver(Number(r.assignment_version)),recorded_at:new Date(r.recorded_at).toISOString()}:null;
export async function peerCurrent(c,p,rid){return one(c,'SELECT '+cols+' FROM dice_project_execution.peer_review_assignments WHERE project_id=$1 AND revision_id=$2 ORDER BY assignment_version DESC LIMIT 1',[p,rid])}
async function currentRevision(c,p,id,rid){
 const r=await one(c,'SELECT r.id,r.registered_by,d.discipline FROM dice_project_execution.deliverables d JOIN LATERAL (SELECT id,registered_by FROM dice_project_execution.deliverable_revisions WHERE project_id=d.project_id AND deliverable_id=d.id ORDER BY revision_no DESC LIMIT 1) r ON true WHERE d.project_id=$1 AND d.id=$2',[p,id]);
 if(!r)throw missing();if(r.id!==rid)throw conflict();return r
}
async function activeMember(c,p,who){return one(c,'SELECT 1 FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND m.user_id=$2 AND e.enabled=1',[p,who])}
export async function assertPeerReviewer(c,p,actor,doc,rev,input){
 const a=await peerCurrent(c,p.id,rev.id);
 if(!a?.reviewer_id||a.reviewer_id!==actor||rev.registered_by===actor||Number(a.assignment_version)!==input.assignment_version)throw denied();
 if(a.template_version_id!==input.template_version_id)throw conflict();
 return a
}
export function createExecutionPeerReview(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  get:(actor,project,doc,rid)=>tx(async c=>{
   const p=await accessV7(c,actor,project);await currentRevision(c,p.id,uuid(doc),uuid(rid));
   const a=await peerCurrent(c,p.id,rid);
   const active=!!(a?.reviewer_id&&await activeMember(c,p.id,a.reviewer_id));
   return {assignment:dto(a),reviewer_active:active,can_record:active&&a.reviewer_id===actor&&!p.archived_at,release_authorized:false}
  }),
  assign:async(actor,project,doc,rid,raw,operation)=>{
   exact(raw,['expected_assignment_version','reviewer_id','template_version_id','reason']);
   const d=uuid(doc),r=uuid(rid),input={expected_assignment_version:ver(raw.expected_assignment_version,0),reviewer_id:raw.reviewer_id===null?null:str(raw.reviewer_id,200),template_version_id:raw.template_version_id===null?null:uuid(raw.template_version_id),reason:reason(raw.reason)},op=uuid(operation);
   if((input.reviewer_id===null)!==(input.template_version_id===null))throw bad();
   return write(async c=>{
    const p=await accessV7(c,actor,project,{write:true,manager:true}),rev=await currentRevision(c,p.id,d,r);
    if(input.reviewer_id!==null){
     if(input.reviewer_id===actor||input.reviewer_id===rev.registered_by)throw denied();
     if(!await activeMember(c,p.id,input.reviewer_id))throw missing();
     const t=await one(c,'SELECT id,discipline,revision,template_id FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND id=$2',[p.id,input.template_version_id]);
     if(!t)throw missing();if(t.discipline.toLowerCase()!==rev.discipline.toLowerCase())throw bad();
     const latest=await one(c,'SELECT id FROM dice_project_execution.qa_template_versions WHERE project_id=$1 AND template_id=$2 ORDER BY revision DESC LIMIT 1',[p.id,t.template_id]);if(latest.id!==t.id)throw conflict()
    }
    const hash=digest({project:p.id,deliverable:d,revision:r,input}),prior=await one(c,'SELECT '+cols+',request_hash FROM dice_project_execution.peer_review_assignments WHERE assigned_by=$1 AND operation_id=$2',[actor,op]);
    if(prior){if(prior.project_id!==p.id||prior.request_hash!==hash)throw conflict();return dto(prior)}
    const current=await peerCurrent(c,p.id,r);if(Number(current?.assignment_version??0)!==input.expected_assignment_version)throw conflict();
    if(!current&&input.reviewer_id===null)throw conflict();
    const saved=await one(c,'INSERT INTO dice_project_execution.peer_review_assignments(project_id,deliverable_id,revision_id,assignment_version,reviewer_id,template_version_id,assigned_by,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+cols,[p.id,d,r,input.expected_assignment_version+1,input.reviewer_id,input.template_version_id,actor,input.reason,op,hash]);
    await invalidate(c,p.id);return dto(saved)
   })
  }
 })
}
export async function executionPeerReviewRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/deliverables\/([^/]+)\/revisions\/([^/]+)\/peer-review$/);if(!m)throw missing();
 if(method==='GET')return service.get(actor,m[1],m[2],m[3]);
 if(method==='PATCH')return service.assign(actor,m[1],m[2],m[3],await body(),operationId);
 throw missing()
}
