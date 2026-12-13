// Independent project-local issue/RFI/risk/nonconformity history, no automatic Tasks or acceptance.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV4,uuid,actorId,ver,str,date,exact,digest,invalidate,bad,missing,conflict,denied,fail,one,page,readLimit,writeConflict} from './v4-common.mjs';
const kinds=['issue','risk','rfi','nonconformity'],states=['open','in_progress','resolved','verified','cancelled'],severities=['low','normal','high','critical'];
const rootCols='id,project_id,deliverable_revision_id,node_id,kind,raised_by,raised_at';
const versionCols='revision,title,description,severity,state,owner_id,due_date::text AS due_date,resolution_note,actor_id,recorded_at,reason';
const rootDto=r=>({id:r.id,project_id:r.project_id,deliverable_revision_id:r.deliverable_revision_id,node_id:r.node_id,kind:r.kind,raised_by:r.raised_by,raised_at:new Date(r.raised_at).toISOString()});
const vDto=r=>({revision:ver(Number(r.revision)),title:r.title,description:r.description,severity:r.severity,state:r.state,owner_id:r.owner_id,due_date:r.due_date,resolution_note:r.resolution_note,actor_id:r.actor_id,recorded_at:new Date(r.recorded_at).toISOString(),reason:r.reason});
async function root(c,p,id){const r=await one(c,'SELECT '+rootCols+' FROM dice_project_execution.issues WHERE project_id=$1 AND id=$2',[p,id]);if(!r)throw missing();return r}
async function latest(c,p,id){const r=await one(c,'SELECT '+versionCols+' FROM dice_project_execution.issue_versions WHERE project_id=$1 AND issue_id=$2 ORDER BY revision DESC LIMIT 1',[p,id]);if(!r)throw fail(503,'Issue history unavailable');return r}
async function references(c,p,d,node){
 if(d&&!await one(c,'SELECT 1 FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND id=$2',[p,d]))throw missing();
 if(node&&!await one(c,'SELECT 1 FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=$2',[p,node]))throw missing()
}
async function assignee(c,p,id){
 if(id===null)return;
 if(!await one(c,'SELECT 1 FROM dice_tasks.project_members m JOIN public.employee_profiles e ON e.user_id=m.user_id WHERE m.project_id=$1 AND m.user_id=$2 AND e.enabled=1',[p,id]))throw missing()
}
function data(raw,create){
 const keys=['title','description','severity','owner_id','due_date','reason'];
 exact(raw,create?[...keys,'kind','deliverable_revision_id','node_id']:[...keys,'state','resolution_note','expected_revision']);
 if(!severities.includes(raw.severity))throw bad();
 const base={title:str(raw.title,240),description:str(raw.description,2000,true),severity:raw.severity,owner_id:raw.owner_id===null?null:str(raw.owner_id,200),due_date:date(raw.due_date),reason:str(raw.reason,500)};
 if(create){if(!kinds.includes(raw.kind))throw bad();return {...base,kind:raw.kind,deliverable_revision_id:raw.deliverable_revision_id===null?null:uuid(raw.deliverable_revision_id),node_id:raw.node_id===null?null:uuid(raw.node_id),state:'open',resolution_note:null}}
 if(!states.includes(raw.state))throw bad();
 const resolution_note=raw.resolution_note===null?null:str(raw.resolution_note,1000);
 if(['resolved','verified'].includes(raw.state)!==(resolution_note!==null))throw bad();
 return {...base,state:raw.state,resolution_note,expected_revision:ver(raw.expected_revision)}
}
function authorizeChange(p,actor,r,old,input){
 // A member may work on an issue they own or raised, but cannot assign other
 // employees, change severity, verify/cancel, or reopen a terminal disposition.
 if(p.role!=='manager'){
  if(actor!==old.owner_id&&actor!==r.raised_by)throw denied();
  if(input.owner_id!==old.owner_id||input.severity!==old.severity||input.due_date!==old.due_date||['verified','cancelled'].includes(input.state)||['verified','cancelled'].includes(old.state))throw denied()
 }
 const transitions={open:['open','in_progress','resolved','cancelled'],in_progress:['open','in_progress','resolved','cancelled'],resolved:['resolved','in_progress','verified','cancelled'],verified:['in_progress'],cancelled:['open']};
 if(!transitions[old.state]?.includes(input.state))throw conflict();
 if(input.state==='verified'&&old.state!=='resolved')throw conflict();
 if(input.state==='verified'&&(input.resolution_note!==old.resolution_note||input.owner_id!==old.owner_id||input.title!==old.title||input.description!==old.description||input.severity!==old.severity||input.due_date!==old.due_date))throw conflict()
}
async function receipt(c,p,actor,op,fp){
 const r=await one(c,'SELECT issue_id,project_id,request_hash,'+versionCols+' FROM dice_project_execution.issue_versions WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(!r)return null;if(r.project_id!==p||r.request_hash!==fp)throw conflict();return {...rootDto(await root(c,p,r.issue_id)),...vDto(r)}
}
async function append(c,p,id,actor,rev,input,op,fp){
 const r=await one(c,'INSERT INTO dice_project_execution.issue_versions(project_id,issue_id,revision,title,description,severity,state,owner_id,due_date,resolution_note,actor_id,reason,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING '+versionCols,[p,id,rev,input.title,input.description,input.severity,input.state,input.owner_id,input.due_date,input.resolution_note,actor,input.reason,op,fp]);
 await invalidate(c,p);return {...rootDto(await root(c,p,id)),...vDto(r)}
}
export function createExecutionIssues(pool){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5}),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  create:async(actor,project,raw,operation)=>{
   const input=data(raw,true),op=uuid(operation);
   return write(async c=>{
    const p=await accessV4(c,actor,project,{write:true});
    if(p.role!=='manager'&&input.owner_id!==null&&input.owner_id!==actor)throw denied();
    await references(c,p.id,input.deliverable_revision_id,input.node_id);await assignee(c,p.id,input.owner_id);
    const fp=digest({project:p.id,input}),old=await receipt(c,p.id,actor,op,fp);if(old)return old;
    const r=await one(c,'INSERT INTO dice_project_execution.issues(project_id,deliverable_revision_id,node_id,kind,raised_by) VALUES($1,$2,$3,$4,$5) RETURNING id',[p.id,input.deliverable_revision_id,input.node_id,input.kind,actor]);
    return append(c,p.id,r.id,actor,1,input,op,fp)
   })
  },
  update:async(actor,project,id,raw,operation)=>{
   const input=data(raw,false),issue=uuid(id),op=uuid(operation);
   return write(async c=>{
    const p=await accessV4(c,actor,project,{write:true}),r=await root(c,p.id,issue),old=await latest(c,p.id,issue),fp=digest({project:p.id,issue,input});
    // Re-evaluate current owner/manager authority even for retries. The
    // receipt is not a grant to an actor who no longer owns the issue.
    if(p.role!=='manager'&&((actor!==old.owner_id&&actor!==r.raised_by)||['verified','cancelled'].includes(input.state)||input.owner_id!==old.owner_id||input.severity!==old.severity||input.due_date!==old.due_date||['verified','cancelled'].includes(old.state)))throw denied();
    const prior=await receipt(c,p.id,actor,op,fp);if(prior)return prior;
    if(Number(old.revision)!==input.expected_revision)throw conflict();
    authorizeChange(p,actor,r,old,input);await assignee(c,p.id,input.owner_id);
    return append(c,p.id,issue,actor,input.expected_revision+1,input,op,fp)
   })
  },
  list:(actor,project,opts)=>tx(async c=>{
   const p=await accessV4(c,actor,project),{limit,after}=page(opts);
   const {rows}=await c.query('SELECT '+rootCols+' FROM dice_project_execution.issues WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
   const items=[];for(const r of rows.slice(0,limit))items.push({...rootDto(r),...vDto(await latest(c,p.id,r.id))});
   return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
  }),
  history:(actor,project,id,{limit=20,before=null}={})=>tx(async c=>{
   const p=await accessV4(c,actor,project),issue=uuid(id);await root(c,p.id,issue);
   if(!Number.isSafeInteger(limit)||limit<1||limit>50)throw bad();if(before!==null)ver(before);
   const {rows}=await c.query('SELECT '+versionCols+' FROM dice_project_execution.issue_versions WHERE project_id=$1 AND issue_id=$2 AND ($3::bigint IS NULL OR revision<$3) ORDER BY revision DESC LIMIT $4',[p.id,issue,before,limit+1]);
   const items=rows.slice(0,limit).map(vDto);return {items,next_cursor:rows.length>limit?String(items[limit-1].revision):null}
  })
 })
}
export async function executionIssueRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);
 const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/issues(?:\/([^/]+))?(?:\/(history))?$/);if(!m)throw missing();
 const [,p,id,h]=m;
 if(method==='GET'&&!id)return service.list(actor,p,readLimit(url.searchParams));
 if(method==='POST'&&!id)return service.create(actor,p,await body(),operationId);
 if(method==='PATCH'&&id&&!h)return service.update(actor,p,id,await body(),operationId);
 if(method==='GET'&&h){const opts=readLimit(url.searchParams),b=url.searchParams.get('before');if(b!==null&&!/^[1-9][0-9]*$/.test(b))throw bad();return service.history(actor,p,id,{limit:opts.limit,before:b===null?null:ver(Number(b))})}
 throw missing()
}
