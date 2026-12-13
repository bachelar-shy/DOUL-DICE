import test from 'node:test';
import assert from 'node:assert/strict';
import {personalLoggedUtilization,monthRange} from '../services/project-execution/utilization-math.mjs';
const calc=(...values)=>personalLoggedUtilization(monthRange('2025-12',values.length),values.map(([n,b,e,u=0],i)=>({
 month:['2025-12','2026-01'][i],logged_minutes:n,logged_billable_minutes:b,logged_excluded_minutes:e,logged_unclassified_minutes:u
})));
test('G13 charge ratio uses weighted included minutes, raw ledger preserved',()=>{
 const r=calc([120,60,60],[240,60,0]);
 assert.deepEqual(r.rows.map(x=>x.utilization_percent),[100,25]);
 assert.deepEqual(r.totals,{logged_minutes:360,eligible_minutes:300,billable_minutes:120,nonbillable_minutes:180,unclassified_minutes:0,excluded_minutes:60,utilization_percent:40});
});
test('G13 zero included, unknowns and contradictory flags do not imply a percentage',()=>{
 assert.equal(calc([60,0,60]).totals.utilization_percent,null);
 assert.equal(calc([60,0,0]).totals.utilization_percent,0);
 assert.equal(calc([60,60,0],[120,60,0,60]).totals.utilization_percent,null);
 for(const e of [-1,31,0.5])assert.throws(()=>calc([60,30,e]),RangeError);
});
