import {strict as assert} from 'node:assert';
import {readFile} from 'node:fs/promises';
import {randomUUID as op} from 'node:crypto';
import {createMasterData,projectMasterRoute} from '../services/project-execution/master-data.mjs';
export async function checkHourlyInvoice({pool,manager,member,outsider,P,phase,second,pair,leadItem,teamItem}){
 // Intake is tested later against populated project fixtures. Stage its schema
 // only in this transaction, then roll back both fixtures and schema.
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  for(const name of ['project-intake-v1','project-work-activity-v1','project-work-classification-v2']){
   const sql=await readFile(new URL('../infra/postgres/'+name+'.sql',import.meta.url),'utf8');
   await c.query(sql.replace(/^BEGIN;/m,'').replace(/COMMIT;\s*$/,''))
  }
  await c.query("INSERT INTO dice_project_execution.project_intake_versions(project_id,revision,billable,creation_method,reason,actor_id,operation_id,request_hash) VALUES($1,1,true,'existing','Test',$2,$3,$4)",[P,manager,op(),'0'.repeat(64)]);
  async function work(person,day,minutes,state='approved',activity=null,charge=null){
   const id=op();
   await c.query("INSERT INTO dice_project_execution.work_records(id,project_id,phase_id,person_id,work_date,kind,created_by) VALUES($1,$2,$3,$4,$5,'actual',$4)",[id,P,second,person,day]);
   await c.query("INSERT INTO dice_project_execution.work_versions(project_id,record_id,revision,minutes,state,note,reason,actor_id,operation_id,request_hash,activity,activity_billable) VALUES($1,$2,1,$3,$4,'','Test',$5,$6,$7,$8,$9)",[P,id,minutes,state,manager,op(),'a'.repeat(64),activity,charge])
  }
  await work(member,'2026-12-30',30);await work(manager,'2026-12-30',60);await work(manager,'2026-12-31',90,'submitted');
  await work(member,'2027-01-12',90);await work(member,'2027-02-12',60);
  await work(member,'2026-10-01',40,'approved','Design',true);
  await work(member,'2026-10-02',50,'approved','Admin',false);
  await work(member,'2026-11-16',60,'approved','Unclassified activity');
  await c.query('SET LOCAL ROLE dice_runtime');
  const service=createMasterData(null,{transaction:f=>f(c)}),month='2026-12';
  function get(actor=manager,period=month,version=''){
   return projectMasterRoute(service,{actor,method:'GET',url:new URL('http://127.0.0.1/api/projects/'+P+'/execution/master-data/hourly-invoice/'+second+'?month='+period+version)})
  }
  await assert.rejects(get(member),{status:403});await assert.rejects(get(outsider),{status:403});
  await assert.rejects(get(manager,'2026-13'),{status:400});await assert.rejects(get(manager,month,'&month=2026-11'),{status:400});
  await assert.rejects(service.hourlyInvoice(manager,P,phase,month),{status:404});
  const inputs={...pair,expected_budget_revision:1,expected_revision:2};
  await service.saveTeamPlan(manager,P,second,inputs,op());
  const oct=await get(manager,'2026-10');assert.deepEqual([oct.snapshot.minutes,oct.snapshot.excluded_minutes,oct.snapshot.total_minor],[40,50,'400000']);
  const first=await get();
  assert.deepEqual(first.snapshot.lines.map(x=>[x.person_id,x.rate_minor,x.amount_minor]),[[member,'600000','300000'],[manager,'900000','900000']]);
  assert.equal(first.snapshot.total_minor,'1200000');
  const save=(actor,x,key=op())=>projectMasterRoute(service,{actor,method:'POST',url:new URL('http://127.0.0.1/api/projects/'+P+'/execution/master-data/hourly-invoice/'+second),operationId:key,body:async()=>({month:x.snapshot.month,preview_hash:x.preview_hash})});
  const key=op(),saved=await save(manager,first,key);
  assert.deepEqual(saved.snapshot,first.snapshot);
  assert.deepEqual((await save(manager,first,key)).snapshot,saved.snapshot);
  await assert.rejects(save(manager,first),{status:409});
  const beforeReorder=await get();
  const order={order:[manager,member],expected_revision:3,expected_budget_revision:1,reason:'Reorder without repricing'};
  await assert.rejects(service.reorderTeam(manager,P,second,{...order,order:[manager,outsider]},op()),{status:400});
  await assert.rejects(service.reorderTeam(manager,P,second,{...order,order:[member,member]},op()),{status:400});
  await assert.rejects(service.reorderTeam(manager,P,second,{...order,billing_minor:'1'},op()),{status:400});
  await assert.rejects(service.reorderTeam(member,P,second,order,op()),{status:403});
  const orderOp=op(),reorder=()=>projectMasterRoute(service,{actor:manager,method:'POST',url:new URL('http://127.0.0.1/api/projects/'+P+'/execution/master-data/team-order/'+second),operationId:orderOp,body:async()=>order});
  const original=(await service.teamPlan(manager,P,second,'2027-01-11')).plan,changed=await reorder();
  assert.deepEqual(changed.items,[...original.items].reverse());assert.deepEqual((await reorder()).items,changed.items);
  assert.equal((await service.teamPlan(manager,P,second,'2027-01-11')).plan.rate_as_of,original.rate_as_of);
  await assert.rejects(save(manager,beforeReorder),{status:409});
  const reordered=await get();
  assert.deepEqual(reordered.snapshot.lines.map(x=>x.person_id),[manager,member]);
  assert.equal((await save(manager,reordered)).revision,2);
  assert.deepEqual((await get(manager,month,'&revision=1')).snapshot,first.snapshot);
  assert.equal((await get(manager,'2027-01')).snapshot.total_minor,'1200000');
  for(const m of ['2027-02','2026-11']){
   const blocked=await get(manager,m);assert.equal(blocked.can_save,false);assert.equal(blocked.snapshot.total_minor,null);
   await assert.rejects(save(manager,blocked),{status:422})
  }
  await c.query('RESET ROLE');
  await c.query("UPDATE dice_project_execution.finance_grants SET capability='reader' WHERE project_id=$1 AND user_id=$2",[P,manager]);
  await c.query('SET LOCAL ROLE dice_runtime');
  assert.equal((await get()).can_save,false);await assert.rejects(save(manager,first,key),{status:403});
  await c.query('RESET ROLE');
  await c.query('DELETE FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[P,manager]);
  await c.query('SET LOCAL ROLE dice_runtime');
  await assert.rejects(get(),{status:403});await assert.rejects(get(manager,month,'&revision=1'),{status:403});
  await assert.rejects(c.query('DELETE FROM dice_project_execution.hourly_invoice_drafts'),{code:'42501'});
  console.log('PASS G08_HOURLY_DB hourly draft order, effective rates, approval, unresolved activity, stale/replay, immutable history, reader downgrade and revocation')
 }finally{await c.query('ROLLBACK');c.release()}
}
