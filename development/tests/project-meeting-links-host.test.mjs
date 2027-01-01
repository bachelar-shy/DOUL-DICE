import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createProjectExecutionHost} from '../services/project-execution/host.mjs';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
import {createExecutionMeetingLinks,meetingLinksReady} from '../services/project-execution/meeting-links.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {configuredProjectMeetingLinksMode} from '../infra/pilot-runtime-config.mjs';
import {readFile} from 'node:fs/promises';

const P='11111111-1111-4111-8111-111111111111';
const Q='22222222-2222-4222-8222-222222222222';
const M1='33333333-3333-4333-8333-333333333333';
const M2='44444444-4444-4444-8444-444444444444';
const ROOM='room-p06-fixture';

function createSyntheticPool(overrides={}){
 const state={
  baseReady:true,
  meetingSchemaReady:true,
  meetingReadyError:null,
  queries:[],
  users:new Map([
   ['host-user',{id:'host-user',name:'Host User',role:'member',enabled:1}],
   ['member-user',{id:'member-user',name:'Member User',role:'member',enabled:1}],
   ['outsider-user',{id:'outsider-user',name:'Outsider User',role:'member',enabled:1}],
   ['admin-nonmember',{id:'admin-nonmember',name:'Admin Nonmember',role:'super_admin',enabled:1}],
   ['disabled-user',{id:'disabled-user',name:'Disabled User',role:'member',enabled:0}]
  ]),
  projects:new Map([
   [P,{id:P,code:'P06-A',name:'Synthetic P06 Alpha',created_at:new Date('2026-12-01T00:00:00Z'),archived_at:null,revision:1}],
   [Q,{id:Q,code:'P06-B',name:'Synthetic P06 Beta',created_at:new Date('2026-12-01T00:00:00Z'),archived_at:null,revision:1}]
  ]),
  projectMembers:new Map([
   [P+':host-user',{project_id:P,user_id:'host-user',role:'manager'}],
   [P+':member-user',{project_id:P,user_id:'member-user',role:'member'}],
   [P+':disabled-user',{project_id:P,user_id:'disabled-user',role:'member'}],
   [Q+':host-user',{project_id:Q,user_id:'host-user',role:'manager'}]
  ]),
  roomMembers:new Set([ROOM+':host-user',ROOM+':member-user',ROOM+':outsider-user',ROOM+':disabled-user']),
  memberEpochs:new Map([
   [ROOM+':host-user','epoch-host-1'],
   [ROOM+':member-user','epoch-member-1'],
   [ROOM+':outsider-user','epoch-outsider-1'],
   [ROOM+':disabled-user','epoch-disabled-1']
  ]),
  groupPolicies:new Map([[ROOM,{restrict_sharing:0}]]),
  meetings:new Map([
   [M1,{id:M1,room_id:ROOM,host_id:'host-user',title:'Synthetic Linked Meeting',kind:'meeting',version:1}],
   [M2,{id:M2,room_id:ROOM,host_id:'host-user',title:'Unlinked Synthetic Meeting',kind:'meeting',version:1}]
  ]),
  meetingMembers:new Map([
   [M1+':host-user',{meeting_id:M1,user_id:'host-user',membership_epoch:'epoch-host-1',role:'host',state:'left'}],
   [M1+':member-user',{meeting_id:M1,user_id:'member-user',membership_epoch:'epoch-member-1',role:'member',state:'admitted'}],
   [M1+':disabled-user',{meeting_id:M1,user_id:'disabled-user',membership_epoch:'epoch-disabled-1',role:'member',state:'left'}],
   [M2+':host-user',{meeting_id:M2,user_id:'host-user',membership_epoch:'epoch-host-1',role:'host',state:'left'}],
   [M2+':member-user',{meeting_id:M2,user_id:'member-user',membership_epoch:'epoch-member-1',role:'member',state:'left'}]
  ]),
  links:[],
  linkVersions:[],
  streamBumps:[],
  ...overrides
 };

 function latestVersion(projectId,linkId){
  let best=null;
  for(const v of state.linkVersions){
   if(v.project_id===projectId&&v.link_id===linkId&&(!best||v.revision>best.revision))best=v;
  }
  return best;
 }

 function isRestricted(roomId){return state.groupPolicies.get(roomId)?.restrict_sharing===1;}
 function userEnabled(userId){return state.users.get(userId)?.enabled===1;}
 function currentMeetingAccess(meetingId,actor){
  const m=state.meetings.get(meetingId);if(!m||m.kind!=='meeting'||isRestricted(m.room_id))return null;
  const mm=state.meetingMembers.get(meetingId+':'+actor);
  if(!mm||!['admitted','left'].includes(mm.state))return null;
  if(!state.roomMembers.has(m.room_id+':'+actor))return null;
  const epoch=state.memberEpochs.get(m.room_id+':'+actor);
  if(epoch!==mm.membership_epoch||!userEnabled(actor))return null;
  return {id:m.id,title:m.title,version:m.version,host_id:m.host_id,role:mm.role,state:mm.state,epoch};
 }

 async function execute(sql,params=[]){
  state.queries.push(sql);
  if(/^(BEGIN|COMMIT|ROLLBACK|SET TRANSACTION)/.test(sql))return {rows:[]};
  if(/\b(CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(sql))throw Error('Unexpected DDL in runtime query: '+sql);

  if(sql.includes('FROM dice_project_execution.schema_version')){
   return {rows:[{versions:state.baseReady?[1,2,3,4,5,6,7,8]:[1,2,3,4,5,6,7]}]};
  }
  if(sql.includes("to_regclass('dice_projects.registration_requests')")){
   return {rows:[{ready:state.baseReady}]};
  }
  if(sql.includes("to_regclass('public.dice_meeting_project_links')")){
   if(state.meetingReadyError)throw Object.assign(Error('Simulated PG error'),{code:state.meetingReadyError});
   return {rows:[{ready:state.meetingSchemaReady}]};
  }
  if(sql.includes('FOR NO KEY UPDATE OF p')){
   const p=state.projects.get(params[0]),pm=state.projectMembers.get(params[0]+':'+params[1]);
   return {rows:p&&pm&&userEnabled(params[1])&&!p.archived_at?[{id:p.id}]:[]};
  }
  if(sql.includes('FROM public.users u JOIN public.employee_profiles e')){
   const u=state.users.get(params[0]);
   return {rows:u&&u.enabled===1?[{id:u.id,name:u.name,role:u.role}]:[]};
  }
  if(sql.includes('FROM dice_tasks.projects p JOIN dice_tasks.project_members m')){
   const p=state.projects.get(params[0]),pm=state.projectMembers.get(params[0]+':'+params[1]);
   return {rows:p&&pm?[{...p,role:pm.role}]:[]};
  }
  if(sql.includes('FROM dice_tasks.items i JOIN dice_tasks.categories cat')){
   return {rows:[]};
  }
  if(sql.includes('SELECT m.id,m.title,m.version,m.host_id,mm.role,mm.state,e.epoch FROM public.dice_meetings m')){
   const r=currentMeetingAccess(params[0],params[1]);
   return {rows:r?[r]:[]};
  }
  if(sql.includes('SELECT m.id,m.title,m.version,v.revision,v.active,v.source_version,v.actor_epoch,e.epoch FROM public.dice_meetings m')){
   const [projectId,actor,after,limit]=params;
   const rows=[];
   for(const m of [...state.meetings.values()].sort((a,b)=>a.id.localeCompare(b.id))){
    if(m.kind!=='meeting'||m.host_id!==actor||isRestricted(m.room_id))continue;
    if(after!==null&&!(m.id>after))continue;
    const access=currentMeetingAccess(m.id,actor);
    if(!access||access.role!=='host')continue;
    const l=state.links.find(x=>x.project_id===projectId&&x.meeting_id===m.id);
    const v=l?latestVersion(projectId,l.id):null;
    rows.push({id:m.id,title:m.title,version:m.version,revision:v?.revision??null,active:v?.active??null,source_version:v?.source_version??null,actor_epoch:v?.actor_epoch??null,epoch:access.epoch});
   }
   return {rows:rows.slice(0,limit)};
  }
  if(sql.includes('FROM public.dice_meeting_project_links l JOIN LATERAL')&&sql.includes('JOIN public.dice_meetings m')){
   const [projectId,actor,after,limit]=params;
   const rows=[];
   for(const l of [...state.links].sort((a,b)=>a.id.localeCompare(b.id))){
    if(l.project_id!==projectId)continue;
    if(after!==null&&!(l.id>after))continue;
    const v=latestVersion(l.project_id,l.id);
    if(!v||!v.active)continue;
    const m=state.meetings.get(l.meeting_id);
    if(!m||m.kind!=='meeting'||m.version!==v.source_version||m.host_id!==v.actor_id||isRestricted(m.room_id))continue;
    const actorAccess=currentMeetingAccess(m.id,actor);
    if(!actorAccess)continue;
    const hostAccess=currentMeetingAccess(m.id,v.actor_id);
    if(!hostAccess||hostAccess.role!=='host'||hostAccess.epoch!==v.actor_epoch)continue;
    if(!state.projectMembers.has(l.project_id+':'+v.actor_id))continue;
    rows.push({id:l.id,project_id:l.project_id,meeting_id:l.meeting_id,revision:v.revision,active:v.active,source_version:v.source_version,actor_id:v.actor_id,actor_epoch:v.actor_epoch});
   }
   return {rows:rows.slice(0,limit)};
  }
  if(sql.includes('FROM public.dice_meeting_project_links l JOIN LATERAL')&&sql.includes('WHERE l.project_id=$1 AND l.meeting_id=$2')){
   const l=state.links.find(x=>x.project_id===params[0]&&x.meeting_id===params[1]);
   if(!l)return {rows:[]};
   const v=latestVersion(l.project_id,l.id);
   return {rows:v?[{id:l.id,project_id:l.project_id,meeting_id:l.meeting_id,revision:v.revision,active:v.active,source_version:v.source_version,actor_id:v.actor_id,actor_epoch:v.actor_epoch}]:[]};
  }
  if(sql.includes('FROM public.dice_meeting_project_link_versions v JOIN public.dice_meeting_project_links l')&&sql.includes('WHERE v.actor_id=$1 AND v.operation_id=$2')){
   const v=state.linkVersions.find(x=>x.actor_id===params[0]&&x.operation_id===params[1]);
   if(!v)return {rows:[]};
   const l=state.links.find(x=>x.project_id===v.project_id&&x.id===v.link_id);
   return {rows:[{id:l.id,project_id:l.project_id,meeting_id:l.meeting_id,revision:v.revision,active:v.active,source_version:v.source_version,request_hash:v.request_hash,actor_epoch:v.actor_epoch}]};
  }
  if(sql.startsWith('INSERT INTO public.dice_meeting_project_links(')){
   const [project_id,meeting_id]=params;
   if(state.links.some(x=>x.project_id===project_id&&x.meeting_id===meeting_id))throw Object.assign(Error('duplicate'),{code:'23505'});
   const row={id:randomUUID(),project_id,meeting_id};
   state.links.push(row);
   return {rows:[{id:row.id}]};
  }
  if(sql.startsWith('INSERT INTO public.dice_meeting_project_link_versions(')){
   const [project_id,link_id,revision,active,source_version,actor_id,actor_epoch,reason,operation_id,request_hash]=params;
   if(state.linkVersions.some(x=>x.actor_id===actor_id&&x.operation_id===operation_id||x.project_id===project_id&&x.link_id===link_id&&x.revision===revision))throw Object.assign(Error('duplicate'),{code:'23505'});
   const row={project_id,link_id,revision,active,source_version,actor_id,actor_epoch,reason,operation_id,request_hash};
   state.linkVersions.push(row);
   return {rows:[{revision:row.revision,active:row.active,source_version:row.source_version}]};
  }
  if(sql.startsWith('INSERT INTO public.dice_core_stream(')){
   state.streamBumps.push(params[0]);
   return {rows:[]};
  }
  throw Error('Unhandled synthetic SQL: '+sql);
 }

 const pool={
  state,
  query:execute,
  async connect(){return {query:execute,release(){}};}
 };
 return pool;
}

const urlFor=(project,suffix='')=>new URL('http://fixture/api/projects/'+project+'/execution/meeting-links'+suffix);

test('default-off host denies meeting-links routes and omits meeting_links capability without probing candidate tables',async()=>{
 const pool=createSyntheticPool({meetingSchemaReady:false});
 const host=createProjectExecutionHost(pool);
 assert.deepEqual(host.capabilities,{finance_records:false,workforce_declarations:false,management:false});
 assert.equal(host.capabilities.meeting_links,undefined);
 assert.equal(host.meetingLinks,null);
 assert.equal(await host.ready(),true);
 assert.ok(!pool.state.queries.some(q=>q.includes('dice_meeting_project_links')));

 await assert.rejects(host.handle({actor:'host-user',method:'GET',url:urlFor(P)}),{status:404});
 await assert.rejects(host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')}),{status:404});
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:0,active:true,source_version:1,reason:'Denied when off'})}),{status:404});

 // Even when candidate schema IS present, default-off still denies.
 pool.state.meetingSchemaReady=true;
 await assert.rejects(host.handle({actor:'host-user',method:'GET',url:urlFor(P)}),{status:404});
});

