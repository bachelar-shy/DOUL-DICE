import assert from 'node:assert/strict';
import {createAiBudget} from '../services/ai/budget.mjs';
export async function checkAiBudget({pool,runtimePool,now,pass}){
 const budget=createAiBudget(runtimePool,{dailyCalls:3,monthlyCalls:5,clock:()=>now});
 assert.equal(await budget.ready(),true);
 // The month row serializes all reservations across independent workers.
 const results=await Promise.all(Array.from({length:12},(_,i)=>budget.reserve({kind:i%2?'responses':'decisions'})));
 assert.equal(results.filter(Boolean).length,3);
 await budget.record({kind:'responses',status:'received',usage:{input_tokens:120,output_tokens:15}});
 await budget.record({kind:'decisions',status:'unavailable'});
 const report=await budget.status();
 assert.equal(report.reserved.daily,3);assert.equal(report.reserved.monthly,3);
 assert.equal(report.usage.find(r=>r.kind==='responses').input_tokens,'120');
 assert.equal(report.usage.find(r=>r.kind==='decisions').failed,1);
 const restarted=createAiBudget(runtimePool,{dailyCalls:3,monthlyCalls:5,clock:()=>now});
 assert.equal(await restarted.reserve({kind:'responses'}),false);
 const next=createAiBudget(runtimePool,{dailyCalls:3,monthlyCalls:5,clock:()=>new Date(+now+86400000)});
 assert.equal(await next.reserve({kind:'responses'}),true);
 assert.equal(await next.reserve({kind:'decisions'}),true);
 assert.equal(await next.reserve({kind:'responses'}),false);
 await assert.rejects(runtimePool.query('UPDATE dice_ai.schema_version SET version=2'),{code:'42501'});
 const stored=(await pool.query("SELECT requests FROM dice_ai.call_budget WHERE period_kind='month'")).rows;
 assert.deepEqual(stored,[{requests:5}]);
 pass('shared AI budget concurrent reservation, daily/month rollover boundary and restart durability');
}
