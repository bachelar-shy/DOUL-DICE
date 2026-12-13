import assert from 'node:assert/strict';
import test from 'node:test';
import {hourlyLines} from '../services/project-execution/hourly-invoice.mjs';
const base={person_id:'a',role_id:'role1',assignment_date:'2026-02-01',rate_date:'2026-02-01',billing_minor:'10001',currency:'USD',scale:2,minutes:1,revision:1};
const calc=(work,billable=true)=>hourlyLines({team:[{person_id:'b',name:'B'},{person_id:'a',name:'A'}],work,currency:'USD',scale:2,billable});
test('G08 exact integer totals, rate changes split, stable team order, line rounding',()=>{
 const x=calc([base,base,{...base,rate_date:'2026-02-12',billing_minor:'20001',minutes:30},{...base,person_id:'b',minutes:60,billing_minor:'999999999999999999999'}]);
 assert.deepEqual(x.lines.map(r=>[r.name,r.amount_minor]),[['B','999999999999999999999'],['A','333'],['A','10001']]);
 assert.equal(x.total_minor,'1000000000000000010333')
});
test('G08 hourly billing is conservative with missing activity, person, assignment, currency or project classification',()=>{
 const x=calc([{...base,activity:'Design',activity_billable:true},{...base,activity:'Internal',activity_billable:false},{...base,category:'overhead'},{...base,activity:'Review'},{...base,currency:'VND'},{...base,person_id:'unknown'},{...base,role_id:null}]);
 assert.equal(x.minutes,1);assert.equal(x.excluded_minutes,2);assert.equal(x.unresolved_minutes,4);assert.equal(x.total_minor,null);
 assert.equal(calc([base],null).unresolved_minutes,1);assert.equal(calc([base],false).excluded_minutes,1)
});
