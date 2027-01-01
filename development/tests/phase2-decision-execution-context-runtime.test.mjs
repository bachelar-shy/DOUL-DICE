import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {createPhase2Runtime} from '../services/phase2/runtime.mjs';
import {createPhase2Routes} from '../services/phase2/routes.mjs';
import {createProjectDecisionService} from '../services/decision-engine/project-decision-service.mjs';
import {createProjectWorkProvider} from '../services/decision-engine/project-work-provider.mjs';
import {assertProjectAccess} from '../services/projects/registry.mjs';
import {createExecutionDecisionContext,executionDecisionContextReady} from '../services/project-execution/decision-context.mjs';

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
const ROOM_ID='room-phase2-p08';
const MSG_ID='msg-phase2-p08';

const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');

function createRuntimePool(){
 const sourceRef={module:'messenger',object_id:MSG_ID,revision:0};
 const sourceText='Synthetic messenger review evidence for Blue Park';
 const sourceHash=digest([sourceRef,sourceText]);

 const state={
  kTablesReady:true,
  kSchemaVersions:[1,2,3,4,5,6,7,8],
  kReadyError:null,
  messageText:sourceText,
  messageEditRevision:0,
  messageRestricted:false,
  messageRecalled:false,
  roomMember:true,
  queries:[],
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
   [RUN_ID,{id:RUN_ID,actor_id:'member-a',source_module:'messenger',source_id:MSG_ID,source_revision:0,source_hash:sourceHash,revision:2,ruleset:'doul.project-id.v1',model_version:'rules-v1'}]
  ]),
  reviews:[{id:REVIEW_ID,run_id:RUN_ID,revision:2,outcome:'selected'}],
  reviewProjects:[{review_id:REVIEW_ID,project_id:P,project_revision:2}],
  phases:new Map([[P+':'+PHASE_ID,{project_id:P,id:PHASE_ID,name:'Design Development',state:'active',revision:3}]]),
  planNodes:new Map([
   [P+':'+NODE_ID,{project_id:P,id:NODE_ID,name:'Structure Package',state:'planned',revision:4}],
   [Q+':'+OTHER_NODE_ID,{project_id:Q,id:OTHER_NODE_ID,name:'Foreign Package',state:'planned',revision:1}]
  ]),
  issues:new Map([[P+':'+ISSUE_ID,[{title:'RFI-01',state:'open',revision:1},{title:'RFI-01',state:'resolved',revision:2}]]]),
  deliverables:new Map([[P+':'+DELIV_ID,{project_id:P,id:DELIV_ID,title:'IFC Structural Set'}]]),
  deliverableRevisions:[
   {project_id:P,deliverable_id:DELIV_ID,id:REV1_ID,revision_no:1},
   {project_id:P,deliverable_id:DELIV_ID,id:REV2_ID,revision_no:2}
  ]
 };

 async function query(sql,params=[]){
  state.queries.push(sql);
  if(/^(BEGIN|COMMIT|ROLLBACK|SET TRANSACTION)/.test(sql))return {rows:[]};
  if(/^\s*(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(sql)){
   state.writeQueries.push(sql);
   throw Error('Unexpected mutation/DDL query during runtime read-only test: '+sql);
  }

  // Phase 2 base readiness checks (calendar, mail, links, handoffs, schemaCheck)
  if(sql.includes("to_regclass('dice_mail.chat_card_refs')"))return {rows:[{ok:true}]};
  if(sql.includes('FROM dice_calendar.schema_version'))return {rows:[{version:1}]};
  if(sql.includes('FROM dice_mail.schema_version'))return {rows:[{version:1}]};
  if(sql.includes('FROM dice_calendar.project_link_schema_version'))return {rows:[{ok:1}]};
  if(sql.includes('FROM dice_mail.project_link_schema_version'))return {rows:[{ok:1}]};
  if(sql.includes("to_regclass('dice_calendar.event_message_links')"))return {rows:[{ok:true}]};
  if(sql.includes('has_schema_privilege')&&sql.includes('has_table_privilege')&&!sql.includes("to_regclass('dice_project_execution.schema_version') AS sv"))return {rows:[{ok:true}]};

  // K execution decision-context readiness checks
  if(sql.includes("to_regclass('dice_project_execution.schema_version') AS sv")){
   if(state.kReadyError)throw state.kReadyError;
   return {rows:[{ready:state.kTablesReady&&state.kSchemaUsage!==false}]};
  }
  if(sql.includes('SELECT array_agg(version ORDER BY version) AS versions FROM dice_project_execution.schema_version')){
   if(state.kReadyError)throw state.kReadyError;
   return {rows:[{versions:state.kSchemaVersions}]};
  }
  if(sql.includes("to_regclass('dice_project_execution.schema_version') IS NOT NULL AS ready")){
   return {rows:[{ready:state.kSchemaVersions.length>0}]};
  }
  if(sql.includes('SELECT version FROM dice_project_execution.schema_version ORDER BY version')){
   return {rows:state.kSchemaVersions.map(version=>({version}))};
  }

  // Core users / projects / messenger native source checks
  if(sql.includes('FROM public.users u JOIN public.employee_profiles e')){
   const u=state.users.get(params[0]);
   return {rows:u&&u.enabled===1?[{id:u.id,name:u.name,role:u.role}]:[]};
  }
  if(sql.includes('FROM dice_tasks.projects p JOIN dice_tasks.project_members m')){
   const p=state.projects.get(params[0]),m=state.members.get(params[0]+':'+params[1]);
   return {rows:p&&m?[{...p,role:m.role}]:[]};
  }
  if(sql.includes('SELECT room_id FROM public.messages WHERE id=$1')){
   return {rows:params[0]===MSG_ID?[{room_id:ROOM_ID}]:[]};
  }
  // authorizeTaskSource -> access + active + group_policies + message_edits
  if(sql.includes('SELECT id FROM rooms WHERE id=$1 FOR SHARE')){
   return params[0]===ROOM_ID?{rowCount:1,rows:[{id:ROOM_ID}]}:{rowCount:0,rows:[]};
  }
  if(sql.includes('SELECT e.epoch FROM members m JOIN member_epochs e USING(room_id,user_id)')){
   return {rows:state.roomMember&&params[0]===ROOM_ID&&params[1]==='member-a'?[{epoch:'epoch-1'}]:[]};
  }
  if(sql.includes('FROM messages m WHERE m.room_id=$1 AND m.id=$2')){
   return {rows:params[0]===ROOM_ID&&params[1]===MSG_ID?[{id:MSG_ID,room_id:ROOM_ID,unavailable:state.messageRecalled}]:[]};
  }
  if(sql.includes('FROM group_policies WHERE room_id=$1 AND restrict_sharing=1')){
   return {rowCount:state.messageRestricted?1:0,rows:state.messageRestricted?[{ok:1}]:[]};
  }
  if(sql.includes('SELECT COALESCE(max(revision),0) AS revision FROM message_edits WHERE message_id=$1')){
   return {rows:[{revision:state.messageEditRevision}]};
  }
  if(sql.includes('SELECT COALESCE((SELECT text FROM public.message_edits')){
   return {rows:params[0]===MSG_ID?[{text:state.messageText}]:[]};
  }

  // Decision tables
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

  // K execution metadata tables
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
  throw Error('Unhandled runtime test SQL: '+sql);
 }

 const pool={query,async connect(){return {query,release(){}}}};
 const nativeTasks={createReviewedTask:async()=>{throw Error('Unexpected task creation')}};
 return {pool,state,nativeTasks};
}