test('authenticated web bootstrap derives the workspace tab only from the server meeting_links capability',async()=>{
 const source=await readFile(new URL('../apps/web/v018/phase2-host.js',import.meta.url),'utf8');
 assert.match(source,/projectMeetingLinks:info\?\.project_execution_capabilities\?\.meeting_links===true/);
 assert.match(source,/enableMeetingLinks:capabilities\.projectMeetingLinks/);
 assert.doesNotMatch(source,/projectMeetingLinks:\s*true|enableMeetingLinks:\s*true/);
 for(const [serverValue,enabled] of [[true,true],[false,false],[undefined,false]]){
  const info={project_execution:true,project_execution_capabilities:{...(serverValue===undefined?{}:{meeting_links:serverValue})}};
  const match=source.match(/projectMeetingLinks:info\?\.project_execution_capabilities\?\.meeting_links===true/);
  assert.ok(match);
  const resolved=Function('info','return '+match[0].split(':').slice(1).join(':'))(info);
  assert.equal(resolved,enabled);
 }
});

test('host and routes reject invalid meeting-links policies or unapproved adapter injection',()=>{
 const pool=createSyntheticPool();
 const adapter=createExecutionMeetingLinks(pool);
 for(const badMode of ['on',true,'all','internal_review',null,123]){
  assert.throws(()=>createProjectExecutionHost(pool,{meetingLinksMode:badMode}),/Unsupported meeting links policy/);
 }
 assert.throws(()=>createProjectExecutionHost(pool,{meetingLinks:adapter}),/requires explicit native_typed policy/);
 assert.throws(()=>createProjectExecutionHost(pool,{meetingLinksMode:'off',meetingLinks:adapter}),/requires explicit native_typed policy/);
 assert.throws(()=>createProjectExecutionHost(pool,{meetingLinksMode:'native_typed',meetingLinks:{}}),/Invalid meeting links adapter/);
 assert.throws(()=>createExecutionRoutes(pool,{meetingLinks:true}),/Invalid meeting links adapter/);
 assert.throws(()=>createExecutionRoutes(pool,{meetingLinks:{}}),/Invalid meeting links adapter/);
});

