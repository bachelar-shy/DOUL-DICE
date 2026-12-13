import assert from 'node:assert/strict';
import {randomUUID as op} from 'node:crypto';
import {createMasterData} from '../services/project-execution/master-data.mjs';
export async function checkAllocations({runtimePool,manager,member,creator,P,phase,otherPhase,party,another,link}){
 const s=createMasterData(runtimePool),initial=(await s.feePlan(manager,P)).plan;
 const {revision,fee_type,currency,scale,services_minor,consultants_minor,direct_minor,source}=initial;
 const base={fee_type,currency,scale,services_minor,consultants_minor,direct_minor,source,reason:'Synthetic allocation'};
 const consultant={kind:'consultants',party_id:party,phase_id:phase,description:'',net_minor:'10000000',markup_bps:1250};
 const direct={kind:'direct',party_id:null,phase_id:null,description:'Travel',net_minor:'1200',markup_bps:1000};
 const allocations=[consultant,{...consultant,phase_id:null,net_minor:'5000000'},direct,{...direct,phase_id:phase,description:'Print',net_minor:'1',markup_bps:5000}];
 const payload={expected_revision:revision,value:{...base,allocations}};
 const save=(body=payload,key=op())=>s.saveFeePlan(manager,P,body,key);
 await assert.rejects(save(),{status:422});
 await s.linkParty(creator,P,party,{expected_revision:0,value:{...link.value,party_role:'consultant'}},op());
 const withRow=row=>({...payload,value:{...base,allocations:[row]}});
 await assert.rejects(save(withRow({...consultant,party_id:another})),{status:422});
 await assert.rejects(save(withRow({...consultant,phase_id:otherPhase})),{status:422});
 await assert.rejects(save(withRow({...direct,net_minor:direct_minor})),{status:422});
 await assert.rejects(s.saveFeePlan(member,P,payload,op()),{status:403});
 const key=op(),saved=await save(payload,key);
 assert.deepEqual(await save(payload,key),saved);
 await assert.rejects(save(),{status:409});
 await assert.rejects(s.feePlan(member,P),{status:403});
 const fresh=createMasterData(runtimePool),read=await fresh.feePlan(manager,P);
 assert.deepEqual(read.plan.allocations,allocations);
 assert.deepEqual(read.allocation_totals,{consultants:{allocated_minor:'16875000',unallocated_minor:'13125000',lines:2},direct:{allocated_minor:'1322',unallocated_minor:'4998678',lines:2}});
 assert.equal(read.totals.total_planned_minor,String(BigInt(services_minor)+35000000n));
 await assert.rejects(save({expected_revision:revision+1,value:{...base,direct_minor:'1321'}}),{status:422});
 const legacy=await save({expected_revision:revision+1,value:base});assert.deepEqual(legacy.allocations,allocations);
 const cleared=await save({expected_revision:revision+2,value:{...base,allocations:[]}});assert.deepEqual(cleared.allocations,[]);
 assert.deepEqual((await runtimePool.query('SELECT allocations FROM dice_project_execution.project_fee_versions WHERE project_id=$1 AND revision=$2',[P,revision+1])).rows[0].allocations,allocations);
 console.log('PASS G05_G07_ALLOCATIONS linked consultant, phase/project, direct markup, unallocated, idempotent readback, historical versions, invalid grants, overrun, stale, legacy save, clear')
}
