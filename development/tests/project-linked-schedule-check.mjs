import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {createExecutionPhases,executionPhaseRoute} from '../services/project-execution/phases.mjs';
import {createExecutionPlan} from '../services/project-execution/plan.mjs';
export async function checkLinkedSchedule({runtimePool,manager,member,P}){
 const c=await runtimePool.connect();
 try{
  await c.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
  const opts={transaction:fn=>fn(c)},svc=createExecutionPhases(runtimePool,opts),plan=createExecutionPlan(runtimePool,opts);
  const links=(await c.query('SELECT DISTINCT ON (phase_id) phase_id,linked_phase_id FROM dice_project_execution.phase_fee_versions WHERE project_id=$1 ORDER BY phase_id,revision DESC',[P])).rows;
  const {linked_phase_id:id,phase_id:child}=links.find(r=>r.linked_phase_id);
  const get=async key=>(await svc.list(manager,P)).items.find(x=>x.id===key);
  const edit=(row,start,finish)=>({expected_revision:row.revision,name:row.name,state:'active',forecast_start:start,forecast_finish:finish,reason:'Synthetic linked review'});
  const root=await svc.update(manager,P,id,edit(await get(id),'2026-12-01','2026-12-10'),op());
  const next=await svc.update(manager,P,child,edit(await get(child),'2026-12-11','2027-01-10'),op());
  const milestone=await plan.create(manager,P,{phase_id:id,kind:'milestone',name:'Finish gate',forecast_finish:'2026-12-10'},op());
  const dep=await plan.create(manager,P,{phase_id:child,kind:'milestone',name:'Handoff',forecast_finish:'2027-01-02',predecessor_ids:[milestone.id]},op());
  const change=edit(root,root.forecast_start,'2026-12-12');
  const preview=actor=>executionPhaseRoute(svc,{actor,method:'POST',url:new URL('http://fixture/api/projects/'+P+'/execution/phases/'+id+'/preview-shift'),body:async()=>change,operationId:op()});
  await assert.rejects(preview(member),{status:403});
  const first=await preview(manager);
  assert.equal(first.days,2);
  assert.equal(first.items.find(x=>x.id===child).start,'2026-12-13');
  assert.equal(first.items.find(x=>x.id===dep.id).finish,'2027-01-04');
  assert.equal(first.items.find(x=>x.id===milestone.id).finish,'2026-12-12');
  assert.deepEqual(await get(child),next);
  assert.deepEqual(await get(id),root);
  const revise=await svc.update(manager,P,child,edit(next,'2026-12-11','2027-01-11'),op());
  await assert.rejects(svc.update(manager,P,id,{...change,schedule_hash:first.hash},op()),{status:409});
  assert.deepEqual(await get(id),root);
  assert.deepEqual(await get(child),revise);
  const request={...change,schedule_hash:(await preview(manager)).hash},key=op();
  await assert.rejects(svc.update(member,P,id,request,key),{status:403});
  const saved=await svc.update(manager,P,id,request,key);
  assert.deepEqual(await svc.update(manager,P,id,request,key),saved);
  await assert.rejects(svc.update(manager,P,id,{...request,reason:'collision'},key),{status:409});
  const shifted=await get(child),nodes=(await plan.list(manager,P)).items;
  assert.equal(shifted.forecast_finish,'2027-01-13');
  assert.equal(shifted.revision,revise.revision+1);
  assert.equal(nodes.find(n=>n.id===dep.id).forecast_finish,'2027-01-04');
  assert.deepEqual(nodes.find(n=>n.id===dep.id).predecessor_ids,[milestone.id]);
  assert.equal(nodes.find(n=>n.id===milestone.id).revision,2);
  assert.equal((await c.query('SELECT revision FROM dice_project_execution.plan_events WHERE node_id=$1',[dep.id])).rows.length,2);
  console.log('PASS G04_LINKED_DB scoped manager preview, cancellation, stale rejection, linked dates, dependencies, audit, collision, replay, isolated rollback');
 }finally{await c.query('ROLLBACK');c.release()}
}
