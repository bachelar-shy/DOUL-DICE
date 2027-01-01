// K-owned supplemental check: execute the published integration fixture with one
// exact hook. The shared tracked fixture is never edited. All data are disposable.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFile,writeFile,unlink} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {createExecutionPhases} from '../services/project-execution/phases.mjs';
import {createExecutionPlan} from '../services/project-execution/plan.mjs';
import {createExecutionTaskLinks} from '../services/project-execution/task-links.mjs';
import {createExecutionBaselines} from '../services/project-execution/baselines.mjs';
import {createExecutionDeliverables} from '../services/project-execution/deliverables.mjs';
import {createExecutionIssues} from '../services/project-execution/issues.mjs';
import {checkExecutionK3} from './project-execution-k3-check.mjs';
import {checkExecutionK4} from './project-execution-k4-check.mjs';
import {checkExecutionConfiguration} from './project-execution-configuration-check.mjs';
import {createExecutionConfiguration} from '../services/project-execution/configuration.mjs';
import {createExecutionPeople} from '../services/project-execution/people.mjs';
import {createExecutionFileRefs} from '../services/project-execution/file-refs.mjs';
import {checkExecutionOverview} from './project-execution-overview-check.mjs';
import {createExecutionOverview} from '../services/project-execution/overview.mjs';
import {checkExecutionV7} from './project-execution-v7-check.mjs';
import {checkExecutionV8} from './project-execution-v8-check.mjs';
import {createExecutionFinanceReports} from '../services/project-execution/finance-reports.mjs';
import {createExecutionWorkforce} from '../services/project-execution/workforce.mjs';
import {createExecutionMeetingLinks} from '../services/project-execution/meeting-links.mjs';
import {createExecutionDecisionContext} from '../services/project-execution/decision-context.mjs';
import {withPgTransaction} from '../services/postgres-workspace.mjs';
import {createExecutionPeerReview} from '../services/project-execution/peer-review.mjs';
import {createExecutionFinanceDrafts} from '../services/project-execution/finance-drafts.mjs';
import {createExecutionCorrespondence} from '../services/project-execution/correspondence.mjs';
import {createProjectExecutionHost} from '../services/project-execution/host.mjs';
import {createProjectService} from '../services/projects/overview.mjs';
import {createCalendarProjectLinks} from '../services/calendar/project-links.mjs';
import {assertProjectAccess} from '../services/projects/registry.mjs';
import {checkExecutionCorrespondenceBrowser} from './browser-project-execution-fixture.mjs';