function ctxUrl(decisionId,params={}){
 const u=new URL('http://fixture/api/phase2/v1/project-decisions/'+decisionId+'/internal-execution-context');
 for(const [k,v] of Object.entries(params))u.searchParams.set(k,String(v));
 return u;
}

const validParams={decision_revision:2,project_id:P,kind:'plan_node',object_id:NODE_ID,revision:4,purpose:'internal_review'};

test('Phase 2 runtime keeps P08 execution context default-off without probing K schema and denies route with 404',async()=>{
 const {pool,state,nativeTasks}=createRuntimePool();
 state.kTablesReady=false;
 state.kSchemaVersions=[];
 const phase2=createPhase2Runtime(pool).mount(nativeTasks);
 assert.equal(phase2.capabilities.decision_execution_context,undefined);
 assert.equal(await phase2.ready(),true);
 assert.ok(!state.queries.some(q=>q.includes('dice_project_execution')));

 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:404});
 await assert.rejects(phase2.handle({actor:'member-a',method:'POST',url:ctxUrl(RUN_ID,validParams),idempotencyKey:randomUUID(),body:async()=>({})}),{status:404});
});

test('Phase 2 runtime and routes enforce explicit policy, adapter, and schema-gate validation',()=>{
 const {pool}=createRuntimePool();
 const adapter=createExecutionDecisionContext();
 for(const badMode of ['on',true,'external_model',null,123]){
  assert.throws(()=>createPhase2Runtime(pool,{executionContextMode:badMode}),/Unsupported decision execution context policy/);
 }
 assert.throws(()=>createPhase2Runtime(pool,{executionContext:adapter}),/requires explicit internal_review policy/);
 assert.throws(()=>createPhase2Runtime(pool,{executionContextMode:'off',executionContext:adapter}),/requires explicit internal_review policy/);
 assert.throws(()=>createPhase2Runtime(pool,{executionContextMode:'internal_review',executionContext:{}}),TypeError);

 const stub={ready:async()=>true};
 assert.throws(()=>createPhase2Routes({calendar:stub,mail:stub,schemaCheck:async()=>true,executionContextEnabled:'yes'}),TypeError);
 assert.throws(()=>createPhase2Routes({calendar:stub,mail:stub,schemaCheck:async()=>true,executionContextEnabled:true}),/schema gate required/);
});

