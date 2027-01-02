// Focused variant of postgres-calendar-v1.mjs. Existing CI image only.
// No external database URL, published service, real accounts or invitations.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {randomBytes,randomUUID} from 'node:crypto';
import {readFile,stat,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {Pool} from 'pg';
import {createPostgresCalendar} from '../services/calendar/postgres-calendar.mjs';
import {calendarRoute} from '../services/calendar/routes.mjs';
import {withModuleBrowser} from './browser-calendar-fixture.mjs';
import {owner,viewer,start,repeat,zone,edits,rule,keys,windowDates,change,validateTrace} from './calendar-editor-replay.mjs';

const initial=['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18',
 'meetings-schema-v1','tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','tasks-description-v1','calendar-schema-v1'];
const grants=['calendar-runtime-grants','calendar-recurrence-v1'];
const features=['calendar-resources-reminders-v1','calendar-recurrence-rule-updates-v1','calendar-resource-admin-v1',
 'calendar-preferences-transfer-v1','calendar-approval-occurrence-v1','calendar-event-checkin-v1'];
const schemas=new Map();
for(const file of [...initial,...grants,...features]){
 const sql=await readFile(new URL('../infra/postgres/'+file+'.sql',import.meta.url),'utf8');
 assert.ok(sql.trim());schemas.set(file,sql);
}
const projection=validateTrace();
if(process.argv[2]==='--check-inputs'){
 console.log(JSON.stringify({schemas:[...schemas.keys()],projection,scope:'inputs only, no database or browser'}));
}else{
 assert.equal(process.argv[2],'--disposable-ci');
 const socket=process.argv[3];
 assert.ok(isAbsolute(socket)&&socket.endsWith('/.colima/doul-ci/docker.sock')&&(await stat(socket)).isSocket());
 await disposable(socket);
}

async function disposable(socket){
 const run=promisify(execFile),image='postgres:17-alpine',database='dice_calendar_fixture';
 const home=await mkdtemp(join(tmpdir(),'dice-calendar-ci-'));
 const password=randomBytes(24).toString('hex'),rolePassword=randomBytes(24).toString('hex');
 const name='dice-cal-lookup-'+randomBytes(10).toString('hex');
 const docker=async(args,extra={})=>(await run('docker',['--host','unix://'+socket,...args],{
  env:{HOME:home,PATH:process.env.PATH,...extra},timeout:25000})).stdout.trim();
 let pool,runtime,service,container;
 async function cleanup(){
  if(container){
   const id=container;
   await docker(['rm','--force','--volumes',id]);container=null;
   console.log(JSON.stringify({removed:name}));
  }
 }
 const stop=()=>{void cleanup().finally(()=>process.exit(1))};
 process.once('SIGTERM',stop);process.once('SIGINT',stop);
 try{
  const digest=await docker(['image','inspect',image,'--format','{{.Id}}']);
  assert.match(digest,/^sha256:[a-f0-9]{64}$/);
  console.log(JSON.stringify({image,digest,name}));
  container=await docker(['run','--pull=never','--rm','--detach','--name',name,'--publish','127.0.0.1::5432',
   '--memory','384m','--cpus','1','--tmpfs','/var/lib/postgresql/data:rw,size=256m',
   '-e','POSTGRES_PASSWORD','-e','POSTGRES_DB='+database,digest],{POSTGRES_PASSWORD:password});
  assert.match(container,/^[0-9a-f]{64}$/);
  const port=await docker(['port',container,'5432/tcp']);
  assert.match(port,/^127\.0\.0\.1:\d+$/);
  const config={host:'127.0.0.1',port:Number(port.split(':')[1]),database,max:4,ssl:false,connectionTimeoutMillis:2000};
  pool=new Pool({...config,user:'postgres',password});
  for(let i=0;;i++){
   try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,250))}
  }
  assert.equal((await pool.query('SELECT current_database() db')).rows[0].db,database);
  for(const f of initial)await pool.query(schemas.get(f));
  for(const actor of [owner,viewer]){
   await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[actor]);
   await pool.query("INSERT INTO public.employee_profiles(user_id,role) VALUES($1,'member')",[actor]);
  }
  await pool.query("CREATE ROLE dice_calendar_runtime LOGIN PASSWORD '"+rolePassword+"'");
  for(const f of grants)await pool.query(schemas.get(f));
  await pool.query('CREATE EXTENSION btree_gist');
  for(const f of features)await pool.query(schemas.get(f));
  async function reopen(){
   if(runtime)await runtime.end();
   runtime=new Pool({...config,user:'dice_calendar_runtime',password:rolePassword});
   service=createPostgresCalendar(runtime);
   assert.equal(await service.ready(),true);
   return service
  }
  await reopen();
  await focused(service,reopen,pool);
 }finally{
  await Promise.allSettled([runtime?.end(),pool?.end()]);
  try{await cleanup()}finally{
   process.off('SIGTERM',stop);process.off('SIGINT',stop);
   await rm(home,{recursive:true,force:true});
  }
 }
}

