import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createProjectDecisionService} from '../services/decision-engine/project-decision-service.mjs';
import {createProjectWorkProvider} from '../services/decision-engine/project-work-provider.mjs';
import {assertProjectAccess} from '../services/projects/registry.mjs';
import {createExecutionDecisionContext} from '../services/project-execution/decision-context.mjs';
import {createExecutionTaskLinks} from '../services/project-execution/task-links.mjs';

const P='11111111-1111-4111-8111-111111111111';
const Q='22222222-2222-4222-8222-222222222222';
const RUN_ID='33333333-3333-4333-8333-333333333333';
const REVIEW_ID='44444444-4444-4444-8444-444444444444';
const PHASE_ID='55555555-5555-4555-8555-555555555555';
const NODE_ID='66666666-6666-4666-8666-666666666666';
const ISSUE_ID='77777777-7777-4777-8777-777777777777';
const DELIV_ID='88888888-8888-4888-8888-888888888888';
const REV1_ID='99999999-9999-4999-8999-999999999991';
const REV2_ID='99999999-9999-4999-8999-999999999992';
const OTHER_NODE_ID='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

function createDecisionExecutionPool(){
 const sourceRef={module:'messenger',object_id:'msg-p08-fixture',revision:0};
 const sourceText='Synthetic internal review trigger for Blue Park';
 const sourceHash=digest([sourceRef,sourceText]);

 const state={
  schemaVersions:[1,2,3,4,5,6,7,8],
  sourceText,
  sourceRevision:0,
  sourceRevoked:false,
  writeQueries:[],
  users:new Map([
   ['member-a',{id:'member-a',name:'Member A',role:'member',enabled:1}],
   ['outsider',{id:'outsider',name:'Outsider',role:'member',enabled:1}],
   ['admin-nonmember',{id:'admin-nonmember',name:'Admin Nonmember',role:'super_admin',enabled:1}],
   ['disabled-member',{id:'disabled-member',name:'Disabled Member',role:'member',enabled:0}]
  ]),
  projects:new Map([
   [P,{id:P,code:'P08-A',name:'Synthetic Alpha',created_at:new Date('2026-12-01T00:00:00Z'),archived_at:null,revision:2}],
   [Q,{id:Q,code:'P08-B',name:'Synthetic Beta',created_at:new Date('2026-12-01T00:00:00Z'),archived_at:null,revision:1}]
  ]),
  members:new Map([
   [P+':member-a',{project_id:P,user_id:'member-a',role:'member'}],
   [Q+':member-a',{project_id:Q,user_id:'member-a',role:'member'}],
   [P+':disabled-member',{project_id:P,user_id:'disabled-member',role:'member'}]
  ]),
  runs:new Map([
   [RUN_ID,{id:RUN_ID,actor_id:'member-a',source_module:sourceRef.module,source_id:sourceRef.object_id,source_revision:0,source_hash:sourceHash,revision:2,ruleset:'doul.project-id.v1',model_version:'rules-v1'}]
  ]),
  reviews:[
   {id:REVIEW_ID,run_id:RUN_ID,revision:2,outcome:'selected'}
  ],
  reviewProjects:[
   {review_id:REVIEW_ID,project_id:P,project_revision:2}
  ],
  phases:new Map([
   [P+':'+PHASE_ID,{project_id:P,id:PHASE_ID,name:'Schematic Design',state:'active',revision:3}]
  ]),
  planNodes:new Map([
   [P+':'+NODE_ID,{project_id:P,id:NODE_ID,name:'Facade Package',state:'planned',revision:4}],
   [Q+':'+OTHER_NODE_ID,{project_id:Q,id:OTHER_NODE_ID,name:'Foreign Package',state:'planned',revision:1}]
  ]),
  issues:new Map([
   [P+':'+ISSUE_ID,[{title:'Code Review Finding',state:'open',revision:1},{title:'Code Review Finding',state:'resolved',revision:2}]]
  ]),
  deliverables:new Map([
   [P+':'+DELIV_ID,{project_id:P,id:DELIV_ID,title:'Design Package A'}]
  ]),
  deliverableRevisions:[
   {project_id:P,deliverable_id:DELIV_ID,id:REV1_ID,revision_no:1},
   {project_id:P,deliverable_id:DELIV_ID,id:REV2_ID,revision_no:2}
  ]
 };

 async function query(sql,params=[]){
  if(/^(BEGIN|COMMIT|ROLLBACK|SET TRANSACTION)/.test(sql))return {rows:[]};
  if(/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(sql)){
   state.writeQueries.push(sql);
   throw Error('Unexpected mutation/DDL query during read-only context check: '+sql);
  }
  if(sql.includes('FROM public.users u JOIN public.employee_profiles e')){
   const u=state.users.get(params[0]);
   return {rows:u&&u.enabled===1?[{id:u.id,name:u.name,role:u.role}]:[]};
  }
  if(sql.includes('FROM dice_tasks.projects p JOIN dice_tasks.project_members m')){
   const p=state.projects.get(params[0]),m=state.members.get(params[0]+':'+params[1]);
   return {rows:p&&m?[{...p,role:m.role}]:[]};
  }
  if(sql.includes('FROM dice_project_decision.runs WHERE id=$1 AND actor_id=$2')){
   const r=state.runs.get(params[0]);
   return {rows:r&&r.actor_id===params[1]?[r]:[]};
  }
  if(sql.includes('FROM dice_project_decision.reviews WHERE run_id=$1 AND revision=$2')){
   const r=state.reviews.find(x=>x.run_id===params[0]&&x.revision===params[1]);
   return {rows:r?[r]:[]};
  }
  if(sql.includes('FROM dice_project_decision.review_projects WHERE review_id=$1 AND project_id=$2')){
   const r=state.reviewProjects.find(x=>x.review_id===params[0]&&x.project_id===params[1]);
   return {rows:r?[r]:[]};
  }
  if(sql.includes("to_regclass('dice_project_execution.schema_version')")){
   return {rows:[{ready:state.schemaVersions.length>0}]};
  }
  if(sql.includes('SELECT version FROM dice_project_execution.schema_version ORDER BY version')){
   return {rows:state.schemaVersions.map(version=>({version}))};
  }
  if(sql.includes('FROM dice_project_execution.phases WHERE project_id=$1 AND id=$2')){
   const r=state.phases.get(params[0]+':'+params[1]);
   return {rows:r&&r.state!=='retired'?[{title:r.name,state:r.state,revision:r.revision}]:[]};
  }
  if(sql.includes('FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=$2')){
   const r=state.planNodes.get(params[0]+':'+params[1]);
   return {rows:r?[{title:r.name,state:r.state,revision:r.revision}]:[]};
  }
  if(sql.includes('FROM dice_project_execution.issues i JOIN LATERAL')){
   const versions=state.issues.get(params[0]+':'+params[1]);
   return {rows:versions?.length?[versions.at(-1)]:[]};
  }
  if(sql.includes('FROM dice_project_execution.deliverable_revisions r JOIN dice_project_execution.deliverables d')){
   const row=state.deliverableRevisions.find(x=>x.project_id===params[0]&&x.id===params[1]);
   if(!row)return {rows:[]};
   const hasLater=state.deliverableRevisions.some(x=>x.project_id===row.project_id&&x.deliverable_id===row.deliverable_id&&x.revision_no>row.revision_no);
   if(hasLater)return {rows:[]};
   const d=state.deliverables.get(row.project_id+':'+row.deliverable_id);
   return {rows:d?[{title:d.title,revision:row.revision_no,state:'internal_metadata_only'}]:[]};
  }
  throw Error('Unhandled synthetic SQL: '+sql);
 }

 const loadSource=async(c,actor,ref)=>{
  if(state.sourceRevoked)throw Object.assign(Error('Source access revoked'),{status:403});
  if(ref.module!==sourceRef.module||ref.object_id!==sourceRef.object_id)throw Object.assign(Error('Not found'),{status:404});
  return {...ref,revision:state.sourceRevision,text:state.sourceText};
 };

 return {pool:{query,async connect(){return {query,release(){}}}},state,loadSource};
}