test('explicitly enabled host requires candidate migration, grants, non-privileged role and immutability triggers without DDL',async()=>{
 const pool=createSyntheticPool({meetingSchemaReady:false});
 const host=createProjectExecutionHost(pool,{meetingLinksMode:'native_typed'});
 assert.equal(host.capabilities.meeting_links,true);
 assert.ok(host.meetingLinks&&typeof host.meetingLinks.ready==='function');

 assert.equal(await host.ready(),false);
 assert.equal(await host.meetingLinks.ready(),false);

 // Verify preflight SQL checks exact candidate tables, native tables, grants, triggers, and restricted role with no DDL.
 const readySql=pool.state.queries.find(q=>q.includes("to_regclass('public.dice_meeting_project_links')"));
 assert.ok(readySql);
 assert.ok(!/\b(CREATE|ALTER|DROP|GRANT|REVOKE)\b/i.test(readySql));
 for(const token of [
  "to_regclass('public.dice_meeting_project_links')",
  "to_regclass('public.dice_meeting_project_link_versions')",
  "to_regclass('public.dice_meetings')",
  "to_regclass('public.dice_meeting_members')",
  "to_regclass('dice_tasks.project_members')",
  "to_regclass('public.dice_core_stream')",
  "has_table_privilege(refs.project_members,'SELECT')",
  "has_any_column_privilege(refs.project_members,'UPDATE')",
  "has_table_privilege(refs.core_stream,'SELECT')",
  "has_table_privilege(refs.core_stream,'INSERT')",
  "has_table_privilege(refs.core_stream,'UPDATE')",
  "NOT (r.rolsuper OR r.rolcreatedb OR r.rolcreaterole OR r.rolbypassrls)",
  "has_table_privilege(refs.links,'SELECT')",
  "has_table_privilege(refs.links,'INSERT')",
  "NOT has_table_privilege(refs.links,'UPDATE')",
  "NOT has_table_privilege(refs.links,'DELETE')",
  "NOT has_table_privilege(refs.links,'TRUNCATE')",
  "has_table_privilege(refs.versions,'SELECT')",
  "has_table_privilege(refs.versions,'INSERT')",
  "NOT has_table_privilege(refs.versions,'UPDATE')",
  "NOT has_table_privilege(refs.versions,'DELETE')",
  "NOT has_table_privilege(refs.versions,'TRUNCATE')",
  "tgname='meeting_project_link_immutable'",
  "tgname='meeting_project_link_version_immutable'",
  "tgenabled='O'"
 ])assert.ok(readySql.includes(token),'Missing readiness check: '+token);

 // Missing schema denies route calls with 503 rather than running DDL or falling back.
 await assert.rejects(host.handle({actor:'host-user',method:'GET',url:urlFor(P)}),{status:503});
 await assert.rejects(host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')}),{status:503});
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:0,active:true,source_version:1,reason:'Unavailable before migration'})}),{status:503});

 // PG permission/relation errors map to false in preflight rather than crashing.
 for(const code of ['42P01','3F000','42501']){
  pool.state.meetingReadyError=code;
  assert.equal(await meetingLinksReady(pool),false);
  assert.equal(await host.ready(),false);
 }
 pool.state.meetingReadyError=null;
 pool.state.meetingSchemaReady=true;
 assert.equal(await host.ready(),true);
 assert.equal(await host.meetingLinks.ready(),true);
});

