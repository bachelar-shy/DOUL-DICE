import {test} from 'node:test';
import assert from 'node:assert/strict';
import {ruleDates} from '../services/tasks/recurrence-rule-dates.mjs';
const now=new Date('2026-12-06T03:00Z'),base={first_due:'2027-01-31T15:30',last_due:'2027-04-30T15:30',frequency:'monthly'};
test('finite recurring schedules retain the original month-end anchor',()=>{
 assert.deepEqual(ruleDates(base,now),['2027-01-31T15:30','2027-02-28T15:30','2027-03-31T15:30','2027-04-30T15:30']);
 assert.deepEqual(ruleDates({...base,first_due:'2026-12-07T10:00',last_due:'2026-12-21T10:00',frequency:'weekly'},now),['2026-12-07T10:00','2026-12-14T10:00','2026-12-21T10:00']);
});
test('bad dates, past start, invalid interval and unbounded schedules are rejected',()=>{
 for(const patch of [{first_due:'2027-02-30T12:00'},{first_due:'2026-12-05T12:00'},{last_due:'2028-01-01T12:00'},{last_due:'2027-01-30T15:30'},{last_due:'2027-02-01T15:30'},{frequency:'yearly'}])assert.throws(()=>ruleDates({...base,...patch},now),{status:400});
});