test('P08: default-off Decision service denies internal execution context and phase2 runtime leaves it unmounted',async()=>{
 const {pool,loadSource}=createDecisionExecutionPool();
 const offService=createProjectDecisionService(pool,{assertProjectAccess,loadSource});
 const ref={project_id:P,kind:'plan_node',object_id:NODE_ID,revision:4,purpose:'internal_review'};
 await assert.rejects(offService.getInternalExecutionContext('member-a',RUN_ID,2,P,ref),{status:503});

 // Invalid adapter types are rejected at construction.
 for(const badAdapter of [true,{},'execution']){
  assert.throws(()=>createProjectDecisionService(pool,{assertProjectAccess,loadSource,loadExecutionContext:badAdapter}),TypeError);
 }

 // Verify phase2/runtime.mjs and project-decision-routes.mjs do not mount or expose loadExecutionContext.
 const runtimeSrc=readFileSync(new URL('../services/phase2/runtime.mjs',import.meta.url),'utf8');
 const routesSrc=readFileSync(new URL('../services/decision-engine/project-decision-routes.mjs',import.meta.url),'utf8');
 assert.ok(!runtimeSrc.includes('loadExecutionContext')&&!runtimeSrc.includes('createExecutionDecisionContext'));
 assert.ok(!routesSrc.includes('getInternalExecutionContext'));
});

