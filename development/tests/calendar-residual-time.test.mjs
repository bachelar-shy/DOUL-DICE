import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveTimedEdit} from '../apps/web/calendar/calendar-ui.js';
import {time} from '../services/calendar/validation.mjs';
import {daySlots,compactTimedSlots} from '../apps/web/calendar/time-grid.js';
import {expandRecurrence} from '../services/calendar/recurrence-rules.mjs';

const zone='Asia/Ho_Chi_Minh',day='2026-12-08';
const original={allDay:false,zone:'UTC',startsAt:day+'T02:00:34.123Z',endsAt:day+'T04:00:23.456Z'};
test('title-only save, end-only edit, start-only edit and resize preserve untouched timestamps',()=>{
 const edit=(start,end)=>resolveTimedEdit(original,zone,start&&[day,start],[day,end]);
 assert.deepEqual(edit('09:00','11:00'),original);
 assert.deepEqual(edit(null,'11:00'),original);
 assert.deepEqual(edit(null,'11:30'),{...original,endsAt:day+'T04:30:00.000Z'});
 assert.deepEqual(edit('09:00','11:30'),edit(null,'11:30'));
 assert.deepEqual(edit('10:00','11:00'),{...original,startsAt:day+'T03:00:00.000Z'});
 assert.throws(()=>edit('09:00','09:00'),/range/);
 assert.throws(()=>edit(null,'08:45'),/range/);
});
test('ambiguous saved instants survive across the fold, ambiguous new and missing local times fail',()=>{
 const z='America/New_York',d='2026-11-01',fold={...original,startsAt:d+'T05:50:00.100Z',endsAt:d+'T06:15:00.100Z'};
 assert.deepEqual(resolveTimedEdit(fold,z,[d,'01:50'],[d,'01:15']),fold);
 assert.throws(()=>resolveTimedEdit(fold,z,[d,'01:50'],[d,'01:20']));
 assert.throws(()=>resolveTimedEdit(null,z,['2026-03-08','02:30'],['2026-03-08','04:00']));
});
test('new and converted events resolve both endpoints, including civil date rollover',()=>{
 const resolve=x=>resolveTimedEdit(x,zone,[day,'00:15'],[day,'01:00']);
 assert.equal(time(resolve(null)).starts_at,'2026-12-07T17:15:00.000Z');
 assert.deepEqual(resolve({allDay:true,zone:'UTC',startDate:day,endDateExclusive:'2026-12-09'}),{...resolve(null),zone:'UTC'});
 assert.throws(()=>resolveTimedEdit(null,zone,[day,'10:00'],[day,'10:00']));
});
test('Dec 8 GMT+7 overlap stays two lanes, third event compacts with all identities',()=>{
 const event=(id,a,b)=>({id,time:{allDay:false,zone,startsAt:day+'T'+a+':00+07:00',endsAt:day+'T'+b+':00+07:00'}});
 const rows=[event('E1','08:30','12:00'),event('E2','09:00','11:00')];
 const slots=()=>compactTimedSlots(daySlots(rows,day,zone).timed,2);
 assert.deepEqual(slots().map(i=>[i.start,i.end,i.lane,i.lanes]),[[510,720,0,2],[540,660,1,2]]);
 rows.push(event('E3','09:15','10:30'));
 assert.deepEqual(slots()[0].items.map(i=>i.event.id),['E1','E2','E3']);
});
test('two-day repeating all-day event excludes the third day on each occurrence',()=>{
 const t={allDay:true,zone,startDate:day,endDateExclusive:'2026-12-10'};
 const events=expandRecurrence(t,{frequency:'weekly',count:2,weekdays:[2]},'2026-12-31');
 assert.deepEqual(events.map(e=>e.occurrenceKey),[day,'2026-12-15']);
 assert.deepEqual(['08','09','10','15','16','17'].map(s=>daySlots(events,'2026-12-'+s,zone).allDay.length),[1,1,0,1,1,0]);
});
