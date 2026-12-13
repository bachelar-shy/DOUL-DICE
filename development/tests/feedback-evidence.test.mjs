import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash, randomBytes, randomUUID} from 'node:crypto';
import {API_PREFIX, LIMITS, createFeedbackRoute, createFeedbackService,
  createMemoryAttachmentStore, createMemoryFeedbackRepository} from '../services/feedback/index.mjs';
import {AUTOMATION_PREFIX, createFeedbackAutomationAuth, runFeedbackAutomation} from '../services/feedback/automation.mjs';

const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082','hex');
const now = new Date('2000-01-01T00:00:00Z');
const number = 'FB-20000101-0001';
const ticket = '/tickets/' + number;
const list = ticket + '/evidence-images';
const content = id => list + '/' + id + '/content';
const scope = 'read_evidence_images';
const oldScopes = ['read', 'progress', 'complete', 'link_release'];
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const tokens = new Map([...oldScopes, scope].map(key => [key, randomBytes(32).toString('base64url')]));
const bearer = key => ({authorization:'Bearer ' + tokens.get(key)});
const credential = key => ({label:key, actor_id:'connector', scopes:[key],
  sha256:hash(tokens.get(key)), expires_at:'2099-01-01T00:00:00Z'});
const auth = (...credentials) => createFeedbackAutomationAuth({enabled:true, credentials});
const evidence = {...credential(scope), ticket_numbers:[number]};

async function fixture() {
  const users = ['reporter','connector','admin'].map(id => ({id, enabled:1, role:id==='admin'?'super_admin':'member'}));
  const repo = createMemoryFeedbackRepository({users});
  const attachmentStore = createMemoryAttachmentStore({encryption:{keyId:'feedback-v1',key:randomBytes(32)}});
  const service = createFeedbackService({repo,attachmentStore,now:()=>now});
  const stage = async () => (await service.stageAttachment('reporter', randomUUID(),
    {filename:'private-name.png',content_type:'image/png',rawBytes:png})).body.attachment.id;
  const submit = attachment_ids => repo.createReport({reporter_id:'reporter',category:'bug',
    description:'private description',context_json:{},attachment_ids,now});
  const id = await stage(), other = await stage(), draft = await stage();
  const report = await submit([id]);
  const unrelated = await submit([other]);
  const empty = await submit([]);
  const authenticate = auth(...oldScopes.map(credential), evidence);
  const principal = key => authenticate(bearer(key));
  const run = (path,options={}) => runFeedbackAutomation({repo,attachmentStore,verifyImage:async()=>{},
    principal:principal(scope),method:'GET',url:new URL(AUTOMATION_PREFIX+path,'http://127.0.0.1'),...options});
  return {id,other,draft,report,unrelated,empty,repo,service,run,principal};
}

test('image access requires explicit exact tickets and its own credential on the existing identity', () => {
  assert.equal(createFeedbackAutomationAuth(),null);
  assert.throws(()=>auth(credential('read'))(bearer(scope)),{status:401});
  assert.throws(()=>auth(evidence));
  for(const change of [{actor_id:'another'}, {scopes:[scope,'read']}, {ticket_numbers:undefined},
    {ticket_numbers:[]}, {ticket_numbers:[number,number]}, {ticket_numbers:['FB-20000101-*']}, {ticket_numbers:[number+' ']}])
    assert.throws(()=>auth(credential('read'),{...evidence,...change}));
  assert.throws(()=>auth(credential('read'),evidence)({...bearer(scope),origin:'http://127.0.0.1'}),{status:403});
  assert.throws(()=>auth(credential('read'),{...evidence,expires_at:now.toISOString()})(bearer(scope)),{status:401});
});

test('legacy scopes stay separate in both directions and ordinary UI permissions remain intact',async()=>{
  const {run,principal,service,id} = await fixture();
  for(const key of oldScopes) for(const path of [list,content(id)])
    await assert.rejects(run(path,{principal:principal(key)}),{status:403});
  for(const path of ['/tickets',ticket,ticket+'/progress',ticket+'/complete','/packages/link-release'])
    await assert.rejects(run(path,{method:[ticket,'/tickets'].includes(path)?'GET':'POST'}),{status:403});
  const detail = await run(ticket,{principal:principal('read')});
  assert.equal(detail.ticket.number,number);
  assert.doesNotMatch(JSON.stringify(detail),/attachment|private-name|storage_key|images/);
  const route = createFeedbackRoute(service);
  const view = actor => route({actor,method:'GET',url:new URL(API_PREFIX+'/attachments/'+id+'/content','http://127.0.0.1')});
  for(const user of ['reporter','admin']) assert.deepEqual((await view(user)).body,png);
  await assert.rejects(view('connector'),{status:403});
});

