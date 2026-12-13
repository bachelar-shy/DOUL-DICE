import assert from 'node:assert/strict';
import test from 'node:test';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {readFile,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir,homedir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {Client} from '@modelcontextprotocol/sdk/client/index.js';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import {withIsolatedPcWebDatabase} from '../../tests/pc-web-ci-db-bridge.mjs';
import {createImageDecodeVerifier} from '../../services/feedback/image-decode.mjs';
import {createDice} from '../../services/server.mjs';
import {createPostgresMessages} from '../../services/postgres-messages.mjs';
import {createPostgresFeedbackHost} from '../../services/feedback/postgres-host.mjs';
import {deriveFeedbackEncryption} from '../../services/feedback/repository-postgres.mjs';
import {createFeedbackAutomationAuth} from '../../services/feedback/automation.mjs';

const sha=s=>createHash('sha256').update(s).digest('hex');
const token=()=>randomBytes(32).toString('base64url');
const prefix='/api/phase2/v1/feedback';
const commit='9'.repeat(40);
const cred=(secret,scope,label=scope,actor='fb-boram',expiry=new Date(Date.now()+3600000).toISOString())=>
  ({label,sha256:sha(secret),scopes:[scope],actor_id:actor,expires_at:expiry});

test('automation config defaults disabled and duplicate or expired credentials fail closed',()=>{
  assert.equal(createFeedbackAutomationAuth(),null);
  const t=token();
  assert.throws(()=>createFeedbackAutomationAuth({enabled:true,credentials:[cred(t,'read'),cred(t,'progress')]}));
  const check=createFeedbackAutomationAuth({enabled:true,credentials:[cred(t,'read','expired','fb-boram','2000-01-01T00:00:00Z')]});
  assert.throws(()=>check({authorization:'Bearer '+t}),e=>e.status===401);
});

test('isolated PostgreSQL and real DICE HTTP + SDK stdio lifecycle', {timeout:115000},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-feedback-mcp-'));
  const db=join(dir,'identity.sqlite');
  const read=token(),progress=token(),complete=token(),adminScope=token(),disabled=token();
  const credentials=[cred(read,'read'),cred(progress,'progress'),cred(complete,'complete'),cred(adminScope,'read','admin','fb-admin'),cred(disabled,'read','disabled','fb-disabled')];
  try{
    await withIsolatedPcWebDatabase(join(homedir(),'.colima/doul-ci/docker.sock'),async({pool,openPool})=>{
      for(const name of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18'])
        await pool.query(await readFile(new URL('../../infra/postgres/'+name+'.sql',import.meta.url),'utf8'));
      const pgpw=randomBytes(24).toString('hex');
      await pool.query("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+pgpw+"'; GRANT USAGE ON SCHEMA public TO dice_runtime; GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA public TO dice_runtime; GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO dice_runtime");
      await pool.query(await readFile(new URL('../../infra/postgres/feedback-schema-v1.sql',import.meta.url),'utf8'));
      const runtime=openPool('dice_runtime',pgpw), password=randomBytes(24).toString('hex');
      const people=[['fb-staff','member',1],['fb-other','member',1],['fb-boram','member',1],['fb-admin','super_admin',1],['fb-disabled','member',0]];
      const seed=createDice({database:db,mode:'pilot'});
      try{await seed.provisionBatch(people.map(([id])=>({id,name:id,password})));await seed.start()}finally{await seed.close()}
      const sq=new DatabaseSync(db);
      try{sq.prepare("INSERT INTO dice_meta VALUES('identity_only','1')").run()}finally{sq.close()}
      for(const [id,role,enabled] of people){
        await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);
        await pool.query('INSERT INTO public.employee_profiles(user_id,role,enabled) VALUES($1,$2,$3)',[id,role,enabled]);
      }
      const encryption=deriveFeedbackEncryption(randomBytes(32));
      const verifyImage=await createImageDecodeVerifier(process.env.DICE_QA_FFMPEG??'/opt/homebrew/bin/ffmpeg');
      const open=(automation,releaseVersion='0.9.3')=>createDice({database:db,mode:'pilot',uiVersion:'v024',releaseVersion,
        postgresCore:createPostgresMessages(runtime),postgresPasswordIdentity:true,postgresWebFixture:true,postgresDomainAdmin:true,
        feedbackHost:createPostgresFeedbackHost(runtime,{verifyImage,encryption,automation})});
      let server=open(undefined), stdio=[];
      try{
        let base=await server.start();
        const call=async(path,secret,status,{data,key=randomUUID(),origin}={})=>{
          const response=await fetch(base+path,{method:data?'POST':'GET',headers:{...(secret?{Authorization:'Bearer '+secret}:{}),
            ...(data?{'Content-Type':'application/json','Idempotency-Key':key}:{}),...(origin?{Origin:origin}:{})},
            ...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(10000)});
          const json=await response.json();
          assert.equal(response.status,status,path+' '+JSON.stringify(json));return json;
        };
        const root=prefix+'/automation/tickets';
        await call(root,read,404);
        await server.close();
        const imageToken=token();
        const imageCredential={...cred(imageToken,'read_evidence_images'),claim_minutes:15};
        credentials.push(imageCredential);
        server=open({enabled:true,credentials});
        base=await server.start();
        await call(root,null,401);await call(root,adminScope,403);await call(root,disabled,403);await call(root+'?limit=51',read,400);
        await call(root,read,403,{origin:base});
        await call('/api/me',read,401);
        await call(prefix+'/admin/packages',read,401);
        await call(prefix+'/automation/attachments/fake',read,404);
        const staff=(await call('/api/auth/login',null,200,{data:{user:'fb-staff',password}})).token;
        const other=(await call('/api/auth/login',null,200,{data:{user:'fb-other',password}})).token;
        const report=(await call(prefix+'/reports',staff,201,{data:{category:'bug',context:{module:'messenger'},description:'Synthetic fixture with private content marker.',attachment_ids:[]}})).report;
        const path=root+'/'+report.fb_number;
        const list=await call(root,read,200);
        assert.equal(list.items[0].number,report.fb_number);assert.doesNotMatch(JSON.stringify(list),/private content marker|reporter_id|attachment/);
        const detail=await call(path,read,200);assert.equal(detail.ticket.untrusted_description,'Synthetic fixture with private content marker.');
        const step={expected_revision:report.revision,status:'in_progress',note:'Internal repair tracking.'}, key=randomUUID();
        await call(path+'/progress',read,403,{data:step,key});await call(path+'/progress',complete,403,{data:step,key});
        const [first,retry]=await Promise.all([call(path+'/progress',progress,200,{data:step,key}),call(path+'/progress',progress,200,{data:step,key})]);
        assert.deepEqual(first,retry);
        await call(path+'/progress',progress,409,{data:{...step,note:'Different operation input.'},key});
        assert.equal((await call(path+'/progress',progress,409,{data:step})).code,'REVISION_CONFLICT');
        const verify=(await call(path+'/progress',progress,200,{data:{expected_revision:first.ticket.revision,status:'verification',note:'Ready for synthetic QA.'}})).ticket;
        const packageId=randomUUID(), unrelatedId=randomUUID();
        async function makePackage(id,seq,version,state,linked=true,tests=true){
          await pool.query("INSERT INTO dice_feedback.dev_packages(id,package_code,title,created_by,priority,accountable_lane,scope_summary,observed_behavior,linked_commits,test_evidence,release_version,approval_state) VALUES($1,$2,'Fixture release','fb-admin','p1','B_user_ui','Synthetic scope only','Test only',$3,$4,$5,$6)",
            [id,'FBPKG-20261213-900'+seq,JSON.stringify([{sha:commit,repo:'fixture'}]),JSON.stringify(tests?[{name:'PC web fixture',status:'pass',ref:'fixture:test'}]:[]),version,state]);
          if(linked)await pool.query("INSERT INTO dice_feedback.dev_package_reports(package_id,report_id,added_by) VALUES($1,$2,'fb-admin')",[id,report.id]);
        }
        await makePackage(packageId,1,'0.9.3','verified');
        await makePackage(unrelatedId,2,'0.9.3','released',false);
        const evidence={expected_revision:verify.revision,package_id:packageId,commit,live_version:'0.9.3',
          readback_note:'Synthetic PC web replay observed the original issue resolved.',public_summary:'테스트 환경에서 결과를 확인했습니다.'};
        const close=path+'/complete';
        await call(close,progress,403,{data:evidence});
        await call(close,complete,409,{data:{...evidence,live_version:'0.9.2'}});
        await call(close,complete,409,{data:{...evidence,package_id:unrelatedId}});
        assert.equal((await call(close,complete,409,{data:evidence})).code,'PACKAGE_RELEASE_EVIDENCE_REQUIRED');
        await pool.query("UPDATE dice_feedback.dev_packages SET approval_state='released',release_version='0.9.2' WHERE id=$1",[packageId]);
        await call(close,complete,409,{data:evidence});
        await pool.query("UPDATE dice_feedback.dev_packages SET release_version='0.9.3' WHERE id=$1",[packageId]);
        await call(close,complete,409,{data:{...evidence,commit:'8'.repeat(40)}});
        const readConfig=join(dir,'read.json'),fullConfig=join(dir,'full.json');
        await writeFile(readConfig,JSON.stringify({api_origin:base,tokens:{read}}),{mode:0o600});
        await writeFile(fullConfig,JSON.stringify({api_origin:base,tokens:{read,progress,complete}}),{mode:0o600});
        const connect=async config=>{
          const transport=new StdioClientTransport({command:process.execPath,args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],env:{DICE_FEEDBACK_MCP_CONFIG:config},stderr:'pipe'});
          transport.stderr?.resume();
          const client=new Client({name:'feedback-integration-fixture',version:'1.0.0'});
          stdio.push(client);await client.connect(transport,{timeout:10000});return client;
        };
        const readClient=await connect(readConfig), fullClient=await connect(fullConfig);
        assert.deepEqual((await readClient.listTools()).tools.map(x=>x.name),['list_feedback','get_feedback']);
        assert.equal((await fullClient.listTools()).tools.length,4);
        const toolResult=await readClient.callTool({name:'get_feedback',arguments:{ticket_number:report.fb_number}});
        assert.equal(JSON.parse(toolResult.content[0].text).packages[0].commits[0],commit);
        const closeKey=randomUUID(), args={ticket_number:report.fb_number,operation_id:closeKey,...evidence};
        const viaMcp=await fullClient.callTool({name:'complete_feedback_after_live_verification',arguments:args});
        assert.ok(!viaMcp.isError,JSON.stringify(viaMcp));
        const result=JSON.parse(viaMcp.content[0].text);
        assert.equal(result.ticket.status,'resolved');assert.equal(result.ticket.deployed_version,'0.9.3');
        assert.deepEqual(await call(close,complete,200,{data:evidence,key:closeKey}),result);
        const staffView=await call(prefix+'/reports/'+report.id,staff,200);
        assert.equal(staffView.report.status,'resolved');assert.equal(staffView.report.completion_notice_pending,true);
        assert.equal(staffView.report.comments.length,1);assert.equal(staffView.report.comments[0].body,evidence.public_summary);
        await call(prefix+'/reports/'+report.id,other,403);
        const audits=(await pool.query("SELECT action,actor_id FROM dice_feedback.audit_log WHERE entity_id=$1 AND action LIKE 'report.automation_%' ORDER BY id",[report.id])).rows;
        assert.deepEqual(audits.map(x=>[x.action,x.actor_id]),[['report.automation_progress','fb-boram'],['report.automation_progress','fb-boram'],['report.automation_complete','fb-boram']]);

        // A later build reconfirms an earlier fix. Only the gate supplies evidence.
        const png=Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010804000000b51c0c020000000b4944415478da6364f80f00010501012718e3660000000049454e44ae426082','hex');
        const {attachment}=await call(prefix+'/attachments',staff,201,{data:{
          filename:'synthetic.png',content_type:'image/png',data_base64:png.toString('base64')}});
        const fresh=(await call(prefix+'/reports',staff,201,{data:{category:'bug',context:{module:'messenger'},
          description:'Second synthetic fixture for deployment checks.',attachment_ids:[attachment.id]}})).report;
        const current=root+'/'+fresh.fb_number;
        const imageConfig=join(dir,'images.json');
        await writeFile(imageConfig,JSON.stringify({api_origin:base,tokens:{read_evidence_images:imageToken},
          evidence_directory:dir}),{mode:0o600});
        const imageClient=await connect(imageConfig);
        const ticket_number=fresh.fb_number;
        await call(current+'/evidence-images',read,403);
        await call(path+'/evidence-images',imageToken,403);
        await call(prefix+'/attachments/'+attachment.id+'/content',imageToken,401);
        await call(current+'/evidence-images',imageToken,403);
        await call(current+'/progress',imageToken,403,{data:step});
        await call(prefix+'/admin/packages',imageToken,401);
        assert.deepEqual((await imageClient.listTools()).tools.map(t=>t.name).sort(),
          ['fetch_feedback_evidence_image','list_feedback_evidence_images']);
        const claim={...step,expected_revision:fresh.revision,operation_id:randomUUID(),ticket_number};
        const progressCall=async args=>JSON.parse((await fullClient.callTool({
          name:'record_feedback_progress',arguments:args})).content[0].text);
        const [work,retried]=await Promise.all([progressCall(claim),progressCall(claim)]);
        assert.deepEqual(work,retried);
        assert.equal(work.ticket.status,'in_progress');
        assert.deepEqual(await progressCall(claim),work);
        assert.equal((await progressCall({...claim,operation_id:randomUUID()})).code,'REVISION_CONFLICT');
        const listed=await imageClient.callTool({name:'list_feedback_evidence_images',arguments:{ticket_number}});
        assert.deepEqual(JSON.parse(listed.content[0].text),{status:'available',
          images:[{id:attachment.id,mime_type:'image/png',size_bytes:png.length}]});
        const fetched=await imageClient.callTool({name:'fetch_feedback_evidence_image',
          arguments:{ticket_number,attachment_id:attachment.id}});
        const saved=JSON.parse(fetched.content[0].text);
        assert.equal(saved.status,'saved');
        assert.equal(sha(await readFile(saved.path)),sha(png));
        const ready=await progressCall({...claim,status:'verification',expected_revision:work.ticket.revision,operation_id:randomUUID()});
        assert.equal(ready.ticket.status,'verification');
        await call(current+'/evidence-images/'+attachment.id+'/content',imageToken,403);
        const link=token(),route=prefix+'/automation/packages/link-release',linkKey=randomUUID();
        const data={evidence_id:'fixture-approved',ticket_numbers:[fresh.fb_number],commit:'a'.repeat(40),live_version:'0.9.5'};
        const release_gate={running_commit:data.commit,records:[{approved:true,evidence_id:data.evidence_id,
          ticket_numbers:data.ticket_numbers,commit:data.commit,version:data.live_version,first_fixed_version:'0.9.4',
          tests:[{status:'pass',ref:'test:fixture'}],deployment_ref:'deploy:fixture',readback_ref:'readback:fixture'}]};
        await server.close();
        server=open({enabled:true,credentials:[...credentials,cred(link,'link_release')],release_gate},data.live_version);
        base=await server.start();
        await call(prefix+'/admin/packages',link,401);
        await call(root,link,403);
        for(const secret of [read,progress,complete,imageToken])await call(route,secret,403,{data});
        await call(route,link,400,{data:{...data,approved:true}});
        await call(route,link,403,{data:{...data,ticket_numbers:[report.fb_number]}});
        await call(route,link,409,{data:{...data,commit}});
        const [linked,again]=await Promise.all([call(route,link,200,{data,key:linkKey}),call(route,link,200,{data})]);
        assert.deepEqual(linked,again);
        const config=join(dir,'link.json');
        await writeFile(config,JSON.stringify({api_origin:base,tokens:{link_release:link}}),{mode:0o600});
        const linkClient=await connect(config);
        const replay=await linkClient.callTool({name:'link_feedback_release',arguments:{...data,operation_id:linkKey}});
        assert.deepEqual(JSON.parse(replay.content[0].text),linked);
        const view=await call(current,read,200);
        assert.equal(view.ticket.revision,ready.ticket.revision);
        assert.equal(view.packages.length,1);
        assert.equal(view.packages[0].id,linked.package.id);
        const log=(await pool.query("SELECT actor_id,metadata_json FROM dice_feedback.audit_log WHERE action='dev_package.automation_link_release'")).rows;
        assert.equal(log.length,1);
        assert.equal(log[0].actor_id,'fb-boram');
        assert.equal(log[0].metadata_json.first_fixed_version,'0.9.4');
        assert.deepEqual(log[0].metadata_json.ticket_numbers,data.ticket_numbers);
        const before=(await pool.query('SELECT status,completion_notice_pending FROM dice_feedback.reports WHERE id=$1',[fresh.id])).rows;
        assert.deepEqual(before,[{status:ready.ticket.status,completion_notice_pending:false}]);
        const finish={...evidence,commit:data.commit,live_version:data.live_version,package_id:linked.package.id,expected_revision:fresh.revision};
        await call(current+'/complete',link,403,{data:finish});
        await call(current+'/complete',complete,409,{data:finish});
        finish.expected_revision=ready.ticket.revision;
        await call(current+'/complete',complete,400,{data:{...finish,readback_note:''}});
        const finishKey=randomUUID();
        const result2=await call(current+'/complete',complete,200,{data:finish,key:finishKey});
        assert.equal(result2.ticket.status,'resolved');
        assert.deepEqual(await call(current+'/complete',complete,200,{data:finish,key:finishKey}),result2);
        await call(current+'/evidence-images',imageToken,403);
      }finally{await Promise.allSettled(stdio.map(c=>c.close()));await server.close()}
    });
  }finally{await rm(dir,{recursive:true,force:true})}
});

test('image-only stdio exposes no approval, deployment, general read or write tool',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'dice-image-tools-'));
  const client=new Client({name:'feedback-image-discovery',version:'1.0.0'});
  try{
    const config=join(dir,'images.json');
    await writeFile(config,JSON.stringify({api_origin:'http://127.0.0.1',tokens:{read_evidence_images:token()},
      evidence_directory:dir}),{mode:0o600});
    const transport=new StdioClientTransport({command:process.execPath,
      args:[fileURLToPath(new URL('./server.mjs',import.meta.url))],env:{DICE_FEEDBACK_MCP_CONFIG:config},stderr:'pipe'});
    transport.stderr?.resume();
    await client.connect(transport,{timeout:10000});
    assert.deepEqual((await client.listTools()).tools.map(t=>t.name).sort(),
      ['fetch_feedback_evidence_image','list_feedback_evidence_images']);
    assert.ok((await client.callTool({name:'link_feedback_release',arguments:{}})).isError);
  }finally{await client.close();await rm(dir,{recursive:true,force:true})}
});
