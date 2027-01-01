import assert from 'node:assert/strict';
import {withDecisionBrowser} from './browser-project-decision-fixture.mjs';
const decisionId='11111111-1111-4111-8111-111111111111',advisoryId='22222222-2222-4222-8222-222222222222',projectId='33333333-3333-4333-8333-333333333333';
let available=true;
const source={module:'mail',object_id:'fixture-source',revision:1};
const service={
 async get(){if(!available)throw Object.assign(Error('revoked'),{status:404});return {id:decisionId,source,assessment:'suggested',candidates:[{project_id:projectId,current_project_revision:1,score:80,evidence:[{kind:'code'}]}],revision:2,review_history:[]}},
 async getRiskReview(){if(!available)throw Object.assign(Error('revoked'),{status:404});return {project_id:projectId,project_revision:1,project_decision_revision:2,source,source_hash:'fixture-hash',model_version:'synthetic-v1',as_of:'2026-12-06T00:00:00Z',signals:[],requires_review:true,may_mutate:false,work_review:{answers:{new_work:{state:'likely'},own_action:{state:'likely'},followup:{state:'uncertain'},multiple_obligations:{state:'likely'},information_only:{state:'unlikely'}},suggestions:[{kind:'multiple_obligations_review'}],review_reasons:['incomplete_or_uncertain_judgment']}}}
};
for(const [locale,heading,uncertain] of [['en','Work judgment evidence','Uncertain'],['ko','\uc5c5\ubb34 \ud310\ub2e8 \uadfc\uac70','\ubd88\ud655\uc2e4'],['vi','B\u1eb1ng ch\u1ee9ng \u0111\u00e1nh gi\u00e1 c\u00f4ng vi\u1ec7c','Ch\u01b0a ch\u1eafc ch\u1eafn']]){
 available=true;
 await withDecisionBrowser({actor:'fixture',service,decisionId,advisoryId,projectNames:{[projectId]:'Synthetic project'},locale},async(page,base)=>{
  await page.goto(base);const section=page.getByRole('region',{name:heading,exact:true});await section.waitFor();assert.equal(await section.locator('dt').count(),8);await section.getByText(uncertain,{exact:true}).waitFor();
  if(process.env.DICE_WORKER2_CAPTURE_DIR&&locale==='en')await page.screenshot({path:process.env.DICE_WORKER2_CAPTURE_DIR+'/decision-work-evidence.png'});
  available=false;await page.evaluate(()=>window.__decisionModule.revalidate());assert.equal(await section.count(),0);assert.ok(!(await page.locator('main').innerText()).includes('fixture-source'));
 });
}
console.log('PASS D-W2-01 normalized compound obligation review and 3-language Chrome source revocation (synthetic service)');

const contextCalls=[];const refs=[
 {kind:'plan_node',object_id:'44444444-4444-4444-8444-444444444444',revision:4},
 {kind:'issue',object_id:'55555555-5555-4555-8555-555555555555',revision:2},
 {kind:'deliverable_revision',object_id:'66666666-6666-4666-8666-666666666666',revision:3}
];
service.get=async()=>({id:decisionId,source,assessment:'suggested',candidates:[{project_id:projectId,current_project_revision:1,score:80,evidence:[]}],revision:2,review_history:[{revision:2,outcome:'selected',selected_projects:[{project_id:projectId,project_revision:1}]}]});
service.getInternalExecutionContext=async(actor,id,decisionRevision,selectedProject,ref)=>{
 contextCalls.push({actor,id,decisionRevision,selectedProject,...ref});
 if(ref.kind==='issue')throw Object.assign(Error('denied'),{status:404});
 return {module:'execution',project_id:selectedProject,kind:ref.kind,object_id:ref.object_id,revision:ref.revision,title:ref.kind==='plan_node'?'Synthetic plan node':'Latest synthetic revision',state:ref.kind==='plan_node'?'planned':'internal_metadata_only',purpose:'internal_review',external_export_authorized:false,mutation_authorized:false};
};
await withDecisionBrowser({actor:'fixture',service,decisionId,advisoryId:null,projectNames:{[projectId]:'Synthetic project'},enableExecutionContext:true,executionContextRefs:refs},async(page,base)=>{
 await page.goto(base);await page.getByText('Project execution metadata',{exact:true}).waitFor();
 await page.getByText('plan_node · Synthetic plan node · planned · v4',{exact:true}).waitFor();
 await page.getByText('deliverable_revision · Latest synthetic revision · internal_metadata_only · v3',{exact:true}).waitFor();
 await page.getByText('Unavailable or access denied.',{exact:true}).waitFor();
 assert.equal(contextCalls.length,3);assert.ok(contextCalls.every(x=>x.actor==='fixture'&&x.id===decisionId&&x.decisionRevision===2&&x.selectedProject===projectId&&x.purpose==='internal_review'));
 assert.ok(contextCalls.every(x=>!Object.hasOwn(x,'text')));
});
console.log('PASS P08 internal execution context metadata review, exact references and denied handling (synthetic Chrome fixture)');