test('each read rechecks application identity, ticket approval and submitted association before storage',async()=>{
  const {run,repo,id,other,draft,unrelated} = await fixture();
  for(const user of [null,{id:'connector',enabled:0,role:'member'},{id:'connector',enabled:1,role:'super_admin'}])
    for(const path of [list,content(id)]) await assert.rejects(run(path,{repo:{...repo,getUser:async()=>user}}),{status:403});
  const forbidden = {...repo,getReportByNumber:async()=>assert.fail('unapproved report lookup')};
  for(const unapproved of [unrelated.fb_number,number+'0']) for(const path of [list,content(id)])
    await assert.rejects(run(path.replace(number,unapproved),{repo:forbidden}),{status:403});
  let reads = 0;
  const attachmentStore = {async get(){ reads++; return png; }};
  for(const candidate of [draft,other,randomUUID(),(await repo.getAttachment(id)).storage_key,'https://example.invalid'])
    await assert.rejects(run(content(candidate),{attachmentStore}),e=>[400,403,404].includes(e.status));
  await assert.rejects(run(list+'?url=https://example.invalid',{attachmentStore}),{status:400});
  const record = await repo.getAttachment(id);
  for(const change of [{state:'staged'},{report_id:unrelated.id},{uploader_id:'connector'},
    {attached_at:null},{deleted_at:now.toISOString()},{mime_type:'image/svg+xml'},
    {size_bytes:LIMITS.maxAttachmentBytes+1},{width:LIMITS.maxImageWidth+1},{width:6000,height:6000}]){
    const invalid = {...repo,listReportAttachments:async()=>[{...record,...change}]};
    for(const path of [list,content(id)])
      await assert.rejects(run(path,{repo:invalid,attachmentStore}),{code:'CONTENT_UNAVAILABLE'});
  }
  assert.equal(reads,0);
  await repo.setFeedbackRole({user_id:'connector',role:'feedback_triage',granted_by:'admin',now});
  for(const path of [list,content(id)]) await assert.rejects(run(path),{status:403});
});

test('minimal metadata, encrypted binary read, and empty report are distinct from fetch failures',async()=>{
  const {run,repo,report,id,empty} = await fixture();
  assert.deepEqual(await run(list),{images:[{id,mime_type:'image/png',size_bytes:png.length}]});
  const principal = auth(credential('read'),{...evidence,ticket_numbers:[empty.fb_number]})(bearer(scope));
  await assert.rejects(run(content(id).replace(number,empty.fb_number),{principal}),{status:404});
  assert.deepEqual(await run(list.replace(number,empty.fb_number),{principal}),{images:[]});
  let verified = 0;
  const res = await run(content(id),{verifyImage:async image=>{verified++;assert.deepEqual(image.bytes,png);}});
  assert.equal(verified,1);
  assert.equal(res.raw,true);
  assert.equal(res.status,200);
  assert.deepEqual(res.body,png);
  assert.equal(res.headers['Content-Type'],'image/png');
  assert.equal(Number(res.headers['Content-Length']),png.length);
  assert.match(res.headers['Cache-Control'],/no-store/);
  assert.equal(res.headers['X-Content-Type-Options'],'nosniff');
  assert.doesNotMatch(JSON.stringify(res.headers),/private-name/);
  for(const options of [{verifyImage:undefined},{verifyImage:async()=>{throw Error('decoder failed');}},
    {attachmentStore:{get:async()=>{throw Error('store unavailable');}}}])
    await assert.rejects(run(content(id),options),{code:'CONTENT_UNAVAILABLE',status:409});
  assert.deepEqual(await repo.getReport(report.id),report);
  assert.equal(await repo.getFeedbackRole('connector'),null);
});

test('invalid storage keys, mismatched type, spoofed bytes and bad digest cannot be delivered',async()=>{
  const {run,repo,id} = await fixture();
  const record = await repo.getAttachment(id);
  const fake = Buffer.from('<svg/>');
  for(const [change,bytes] of [
    [{storage_key:'../image.png'},png], [{width:2},png],
    [{mime_type:'image/jpeg'},png], [{sha256:hash(fake),size_bytes:fake.length},fake],
    [{sha256:'0'.repeat(64)},png]
  ]){
    const row = {...record,...change};
    await assert.rejects(run(content(id),{
      repo:{...repo,listReportAttachments:async()=>[row],getAttachment:async()=>row},
      attachmentStore:{get:async()=>bytes}
    }),{code:'CONTENT_UNAVAILABLE'});
  }
});

