import test from 'node:test';
import http from 'node:http';
import {Readable} from 'node:stream';
import {createDice} from '../services/server.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {createPostgresFeedbackHost} from '../services/feedback/postgres-host.mjs';
import {ACCESS_PATH,automationInventory,restrictAutomation} from '../services/feedback/automation-access.mjs';
import {AUTOMATION_PREFIX,createFeedbackAutomationAuth,runFeedbackAutomation} from '../services/feedback/automation.mjs';
import {createMemoryFeedbackRepository} from '../services/feedback/index.mjs';

const image='read_evidence_images',scopes=['read','progress',image,'complete','link_release'];
const tokens=Object.fromEntries(scopes.map(s=>[s,randomBytes(32).toString('base64url')]));
const config={enabled:true,credentials:scopes.map(s=>({actor_id:'bot',label:s,scopes:[s],
  expires_at:s==='complete'?'2001-01-01':'2099-01-01',sha256:createHash('sha256').update(tokens[s]).digest('hex'),
  ...(s===image?{claim_minutes:15}:{})}))};
const bearer=s=>({authorization:'Bearer '+tokens[s]});
const url=path=>new URL(path,'http://127.0.0.1');
const toggle=(revision,enabled,scope)=>({revision,enabled,...(scope?{label:scope,scope}:{})});

// Exercise the actual host, including transaction rollback and disk reopen.
// SQLite stands in for SQL storage only. PG locks and grants require the PG test.
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'feedback-access-'));
  let db,host;
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
  const client={release(){},async query(sql,args=[]){
    if(/^(SET LOCAL|SELECT pg_advisory)/.test(sql))return;
    if(sql.includes('FROM dice_feedback.audit_log')){
      return {rows:db.prepare("SELECT actor_id,metadata_json->>'credential' AS label,action,max(created_at) AS at FROM audit_log WHERE actor_role='feedback_automation' GROUP BY 1,2,3").all()};
    }
    const stmt=db.prepare(sql.replaceAll(/public\.|dice_feedback\.| FOR SHARE OF p|::int/g,''));
    const values=Object.fromEntries(args.map((x,i)=>['$'+(i+1),x]));
    if(sql.startsWith('SELECT'))return {rows:stmt.all(values)};
    return {rowCount:stmt.run(values).changes};
  }};
  function reopen(automation=config){
    db?.close();db=new DatabaseSync(join(dir,'fixture.sqlite'));
    host=createPostgresFeedbackHost({connect:async()=>client},{automation,verifyImage:async()=>{},
      encryption:{keyId:'feedback-v1',key:randomBytes(32)}});
  }
  reopen();
  db.exec(`CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL);
    CREATE TABLE admin_audit(seq INTEGER PRIMARY KEY,actor_id,action,target_id,details,created_at);
    CREATE TABLE audit_log(actor_id,actor_role,metadata_json,action,created_at);
    CREATE TABLE users(id,name);
    CREATE TABLE employee_profiles(user_id,role,enabled);
    CREATE TABLE role_assignments(user_id,role);
    CREATE TABLE reports(id,status,created_at);
    INSERT INTO employee_profiles VALUES ('bot','member',1),('admin','super_admin',1),('disabled','super_admin',0),
      ('employee','member',1),('it','it_admin',1),('auditor','auditor',1),('moderator','member',1);
    INSERT INTO users SELECT user_id,user_id FROM employee_profiles;
    INSERT INTO role_assignments VALUES ('moderator','feedback_manager');`);
  const manage=(body,actor='admin',verify)=>host.handle({actor,method:body?'PATCH':'GET',url:url(ACCESS_PATH),body:async()=>body,verify});
  const read=(scope='read',path='/tickets')=>host.handle({automation:true,...bearer(scope),method:'GET',url:url(AUTOMATION_PREFIX+path)});
  return {client,host,manage,read,reopen,exec:sql=>db.exec(sql),logs:()=>db.prepare('SELECT * FROM admin_audit').all()};
}

