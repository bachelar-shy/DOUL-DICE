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
