import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {inspectCandidate,resume} from './release-candidate.mjs';

const base='a'.repeat(40),head='b'.repeat(40),version='1.2.4',ticket_number='FB-20261214-0123';
const plan={base,head,version,ticket_number,verification_revision:3};
const launcher='infra/run-pg-password-pilot.mjs';
const ui='apps/web/v018/feedback.css';
const files=['package.json','package-lock.json',launcher,ui];
function fixture({paths=files,mode='100644',dirty='',current=head,ancestor=base,edit='',pins={}}={}){
  return inspectCandidate({...plan,...pins},(cmd,...args)=>{
    if(cmd==='status')return Buffer.from(dirty);
    if(cmd==='rev-parse')return Buffer.from(current);
    if(cmd==='merge-base')return Buffer.from(ancestor);
    if(cmd==='diff')return Buffer.from(paths.map(p=>':100644 '+mode+' '+base+' '+head+' M\0development/'+p+'\0').join(''));
    assert.equal(cmd,'cat-file');
    const [ref,path]=args[1].split(':development/');
    const v=ref===base?'1.2.3':version;
    const pkg='{"version": "'+v+'"}';
    return Buffer.from((path===launcher?"releaseVersion:phase2?'"+v+"'":path===ui?'div{gap:1px}':
      path==='package.json'?pkg:pkg+pkg)+(ref===head?edit:''));
  });
}
test('whole tree, pins, regular files and byte-exact metadata constrain presentation candidates',()=>{
  assert.deepEqual(fixture().files.map(f=>f.path),files.map(p=>'development/'+p));
  for(const change of [{current:base},{dirty:'?? untracked'},{ancestor:head},{mode:'120000'},
    {paths:files.slice(0,3)},{paths:files.slice(1)},{edit:';other()'},{pins:{version:'1.2.5'}},
    {pins:{head:'HEAD'}},{pins:{verification_revision:0}}])assert.throws(()=>fixture(change));
  for(const path of ['apps/web/v018/feedback-admin.js','services/auth.mjs','services/data.js','infra/db.sql',
    'tools/feedback-mcp/server.mjs','roles.json','.env','apps/web/v018/../credentials'])
    assert.throws(()=>fixture({paths:[...files,path]}));
});

test('ordered private checkpoints resume only against matching gate, live build, package and ticket revision',()=>{
  const manifest=fixture(),now=Date.now();
  const run=journal=>resume(manifest,journal,now);
  const checks=[];
  for(const stage of ['presentation_review','regression','ticket_test','backup','restore','rollback_ready',
    'deployment','health','authenticated_readback']){
    assert.equal(run({checks}).next,stage);
    checks.push({stage,manifest:manifest.digest,status:'pass',environment:'operating',...(checks.length===0?{scope:'presentation_only'}:{}),
      ref:'sha256:'+createHash('sha256').update(stage).digest('hex'),at:new Date(now).toISOString(),...(checks.length>=6?{commit:head,version}:{})});
  }
  assert.equal(run({checks}).next,'verify_private_gate');
  for(const change of [{synthetic:true},{status:'fail'},{environment:'synthetic'},{ref:'fixture'},{manifest:'other'},
    {commit:base},{version:'1.2.3'},{ref:checks[0].ref},{at:'2000-01-01T00:00:00.000Z'}])
    assert.throws(()=>run({checks:[...checks.slice(0,-1),{...checks.at(-1),...change}]}));
  assert.throws(()=>run({checks:checks.slice(1)}));
  const record={approved:true,commit:head,version,first_fixed_version:version,evidence_id:'release:'+manifest.digest,
    ticket_numbers:[ticket_number],tests:checks.slice(1,3).map(({ref,status})=>({ref,status})),
    deployment_ref:checks[6].ref,readback_ref:checks[8].ref};
  const gate={running_commit:head,records:[record]};
  assert.throws(()=>run({checks:[],gate}));
  for(const change of [{evidence_id:'fixture'},{approved:false},{commit:base},{ticket_numbers:['FB-20261214-0001']},
    {deployment_ref:'other'},{tests:record.tests.slice(1)}])
    assert.throws(()=>run({checks,gate:{...gate,records:[{...record,...change}]}}));
  assert.equal(run({checks,gate}).next,'link_feedback_release');
  const p={id:randomUUID(),state:'released',release_version:version,commit:head,ticket_numbers:[ticket_number]};
  const linked={package:p};
  assert.equal(run({checks,gate,linked}).next,'get_feedback');
  const ticket={number:ticket_number,status:'verification',revision:3};
  const view={ticket,packages:[{...p,commits:[head],passing_tests:2}]};
  const finish=run({checks,gate,linked,view});
  assert.equal(finish.next,'complete_feedback_after_live_verification');
  assert.equal(finish.selectors.package_id,p.id);
  assert.throws(()=>run({checks,gate,linked,view:{...view,packages:[]}}));
  ticket.revision++;
  assert.throws(()=>run({checks,gate,linked,view}));
  ticket.status='resolved';
  ticket.deployed_version=version;
  assert.equal(run({checks,gate,linked,view}).next,'confirm_completion_audit');
});
