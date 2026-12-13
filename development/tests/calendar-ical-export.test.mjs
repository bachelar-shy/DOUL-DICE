import test from 'node:test';import assert from 'node:assert/strict';
import {exportCalendarProjection as run} from '../services/calendar/ical-export.mjs';
const id='11111111-1111-4111-8111-111111111111',event={id,kind:'event',state:'confirmed',title:'Schedule\r\nBEGIN:VALARM,;'+('도울'.repeat(50)),description:'Private',availability:'busy',revision:1,time:{allDay:false,zone:'Asia/Bangkok',startsAt:'2026-12-06T09:00:00+07:00',endsAt:'2026-12-06T10:00:00+07:00'}};
test('RFC text escape, UTF8 line fold, no busy-only or attendee disclosure',()=>{const x=run([event,{kind:'busy',time:event.time}]);assert.equal(x.eventCount,1);assert.ok(x.content.split('\r\n').every(l=>Buffer.byteLength(l)<=75));const unfolded=x.content.replace(/\r\n /g,'');assert.ok(!unfolded.includes('\r\nBEGIN:VALARM'));assert.ok(!unfolded.includes('Private'));assert.ok(unfolded.includes('DTSTART:20261206T020000Z'));assert.ok(unfolded.includes('SUMMARY:Schedule\\nBEGIN:VALARM\\,\\;'))});
test('different recurring occurrences get unique stable UIDs',()=>{const a={...event,occurrenceKey:'2026-12-06'},b={...event,occurrenceKey:'2026-12-07'};const x=run([a,b]).content.match(/^UID:.+$/gm);assert.equal(new Set(x).size,2);assert.deepEqual(run([a,b]).content.match(/^UID:.+$/gm),x);assert.throws(()=>run([a,a]))});

test('reject invalid ranges and events collapsed by whole-second iCalendar output', () => {
  const times = [
    {...event.time, endsAt:event.time.startsAt},
    {...event.time, startsAt:'2026-12-06T09:00:00.001Z', endsAt:'2026-12-06T09:00:00.999Z'},
    {allDay:true,startDate:'2026-12-06',endDateExclusive:'2026-12-05'}
  ];
  for (const time of times) assert.throws(() => run([{...event,time}]), {status:400});
});
test('exclusive all-day end and cross-offset overnight events export correctly', () => {
  const time = {allDay:true,startDate:'2026-12-31',endDateExclusive:'2027-01-01'};
  assert.match(run([{...event,time}]).content, /DTEND;VALUE=DATE:20270101/);
  const overnight = {...event.time,startsAt:'2026-12-31T23:50:00+07:00',endsAt:'2027-01-01T00:30:00+07:00'};
  assert.match(run([{...event,time:overnight}]).content,/DTEND:20261231T173000Z/);
});