test('P08: bounded composition loads scoped internal_review metadata with exact revision/ACL checks and zero mutations',async()=>{
 const {pool,state,loadSource}=createDecisionExecutionPool();
 const service=createProjectDecisionService(pool,{assertProjectAccess,loadSource,loadExecutionContext:createExecutionDecisionContext()});

 const cases=[
  [{project_id:P,kind:'phase',object_id:PHASE_ID,revision:3,purpose:'internal_review'},'Schematic Design','active'],
  [{project_id:P,kind:'plan_node',object_id:NODE_ID,revision:4,purpose:'internal_review'},'Facade Package','planned'],
  [{project_id:P,kind:'issue',object_id:ISSUE_ID,revision:2,purpose:'internal_review'},'Code Review Finding','resolved'],
  [{project_id:P,kind:'deliverable_revision',object_id:REV2_ID,revision:2,purpose:'internal_review'},'Design Package A','internal_metadata_only']
 ];

 for(const [ref,title,expectedState] of cases){
  const res=await service.getInternalExecutionContext('member-a',RUN_ID,2,P,ref);
  assert.equal(res.decision_id,RUN_ID);
  assert.equal(res.decision_revision,2);
  assert.equal(res.project_id,P);
  assert.equal(res.project_revision,2);
  assert.equal(res.requires_review,true);
  assert.equal(res.external_export_authorized,false);
  assert.equal(res.mutation_authorized,false);
  assert.equal(res.may_mutate,false);
  assert.deepEqual(res.execution,{module:'execution',project_id:P,kind:ref.kind,object_id:ref.object_id,revision:ref.revision,title,state:expectedState,purpose:'internal_review',external_export_authorized:false,mutation_authorized:false});
  assert.ok(!Object.hasOwn(res,'text')&&!Object.hasOwn(res.execution,'text'));
 }
 assert.equal(state.writeQueries.length,0);
});

