import test from 'node:test';import assert from 'node:assert/strict';
import {addDays,startOfWeek,isoWeekNumber,monthGridRange,daySlots,moveTimed,moveAllDay,compactTimedSlots} from '../apps/web/calendar/time-grid.js';
import {time as validateEventTime} from '../services/calendar/validation.mjs';
const t=(a,b,id)=>({id,canEdit:true,time:{allDay:false,zone:'UTC',startsAt:'2026-12-06T'+a+':00Z',endsAt:'2026-12-06T'+b+':00Z'}});
test('overlap lanes, half-open adjacency and all-day separation',()=>{const r=daySlots([t('09:00','10:00','a'),t('09:30','11:00','b'),t('11:00','12:00','c'),{time:{allDay:true,startDate:'2026-12-06',endDateExclusive:'2026-12-07'}}],'2026-12-06','UTC');assert.equal(r.allDay.length,1);assert.deepEqual(r.timed.map(x=>[x.lane,x.lanes]),[[0,2],[1,2],[0,1]])});
test('cross-midnight clipping and viewer zone',()=>{const e=t('16:30','18:00','a');const a=daySlots([e],'2026-12-06','Asia/Bangkok').timed[0],b=daySlots([e],'2026-12-07','Asia/Bangkok').timed[0];assert.equal(a.start,1410);assert.equal(a.end,1440);assert.equal(b.start,0);assert.equal(b.end,60)});
test('canonical event zone is independent of viewer projection and all-day civil dates',()=>{
 const time={allDay:false,zone:'America/New_York',startsAt:'2026-12-05T14:00:00Z',endsAt:'2026-12-05T15:00:00Z'};
 assert.deepEqual(validateEventTime(time),{
  all_day:false,zone:'America/New_York',starts_at:'2026-12-05T14:00:00.000Z',ends_at:'2026-12-05T15:00:00.000Z',
  start_date:null,end_date:null
 });
 assert.deepEqual(['America/New_York','Asia/Bangkok'].map(zone=>daySlots([{time}],'2026-12-05',zone).timed[0].start),[540,1260]);
 assert.deepEqual(validateEventTime({allDay:true,zone:time.zone,startDate:'2026-12-05',endDateExclusive:'2026-12-06'}),{
  all_day:true,zone:'America/New_York',starts_at:null,ends_at:null,start_date:'2026-12-05',end_date:'2026-12-06'
 });
 assert.throws(()=>validateEventTime({...time,zone:'Unsupported/Zone'}),{status:400});
});
test('ISO week numbers follow the week-year at December and January boundaries',()=>{
 const dates=['2026-11-30','2026-12-07','2026-12-14','2026-12-21','2026-12-28','2027-01-03','2027-01-04'];
 assert.deepEqual(dates.map(isoWeekNumber),[49,50,51,52,53,53,1]);
 assert.equal(isoWeekNumber('2018-12-31'),1);
});
test('drag preserves duration and source zone; busy and read-only cannot move',()=>{const e=t('09:00','10:00','a'),resolve=(d,m)=>d+'T'+m+':00Z';assert.equal(moveTimed(e,'2026-12-07',660,'UTC',resolve).endsAt,'2026-12-07T12:00:00.000Z');assert.throws(()=>moveTimed({...e,canEdit:false},'2026-12-07',660,'UTC',resolve));assert.throws(()=>moveTimed({...e,kind:'busy'},'2026-12-07',660,'UTC',resolve))});

test('all-day moves preserve exclusive range and reject read-only',()=>{const e={kind:'event',canEdit:true,time:{allDay:true,zone:'Asia/Bangkok',startDate:'2026-12-04',endDateExclusive:'2026-12-06'}};assert.equal(moveAllDay(e,'2026-12-07').endDateExclusive,'2026-12-09');assert.throws(()=>moveAllDay({...e,canEdit:false},'2026-12-07'));assert.throws(()=>moveAllDay(e,'2026-02-30'))});

test('dense overlap group remains inspectable with every original entry and separate adjacent event',()=>{const events=Array.from({length:7},(_,i)=>t('09:00','10:00',String(i)));events.push(t('10:00','11:00','adjacent'));const dense=compactTimedSlots(daySlots(events,'2026-12-06','UTC').timed,4);assert.equal(dense.length,2);assert.equal(dense[0].overflow,true);assert.deepEqual(dense[0].items.map(x=>x.event.id),events.slice(0,7).map(x=>x.id));assert.equal(dense[1].event.id,'adjacent')});

const monthCases=[
 ['four Monday-start weeks', '2021-02-19', 1, '2021-02-01', '2021-03-01', 4],
 ['four Sunday-start weeks', '2015-02-28', 0, '2015-02-01', '2015-03-01', 4],
 ['leap day and both spillovers', '2024-02-29', 1, '2024-01-29', '2024-03-04', 5],
 ['leap February needs five weeks even when it starts Sunday', '2032-02-01', 0, '2032-02-01', '2032-03-07', 5],
 ['December with a Monday start', '2026-12-12', 1, '2026-11-30', '2027-01-04', 5],
 ['December with a Sunday start', '2026-12-12', 0, '2026-11-29', '2027-01-03', 5],
 ['six Monday-start weeks', '2026-08-31', 1, '2026-07-27', '2026-09-07', 6],
 ['six Sunday-start weeks', '2027-01-31', 0, '2026-12-27', '2027-02-07', 6]
];
for(const [name, anchor, weekStart, first, endExclusive, weeks] of monthCases){
 test('month range: '+name,()=>{
  const [start,end]=monthGridRange(anchor,weekStart);
  assert.deepEqual([start,end],[first,endExclusive]);
  assert.equal(startOfWeek(start,weekStart),start);
  assert.equal(addDays(start,weeks*7),end);
 });
}
