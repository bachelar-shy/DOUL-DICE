import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {InMemoryTransport} from '@modelcontextprotocol/sdk/inMemory.js';
import {buildFeedbackMcp} from './server.mjs';
import {createMemoryFeedbackRepository} from '../../services/feedback/repository-memory.mjs';
import {AUTOMATION_PREFIX,createFeedbackAutomationAuth,runFeedbackAutomation} from '../../services/feedback/automation.mjs';

const secret=randomBytes(32).toString('base64url');
const credential={label:'link',actor_id:'operator',sha256:createHash('sha256').update(secret).digest('hex'),
  expires_at:'2099-01-01T00:00:00Z',scopes:['link_release']};
const commit='b'.repeat(40),liveVersion='0.9.5';
const record={approved:true,evidence_id:'fixture',ticket_numbers:['FB-20261214-0001','FB-20261214-0002'],
  commit,version:liveVersion,first_fixed_version:'0.9.4',deployment_ref:'deploy:1',readback_ref:'read:1',
  tests:[{status:'pass',ref:'test:1'}]};
const gate={running_commit:commit,records:[record]};
function principal(release_gate,scopes=credential.scopes){
  return createFeedbackAutomationAuth({enabled:true,credentials:[{...credential,scopes}],release_gate})({authorization:'Bearer '+secret});
}
const body={commit,live_version:liveVersion,ticket_numbers:record.ticket_numbers,evidence_id:record.evidence_id};
const url=new URL(AUTOMATION_PREFIX+'/packages/link-release','http://127.0.0.1');
async function fixture(){
  const repo=createMemoryFeedbackRepository({users:[{id:'operator',role:'member',enabled:1}]});
  const reports=[];
  for(const _ of record.ticket_numbers)reports.push(await repo.createReport({reporter_id:'staff',category:'bug',
    description:'private marker',context_json:{},attachment_ids:[],now:new Date('2026-12-14T01:00:00Z')}));
  const run=(fields={},options={})=>runFeedbackAutomation({repo,principal:principal(gate),method:'POST',url,
    body:{...body,...fields},idempotencyKey:randomUUID(),liveVersion,...options});
  return {repo,reports,run};
}

test('only dedicated link credentials and complete gate records are accepted',async()=>{
  assert.throws(()=>principal(gate,['link_release','complete']));
  for(const change of [{approved:false},{tests:[]},{tests:[{status:'fail',ref:'test'}]},
    {tests:[{status:'pass'}]},{deployment_ref:''},{readback_ref:null},{ticket_numbers:[]},
    {version:'0.9.4'},{first_fixed_version:undefined}])
    assert.throws(()=>principal({...gate,records:[{...record,...change}]}));
  const {repo,run}=await fixture();
  for(const scope of ['read','progress','complete'])
    await assert.rejects(run({},{principal:principal(gate,[scope])}),{status:403});
  for(const suffix of ['','/complete','/progress'])
    await assert.rejects(run({},{url:new URL(AUTOMATION_PREFIX+'/tickets/'+record.ticket_numbers[0]+suffix,url),
      method:suffix?'POST':'GET'}),{status:403});
  await assert.rejects(run({},{principal:principal()}),{status:403});
  await assert.rejects(run({approved:true,tests:record.tests}),{status:400});
  await assert.rejects(run({evidence_id:'made-up'}),{status:403});
  for(const ticket_numbers of [[record.ticket_numbers[0]],['FB-20261214-9999',...record.ticket_numbers]])
    await assert.rejects(run({ticket_numbers}),{status:403});
  await assert.rejects(run({ticket_numbers:Array(2).fill(record.ticket_numbers[0])}),{status:400});
  await assert.rejects(run({commit:'c'.repeat(40)}),{status:409});
  await assert.rejects(run({live_version:'0.9.6'}),{status:409});
  await assert.rejects(run({},{liveVersion:'0.9.6'}),{status:409});
  await assert.rejects(run({},{principal:principal({...gate,running_commit:'a'.repeat(40)})}),{status:409});
  assert.deepEqual(await repo.listDevPackages(),[]);
  assert.deepEqual(await repo.listAllAudit(),[]);
});

test('retries verify the current package and approval, preserving reports and first-fixed history',async()=>{
  const {repo,reports,run}=await fixture();
  const idempotencyKey=randomUUID();
  const reply=await run({},{idempotencyKey});
  assert.equal(reply.package.first_fixed_version,'0.9.4');
  assert.equal(reply.package.release_version,'0.9.5');
  assert.doesNotMatch(JSON.stringify(reply),/private marker|read:1|staff|attachment/);
  assert.deepEqual(await run({ticket_numbers:[...record.ticket_numbers].reverse()},{idempotencyKey}),reply);
  assert.deepEqual(await run(),reply);
  const changed=principal({...gate,records:[{...record,readback_ref:'read:2'}]});
  await assert.rejects(run({},{principal:changed,idempotencyKey}),{code:'IDEMPOTENCY_CONFLICT'});
  await assert.rejects(run({},{principal:changed}),{code:'PACKAGE_CONFLICT'});
  const [pkg]=await repo.listDevPackages();
  assert.deepEqual(pkg.report_ids,reports.map(r=>r.id));
  assert.equal(pkg.approval_state,'released');
  assert.equal(pkg.test_evidence[0].ref,'test:1');
  for(const r of reports)assert.deepEqual(await repo.getReportByNumber(r.fb_number),r);
  await repo.updateDevPackage(pkg.id,pkg.revision,{approval_state:'archived'},new Date());
  await assert.rejects(run({},{idempotencyKey}),{code:'PACKAGE_CONFLICT'});
  await assert.rejects(run(),{code:'PACKAGE_CONFLICT'});
  assert.equal((await repo.listDevPackages()).length,1);
  const audit=await repo.listAllAudit();
  assert.equal(audit.length,1);
  assert.equal(audit[0].actor_id,'operator');
  assert.equal(audit[0].metadata_json.credential,'link');
  assert.deepEqual(audit[0].metadata_json.ticket_numbers,record.ticket_numbers);
  assert.equal(audit[0].metadata_json.readback_ref,'read:1');
});

