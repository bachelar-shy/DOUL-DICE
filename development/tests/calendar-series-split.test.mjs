import test from 'node:test';
import assert from 'node:assert/strict';
import {expandRecurrence,splitRecurrencePlan} from '../services/calendar/recurrence-rules.mjs';
const anchor={allDay:true,zone:'Asia/Bangkok',startDate:'2026-12-07',endDateExclusive:'2026-12-08'};
test('series split exactly preserves nominal weekly occurrences',()=>{
 const rule={frequency:'weekly',interval:2,weekdays:[1,3],count:6};
 const split=splitRecurrencePlan(anchor,rule,'2026-12-21');
 assert.equal(split.priorCount,2);assert.equal(split.nextCount,4);
 assert.deepEqual([...expandRecurrence(anchor,split.priorRule,'2027-03-01'),...expandRecurrence(split.nextAnchor,split.nextRule,'2027-03-01')],expandRecurrence(anchor,rule,'2027-03-01'));
 assert.throws(()=>splitRecurrencePlan(anchor,rule,'2026-12-07'));
});

test('split ordinal weekday series preserves months, weekday and exact dates',()=>{
 const r={frequency:'monthly',monthlyMode:'ordinal_weekday',count:6},t={...anchor,startDate:'2026-01-31',endDateExclusive:'2026-02-01'};
 const all=expandRecurrence(t,r,'2028-01-01'),split=splitRecurrencePlan(t,r,all[2].occurrenceKey);
 assert.equal(split.nextRule.monthlyMode,'ordinal_weekday');
 assert.deepEqual([...expandRecurrence(t,split.priorRule,'2028-01-01'),...expandRecurrence(split.nextAnchor,split.nextRule,'2028-01-01')],all);
});

test('no-end series split preserves cadence and retains an unbounded future',()=>{
 const rule={frequency:'weekly',interval:2,weekdays:[1,3],forever:true};
 const split=splitRecurrencePlan(anchor,rule,'2026-12-09');
 assert.equal(split.nextRule.forever,true);assert.equal(split.priorRule.until,'2026-12-08');assert.equal(split.nextCount,null);
 assert.deepEqual([...expandRecurrence(anchor,split.priorRule,'2027-04-01'),...expandRecurrence(split.nextAnchor,split.nextRule,'2027-04-01')],expandRecurrence(anchor,rule,'2027-04-01'));
 assert.deepEqual(expandRecurrence(split.nextAnchor,split.nextRule,'2050-01-31',{from:'2050-01-01'}),expandRecurrence(anchor,rule,'2050-01-31',{from:'2050-01-01'}));
});
