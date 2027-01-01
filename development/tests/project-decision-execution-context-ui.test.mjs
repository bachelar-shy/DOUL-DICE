import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mountProjectDecisionReview} from '../apps/web/project-decision/review-ui.js';

const {parseHTML}=createRequire(import.meta.url)(process.env.LINKEDOM_PATH||'linkedom');
const decisionId='11111111-1111-4111-8111-111111111111',projectId='33333333-3333-4333-8333-333333333333';
const refs=[
 {kind:'plan_node',object_id:'44444444-4444-4444-8444-444444444444',revision:4},
 {kind:'issue',object_id:'55555555-5555-4555-8555-555555555555',revision:2},
 {kind:'deliverable_revision',object_id:'66666666-6666-4666-8666-666666666666',revision:3}
];

test('P08 native Decision review consumes only exact internal metadata and handles denial',async()=>{
 const {document}=parseHTML('<html><body><main></main></body></html>');globalThis.document=document;
 const calls=[];let externalCalls=0;
 const api=async(method,path)=>{
  if(path==='/project-decisions/'+decisionId)return {id:decisionId,source:{module:'mail',object_id:'synthetic-source',revision:1},assessment:'synthetic review signal',candidates:[{project_id:projectId,current_project_revision:1,score:50,evidence:[]}],revision:2,review_history:[{revision:2,outcome:'selected',selected_projects:[{project_id:projectId,project_revision:1}]}]};
  if(path.startsWith('/project-decisions/'+decisionId+'/internal-execution-context?')){
   const q=new URLSearchParams(path.split('?')[1]);const ref=Object.fromEntries(q.entries());calls.push(ref);
   assert.equal(ref.decision_revision,'2');assert.equal(ref.project_id,projectId);assert.equal(ref.purpose,'internal_review');
   if(ref.kind==='issue')throw Error('Denied');
   return {module:'execution',project_id:projectId,kind:ref.kind,object_id:ref.object_id,revision:Number(ref.revision),title:ref.kind==='plan_node'?'Synthetic plan node':'Latest synthetic revision',state:ref.kind==='plan_node'?'planned':'internal_metadata_only',purpose:'internal_review',external_export_authorized:false,mutation_authorized:false};
  }
  if(path.includes('/assess'))externalCalls++;
  throw Error('Unexpected API call');
 };
 mountProjectDecisionReview(document.querySelector('main'),{api,decisionId,projectNames:{[projectId]:'Synthetic project'},enableExecutionContext:true,loadExecutionContextRefs:async()=>refs});
 for(let i=0;i<30&&!document.querySelector('main').textContent.includes('Latest synthetic revision');i++)await new Promise(r=>setTimeout(r,0));
 const text=document.querySelector('main').textContent;
 assert.match(text,/plan_node · Synthetic plan node · planned · v4/);
 assert.match(text,/Latest synthetic revision · internal_metadata_only · v3/);
 assert.match(text,/Unavailable or access denied\./);
 assert.equal(calls.length,3);assert.equal(externalCalls,0);
 assert.ok(calls.every(x=>!Object.hasOwn(x,'text')));
 delete globalThis.document;
});

test('P08 Decision review refuses an unprovisioned adapter and opt-in',()=>{
 const {document}=parseHTML('<html><body><main></main></body></html>');globalThis.document=document;
 assert.throws(()=>mountProjectDecisionReview(document.querySelector('main'),{api:async()=>{},decisionId,enableExecutionContext:true}),/metadata loader required/);
 delete globalThis.document;
});
