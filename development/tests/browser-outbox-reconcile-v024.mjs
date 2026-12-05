import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes,randomUUID} from 'node:crypto';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {setTimeout as delay} from 'node:timers/promises';
import {createDice} from '../services/server.mjs';
import {createPostgresMessages} from '../services/postgres-messages.mjs';

const {chromium}=createRequire(import.meta.url)(process.env.DICE_PLAYWRIGHT_PATH);
const dir=await mkdtemp(join(tmpdir(),'dice-outbox-reconcile-'));
const postgres=process.argv.includes('--postgres');
const docker=promisify(execFile);
const container='dice-outbox-reconcile-'+randomBytes(5).toString('hex');
let svc,browser,context,pool,containerStarted=false;

const rooms='/api/rooms/general';
const failures=[];

try{
 if(postgres){
  const pg=createRequire(import.meta.url)(process.env.DICE_PG_MODULE||'pg');
  const password=randomBytes(24).toString('hex');
  await docker('docker',['run','--rm','-d','--name',container,'--publish','127.0.0.1::5432','--memory','512m','--cpus','2',
   '--tmpfs','/var/lib/postgresql/data:rw,size=384m','-e','POSTGRES_PASSWORD','postgres:17-alpine'],{env:{...process.env,POSTGRES_PASSWORD:password},timeout:35000});
  containerStarted=true;
  const bind=(await docker('docker',['port',container,'5432/tcp'],{timeout:8000})).stdout.trim();
  assert.match(bind,/^127\.0\.0\.1:\d+$/);
  pool=new pg.Pool({host:'127.0.0.1',port:Number(bind.split(':')[1]),user:'postgres',password,database:'postgres',max:8,connectionTimeoutMillis:2000});
  pool.on('error',()=>{});
  let ready=false;
  for(let i=0;i<80&&!ready;i++){
   try{await pool.query('SELECT 1');ready=true}catch{await delay(200)}
  }
  assert.ok(ready,'isolated PostgreSQL became reachable');
  for(const file of ['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18']){
   await pool.query(await readFile(new URL('../infra/postgres/'+file+'.sql',import.meta.url),'utf8'));
  }
  await pool.query("INSERT INTO users VALUES('minh','Minh'),('jiwon','Jiwon'); INSERT INTO rooms(id,name) VALUES('general','General'); INSERT INTO members VALUES('general','minh'),('general','jiwon')");
 }
 svc=createDice({database:join(dir,'fixture.sqlite'),...(pool&&{postgresCore:createPostgresMessages(pool),postgresWebFixture:true})});
 const base=await svc.start();
 async function request(path,access,data,status=200){
  const res=await fetch(base+path,{method:data===undefined?'GET':'POST',headers:{
   ...(access?{Authorization:'Bearer '+access}:{}),
   ...(data===undefined?{}:{'Content-Type':'application/json'})
  },body:data===undefined?undefined:JSON.stringify(data)});
  assert.equal(res.status,status,path);return res.json();
 }
 const me=(await request('/api/dev/login',null,{user:'minh'})).token;
 const peer=(await request('/api/dev/login',null,{user:'jiwon'})).token;
 const peerEpoch=(await request('/api/rooms',peer)).rooms.find(r=>r.id==='general').membership_epoch;
 const root=(await request(rooms+'/messages',peer,{client_id:randomUUID(),membership_epoch:peerEpoch,text:'Synthetic thread root for outbox reconciliation'},201)).message;
 browser=await chromium.launch({headless:true,executablePath:process.env.DICE_CHROME_PATH});
 context=await browser.newContext({locale:'en-US',viewport:{width:1440,height:900}});
 async function signIn(page,user='minh'){
  page.setDefaultTimeout(8000);
  await page.goto(base);
  await page.locator('[data-user='+user+']').click();
  await page.waitForFunction(()=>room==='general'&&!entryPending);
 }
 async function verify(kind){
  const sender=await context.newPage();
  const receiver=await context.newPage();
  const pageErrors=[];
  for(const p of [sender,receiver])p.on('pageerror',e=>pageErrors.push(e.message));
  try{
   const target=kind==='message'?rooms+'/messages':rooms+'/messages/'+root.id+'/thread';
   let intercepted=0;
   await sender.route(base+target,route=>{
    if(route.request().method()!=='POST')return route.continue();
    intercepted++;
    return route.abort('internetdisconnected');
   });
   await signIn(sender);
   if(kind==='thread'){
    await sender.waitForFunction(id=>availableItem(id),root.id);
    await sender.evaluate(id=>openThread(id),root.id);
   }
   const input=sender.locator(kind==='message'?'#text':'#thread-text');
   await input.fill('Synthetic pending '+kind+' delivered by the other tab');
   await sender.locator(kind==='message'?'#send':'#thread-send').click();
   const key=await sender.waitForFunction(({kind,root})=>{
    const pending=kind==='message'?queued.general:threadPending.get(root);
    return !(kind==='message'?sending:threadSending)&&pending?.membership_epoch&&pending.client_id;
   },{kind,root:root.id}).then(handle=>handle.jsonValue());
   assert.ok(intercepted>0,'sender POST was interrupted');
   assert.equal(await input.evaluate(el=>el.readOnly),true);
   assert.ok((await sender.evaluate(()=>queueOp('load'))).some(row=>row.operation===key));
   // The server permits a coincident operation ID for a different sender.
   // Their history event must not confirm the current account's operation.
   const peerText='Synthetic same key from a different account';
   await request(target,peer,{client_id:key,membership_epoch:peerEpoch,text:peerText},201);
   await sender.getByText(peerText,{exact:true}).waitFor({state:'visible'});
   assert.equal(await input.evaluate(el=>el.readOnly),true);
   assert.ok((await sender.evaluate(()=>queueOp('load'))).some(row=>row.operation===key));
   // A different tab uses the same account and durable IndexedDB queue.
   await signIn(receiver);
   await receiver.waitForFunction(async id=>!(await queueOp('inspect')).some(x=>x.operation===id),key);
   const packet=await request(target,me);
   const accepted=(packet.messages??packet.replies).filter(x=>x.client_id===key&&x.sender_id==='minh');
   assert.equal(accepted.length,1);
   assert.equal(accepted[0].sender_id,'minh');
   // The sender receives the authoritative cursor/history update without another click.
   await sender.waitForFunction(selector=>{
    const el=document.querySelector(selector);
    return !el.readOnly&&el.value==='';
   },kind==='message'?'#text':'#thread-text',{timeout:9000});
   assert.deepEqual(pageErrors,[]);
   console.log(JSON.stringify({case:kind,backend:postgres?'postgres':'sqlite',status:'pass',sameAccountAcrossTabs:true,otherSenderIgnored:true,acceptedExactlyOnce:true,stalePendingCleared:true}));
  }finally{await sender.close();await receiver.close()}
 }
 for(const kind of ['message','thread']){
  try{await verify(kind)}
  catch(e){failures.push(kind);console.error(JSON.stringify({case:kind,status:'fail',reason:e.message}))}
 }
 assert.deepEqual(failures,[]);
}finally{
 if(context)await context.close();
 if(browser)await browser.close();
 try{await svc?.close();await pool?.end()}
 finally{
  try{if(containerStarted)await docker('docker',['stop','-t','3',container],{timeout:15000})}
  finally{await rm(dir,{recursive:true,force:true})}
 }
}
