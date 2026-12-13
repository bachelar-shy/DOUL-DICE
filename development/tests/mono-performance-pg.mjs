import assert from 'node:assert/strict';
import {createExecutionRoutes} from '../services/project-execution/routes.mjs';
export async function checkPerformanceFilter({pool,runtimePool,admin,member,creator,project,phase}){
 const route=createExecutionRoutes(runtimePool,{enableManagement:true});
 const read=(actor,query='')=>route({actor,method:'GET',url:new URL('http://fixture/api/projects/'+project+'/execution/management/performance?phaseId='+phase+query)});
 await assert.rejects(read(creator),{status:403});
 await pool.query("INSERT INTO dice_project_execution.finance_grants(project_id,user_id,capability,granted_by) VALUES($1,$2,'reader',$3)",[project,creator,admin]);
 try{
  const all=await read(creator),billable=await read(creator,'&billableOnly=1');
  assert.deepEqual(all.points.map(x=>[x.month,x.logged_minutes]),[['2025-11','120'],['2025-12','210']]);
  assert.deepEqual(billable.points.map(x=>[x.month,x.logged_minutes]),[['2025-11','120'],['2025-12','120']]);
  assert.equal(billable.unclassified_minutes,'0');
  assert.equal(JSON.stringify(all).includes(member),false);
  await assert.rejects(read(member,'&billableOnly=1'),{status:403});
  await assert.rejects(read(creator,'&billableOnly=2'),{status:400});
  await assert.rejects(read(creator,'&phaseId='+phase),{status:400});
 }finally{
  await pool.query('DELETE FROM dice_project_execution.finance_grants WHERE project_id=$1 AND user_id=$2',[project,creator]);
 }
 await assert.rejects(read(creator,'&billableOnly=1'),{status:403});
 console.log('PASS G09 classified monthly ledger: approved 120/210, billable 120/120, corrected record counted once, grant revoked, query validation');
}