const lease={...credential(scope),claim_minutes:10};
const claimAuth=(entry=lease)=>auth(credential('read'),credential('progress'),entry);

test('leased review needs an exclusive opt-in and separated read and progress credentials',()=>{
  for(const claim_minutes of [0,61,1.5,'5',false,null,undefined])
    assert.throws(()=>claimAuth({...lease,claim_minutes}));
  assert.throws(()=>claimAuth({...lease,ticket_numbers:[number]}));
  assert.throws(()=>claimAuth({...lease,scopes:[scope,'progress']}));
  assert.throws(()=>auth(credential('read'),lease));
  assert.throws(()=>auth({...credential('progress'),actor_id:'someone'},credential('read'),lease));
  assert.throws(()=>auth({...credential('read'),scopes:['read','progress']},lease));
  assert.throws(()=>auth({...credential('progress'),claim_minutes:5}));
});

test('claim is per revision, actor and ticket, expires without renewal and grants no writes',async()=>{
  const {run,repo,id,draft,other,unrelated,report}=await fixture();
  const check=claimAuth();
  const get=(path=list,opts={})=>run(path,{now,principal:check(bearer(scope)),...opts});
  const body={status:'in_progress',expected_revision:1,note:'https://example.invalid/claim'};
  const claim={method:'POST',body,idempotencyKey:randomUUID(),now,principal:check(bearer('progress'))};
  await assert.rejects(get(),{status:403});
  const work=await run(ticket+'/progress',claim);
  assert.deepEqual(await get(),{images:[{id,mime_type:'image/png',size_bytes:png.length}]});
  for(const path of [ticket+'/progress',ticket+'/complete','/packages/link-release'])
    await assert.rejects(get(path,{method:'POST',body}),{status:403});
  for(const path of ['/tickets',ticket,list.replace(number,unrelated.fb_number)])
    await assert.rejects(get(path),{status:403});
  for(const bad of [draft,other])await assert.rejects(get(content(bad)),{status:404});
  const event=await repo.latestAutomationProgress(report.id);
  for(const change of [{actor_id:'another'},{actor_role:'member'},{after_json:{status:'in_progress',revision:1}},
    {metadata_json:{credential:'progress',note:'image_until'}},{before_json:{status:'verification',revision:1}}])
    await assert.rejects(get(list,{repo:{...repo,latestAutomationProgress:async()=>({...event,...change})}}),{status:403});
  await assert.rejects(get(list,{repo:{...repo,getFeedbackRole:async()=>({role:'feedback_manager'})}}),{status:403});
  const expired=new Date(+now+600000);
  assert.deepEqual(await run(ticket+'/progress',{...claim,now:expired}),work);
  for(const date of [expired,new Date(+now-1)])await assert.rejects(get(content(id),{now:date}),{status:403});
  await assert.rejects(run(ticket+'/progress',{...claim,idempotencyKey:randomUUID()}),{code:'REVISION_CONFLICT'});
  await repo.updateReport(report.id,2,x=>{x.priority='p2'},now);
  await assert.rejects(get(),{status:403});
});

test('legacy progress, an assigned report and another service actor cannot confer image rights',async()=>{
  for(const mode of ['legacy','assigned','other']){
    const {repo,run,report,principal}=await fixture();
    const check=claimAuth();
    if(mode==='assigned')await repo.updateReport(report.id,1,x=>{x.assignee_id='reporter'},now);
    const actor=mode==='legacy'?principal('progress'):check(bearer('progress'));
    await run(ticket+'/progress',{method:'POST',now,idempotencyKey:randomUUID(),principal:actor,
      body:{expected_revision:mode==='assigned'?2:1,status:'in_progress',note:'review requested'}});
    const reviewer=mode==='other'?auth(...[credential('read'),credential('progress'),lease]
      .map(c=>({...c,actor_id:'reporter'}))):check;
    await assert.rejects(run(list,{now,principal:reviewer(bearer(scope))}),{status:403});
  }
});