test('Enabled Phase 2 runtime gates readiness on K v1-v8 schema/SELECT privileges without DDL',async()=>{
 const {pool,state,nativeTasks}=createRuntimePool();
 const phase2=createPhase2Runtime(pool,{executionContextMode:'internal_review'}).mount(nativeTasks);
 assert.equal(phase2.capabilities.decision_execution_context,true);
 assert.equal(await phase2.ready(),true);

 const readySql=state.queries.find(q=>q.includes("to_regclass('dice_project_execution.schema_version') AS sv"));
 assert.ok(readySql);
 assert.ok(!/\b(CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(readySql));
 for(const token of [
  "has_schema_privilege(refs.ns,'USAGE')",
  "has_table_privilege(refs.sv,'SELECT')",
  "has_table_privilege(refs.phases,'SELECT')",
  "has_table_privilege(refs.plan_nodes,'SELECT')",
  "has_table_privilege(refs.issues,'SELECT')",
  "has_table_privilege(refs.issue_versions,'SELECT')",
  "has_table_privilege(refs.deliverables,'SELECT')",
  "has_table_privilege(refs.deliverable_revisions,'SELECT')"
 ])assert.ok(readySql.includes(token),'Missing readiness check: '+token);

 state.kTablesReady=false;
 assert.equal(await phase2.ready(),false);
 assert.equal(await executionDecisionContextReady(pool),false);
 state.kTablesReady=true;

 state.kSchemaUsage=false;
 assert.equal(await phase2.ready(),false);
 assert.equal(await executionDecisionContextReady(pool),false);
 state.kSchemaUsage=true;

 state.kSchemaVersions=[1,2,3,4,5,6,7];
 assert.equal(await phase2.ready(),false);
 state.kSchemaVersions=[1,2,3,4,5,6,7,8];

 for(const code of ['42P01','3F000','42501']){
  state.kReadyError=Object.assign(Error('pg error'),{code});
  assert.equal(await phase2.ready(),false);
 }
 const offline=Object.assign(Error('offline'),{code:'08006'});
 state.kReadyError=offline;
 await assert.rejects(phase2.ready(),err=>err===offline);
 state.kReadyError=null;
 assert.equal(await phase2.ready(),true);
});

test('Enabled Phase 2 runtime serves read-only internal-execution-context and blocks unauthorized/revoked/stale/foreign/mutation/provider paths',async()=>{
 const {pool,state,nativeTasks}=createRuntimePool();
 let executionCalls=0;
 const trackedContext=async(...args)=>{executionCalls++;return createExecutionDecisionContext()(...args)};
 const phase2=createPhase2Runtime(pool,{executionContextMode:'internal_review',executionContext:trackedContext}).mount(nativeTasks);

 // Authenticated GET works for all 4 allowed K object kinds with zero write queries.
 for(const [kind,object_id,revision,title,expectedState] of [
  ['phase',PHASE_ID,3,'Design Development','active'],
  ['plan_node',NODE_ID,4,'Structure Package','planned'],
  ['issue',ISSUE_ID,2,'RFI-01','resolved'],
  ['deliverable_revision',REV2_ID,2,'IFC Structural Set','internal_metadata_only']
 ]){
  const result=await phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,kind,object_id,revision})});
  assert.equal(result.decision_id,RUN_ID);
  assert.equal(result.decision_revision,2);
  assert.equal(result.project_id,P);
  assert.equal(result.project_revision,2);
  assert.equal(result.requires_review,true);
  assert.equal(result.external_export_authorized,false);
  assert.equal(result.mutation_authorized,false);
  assert.equal(result.may_mutate,false);
  assert.deepEqual(result.execution,{module:'execution',project_id:P,kind,object_id,revision,title,state:expectedState,purpose:'internal_review',external_export_authorized:false,mutation_authorized:false});
  assert.ok(!Object.hasOwn(result,'text')&&!Object.hasOwn(result.execution,'text'));
 }
 assert.equal(state.writeQueries.length,0);

 // Unauthenticated, wrong HTTP methods, malformed/extra/duplicate query params denied.
 await assert.rejects(phase2.handle({actor:'',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:401});
 await assert.rejects(phase2.handle({actor:'member-a',method:'POST',url:ctxUrl(RUN_ID,validParams),idempotencyKey:randomUUID(),body:async()=>({})}),{status:404});
 await assert.rejects(phase2.handle({actor:'member-a',method:'PATCH',url:ctxUrl(RUN_ID,validParams),idempotencyKey:randomUUID(),body:async()=>({})}),{status:404});
 await assert.rejects(phase2.handle({actor:'member-a',method:'DELETE',url:ctxUrl(RUN_ID,validParams)}),{status:405});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,extra:'1'})}),{status:400});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,purpose:'external_model'})}),{status:400});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,kind:'finance'})}),{status:400});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,decision_revision:'0'})}),{status:400});
 const dupUrl=ctxUrl(RUN_ID,validParams);dupUrl.searchParams.append('purpose','internal_review');
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:dupUrl}),{status:400});

 // Foreign project, foreign object, outsider, nonmember admin, disabled user denied.
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,project_id:Q,object_id:OTHER_NODE_ID,revision:1})}),{status:409});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,object_id:OTHER_NODE_ID,revision:1})}),{status:404});
 await assert.rejects(phase2.handle({actor:'outsider',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:404});
 await assert.rejects(phase2.handle({actor:'admin-nonmember',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:404});
 await assert.rejects(phase2.handle({actor:'disabled-member',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:403});

 // Stale decision/project/object revisions, superseded deliverable, retired phase, modified source denied.
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,decision_revision:1})}),{status:409});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,revision:3})}),{status:409});
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,kind:'deliverable_revision',object_id:REV1_ID,revision:1})}),{status:404});
 state.phases.get(P+':'+PHASE_ID).state='retired';
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,{...validParams,kind:'phase',object_id:PHASE_ID,revision:3})}),{status:404});
 state.phases.get(P+':'+PHASE_ID).state='active';

 state.projects.get(P).revision=3;
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:409});
 state.projects.get(P).revision=2;

 state.messageEditRevision=1;
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:409});
 state.messageEditRevision=0;

 // Revoked native source (restricted room, recalled message, room removal), revoked project membership, archived project, missing K schema.
 state.messageRestricted=true;
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:403});
 state.messageRestricted=false;

 state.messageRecalled=true;
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:409});
 state.messageRecalled=false;

 state.roomMember=false;
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:403});
 state.roomMember=true;

 const saved=state.members.get(P+':member-a');
 state.members.delete(P+':member-a');
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:403});
 state.members.set(P+':member-a',saved);

 state.projects.get(P).archived_at=new Date('2026-12-31T00:00:00Z');
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:403});
 state.projects.get(P).archived_at=null;

 state.kSchemaVersions=[1,2,3,4,5,6,7];
 await assert.rejects(phase2.handle({actor:'member-a',method:'GET',url:ctxUrl(RUN_ID,validParams)}),{status:503});
 state.kSchemaVersions=[1,2,3,4,5,6,7,8];

 // External model assess route remains 503 (unmounted) and never triggers executionContext.
 const beforeAssessCalls=executionCalls;
 await assert.rejects(phase2.handle({actor:'member-a',method:'POST',url:new URL('http://fixture/api/phase2/v1/project-decisions/'+RUN_ID+'/assess'),idempotencyKey:randomUUID(),body:async()=>({confirmProvider:true,decisionRevision:2,projectId:P,language:'en'})}),{status:503});
 assert.equal(executionCalls,beforeAssessCalls);

 // Even when a synthetic provider is explicitly mounted on createPhase2Routes, /assess never invokes loadExecutionContext.
 let isolatedCalls=0;
 const decisionSvc=createProjectDecisionService(pool,{
  assertProjectAccess,
  loadSource:async(c,actor,ref)=>({...ref,revision:0,text:state.messageText}),
  loadExecutionContext:async(...args)=>{isolatedCalls++;return createExecutionDecisionContext()(...args)}
 });
 const provider=createProjectWorkProvider({service:decisionSvc,authorize:async()=>false,assess:async()=>{throw Error('Should not run')}});
 const stub={ready:async()=>true};
 const withProvider=createPhase2Routes({calendar:stub,mail:stub,decision:decisionSvc,provider,schemaCheck:async()=>true,executionContextEnabled:true,executionContextReady:async()=>true});
 await assert.rejects(withProvider.handle({actor:'member-a',method:'POST',url:new URL('http://fixture/api/phase2/v1/project-decisions/'+RUN_ID+'/assess'),idempotencyKey:randomUUID(),body:async()=>({confirmProvider:true,decisionRevision:2,projectId:P,language:'en'})}),{status:403});
 assert.equal(isolatedCalls,0);
 assert.equal(state.writeQueries.length,0);
});
