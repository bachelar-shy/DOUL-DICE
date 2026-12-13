import {withPgTransaction} from '../postgres-workspace.mjs';
import {resolveOccurrence,assertOccurrenceVersion,occurrenceOpsReady} from './occurrence-operations.mjs';
import {hasSeries} from './recurrence-service.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,object,instant} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const iso=x=>new Date(x).toISOString();
const booking=r=>({id:r.id,resourceId:r.resource_id,eventId:r.event_id,sourceRevision:Number(r.source_revision),startsAt:iso(r.starts_at),endsAt:iso(r.ends_at),occurrenceKey:r.occurrence_key?(r.occurrence_key instanceof Date?r.occurrence_key.toISOString().slice(0,10):String(r.occurrence_key).slice(0,10)):null,released:!!r.released_at,revision:Number(r.revision)});
const reminder=r=>({eventId:r.event_id,minutesBefore:r.minutes_before,enabled:r.enabled,revision:Number(r.revision)});
export async function resourceReady(c){return !!(await one(c,"SELECT to_regclass('dice_calendar.resource_bookings') IS NOT NULL AS ready")).ready}
export async function activeBooking(c,id){return await resourceReady(c)&&!!await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE event_id=$1 AND released_at IS NULL',[id])}
export async function enabledReminder(c,id){return await resourceReady(c)&&!!await one(c,'SELECT 1 FROM dice_calendar.reminders WHERE event_id=$1 AND enabled',[id])}
export function createResourceReminderService(pool,{account,loadEvent,command,record,bump}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function ready(c){if(!await resourceReady(c))throw fail(503,'Resource/reminder features unavailable')}
 async function resource(c,actor,id){const r=await one(c,'SELECT r.* FROM dice_calendar.resources r JOIN dice_calendar.resource_grants g ON g.resource_id=r.id AND g.user_id=$2 AND g.revoked_at IS NULL WHERE r.id=$1 AND r.active',[uuid(id),actor]);if(!r)throw missing();return r}
 async function native(c,actor,id,write=false,owner=false){const x=await loadEvent(c,uuid(id),actor,write);if(!x.detail||x.r.state==='cancelled'&&![x.r.organizer_id,x.cal.owner_id].includes(actor))throw missing();if(owner&&(!x.edit||![x.r.organizer_id,x.cal.owner_id].includes(actor)))throw denied();return x}
 async function single(c,x){if(x.r.state!=='confirmed'||x.r.all_day||await hasSeries(c,x.r.id))throw fail(422,'Only single timed events supported')}
 async function getBooking(c,actor,id){const r=await one(c,`SELECT b.*,to_jsonb(b)->>'occurrence_key' AS occurrence_key FROM dice_calendar.resource_bookings b WHERE id=$1`,[uuid(id)]);if(!r)throw missing();await native(c,actor,r.event_id);return booking(r)}
 return {
  listResources:actor=>tx(async c=>{await account(c,actor);await ready(c);const {rows}=await c.query(`SELECT r.id,r.name,r.kind,r.capacity,COALESCE((to_jsonb(r)->>'approval_required')::boolean,false) AS "approvalRequired",COALESCE((to_jsonb(r)->>'revision')::int,1) AS revision FROM dice_calendar.resources r JOIN dice_calendar.resource_grants g ON g.resource_id=r.id WHERE g.user_id=$1 AND g.revoked_at IS NULL AND r.active ORDER BY r.name,r.id LIMIT 201`,[actor]);if(rows.length>200)throw fail(422,'Narrow resources');return {resources:rows}}),
  resourceBusy:(actor,id,q)=>tx(async c=>{await account(c,actor);await ready(c);await resource(c,actor,id);const start=instant(q.startsAt),end=instant(q.endsAt);if(end<=start||Date.parse(end)-Date.parse(start)>31*86400000)throw bad();const {rows}=await c.query('SELECT starts_at,ends_at FROM dice_calendar.resource_bookings WHERE resource_id=$1 AND released_at IS NULL AND starts_at<$3 AND ends_at>$2 ORDER BY starts_at LIMIT 501',[id,start,end]);if(rows.length>500)throw fail(422,'Narrow range');return {busy:rows.map(x=>({startsAt:iso(x.starts_at),endsAt:iso(x.ends_at)}))}}),
  listBookings:(actor,id)=>tx(async c=>{await account(c,actor);await ready(c);await native(c,actor,id);return {bookings:(await c.query(`SELECT b.*,to_jsonb(b)->>'occurrence_key' AS occurrence_key FROM dice_calendar.resource_bookings b WHERE event_id=$1 ORDER BY id`,[id])).rows.map(booking)}}),
  reserve:(actor,id,input,op)=>tx(c=>command(c,actor,op,'resource.reserve',[id,input],async key=>{
   await ready(c);const d=object(input),x=await native(c,actor,id,true,true);await single(c,x);const catalog=await resource(c,actor,d.resourceId);
   if(catalog.approval_required===true)throw fail(422,'Approval-controlled resource; direct booking unavailable');
   if(rev(d.expectedEventRevision)!==Number(x.r.revision))throw conflict();
   let r;try{r=await one(c,'INSERT INTO dice_calendar.resource_bookings(resource_id,event_id,source_revision,actor_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING *',[d.resourceId,id,x.r.revision,actor,x.r.starts_at,x.r.ends_at])}catch(e){if(['23P01','23505'].includes(e.code))throw conflict();throw e}
   await record(c,actor,key,x.cal,x.r,'resource.reserved',{bookingId:r.id,resourceId:r.resource_id});return {ref:{id:r.id},value:booking(r)}
  },ref=>getBooking(c,actor,ref.id))),
  reserveOccurrence:(actor,id,k,d,op)=>tx(c=>command(c,actor,op,'resource.occurrence_reserve',[id,k,d],async key=>{
   await ready(c);if(!await occurrenceOpsReady(c))throw fail(503,'Occurrence booking unavailable');const x=await native(c,actor,id,true,true),o=await resolveOccurrence(c,x,k);assertOccurrenceVersion(o,d);
   const catalog=await resource(c,actor,d.resourceId);if(o.time.allDay||catalog.approval_required===true)throw fail(422,'Timed direct-booking occurrence required');
   let r;try{r=await one(c,'INSERT INTO dice_calendar.resource_bookings(resource_id,event_id,source_revision,actor_id,starts_at,ends_at,occurrence_key) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *,occurrence_key::text AS occurrence_key',[d.resourceId,id,x.r.revision,actor,o.time.startsAt,o.time.endsAt,k])}catch(e){if(['23P01','23505'].includes(e.code))throw conflict();throw e}
   await record(c,actor,key,x.cal,x.r,'resource.occurrence_reserved',{bookingId:r.id,resourceId:r.resource_id,occurrenceKey:k});return {ref:{id:r.id},value:booking(r)}
  },ref=>getBooking(c,actor,ref.id))),
  issueCheckInChallenge:(actor,id,input,op)=>tx(c=>command(c,actor,op,'resource.checkin_challenge',[id,input],async key=>{
   await ready(c);if(!(await one(c,"SELECT to_regclass('dice_calendar.resource_checkin_challenges') IS NOT NULL AS ok")).ok)throw fail(503,'Check-in challenges unavailable');
   if(input.confirm!==true)throw bad();const r=await one(c,'SELECT * FROM dice_calendar.resource_bookings WHERE id=$1',[uuid(id)]);if(!r)throw missing();const x=await native(c,actor,r.event_id,true,true);await resource(c,actor,r.resource_id);
   if(r.released_at||x.r.state!=='confirmed'||rev(input.expectedRevision)!==Number(r.revision)||await one(c,'SELECT 1 FROM dice_calendar.resource_checkins WHERE booking_id=$1',[id]))throw conflict();
   if(!await one(c,"SELECT 1 WHERE now()>=$1::timestamptz-interval '15 minutes' AND now()<$2::timestamptz",[r.starts_at,r.ends_at]))throw fail(422,'Outside check-in window');
   const existing=await one(c,'SELECT * FROM dice_calendar.resource_checkin_challenges WHERE booking_id=$1 AND actor_id=$2 AND booking_revision=$3 AND event_revision=$4 AND consumed_at IS NULL AND expires_at>now() ORDER BY issued_at DESC LIMIT 1',[id,actor,r.revision,x.r.revision]);
   const q=existing??await one(c,"INSERT INTO dice_calendar.resource_checkin_challenges(booking_id,actor_id,booking_revision,event_revision,expires_at) VALUES($1,$2,$3,$4,LEAST(now()+interval '5 minutes',$5::timestamptz)) RETURNING *",[id,actor,r.revision,x.r.revision,r.ends_at]);await record(c,actor,key,x.cal,x.r,'resource.checkin_challenge_issued',{bookingId:id,challengeId:q.id});return {ref:{id:q.id},value:{challengeId:q.id,bookingId:id,bookingRevision:Number(r.revision),expiresAt:iso(q.expires_at)}}
  },async ref=>{
   const q=await one(c,'SELECT * FROM dice_calendar.resource_checkin_challenges WHERE id=$1 AND actor_id=$2',[ref.id,actor]);if(!q)throw missing();
   const r=await one(c,'SELECT * FROM dice_calendar.resource_bookings WHERE id=$1',[q.booking_id]);const x=await native(c,actor,r.event_id,false,true);await resource(c,actor,r.resource_id);
   if(r.released_at||Number(q.booking_revision)!==Number(r.revision)||Number(q.event_revision)!==Number(x.r.revision)||q.consumed_at||!await one(c,'SELECT 1 WHERE $1::timestamptz>now()',[q.expires_at]))throw conflict();
   return {challengeId:q.id,bookingId:r.id,bookingRevision:Number(r.revision),expiresAt:iso(q.expires_at)}
  })),
  checkIn:(actor,id,input,op)=>tx(c=>command(c,actor,op,'resource.checkin',[id,input],async key=>{
   await ready(c);if(!(await one(c,"SELECT to_regclass('dice_calendar.resource_checkins') IS NOT NULL AS ready")).ready)throw fail(503,'Check-in unavailable');
   const r=await one(c,'SELECT * FROM dice_calendar.resource_bookings WHERE id=$1',[uuid(id)]);if(!r)throw missing();
   const x=await native(c,actor,r.event_id,true,true);await resource(c,actor,r.resource_id);
   if(r.released_at||rev(input.expectedRevision)!==Number(r.revision)||x.r.state!=='confirmed')throw conflict();
   if(!await one(c,"SELECT 1 WHERE now()>=$1::timestamptz-interval '15 minutes' AND now()<$2::timestamptz",[r.starts_at,r.ends_at]))throw fail(422,'Outside check-in window');
   if(input.challengeId!==undefined){
    if(!(await one(c,"SELECT to_regclass('dice_calendar.resource_checkin_challenges') IS NOT NULL AS ok")).ok)throw fail(503,'Check-in challenges unavailable');
    const consumed=await one(c,'UPDATE dice_calendar.resource_checkin_challenges SET consumed_at=now() WHERE id=$1 AND booking_id=$2 AND actor_id=$3 AND booking_revision=$4 AND event_revision=$5 AND consumed_at IS NULL AND expires_at>now() RETURNING id',[uuid(input.challengeId),id,actor,r.revision,x.r.revision]);if(!consumed)throw conflict()
   }
   const inserted=await one(c,'INSERT INTO dice_calendar.resource_checkins(booking_id,actor_id,booking_revision) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING *',[id,actor,r.revision]);if(!inserted)throw conflict();
   await record(c,actor,key,x.cal,x.r,'resource.checked_in',{bookingId:id});
   return {ref:{id},value:{bookingId:id,checkedInAt:iso(inserted.checked_in_at),bookingRevision:Number(r.revision)}}
  },async ref=>{const r=await one(c,'SELECT * FROM dice_calendar.resource_bookings WHERE id=$1',[ref.id]);if(!r)throw missing();await native(c,actor,r.event_id,false,true);await resource(c,actor,r.resource_id);const check=await one(c,'SELECT * FROM dice_calendar.resource_checkins WHERE booking_id=$1',[ref.id]);if(!check)throw missing();return {bookingId:ref.id,checkedInAt:iso(check.checked_in_at),bookingRevision:Number(check.booking_revision)}})),
  release:(actor,id,input,op)=>tx(c=>command(c,actor,op,'resource.release',[id,input],async key=>{
   await ready(c);const r=await one(c,'SELECT * FROM dice_calendar.resource_bookings WHERE id=$1',[uuid(id)]);if(!r)throw missing();
   const x=await native(c,actor,r.event_id,true,true);
   if(rev(input.expectedRevision)!==Number(r.revision)||r.released_at)throw conflict();
   const n=await one(c,'UPDATE dice_calendar.resource_bookings SET released_at=now(),revision=revision+1 WHERE id=$1 RETURNING *',[id]);
   await record(c,actor,key,x.cal,x.r,'resource.released',{bookingId:id});return {ref:{id},value:booking(n)}
  },ref=>getBooking(c,actor,ref.id))),
  setReminder:(actor,id,input,op)=>tx(c=>command(c,actor,op,'reminder.set',[id,input],async key=>{
   await ready(c);const d=object(input),x=await native(c,actor,id,true);await single(c,x);
   if(typeof d.enabled!=='boolean'||!Number.isSafeInteger(d.minutesBefore)||d.minutesBefore<0||d.minutesBefore>10080)throw bad();
   if(x.attendee?.response==='no')throw denied();
   const prior=await one(c,'SELECT * FROM dice_calendar.reminders WHERE event_id=$1 AND user_id=$2',[id,actor]);
   if(Number(prior?.revision??0)!==rev(d.expectedRevision,0))throw conflict();
   const r=await one(c,'INSERT INTO dice_calendar.reminders(event_id,user_id,minutes_before,enabled) VALUES($1,$2,$3,$4) ON CONFLICT(event_id,user_id) DO UPDATE SET minutes_before=EXCLUDED.minutes_before,enabled=EXCLUDED.enabled,revision=dice_calendar.reminders.revision+1 RETURNING *',[id,actor,d.minutesBefore,d.enabled]);
   await bump(c,[actor]);return {ref:{id},value:reminder(r)}
  },async ref=>{await native(c,actor,ref.id);const r=await one(c,'SELECT * FROM dice_calendar.reminders WHERE event_id=$1 AND user_id=$2',[ref.id,actor]);if(!r)throw missing();return reminder(r)})),
  getReminder:(actor,id)=>tx(async c=>{await account(c,actor);await ready(c);await native(c,actor,id);const r=await one(c,'SELECT * FROM dice_calendar.reminders WHERE event_id=$1 AND user_id=$2',[id,actor]);return {reminder:r?reminder(r):null}}),
  // Pull-based personal inbox. No background worker or OS notification yet.
  dueReminders:actor=>tx(async c=>{
   await account(c,actor);await ready(c);
   const {rows}=await c.query(`SELECT r.*,e.revision AS event_revision,e.starts_at FROM dice_calendar.reminders r JOIN dice_calendar.events e ON e.id=r.event_id
    WHERE r.user_id=$1 AND r.enabled AND e.state='confirmed' AND NOT e.all_day
    AND e.starts_at-make_interval(mins=>r.minutes_before)<=now() AND e.ends_at>now()
    AND NOT EXISTS(SELECT 1 FROM dice_calendar.reminder_acknowledgements a WHERE a.event_id=e.id AND a.user_id=$1 AND a.event_revision=e.revision AND a.reminder_revision=r.revision)
    ORDER BY e.starts_at,e.id LIMIT 501`,[actor]);
   if(rows.length>500)throw fail(422,'Too many due reminders');const items=[];
   for(const r of rows){try{const x=await native(c,actor,r.event_id);await single(c,x);if(x.attendee?.response==='no')continue;items.push({...reminder(r),eventRevision:Number(r.event_revision),title:x.r.title,startsAt:iso(r.starts_at)})}catch(e){if(![403,404,422].includes(e.status))throw e}}
   return {items}
  }),
  acknowledge:(actor,id,input,op)=>tx(c=>command(c,actor,op,'reminder.ack',[id,input],async key=>{
   await ready(c);const x=await native(c,actor,id,true);await single(c,x);
   const r=await one(c,'SELECT * FROM dice_calendar.reminders WHERE event_id=$1 AND user_id=$2 AND enabled',[id,actor]);
   if(!r||Number(x.r.revision)!==rev(input.eventRevision)||Number(r.revision)!==rev(input.reminderRevision))throw conflict();
   const due=await one(c,'SELECT 1 WHERE $1::timestamptz-make_interval(mins=>$2::int)<=now() AND $3::timestamptz>now()',[x.r.starts_at,r.minutes_before,x.r.ends_at]);if(!due||x.attendee?.response==='no')throw conflict();
   await c.query('INSERT INTO dice_calendar.reminder_acknowledgements(event_id,user_id,event_revision,reminder_revision) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,actor,x.r.revision,r.revision]);await bump(c,[actor]);return {ref:{id},value:{acknowledged:true}}
  },async ref=>{await native(c,actor,ref.id);return {acknowledged:true}}))
 }
}
