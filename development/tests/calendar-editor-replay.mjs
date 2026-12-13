// Inputs are the reviewed synthetic editor250 memory trace. No external DB config.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
import {calendarRoute} from '../services/calendar/routes.mjs';
import {time} from '../services/calendar/validation.mjs';
import {ruleFor,expandRecurrence} from '../services/calendar/recurrence-rules.mjs';
import {resolveTimedEdit} from '../apps/web/calendar/calendar-ui.js';

const raw=readFileSync(process.env.DICE_CALENDAR_EDITOR_TRACE||new URL('../../residual-output/host-followup-20261213-0913/editor250.log',import.meta.url));
assert.equal(createHash('sha256').update(raw).digest('hex'),'6da26285429bf53c18982b8b7c3f71cd5e2846076733cb4cee1a9e1d4de85fa9');
const {timed,recurrenceOccurrence:occ,blankCreateCancel:blank}=JSON.parse(raw);
export const zone='Asia/Seoul',owner='fixture-owner',viewer='fixture-member';
export const start=timed.original.canonical.time,repeat=occ.before.event.time;
export const edits=timed.writeLog.map(w=>w.patch),rule=occ.before.series.rule;
export const windowDates={zone,startDate:'2026-12-07',endDateExclusive:'2027-01-06'};
export const keys=['2026-12-14','2026-12-21','2026-12-28','2027-01-04'];
export const change=(service,actor,id,method,data,key='')=>calendarRoute(service,{
 actor,method,url:new URL('http://127.0.0.1/api/phase2/v1/calendar/events/'+id+(key?'/occurrences/'+key:'')),
 body:async()=>structuredClone(data),idempotencyKey:randomUUID()
});
export function validateTrace(){
 assert.equal(blank.writesBefore,0);assert.equal(blank.writesAfter,0);
 assert.deepEqual(blank.canonicalAfter,blank.canonicalBefore);
 assert.equal(timed.rejectedEditCancel.writesAfter,0);
 assert.deepEqual(timed.reopenedAfterCancel.canonical,timed.original.canonical);
 assert.equal(edits.length,2);
 assert.deepEqual(edits[0].time,resolveTimedEdit(start,zone,['2026-12-07','10:00'],['2026-12-07','10:45']));
 assert.deepEqual(edits[0].time,start);
 assert.deepEqual(edits[1].time,resolveTimedEdit(start,zone,['2026-12-08','11:15'],['2026-12-08','12:00']));
 for(const [i,edit] of edits.entries()){
  assert.equal(Object.hasOwn(edit,'attendees'),false);
  assert.deepEqual(edit.time,timed.writeLog[i].after);
  const normalized=time(edit.time);
  assert.equal(normalized.starts_at,edit.time.startsAt);assert.equal(normalized.ends_at,edit.time.endsAt);
  assert.equal(normalized.zone,zone);
 }
 const series=expandRecurrence(repeat,ruleFor(rule,repeat),windowDates.endDateExclusive);
 assert.deepEqual(series.map(e=>e.occurrenceKey),keys);
 for(const e of series){
  assert.equal(e.time.startsAt,e.occurrenceKey+'T01:00:31.789Z');
  assert.equal(e.time.endsAt,e.occurrenceKey+'T02:00:48.321Z');
 }
 assert.deepEqual(occ.before.series,occ.after.series);assert.deepEqual(occ.before.event,occ.after.event);
 assert.deepEqual(occ.command.command,{state:'cancelled',expectedEventRevision:1,expectedSeriesRevision:3,expectedRevision:0});
 return series
}