test('only enabled super admins, exact inventory, no credentials, scoped audit attribution',async t=>{
  const {manage,read,exec,logs,reopen}=fixture(t);
  for(const actor of ['bot','disabled','employee','it','auditor','moderator','absent']){
    for(const body of [undefined,toggle(0,false)])await assert.rejects(manage(body,actor),{status:403});
  }
  await assert.rejects(read('read','/admin/automation-access'),{status:404});
  exec(`INSERT INTO audit_log VALUES ('bot','feedback_automation','{"credential":"progress"}','report.automation_progress','2026-01-01'),
    ('bot','feedback_automation','{"credential":"other"}','report.automation_progress','2026-02-01'),
    ('other','feedback_automation','{"credential":"progress"}','report.automation_progress','2026-03-01')`);
  const access=await manage();
  assert.equal(access.enabled,true);assert.equal(access.revision,0);
  assert.deepEqual(access.items.map(x=>x.scope),scopes);
  assert.deepEqual(access.items.map(x=>x.effective),[true,true,true,false,false]);
  for(const row of access.items){
    assert.equal(row.last_used_at,null);
    assert.equal(row.last_recorded_at,row.scope==='progress'?'2026-01-01T00:00:00.000Z':null);
    assert.deepEqual(Object.keys(row).sort(),['account','effective','enabled','expires_at','label','last_recorded_at','last_used_at','scope']);
  }
  for(const value of [...Object.values(tokens),...config.credentials.map(x=>x.sha256),'other','claim_minutes','employee'])
    assert.ok(!JSON.stringify(access).includes(value));
  for(const change of [toggle(0,1),toggle(0,true,'fake'),{...toggle(0,true,'read'),scope:'complete'},
    {...toggle(0,true),expires_at:'2099'}, {...toggle(0,true),actor_id:'admin'}, {enabled:false}])
    await assert.rejects(manage(change),{status:400});
  assert.equal(logs().length,0);
  await assert.rejects(read('complete'),{status:401});
  exec("UPDATE employee_profiles SET role='it_admin' WHERE user_id='bot'");
  assert.ok((await manage()).items.every(x=>!x.effective));
  await assert.rejects(read(),{status:403});
  reopen({enabled:false});assert.deepEqual(await manage(),{revision:0,enabled:false,items:[]});
  await assert.rejects(manage(toggle(0,true)),{status:400});
});

test('next request, restart, revision conflicts, session rollback, unavailable or corrupt policy',async t=>{
  const {manage,read,exec,reopen,logs}=fixture(t);
  await read();
  await manage(toggle(0,false,'read'));await assert.rejects(read(),{status:403});
  await assert.rejects(manage(toggle(0,false)),{status:409});
  await manage(toggle(1,false));reopen();
  assert.equal((await manage()).enabled,false);await assert.rejects(read(),{status:403});
  await manage(toggle(2,true));await assert.rejects(read(),{status:403});
  await manage(toggle(3,true,'read'));await read();
  await manage(toggle(4,true));assert.equal(logs().length,4);
  assert.deepEqual(logs().map(x=>JSON.parse(x.details)),[
    {revision:1,scope:'read',label:'read',before:true,after:false,enabled:false},
    {revision:2,scope:'master',before:true,after:false,enabled:false},
    {revision:3,scope:'master',before:false,after:true,enabled:true},
    {revision:4,scope:'read',label:'read',before:false,after:true,enabled:true}
  ]);
  await assert.rejects(manage(toggle(4,false),'admin',()=>{throw Error('signed out')}),/signed out/);
  assert.equal(logs().length,4);await read();
  exec("CREATE TRIGGER deny BEFORE INSERT ON admin_audit BEGIN SELECT RAISE(ABORT,'audit unavailable'); END");
  await assert.rejects(manage(toggle(4,false)),/audit unavailable/);
  assert.equal((await manage()).revision,4);
  for(const sql of ["UPDATE dice_meta SET value='{}'","UPDATE dice_meta SET value='bad'","DELETE FROM dice_meta","DROP TABLE dice_meta"]){
    exec(sql);
    for(const call of [read,manage,()=>manage(toggle(4,true))])await assert.rejects(call(),{status:503});
  }
});

test('15-minute claim cannot be minted while blocked or restored by enabling and replay',async t=>{
  const {client,manage}=fixture(t),items=automationInventory(config),auth=createFeedbackAutomationAuth(config);
  const repo=createMemoryFeedbackRepository({users:[{id:'bot',enabled:1,role:'member'}]});
  const now=new Date('2026-01-01T00:00:00Z');
  const create=()=>repo.createReport({reporter_id:'bot',category:'bug',description:'synthetic report',context_json:{},attachment_ids:[],now});
  const run=async(r,s,key,at=now)=>runFeedbackAutomation({repo,principal:await restrictAutomation(client,items,auth(bearer(s))),
    method:key?'POST':'GET',idempotencyKey:key,body:{expected_revision:1,status:'in_progress',note:'synthetic claim'},now:at,
    url:url(AUTOMATION_PREFIX+'/tickets/'+r.fb_number+(key?'/progress':'/evidence-images'))});
  const r=await create(),key=randomUUID();
  await run(r,'progress',key);await run(r,image);
  await assert.rejects(run(r,image,null,new Date(+now+900000)),{status:403});
  await manage(toggle(0,false,image));await assert.rejects(run(r,image),{status:403});
  const blocked=await create();await run(blocked,'progress',randomUUID());
  await manage(toggle(1,true,image));await run(r,'progress',key);
  for(const report of [r,blocked])await assert.rejects(run(report,image),{status:403});
  const fresh=await create();await run(fresh,'progress',randomUUID());await run(fresh,image);
  await manage(toggle(2,false));await manage(toggle(3,true));
  await assert.rejects(run(fresh,image),{status:403});
});

