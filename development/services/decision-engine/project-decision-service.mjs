import {createHash} from 'node:crypto';
import {composeProjectWorkReview} from './project-work-review.mjs';
import {rankDomainConcepts,CONCEPT_VERSION} from './domain-concepts.mjs';
import {rankExistingWork,deadlineEvidence,EXISTING_WORK_RULESET} from './existing-work-evidence.mjs';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {classifyProjectEvidence,summarizeProjectEvidence,PROJECT_RULESET,PROJECT_MODEL} from './project-identification.mjs';
const fail=(status,message)=>Object.assign(Error(message),{status});
const bad=()=>fail(400,'Invalid project decision request');
const missing=()=>fail(404,'Project decision unavailable');
const conflict=()=>fail(409,'Project decision changed; review again');
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const uuid=v=>{if(typeof v!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v))throw bad();return v.toLowerCase()};
const number=(v,min=0)=>{if(!Number.isSafeInteger(v)||v<min)throw bad();return v};
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const ref=v=>{
 if(!v||!['messenger','mail','calendar','meetings','tasks'].includes(v.module)||typeof v.object_id!=='string'||!v.object_id.trim()||v.object_id.length>200)throw bad();
 return {module:v.module,object_id:v.module==='messenger'?v.object_id:uuid(v.object_id),revision:number(v.revision,v.module==='messenger'?0:1)}
};
export function createProjectDecisionService(pool,{assertProjectAccess,loadSource,loadMetadata=async()=>({}),loadExecutionContext=null}={}){
 if(typeof assertProjectAccess!=='function'||typeof loadSource!=='function'||typeof loadMetadata!=='function')throw new TypeError('Trusted source and project adapters required');
 if(loadExecutionContext!==null&&typeof loadExecutionContext!=='function')throw new TypeError('Trusted execution context adapter required');
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const access=(c,p,a,write=false)=>assertProjectAccess(c,p,a,{write});
 async function evidence(c,actor,r){
  await access(c,null,actor);
  const s=await loadSource(c,actor,r);
  if(!s||s.module!==r.module||s.object_id!==r.object_id)throw missing();
  if(s.revision!==r.revision)throw conflict();
  if(typeof s.text!=='string'||s.text.length>20000)throw fail(422,'Source evidence unsupported');
  return {text:s.text,hash:digest([r,s.text])}
 }
 async function authorized(c,actor){
  const {rows}=await c.query('SELECT p.id,p.code,p.name,p.revision FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id AND m.user_id=$1 WHERE p.archived_at IS NULL ORDER BY p.id LIMIT 201',[actor]);
  if(rows.length>200)throw fail(422,'Narrow authorized project scope');
  const out=[];for(const p of rows){const current=await access(c,p.id,actor,true);out.push({id:p.id,code:current.code,name:current.name,revision:Number(current.revision)})}
  // Metadata is a server-owned adapter restricted to these authorized IDs.
  const metadata=await loadMetadata(c,actor,out.map(p=>p.id));
  if(!metadata||typeof metadata!=='object'||Array.isArray(metadata))throw fail(503,'Project metadata unavailable');
  return out.map(p=>{const m=Object.hasOwn(metadata,p.id)?metadata[p.id]:{};if(!m||typeof m!=='object')throw fail(503,'Project metadata unavailable');return {...p,aliases:m.aliases??[],clients:m.clients??[],people:m.people??[],metadata_revision:typeof m.revision==='string'?m.revision.slice(0,100):null}})
 }
 async function run(c,actor,id,write=false){
  await access(c,null,actor);const r=await one(c,'SELECT * FROM dice_project_decision.runs WHERE id=$1 AND actor_id=$2'+(write?' FOR UPDATE':''),[uuid(id),actor]);if(!r)throw missing();
  const source={module:r.source_module,object_id:r.source_id,revision:Number(r.source_revision)},s=await evidence(c,actor,source);if(s.hash!==r.source_hash)throw conflict();return {r,source}
 }
 async function view(c,actor,id){
  const {r,source}=await run(c,actor,id);
  const {rows}=await c.query('SELECT * FROM dice_project_decision.candidates WHERE run_id=$1 ORDER BY score DESC,project_id',[id]);
  const candidates=[];for(const p of rows){try{const current=await access(c,p.project_id,actor);if(current.archived_at)continue;candidates.push({project_id:p.project_id,project_revision:Number(p.project_revision),current_project_revision:Number(current.revision),score:p.score,evidence:p.evidence,metadata_revision:p.metadata_revision})}catch(e){if(![403,404].includes(e.status))throw e}}
  const {rows:reviews}=await c.query('SELECT id,revision,outcome,created_at FROM dice_project_decision.reviews WHERE run_id=$1 ORDER BY revision',[id]);
  const history=[];for(const v of reviews){
   const {rows:ps}=await c.query('SELECT project_id,project_revision FROM dice_project_decision.review_projects WHERE review_id=$1 ORDER BY project_id',[v.id]);const selected=[];
   for(const p of ps){try{const current=await access(c,p.project_id,actor);if(!current.archived_at)selected.push({project_id:p.project_id,project_revision:Number(p.project_revision)})}catch(e){if(![403,404].includes(e.status))throw e}}
   if(v.outcome==='selected'&&!selected.length)continue;
   history.push({revision:Number(v.revision),outcome:v.outcome,selected_projects:selected,at:new Date(v.created_at).toISOString()})
  }
  return {id,source,ruleset:r.ruleset,model_version:r.model_version,score_type:'uncalibrated_evidence_rank',revision:Number(r.revision),assessment:summarizeProjectEvidence(candidates).assessment,candidates,review_history:history,requires_review:true,may_mutate:false}
 }
 // A single Task category stays authoritative. For multiple reviewed projects
 // the caller must explicitly choose one per work review; never infer it.
 async function workContext(c,actor,id,expectedRevision,selectedProject){
  const {r,source}=await run(c,actor,id);
  if(number(expectedRevision,1)!==Number(r.revision))throw conflict();
  const latest=await one(c,'SELECT id,outcome FROM dice_project_decision.reviews WHERE run_id=$1 AND revision=$2',[id,r.revision]);
  if(!latest||latest.outcome==='deferred')throw conflict();
  if(selectedProject===undefined)throw bad();
  let project_id=null,project_revision=null;
  if(latest.outcome==='unassigned'){if(selectedProject!==null)throw bad()}
  else{
   if(selectedProject===null)throw bad();project_id=uuid(selectedProject);
   const selection=await one(c,'SELECT project_revision FROM dice_project_decision.review_projects WHERE review_id=$1 AND project_id=$2',[latest.id,project_id]);if(!selection)throw conflict();
   const p=await access(c,project_id,actor,true);
   if(Number(selection.project_revision)!==Number(p.revision))throw conflict();
   project_revision=Number(p.revision)
  }
  return {decision_id:id,decision_revision:Number(r.revision),project_id,project_revision,source,source_hash:r.source_hash}
 }
 async function validatedTasks(c,actor,context,taskRefs){
   if(!Array.isArray(taskRefs)||taskRefs.length>20)throw bad();
   const existingTasks=[],seen=new Set();
   for(const task of taskRefs){
    const task_id=uuid(task.task_id),revision=number(task.revision,1);if(seen.has(task_id))throw bad();seen.add(task_id);
    // Native task source loader checks owner/requester, source masking and current membership.
    await evidence(c,actor,{module:'tasks',object_id:task_id,revision});
    const t=await one(c,'SELECT cat.project_id FROM dice_tasks.items i JOIN dice_tasks.categories cat ON cat.id=i.category_id WHERE i.id=$1 AND i.deleted_at IS NULL',[task_id]);
    if(!t||t.project_id!==context.project_id)throw missing();
    existingTasks.push({task_id,revision})
   }
   return existingTasks.sort((a,b)=>a.task_id.localeCompare(b.task_id))
 }
 async function advisoryReady(c){if(!(await one(c,"SELECT to_regclass('dice_project_decision.work_advisories') IS NOT NULL AS ready")).ready)throw fail(503,'Work advisory journal unavailable')}
 async function advisoryView(c,actor,id){
  await advisoryReady(c);await access(c,null,actor);
  const row=await one(c,'SELECT * FROM dice_project_decision.work_advisories WHERE id=$1 AND actor_id=$2',[uuid(id),actor]);if(!row)throw missing();
  const context=await workContext(c,actor,row.run_id,Number(row.decision_revision),row.project_id);
  if(row.source_hash!==context.source_hash||Number(row.project_revision??0)!==Number(context.project_revision??0))throw conflict();
  const {rows}=await c.query('SELECT task_id,task_revision AS revision FROM dice_project_decision.work_advisory_tasks WHERE advisory_id=$1 ORDER BY task_id',[row.id]);await validatedTasks(c,actor,context,rows.map(t=>({...t,revision:Number(t.revision)})));
  return {id:row.id,...row.evidence,recorded_at:new Date(row.created_at).toISOString(),requires_review:true,may_mutate:false}
 }
 async function obligationContext(c,actor,id){
  if(!(await one(c,"SELECT to_regclass('dice_project_decision.obligation_reviews') IS NOT NULL AS ok")).ok)throw fail(503,'Individual obligation review unavailable');
  const advisory=await advisoryView(c,actor,id),source=await evidence(c,actor,ref(advisory.source));
  if(source.hash!==advisory.source_hash)throw conflict();
  return {advisory,text:source.text.replace(/\r\n?/g,'\n')}
 }
 function reviewedSpan(text,start,end){
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<=start||end>text.length||end-start>1000)throw bad();
  // Match UTF-16 browser selection offsets, without splitting a surrogate pair.
  const lo=i=>i>0&&i<text.length&&/[\uDC00-\uDFFF]/u.test(text[i])&&/[\uD800-\uDBFF]/u.test(text[i-1]);
  if(lo(start)||lo(end)||!text.slice(start,end).trim())throw bad();
  return text.slice(start,end)
 }
 async function obligationView(c,actor,id,ctx=null){
  const {advisory,text}=ctx??await obligationContext(c,actor,id);
  const rows=(await c.query('SELECT DISTINCT ON(obligation_id) obligation_id,revision,start_offset,end_offset,disposition,span_hash FROM dice_project_decision.obligation_reviews WHERE advisory_id=$1 AND actor_id=$2 ORDER BY obligation_id,revision DESC LIMIT 51',[id,actor])).rows;
  if(rows.length>50)throw fail(422,'Narrow individual obligation review');
  const handoffReady=(await one(c,"SELECT to_regclass('dice_project_decision.obligation_task_handoffs') IS NOT NULL AS ok")).ok;
  const linked=handoffReady?(await c.query('SELECT o.obligation_id,o.obligation_revision,h.task_id FROM dice_project_decision.obligation_task_handoffs o JOIN dice_project_decision.task_handoffs h USING(actor_id,operation_id) WHERE o.advisory_id=$1 AND o.actor_id=$2',[id,actor])).rows:[];
  const links=new Map();
  for(const l of linked){
   // Do not expose a deleted or no-longer-authorized native task identity.
   // The historical handoff remains and prevents another implicit creation.
   const t=await one(c,'SELECT revision FROM dice_tasks.items WHERE id=$1 AND deleted_at IS NULL',[l.task_id]);
   let visible=false;if(t)try{await evidence(c,actor,{module:'tasks',object_id:l.task_id,revision:Number(t.revision)});visible=true}catch(e){if(![403,404,409].includes(e.status))throw e}
   links.set(l.obligation_id,{revision:Number(l.obligation_revision),...(visible?{task_id:l.task_id}:{})})
  }
  return {advisory_id:id,source:advisory.source,source_hash:advisory.source_hash,project_id:advisory.project_id,project_revision:advisory.project_revision,decision_revision:advisory.project_decision_revision,source_text:text,task_handoff_available:handoffReady,items:rows.map(r=>{
   const excerpt=reviewedSpan(text,r.start_offset,r.end_offset);if(digest(excerpt)!==r.span_hash)throw conflict();
   return {id:r.obligation_id,revision:Number(r.revision),start:r.start_offset,end:r.end_offset,disposition:r.disposition,excerpt,...(links.has(r.obligation_id)?{task_handoff:links.get(r.obligation_id)}:{})}
  }),coverage_complete:false,may_mutate:false,requires_review:true}
 }
 async function existingWork(c,actor,context,{asOf,limit=10}={}){
   const source=await evidence(c,actor,context.source);
   // A caller may not supply source text, candidates, deadlines or task identities.
   if(typeof asOf!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(asOf)||!Number.isFinite(Date.parse(asOf))||!Number.isSafeInteger(limit)||limit<1||limit>20)throw bad();
   const {rows}=await c.query(`SELECT i.id,i.revision,i.status,i.due_at FROM dice_tasks.items i
     JOIN dice_tasks.categories cat ON cat.id=i.category_id
     LEFT JOIN dice_tasks.assignments a ON a.item_id=i.id
     WHERE i.deleted_at IS NULL AND i.status IN ('active','hold')
       AND cat.project_id IS NOT DISTINCT FROM $2::uuid
       AND (i.owner_id=$1 OR a.requester_id=$1)
     ORDER BY i.id LIMIT 501`,[actor,context.project_id]);
   if(rows.length>500)throw fail(422,'Narrow authorized work scope');
   const tasks=[];
   for(const t of rows){try{
     const revision=Number(t.revision),v=await evidence(c,actor,{module:'tasks',object_id:t.id,revision});
     tasks.push({task_id:t.id,revision,title:v.text,status:t.status,due_at:new Date(t.due_at).toISOString()})
    }catch(e){if(![403,404,409].includes(e.status))throw e}
   }
   const candidates=rankExistingWork(source.text,tasks,{limit}),conceptCandidates=rankDomainConcepts(source.text,tasks,{limit});
   const outstanding=tasks.map(t=>deadlineEvidence(t,asOf)).filter(Boolean).sort((a,b)=>a.due_at.localeCompare(b.due_at)||a.task_id.localeCompare(b.task_id)).slice(0,limit);
   return {ruleset:EXISTING_WORK_RULESET,source:context.source,source_hash:context.source_hash,project_decision_id:context.decision_id,project_decision_revision:context.decision_revision,project_id:context.project_id,project_revision:context.project_revision,candidates,concept_candidates:conceptCandidates,concept_ruleset:CONCEPT_VERSION,outstanding_deadline_evidence:outstanding,coverage:'authorized_active_or_hold_owner_requester_only',requires_review:true,may_mutate:false}
 }
 return Object.freeze({
  // Only a trusted, explicitly enabled host provider may receive the evidence.
  // The public route adapter does not expose these methods or accept model scores.
  async prepareWorkEvidence(actor,id,expectedRevision,selectedProject){return tx(async c=>{
   const context=await workContext(c,actor,id,expectedRevision,selectedProject),s=await evidence(c,actor,context.source);
   return {...context,text:s.text}
  })},
  // Reserve one immutable command identity before the common provider spends
  // quota or receives evidence. Never hold a DB transaction over an SDK call.
  async claimWorkAssessment(actor,id,expectedRevision,selectedProject,{language,sourceHash,taskRefs=[],operationId}={}){
   const op=uuid(operationId);if(!['ko','vi','en'].includes(language)||typeof sourceHash!=='string')throw bad();
   return tx(async c=>{
    await advisoryReady(c);
    if(!(await one(c,"SELECT to_regclass('dice_project_decision.assessment_claims') IS NOT NULL AS ok")).ok)throw fail(503,'Assessment command receipts unavailable');
    const context=await workContext(c,actor,id,expectedRevision,selectedProject),tasks=await validatedTasks(c,actor,context,taskRefs);
    if(sourceHash!==context.source_hash)throw conflict();
    // The server clock is not part of user intent: network retries have a
    // different observation time but must return the same recorded result.
    const fp=digest([context,language,tasks]);
    await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-advisory:'+actor+':'+op]);
    const prior=await one(c,'SELECT fingerprint,run_id FROM dice_project_decision.assessment_claims WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    const result=await one(c,'SELECT id FROM dice_project_decision.work_advisories WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(prior){
     if(prior.fingerprint!==fp||prior.run_id!==id)throw conflict();
     if(result)return {replayed:true,advisory:await advisoryView(c,actor,result.id)};
     throw fail(409,'Assessment already attempted; review before requesting a new assessment')
    }
    // A legacy journal cannot prove the original provider input/language.
    // Do not charge again with the same command identity.
    if(result)throw conflict();
    if(!(await c.query('INSERT INTO dice_project_decision.assessment_claims(actor_id,operation_id,run_id,fingerprint) VALUES($1,$2,$3,$4) ON CONFLICT(actor_id,operation_id) DO NOTHING RETURNING operation_id',[actor,op,id,fp])).rowCount)throw conflict();
    return {replayed:false,fingerprint:fp}
   })
  },
  // Internal, read-only retrieval; source and reviewed project selection are
  // reauthorized before each query. No project-wide private-task access.
  async findExistingWork(actor,id,expectedRevision,selectedProject,options){return tx(async c=>{
   const context=await workContext(c,actor,id,expectedRevision,selectedProject);
   return existingWork(c,actor,context,options)
  })},
  // Optional, default-off internal read-only K execution context. Never fed to
  // prepareWorkEvidence or external model providers, and never mutates state.
  async getInternalExecutionContext(actor,id,expectedRevision,selectedProject,executionRef){
   if(!loadExecutionContext)throw fail(503,'Internal execution context unavailable');
   if(!executionRef||typeof executionRef!=='object'||Array.isArray(executionRef))throw bad();
   const keys=Object.keys(executionRef);
   if(keys.length!==5||!['project_id','kind','object_id','revision','purpose'].every(k=>Object.hasOwn(executionRef,k)))throw bad();
   if(executionRef.purpose!=='internal_review'||!['phase','plan_node','issue','deliverable_revision'].includes(executionRef.kind))throw bad();
   const refProject=uuid(executionRef.project_id),refObject=uuid(executionRef.object_id),refRevision=number(executionRef.revision,1);
   return tx(async c=>{
    const context=await workContext(c,actor,id,expectedRevision,selectedProject);
    if(context.project_id===null)throw conflict();
    if(refProject!==context.project_id)throw missing();
    const loaded=await loadExecutionContext(c,actor,{project_id:context.project_id,kind:executionRef.kind,object_id:refObject,revision:refRevision,purpose:'internal_review'});
    if(!loaded||typeof loaded!=='object'||loaded.module!=='execution'||loaded.project_id!==context.project_id||loaded.kind!==executionRef.kind||loaded.object_id!==refObject||loaded.revision!==refRevision||loaded.purpose!=='internal_review'||typeof loaded.title!=='string'||typeof loaded.state!=='string'||loaded.external_export_authorized!==false||loaded.mutation_authorized!==false||Object.hasOwn(loaded,'text'))throw fail(503,'Invalid internal execution context');
    return {decision_id:context.decision_id,decision_revision:context.decision_revision,project_id:context.project_id,project_revision:context.project_revision,source:context.source,source_hash:context.source_hash,execution:{module:'execution',project_id:loaded.project_id,kind:loaded.kind,object_id:loaded.object_id,revision:loaded.revision,title:loaded.title,state:loaded.state,purpose:'internal_review',external_export_authorized:false,mutation_authorized:false},requires_review:true,external_export_authorized:false,mutation_authorized:false,may_mutate:false}
   })
  },
  // Read-only review packet from a current, authorized immutable advisory and live native Task evidence.
  // No speculative risk severity, no schedule writes, no issue-register creation.
  async getRiskReview(actor,advisoryId,options){return tx(async c=>{
   const advisory=await advisoryView(c,actor,advisoryId);
   if(advisory.project_id===null)throw conflict();
   const context=await workContext(c,actor,advisory.project_decision_id,advisory.project_decision_revision,advisory.project_id);
   const current=await existingWork(c,actor,context,options),signals=[];
   const likely=id=>advisory.work.answers[id]?.state==='likely';
   if(likely('explicit_urgency'))signals.push({kind:'urgency_review',origin:'model_advisory',confirmed_risk:false});
   if(likely('missing_information'))signals.push({kind:'missing_scope_review',origin:'model_advisory',confirmed_risk:false});
   if(advisory.work.contradictions.length)signals.push({kind:'contradictory_evidence_review',origin:'model_advisory',reasons:advisory.work.contradictions,confirmed_risk:false});
   for(const item of current.outstanding_deadline_evidence)signals.push({...item,origin:'native_task_deadline'});
   return {ruleset:'doul.project-risk-review.v1',advisory_id:advisory.id,model_version:advisory.assessment_model,source:context.source,source_hash:context.source_hash,project_id:context.project_id,project_revision:context.project_revision,project_decision_revision:context.decision_revision,as_of:new Date(options.asOf).toISOString(),signals,work_review:{ruleset:advisory.ruleset,answers:advisory.work.answers,review_reasons:advisory.work.review_reasons,contradictions:advisory.work.contradictions,suggestions:advisory.suggestions,requires_review:true,may_mutate:false,may_suppress_drafts:false},existing_task_candidates:current.candidates,concept_candidates:current.concept_candidates,coverage:current.coverage,project_risk_complete:false,requires_review:true,may_mutate:false}
  })},
  async reviewWork(actor,id,expectedRevision,selectedProject,assessment,taskRefs=[]){return tx(async c=>{
   const context=await workContext(c,actor,id,expectedRevision,selectedProject),existingTasks=await validatedTasks(c,actor,context,taskRefs);
   return composeProjectWorkReview({context,assessment,existingTasks})
  })},
  // Only trusted in-process provider output. No API accepts client-supplied scores.
  async recordWorkAdvisory(actor,id,expectedRevision,selectedProject,assessment,taskRefs,operationId,claim=null){return tx(async c=>{
   await advisoryReady(c);
   const context=await workContext(c,actor,id,expectedRevision,selectedProject),existingTasks=await validatedTasks(c,actor,context,taskRefs),op=uuid(operationId);
   const output=composeProjectWorkReview({context,assessment,existingTasks});
   // Persist the validated normalized judgment only, never raw provider payloads or source text.
   const fp=digest([context,output,existingTasks]);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-advisory:'+actor+':'+op]);
   if((await one(c,"SELECT to_regclass('dice_project_decision.assessment_claims') IS NOT NULL AS ok")).ok){
    const attempt=await one(c,'SELECT fingerprint,run_id FROM dice_project_decision.assessment_claims WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
    if(attempt&&(!claim||!['ko','vi','en'].includes(claim.language)||claim.fingerprint!==attempt.fingerprint||attempt.run_id!==id||attempt.fingerprint!==digest([context,claim.language,existingTasks])))throw conflict();
    if(claim&&!attempt)throw conflict()
   }else if(claim)throw fail(503,'Assessment command receipts unavailable');
   const prior=await one(c,'SELECT id,fingerprint FROM dice_project_decision.work_advisories WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(prior){if(prior.fingerprint!==fp)throw conflict();return advisoryView(c,actor,prior.id)}
   const row=await one(c,'INSERT INTO dice_project_decision.work_advisories(run_id,decision_revision,actor_id,operation_id,project_id,project_revision,source_hash,ruleset,model_version,fingerprint,evidence) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',[id,context.decision_revision,actor,op,context.project_id,context.project_revision,context.source_hash,output.ruleset,output.assessment_model,fp,JSON.stringify(output)]);
   for(const t of existingTasks)await c.query('INSERT INTO dice_project_decision.work_advisory_tasks(advisory_id,task_id,task_revision) VALUES($1,$2,$3)',[row.id,t.task_id,t.revision]);
   return advisoryView(c,actor,row.id)
  })},
  getWorkAdvisory:(actor,id)=>tx(c=>advisoryView(c,actor,id)),
  getObligationReviews:(actor,id)=>tx(c=>obligationView(c,actor,uuid(id))),
  async saveObligationReview(actor,id,input,operationId){return tx(async c=>{
   id=uuid(id);const op=uuid(operationId),ctx=await obligationContext(c,actor,id),a=ctx.advisory;
   if(!input||input.confirm!==true||!['action','followup','existing_task','clarify','information','deferred'].includes(input.disposition))throw bad();
   if(input.sourceHash!==a.source_hash||input.decisionRevision!==a.project_decision_revision||input.projectRevision!==a.project_revision)throw conflict();
   const obligation=uuid(input.obligationId),expected=number(input.expectedRevision),start=input.start,end=input.end,excerpt=reviewedSpan(ctx.text,start,end),fp=digest([id,obligation,expected,start,end,input.disposition,a.source_hash]);
   // Serializes all edits to this private review packet. A separate operation
   // lock prevents the same ID being reused against another packet.
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-obligation-op:'+actor+':'+op]);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-obligation:'+actor+':'+id]);
   const prior=await one(c,'SELECT advisory_id,fingerprint FROM dice_project_decision.obligation_reviews WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(prior){if(prior.advisory_id!==id||prior.fingerprint!==fp)throw conflict();return obligationView(c,actor,id,ctx)}
   const current=await obligationView(c,actor,id,ctx),old=current.items.find(x=>x.id===obligation);
   if(old?.task_handoff)throw conflict();
   if(Number(old?.revision??0)!==expected)throw conflict();
   if(!old&&current.items.length>=50)throw fail(422,'Too many review items');
   if(current.items.some(x=>x.id!==obligation&&x.start===start&&x.end===end))throw conflict();
   if(!(await c.query('INSERT INTO dice_project_decision.obligation_reviews(advisory_id,obligation_id,revision,actor_id,operation_id,fingerprint,start_offset,end_offset,disposition,span_hash) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT DO NOTHING RETURNING revision',[id,obligation,expected+1,actor,op,fp,start,end,input.disposition,digest(excerpt)])).rowCount)throw conflict();
   return obligationView(c,actor,id,ctx)
  })},

  // Native task authority is supplied in-process, never selected by an HTTP caller.
  async createConfirmedTask(actor,advisoryId,input,operationId,nativeTasks){
   if(typeof nativeTasks?.createReviewedTask!=='function')throw fail(503,'Reviewed Task workflow unavailable');
   const op=uuid(operationId);
   if(!input||input.confirm!==true||typeof input.title!=='string'||!input.title.trim()||input.title.length>300||!['action','followup'].includes(input.task_type)||typeof input.due!=='string'||!input.due.trim()||input.acknowledgeExisting!==true)throw bad();
   const catId=uuid(input.category),expected=number(input.decisionRevision,2);
   const selected=input.obligation==null?null:{id:uuid(input.obligation.id),revision:number(input.obligation.revision,1)};

   const initial=await tx(async c=>{
    const a=await advisoryView(c,actor,advisoryId);let links;
    if(a.source.module==='messenger'){const m=await one(c,'SELECT room_id FROM public.messages WHERE id=$1',[a.source.object_id]);if(!m)throw missing();links=[{roomId:m.room_id,messageId:a.source.object_id,revision:a.source.revision}]}
    return {links,project:a.project_id,hash:a.source_hash}
   });
   // No source text is auto-copied. The caller explicitly enters the title,
   // deadline and follow-up counterparty; no delegation or project-public creation.
   const data={create_request_id:op,title:input.title,category:catId,task_type:input.task_type,visibility:'private',preset:'custom',custom:input.due,actor:typeof input.actor==='string'?input.actor:''};
   const fp=digest([advisoryId,expected,catId,data,...(selected?[selected]:[])]);
   let pinned=null;
   return nativeTasks.createReviewedTask(actor,data,initial.links,{
    before:async(c,normalized)=>{
     if(!(await one(c,"SELECT to_regclass('dice_project_decision.task_handoffs') IS NOT NULL AS ok")).ok)throw fail(503,'Task handoff unavailable');
     const a=await advisoryView(c,actor,advisoryId);
     if(a.project_decision_revision!==expected||a.project_id!==initial.project||a.source_hash!==initial.hash||normalized.categoryId!==catId||normalized.visibility!=='private'||normalized.assigned)throw conflict();
     const cat=await one(c,'SELECT project_id FROM dice_tasks.categories WHERE id=$1 AND enabled',[catId]);if(!cat||cat.project_id!==a.project_id)throw conflict();
     const prior=await one(c,'SELECT * FROM dice_project_decision.task_handoffs WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
     if(prior&&(prior.advisory_id!==advisoryId||prior.fingerprint!==fp||prior.source_hash!==a.source_hash))throw conflict();
     if(selected){
      const packet=await obligationView(c,actor,advisoryId);
      if(!packet.task_handoff_available)throw fail(503,'Individual handoff unavailable');
      const item=packet.items.find(x=>x.id===selected.id);
      if(!item||item.revision!==selected.revision||item.disposition!==input.task_type)throw conflict();
      const link=await one(c,'SELECT actor_id,operation_id,obligation_revision FROM dice_project_decision.obligation_task_handoffs WHERE advisory_id=$1 AND obligation_id=$2',[advisoryId,selected.id]);
      if(link&&(!prior||link.actor_id!==actor||link.operation_id!==op||Number(link.obligation_revision)!==selected.revision)||prior&&!link)throw conflict();
     }
     pinned={advisory:a,prior}
    },
    after:async(c,result)=>{
     if(!pinned)throw conflict();
     if(result.replayed){if(!pinned.prior||pinned.prior.task_id!==result.created_task_id)throw conflict();return}
     if(pinned.prior)throw conflict();
     await c.query('INSERT INTO dice_project_decision.task_handoffs(actor_id,operation_id,advisory_id,task_id,source_hash,fingerprint) VALUES($1,$2,$3,$4,$5,$6)',[actor,op,advisoryId,result.created_task_id,pinned.advisory.source_hash,fp]);
     if(selected&&! (await c.query('INSERT INTO dice_project_decision.obligation_task_handoffs(advisory_id,obligation_id,obligation_revision,actor_id,operation_id) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING obligation_id',[advisoryId,selected.id,selected.revision,actor,op])).rowCount)throw conflict()

    }
   })
  },
  async getTaskHandoff(actor,taskId){return tx(async c=>{
   await access(c,null,actor);const r=await one(c,'SELECT * FROM dice_project_decision.task_handoffs WHERE actor_id=$1 AND task_id=$2',[actor,uuid(taskId)]);if(!r)throw missing();const a=await advisoryView(c,actor,r.advisory_id);if(a.source_hash!==r.source_hash)throw conflict();const o=(await one(c,"SELECT to_regclass('dice_project_decision.obligation_task_handoffs') IS NOT NULL AS ok")).ok?await one(c,'SELECT obligation_id,obligation_revision FROM dice_project_decision.obligation_task_handoffs WHERE actor_id=$1 AND operation_id=$2',[actor,r.operation_id]):null;return {taskId,advisoryId:r.advisory_id,source:a.source,projectId:a.project_id,...(o?{obligation:{id:o.obligation_id,revision:Number(o.obligation_revision)}}:{})}
  })},

  async propose(actor,sourceInput,operationId){return tx(async c=>{
   const source=ref(sourceInput),op=uuid(operationId),s=await evidence(c,actor,source);
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-decision:'+actor+':'+op]);
   const prior=await one(c,'SELECT * FROM dice_project_decision.runs WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(prior){if(prior.source_module!==source.module||prior.source_id!==source.object_id||Number(prior.source_revision)!==source.revision||prior.source_hash!==s.hash)throw conflict();return view(c,actor,prior.id)}
   const classified=classifyProjectEvidence({text:s.text,candidates:await authorized(c,actor)});
   const r=await one(c,'INSERT INTO dice_project_decision.runs(actor_id,operation_id,source_module,source_id,source_revision,source_hash,ruleset,model_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id',[actor,op,source.module,source.object_id,source.revision,s.hash,PROJECT_RULESET,PROJECT_MODEL]);
   for(const p of classified.candidates)await c.query('INSERT INTO dice_project_decision.candidates(run_id,project_id,project_revision,score,evidence,metadata_revision) VALUES($1,$2,$3,$4,$5,$6)',[r.id,p.project_id,p.project_revision,p.score,JSON.stringify(p.evidence),p.metadata_revision]);
   return view(c,actor,r.id)
  })},
  get:(actor,id)=>tx(c=>view(c,actor,uuid(id))),
  async review(actor,id,input,operationId){return tx(async c=>{
   const op=uuid(operationId);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['project-review:'+actor+':'+op]);const {r}=await run(c,actor,id,true);
   if(!input||!['selected','unassigned','deferred'].includes(input.outcome)||!Array.isArray(input.selected_projects)||input.selected_projects.length>20)throw bad();
   const selected=input.selected_projects.map(x=>({project_id:uuid(x.project_id),project_revision:number(x.project_revision,1)})).sort((a,b)=>a.project_id.localeCompare(b.project_id));
   if(new Set(selected.map(x=>x.project_id)).size!==selected.length||(input.outcome==='selected')!==(selected.length>0))throw bad();
   const expected=number(input.expected_revision,1),fp=digest([id,expected,input.outcome,selected]);
   const prior=await one(c,'SELECT run_id,fingerprint FROM dice_project_decision.reviews WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
   if(prior){if(prior.run_id!==id||prior.fingerprint!==fp)throw conflict();return view(c,actor,id)}
   if(Number(r.revision)!==expected)throw conflict();
   for(const p of selected){const current=await access(c,p.project_id,actor,true);if(Number(current.revision)!==p.project_revision)throw conflict()}
   const v=await one(c,'INSERT INTO dice_project_decision.reviews(run_id,actor_id,operation_id,revision,outcome,fingerprint) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[id,actor,op,expected+1,input.outcome,fp]);
   for(const p of selected)await c.query('INSERT INTO dice_project_decision.review_projects(review_id,project_id,project_revision) VALUES($1,$2,$3)',[v.id,p.project_id,p.project_revision]);
   await c.query("UPDATE dice_project_decision.runs SET state='reviewed',revision=revision+1 WHERE id=$1",[id]);
   // A reviewed suggestion is not an approved project association or native write.
   return view(c,actor,id)
  })}
 })
}
