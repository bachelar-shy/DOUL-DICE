import test from 'node:test';
import assert from 'node:assert/strict';
import {monthRange,monthlyUtilization} from '../services/project-execution/utilization-math.mjs';
test('monthly ranges preserve leap days and year boundaries, bounded inputs',()=>{
 assert.deepEqual(monthRange('2028-02',2).months.map(x=>x.calendar_days),[29,31]);assert.equal(monthRange('2026-12',2).end_date_exclusive,'2027-02-01');
 for(const [m,n] of [['2026-13',1],['1899-12',1],['2026-01',0],['2026-01',13],['2026-01',1.2],['9999-12',1]])assert.throws(()=>monthRange(m,n),RangeError);
});
test('monthly classification and complete-capacity denominator reconcile exactly',()=>{
 const r=monthlyUtilization(monthRange('2026-11',2),[{month:'2026-11',billable_minutes:'180',nonbillable_minutes:'60',unknown_minutes:'30'}],[{month:'2026-11',coverage_days:'30',available_minutes:'1200'}]);
 assert.equal(r.rows[0].approved_minutes,270);assert.equal(r.rows[0].approved_utilization_percent,22.5);assert.equal(r.rows[0].declared_billable_share_percent,null);
 assert.equal(r.rows[1].approved_minutes,0);assert.equal(r.rows[1].available_minutes,null);assert.equal(r.rows[1].approved_utilization_percent,null);assert.equal(r.totals.available_minutes,null);assert.equal(r.totals.approved_minutes,270);
});
test('zero is distinct from unknown and above-capacity rates are preserved',()=>{
 const range=monthRange('2026-11',1);
 const zero=monthlyUtilization(range,[],[{month:'2026-11',coverage_days:30,available_minutes:0}]);assert.equal(zero.totals.available_minutes,0);assert.equal(zero.totals.approved_utilization_percent,null);
 const positive=monthlyUtilization(range,[{month:'2026-11',billable_minutes:300,nonbillable_minutes:100,unknown_minutes:0}],[{month:'2026-11',coverage_days:30,available_minutes:200}]);
 assert.equal(positive.totals.approved_utilization_percent,200);assert.equal(positive.totals.declared_billable_share_percent,75);
 assert.throws(()=>monthlyUtilization(range,[{month:'2026-11',billable_minutes:43201}],[]),RangeError);
});

test('authorized workforce aggregate uses person-days and weighted capacity, not mean percentages',()=>{
 const r=monthRange('2026-11',1);
 const work=[{month:'2026-11',billable_minutes:100,unknown_minutes:200}];
 const cap=[{month:'2026-11',coverage_days:60,available_minutes:1200}];
 const v=monthlyUtilization(r,work,cap,2);
 assert.equal(v.rows[0].calendar_days,60);assert.equal(v.totals.approved_utilization_percent,25);
 assert.equal(v.totals.declared_billable_share_percent,null);
 assert.equal(monthlyUtilization(r,work,[{...cap[0],coverage_days:59}],2).totals.available_minutes,null);
 assert.throws(()=>monthlyUtilization(r,work,cap,202),RangeError)
});

import {personalLoggedUtilization} from '../services/project-execution/utilization-math.mjs';
test('personal ratio uses classified logged minutes with weighted totals and no guesses',()=>{
 const range=monthRange('2026-10',3);
 const row=(month,n,b,u=0)=>({month,logged_minutes:n,logged_billable_minutes:b,logged_unclassified_minutes:u});
 const data=personalLoggedUtilization(range,[row('2026-10',120,0),row('2026-11',360,300)]);
 assert.deepEqual(data.rows.map(r=>r.utilization_percent),[0,83.33,null]);
 assert.equal(data.totals.utilization_percent,62.5);
 assert.equal(data.totals.nonbillable_minutes,180);
 const unknown=personalLoggedUtilization(range,[row('2026-10',210,120,30)]);
 assert.equal(unknown.totals.utilization_percent,null);
 assert.equal(unknown.rows[0].nonbillable_minutes,60);
 assert.throws(()=>personalLoggedUtilization(range,[row('2026-10',60,40,30)]),RangeError);
});