export async function checkExecutionHandoffs({pool,runtimePool,registry,nativeTasks,schema,actor,admin,member,outsider,project,mailProject,mailCategory,decisionTask,mailTask,mailLinks,mailMessage,mailPolicyDeny}){
 const op=randomUUID;
 const one=async(s,p=[]) => (await pool.query(s,p)).rows[0];
 for(const f of ['project-execution-schema-v1','project-execution-schema-v2','project-execution-schema-v3'])await schema(f);
 assert.equal((await one('SELECT count(*)::int AS n FROM dice_project_decision.task_handoffs WHERE task_id=$1',[decisionTask])).n,1);
 assert.equal((await one('SELECT count(*)::int AS n FROM dice_mail.task_handoffs WHERE task_id=$1',[mailTask])).n,1);
 // The archived Decision project cannot be mutated by the service. Seed
 // hypothetical pre-existing relations as fixture-owner only, to test read ACL.
 // This does not simulate a successful production write.
 async function seed(p,task){
  const phase=(await one("INSERT INTO dice_project_execution.phases(project_id,name,created_by,updated_by) VALUES($1,'Fixture previous phase',$2,$2) RETURNING id",[p,actor])).id;
  const node=(await one("INSERT INTO dice_project_execution.plan_nodes(project_id,phase_id,kind,name,state,created_by,updated_by) VALUES($1,$2,'work_package','Fixture previous node','planned',$3,$3) RETURNING id",[p,phase,actor])).id;
  await pool.query('INSERT INTO dice_project_execution.node_task_links(project_id,node_id,task_id,node_revision,task_revision,active,changed_by) VALUES($1,$2,$3,1,1,true,$4)',[p,node,task,actor]);
  return node
 }
 const l=createExecutionTaskLinks(runtimePool),dNode=await seed(project,decisionTask),mNode=await seed(mailProject,mailTask);
 assert.equal((await nativeTasks.detail(actor,decisionTask)).task.id,decisionTask);
 assert.equal((await nativeTasks.detail(actor,mailTask)).task.id,mailTask);
 assert.deepEqual(await l.list(actor,project,dNode),{items:[],next_cursor:null});
 assert.deepEqual(await l.list(actor,mailProject,mNode),{items:[],next_cursor:null});
 const current=await registry.get(admin,mailProject);
 await registry.setProjectMemberRole(admin,{project_id:mailProject,user_id:actor,expected_revision:current.revision,role:'manager',reason:'Fixture K handoff test'});
 const phases=createExecutionPhases(runtimePool),plan=createExecutionPlan(runtimePool);
 const phase=await phases.create(actor,mailProject,{name:'Fixture active plan'},op());
 const node=await plan.create(actor,mailProject,{phase_id:phase.id,kind:'work_package',name:'Fixture active package'},op());
 const body={active:true,expected_revision:0,node_revision:1,task_revision:1,reason:'Fixture explicit link'};
 await assert.rejects(l.change(actor,mailProject,node.id,mailTask,body,op()),{status:404});
 const task=(await nativeTasks.command(actor,'create',{title:'Ordinary independent native fixture task',category:mailCategory,visibility:'project',task_type:'action',preset:'2',create_request_id:op()})).created_task_id;
 const link=await l.change(actor,mailProject,node.id,task,body,op());
 assert.equal((await l.list(actor,mailProject,node.id)).items[0].id,link.id);
 const base=createExecutionBaselines(runtimePool),preview=await base.preview(actor,mailProject);
 const confirmed=await base.confirm(actor,mailProject,{expected_latest_version:0,expected_snapshot_hash:preview.snapshot_hash,reason:'Fixture operational reference'},op());
 const snapshot=(await base.get(actor,mailProject,confirmed.version)).snapshot;
 assert.ok(!JSON.stringify(snapshot).includes(task)&&!JSON.stringify(snapshot).includes(mailTask));
 console.log('PASS KX01 actual Mail/Decision handoff tables mask derived Task links, ordinary Task and baseline work with full common schema');
 const disabled='fixture-k3-disabled',nonmemberAdmin='fixture-k3-other-admin';
 await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[nonmemberAdmin]);
 await pool.query("INSERT INTO public.employee_profiles(user_id,role) VALUES($1,'super_admin')",[nonmemberAdmin]);
 await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[disabled]);
 await pool.query("INSERT INTO public.employee_profiles(user_id,role) VALUES($1,'member')",[disabled]);
 const p=await registry.createProject(admin,{code:'K3-COMBINED-A',name:'K3 combined fixture A',members:[actor,member,disabled]});
 const q=await registry.createProject(admin,{code:'K3-COMBINED-B',name:'K3 combined fixture B',members:[actor]});
 const P=p.project_id,Q=q.project_id;
 await registry.setProjectMemberRole(admin,{project_id:P,user_id:actor,expected_revision:p.revision,role:'manager',reason:'K3 combined fixture'});
 await registry.setProjectMemberRole(admin,{project_id:Q,user_id:actor,expected_revision:q.revision,role:'manager',reason:'K3 combined fixture'});
 await pool.query('UPDATE public.employee_profiles SET enabled=0 WHERE user_id=$1',[disabled]);
 const [pPhase,qPhase]=await Promise.all([phases.create(actor,P,{name:'Architecture'},op()),phases.create(actor,Q,{name:'Structure'},op())]);
 const [pNode,qNode]=await Promise.all([plan.create(actor,P,{phase_id:pPhase.id,kind:'work_package',name:'A'},op()),plan.create(actor,Q,{phase_id:qPhase.id,kind:'work_package',name:'B'},op())]);
 const k3=await checkExecutionK3({pool,runtimePool,schema,manager:actor,member,admin:nonmemberAdmin,outsider,disabled,P,Q,phase:pPhase.id,otherPhase:qPhase.id,node:pNode.id,otherNode:qNode.id});
 assert.equal((await base.get(actor,mailProject,confirmed.version)).snapshot.project_id,mailProject);
 assert.equal((await l.list(actor,mailProject,node.id)).items[0].id,link.id);
 const k4=await checkExecutionK4({pool,runtimePool,schema,manager:actor,member,outsider,admin:nonmemberAdmin,disabled,P,Q,phase:pPhase.id,otherPhase:qPhase.id,k3});
 const config=await checkExecutionConfiguration({pool,runtimePool,schema,manager:actor,member,outsider,admin:nonmemberAdmin,P,Q,k3});
 const overview=await checkExecutionOverview({runtimePool,manager:actor,member,admin:nonmemberAdmin,outsider,disabled,P,Q,k3,k4});
 const v7=await checkExecutionV7({pool,runtimePool,schema,manager:actor,member,admin:nonmemberAdmin,outsider,disabled,P,Q,k3,k6:config});
 const live=await mailLinks.setLink(actor,mailMessage,mailProject,{active:true,expected_revision:2,source_version:1,reason:'K fixture source evidence'},op());
 const common=createProjectService(runtimePool,{messengerLinks:true,adapters:{calendar:createCalendarProjectLinks(runtimePool,{assertProjectAccess}),mail:mailLinks}});
 const native=await common.overview(actor,mailProject);assert.ok(native.sections.mail.items.some(x=>x.object_id===mailMessage&&x.source_version===1));assert.equal(native.sections.calendar.available,true);assert.equal(native.sections.meetings.available,false);assert.ok(native.sections.tasks.items.some(x=>x.object_id===task));
 await assert.rejects(common.overview(outsider,mailProject),{status:403});
 const ds=createExecutionDeliverables(runtimePool),d=await ds.register(actor,mailProject,{phase_id:phase.id,code:'K-CORR-FIXTURE',title:'Synthetic issue candidate',discipline:'Architecture'},op());
 const r=await ds.addRevision(actor,mailProject,d.id,{expected_revision_no:0,revision_label:'P01',declared_sha256:null,note:'Fixture metadata'},op());
 const review=await ds.review(actor,mailProject,d.id,r.id,{expected_decision_no:0,outcome:'pass',checklist:[{code:'INDEX',result:'pass',note:''}],note:'Internal only'},op());
 const packet=await ds.preparePacket(actor,mailProject,{name:'Synthetic candidate',items:[{deliverable_id:d.id,revision_id:r.id,review_id:review.id}]},op());
 const evidence={event_kind:'reported_sent',event_date:'2026-12-06',message_id:mailMessage,source_version:1,relation_id:live.id,relation_revision:live.revision,manifest_hash:packet.manifest_hash};
 const corr=createExecutionCorrespondence(runtimePool,mailLinks),url=new URL('http://fixture/api/projects/'+mailProject+'/execution/review-packets/'+packet.id+'/correspondence');
 const unmountedHost=createProjectExecutionHost(runtimePool);
 await assert.rejects(unmountedHost.handle({actor,method:'GET',url}),{status:404});
 await assert.rejects(corr.record(actor,mailProject,packet.id,{...evidence,manifest_hash:'a'.repeat(64)},op()),{status:409});
 await assert.rejects(corr.record(actor,mailProject,packet.id,{...evidence,relation_revision:99},op()),{status:404});
 const key=op(),first=await corr.record(actor,mailProject,packet.id,evidence,key);
 assert.deepEqual(await corr.record(actor,mailProject,packet.id,evidence,key),first);assert.equal(first.external_event_verified,false);assert.equal(first.contract_acceptance_authorized,false);
 await assert.rejects(corr.record(actor,mailProject,packet.id,evidence,op()),{status:409});
 for(const event_kind of ['reported_received','reported_accepted'])await corr.record(actor,mailProject,packet.id,{...evidence,event_kind},op());
 const mailHost=createProjectExecutionHost(runtimePool,{mailEvidence:mailLinks});
 assert.equal((await mailHost.handle({actor,method:'GET',url})).items.length,3);
 await assert.rejects(mailHost.handle({actor:outsider,method:'GET',url}),{status:403});
 await checkExecutionCorrespondenceBrowser({pool:runtimePool,actor,project:mailProject,packet,mailLinks,calendarLinks:createCalendarProjectLinks(runtimePool,{assertProjectAccess}),mailTitle:'Source for manually reviewed event'});
 assert.equal((await corr.list(actor,mailProject,packet.id)).items.length,4);
 mailPolicyDeny.add(actor);try{assert.deepEqual(await corr.list(actor,mailProject,packet.id),{items:[],next_cursor:null});assert.deepEqual(await mailHost.handle({actor,method:'GET',url}),{items:[],next_cursor:null});await assert.rejects(corr.record(actor,mailProject,packet.id,evidence,key),{status:403})}finally{mailPolicyDeny.delete(actor)}
 await mailLinks.setLink(actor,mailMessage,mailProject,{active:false,expected_revision:live.revision,reason:'Fixture source revoked'},op());
 assert.deepEqual(await corr.list(actor,mailProject,packet.id),{items:[],next_cursor:null});assert.deepEqual(await mailHost.handle({actor,method:'GET',url}),{items:[],next_cursor:null});await assert.rejects(corr.record(actor,mailProject,packet.id,evidence,key),{status:404});
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.correspondence_reports'),{code:'42501'});
 console.log('PASS K37 actual common native overview, exact Mail-linked reported correspondence, policy revocation and no release authority');
 const v8=await checkExecutionV8({pool,runtimePool,schema,manager:actor,member,admin:nonmemberAdmin,outsider,disabled,P,Q,phase:pPhase.id,otherPhase:qPhase.id,k3,k4,v7});
 const afterOverview=await overview.view.summary(member,P,overview.date),afterWeekly=await overview.view.weekly(member,P,overview.start);

 assert.equal((await base.get(actor,mailProject,confirmed.version)).snapshot.project_id,mailProject);
 return {project:P,member,outsider,packet:k3.packet.id,manifestHash:k3.packet.manifest_hash,issue:k3.issue.id,deliverable:k3.deliverable.id,workRecord:k4.record.id,fileRevision:k4.source.revision,fileRef:k4.source.refId,range:k4.range,profileRevision:2,templateVersion:config.template.id,templateReview:config.review.id,overviewDate:overview.date,overviewStart:overview.start,overviewSummary:afterOverview,overviewWeekly:afterWeekly,v7QA:v7.qa,financeId:v7.commercial.id,financeManager:actor,financeAmount:v7.commercial.amount,correspondenceProject:mailProject,correspondencePacket:packet.id,correspondenceActor:actor,v8Financial:v8.financial,v8Staff:v8.staff,v8Source:v8.source};
}
export async function checkRestoredK3(runtimePool,fixture){
 const d=createExecutionDeliverables(runtimePool),i=createExecutionIssues(runtimePool);
 const p=await d.getPacket(fixture.member,fixture.project,fixture.packet);
 assert.equal(p.manifest_hash,fixture.manifestHash);assert.equal(p.release_authorized,false);assert.equal(p.references_current,false);
 assert.ok((await d.list(fixture.member,fixture.project)).items.some(x=>x.id===fixture.deliverable));
 assert.equal((await i.history(fixture.member,fixture.project,fixture.issue)).items[0].state,'verified');
 await assert.rejects(d.getPacket(fixture.outsider,fixture.project,fixture.packet),{status:403});
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.issue_versions'),{code:'42501'});
 console.log('PASS KX02 restored K3 exact revision candidate, issue history and membership ACL');
 const people=createExecutionPeople(runtimePool),files=createExecutionFileRefs(runtimePool);
 const work=(await people.list(fixture.member,fixture.project,fixture.range)).items.find(x=>x.id===fixture.workRecord);
 assert.equal(work.state,'approved');assert.equal(work.minutes,330);
 assert.equal((await people.history(fixture.member,fixture.project,work.id)).items.length,6);
 assert.deepEqual(await files.list(fixture.member,fixture.project,fixture.fileRevision),{items:[],next_cursor:null});
 assert.equal((await runtimePool.query('SELECT count(*)::int AS n FROM dice_project_execution.revision_file_refs WHERE id=$1',[fixture.fileRef])).rows[0].n,1);
 await assert.rejects(people.list(fixture.outsider,fixture.project,fixture.range),{status:403});
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.work_versions'),{code:'42501'});
 console.log('PASS KX03 restored approved work history and retained but inaccessible native file ref; restricted role');
 const configuration=createExecutionConfiguration(runtimePool);
 assert.equal((await configuration.profile(fixture.member,fixture.project)).profile.revision,fixture.profileRevision);
 assert.equal((await configuration.reviewTemplate(fixture.member,fixture.project,fixture.templateReview)).template_version.id,fixture.templateVersion);
 await assert.rejects(configuration.profile(fixture.outsider,fixture.project),{status:403});
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.qa_template_versions'),{code:'42501'});
 console.log('PASS KX04 restored profile and original QA template version, immutable reference and scoped ACL');
 const view=createExecutionOverview(runtimePool);
 assert.deepEqual(await view.summary(fixture.member,fixture.project,fixture.overviewDate),fixture.overviewSummary);
 assert.deepEqual(await view.weekly(fixture.member,fixture.project,fixture.overviewStart),fixture.overviewWeekly);
 await assert.rejects(view.summary(fixture.outsider,fixture.project,fixture.overviewDate),{status:403});
 await assert.rejects(view.weekly(fixture.outsider,fixture.project,fixture.overviewStart),{status:403});
 console.log('PASS KX05 restored exact dashboard and weekly projection; independent membership ACL');
 const peer=createExecutionPeerReview(runtimePool),finance=createExecutionFinanceDrafts(runtimePool);
 assert.equal((await peer.get(fixture.member,fixture.project,fixture.v7QA.doc,fixture.v7QA.rid)).assignment.reviewer_id,null);
 assert.equal((await finance.list(fixture.financeManager,fixture.project)).items.find(x=>x.id===fixture.financeId).version.amount_minor,fixture.financeAmount);
 await assert.rejects(finance.list(fixture.member,fixture.project),{status:403});
 assert.equal((await runtimePool.query('SELECT count(*)::int AS n FROM dice_project_execution.correspondence_reports WHERE project_id=$1 AND packet_id=$2',[fixture.correspondenceProject,fixture.correspondencePacket])).rows[0].n,4);
 await assert.rejects(runtimePool.query('DELETE FROM dice_project_execution.correspondence_reports'),{code:'42501'});
 console.log('PASS KX06 restored independent review, scoped finance grant and correspondence reports');
 const reports=createExecutionFinanceReports(runtimePool),workforce=createExecutionWorkforce(runtimePool),meetings=createExecutionMeetingLinks(runtimePool),decision=createExecutionDecisionContext();
 assert.deepEqual((await reports.list(fixture.financeManager,fixture.project,fixture.v8Financial.contract,{limit:50})).summary,fixture.v8Financial.summary);
 await assert.rejects(reports.list(fixture.member,fixture.project,fixture.v8Financial.contract),{status:403});
 assert.deepEqual(await workforce.weekly(fixture.financeManager,fixture.project,fixture.v8Staff.start),fixture.v8Staff.expected);
 await assert.rejects(workforce.weekly(fixture.member,fixture.project,fixture.v8Staff.start,'granted'),{status:403});
 assert.ok((await meetings.listOwn(fixture.member,fixture.project)).items.some(x=>x.object_id===fixture.v8Source.meeting));
 assert.deepEqual(await withPgTransaction(runtimePool,c=>decision(c,fixture.member,fixture.v8Source.reference)),fixture.v8Source.context);
 await assert.rejects(withPgTransaction(runtimePool,c=>decision(c,fixture.outsider,fixture.v8Source.reference)),{status:403});
 console.log('PASS KX07 restored exact reported ledger and workforce aggregates, native meeting relation, internal decision context and ACL');


}