test('enabled host enforces host/participant/version/restricted-room/membership/archive guards and source revocation',async()=>{
 const pool=createSyntheticPool({meetingSchemaReady:true});
 const host=createProjectExecutionHost(pool,{meetingLinksMode:'native_typed'});
 assert.equal(await host.ready(),true);

 // Outsider, nonmember admin and disabled member are denied on all routes.
 for(const deniedActor of ['outsider-user','admin-nonmember','disabled-user']){
  await assert.rejects(host.handle({actor:deniedActor,method:'GET',url:urlFor(P)}),{status:403});
  await assert.rejects(host.handle({actor:deniedActor,method:'GET',url:urlFor(P,'/candidates')}),{status:403});
  await assert.rejects(host.handle({actor:deniedActor,method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:0,active:true,source_version:1,reason:'Denied actor'})}),{status:403});
 }

 // Non-host project member sees no link candidates and cannot create links.
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P,'/candidates')}),{items:[],next_cursor:null,can_write:true});
 await assert.rejects(host.handle({actor:'member-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:0,active:true,source_version:1,reason:'Non-host denied'})}),{status:404});

 // Host sees candidates and links exact version 1 idempotently.
 const candidates=await host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')});
 assert.equal(candidates.can_write,true);
 assert.equal(candidates.items.length,2);
 assert.equal(candidates.items[0].active,false);

 const input={expected_revision:0,active:true,source_version:1,reason:'Explicit synthetic host link'};
 const op1=randomUUID();
 const created=await host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:op1,body:async()=>input});
 assert.equal(created.revision,1);
 assert.equal(created.active,true);
 assert.equal(created.source_version,1);
 assert.deepEqual(await host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:op1,body:async()=>input}),created);
 assert.equal(pool.state.linkVersions.length,1);
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:op1,body:async()=>({...input,reason:'Modified replay'})}),{status:409});

 // Authorized participant sees scoped metadata only (no recording/transcript/roster/attendance) and not unlinked meeting M2.
 const visible=await host.handle({actor:'member-user',method:'GET',url:urlFor(P)});
 assert.equal(visible.items.length,1);
 assert.deepEqual(Object.keys(visible.items[0]).sort(),['module','object_id','project_id','relation_id','revision','source_version','title']);
 assert.equal(visible.items[0].object_id,M1);
 assert.equal(visible.items[0].title,'Synthetic Linked Meeting');
 assert.ok(!JSON.stringify(visible).includes(M2));

 // Common overview surfaces meetings only when explicitly injected; default stays unavailable.
 const defaultOverview=await createProjectService(pool).overview('member-user',P);
 assert.equal(defaultOverview.sections.meetings.available,false);
 const mountedOverview=await createProjectService(pool,{adapters:{meetings:host.meetingLinks}}).overview('member-user',P);
 assert.equal(mountedOverview.sections.meetings.available,true);
 assert.equal(mountedOverview.sections.meetings.items[0].object_id,M1);

 // Different project stays isolated.
 assert.deepEqual(await host.handle({actor:'host-user',method:'GET',url:urlFor(Q)}),{items:[],next_cursor:null});

 // Source version change hides link until explicit repin; stale replay is rejected.
 pool.state.meetings.get(M1).version=2;
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P)}),{items:[],next_cursor:null});
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:op1,body:async()=>input}),{status:409});
 const repinned=await host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({...input,expected_revision:1,source_version:2})});
 assert.equal(repinned.revision,2);
 assert.equal((await host.handle({actor:'member-user',method:'GET',url:urlFor(P)})).items[0].source_version,2);

 // Restricted room hides linked meeting and candidates and blocks writes.
 pool.state.groupPolicies.set(ROOM,{restrict_sharing:1});
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P)}),{items:[],next_cursor:null});
 assert.deepEqual((await host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')})).items,[]);
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:2,active:false,source_version:2,reason:'Blocked while restricted'})}),{status:404});
 pool.state.groupPolicies.set(ROOM,{restrict_sharing:0});

 // Participant removal hides link from that participant without affecting host.
 pool.state.meetingMembers.get(M1+':member-user').state='removed';
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P)}),{items:[],next_cursor:null});
 assert.equal((await host.handle({actor:'host-user',method:'GET',url:urlFor(P)})).items.length,1);
 pool.state.meetingMembers.get(M1+':member-user').state='admitted';

 // Host epoch change invalidates link visibility and candidates until host refreshes native epoch & repins.
 pool.state.memberEpochs.set(ROOM+':host-user','epoch-host-2');
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P)}),{items:[],next_cursor:null});
 assert.deepEqual((await host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')})).items,[]);
 pool.state.meetingMembers.get(M1+':host-user').membership_epoch='epoch-host-2';
 const refreshed=await host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({...input,expected_revision:2,source_version:2})});
 assert.equal(refreshed.revision,3);
 assert.equal((await host.handle({actor:'member-user',method:'GET',url:urlFor(P)})).items.length,1);

 // Archived project keeps authorized reads but blocks writes.
 pool.state.projects.get(P).archived_at=new Date('2026-12-31T00:00:00Z');
 assert.equal((await host.handle({actor:'member-user',method:'GET',url:urlFor(P)})).items.length,1);
 assert.equal((await host.handle({actor:'host-user',method:'GET',url:urlFor(P,'/candidates')})).can_write,false);
 await assert.rejects(host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:3,active:false,source_version:2,reason:'Archived write denied'})}),{status:403});
 pool.state.projects.get(P).archived_at=null;

 // Explicit unlink appends revision 4 and hides meeting while retaining append-only history.
 const unlinked=await host.handle({actor:'host-user',method:'PATCH',url:urlFor(P,'/'+M1),operationId:randomUUID(),body:async()=>({expected_revision:3,active:false,source_version:2,reason:'Revoke link'})});
 assert.equal(unlinked.revision,4);
 assert.equal(unlinked.active,false);
 assert.deepEqual(await host.handle({actor:'member-user',method:'GET',url:urlFor(P)}),{items:[],next_cursor:null});
 assert.equal(pool.state.linkVersions.length,4);
});