test('in-process server entry enforces session, Origin and operation ID before management',async t=>{
  const {host,exec,logs}=fixture(t);
  exec(`INSERT INTO users VALUES ('minh','Minh'),('jiwon','Jiwon');
    INSERT INTO employee_profiles VALUES ('minh','super_admin',1),('jiwon','member',1)`);
  // Capture the actual request listener without binding a port.
  let dispatch;
  t.mock.method(http,'createServer',handler=>{
    dispatch=handler;
    return {address:()=>({port:12345}),close:done=>done()};
  });
  const app=createDice({database:':memory:',postgresCore:{authorize:async()=>{}},
    postgresWebFixture:true,postgresDomainAdmin:true,feedbackHost:host});
  t.after(()=>app.close());
  async function request(path,status,{token,method='GET',data,headers={}}={}){
    const req=Object.assign(Readable.from(data?[Buffer.from(JSON.stringify(data))]:[]),{
      method,url:path,headers:{host:'127.0.0.1:12345','content-type':'application/json',
        ...(token?{authorization:'Bearer '+token}:{}),...headers}
    });
    let code,payload;
    await dispatch(req,{writeHead(n){code=n},end(bytes){payload=JSON.parse(bytes)}});
    assert.equal(code,status,path);return payload;
  }
  const login=async user=>(await request('/api/dev/login',200,{method:'POST',data:{user}})).token;
  const token=await login('minh'),member=await login('jiwon');
  const patch={token,method:'PATCH',data:toggle(0,false)},headers={'idempotency-key':randomUUID()};
  await request(ACCESS_PATH,401);
  await request(ACCESS_PATH,401,{...patch,headers,token:tokens.read});
  await request(ACCESS_PATH,403,{...patch,headers,token:member});
  await request(ACCESS_PATH,400,patch);
  await request(ACCESS_PATH,403,{...patch,headers:{...headers,origin:'https://untrusted.invalid'}});
  assert.equal(logs().length,0);
  assert.equal((await request(ACCESS_PATH,200,{token})).enabled,true);
  const list=AUTOMATION_PREFIX+'/tickets';
  await request(list,200,{token:tokens.read});
  await request(ACCESS_PATH,200,{...patch,headers});
  await request(list,403,{token:tokens.read});
  await request(ACCESS_PATH,200,{...patch,data:toggle(1,true),headers:{'idempotency-key':randomUUID()}});
  await request(list,200,{token:tokens.read});
  await request('/api/auth/logout',200,{method:'POST',token});
  await request(ACCESS_PATH,401,{token});
});

test('overrides only subtract from the named credential and function',async t=>{
  const {manage,reopen,client}=fixture(t);
  const mixed={enabled:true,credentials:[
    {...config.credentials[0],scopes:['read','progress']},
    {...config.credentials[1],scopes:['read']},
    {...config.credentials[3],actor_id:'/private/synthetic-secret'},
    {...config.credentials[4],actor_id:config.credentials[0].sha256}
  ]};
  reopen(mixed);
  const items=automationInventory(mixed),auth=createFeedbackAutomationAuth(mixed);
  const scopesFor=async key=>[...(await restrictAutomation(client,items,auth(bearer(key)))).scopes];
  const first=await manage();
  assert.equal(first.items[3].account,'—');assert.equal(first.items[4].account,'—');
  assert.deepEqual(await scopesFor('read'),['read','progress']);
  await manage(toggle(0,false,'read'));
  assert.deepEqual(await scopesFor('read'),['progress']);
  assert.deepEqual(await scopesFor('progress'),['read']);
  await manage(toggle(1,true,'read'));
  assert.deepEqual(await scopesFor('read'),['read','progress']);
  await assert.rejects(manage(toggle(2,true,'progress')),{status:400});
});
