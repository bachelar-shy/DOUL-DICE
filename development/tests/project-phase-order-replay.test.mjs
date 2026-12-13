import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createExecutionPhases,executionPhaseRoute} from '../services/project-execution/phases.mjs';
import {budgetFixture,steps} from './project-budget-replay-fixture.mjs';

// Exercise the production route and service. This strict adapter supplies rows,
// never executes SQL, and rejects any date or budget mutation.
test('G06 service reads each new order and rejects stale, duplicate, member and changed retries',async()=>{
 const {phases,project}=budgetFixture(),original=structuredClone(phases);
 const versions=[],invalidations=[];
 const client=orderClient({project,phases,versions,invalidations});
 const url=new URL('http://127.0.0.1/api/projects/'+project.id+'/execution/phases/order');
 const invoke=(body,operationId=randomUUID(),actor='manager')=>executionPhaseRoute(
  createExecutionPhases({connect(){throw Error('No connections')}},{transaction:fn=>fn(client)}),
  {actor,url,method:body?'POST':'GET',body:async()=>body,operationId});
 assert.deepEqual((await invoke()).phase_ids,phases.map(x=>x.id));
 for(const [i,[reason,,,order]] of steps.entries()){
  const payload={reason,phase_ids:order.map(j=>phases[j].id),expected_revision:i},key=randomUUID();
  await assert.rejects(invoke(payload,key,'member'),{status:403});
  await assert.rejects(invoke({...payload,phase_ids:Array(4).fill(phases[0].id)}),{status:400});
  await assert.rejects(invoke({...payload,phase_ids:payload.phase_ids.slice(1)}),{status:409});
  await assert.rejects(invoke({...payload,budget_minor:'1'}),{status:400});
  const saved=await invoke(payload,key);
  assert.deepEqual(saved,{revision:i+1,phase_ids:payload.phase_ids,can_write:true});
  assert.deepEqual(await invoke(payload,key),saved);
  await assert.rejects(invoke({...payload,reason:'changed'},key),{status:409});
  await assert.rejects(invoke(payload),{status:409});
  assert.deepEqual(await invoke(),saved);
  assert.equal((await invoke(null,undefined,'member')).can_write,false);
  assert.deepEqual(phases,original);assert.equal(versions.length,i+1);
  console.log('G06 GET after POST and exact retry',reason,saved.revision,saved.phase_ids.map(x=>x.slice(-3)));
 }
 assert.equal(invalidations.length,10);
});

function orderClient({project,phases,versions,invalidations}){
 return {async query(sql,args=[]){
  const [a,b,c,d,e,f,g]=args;
  if(sql.startsWith('SELECT p.id FROM dice_tasks.projects'))return {rows:[{id:a}]};
  if(sql.startsWith('SELECT u.id,u.name,e.role'))return {rows:[{id:a,name:'Fixture',role:'employee'}]};
  if(sql.startsWith('SELECT p.id,p.code,p.name'))return {rows:[{...project,role:b}]};
  if(sql.startsWith('SELECT to_regclass'))return {rows:[{present:true,ready:!sql.includes('setup_receipts')}]};
  if(sql.startsWith('SELECT version FROM'))return {rows:Array.from({length:8},(_,i)=>({version:i+1}))};
  if(sql.startsWith('SELECT id FROM dice_project_execution.phases'))return {rows:phases.map(({id})=>({id}))};
  if(sql.startsWith('SELECT revision,phase_ids'))return {rows:structuredClone(versions.slice(-1))};
  if(sql.startsWith('SELECT project_id,revision,phase_ids'))return {rows:versions.filter(v=>v.actor_id===a&&v.operation_id===b)};
  if(sql.startsWith('INSERT INTO dice_project_execution.phase_order_versions(')){
   versions.push({project_id:a,revision:b,phase_ids:[...c],reason:d,actor_id:e,operation_id:f,request_hash:g});
   return {rows:[]};
  }
  if(sql.startsWith('SELECT m.user_id FROM'))return {rows:[{user_id:'manager'},{user_id:'member'}]};
  if(sql.startsWith('INSERT INTO public.dice_core_stream(')){invalidations.push(a);return {rows:[]}}
  throw Error('Unexpected SQL '+sql);
 }};
}