test('pilot config validation and CLI preflight keep P06 default-off and enforce prerequisites',t=>{
 const dir=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'dice-p06-config-')));
 t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
 fs.chmodSync(dir,0o700);
 const file=path.join(dir,'runtime.json'),identity=path.join(dir,'dummy-identity.sqlite');
 fs.writeFileSync(identity,'synthetic only',{mode:0o600});
 const base={mode:'existing-password-pilot',host:'127.0.0.1',port:18826,pgPort:5432,pgDatabase:'dice',pgUser:'dice_runtime',pgPassword:'synthetic-test-value-not-used-for-authentication',identity,phase2:true,nativeTasks:true,domainAdmin:true,projectLinks:true,projectExecution:true};
 const entry=fileURLToPath(new URL('../infra/run-pg-password-pilot.mjs',import.meta.url));
 const write=value=>fs.writeFileSync(file,JSON.stringify(value),{mode:0o600});
 const preflight=()=>spawnSync(process.execPath,[entry,'--verify-web-ui-config',file],{encoding:'utf8',timeout:15000});

 assert.equal(configuredProjectMeetingLinksMode(base),'off');
 assert.equal(configuredProjectMeetingLinksMode({...base,projectMeetingLinksMode:'off'}),'off');
 assert.equal(configuredProjectMeetingLinksMode({...base,projectMeetingLinksMode:'native_typed'}),'native_typed');
 for(const invalid of [true,'on','all','internal_review',null]){
  assert.throws(()=>configuredProjectMeetingLinksMode({...base,projectMeetingLinksMode:invalid}),/Unsupported project meeting links policy/);
 }
 for(const req of ['projectExecution','phase2','nativeTasks','domainAdmin','projectLinks']){
  assert.throws(()=>configuredProjectMeetingLinksMode({...base,[req]:false,projectMeetingLinksMode:'native_typed'}),/require authenticated Phase 2 and project execution/);
 }

 // Default-off CLI preflight omits projectMeetingLinksMode.
 write(base);
 let r=preflight();
 assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:false,build:null,generation:null,legacyBuild:null});

 // Explicit native_typed CLI preflight succeeds when prerequisites are set and never prints secrets.
 write({...base,projectMeetingLinksMode:'native_typed'});
 r=preflight();
 assert.equal(r.status,0,r.stderr);
 assert.deepEqual(JSON.parse(r.stdout),{status:'CONFIG_PREFLIGHT_PASS',enabled:false,build:null,generation:null,legacyBuild:null,projectMeetingLinksMode:'native_typed'});
 assert.ok(!r.stdout.includes(base.pgPassword)&&!r.stderr.includes(base.pgPassword));

 // Missing projectExecution or invalid mode fails CLI preflight.
 write({...base,projectExecution:false,projectMeetingLinksMode:'native_typed'});
 r=preflight();
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/require authenticated Phase 2 and project execution/);

 write({...base,projectMeetingLinksMode:'on'});
 r=preflight();
 assert.notEqual(r.status,0);
 assert.match(r.stderr,/Unsupported project meeting links policy/);
});