test('P08: stale, foreign, revoked, archived, invalid purpose/kind, and tampered adapters are denied',async()=>{
 const {pool,state,loadSource}=createDecisionExecutionPool();
 const service=createProjectDecisionService(pool,{assertProjectAccess,loadSource,loadExecutionContext:createExecutionDecisionContext()});
 const validRef={project_id:P,kind:'plan_node',object_id:NODE_ID,revision:4,purpose:'internal_review'};

 // Invalid purpose, unsupported kinds, and extra keys rejected (400).
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{...validRef,purpose:'external_model'}),{status:400});
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{...validRef,kind:'finance'}),{status:400});
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{...validRef,kind:'workforce'}),{status:400});
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{...validRef,extra:true}),{status:400});

 // Foreign project (even when actor is a member of Q) or foreign object rejected (404).
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{project_id:Q,kind:'plan_node',object_id:OTHER_NODE_ID,revision:1,purpose:'internal_review'}),{status:404});
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{project_id:P,kind:'plan_node',object_id:OTHER_NODE_ID,revision:1,purpose:'internal_review'}),{status:404});

 // Stale object revision, superseded deliverable revision, retired phase, stale decision/project revision, modified source.
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{...validRef,revision:3}),{status:409});
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{project_id:P,kind:'deliverable_revision',object_id:REV1_ID,revision:1,purpose:'internal_review'}),{status:404});
 state.phases.get(P+':'+PHASE_ID).state='retired';
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,{project_id:P,kind:'phase',object_id:PHASE_ID,revision:3,purpose:'internal_review'}),{status:404});
 state.phases.get(P+':'+PHASE_ID).state='active';
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,1,P,validRef),{status:409});

 state.projects.get(P).revision=3;
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:409});
 state.projects.get(P).revision=2;

 state.sourceText='Tampered source text';
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:409});
 state.sourceText='Synthetic internal review trigger for Blue Park';

 // Deferred or unassigned review cannot load project execution context (409).
 state.reviews[0].outcome='deferred';
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:409});
 state.reviews[0].outcome='unassigned';
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,null,validRef),{status:409});
 state.reviews[0].outcome='selected';

 // Revoked access: outsider, nonmember admin, disabled user, removed membership, archived project, revoked source.
 await assert.rejects(service.getInternalExecutionContext('outsider',RUN_ID,2,P,validRef),{status:404});
 await assert.rejects(service.getInternalExecutionContext('admin-nonmember',RUN_ID,2,P,validRef),{status:404});
 await assert.rejects(service.getInternalExecutionContext('disabled-member',RUN_ID,2,P,validRef),{status:403});

 state.sourceRevoked=true;
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:403});
 state.sourceRevoked=false;

 const savedMember=state.members.get(P+':member-a');
 state.members.delete(P+':member-a');
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:403});
 state.members.set(P+':member-a',savedMember);

 state.projects.get(P).archived_at=new Date('2026-12-31T00:00:00Z');
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:403});
 state.projects.get(P).archived_at=null;

 // Incomplete K schema rejected with 503.
 state.schemaVersions=[1,2,3,4,5,6,7];
 await assert.rejects(service.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:503});
 state.schemaVersions=[1,2,3,4,5,6,7,8];

 // Defense-in-depth: tampered execution adapter returning export/mutation flags or raw text is rejected (503).
 for(const tampered of [
  {external_export_authorized:true},
  {mutation_authorized:true},
  {text:'leaked body'},
  {project_id:Q}
 ]){
  const badService=createProjectDecisionService(pool,{
   assertProjectAccess,
   loadSource,
   loadExecutionContext:async()=>({module:'execution',project_id:P,kind:'plan_node',object_id:NODE_ID,revision:4,title:'Facade Package',state:'planned',purpose:'internal_review',external_export_authorized:false,mutation_authorized:false,...tampered})
  });
  await assert.rejects(badService.getInternalExecutionContext('member-a',RUN_ID,2,P,validRef),{status:503});
 }
});

