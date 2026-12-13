import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {fixture,a} from './project-performance-fixture.mjs';
test('G09 fixed plan: hourly no-match keeps the full monthly domain and completion, never excluded values',async()=>{
 const {get}=fixture();
 const all=await get(''),fixed=await get('feeType=fixed'),empty=await get('feeType=hourly');
 assert.deepEqual(fixed.points,all.points);
 assert.equal(fixed.points.at(-1).invoiced_minor,'4500');
 assert.equal(empty.fee_filter_status,'no_match');assert.equal(empty.empty_hours_context,true);
 assert.equal(empty.planned_completion,'2024-03-22');
 assert.deepEqual(empty.points,[]);assert.equal(empty.budget_minor,null);assert.equal(empty.basis,null);
 assert.deepEqual(empty.context_months,all.points.map(p=>p.month));
 assert.equal((await fixture({plan:'hourly'}).get('feeType=fixed')).empty_hours_context,false);
});
test('G09 hybrid selection respects phase, billing scope and project invoice boundary',async()=>{
 const {get}=fixture({plan:'hybrid'});
 const hourly=await get('feeType=hourly');
 assert.equal(hourly.points.at(-1).logged_minutes,'120');
 assert.equal(hourly.budget_minor,'10000');
 assert.ok(hourly.points.every(p=>p.invoiced_minor===null));
 const fixed=await get('feeType=fixed&billableOnly=1&phaseId='+a);
 assert.equal(fixed.points.at(-1).logged_minutes,'15');
 assert.equal((await get('feeType=hourly&phaseId='+a)).empty_hours_context,false);
 await assert.rejects(get('feeType=fixed&phaseId='+randomUUID()),{status:404});
});
test('G09 missing classifications, missing dates and restricted reports cannot manufacture filtered zeros',async()=>{
 for(const opts of [{tables:false},{plan:null},{plan:'hybrid',types:['fixed']},{dates:false}]){
  const r=await fixture(opts).get('feeType=hourly');
  assert.equal(r.fee_filter_status,opts.dates===false?'absent':'unclassified');
  assert.equal(r.empty_hours_context,false);assert.deepEqual(r.points,[]);assert.deepEqual(r.context_months,[]);
 }
 const dateOnly=await fixture({hasWork:false}).get('feeType=hourly');
 assert.equal(dateOnly.empty_hours_context,false);assert.deepEqual(dateOnly.points,[]);
 const {get,queries}=fixture({grant:false});
 for(const q of ['feeType=','feeType=hybrid','feeType=fixed&feeType=hourly','foo=1'])await assert.rejects(get(q),{status:400});
 assert.equal(queries.length,0);
 await assert.rejects(get('feeType=hourly'),{status:403});
 assert.equal(queries.at(-1).startsWith('SELECT capability'),true);
});
