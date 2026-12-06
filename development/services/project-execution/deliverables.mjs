// Project-local declared revision register. No file access, issuance or contract approval.
import {withPgTransaction} from '../postgres-workspace.mjs';
import {accessV6,validateTemplateReview} from './configuration.mjs';
import {accessV7,peerCurrent,assertPeerReviewer} from './peer-review.mjs';
import {accessV4,uuid,actorId,ver,hex,str,exact,digest,invalidate,bad,missing,conflict,fail,one,page,readLimit,writeConflict} from './v4-common.mjs';
const dCols='id,project_id,phase_id,code,title,discipline,registered_by,registered_at';
const rCols='id,project_id,deliverable_id,revision_no,revision_label,declared_sha256,note,registered_by,registered_at';
const qCols='id,project_id,deliverable_id,revision_id,decision_no,outcome,checklist,note,reviewer_id,reviewed_at';
const stamp=v=>new Date(v).toISOString();
const dDto=r=>({id:r.id,project_id:r.project_id,phase_id:r.phase_id,code:r.code,title:r.title,discipline:r.discipline,registered_by:r.registered_by,registered_at:stamp(r.registered_at)});
const rDto=r=>({id:r.id,project_id:r.project_id,deliverable_id:r.deliverable_id,revision_no:ver(Number(r.revision_no)),revision_label:r.revision_label,declared_sha256:r.declared_sha256,note:r.note,registered_by:r.registered_by,registered_at:stamp(r.registered_at),source_verification:'unverified'});
const qDto=r=>({id:r.id,project_id:r.project_id,deliverable_id:r.deliverable_id,revision_id:r.revision_id,decision_no:ver(Number(r.decision_no)),outcome:r.outcome,checklist:r.checklist,note:r.note,reviewer_id:r.reviewer_id,reviewed_at:stamp(r.reviewed_at),scope:'internal_recorded_review',release_authorized:false});
const pDto=r=>({id:r.id,project_id:r.project_id,packet_name:r.packet_name,manifest:r.manifest,manifest_hash:r.manifest_hash,created_by:r.created_by,created_at:stamp(r.created_at),status:'internal_candidate',release_authorized:false});
async function deliverable(c,p,id){const r=await one(c,'SELECT '+dCols+' FROM dice_project_execution.deliverables WHERE project_id=$1 AND id=$2',[p,id]);if(!r)throw missing();return r}
async function latestRevision(c,p,id){return one(c,'SELECT '+rCols+' FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND deliverable_id=$2 ORDER BY revision_no DESC LIMIT 1',[p,id])}
async function revision(c,p,id,rid){const r=await one(c,'SELECT '+rCols+' FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND deliverable_id=$2 AND id=$3',[p,id,rid]);if(!r)throw missing();return r}
async function latestReview(c,p,rid){return one(c,'SELECT '+qCols+' FROM dice_project_execution.deliverable_reviews WHERE project_id=$1 AND revision_id=$2 ORDER BY decision_no DESC LIMIT 1',[p,rid])}
async function replay(c,table,actorField,actor,op,p,fp){
 // table and actorField are trusted constants from callers.
 const r=await one(c,'SELECT * FROM dice_project_execution.'+table+' WHERE '+actorField+'=$1 AND operation_id=$2',[actor,op]);
 if(r&&(r.project_id!==p||r.request_hash!==fp))throw conflict();return r
}
function checkItems(raw,outcome){
 if(!Array.isArray(raw)||raw.length<1||raw.length>50)throw bad();
 const seen=new Set();
 const items=raw.map(x=>{
  exact(x,['code','result','note']);const code=str(x.code,80),result=x.result,note=str(x.note,500,true);
  if(seen.has(code.toLowerCase())||!['pass','fail','not_applicable'].includes(result)||result!=='pass'&&!note)throw bad();
  seen.add(code.toLowerCase());return {code,result,note}
 });
 if(outcome==='pass'&&(items.some(x=>x.result==='fail')||!items.some(x=>x.result==='pass')))throw bad();
 if(outcome!=='pass'&&!items.some(x=>x.result==='fail'))throw bad();
 return items
}
async function currentSummary(c,p,r){
 const latest=await latestRevision(c,p,r.id),q=latest?await latestReview(c,p,latest.id):null;
 return {...dDto(r),current_revision:latest?rDto(latest):null,current_review:q?qDto(q):null,review_state:q?q.outcome:latest?'pending':'not_registered',release_authorized:false}
}
async function peerSchema(c){return (await one(c,"SELECT to_regclass('dice_project_execution.peer_review_assignments') IS NOT NULL AS ready")).ready}
async function packetManifest(c,p,items){
 const entries=[];
 for(const x of items){
  const d=await deliverable(c,p,x.deliverable_id),r=await revision(c,p,d.id,x.revision_id),current=await latestRevision(c,p,d.id);
  if(current.id!==r.id)throw conflict();
  const q=await latestReview(c,p,r.id);
  if(!q||q.id!==x.review_id)throw conflict();
  if(q.outcome!=='pass')throw fail(422,'Internal review has not passed');
  if(await peerSchema(c)){
   const a=await peerCurrent(c,p,r.id);
   if(a){
    if(a.reviewer_id){
     const ok=await one(c,'SELECT 1 FROM dice_project_execution.peer_review_refs pr JOIN dice_tasks.project_members m ON m.project_id=pr.project_id AND m.user_id=$5 JOIN public.employee_profiles e ON e.user_id=m.user_id AND e.enabled=1 WHERE pr.project_id=$1 AND pr.revision_id=$2 AND pr.review_id=$3 AND pr.assignment_version=$4',[p,r.id,q.id,a.assignment_version,a.reviewer_id]);
     if(!ok)throw fail(422,'Current independent review required');
    }else if(!await one(c,'SELECT 1 FROM dice_project_execution.deliverable_reviews q JOIN dice_project_execution.peer_review_assignments a ON a.project_id=q.project_id AND a.revision_id=q.revision_id AND a.assignment_version=$3 WHERE q.project_id=$1 AND q.id=$2 AND q.reviewed_at>=a.recorded_at',[p,q.id,a.assignment_version]))throw fail(422,'Review after assignment cancellation required');
   }
  }
  const blocker=await one(c,"SELECT EXISTS(SELECT 1 FROM dice_project_execution.issues i JOIN dice_project_execution.deliverable_revisions dr ON dr.project_id=i.project_id AND dr.id=i.deliverable_revision_id JOIN LATERAL (SELECT state FROM dice_project_execution.issue_versions v WHERE v.project_id=i.project_id AND v.issue_id=i.id ORDER BY revision DESC LIMIT 1) v ON true WHERE i.project_id=$1 AND dr.deliverable_id=$2 AND v.state NOT IN ('verified','cancelled')) AS blocked",[p,d.id]);
  if(blocker.blocked)throw fail(422,'Unresolved linked issue');
  entries.push({deliverable_id:d.id,code:d.code,title:d.title,discipline:d.discipline,revision_id:r.id,revision_no:ver(Number(r.revision_no)),revision_label:r.revision_label,declared_sha256:r.declared_sha256,review_id:q.id,decision_no:ver(Number(q.decision_no)),source_verification:'unverified'});
 }
 return {format:1,project_id:p,items:entries,purpose:'internal_candidate',release_authorized:false}
}
export function createExecutionDeliverables(pool,{transaction=null}={}){
 const tx=transaction??(fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE',maxAttempts:5})),write=fn=>writeConflict(tx,fn);
 return Object.freeze({
  register:async(actor,project,raw,operation)=>{
   exact(raw,['phase_id','code','title','discipline']);
   const input={phase_id:raw.phase_id===null?null:uuid(raw.phase_id),code:str(raw.code,80),title:str(raw.title,240),discipline:str(raw.discipline,80)},op=uuid(operation);
   return write(async c=>{
    const p=await accessV4(c,actor,project,{write:true,manager:true}),fp=digest({project:p.id,input});
    const old=await replay(c,'deliverables','registered_by',actor,op,p.id,fp);if(old)return dDto(old);
    if(input.phase_id&&!await one(c,'SELECT 1 FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2 AND state<>\'retired\'',[p.id,input.phase_id]))throw missing();
    const r=await one(c,'INSERT INTO dice_project_execution.deliverables(project_id,phase_id,code,title,discipline,registered_by,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING '+dCols,[p.id,input.phase_id,input.code,input.title,input.discipline,actor,op,fp]);
    await invalidate(c,p.id);return dDto(r)
   })
  },
  addRevision:async(actor,project,id,raw,operation)=>{
   exact(raw,['expected_revision_no','revision_label','declared_sha256','note']);
   const d=uuid(id),input={expected_revision_no:ver(raw.expected_revision_no,0),revision_label:str(raw.revision_label,80),declared_sha256:raw.declared_sha256===null?null:hex(raw.declared_sha256),note:str(raw.note,500)},op=uuid(operation);
   return write(async c=>{
    const p=await accessV4(c,actor,project,{write:true,manager:true});await deliverable(c,p.id,d);
    const fp=digest({project:p.id,deliverable:d,input}),old=await replay(c,'deliverable_revisions','registered_by',actor,op,p.id,fp);if(old)return rDto(old);
    const current=await latestRevision(c,p.id,d);
    if(Number(current?.revision_no??0)!==input.expected_revision_no)throw conflict();
    const r=await one(c,'INSERT INTO dice_project_execution.deliverable_revisions(project_id,deliverable_id,revision_no,revision_label,declared_sha256,note,registered_by,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING '+rCols,[p.id,d,input.expected_revision_no+1,input.revision_label,input.declared_sha256,input.note,actor,op,fp]);
    await invalidate(c,p.id);return rDto(r)
   })
  },
  review:async(actor,project,id,rid,raw,operation)=>{
   const templated=raw!==null&&typeof raw==='object'&&Object.hasOwn(raw,'template_version_id');
   const peer=raw!==null&&typeof raw==='object'&&Object.hasOwn(raw,'assignment_version');if(peer&&!templated)throw bad();
   exact(raw,['expected_decision_no','outcome','checklist','note',...(templated?['template_version_id']:[]),...(peer?['assignment_version']:[])]);
   if(!['pass','rework','reject'].includes(raw.outcome))throw bad();
   const d=uuid(id),v=uuid(rid),input={expected_decision_no:ver(raw.expected_decision_no,0),outcome:raw.outcome,checklist:checkItems(raw.checklist,raw.outcome),note:str(raw.note,500),...(templated?{template_version_id:uuid(raw.template_version_id)}:{}),...(peer?{assignment_version:ver(raw.assignment_version)}:{})},op=uuid(operation);
   return write(async c=>{
    const p=peer?await accessV7(c,actor,project,{write:true}):templated?await accessV6(c,actor,project,true):await accessV4(c,actor,project,{write:true,manager:true});const doc=await deliverable(c,p.id,d),rev=await revision(c,p.id,d,v);
    const current=await latestRevision(c,p.id,d);if(current.id!==v)throw conflict();
    if(peer)await assertPeerReviewer(c,p,actor,doc,rev,input);else if(await peerSchema(c)&&(await peerCurrent(c,p.id,v))?.reviewer_id)throw fail(403,'Assigned independent reviewer required');
    const fp=digest({project:p.id,deliverable:d,revision:v,input}),old=await replay(c,'deliverable_reviews','reviewer_id',actor,op,p.id,fp);if(old)return qDto(old);
    const q=await latestReview(c,p.id,v);if(Number(q?.decision_no??0)!==input.expected_decision_no)throw conflict();
    if(templated)await validateTemplateReview(c,p.id,input.template_version_id,input.checklist,doc.discipline);
    const r=await one(c,'INSERT INTO dice_project_execution.deliverable_reviews(project_id,deliverable_id,revision_id,decision_no,outcome,checklist,note,reviewer_id,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING '+qCols,[p.id,d,v,input.expected_decision_no+1,input.outcome,JSON.stringify(input.checklist),input.note,actor,op,fp]);
    if(templated)await c.query('INSERT INTO dice_project_execution.qa_review_template_refs(project_id,deliverable_id,revision_id,review_id,template_version_id) VALUES($1,$2,$3,$4,$5)',[p.id,d,v,r.id,input.template_version_id]);
    if(peer)await c.query('INSERT INTO dice_project_execution.peer_review_refs(project_id,deliverable_id,revision_id,review_id,assignment_version) VALUES($1,$2,$3,$4,$5)',[p.id,d,v,r.id,input.assignment_version]);
    await invalidate(c,p.id);return qDto(r)
   })
  },
  list:(actor,project,opts)=>tx(async c=>{
   const p=await accessV4(c,actor,project),{limit,after}=page(opts);
   const {rows}=await c.query('SELECT '+dCols+' FROM dice_project_execution.deliverables WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
   const items=[];for(const row of rows.slice(0,limit))items.push(await currentSummary(c,p.id,row));
   return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
  }),
  history:(actor,project,id,opts)=>tx(async c=>{
   const p=await accessV4(c,actor,project),d=uuid(id),{limit,after}=page(opts);await deliverable(c,p.id,d);
   const {rows}=await c.query('SELECT '+rCols+' FROM dice_project_execution.deliverable_revisions WHERE project_id=$1 AND deliverable_id=$2 AND ($3::uuid IS NULL OR id>$3) ORDER BY id LIMIT $4',[p.id,d,after,limit+1]);
   const items=[];for(const r of rows.slice(0,limit)){const q=await latestReview(c,p.id,r.id);items.push({...rDto(r),latest_review:q?qDto(q):null})}
   return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
  }),
  reviewHistory:(actor,project,id,rid,opts)=>tx(async c=>{
   const p=await accessV4(c,actor,project),d=uuid(id),v=uuid(rid),{limit,after}=page(opts);await revision(c,p.id,d,v);
   const {rows}=await c.query('SELECT '+qCols+' FROM dice_project_execution.deliverable_reviews WHERE project_id=$1 AND revision_id=$2 AND ($3::uuid IS NULL OR id>$3) ORDER BY id LIMIT $4',[p.id,v,after,limit+1]);
   const items=rows.slice(0,limit).map(qDto);return {items,next_cursor:rows.length>limit?items[limit-1].id:null}
  }),
  preparePacket:async(actor,project,raw,operation)=>{
   exact(raw,['name','items']);if(!Array.isArray(raw.items)||raw.items.length<1||raw.items.length>50)throw bad();
   const input={name:str(raw.name,240),items:raw.items.map(x=>{exact(x,['deliverable_id','revision_id','review_id']);return {deliverable_id:uuid(x.deliverable_id),revision_id:uuid(x.revision_id),review_id:uuid(x.review_id)}}).sort((a,b)=>a.deliverable_id.localeCompare(b.deliverable_id))},op=uuid(operation);
   if(new Set(input.items.map(x=>x.deliverable_id)).size!==input.items.length)throw bad();
   return write(async c=>{
    const p=await accessV4(c,actor,project,{write:true,manager:true}),fp=digest({project:p.id,input});
    const old=await replay(c,'review_packets','created_by',actor,op,p.id,fp);
    if(old){if(digest(old.manifest)!==old.manifest_hash)throw fail(503,'Packet integrity unavailable');return pDto(old)}
    const manifest=await packetManifest(c,p.id,input.items);
    const r=await one(c,'INSERT INTO dice_project_execution.review_packets(project_id,packet_name,manifest,manifest_hash,created_by,operation_id,request_hash) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[p.id,input.name,JSON.stringify(manifest),digest(manifest),actor,op,fp]);
    for(const x of manifest.items)await c.query('INSERT INTO dice_project_execution.review_packet_items(project_id,packet_id,deliverable_id,revision_id,review_id) VALUES($1,$2,$3,$4,$5)',[p.id,r.id,x.deliverable_id,x.revision_id,x.review_id]);
    await invalidate(c,p.id);return pDto(r)
   })
  },
  listPackets:(actor,project,opts)=>tx(async c=>{
   const p=await accessV4(c,actor,project),{limit,after}=page(opts);
   const {rows}=await c.query('SELECT id,project_id,packet_name,manifest_hash,created_by,created_at FROM dice_project_execution.review_packets WHERE project_id=$1 AND ($2::uuid IS NULL OR id>$2) ORDER BY id LIMIT $3',[p.id,after,limit+1]);
   const items=rows.slice(0,limit).map(r=>({...r,created_at:stamp(r.created_at),status:'internal_candidate',release_authorized:false}));return {items,next_cursor:rows.length>limit?items.at(-1).id:null}
  }),
  getPacket:(actor,project,id)=>tx(async c=>{
   const p=await accessV4(c,actor,project),r=await one(c,'SELECT * FROM dice_project_execution.review_packets WHERE project_id=$1 AND id=$2',[p.id,uuid(id)]);
   if(!r)throw missing();if(digest(r.manifest)!==r.manifest_hash)throw fail(503,'Packet integrity unavailable');
   const refs=r.manifest.items.map(({deliverable_id,revision_id,review_id})=>({deliverable_id,revision_id,review_id}));
   const {rows:stored}=await c.query('SELECT deliverable_id,revision_id,review_id FROM dice_project_execution.review_packet_items WHERE project_id=$1 AND packet_id=$2 ORDER BY deliverable_id',[p.id,r.id]);
   if(digest(stored)!==digest(refs))throw fail(503,'Packet reference integrity unavailable');
   let current=true;
   try{await packetManifest(c,p.id,refs)}
   catch(e){if(![404,409,422].includes(e.status))throw e;current=false}
   return {...pDto(r),references_current:current}
  })
 })
}
export async function executionDeliverableRoute(service,{actor,method,url,body,operationId}){
 actorId(actor);
 const m=url.pathname.match(/^\/api\/projects\/([^/]+)\/execution\/(deliverables|review-packets)(?:\/([^/]+))?(?:\/(revisions)(?:\/([^/]+))?(?:\/(reviews))?)?$/);if(!m)throw missing();
 const [,p,kind,d,rev,v,review]=m;
 if(kind==='review-packets'&&!rev){
  if(method==='POST'&&!d)return service.preparePacket(actor,p,await body(),operationId);
  if(method==='GET'&&!d)return service.listPackets(actor,p,readLimit(url.searchParams));
  if(method==='GET'&&d)return service.getPacket(actor,p,d)
 }
 if(kind==='deliverables'){
  if(method==='GET'&&!d)return service.list(actor,p,readLimit(url.searchParams));
  if(method==='POST'&&!d)return service.register(actor,p,await body(),operationId);
  if(d&&rev&&!v&&method==='GET')return service.history(actor,p,d,readLimit(url.searchParams));
  if(d&&rev&&!v&&method==='POST')return service.addRevision(actor,p,d,await body(),operationId);
  if(d&&v&&review&&method==='GET')return service.reviewHistory(actor,p,d,v,readLimit(url.searchParams));
  if(d&&v&&review&&method==='POST')return service.review(actor,p,d,v,await body(),operationId)
 }
 throw missing()
}
