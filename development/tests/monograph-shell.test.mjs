import test from 'node:test';
import assert from 'node:assert/strict';
import {managementAreas,areaForView,viewLabel,authorizedProjectRows,displayAmount,shellLabels,globalViews} from '../apps/web/project-execution/monograph-shell.js';
test('management shell exposes only available work areas and project manager controls',()=>{
 const employee=managementAreas({finance:true,workforce:true});
 assert.deepEqual(employee.map(x=>x.id),['home','projects','staff','time','money','analytics','contacts']);
 assert.ok(!employee.flatMap(x=>x.views).some(([v])=>['reservations','review'].includes(v)));
 const manager=managementAreas({canManage:true,finance:true,workforce:true});
 for(const area of manager)for(const [v,sub] of area.views){assert.ok(globalViews.includes(v));assert.equal(areaForView(v),area.id);for(const l of ['en','ko','vi'])assert.ok(shellLabels(l)[viewLabel(v,sub)])}
 assert.deepEqual(managementAreas().map(x=>x.id),['home','projects','time']);
});
test('project projections do not silently include archived projects or deduplicate project records',()=>{
 const a=[{id:'a',archived_at:null},{id:'b',archived_at:'2026-12-06'}];
 assert.deepEqual(authorizedProjectRows(a).map(x=>x.id),['a']);assert.deepEqual(authorizedProjectRows(a,true),a);
});
test('exact money formatting preserves signed large values and never assumes missing currency',()=>{
 assert.equal(displayAmount('900719925474099312345',2,'USD'),'9,007,199,254,740,993,123.45 USD');
 assert.equal(displayAmount('-1',2,'USD'),'-0.01 USD');assert.equal(displayAmount('0',0,'VND'),'0 VND');
 for(const args of [[null,2,'USD'],['1',null,'USD'],['1',0,null],['1.5',2,'USD'],['1',7,'USD']])assert.equal(displayAmount(...args),null)
});
