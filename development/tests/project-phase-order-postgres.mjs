// Coordinator only, based on postgres-project-execution-v1. No database URL accepted.
// Default mode reads the schema inputs only. Run --disposable only after host review.
import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {randomBytes,randomUUID,createHash} from 'node:crypto';
import {readFile,stat} from 'node:fs/promises';
import {promisify} from 'node:util';
import {createRequire} from 'node:module';
import {createProjectRegistry} from '../services/projects/registry.mjs';
import {createExecutionPhases} from '../services/project-execution/phases.mjs';
import {withPgTransaction} from '../services/postgres-workspace.mjs';
import {budgetFixture} from './project-budget-replay-fixture.mjs';

const sql=key=>readFile(new URL('../infra/postgres/'+key+'.sql',import.meta.url),'utf8');
const prerequisites=['compatibility-schema-v15','core-schema-v16','workspace-schema-v17','stream-notify-v18','meetings-schema-v1',
 'tasks-schema-v1','tasks-schema-v2','tasks-schema-v3','tasks-schema-v4','tasks-description-v1'];
const scripts=new Map();
for(const key of [...prerequisites,'tasks-runtime-grants','project-execution-schema-v1','project-execution-workflow-v1'])scripts.set(key,await sql(key));
// Use only the phase-order DDL and its grants. The workflow also alters unrelated work records.
const workflow=scripts.get('project-execution-workflow-v1');
const ddl=workflow.match(/CREATE TABLE dice_project_execution\.phase_order_versions\([\s\S]*?EXECUTE FUNCTION dice_project_execution\.immutable_event\(\);/)?.[0];
const grants=workflow.match(/REVOKE ALL ON dice_project_execution\.phase_order_versions FROM PUBLIC;\s*GRANT SELECT,INSERT ON dice_project_execution\.phase_order_versions TO dice_runtime;/)?.[0];
assert.ok(ddl&&grants&&!ddl.includes('ALTER TABLE')&&ddl.includes('UNIQUE(actor_id,operation_id)'));
console.log('Order schema fragment SHA256',createHash('sha256').update(ddl+grants).digest('hex'));
assert.ok(process.argv.length<=3&&[undefined,'--check','--disposable'].includes(process.argv[2]));
if(process.argv[2]==='--disposable')await disposable();
else console.log('PASS read-only preflight. No container, database or network access.');

async function disposable(){
 const {Pool}=createRequire(import.meta.url)('pg');
 const socket=['/var/run/docker.sock',process.env.HOME+'/.docker/run/docker.sock'];
 const path=(await Promise.all(socket.map(async f=>(await stat(f).catch(()=>null))?.isSocket()?f:null))).find(Boolean);
 assert.ok(path,'Local Docker socket required');
 const env={PATH:process.env.PATH,HOME:process.env.HOME};
 const docker=(args,extra={})=>promisify(execFile)('docker',['--host','unix://'+path,...args],{env:{...env,...extra},timeout:35000});
 const name='dice-phase-order-qa-'+randomBytes(8).toString('hex');
 const secret=()=>randomBytes(24).toString('hex'),password=secret(),runtimePassword=secret();
 let pool,runtime,started=false;
 console.log('Disposable fixture',name);
 try{
  await docker(['run','--pull=never','--rm','-d','--name',name,'--publish','127.0.0.1::5432','--memory','384m','--cpus','1',
   '--tmpfs','/var/lib/postgresql/data:rw,size=256m','-e','POSTGRES_PASSWORD','-e','POSTGRES_DB=dice_order_fixture','postgres:17-alpine'],{POSTGRES_PASSWORD:password});
  started=true;
  const port=(await docker(['port',name,'5432/tcp'])).stdout.trim();
  assert.match(port,/^127\.0\.0\.1:\d+$/);
  const config={host:'127.0.0.1',port:Number(port.split(':')[1]),database:'dice_order_fixture',ssl:false,connectionTimeoutMillis:2500,statement_timeout:9000,max:5};
  pool=new Pool({...config,user:'postgres',password});
  for(let i=0;;i++){try{await pool.query('SELECT 1');break}catch(e){if(i>=60)throw e;await new Promise(r=>setTimeout(r,250))}}
  for(const key of prerequisites)await pool.query(scripts.get(key));
  await pool.query("CREATE ROLE dice_runtime LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS PASSWORD '"+runtimePassword+"'");
  await pool.query(scripts.get('tasks-runtime-grants'));
  await pool.query('GRANT USAGE ON SCHEMA public TO dice_runtime; GRANT SELECT ON public.users,public.employee_profiles,public.dice_core_stream TO dice_runtime; GRANT UPDATE(enabled) ON public.employee_profiles TO dice_runtime; GRANT INSERT,UPDATE ON public.dice_core_stream TO dice_runtime');
  await pool.query(scripts.get('project-execution-schema-v1'));
  await pool.query(ddl+'\n'+grants);
  const actor='fixture-manager',member='fixture-member',creator='fixture-creator';
  for(const id of [creator,actor,member]){
   await pool.query('INSERT INTO public.users(id,name) VALUES($1,$1)',[id]);
   await pool.query('INSERT INTO public.employee_profiles(user_id,role) VALUES($1,$2)',[id,id===creator?'super_admin':'member']);
  }
  const registry=createProjectRegistry(pool);
  const {project_id:id,revision}=await registry.createProject(creator,{code:'G06',name:'Synthetic order',members:[actor,member]});
  await registry.setProjectMemberRole(creator,{project_id:id,user_id:actor,expected_revision:revision,role:'manager',reason:'fixture'});
  const connect=()=>new Pool({...config,user:'dice_runtime',password:runtimePassword});
  runtime=connect();
  const svc=createExecutionPhases(runtime);
  for(const {name,forecast_start,forecast_finish} of budgetFixture().phases)await svc.create(actor,id,{name,forecast_start,forecast_finish},randomUUID());
  const initial=await svc.order(actor,id);
  const [a,b,c,d]=initial.phase_ids;
  assert.equal(initial.revision,0);assert.equal(initial.phase_ids.length,4);
  const changes=[[a,b,d,c],[a,d,b,c]].map(phase_ids=>({expected_revision:0,reason:'synthetic race',phase_ids}));
  const keys=[randomUUID(),randomUUID()];
  const race=await Promise.allSettled(changes.map((body,i)=>svc.reorder(actor,id,body,keys[i])));
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  const winner=race.findIndex(r=>r.status==='fulfilled'),saved=race[winner].value;
  assert.equal(race[1-winner].reason.status,409);assert.equal(saved.revision,1);
  assert.deepEqual(saved.phase_ids,changes[winner].phase_ids);
  await runtime.end();runtime=connect();
  const reopened=createExecutionPhases(runtime);
  assert.deepEqual(await reopened.order(actor,id),saved);
  assert.deepEqual(await reopened.reorder(actor,id,changes[winner],keys[winner]),saved);
  await assert.rejects(reopened.reorder(actor,id,changes[winner],randomUUID()),{status:409});
  await assert.rejects(reopened.reorder(member,id,changes[winner],randomUUID()),{status:403});
  console.log('PASS independent pool readback, conflict, replay and permission');
  const snapshot=async()=>Promise.all(['SELECT * FROM dice_project_execution.phase_order_versions ORDER BY revision',
   'SELECT * FROM dice_project_execution.phases ORDER BY id','SELECT user_id,revision FROM public.dice_core_stream ORDER BY user_id'].map(async q=>(await pool.query(q)).rows));
  const before=await snapshot();assert.equal(before[0].length,1);
  const restore={phase_ids:[a,b,c,d],reason:'rollback fixture',expected_revision:1},key=randomUUID();
  const abort=createExecutionPhases(runtime,{transaction:fn=>withPgTransaction(runtime,async client=>{
   const pending=await fn(client);assert.equal(pending.revision,2);
   assert.equal((await client.query('SELECT count(*)::int n FROM dice_project_execution.phase_order_versions')).rows[0].n,2);
   throw Error('Injected before commit');
  },{isolation:'SERIALIZABLE'})});
  await assert.rejects(abort.reorder(actor,id,restore,key),/Injected before commit/);
  assert.deepEqual(await snapshot(),before);assert.deepEqual(await reopened.order(actor,id),saved);
  const retry=await Promise.all([1,2].map(()=>reopened.reorder(actor,id,restore,key)));
  assert.deepEqual(retry[0],retry[1]);assert.equal(retry[0].revision,2);
  assert.deepEqual(await reopened.order(actor,id),retry[0]);
  const after=await snapshot();assert.equal(after[0].length,2);assert.deepEqual(before[1],after[1]);
  console.log('PASS rollback of order and stream, concurrent identical retry, unchanged phase records');
 }finally{
  try{await Promise.all([runtime?.end(),pool?.end()])}
  finally{if(started){await docker(['stop','--time','3',name]);console.log('Stopped',name)}}
 }
}
