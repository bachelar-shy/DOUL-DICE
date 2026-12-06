import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {createExecutionConfiguration,executionConfigurationRoute} from '../services/project-execution/configuration.mjs';
const rejects=(p,status)=>assert.rejects(p,{status});
export async function checkExecutionConfiguration({pool,runtimePool,schema,manager,member,admin,outsider,P,Q,k3}){
 const c=createExecutionConfiguration(runtimePool);
 await rejects(c.profile(member,P),503);await rejects(c.templates(member,P),503);
 await schema('project-execution-schema-v6');
 const body={expected_revision:0,project_type:'Factory',location_label:'Synthetic site',service_scope:'Design coordination',note:null,reason:'Fixture operational profile'};
 const template={expected_revision:0,title:'Drawing coordination',discipline:'Architecture',items:[{code:'INDEX',label:'Drawing index checked',required:true},{code:'MEP',label:'MEP interface checked',required:false}],reason:'Fixture QA template'};
 const key=op(),templateKey=op();let profile,v1,v2,review;
 await Promise.all([
  (async()=>{
   const empty=await c.profile(member,P);assert.equal(empty.profile,null);assert.equal(empty.project_id,P);
   await rejects(c.saveProfile(member,P,body,op()),403);
   await rejects(c.profile(admin,P),403);await rejects(c.profile(outsider,P),403);
   await rejects(c.saveProfile(manager,P,{...body,code:'Not allowed'},op()),400);
   profile=await c.saveProfile(manager,P,body,key);
   assert.equal(profile.revision,1);assert.deepEqual(await c.saveProfile(manager,P,body,key),profile);
   await rejects(c.saveProfile(manager,P,{...body,note:'Changed receipt'},key),409);
   await rejects(c.saveProfile(manager,Q,body,key),409);
   await rejects(c.saveProfile(manager,P,body,op()),409);
   const revised=await c.saveProfile(manager,P,{...body,expected_revision:1,location_label:null},op());
   assert.equal(revised.location_label,null);assert.equal(revised.revision,2);
   assert.equal((await c.profile(member,P)).code,empty.code);assert.equal((await c.profile(member,P)).name,empty.name);
   assert.equal((await c.profile(member,P)).registry_revision,empty.registry_revision);
   assert.deepEqual((await c.profileHistory(member,P,{limit:1})).items,[revised]);
   assert.equal((await c.profileHistory(member,P,{before:2})).items[0].location_label,'Synthetic site');
   const routed=await executionConfigurationRoute(c,{actor:member,method:'GET',url:new URL('http://fixture/api/projects/'+P+'/execution/profile')});
   assert.equal(routed.profile.revision,2);
   await assert.rejects(runtimePool.query('UPDATE dice_project_execution.profile_versions SET note=NULL'),{code:'42501'});
   await assert.rejects(pool.query('DELETE FROM dice_project_execution.profile_versions WHERE project_id=$1',[P]),{code:'23514'});
   console.log('PASS K27 canonical profile, nullable metadata, revision history, active project manager and idempotent write');
  })(),
  (async()=>{
   const foreign=await c.saveTemplate(manager,Q,null,template,op());
   await rejects(c.saveTemplate(member,P,null,template,op()),403);
   await rejects(c.saveTemplate(manager,P,null,{...template,items:[template.items[0],{...template.items[0],code:'index'}]},op()),400);
   v1=await c.saveTemplate(manager,P,null,template,templateKey);
   assert.deepEqual(await c.saveTemplate(manager,P,null,template,templateKey),v1);
   await rejects(c.saveTemplate(manager,P,null,{...template,title:'Different'},templateKey),409);
   const d=(await k3.d.list(member,P)).items.find(x=>x.id===k3.deliverable.id),rid=d.current_revision.id;
   const raw={expected_decision_no:0,outcome:'pass',checklist:[{code:'INDEX',result:'pass',note:''},{code:'MEP',result:'not_applicable',note:'Fixture N/A'}],note:'Review with template',template_version_id:v1.id};
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,template_version_id:foreign.id},op()),404);
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,checklist:raw.checklist.slice(0,1)},op()),400);
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,checklist:[{code:'INDEX',result:'not_applicable',note:'Cannot skip'},{code:'MEP',result:'pass',note:''}]},op()),400);
   const wrong=await c.saveTemplate(manager,P,null,{...template,discipline:'Structure'},op());
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,template_version_id:wrong.id},op()),400);
   const reviewKey=op();review=await k3.d.review(manager,P,d.id,rid,raw,reviewKey);
   assert.equal(review.release_authorized,false);
   assert.equal((await c.reviewTemplate(member,P,review.id)).template_version.id,v1.id);
   v2=await c.saveTemplate(manager,P,v1.template_id,{...template,expected_revision:1,title:'Drawing coordination revised',items:[...template.items,{code:'FIRE',label:'Fire interface checked',required:true}]},op());
   assert.equal(v2.revision,2);
   assert.deepEqual(await k3.d.review(manager,P,d.id,rid,raw,reviewKey),review);
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,expected_decision_no:1},op()),409);
   await rejects(k3.d.review(manager,P,d.id,rid,{...raw,expected_decision_no:1,template_version_id:v2.id},op()),400);
   const next=await k3.d.review(manager,P,d.id,rid,{...raw,expected_decision_no:1,template_version_id:v2.id,checklist:[...raw.checklist,{code:'FIRE',result:'pass',note:''}]},op());
   assert.equal((await c.reviewTemplate(member,P,next.id)).template_version.id,v2.id);
   assert.deepEqual(await c.templateVersion(member,P,v1.id),v1);
   assert.equal((await c.templates(member,P)).items.find(x=>x.template_id===v1.template_id).id,v2.id);
   await rejects(c.templateVersion(manager,Q,v1.id),404);
   await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.qa_template_versions'),{code:'42501'});
   await assert.rejects(pool.query('UPDATE dice_project_execution.qa_template_versions SET title=$2 WHERE id=$1',[v1.id,'Changed']),{code:'23514'});
   await assert.rejects(pool.query('DELETE FROM dice_project_execution.qa_review_template_refs WHERE review_id=$1',[review.id]),{code:'23514'});
   console.log('PASS K28 exact reusable QA template versions, full required check coverage, project/discipline separation, immutable previous review');
  })()
 ]);
 return {configuration:c,profile,template:v1,review,body,key}
}
