import {test} from 'node:test';import assert from 'node:assert/strict';import {recurrenceDates} from '../services/tasks/recurrence-dates.mjs';
test('Vietnam-local monthly recurrence retains original month-end anchor',()=>{
 assert.deepEqual(recurrenceDates({first_due:'2027-01-31T15:30',frequency:'monthly',count:4},new Date('2026-12-06T03:00Z')),['2027-01-31T15:30','2027-02-28T15:30','2027-03-31T15:30','2027-04-30T15:30'])
});
test('reject invalid calendar, past dates, out of range and unbounded batches',()=>{
 const now=new Date('2026-12-06T03:00Z'),d={first_due:'2026-12-07T15:30',frequency:'weekly',count:3};
 assert.deepEqual(recurrenceDates(d,now),['2026-12-07T15:30','2026-12-14T15:30','2026-12-21T15:30']);
 for(const patch of [{first_due:'2027-02-30T12:00'},{first_due:'2026-12-01T12:00'},{first_due:'2026-12-07T24:00'},{count:13},{first_due:'2027-11-30T12:00',frequency:'monthly'},{frequency:'yearly'}])assert.throws(()=>recurrenceDates({...d,...patch},now),{status:400})
});
