import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {createExecutionPeerReview} from '../services/project-execution/peer-review.mjs';
import {createExecutionAvailability} from '../services/project-execution/availability.mjs';
import {createExecutionFinanceDrafts} from '../services/project-execution/finance-drafts.mjs';
import {createExecutionOverview} from '../services/project-execution/overview.mjs';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
const rejects=(p,status)=>assert.rejects(p,{status});
export async function checkExecutionV7({pool,runtimePool,schema,manager,member,admin,outsider,disabled,P,Q,k3,k6}){
 const peer=createExecutionPeerReview(runtimePool),availability=createExecutionAvailability(runtimePool),finance=createExecutionFinanceDrafts(runtimePool),overview=createExecutionOverview(runtimePool);
 const doc=(await k3.d.list(member,P)).items.find(x=>x.id===k3.deliverable.id),rid=doc.current_revision.id;
 await rejects(peer.get(member,P,doc.id,rid),503);await rejects(finance.list(manager,P),503);
 await schema('project-execution-schema-v7');
 const template=(await k6.configuration.templates(member,P)).items.find(x=>x.discipline==='Architecture'&&x.revision===2);
 const assignment={expected_assignment_version:0,reviewer_id:member,template_version_id:template.id,reason:'Independent synthetic review'};
 const originalCandidate={name:'Fixture pre-assignment candidate',items:[{deliverable_id:doc.id,revision_id:rid,review_id:doc.current_review.id}]};
 const earlier=await k3.d.preparePacket(manager,P,originalCandidate,op());
 const [qa,time,commercial]=await Promise.all([
  (async()=>{
   await rejects(peer.assign(member,P,doc.id,rid,assignment,op()),403);
   await rejects(peer.assign(manager,P,doc.id,rid,{...assignment,reviewer_id:manager},op()),403);
   await rejects(peer.assign(manager,P,doc.id,rid,{...assignment,reviewer_id:disabled},op()),404);
   await rejects(peer.assign(manager,P,doc.id,rid,{...assignment,reviewer_id:outsider},op()),404);
   const key=op(),a=await peer.assign(manager,P,doc.id,rid,assignment,key);
   assert.deepEqual(await peer.assign(manager,P,doc.id,rid,assignment,key),a);
   assert.equal((await peer.get(member,P,doc.id,rid)).can_record,true);
   assert.equal((await peer.get(manager,P,doc.id,rid)).can_record,false);
   assert.equal((await k3.d.getPacket(member,P,earlier.id)).references_current,false);
   const review={expected_decision_no:doc.current_review.decision_no,outcome:'pass',checklist:template.items.map(x=>({code:x.code,result:'pass',note:''})),note:'Independent fixture',template_version_id:template.id,assignment_version:a.assignment_version};
   const {assignment_version,...ordinary}=review;
   await rejects(k3.d.review(manager,P,doc.id,rid,ordinary,op()),403);
   await rejects(k3.d.review(manager,P,doc.id,rid,review,op()),403);
   await rejects(k3.d.review(member,P,doc.id,rid,{...review,assignment_version:99},op()),403);
   const reviewKey=op(),result=await k3.d.review(member,P,doc.id,rid,review,reviewKey);
   assert.deepEqual(await k3.d.review(member,P,doc.id,rid,review,reviewKey),result);
   const packet=await k3.d.preparePacket(manager,P,{...originalCandidate,items:[{deliverable_id:doc.id,revision_id:rid,review_id:result.id}]},op());
   assert.equal(packet.release_authorized,false);assert.equal((await k3.d.getPacket(member,P,packet.id)).references_current,true);
   const cancel={expected_assignment_version:1,reviewer_id:null,template_version_id:null,reason:'Fixture cancellation'};
   await peer.assign(manager,P,doc.id,rid,cancel,op());
   assert.equal((await peer.get(member,P,doc.id,rid)).can_record,false);
   await rejects(k3.d.review(member,P,doc.id,rid,review,reviewKey),403);
   assert.equal((await k3.d.getPacket(member,P,packet.id)).references_current,false);
   await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.peer_review_refs'),{code:'42501'});
   console.log('PASS K33 exact independent reviewer assignment, no manager bypass, cancellation invalidates candidate and replay');
   return {doc:doc.id,rid,packet:packet.id,result:result.id}
  })(),
  (async()=>{
   const raw={work_date:'2026-12-07',expected_revision:0,available_minutes:300},key=op();
   await rejects(availability.save(outsider,P,raw,op()),403);await rejects(availability.save(member,Q,raw,op()),403);
   await rejects(availability.save(member,P,{...raw,person_id:manager},op()),400);
   await rejects(availability.save(member,P,{...raw,available_minutes:1441},op()),400);
   const a=await availability.save(member,P,raw,key);assert.deepEqual(await availability.save(member,P,raw,key),a);
   await rejects(availability.save(member,P,{...raw,available_minutes:301},key),409);
   await rejects(availability.save(member,P,raw,op()),409);
   const day=async who=>(await overview.weekly(who,P,'2026-12-06')).items.find(x=>x.person_id===member).days.find(x=>x.date===raw.work_date);
   assert.equal((await day(member)).available_minutes,300);assert.equal((await day(manager)).project_plan_excess_minutes,60);
   await availability.save(member,P,{...raw,expected_revision:1,available_minutes:0},op());
   assert.equal((await day(member)).available_minutes,0);assert.equal((await day(manager)).project_plan_excess_minutes,360);
   await availability.save(member,P,{...raw,expected_revision:2,available_minutes:null},op());
   assert.equal((await day(member)).available_minutes,null);assert.equal((await day(manager)).project_plan_excess_minutes,null);
   await availability.save(member,P,{...raw,expected_revision:3,available_minutes:420},op());
   assert.equal((await day(member)).available_minutes,420);assert.equal((await day(manager)).project_plan_excess_minutes,0);
   console.log('PASS K34 project-specific self-declared capacity, zero distinct from unknown, excess not whole-company utilization');
   return {day:raw.work_date,available:420}
  })(),
  (async()=>{
   const draft={direction:'receivable',counterparty_label:'Synthetic owner',contract_code:'FIXTURE-IN',version:{expected_revision:0,amount_minor:null,currency:null,amount_scale:null,tax_basis:null,source_sha256:null,clause_locator:null,effective_date:null,terms_note:null,reason:'Unverified draft'}};
   await rejects(finance.list(manager,P),403);await rejects(finance.list(admin,P),403);await rejects(finance.list(member,P),403);
   await assert.rejects(runtimePool.query('INSERT INTO dice_project_execution.finance_grants(project_id,user_id,capability,granted_by) VALUES($1,$2,$3,$4)',[P,manager,'drafter',admin]),{code:'42501'});
   await pool.query('INSERT INTO dice_project_execution.finance_grants(project_id,user_id,capability,granted_by) VALUES($1,$2,$3,$4),($1,$5,$6,$4)',[P,manager,'drafter',admin,member,'reader']);
   const url=new URL('http://fixture/api/projects/'+P+'/execution/contract-drafts');
   await rejects(createExecutionRoutes(runtimePool)({actor:manager,method:'GET',url}),404);
   const enabled=createExecutionRoutes(runtimePool,{enableFinanceDrafts:true});
   assert.deepEqual((await enabled({actor:manager,method:'GET',url})).items,[]);
   await rejects(finance.create(member,P,draft,op()),403);await rejects(finance.list(manager,Q),403);

   const key=op(),h=await finance.create(manager,P,draft,key);
   assert.deepEqual(await finance.create(manager,P,draft,key),h);assert.equal(h.version.amount_minor,null);assert.equal(h.approval_authorized,false);
   await rejects(finance.create(manager,P,{...draft,contract_code:'DIFFERENT'},key),409);
   await rejects(finance.create(manager,P,{...draft,version:{...draft.version,amount_minor:'100'}},op()),400);
   const v={...draft.version,expected_revision:1,amount_minor:'100000000000000000001',currency:'VND',amount_scale:0,tax_basis:'net',source_sha256:'b'.repeat(64),clause_locator:'Fixture clause 2',effective_date:'2026-12-01',reason:'Declared terms only'};
   const updated=await finance.update(manager,P,h.id,v,op());assert.equal(updated.version.amount_minor,v.amount_minor);assert.equal(updated.source_verification,'not_verified');
   await rejects(finance.update(manager,P,h.id,v,op()),409);
   const payable=await finance.create(manager,P,{...draft,direction:'payable',contract_code:'FIXTURE-OUT',counterparty_label:'Synthetic supplier'},op());
   assert.equal(payable.direction,'payable');assert.equal((await finance.list(member,P)).items.length,2);
   assert.equal((await finance.history(member,P,h.id)).items[1].version.amount_minor,null);

   await pool.query('DELETE FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[P,member]);
   await rejects(finance.list(member,P),403);
   await assert.rejects(runtimePool.query('UPDATE dice_project_execution.contract_draft_versions SET amount_minor=NULL'),{code:'42501'});
   await rejects(enabled({actor:manager,method:'POST',url:new URL(url.href+'/'+h.id+'/approve'),body:async()=>({}),operationId:op()}),404);
   console.log('PASS K35 restricted draft registry, explicit grants and opt-in route, unknown terms, exact version history and no approval');
   return {id:h.id,amount:v.amount_minor,manager}
  })()
 ]);
 return {peer,availability,finance,qa,time,commercial}
}
