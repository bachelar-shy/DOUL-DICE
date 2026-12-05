import {test} from 'node:test';import assert from 'node:assert/strict';
import {parseViewQuery,filterViewRows} from '../services/tasks/view-query.mjs';
const now=new Date('2026-12-06T03:00Z');
const rows=Array.from({length:120},(_,i)=>({id:String(i).padStart(3,'0'),title:i===119?'Needle':'Other',category_name:'General',owner_name:'Fixture',owner_id:'a',kind:'action',due_at:'2026-12-07T08:00Z',status:'active'}));
const args=(q)=>({filter:parseViewQuery(new URLSearchParams(q)),actor:'a',now,authorize:async()=>({restricted:true}),scope:'active',size:10,pageNum:1});
test('search across pages, not the first page only',async()=>{const r=await filterViewRows(rows,args('scope=all&q=needle'));assert.equal(r.total,1);assert.equal(r.rows[0].id,'119')});
test('revoked title is masked before matching and ordering',async()=>{const r=await filterViewRows([{...rows[119],has_source:true}],args('scope=all&q=needle'));assert.equal(r.total,0)});
test('calendar totals include all filtered rows before selected date pagination',async()=>{const r=await filterViewRows(rows,args('scope=calendar&month=2026-12&date=2026-12-07'));assert.equal(r.calendar_counts['2026-12-07'],120);assert.equal(r.total,120);assert.equal(r.rows.length,10)});