test('link-only MCP exposes one strict tool and forwards selectors to the scoped API',async t=>{
  const {run}=await fixture();
  const server=buildFeedbackMcp({api_origin:url.origin,tokens:{link_release:secret}});
  const client=new Client({name:'fixture',version:'1'});
  const [a,b]=InMemoryTransport.createLinkedPair();
  t.after(()=>client.close());
  await server.connect(a);
  await client.connect(b);
  const name='link_feedback_release',operation_id=randomUUID();
  assert.deepEqual((await client.listTools()).tools.map(x=>x.name),[name]);
  const fetch=t.mock.method(globalThis,'fetch',async (path,options)=>{
    assert.equal(path.href,url.href);
    assert.equal(options.headers.Authorization,'Bearer '+secret);
    assert.equal(options.headers['Idempotency-Key'],operation_id);
    return Response.json(await run(JSON.parse(options.body),{method:options.method,idempotencyKey:operation_id}));
  });
  assert.ok((await client.callTool({name,arguments:{...body,operation_id,approved:true}})).isError);
  assert.equal(fetch.mock.callCount(),0);
  const result=await client.callTool({name,arguments:{...body,operation_id}});
  assert.equal(JSON.parse(result.content[0].text).package.state,'released');
});

test('recovered 0.9.4 has explicit reconstruction provenance, and missing reports block linking',async()=>{
  const {repo,run}=await fixture();
  const recovered={...record,version:'0.9.4',commit:'14e521a70aba111e941e520d53f9523f54bc31bb'};
  const options={principal:principal({running_commit:recovered.commit,records:[recovered]}),liveVersion:recovered.version};
  const result=await run({commit:recovered.commit,live_version:recovered.version},options);
  assert.equal(result.package.source_kind,'post_deploy_reconstruction');
  assert.match((await repo.getDevPackage(result.package.id)).scope_summary,/post_deploy_reconstruction/);
  const ticket_numbers=[...record.ticket_numbers,'FB-20261214-9999'];
  const missing=principal({...gate,records:[{...record,ticket_numbers}]});
  await assert.rejects(run({ticket_numbers},{principal:missing}),{code:'REPORT_SET_MISMATCH'});
  assert.equal((await repo.listDevPackages()).length,1);
});

test('separate complete still needs verification, matching release and operating readback',async()=>{
  const {repo,reports,run}=await fixture();
  const linked=await run();
  const [r,other]=reports;
  const complete=fields=>runFeedbackAutomation({repo,principal:principal(undefined,['complete']),method:'POST',
    url:new URL(AUTOMATION_PREFIX+'/tickets/'+r.fb_number+'/complete',url),liveVersion,idempotencyKey:randomUUID(),
    body:{package_id:linked.package.id,commit,live_version:liveVersion,expected_revision:2,
      public_summary:'Synthetic confirmation',readback_note:'Synthetic operating readback passed',...fields}});
  await assert.rejects(complete({expected_revision:1}),{code:'VERIFICATION_STAGE_REQUIRED'});
  await repo.updateReport(r.id,1,x=>{x.status='verification'},new Date());
  await assert.rejects(complete({readback_note:''}),{status:400});
  await assert.rejects(complete({commit:'c'.repeat(40)}),{code:'PACKAGE_RELEASE_EVIDENCE_REQUIRED'});
  assert.equal((await complete()).ticket.status,'resolved');
  assert.equal((await repo.getReport(r.id)).completion_notice_pending,true);
  assert.deepEqual(await repo.getReport(other.id),other);
});

test('an overlapping manual package or changed package membership blocks a second package',async()=>{
  const {repo,reports,run}=await fixture();
  const now=new Date();
  const manual=await repo.createDevPackage({created_by:'manager',sanitized_environments:[],now,
    data:{report_ids:[reports[0].id],title:'Manual fixture',priority:'p2',accountable_lane:'other',
      scope_summary:'Manual package',observed_behavior:'Synthetic fixture',acceptance_criteria:[]}});
  await repo.updateDevPackage(manual.id,1,{release_version:'v'+liveVersion},now);
  await assert.rejects(run(),{code:'PACKAGE_CONFLICT'});
  assert.equal((await repo.getDevPackage(manual.id)).approval_state,'draft');
  assert.equal((await repo.listDevPackages()).length,1);
  assert.deepEqual(await repo.listAllAudit(),[]);

  const second=await fixture();
  await second.run();
  const get=second.repo.getDevPackage;
  second.repo.getDevPackage=async id=>({...await get(id),report_ids:[second.reports[0].id]});
  await assert.rejects(second.run(),{code:'PACKAGE_CONFLICT'});
  assert.equal((await second.repo.listDevPackages()).length,1);
});