test('P08: external model provider path never invokes loadExecutionContext or exports execution context',async()=>{
 const {pool,loadSource}=createDecisionExecutionPool();
 let executionContextCalls=0;
 const service=createProjectDecisionService(pool,{
  assertProjectAccess,
  loadSource,
  loadExecutionContext:async(...args)=>{executionContextCalls++;return createExecutionDecisionContext()(...args)}
 });

 const seenRequests=[];
 const provider=createProjectWorkProvider({
  service,
  authorize:async()=>false,
  assess:async req=>{seenRequests.push(req);return {model_version:'test',answers:[]}}
 });

 await assert.rejects(provider.propose({actor:'member-a',decisionId:RUN_ID,decisionRevision:2,projectId:P,language:'en',now:'2026-12-06T00:00:00Z',taskRefs:[],operationId:randomUUID()}),{status:403});
 assert.equal(executionContextCalls,0);
 assert.equal(seenRequests.length,0);

 const prepared=await service.prepareWorkEvidence('member-a',RUN_ID,2,P);
 assert.equal(executionContextCalls,0);
 assert.ok(!Object.hasOwn(prepared,'execution'));
});

test('P02: execution task-links conservatively denies Messenger, requester-check, Mail-handoff, and Decision-handoff tasks',async()=>{
 const NODE='10000000-0000-4000-8000-000000000001';
 const ORDINARY_TASK='10000000-0000-4000-8000-000000000010';
 const MSG_TASK='10000000-0000-4000-8000-000000000011';
 const CHECK_TASK='10000000-0000-4000-8000-000000000012';
 const MAIL_TASK='10000000-0000-4000-8000-000000000013';
 const DECISION_TASK='10000000-0000-4000-8000-000000000014';

 const state={
  observedQueries:[],
  tasks:new Map([
   [ORDINARY_TASK,{id:ORDINARY_TASK,project_id:P,owner_id:'manager-a',requester_id:null,visibility:'project',revision:1,title:'Ordinary Task',status:'active',due_at:new Date('2026-12-10T00:00:00Z')}],
   [MSG_TASK,{id:MSG_TASK,project_id:P,owner_id:'manager-a',requester_id:null,visibility:'private',revision:1,title:'Messenger Derived',status:'active',due_at:new Date('2026-12-10T00:00:00Z')}],
   [CHECK_TASK,{id:CHECK_TASK,project_id:P,owner_id:'manager-a',requester_id:null,visibility:'private',revision:1,title:'Requester Check',status:'active',due_at:new Date('2026-12-10T00:00:00Z')}],
   [MAIL_TASK,{id:MAIL_TASK,project_id:P,owner_id:'manager-a',requester_id:null,visibility:'private',revision:1,title:'Mail Handoff',status:'active',due_at:new Date('2026-12-10T00:00:00Z')}],
   [DECISION_TASK,{id:DECISION_TASK,project_id:P,owner_id:'manager-a',requester_id:null,visibility:'private',revision:1,title:'Decision Handoff',status:'active',due_at:new Date('2026-12-10T00:00:00Z')}]
  ]),
  messageLinks:new Set([MSG_TASK]),
  requesterChecks:new Set([CHECK_TASK]),
  mailHandoffs:new Set([MAIL_TASK]),
  decisionHandoffs:new Set([DECISION_TASK]),
  links:[
   {id:'20000000-0000-4000-8000-000000000001',project_id:P,node_id:NODE,task_id:ORDINARY_TASK,node_revision:1,task_revision:1,revision:1,active:true},
   {id:'20000000-0000-4000-8000-000000000002',project_id:P,node_id:NODE,task_id:MSG_TASK,node_revision:1,task_revision:1,revision:1,active:true},
   {id:'20000000-0000-4000-8000-000000000003',project_id:P,node_id:NODE,task_id:CHECK_TASK,node_revision:1,task_revision:1,revision:1,active:true},
   {id:'20000000-0000-4000-8000-000000000004',project_id:P,node_id:NODE,task_id:MAIL_TASK,node_revision:1,task_revision:1,revision:1,active:true},
   {id:'20000000-0000-4000-8000-000000000005',project_id:P,node_id:NODE,task_id:DECISION_TASK,node_revision:1,task_revision:1,revision:1,active:true}
  ]
 };

 function allowedByGuard(sql,taskId){
  if(sql.includes('FROM dice_tasks.message_links')&&state.messageLinks.has(taskId))return false;
  if(sql.includes('FROM dice_tasks.requester_checks')&&state.requesterChecks.has(taskId))return false;
  if(sql.includes('FROM dice_mail.task_handoffs')&&state.mailHandoffs.has(taskId))return false;
  if(sql.includes('FROM dice_project_decision.task_handoffs')&&state.decisionHandoffs.has(taskId))return false;
  return true;
 }

 async function query(sql,params=[]){
  state.observedQueries.push(sql);
  if(/^(BEGIN|COMMIT|ROLLBACK|SET TRANSACTION)/.test(sql))return {rows:[]};
  if(sql.includes('FOR NO KEY UPDATE OF p'))return {rows:[{id:P}]};
  if(sql.includes('FROM public.users u JOIN public.employee_profiles e'))return {rows:[{id:params[0],name:'Manager A',role:'member'}]};
  if(sql.includes('FROM dice_tasks.projects p JOIN dice_tasks.project_members m'))return {rows:[{id:P,code:'P02',name:'P02 Project',created_at:new Date('2026-12-01T00:00:00Z'),archived_at:null,revision:1,role:'manager'}]};
  if(sql.includes("to_regclass('dice_project_execution.schema_version')"))return {rows:[{ready:true}]};
  if(sql.includes('SELECT version FROM dice_project_execution.schema_version ORDER BY version'))return {rows:[1,2,3].map(version=>({version}))};
  if(sql.includes("to_regclass('dice_mail.task_handoffs')"))return {rows:[{mail:true,decision:true}]};
  if(sql.includes('FROM dice_project_execution.plan_nodes WHERE project_id=$1 AND id=$2'))return {rows:[{id:NODE,revision:1}]};
  if(sql.includes('FROM dice_tasks.items i JOIN dice_tasks.categories cat')&&sql.includes('FOR SHARE OF i')){
   const t=state.tasks.get(params[0]);
   if(!t||t.project_id!==params[1]||(t.owner_id!==params[2]&&t.requester_id!==params[2])||!allowedByGuard(sql,t.id))return {rows:[]};
   return {rows:[t]};
  }
  if(sql.includes('FROM dice_project_execution.node_task_links l JOIN dice_project_execution.plan_nodes n')){
   const rows=[];
   for(const l of state.links){
    const t=state.tasks.get(l.task_id);
    if(!t||!allowedByGuard(sql,t.id))continue;
    rows.push({...l,current_task_revision:t.revision,title:t.title,status:t.status,due_at:t.due_at,owner_id:t.owner_id,requester_id:t.requester_id,current_node_revision:1});
   }
   return {rows};
  }
  throw Error('Unhandled P02 SQL: '+sql);
 }

 const taskLinks=createExecutionTaskLinks({query,async connect(){return {query,release(){}}}});
 const listed=await taskLinks.list('manager-a',P,NODE);
 assert.deepEqual(listed.items.map(x=>x.task_id),[ORDINARY_TASK]);

 const body={active:true,expected_revision:0,node_revision:1,task_revision:1,reason:'Attempt to link source-derived task'};
 for(const blocked of [MSG_TASK,CHECK_TASK,MAIL_TASK,DECISION_TASK]){
  await assert.rejects(taskLinks.change('manager-a',P,NODE,blocked,body,randomUUID()),{status:404});
 }

 const guardSql=state.observedQueries.find(q=>q.includes('FROM dice_project_execution.node_task_links l'));
 assert.ok(guardSql);
 for(const clause of [
  'NOT EXISTS(SELECT 1 FROM dice_tasks.message_links ml WHERE ml.item_id=i.id)',
  'NOT EXISTS(SELECT 1 FROM dice_tasks.requester_checks rc WHERE rc.check_item_id=i.id)',
  'NOT EXISTS(SELECT 1 FROM dice_mail.task_handoffs src WHERE src.task_id=i.id)',
  'NOT EXISTS(SELECT 1 FROM dice_project_decision.task_handoffs src WHERE src.task_id=i.id)'
 ])assert.ok(guardSql.includes(clause),'Missing P02 guard clause: '+clause);
});
