import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeBookingWindows,proposedTime} from '../services/calendar/booking-offers.mjs';
const offered=(zone,weekday,start,end,duration_minutes=30)=>({zone,windows:normalizeBookingWindows([{weekday,start,end}]),duration_minutes,valid_until:'2026-12-31'});
test('booking offers reject overlap and support local midnight boundary',()=>{
 assert.throws(()=>normalizeBookingWindows([{weekday:7,start:60,end:120},{weekday:7,start:90,end:180}]));
 const o=offered('Asia/Bangkok',7,1320,1440);
 assert.equal(proposedTime(o,'2026-12-06T16:30:00.000Z','2026-12-06T17:00:00.000Z').day,'2026-12-06');
 assert.throws(()=>proposedTime(o,'2026-12-06T16:45:00.000Z','2026-12-06T17:15:00.000Z'));
});
test('DST skipped hour cannot be treated as a longer wall-clock slot',()=>{
 const o=offered('America/New_York',7,60,240,60);
 assert.throws(()=>proposedTime(o,'2026-03-08T06:30:00.000Z','2026-03-08T07:30:00.000Z'));
});