async function run(){
 const original=new URL('./postgres-project-integration-v1.mjs',import.meta.url);
 const target=new URL('./.execution-handoff-fixture-'+randomUUID()+'.mjs',import.meta.url);
 const anchor=' // Verify the actual combined fixture archive, including the new typed handoff';
 let source=await readFile(original,'utf8');
 assert.equal(source.split(anchor).length,2,'Common fixture changed; review hook before execution');
 const invoke=" const k3Fixture=await checkExecutionHandoffs({pool,runtimePool,registry,nativeTasks,schema,actor:a,admin,member:b,outsider,project:P,mailProject:hp,mailCategory:eventProject.category_id,decisionTask:createdTask.created_task_id,mailTask:createdMailTask.created_task_id,mailLinks:runtimeMailLinks,mailMessage:hmail.id,mailPolicyDeny:denyPolicy});\n";
 const restoreAnchor="  pass('R02 combined restore ";
 assert.equal(source.split(restoreAnchor).length,2,'Common restore fixture changed');
 source="import {checkExecutionHandoffs,checkRestoredK3} from './postgres-project-execution-handoff-v1.mjs';\n"+source.replace(anchor,invoke+anchor).replace(restoreAnchor,"  await checkRestoredK3(restoredRuntime,k3Fixture);\n"+restoreAnchor);
 await writeFile(target,source,{flag:'wx',mode:0o600});
 try{
  const result=spawnSync(process.execPath,[fileURLToPath(target)],{stdio:'inherit',timeout:115000});
  if(result.error)throw result.error;
  assert.equal(result.status,0,'Combined execution fixture failed');
 }finally{await unlink(target)}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))await run();
