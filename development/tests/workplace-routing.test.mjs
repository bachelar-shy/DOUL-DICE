import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, realpath, rm } from 'node:fs/promises';
import http from 'node:http';
import { join } from 'node:path';
import { Readable } from 'node:stream';
import { tmpdir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { createDice } from '../services/server.mjs';
import { loadDesktopUiRoutes } from '../services/desktop-ui-routes.mjs';
import { createWebUiRelease } from '../services/web-ui-cache.mjs';
import { parseWorkplaceTestConfig, workplaceIngress, workplaceTestSeed } from '../services/workplace-test.mjs';
import { initializeLeaveCheckpoint, openLeaveCheckpoint } from '../leave/src/checkpoint-store.mjs';
import { workplaceToday } from '../leave/src/domain.mjs';
import { contractPool } from './attendance-postgres-contract-pool.mjs';
import { seedAttendanceIdentity } from './attendance-postgres-scenario.mjs';

const legacyHost='legacy.example.invalid:10007';
const tailscale='tail.example.invalid:8444';
const lan='lan.example.invalid:8444';
const testConfig={checkpointPath:'/fixture/checkpoint.sqlite',hosts:[tailscale,lan],accounts:['qa-01','qa-03','qa-04'],reviewer:'qa-03',alternate:'qa-04'};
const attendance='/api/workplace/attendance';
const leave='/api/workplace/leave';
const password='AttendanceFixture-42!';
const auth=session=>({authorization:'Bearer '+session.token});
const proxy=(host=tailscale)=>({'x-forwarded-host':host,'x-forwarded-proto':'https',
  ...(host===legacyHost?{}:{'x-dice-workplace-proxy':'dice-8444'})});

function transport() {
  let handler;
  const original=http.createServer;
  http.createServer=callback=>{
    handler=callback;
    return Object.assign(new EventEmitter(),{
      address:()=>({port:18826}),
      listen(port,host,ready){assert.equal(port,18826);assert.equal(host,'127.0.0.1');ready();},
      close:done=>done(),
    });
  };
  return {
    restore(){http.createServer=original;},
    async request(path,{method='GET',headers={},body,remoteAddress='127.0.0.1',duplicate={}}={}){
      return new Promise((resolve,reject)=>{
        const req=Readable.from(body===undefined?[]:[Buffer.from(JSON.stringify(body))]);
        Object.assign(req,{url:path,method,socket:{remoteAddress},headers:{
          host:'127.0.0.1:18826',...(body===undefined?{}:{'content-type':'application/json'}),...headers,
        }});
        req.headersDistinct={...Object.fromEntries(Object.entries(req.headers).map(([name,value])=>[name,[value]])),...duplicate};
        const res={
          writeHead(status,responseHeaders){this.status=status;this.headers=responseHeaders;this.headersSent=true;},
          end(raw){
            const text=raw?.toString()??'';
            const type=this.headers?.['content-type']??this.headers?.['Content-Type'];
            resolve({status:this.status,text,data:type?.includes('application/json')?JSON.parse(text):null,headers:this.headers});
          },
        };
        Promise.resolve(handler(req,res)).catch(reject);
      });
    },
  };
}

test('IP ingress requires the explicit switch, loopback port, HTTPS proxy and a single forwarded host',()=>{
  assert.throws(()=>parseWorkplaceTestConfig());
  assert.throws(()=>parseWorkplaceTestConfig({...testConfig,hosts:['tail.example.invalid:443']}));
  const req={socket:{remoteAddress:'127.0.0.1'},headers:{host:'127.0.0.1:18826',...proxy()}};
  const options={attendanceOrigin:'https://'+legacyHost,testConfig:parseWorkplaceTestConfig(testConfig),port:18826};
  assert.deepEqual(workplaceIngress(req,options),{origin:'https://'+tailscale,test:true});
  assert.equal(workplaceIngress(req,{...options,testConfig:null}),null);
  assert.equal(workplaceIngress(req,{...options,port:18825}),null);
  assert.equal(workplaceIngress({...req,socket:{remoteAddress:'198.51.100.5'}},options),null);
  assert.equal(workplaceIngress({...req,headersDistinct:{'x-forwarded-host':[tailscale,lan]}},options),null);
  const main={...req,headers:{host:'127.0.0.1:18826',...proxy(legacyHost)}};
  assert.deepEqual(workplaceIngress(main,options),{origin:'https://'+legacyHost,test:false});
  const primary={...options,primaryTest:true};
  assert.deepEqual(workplaceIngress(main,primary),{origin:'https://'+legacyHost,test:false,primaryLeave:true});
  assert.deepEqual(workplaceIngress(main,{...primary,testConfig:null}),{origin:'https://'+legacyHost,test:false});
  assert.deepEqual(workplaceIngress(main,{...primary,port:18825}),{origin:'https://'+legacyHost,test:false});
  assert.equal(workplaceIngress({...main,headersDistinct:{'x-forwarded-host':[legacyHost,tailscale]}},primary),null);
  assert.equal(workplaceIngress({...main,socket:{remoteAddress:'198.51.100.5'}},primary),null);
});

for(const primaryWorkplaceTest of [false,true])test('actual server dispatcher scopes Leave and Attendance; primary test: '+primaryWorkplaceTest,async t=>{
  const temp=await mkdtemp(join(await realpath(tmpdir()),'dice-workplace-fixture-'));
  t.after(()=>rm(temp,{recursive:true,force:true}));
  const database=join(temp,'identity.sqlite');
  const checkpointPath=join(temp,'leave.sqlite');
  initializeLeaveCheckpoint(checkpointPath,{state:workplaceTestSeed(workplaceToday(),testConfig),source:{kind:'verified-seed-only',evidenceSha256:'a'.repeat(64),runtimeSha256:'b'.repeat(64)}});
  const checkpoint=openLeaveCheckpoint(checkpointPath);
  const status=checkpoint.status();
  checkpoint.setFrozen(false,status.revision,status.sha256);
  checkpoint.close();
  const db=new DatabaseSync(database);
  db.exec("CREATE TABLE dice_meta(key TEXT PRIMARY KEY,value TEXT NOT NULL); INSERT INTO dice_meta VALUES('mode','pilot'),('identity_only','1')");
  db.close();
  let queries=0;
  let seconds=600;
  const disabled=new Set();
  const f=contractPool(t,()=>{queries++;});
  await seedAttendanceIdentity(f.admin);
  const postgresCore={
    health:async()=>true,
    authorize:async id=>{if(disabled.has(id)) throw Object.assign(Error('Account disabled'),{status:403});},
    profile:async id=>({id,name:id}),
    domainAdmin:{sessionSeconds:async()=>seconds,me:async id=>({id,capabilities:[]})},
  };
  const listener=transport();
  let server;
  try {
    server=createDice({port:18826,database,mode:'pilot',uiVersion:'v024',postgresCore,postgresWebFixture:true,
      postgresPasswordIdentity:true,postgresDomainAdmin:true,attendancePool:f.pool,primaryWorkplaceTest,workplaceTestConfig:{...testConfig,checkpointPath},standardWebCache:'postgres-fixture',nativeTasks:{canManageProjects:async()=>false,ready:async()=>true},phase2:{ready:async()=>true,handle:async()=>null},
      attendancePilot:{enabled:true,publicOrigin:'https://'+legacyHost,accounts:['pg-member'],configurators:['pg-member']}});
  } finally {
    listener.restore();
  }
  t.after(()=>server.close());
  await server.start();
  await server.provisionBatch(['pg-member','qa-01','qa-03','qa-04'].map(id=>({id,name:id,password})));
  const get=(path,headers={},options={})=>listener.request(path,{headers,...options});
  const post=(path,host,body,headers={})=>listener.request(path,{method:'POST',
    headers:{...proxy(host),origin:'https://'+host,...headers},body});
  const login=async(id,host=tailscale)=>{
    const response=await post('/api/auth/login',host,{user:id,password});
    assert.equal(response.status,200,response.text);
    return response.data;
  };
  assert.match((await get('/',proxy())).text,/id="nav-leave-direct"/);
  const assets=createWebUiRelease(loadDesktopUiRoutes()).assets;
  const app=assets.find(asset=>asset.route==='/workplace/app.js');
  const pinnedIndex=assets.find(asset=>asset.route==='/workplace/index.html');
  for(const host of [tailscale,legacyHost]){
    const page=await get('/workplace/index.html?sha256='+pinnedIndex.sha256,proxy(host));
    assert.equal(page.status,200);
    assert.doesNotMatch(page.text,/href="\/workplace\/leave"/);
    assert.match(page.text,new RegExp('/workplace/app\\.js\\?sha256='+app.sha256));
  }
  assert.equal((await get('/workplace/worker.js',proxy(legacyHost))).headers['Service-Worker-Allowed'],'/workplace');
  assert.equal((await get('/',proxy(legacyHost))).text.includes('id="nav-leave-direct"'),primaryWorkplaceTest);
  for(const host of [tailscale,lan,legacyHost]){
    const page=await get('/workplace',proxy(host));
    assert.equal(page.status,200);
    assert.equal(page.text.includes('href="/workplace/leave"'),host!==legacyHost||primaryWorkplaceTest);
    assert.match(page.text,new RegExp('/workplace/app\\.js\\?sha256='+app.sha256));
    const member=await login('pg-member',host);
    const today=await get(attendance+'/today',{...proxy(host),...auth(member)});
    assert.equal(today.status,200,today.text);
    assert.equal(today.data.employee.id,'pg-member');
    assert.equal((await get('/api/me',{...proxy(host),...auth(member)})).data.workplace_attendance,true);
    const preview=await post(attendance+'/settings/preview',host,{
      kind:'location',target:'test-site',effectiveFrom:today.data.today,baseRevision:0,
      value:{name:'Test site',active:true},
    },{...auth(member),'x-attendance-account':'pg-member'});
    assert.equal(preview.status,200,preview.text);
    assert.equal((await post(attendance+'/punch',host,{},{
      ...auth(member),'x-attendance-account':'wrong-account'})).status,403);
  }
  assert.equal((await get('/workplace',{})).status,403);
  assert.equal((await get('/workplace',{...proxy(),'x-dice-workplace-proxy':undefined})).status,403);
  assert.equal((await get('/workplace',{...proxy(),origin:'https://'+lan})).status,403);
  assert.equal((await get('/workplace',{...proxy(),'x-forwarded-host':'lookalike.invalid'})).status,403);
  assert.equal((await get('/workplace/leave',proxy(legacyHost))).status,primaryWorkplaceTest?200:404);
  for(const host of [tailscale,lan,...(primaryWorkplaceTest?[legacyHost]:[])]){
    const shell=await get('/workplace/leave',proxy(host));
    assert.equal(shell.status,200);
    assert.match(shell.text,/href="\/workplace"/);
    assert.match(shell.text,/href="\/"/);
    for(const file of ['ui.mjs','i18n.mjs','style.css'])
      assert.equal((await get('/workplace/leave/'+file,proxy(host))).status,200);
    assert.equal((await get(leave+'/self',proxy(host))).status,401);
  }
  assert.equal((await get('/workplace/leave/unknown',proxy())).status,401);
  assert.equal((await get(leave+'/self',{...proxy(),cookie:'dice_session='+randomUUID()})).status,401);

  const [employee, reviewer, other, stranger]=await Promise.all(['qa-01','qa-03','qa-04','pg-member'].map(id=>login(id)));
  const beforeLeave=queries;
  const requestHost=primaryWorkplaceTest?legacyHost:tailscale;
  const self=async (session,host=tailscale)=>(await get(leave+'/self',{...proxy(host),...auth(session)})).data;
  const start=await self(employee,requestHost);
  assert.equal(start.balances.find(x=>x.type==='annual').availableMinutes,4800);
  assert.equal((await self(reviewer)).admin,true);
  assert.equal((await get(leave+'/self',{...proxy(requestHost),...auth(stranger)})).status,403);
  assert.equal((await get(leave+'/self',{...proxy(requestHost),...auth(employee)}, {remoteAddress:'198.51.100.5'})).status,404);
  const date=new Date(start.today+'T00:00:00Z');
  while([0,6].includes(date.getUTCDay()) || date.toISOString().slice(5,10)==='01-01')
    date.setUTCDate(date.getUTCDate()+1);
  const day=date.toISOString().slice(0,10);
  const input={type:'annual',selection:{from:day,to:day,unit:'am'}};
  const headers={...auth(employee),'x-dice-csrf':start.csrf,'idempotency-key':'draft-1'};
  assert.equal((await post(leave+'/draft',requestHost,input,{...headers,origin:undefined})).status,403);
  assert.equal((await post(leave+'/draft',requestHost,input,{...headers,origin:'http://127.0.0.1:18826'})).status,403);
  assert.equal((await post(leave+'/draft',requestHost,input,{...headers,origin:'https://'+lan})).status,403);
  assert.equal((await post(leave+'/draft',requestHost,input,{...headers,'x-dice-csrf':'wrong'})).status,403);
  assert.equal((await post(leave+'/draft',requestHost,{...input,padding:'x'.repeat(17_000)},headers)).status,413);
  const draft=await post(leave+'/draft',requestHost,input,headers);
  assert.equal(draft.status,200,draft.text);
  const submitted=await post(leave+'/submit',requestHost,{requestId:draft.data.result.id,version:draft.data.result.version},
    {...headers,'idempotency-key':'submit-1'});
  assert.equal(submitted.status,200,submitted.text);
  assert.equal((await self(employee)).balances.find(x=>x.type==='annual').reservedMinutes,240);
  const decision={requestId:draft.data.result.id,version:submitted.data.result.version};
  const reviewHeaders=async (session,key,host)=>({...auth(session),'x-dice-csrf':(await self(session,host)).csrf,'idempotency-key':key});
  assert.equal((await post(leave+'/approve',tailscale,decision,await reviewHeaders(other,'deny-1'))).status,403);
  assert.equal((await post(leave+'/approve',lan,decision,await reviewHeaders(reviewer,'bad-origin-token'))).status,403);
  const decisionHost=primaryWorkplaceTest?legacyHost:lan;
  const approved=await post(leave+'/approve',decisionHost,decision,await reviewHeaders(reviewer,'approve-1',decisionHost));
  assert.equal(approved.status,200,approved.text);
  assert.equal(approved.data.result.state,'approved');
  assert.equal((await self(employee)).balances.find(x=>x.type==='annual').availableMinutes,4560);
  disabled.add('qa-01');
  assert.equal((await get(leave+'/self',{...proxy(),...auth(employee)})).status,403);
  disabled.delete('qa-01');
  assert.equal((await post('/api/auth/logout',tailscale,{},auth(employee))).status,200);
  assert.equal((await get(leave+'/self',{...proxy(),...auth(employee)})).status,401);
  seconds=0;
  assert.equal((await get(leave+'/self',{...proxy(),...auth(reviewer)})).status,401);
  assert.equal(queries,beforeLeave,'Leave must not access Attendance storage');
});