// Exercise withPgTransaction itself. Each connection gets an isolated snapshot.
// Simulate database error codes explicitly. This adapter does not model PG locks.
function transactionalOrders(){
 const {phases,project}=budgetFixture();
 const state={versions:[],invalidations:[],events:[],fail:null,collision:null};
 const pool={async connect(){
  let local,client;
  return {async query(sql,args){
   if(sql==='BEGIN ISOLATION LEVEL SERIALIZABLE'){
    local=structuredClone({versions:state.versions,invalidations:state.invalidations});
    client=orderClient({phases,project,...local});
    state.events.push('begin');return;
   }
   if(sql==='ROLLBACK'){state.events.push('rollback');local=null;return}
   if(sql==='COMMIT'){
    if(local.versions.length>state.versions.length){
     state.versions=local.versions;state.invalidations=local.invalidations;
    }
    state.events.push('commit');local=null;return;
   }
   if(sql.startsWith('INSERT INTO public.dice_core_stream')&&state.fail){
    const code=state.fail;state.fail=null;
    await client.query(sql,args);
    throw Object.assign(Error('Injected stream failure'),{code});
   }
   if(sql.startsWith('INSERT INTO dice_project_execution.phase_order_versions')&&state.collision){
    const constraint=state.collision;state.collision=null;
    // A competing transaction has just committed revision 1 outside our snapshot.
    const winner=orderClient({project,phases,versions:state.versions,invalidations:state.invalidations});
    const copy=[...args];
    if(constraint==='phase_order_versions_pkey'){copy[2]=phases.map(p=>p.id).reverse();copy[5]=randomUUID()}
    await winner.query(sql,copy);
    throw Object.assign(Error('Simulated duplicate key'),{code:'23505',constraint});
   }
   return client.query(sql,args)
  },release(discard){assert.equal(discard,false);assert.equal(local,null);state.events.push('release')}};
 }};
 const payload={expected_revision:0,phase_ids:[1,0,2,3].map(i=>phases[i].id),reason:'Order QA'};
 const read=()=>createExecutionPhases(pool).order('manager',project.id);
 const save=(body=payload,key=randomUUID())=>createExecutionPhases(pool).reorder('manager',project.id,body,key);
 return {state,read,save,payload}
}
test('G06 rollback discards staged version and stream, retry persists through fresh service',async()=>{
 const {state,read,save,payload}=transactionalOrders(),initial=await read(),key=randomUUID();
 state.fail='P0001';
 await assert.rejects(save(payload,key),{code:'P0001'});
 assert.deepEqual(state.events.slice(-3),['begin','rollback','release']);
 assert.deepEqual(state.invalidations,[]);assert.deepEqual(await read(),initial);
 state.fail='40001';
 const saved=await save(payload,key);
 assert.deepEqual(state.events.slice(-6),['begin','rollback','release','begin','commit','release']);
 assert.deepEqual(await read(),saved);assert.deepEqual(await save(payload,key),saved);
 assert.equal(state.versions.length,1);assert.deepEqual(state.invalidations,['manager','member']);
 await assert.rejects(save(),{status:409});assert.deepEqual(await read(),saved);
});
test('G06 competing order revision maps to 409, simultaneous identical operation reads winner once',async()=>{
 for(const constraint of ['phase_order_versions_pkey','phase_order_versions_actor_id_operation_id_key']){
  const {state,read,save,payload}=transactionalOrders();
  state.collision=constraint;
  if(constraint.endsWith('_pkey'))await assert.rejects(save(),{status:409});
  else assert.deepEqual(await save(),await read());
  assert.equal((await read()).revision,1);assert.equal(state.versions.length,1);
  assert.equal(state.events.filter(x=>x==='rollback').length>=1,true);
  assert.deepEqual(state.invalidations,[]);
  assert.equal((await read()).phase_ids[0]===payload.phase_ids[0],!constraint.endsWith('_pkey'));
 }
});