async function focused(s,reopen,pool){
 const cal=await s.createCalendar(owner,{name:'QA calendar',zone},randomUUID());
 await s.setViewPreferences(owner,{zone,defaultView:'day',expectedRevision:0},randomUUID());
 const event=await s.createEvent(owner,cal.id,{title:'Canonical timed fixture',time:start,location:'Room A',description:'Synthetic fixture'},randomUUID());
 const series=await s.createEvent(owner,cal.id,{title:'Canonical repeat fixture',time:repeat,repeatRule:rule},randomUUID());
 await s.setGrant(owner,cal.id,viewer,{permission:'detail',expectedRevision:0},randomUUID());
 assert.equal((await s.getEvent(viewer,event.id)).canEdit,false);
 const original=await s.recurrence.get(owner,series.id);
 assert.equal(original.revision,1);assert.deepEqual(original.anchorTime,repeat);
 const read=async()=>s.getEvent(owner,event.id);
 const history=async()=> (await pool.query('SELECT snapshot FROM dice_calendar.event_versions WHERE event_id=$1 ORDER BY revision',[event.id])).rows.map(r=>r.snapshot);
 const patch=(actor,revision,fields)=>change(s,actor,event.id,'PATCH',{expectedRevision:revision,patch:fields});
 for(const [i,fields] of edits.entries()){
  await patch(owner,i+1,fields);s=await reopen();
  const saved=await read();assert.equal(saved.revision,i+2);
  assert.equal(saved.id,event.id);assert.equal(saved.title,fields.title);assert.deepEqual(saved.time,fields.time);
  console.log(JSON.stringify({stage:'new pool and service',revision:saved.revision,time:saved.time}));
 }
 const final=await read();
 const commandCounts=async()=> (await pool.query(`
  SELECT
   (SELECT count(*)::int FROM dice_calendar.command_receipts WHERE actor_id IN ($1,$2)) AS receipts,
   (SELECT count(*)::int FROM dice_calendar.activity WHERE event_id IN ($3,$4)) AS activity,
   (SELECT count(*)::int FROM dice_calendar.recurrence_history WHERE event_id=$4) AS recurrence
 `,[owner,viewer,event.id,series.id])).rows[0];
 const beforeRejections=await commandCounts();
 await assert.rejects(patch(owner,2,{title:'stale'}),{status:409});
 await assert.rejects(patch(viewer,3,{title:'denied'}),{status:403});
 const base={expectedEventRevision:series.revision,expectedSeriesRevision:original.revision,expectedRevision:0,state:'cancelled'};
 const exception=(actor,k,overrides={})=>change(s,actor,series.id,'POST',{...base,...overrides},k);
 await assert.rejects(exception(viewer,keys[0]),{status:403});
 await assert.rejects(exception(owner,keys[0],{expectedEventRevision:2}),{status:409});
 await assert.rejects(exception(owner,keys[0],{expectedSeriesRevision:2}),{status:409});
 assert.deepEqual(await commandCounts(),beforeRejections);
 await exception(owner,keys[0]);
 const afterCancel=await commandCounts();
 await assert.rejects(exception(owner,keys[0],{state:'original'}),{status:409});
 assert.deepEqual(await commandCounts(),afterCancel);
 const moved={...repeat,startsAt:'2026-12-22T01:00:31.789Z',endsAt:'2026-12-22T02:00:48.321Z'};
 await exception(owner,keys[1],{state:'moved',time:moved});
 s=await reopen();
 assert.deepEqual(await read(),final);
 assert.deepEqual((await history()).map(v=>[v.revision,v.time]),[[1,start],[2,start],[3,edits[1].time]]);
 const current=await s.recurrence.get(owner,series.id);
 assert.deepEqual({...current,exceptions:[]},original);
 assert.deepEqual(current.exceptions,[
  {occurrenceKey:keys[0],state:'cancelled',time:null,revision:1},
  {occurrenceKey:keys[1],state:'moved',time:moved,revision:1}
 ]);
 assert.deepEqual((await s.getEvent(owner,series.id)).time,repeat);
 const rows=(await s.listEvents(owner,windowDates)).events.filter(e=>e.id===series.id).sort((a,b)=>a.occurrenceKey.localeCompare(b.occurrenceKey));
 assert.deepEqual(rows.map(e=>[e.occurrenceKey,e.time,e.exceptionRevision]),[
  [keys[1],moved,1],[keys[2],projection[2].time,0],[keys[3],projection[3].time,0]
 ]);
 assert.equal((await pool.query('SELECT count(*)::int AS n FROM dice_calendar.recurrence_history WHERE event_id=$1',[series.id])).rows[0].n,3);
 console.log(JSON.stringify({stage:'PG service pass',conflicts:4,denied:2,rejectedCommandCountsUnchanged:true,versions:3,seriesRevision:current.revision,exceptions:current.exceptions}));
 // Distinguish discarding an unsaved editor draft from cancelling an occurrence.
 const writes=[];
 const route=async req=>{
  if(req.method!=='GET'){writes.push(req.method);throw Error('Unexpected UI write')}
  return calendarRoute(s,req)
 };
 await withModuleBrowser({actor:owner,route},async(page,baseUrl)=>{
  await page.goto(baseUrl+'/?reference&actor='+owner+'&locale=en&fixture-now=2026-12-08T02:00:00Z');
  const editor=page.locator('.dc-event-editor[open]');
  async function open(){
   await page.locator('.dc-grid').getByRole('button',{name:/Metadata saved fixture/}).click();
   await page.locator('.dc-event-detail[open]').getByRole('button',{name:'Edit',exact:true}).click();
   await editor.waitFor();
   assert.deepEqual(await editor.locator('input[type=time]').evaluateAll(a=>a.map(e=>e.value)),['11:15','12:00']);
   assert.equal(await editor.getByLabel('Title',{exact:true}).inputValue(),final.title);
  }
  const cancel=async()=>{await editor.getByRole('button',{name:'Cancel',exact:true}).click();await editor.waitFor({state:'detached'})};
  await open();await editor.getByLabel('Title',{exact:true}).fill('discarded');
  await editor.getByLabel('Start time',{exact:true}).fill('11:30');await cancel();
  await page.goto('about:blank');s=await reopen();
  await page.goto(baseUrl+'/?reference&actor='+owner+'&locale=en&fixture-now=2026-12-08T02:00:00Z');
  await open();await cancel();
 });
 assert.deepEqual(writes,[]);assert.deepEqual(await read(),final);assert.equal((await history()).length,3);
 console.log(JSON.stringify({stage:'PG browser cancel pass',writes,revision:final.revision,time:final.time}));
}
