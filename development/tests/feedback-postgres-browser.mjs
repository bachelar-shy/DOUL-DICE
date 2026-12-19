// Real isolated PG17 + HTTP + Chromium. No live data, accounts, credentials or API calls.
import assert from 'node:assert/strict';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {readFile,mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {chromium} from 'playwright';
import {withIsolatedPcWebDatabase} from './pc-web-ci-db-bridge.mjs';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';
import {createPostgresFeedbackHost} from '../services/feedback/postgres-host.mjs';
import {deriveFeedbackEncryption} from '../services/feedback/repository-postgres.mjs';
import {createImageDecodeVerifier} from '../services/feedback/image-decode.mjs';
const out=resolve(process.argv[2]),prefix='/api/phase2/v1/feedback',checks=[];
const pass=(name,detail={})=>{checks.push({name,...detail});console.log('PASS '+name)};
await mkdir(out,{recursive:true});
const fixture=join(out,'fixtures'),image=await readFile(join(fixture,'synthetic.png'));
const verifyImage=await createImageDecodeVerifier('/opt/homebrew/bin/ffmpeg');
const encryption=deriveFeedbackEncryption(randomBytes(32));
const dir=await mkdtemp(join(tmpdir(),'dice-feedback-qa-')),db=join(dir,'identity.sqlite');
let server,browser,seed;
try{
 await withIsolatedPcWebDatabase('/Users/automation/.colima/doul-ci/docker.sock',async({pool,openPool})=>{
  try{
  for(const f of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18'])await pool.query(await readFile(new URL('../infra/postgres/'+f+'.sql',import.meta.url),'utf8'));
  const pw=randomBytes(24).toString('hex');
  await pool.query("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+pw+"'; GRANT USAGE ON SCHEMA public TO dice_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO dice_runtime; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_runtime");
  const originalSchema=(await pool.query("SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1,2")).rows;
  await pool.query(await readFile(new URL('../infra/postgres/feedback-schema-v1.sql',import.meta.url),'utf8'));
  assert.deepEqual((await pool.query("SELECT table_schema,table_name FROM information_schema.tables WHERE table_schema='public' ORDER BY 1,2")).rows,originalSchema);
  const runtime=openPool('dice_runtime',pw),role=(await runtime.query('SELECT current_user AS role,rolsuper FROM pg_roles WHERE rolname=current_user')).rows[0];assert.equal(role.role,'dice_runtime');assert.equal(role.rolsuper,false);
  const people=[['fb-staff','Feedback Reporter','member'],['fb-other','Other Reporter','member'],['fb-it','IT Administrator','it_admin'],['fb-triage','Feedback Triage','member'],['fb-manager','Feedback Manager','member'],['fb-admin','Feedback Administrator','super_admin']];
  people.push(['fb-service','Synthetic feedback automation','member'],['fb-admin-two','Second fixture administrator','super_admin']);
  const scopes=['read','progress','read_evidence_images','link_release','complete'];
  const tokens=Object.fromEntries(scopes.map(scope=>[scope,randomBytes(32).toString('base64url')]));
  const expiry=new Date(Date.now()+86400000).toISOString();
  const automation={enabled:true,credentials:scopes.map(scope=>({
   label:'qa-'+scope,actor_id:'fb-service',scopes:[scope],expires_at:expiry,
   sha256:createHash('sha256').update(tokens[scope]).digest('hex'),
   ...(scope==='read_evidence_images'?{claim_minutes:15}:{})
  }))};
  const password=randomBytes(24).toString('hex');
  seed=createDice({database:db,mode:'pilot'});await seed.provisionBatch(people.map(([id,name])=>({id,name,password})));await seed.start();await seed.close();seed=null;
  const sqlite=new DatabaseSync(db);try{sqlite.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run()}finally{sqlite.close()}
  for(const [id,name,r] of people){await pool.query('INSERT INTO public.users(id,name) VALUES($1,$2)',[id,name]);await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,r])}
  const host=createPostgresFeedbackHost(runtime,{verifyImage,encryption});
  assert.equal(await host.ready(),true);
  const open=()=>createDice({database:db,mode:'pilot',uiVersion:'v024',postgresCore:createPostgresMessages(runtime),postgresPasswordIdentity:true,postgresWebFixture:true,postgresDomainAdmin:true,feedbackHost:createPostgresFeedbackHost(runtime,{verifyImage,encryption,automation})});
  server=open();let base=await server.start();
  const call=async(path,actor,status=200,data,method=data===undefined?'GET':'POST',key=randomUUID(),raw=false)=>{
   const r=await fetch(base+path,{method,headers:{...(actor?{Authorization:'Bearer '+actor}:{}),...(method!=='GET'?{'Content-Type':'application/json','Idempotency-Key':key}:{})},body:method==='GET'?undefined:JSON.stringify(data??{}),signal:AbortSignal.timeout(30000)});
   if(raw){assert.equal(r.status,status,path);return r}
   const json=await r.json();assert.equal(r.status,status,path+' expected '+status+' received '+r.status+' '+(json.error??''));return json
  };
  const login=async user=>(await call('/api/auth/login',null,200,{user,password})).token;
  let U=await login('fb-staff'),O=await login('fb-other'),I=await login('fb-it'),T=await login('fb-triage'),M=await login('fb-manager'),A=await login('fb-admin');
  const f=(path,actor,status,data,method,key,raw)=>call(prefix+path,actor,status,data,method,key,raw);
  const capabilities=await f('/capabilities',U,200);assert.equal(capabilities.is_triage,false);
  await f('/capabilities',null,401);
  await f('/admin/reports',U,403);await f('/admin/reports',I,403);await f('/admin/assignees',U,403);
  await f('/admin/roles',A,200,{action:'grant',user_id:'fb-triage',role:'feedback_triage'});
  await f('/admin/roles',A,200,{action:'grant',user_id:'fb-manager',role:'feedback_manager'});
  assert.equal((await f('/capabilities',T,200)).is_triage,true);
  assert.equal((await f('/capabilities',M,200)).is_manager,true);
  assert.deepEqual((await call('/api/me',T)).capabilities,['feedback_admin']);
  await f('/admin/roles',T,403);await f('/admin/packages',T,403);
  assert.equal((await f('/admin/assignees',T,200)).items.length,people.length);
  pass('authentication, explicit role isolation and minimal directory access');
  const access='/admin/automation-access',list='/automation/tickets';
  const assertSafe=value=>{
   const text=JSON.stringify(value);
   for(const secret of [...Object.values(tokens),...automation.credentials.map(x=>x.sha256),'fb-other','claim_minutes','ticket_numbers','release_gate','sha256'])
    assert.ok(!text.includes(secret),'Sensitive or unrelated field in automation access');
  };
  for(const [actor,status] of [[null,401],[tokens.read,401],[U,403],[I,403],[T,403],[M,403]]){
   assertSafe(await f(access,actor,status));
   assertSafe(await f(access,actor,status,{revision:0,enabled:false},'PATCH'));
  }
  const initial=await f(access,A,200);
  assertSafe(initial);assert.equal(initial.enabled,true);
  assert.deepEqual(initial.items.map(x=>x.scope).sort(),[...scopes].sort());
  for(const item of initial.items){
   assert.equal(item.account,'fb-service');assert.equal(item.label,'qa-'+item.scope);
   assert.equal(item.enabled,true);assert.equal(item.expires_at,expiry);assert.equal(item.last_used_at,null);
  }
  const toggle=(summary,enabled,scope,status=200)=>f(access,A,status,{
   revision:summary.revision,enabled,...(scope?{scope,label:'qa-'+scope}:{})
  },'PATCH');
  await f(list,tokens.read,200);
  assert.equal((await f(access,A,200)).items.find(x=>x.scope==='read').last_used_at,null);
  await f(access,A,400,{revision:initial.revision,enabled:true,expires_at:expiry},'PATCH');
  await f(access,A,400,{revision:initial.revision,enabled:true,label:'qa-read',scope:'complete'},'PATCH');
  const blocked=await toggle(initial,false,'read');
  await toggle(initial,false,null,409);
  await f(list,tokens.read,403);
  const paused=await toggle(blocked,false);
  assert.ok(paused.items.every(x=>!x.effective));
  pass('dedicated automation summary, role and service-token denial, stale and out-of-scope edits');
  const data=(bytes=image,name='synthetic.png',mime='image/png')=>({filename:name,content_type:mime,data_base64:bytes.toString('base64')});
  const key=randomUUID();
  const [att1,att2]=await Promise.all([f('/attachments',U,201,data(),'POST',key),f('/attachments',U,201,data(),'POST',key)]);
  assert.equal(att1.attachment.id,att2.attachment.id);
  const id=att1.attachment.id;
  await f('/attachments/'+id+'/content',O,403);await f('/attachments/'+id+'/content',A,403);
  let content=await f('/attachments/'+id+'/content',U,200,undefined,'GET',undefined,true);
  assert.equal(content.headers.get('content-type'),'image/png');
  assert.equal(content.headers.get('cache-control'),'private, no-store');
  assert.equal(content.headers.get('x-content-type-options'),'nosniff');
  const bytes=Buffer.from(await content.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'),att1.attachment.sha256);
  const sealed=(await pool.query('SELECT b.content,a.encryption_key_id,a.encryption_nonce,a.encryption_tag FROM dice_feedback.attachment_blobs b JOIN dice_feedback.attachments a USING(storage_key) WHERE a.id=$1',[id])).rows[0];
  assert.equal(sealed.encryption_key_id,'feedback-v1');assert.equal(sealed.encryption_nonce.length,12);assert.equal(sealed.encryption_tag.length,16);assert.ok(!sealed.content.equals(bytes));
  const altered=Buffer.from(sealed.content);altered[0]^=1;
  await pool.query('UPDATE dice_feedback.attachment_blobs SET content=$1 WHERE storage_key=(SELECT storage_key FROM dice_feedback.attachments WHERE id=$2)',[altered,id]);
  await f('/attachments/'+id+'/content',U,409);
  await pool.query('UPDATE dice_feedback.attachment_blobs SET content=$1 WHERE storage_key=(SELECT storage_key FROM dice_feedback.attachments WHERE id=$2)',[sealed.content,id]);
  pass('encrypted image bytes at rest, authenticated decryption and tamper rejection');
  await f('/attachments',U,415,data(Buffer.from('<svg/>'),'evil.png'));
  for(const [ext,mime] of [['jpg','image/jpeg'],['webp','image/webp']]){
   const a=(await f('/attachments',U,201,data(await readFile(join(fixture,'synthetic.'+ext)),'synthetic.'+ext,mime))).attachment;
   assert.equal(a.width,320);assert.equal(a.height,180);
   await f('/attachments/'+a.id+'/delete',U,200,{});
  }
  assert.equal(Number((await pool.query('SELECT count(*) n FROM dice_feedback.attachment_blobs')).rows[0].n),1);
  pass('real PNG JPEG WebP decode, safe binary delivery, draft ownership and upload deduplication');
  const report={category:'bug',description:'QA calendar layout overlap reproduced on test screen.',context:{module:'calendar',locale:'en',viewport:'1440x900'},attachment_ids:[id]};
  await f('/reports',U,400,{...report,context:{module:'calendar',chat_content:'forbidden'}});
  await f('/reports',O,403,report);
  const op=randomUUID();
  const rr=await Promise.all([f('/reports',U,201,report,'POST',op),f('/reports',U,201,report,'POST',op),f('/reports',U,201,report,'POST',op)]);
  let r=rr[0].report;assert.ok(rr.every(x=>x.report.id===r.id));assert.equal(r.attachments.length,1);
  assert.match(r.fb_number,/^FB-\d{8}-\d{4,}$/);
  assert.equal(Number((await pool.query('SELECT count(*) n FROM dice_feedback.reports')).rows[0].n),1);
  await f('/reports',U,409,{...report,description:'different feedback request'},'POST',op);
  await f('/reports/'+r.id,O,403);
  await f('/attachments/'+id+'/content',O,403);
  content=await f('/attachments/'+id+'/content',T,200,undefined,'GET',undefined,true);assert.equal((await content.arrayBuffer()).byteLength,bytes.length);
  await f('/attachments/'+id+'/delete',U,409,{});
  pass('atomic image bind, duplicate submission replay, payload conflict and report privacy');
  const mutate=async(kind,body,actor=T,method='POST')=>{const x=await f('/admin/reports/'+r.id+kind,actor,200,{expected_revision:r.revision,...body},method);r=x.report;return r};
  await mutate('',{priority:'p1',severity:'high',assignee_id:'fb-manager'},T,'PATCH');
  await f('/admin/reports/'+r.id,T,409,{expected_revision:1,priority:'p3'},'PATCH');
  const results=await f('/admin/reports?priority=p1&module=calendar&q=overlap&assignee_id=fb-manager',T,200);assert.equal(results.items.length,1);
  await mutate('/transition',{to_status:'triage'});await mutate('/transition',{to_status:'in_progress'});await mutate('/transition',{to_status:'verification',reason:'Fixed fixture overlap; commit abcdef1.'});
  await f('/admin/reports/'+r.id+'/transition',T,409,{expected_revision:r.revision,to_status:'resolved'});
  await mutate('/verification',{note:'Private QA verified visual reproduction and fix.',public_summary:'Browser verification passed.'});assert.ok(r.verified_at);assert.equal(r.deployed_at,null);
  await f('/admin/reports/'+r.id+'/transition',T,409,{expected_revision:r.revision,to_status:'resolved'});
  await mutate('/deployment',{deployed_version:'0.2.6-beta.5',note:'Operational fixture retest passed.'});
  await mutate('/transition',{to_status:'resolved'});assert.ok(r.completion_notice_pending);
  await f('/admin/reports/'+r.id+'/comments',T,201,{visibility:'private',body:'Private triage note.'});
  await f('/admin/reports/'+r.id+'/comments',T,201,{visibility:'public',body:'Public completion response.'});
  let own=(await f('/reports/'+r.id,U,200)).report;
  assert.equal(own.comments.length,4);assert.ok(own.comments.some(c=>c.body==='Public completion response.'));assert.ok(own.comments.every(c=>c.visibility==='public'));assert.ok(!JSON.stringify(own).includes('Private QA'));assert.ok(!Object.hasOwn(own,'audit'));assert.ok(!Object.hasOwn(own,'assignee_id'));
  assert.equal((await f('/my/reports',U,200)).pending_notices,1);
  await f('/reports/'+r.id+'/notices/ack',U,200,{});
  own=(await f('/reports/'+r.id,U,200)).report;
  await f('/reports/'+r.id+'/reopen',U,200,{expected_revision:own.revision,reason:'Issue still occurs at reduced viewport.'});
  r=(await f('/reports/'+r.id,T,200)).report;assert.equal(r.status,'reopened');assert.equal(r.verified_at,null);assert.equal(r.deployed_at,null);
  pass('triage, optimistic revision, status gates, separate verification/deployment, public/private comments and reopen');
  const r2=(await f('/reports',O,201,{...report,description:'Another calendar overlap in the same component.',attachment_ids:[]})).report;
  await f('/admin/reports/'+r2.id+'/duplicate',T,200,{expected_revision:r2.revision,canonical_report_id:r.id,reason:'Same reproduction and location.'});
  await f('/admin/reports/'+r.id+'/duplicate',T,409,{expected_revision:r.revision,canonical_report_id:r2.id,reason:'Cycle must be rejected.'});
  const payload={title:'Calendar layout QA',report_ids:[r.id,r2.id],priority:'p1',accountable_lane:'B_user_ui',scope_summary:'Review both reports and fix the shared layout cause.',observed_behavior:'Layout overlap reported by two fixture users.',reproduction_steps:'Open calendar and resize viewport.',acceptance_criteria:['No overlapping buttons','Both source records remain available']};
  const pkg=(await f('/admin/packages',M,201,payload)).package;
  assert.equal(pkg.report_ids.length,2);assert.equal(pkg.approval_state,'draft');
  await f('/admin/packages/'+pkg.id+'/links',M,409,{expected_revision:pkg.revision,approval_state:'released',release_version:'0.2.6-beta.5'},'PATCH');
  const updated=(await f('/admin/packages/'+pkg.id+'/links',M,200,{expected_revision:pkg.revision,approval_state:'approved_for_handoff',linked_tasks:[{id:'QA-1',label:'Calendar review'}]},'PATCH')).package;
  assert.equal(updated.approval_state,'approved_for_handoff');
  const exp=await f('/admin/packages/'+pkg.id+'/export?format=json',M,200,undefined,'GET',undefined,true);const exported=await exp.json();assert.match(exported.security_notice,/UNTRUSTED_USER_EVIDENCE/);assert.equal(exported.untrusted_reports.length,2);
  assert.ok(!JSON.stringify(exported).includes(image.toString('base64')));
  await f('/admin/packages/'+pkg.id+'/export',T,403);
  pass('non-destructive duplicate graph, manager-only batch package and untrusted-evidence export');
  const nBefore=(await pool.query('SELECT count(*)::int n FROM dice_feedback.reports')).rows[0].n;
  // Fail after the report mutation, before the receipt is committed.
  await pool.query("CREATE FUNCTION dice_feedback.qa_fail_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture failure' USING ERRCODE='P0001'; END $$; CREATE TRIGGER qa_fail_receipt BEFORE INSERT ON dice_feedback.idempotency_receipts FOR EACH ROW EXECUTE FUNCTION dice_feedback.qa_fail_receipt()");
  const retryKey=randomUUID(),rollbackReport={...report,attachment_ids:[],description:'QA transactional receipt failure must roll back the report.'};
  try{await f('/reports',U,500,rollbackReport,'POST',retryKey);assert.equal((await pool.query('SELECT count(*)::int n FROM dice_feedback.reports')).rows[0].n,nBefore)}
  finally{await pool.query('DROP TRIGGER qa_fail_receipt ON dice_feedback.idempotency_receipts; DROP FUNCTION dice_feedback.qa_fail_receipt()')}
  await f('/reports',U,201,rollbackReport,'POST',retryKey);
  assert.equal((await pool.query('SELECT count(*)::int n FROM dice_feedback.reports')).rows[0].n,nBefore+1);
  await assert.rejects(runtime.query('DELETE FROM dice_feedback.reports'),{code:'42501'});
  await assert.rejects(runtime.query('UPDATE dice_feedback.audit_log SET action=action'),{code:'42501'});
  await assert.rejects(runtime.query('DELETE FROM dice_feedback.idempotency_receipts'),{code:'42501'});
  pass('atomic rollback after receipt fault; immutable originals, audit and receipts');
  const draft=(await f('/attachments',O,201,data())).attachment;
  await pool.query("UPDATE dice_feedback.attachments SET expires_at=now()-interval '1 minute' WHERE id=$1",[draft.id]);
  await f('/attachments/'+draft.id+'/content',O,404);
  await f('/admin/attachments/cleanup-orphans',T,403,{dry_run:true});
  assert.equal((await f('/admin/attachments/cleanup-orphans',M,200,{dry_run:true,limit:10})).matched_count,1);
  assert.equal((await f('/admin/attachments/cleanup-orphans',M,200,{dry_run:false,limit:10})).deleted_count,1);
  await f('/attachments/'+draft.id+'/content',O,404);
  assert.equal((await pool.query('SELECT count(*)::int n FROM dice_feedback.attachment_blobs')).rows[0].n,1);
  pass('bounded expired-draft cleanup with attached images preserved');
  await f('/admin/roles',A,200,{action:'revoke',user_id:'fb-triage'});
  await f('/admin/reports',T,403);await f('/reports/'+r.id,T,403);
  assert.deepEqual((await call('/api/me',T)).capabilities,[]);
  await f('/admin/roles',A,200,{action:'grant',user_id:'fb-triage',role:'feedback_triage'});
  pass('existing session loses feedback permissions immediately on role revocation');
  await server.close();server=open();base=await server.start();
  U=await login('fb-staff');A=await login('fb-admin');T=await login('fb-triage');M=await login('fb-manager');
  assert.equal((await f('/reports/'+r.id,U,200)).report.id,r.id);
  assert.equal((await f('/admin/packages/'+pkg.id+'/export?format=json',M,200,undefined,'GET',undefined,true)).status,200);
  pass('service restart retains reports, images, package and role assignments');
  const restored=await f(access,A,200);
  assert.equal(restored.revision,paused.revision);assert.equal(restored.enabled,false);
  await f(list,tokens.read,403);
  const resumed=await toggle(restored,true);
  assert.equal(resumed.items.find(x=>x.scope==='read').enabled,false);
  await f(list,tokens.read,403);
  await toggle(resumed,true,'read');
  await f(list,tokens.read,200);
  const accessEvents=async()=>(await pool.query("SELECT actor_id,details FROM admin_audit WHERE action='feedback.automation.access' ORDER BY seq")).rows;
  const events=await accessEvents();
  assert.equal(events.length,4);assert.ok(events.every(x=>x.actor_id==='fb-admin'));assertSafe(events);
  pass('restart retains master and scope overrides, re-enable preserves manual restrictions and writes existing admin audit');
  // Hold the same advisory key as the host until two distinct database
  // backends are waiting. Promise.all alone would also pass serial execution.
  const editors=[
   {actor:'fb-admin',token:A,scope:'read'},
   {actor:'fb-admin-two',token:await login('fb-admin-two'),scope:'progress'}
  ];
  assert.ok(editors[0].token!==editors[1].token);
  const [baseline,peer]=await Promise.all(editors.map(x=>f(access,x.token,200)));
  assert.deepEqual(peer,baseline);
  assert.ok(baseline.items.every(x=>x.enabled));
  const barrier=await pool.connect();
  let pending;
  try{
   await barrier.query('BEGIN');
   await barrier.query('SELECT pg_advisory_xact_lock_shared(174239,102)');
   pending=Promise.allSettled(editors.map(({token,scope})=>fetch(base+prefix+access,{
    method:'PATCH',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':randomUUID()},
    body:JSON.stringify({revision:baseline.revision,enabled:false,scope,label:'qa-'+scope}),
    signal:AbortSignal.timeout(15000)
   })));
   const deadline=Date.now()+4000;
   for(;;){
    const {rows}=await barrier.query(`SELECT DISTINCT pid FROM pg_locks
      WHERE locktype='advisory' AND classid=174239 AND objid=102 AND objsubid=2
        AND mode='ExclusiveLock' AND NOT granted`);
    if(rows.length===2)break;
    assert.ok(Date.now()<deadline,'Both administrator requests must overlap on the Feedback lock');
    await new Promise(resolve=>setTimeout(resolve,20));
   }
  }finally{
   try{await barrier.query('ROLLBACK')}finally{barrier.release()}
  }
  const responses=(await pending).map(result=>{
   if(result.status==='rejected')throw result.reason;
   return result.value;
  });
  assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
  const winner=responses.findIndex(r=>r.status===200);
  const {scope:changedScope,actor:changedBy}=editors[winner];
  const replies=await Promise.all(responses.map(r=>r.json()));
  assertSafe(replies);
  const currentPolicy=await f(access,editors[1-winner].token,200);
  assert.deepEqual(currentPolicy,replies[winner]);
  assert.deepEqual(currentPolicy,{...baseline,revision:baseline.revision+1,items:baseline.items.map(x=>({
   ...x,enabled:x.scope!==changedScope,effective:x.effective&&x.scope!==changedScope&&x.scope!=='read_evidence_images'
  }))});
  const afterRace=await accessEvents();
  assert.equal(afterRace.length,events.length+1);
  assertSafe(afterRace);
  assert.equal(afterRace.at(-1).actor_id,changedBy);
  assert.deepEqual(JSON.parse(afterRace.at(-1).details),{revision:currentPolicy.revision,
   scope:changedScope,label:'qa-'+changedScope,before:true,after:false,enabled:false});
  const recovered=await toggle(currentPolicy,true,changedScope);
  assert.deepEqual(recovered,{...baseline,revision:baseline.revision+2});
  pass('two concurrent super-admin sessions, one committed change, one 409 and exactly one attributed audit event');
  const proof=(await f('/attachments',U,201,data())).attachment;
  const leased=(await f('/reports',U,201,{...report,description:'Isolated evidence lease test.',attachment_ids:[proof.id]})).report;
  const ticket=list+'/'+leased.fb_number,images=ticket+'/evidence-images',imageScope='read_evidence_images';
  await f(images,tokens[imageScope],403);
  const claim={status:'in_progress',expected_revision:leased.revision,note:'Synthetic image review.'};
  const claimKey=randomUUID();
  await f(ticket+'/progress',tokens.progress,200,claim,'POST',claimKey);
  assert.deepEqual((await f(images,tokens[imageScope],200)).images.map(x=>x.id),[proof.id]);
  const claimAudit=async()=> (await pool.query("SELECT created_at, metadata_json->>'image_until' AS deadline FROM dice_feedback.audit_log WHERE action='report.automation_progress' AND entity_id=$1",[leased.id])).rows;
  const originalClaim=await claimAudit();
  assert.equal(originalClaim.length,1);
  assert.equal(Date.parse(originalClaim[0].deadline)-originalClaim[0].created_at.getTime(),15*60*1000);
  const restricted=await toggle(await f(access,A,200),false,imageScope);
  await f(images,tokens[imageScope],403);
  await f(images+'/'+proof.id+'/content',tokens[imageScope],403);
  await toggle(restricted,true,imageScope);
  await f(ticket+'/progress',tokens.progress,200,claim,'POST',claimKey);
  assert.deepEqual(await claimAudit(),originalClaim);
  await f(images,tokens[imageScope],403);
  const progressItem=(await f(access,A,200)).items.find(x=>x.scope==='progress');
  assert.equal(progressItem.last_used_at,null);
  assert.equal(progressItem.last_recorded_at,originalClaim[0].created_at.toISOString());
  await f(list+'/'+r.fb_number+'/evidence-images',tokens[imageScope],403);
  pass('15-minute image claim, blocked list/content, no renewal on re-enable or replay and no widening to another report');
  browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
  const errors=[];
  async function newPage(locale='en-US',viewport={width:1440,height:900}){
   const p=await browser.newPage({locale,viewport,acceptDownloads:true});
   p.setDefaultTimeout(16000);p.on('pageerror',err=>errors.push(err.message));
   await p.addInitScript({path:join(fixture,'axe.min.js')});
   await p.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
   return p
  }
  async function signIn(p,account,isAdmin=false){
   await p.goto(base+(isAdmin?'/admin?page=feedback':'/'));
   if(isAdmin){await p.locator('#username').fill(account);await p.locator('#password').fill(password);await p.locator('#pilot button[type=submit]').click()}
   else{await p.locator('#login-user').fill(account);await p.locator('#login-password').fill(password);await p.locator('#pilot-login button[type=submit]').click()}
  }
  const page=await newPage('ko-KR');
  await signIn(page,'fb-staff');
  const fab=page.locator('#dice-feedback-button');await fab.waitFor({state:'visible'});
  const assertFab=async p=>{const metrics=await p.evaluate(()=>{const fab=document.querySelector('#dice-feedback-button').getBoundingClientRect(),c=document.querySelector('.chat>.composer').getBoundingClientRect();return {fabBottom:fab.bottom,composerTop:c.top,fabVisible:fab.width>0}});assert.ok(metrics.fabVisible&&metrics.fabBottom<=metrics.composerTop-4,JSON.stringify(metrics))};
  await assertFab(page);
  await page.screenshot({path:join(out,'01-user-floating-button-ko.png')});
  await fab.click();const dialog=page.locator('#dice-feedback-dialog');await dialog.waitFor({state:'visible'});
  await dialog.locator('#fb-category').selectOption('improvement');
  await dialog.locator('#fb-description').fill('QA user feedback browser flow with attached synthetic image.');
  await dialog.locator('#fb-file').setInputFiles(join(fixture,'synthetic.png'));
  await dialog.locator('.fb-preview').waitFor();await dialog.locator('#fb-include-context').uncheck();
  assert.equal(await dialog.locator('#fb-module').inputValue(),'messenger');
  async function submitVisible(p){const g=await p.evaluate(()=>{const d=document.querySelector('#dice-feedback-dialog').getBoundingClientRect(),b=document.querySelector('#fb-submit').getBoundingClientRect();return {ok:b.bottom<=d.bottom&&b.top>=d.top&&b.bottom<=innerHeight,bottom:b.bottom,dialogBottom:d.bottom}});assert.ok(g.ok,JSON.stringify(g))}
  await submitVisible(page);
  await page.screenshot({path:join(out,'02-user-compose-ko.png')});
  async function axe(p,selector,label){
   assert.ok(await p.evaluate(()=>!!window.axe),'Accessibility harness missing');
   const result=await p.evaluate(async selector=>{const r=await axe.run(selector,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21aa']}});return {violations:r.violations.map(x=>({id:x.id,nodes:x.nodes.map(n=>n.target)})),incomplete:r.incomplete.map(x=>({id:x.id,count:x.nodes.length}))}},selector);
   await writeFile(join(out,'axe-'+label+'.json'),JSON.stringify(result,null,2)+'\n');
   assert.deepEqual(result.violations,[],JSON.stringify(result.violations));
   return result
  }
  await axe(page,'#dice-feedback-dialog','user-ko-light');
  // Max five images, compact viewport, long locale strings and dark theme:
  // actual user widget with real auth, not a detached mock.
  await page.setViewportSize({width:1366,height:768});
  await page.evaluate(()=>{document.documentElement.dataset.theme='dark'});
  await dialog.locator('#fb-file').setInputFiles([join(fixture,'synthetic.png'),join(fixture,'synthetic.jpg'),join(fixture,'synthetic.webp'),join(fixture,'synthetic.png')]);
  assert.equal(await dialog.locator('.fb-preview').count(),5);
  await submitVisible(page);await page.screenshot({path:join(out,'02b-user-compose-ko-dark-five-images.png')});
  await axe(page,'#dice-feedback-dialog','user-ko-dark');
  for(let i=0;i<4;i++)await dialog.locator('.fb-preview button').last().click();
  await page.evaluate(()=>{document.documentElement.dataset.theme='light'});await page.setViewportSize({width:1440,height:900});
  pass('PC floating button clear of composer, sticky submit with five images, dark theme and selected WCAG automated checks');
  const initialCount=Number((await pool.query('SELECT count(*) n FROM dice_feedback.reports')).rows[0].n);
  const keys=[];let fault=0;
  await page.route('**/api/phase2/v1/feedback/reports',async route=>{
   if(route.request().method()!=='POST')return route.continue();
   keys.push(route.request().headers()['idempotency-key']);
   if(fault++===0)return route.fulfill({status:503,json:{error:'synthetic temporary failure'}});
   if(fault===2){const response=await route.fetch();assert.equal(response.status(),201);return route.fulfill({status:201,json:{unexpected:true}})}
   return route.continue()
  });
  const inputText=await dialog.locator('#fb-description').inputValue();
  for(let i=0;i<2;i++){
   await dialog.locator('#fb-submit').click();await dialog.locator('#fb-compose-status').filter({hasText:'응답을 확인하지 못했습니다'}).waitFor();
   assert.equal(await dialog.locator('#fb-description').inputValue(),inputText);assert.equal(await dialog.locator('.fb-preview').count(),1);assert.equal(await dialog.locator('#fb-receipt').count(),0);
  }
  assert.equal(Number((await pool.query('SELECT count(*) n FROM dice_feedback.reports')).rows[0].n),initialCount+1);
  await dialog.locator('#fb-submit').click();await dialog.locator('#fb-receipt').getByText('접수 완료',{exact:true}).waitFor();
  assert.equal(new Set(keys).size,1);assert.equal(keys.length,3);
  assert.equal(Number((await pool.query('SELECT count(*) n FROM dice_feedback.reports')).rows[0].n),initialCount+1);
  await page.unroute('**/api/phase2/v1/feedback/reports');
  const browserReport=(await f('/my/reports',U,200)).items.find(x=>x.description.startsWith('QA user feedback browser flow'));
  assert.ok(browserReport);assert.deepEqual(Object.keys(browserReport.context),['module']);
  assert.equal(await dialog.locator('.fb-receipt-number').textContent(),browserReport.fb_number);await dialog.locator('#fb-view-submitted').click();
  await dialog.locator('.fb-image-tile img[src^="blob:"]').waitFor();
  await dialog.getByRole('button',{name:'미리보기',exact:true}).click();
  const zoom=page.locator('.fb-image-dialog');await zoom.locator('img').waitFor();
  await zoom.getByRole('button',{name:'원래 크기',exact:true}).click();assert.equal(await zoom.locator('output').textContent(),'100%');
  for(const percent of ['125%','150%','200%']){await zoom.getByRole('button',{name:'확대',exact:true}).click();assert.equal(await zoom.locator('output').textContent(),percent)}
  await zoom.getByRole('button',{name:'축소',exact:true}).click();assert.equal(await zoom.locator('output').textContent(),'150%');
  await zoom.getByRole('button',{name:'원래 크기',exact:true}).click();assert.equal(await zoom.locator('output').textContent(),'100%');
  await zoom.getByRole('button',{name:'닫기',exact:true}).click();
  await page.screenshot({path:join(out,'03-user-report-ko.png')});
  pass('FB-0004 real API 503 and committed malformed receipt; unchanged draft and image; same key and single report; direct own detail; FB-0002 feedback image zoom');
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();await fab.waitFor({state:'visible'});
  pass('actual staff browser login, floating button, draft upload, context opt-out, submit and authenticated image preview');
  const staffReport=(await f('/reports/'+browserReport.id,T,200)).report;
  let staffRevision=staffReport.revision;
  const staffChange=async(path,data)=>{const x=await f('/admin/reports/'+browserReport.id+path,T,200,{expected_revision:staffRevision,...data});staffRevision=x.report.revision;return x.report};
  await staffChange('/transition',{to_status:'triage'});
  await staffChange('/transition',{to_status:'verification',reason:'Fixture fix / commit abcdef2.'});
  await staffChange('/verification',{note:'Internal verification detail',public_summary:'Public browser verification passed.'});
  await staffChange('/deployment',{deployed_version:'0.9.3',note:'Public operational fixture retest passed.'});
  await staffChange('/transition',{to_status:'resolved'});
  await f('/admin/reports/'+browserReport.id+'/comments',T,201,{visibility:'private',body:'DO NOT EXPOSE PRIVATE FIXTURE NOTE'});
  await fab.click();await dialog.getByRole('button',{name:'완료된 제보',exact:true}).click();const row=dialog.locator('.fb-report-row').filter({hasText:browserReport.fb_number});
  await row.waitFor();assert.equal(await row.locator('[data-done=true]').count(),3);
  await row.click();await dialog.getByText('Public operational fixture retest passed.',{exact:true}).waitFor();
  assert.equal(await dialog.getByText('DO NOT EXPOSE PRIVATE FIXTURE NOTE',{exact:true}).count(),0);
  assert.equal(await dialog.getByText('Internal verification detail',{exact:true}).count(),0);
  assert.equal(await dialog.getByText(r2.fb_number,{exact:true}).count(),0);
  await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  pass('regular employee own list and detail expose fix, verification, deployed version and public result only');
  const admin=await newPage('en-US',{width:1536,height:864});await signIn(admin,'fb-admin',true);
  const panel=admin.locator('#feedback-admin');await panel.waitFor();
  await panel.getByRole('button',{name:browserReport.fb_number,exact:true}).click();
  const detail=panel.locator('#fb-admin-detail');await detail.getByRole('button',{name:'Save changes',exact:true}).waitFor();
  await detail.getByLabel('Priority',{exact:true}).selectOption('p2');await detail.getByLabel('Assignee',{exact:true}).selectOption('fb-manager');
  await detail.getByRole('button',{name:'Save changes',exact:true}).click();
  await admin.waitForFunction(()=>document.querySelector('#fb-admin-detail select[aria-label="Priority"]')?.value==='p2');
  await page.waitForTimeout(500);
  assert.equal((await f('/reports/'+browserReport.id,A,200)).report.priority,'p2');
  await admin.screenshot({path:join(out,'04-admin-triage-en.png')});
  await axe(admin,'#feedback-admin','admin-en');
  await panel.getByRole('checkbox',{name:'Select report '+browserReport.fb_number,exact:true}).check();
  await panel.getByRole('button',{name:'Create development package',exact:true}).click();
  const create=admin.getByRole('dialog',{name:'Create development package',exact:true});
  await create.getByLabel('Title',{exact:true}).fill('UI test development package');
  await create.getByLabel('Scope summary',{exact:true}).fill('Review the browser report and implement a controlled fix.');
  await create.getByLabel('Observed behavior',{exact:true}).fill('A browser-originated improvement.');
  await create.getByLabel('Acceptance criteria (one per line)',{exact:true}).fill('Reported image is preserved\nReview the original report');
  await create.getByRole('button',{name:'Create development package',exact:true}).click();
  const pack=panel.locator('#fb-package-detail');await pack.waitFor();
  const [download]=await Promise.all([admin.waitForEvent('download'),pack.getByRole('button',{name:'Export JSON',exact:true}).click()]);
  assert.match(download.suggestedFilename(),/^FBPKG-\d{8}-\d{4,}\.json$/);
  await admin.screenshot({path:join(out,'05-admin-package-en.png')});
  const taskRefs=pack.locator('details').filter({has:admin.locator('summary').filter({hasText:'Task references'})});
  await taskRefs.locator('summary').click();await taskRefs.getByRole('button',{name:'Add reference',exact:true}).click();
  await taskRefs.getByLabel('Reference ID',{exact:true}).fill('QA-UI-1');await taskRefs.getByLabel('Label',{exact:true}).fill('Review feedback UI');
  // Adding a local row already changes the summary. Require the PATCH and
  // the newly loaded package detail before checking persisted references.
  const oldDetail=await pack.elementHandle();
  const [saved]=await Promise.all([
   admin.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().startsWith(base+prefix+'/admin/packages/')&&r.url().endsWith('/links')),
   pack.getByRole('button',{name:'Save changes',exact:true}).click()
  ]);
  assert.equal(saved.status(),200);
  assert.equal((await saved.json()).package.linked_tasks[0].id,'QA-UI-1');
  await oldDetail.waitForElementState('hidden');
  await oldDetail.dispose();
  await admin.waitForFunction(()=>Array.from(document.querySelectorAll('#fb-package-detail summary')).some(x=>x.textContent.includes('Task references · 1')));

  assert.equal(await taskRefs.getByLabel('Reference ID',{exact:true}).inputValue(),'QA-UI-1');
  pass('actual admin navigation, classify, assign, batch development package creation, authenticated export and saved reference readback');
  for(const [locale,tabName,unknown] of [['en-US','Automation access','Unknown'],['ko-KR','자동화 권한','알 수 없음'],['vi-VN','Quyền tự động hóa','Không rõ']]){
   const current=locale==='en-US'?admin:await newPage(locale,{width:1366,height:768});
   if(current!==admin)await signIn(current,'fb-admin',true);
   const tab=current.locator('#feedback-admin').getByRole('button',{name:tabName,exact:true});
   const view=current.locator('#fb-automation-access');
   const transport=[];
   const record=r=>{
    if(r.url()===base+prefix+access)transport.push({method:r.request().method(),status:r.status()});
   };
   current.on('response',record);
   try{
    const [loaded]=await Promise.all([
     current.waitForResponse(r=>r.url()===base+prefix+access&&r.request().method()==='GET'),
     tab.press('Enter')
    ]);
    assert.equal(loaded.status(),200);
    const summary=await loaded.json();
    assertSafe(summary);
    assert.equal(summary.items.length,scopes.length);
    await view.getByText(unknown,{exact:false}).first().waitFor();
   }catch(err){
    // Only selection, status and rendered structure. Never log headers or payloads.
    const state=await current.locator('#feedback-admin').evaluate(root=>({
     selected:root.querySelector('.fb-admin-top [aria-pressed=true]')?.textContent,
     alert:root.querySelector('[role=alert]')?.textContent,
     panel:!!root.querySelector('#fb-automation-access'),
     rows:root.querySelectorAll('#fb-automation-access tbody tr').length,
     packageOpen:!!root.querySelector('#fb-package-detail')
    }));
    console.error('Automation tab failed',JSON.stringify({locale,transport,state,errors}));
    throw err
   }finally{current.off('response',record)}
   assert.equal(await tab.getAttribute('aria-pressed'),'true');
   assertSafe(await view.innerHTML());
   assert.equal(await view.getByRole('switch').count(),scopes.length+1);
   await axe(current,'#feedback-admin','automation-'+locale);
   await current.screenshot({path:join(out,'automation-'+locale+'.png')});
   for(const scope of ['read','master']){
    const control=view.locator('button[role=switch][data-scope="'+scope+'"]');
    for(const enabled of [false,true]){
     assert.equal(await control.getAttribute('aria-checked'),String(!enabled));
     const [response]=await Promise.all([
      current.waitForResponse(r=>r.url()===base+prefix+access&&r.request().method()==='PATCH'),
      control.press('Space')
     ]);
     assert.equal(response.status(),200);
     await view.locator('button[data-scope="'+scope+'"][aria-checked="'+enabled+'"]').waitFor();
     await view.locator('tr[data-effective="'+enabled+'"] button[data-scope=read]').waitFor();
     assert.ok(await control.evaluate(el=>document.activeElement===el));
     await f(list,tokens.read,enabled?200:403);
    }
   }
   if(current!==admin)await current.close();
  }
  pass('admin entry automation switches, keyboard, localized unknown usage, effective enforcement and WCAG checks in EN, KO and VI');
  // Verify direct feedback role, without organization/admin permissions.
  const triage=await newPage('vi-VN');await signIn(triage,'fb-triage',true);
  const tpanel=triage.locator('#feedback-admin');await tpanel.waitFor();
  assert.equal(await tpanel.getByRole('button',{name:'Các gói phát triển',exact:true}).count(),0);
  assert.equal(await triage.locator('[data-page=employees]:visible').count(),0);
  assert.equal(await tpanel.getByRole('button',{name:'Quyền tự động hóa',exact:true}).count(),0);
  await triage.screenshot({path:join(out,'06-triage-role-vi.png')});
  await axe(triage,'#feedback-admin','triage-vi');
  const other=await newPage('vi-VN',{width:1366,height:768});await signIn(other,'fb-other');
  await other.locator('#dice-feedback-button').click();
  const od=other.locator('#dice-feedback-dialog');
  await od.getByRole('button',{name:'Góp ý của tôi',exact:true}).click();
  await od.getByText(r2.fb_number,{exact:true}).waitFor();
  assert.equal(await od.getByText(browserReport.fb_number,{exact:true}).count(),0);
  await other.screenshot({path:join(out,'07-user-own-vi.png')});
  assert.deepEqual(errors,[]);
  pass('Vietnamese UI, direct triage-only admin role and other employee privacy; no page errors');
  const receipt={status:'pass',checks,scope:'real disposable PostgreSQL 17 + authenticated local HTTP and Chromium; synthetic accounts/images only'};
  await writeFile(join(out,'postgres-browser.json'),JSON.stringify(receipt,null,2)+'\n');
  console.log(JSON.stringify(receipt));
  }catch(e){console.error('TEST FAILURE',e.message);throw e}
  finally{if(browser){await browser.close();browser=null}if(server){await server.close();server=null}if(seed){await seed.close();seed=null}}
 });
}finally{if(browser)await browser.close();if(server)await server.close();if(seed)await seed.close();await rm(dir,{recursive:true,force:true})}
