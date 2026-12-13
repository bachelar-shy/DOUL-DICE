import test from 'node:test';
import assert from 'node:assert/strict';
import {expandRecurrence as expand,ruleFor} from '../services/calendar/recurrence-rules.mjs';
const allDay=(startDate,endDateExclusive)=>({allDay:true,zone:'Asia/Bangkok',startDate,endDateExclusive});
test('monthly day 31 skips invalid dates; all-day span preserved',()=>{const x=expand(allDay('2026-01-31','2026-02-02'),{frequency:'monthly',count:3},'2026-06-01');assert.deepEqual(x.map(y=>y.occurrenceKey),['2026-01-31','2026-03-31','2026-05-31']);assert.equal(x[1].time.endDateExclusive,'2026-04-02')});
test('weekly selected weekdays and interval are anchored on Monday',()=>{const x=expand(allDay('2026-12-07','2026-12-08'),{frequency:'weekly',interval:2,weekdays:[1,3],count:4},'2027-01-01');assert.deepEqual(x.map(y=>y.occurrenceKey),['2026-12-07','2026-12-09','2026-12-21','2026-12-23'])});
test('local wall clock survives daylight saving, nonexistent time skipped',()=>{const t={allDay:false,zone:'America/New_York',startsAt:'2026-03-07T07:30:00.000Z',endsAt:'2026-03-07T08:30:00.000Z'};const x=expand(t,{frequency:'daily',count:3},'2026-03-12');assert.deepEqual(x.map(y=>y.occurrenceKey),['2026-03-07','2026-03-09','2026-03-10']);assert.equal(x[1].time.startsAt,'2026-03-09T06:30:00.000Z')});
test('yearly leap date skips non-leap years',()=>{const x=expand(allDay('2024-02-29','2024-03-01'),{frequency:'yearly',count:3},'2033-01-01');assert.deepEqual(x.map(y=>y.occurrenceKey),['2024-02-29','2028-02-29','2032-02-29'])});
test('invalid rule and unspecified termination fail closed',()=>{const t=allDay('2026-12-07','2026-12-08');assert.throws(()=>ruleFor({frequency:'weekly',weekdays:[2],count:4},t));assert.throws(()=>ruleFor({frequency:'daily'},t));assert.throws(()=>ruleFor({frequency:'daily',count:1,until:'2026-12-08'},t))});

test('monthly ordinal weekday follows anchor and skips missing fifth weekdays',()=>{
 const r={frequency:'monthly',monthlyMode:'ordinal_weekday',count:4};
 assert.deepEqual(expand(allDay('2026-12-06','2026-12-07'),r,'2027-04-01').map(x=>x.occurrenceKey),['2026-12-06','2027-01-03','2027-02-07','2027-03-07']);
 assert.deepEqual(expand(allDay('2026-01-31','2026-02-02'),{...r,count:3},'2027-01-01').map(x=>x.occurrenceKey),['2026-01-31','2026-05-30','2026-08-29']);
 assert.deepEqual(expand(allDay('2026-12-06','2026-12-07'),{...r,interval:2,count:3},'2027-05-01').map(x=>x.occurrenceKey),['2026-12-06','2027-02-07','2027-04-04']);
 assert.throws(()=>ruleFor({frequency:'weekly',monthlyMode:'ordinal_weekday',count:2},allDay('2026-12-06','2026-12-07')));
 assert.throws(()=>ruleFor({...r,monthlyMode:'nonsense'},allDay('2026-12-06','2026-12-07')));
 assert.deepEqual(ruleFor({frequency:'monthly',count:2},allDay('2026-12-06','2026-12-07')),{frequency:'monthly',interval:1,count:2,until:null,weekdays:[]});
});

test('no-end recurrence projects only requested dates beyond ten years, preserving intervals',()=>{
 const t=allDay('2026-12-07','2026-12-08'),r={frequency:'weekly',interval:2,weekdays:[1,3],forever:true};
 const result=expand(t,r,'2046-12-31',{from:'2046-12-01'});
 assert.ok(result.length>=4&&result.length<=6);
 assert.ok(result.every(o=>['1','3'].includes(String((new Date(o.occurrenceKey+'T00:00:00Z').getUTCDay()+6)%7+1))));
 assert.ok(result.every(o=>Math.floor(((Date.parse(o.occurrenceKey)-Date.parse(t.startDate))/86400000)/7)%2===0));
 assert.throws(()=>expand(t,r,'2046-12-31'),{status:422});
 assert.throws(()=>ruleFor({...r,count:2},t),{status:400});
 assert.throws(()=>ruleFor({...r,forever:'true'},t),{status:400});
 assert.equal(ruleFor(r,t).forever,true);
});