test('synthetic submission through gated release and single completion with distinct service tokens',async()=>{
  const repo=createMemoryFeedbackRepository({users:['reporter','connector'].map(id=>({id,enabled:1,role:'member'}))});
  const attachmentStore=createMemoryAttachmentStore({encryption:{keyId:'feedback-v1',key:randomBytes(32)}});
  const verifyImage=process.env.DICE_QA_FFMPEG
    ?await (await import('../services/feedback/image-decode.mjs')).createImageDecodeVerifier(process.env.DICE_QA_FFMPEG)
    :async image=>assert.ok(image.bytes.equals(png));
  const service=createFeedbackService({repo,attachmentStore,verifyImage,now:()=>now});
  const {attachment}= (await service.stageAttachment('reporter',randomUUID(),
    {filename:'test.png',content_type:'image/png',rawBytes:png})).body;
  const {report}=(await service.submitReport('reporter',randomUUID(),{category:'bug',description:'Synthetic display issue',
    context:{module:'messenger'},attachment_ids:[attachment.id]})).body;
  assert.equal(report.fb_number,number);
  const liveVersion='1.2.3',commit='c'.repeat(40);
  const record={approved:true,evidence_id:'fixture',commit,version:liveVersion,first_fixed_version:liveVersion,
    ticket_numbers:[number],tests:[{status:'pass',ref:'test:fixture'}],deployment_ref:'deploy:fixture',readback_ref:'read:fixture'};
  const config={enabled:true,credentials:[...oldScopes.map(credential),lease]};
  let authenticate=createFeedbackAutomationAuth(config);
  const invoke=(key,path,body,idempotencyKey=randomUUID())=>runFeedbackAutomation({
    repo,attachmentStore,verifyImage,liveVersion,now,principal:authenticate(bearer(key)),method:body?'POST':'GET',
    url:new URL(AUTOMATION_PREFIX+path,'http://127.0.0.1'),body,idempotencyKey});
  const progress=(status,expected_revision)=>invoke('progress',ticket+'/progress',{status,expected_revision,note:'Synthetic work'});
  const working=await progress('in_progress',(await invoke('read',ticket)).ticket.revision);
  assert.ok((await invoke(scope,content(attachment.id))).body.equals(png));
  const ready=await progress('verification',working.ticket.revision);
  await assert.rejects(invoke(scope,list),{status:403});
  const link=()=>invoke('link_release','/packages/link-release',{evidence_id:record.evidence_id,
    ticket_numbers:[number],commit,live_version:liveVersion});
  await assert.rejects(link(),{code:'RELEASE_APPROVAL_REQUIRED'});
  authenticate=createFeedbackAutomationAuth({...config,release_gate:{running_commit:commit,records:[record]}});
  const linked=await link();
  assert.deepEqual(await link(),linked);
  assert.equal((await invoke('read',ticket)).packages[0].passing_tests,1);
  const finish={package_id:linked.package.id,commit,live_version:liveVersion,expected_revision:ready.ticket.revision,
    readback_note:'Synthetic fixture only',public_summary:'Synthetic result'};
  const complete=(body,key)=>invoke('complete',ticket+'/complete',body,key);
  await assert.rejects(complete({...finish,expected_revision:1}),{code:'REVISION_CONFLICT'});
  const key=randomUUID(),result=await complete(finish,key);
  assert.equal(result.ticket.status,'resolved');
  assert.deepEqual(await complete(finish,key),result);
  await assert.rejects(complete({...finish,public_summary:'different'},key),{code:'IDEMPOTENCY_CONFLICT'});
  await assert.rejects(invoke(scope,list),{status:403});
  assert.equal((await repo.listAllAudit()).filter(x=>x.action==='report.automation_complete').length,1);
});

test('lease survives auth restart but never extends through configuration change, decoding or rework',async()=>{
  const {run,id}=await fixture();
  const grant=claimAuth({...lease,claim_minutes:1});
  const move=(status,expected_revision)=>run(ticket+'/progress',{principal:grant(bearer('progress')),
    method:'POST',idempotencyKey:randomUUID(),now,body:{status,expected_revision,note:'Review fixture'}});
  await move('in_progress',1);
  const principal=claimAuth()(bearer(scope));
  assert.equal((await run(list,{principal,now})).images.length,1);
  let time=now;
  await assert.rejects(run(content(id),{principal,clock:()=>time,verifyImage:async()=>{time=new Date(+now+60000)}}),{status:403});
  await assert.rejects(run(list,{principal,now:time}),{status:403});
  await move('verification',2);
  await move('in_progress',3);
  await assert.rejects(run(list,{principal,now}),{status:403});
});
