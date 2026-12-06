import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,date,choice,object} from './validation.mjs';
import {expandRecurrence} from './recurrence-rules.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export async function occurrenceOpsReady(c){return !!(await one(c,"SELECT to_regclass('dice_calendar.occurrence_attendance') IS NOT NULL AS ok")).ok}
export async function resolveOccurrence(c,x,key){
 const k=date(key),s=await one(c,'SELECT * FROM dice_calendar.recurrence_series WHERE event_id=$1',[x.r.id]);if(!s||x.r.state!=='confirmed')throw missing();
 const o=expandRecurrence(s.anchor_time,s.rule,k).find(y=>y.occurrenceKey===k);if(!o)throw missing();
 const e=await one(c,'SELECT * FROM dice_calendar.recurrence_exceptions WHERE event_id=$1 AND occurrence_key=$2',[x.r.id,k]);
 if(e?.state==='cancelled')throw missing();
 return {occurrenceKey:k,eventRevision:Number(x.r.revision),seriesRevision:Number(s.revision),exceptionRevision:Number(e?.revision??0),time:e?.state==='moved'?e.replacement_time:o.time}
}
export function assertOccurrenceVersion(o,d){
 if(rev(d.expectedEventRevision)!==o.eventRevision||rev(d.expectedSeriesRevision)!==o.seriesRevision||rev(d.expectedExceptionRevision,0)!==o.exceptionRevision)throw conflict()
}
const att=(base,r)=>({userId:base.user_id,role:base.role,included:r?.included??true,response:r?.response??base.response,revision:Number(r?.revision??0)});
const rem=r=>r?{enabled:r.enabled,minutesBefore:r.minutes_before,revision:Number(r.revision),acknowledged:r.acknowledged,eventRevision:Number(r.event_revision),seriesRevision:Number(r.series_revision),exceptionRevision:Number(r.exception_revision)}:null;
const current=(r,o)=>!!r&&Number(r.event_revision)===o.eventRevision&&Number(r.series_revision)===o.seriesRevision&&Number(r.exception_revision)===o.exceptionRevision;
export function createOccurrenceOperations(pool,{account,loadEvent,command,record,bump}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function ctx(c,actor,id,key,write=false){await account(c,actor);if(!await occurrenceOpsReady(c))throw fail(503,'Occurrence operations unavailable');const x=await loadEvent(c,uuid(id),actor,write);if(!x.detail)throw missing();const o=await resolveOccurrence(c,x,key);
  const independent=[x.r.organizer_id,x.cal.owner_id].includes(actor)||['detail','edit','manage'].includes(x.p)&&x.r.visibility!=='private';
  if(x.attendee&&!independent&&(await one(c,'SELECT included FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,o.occurrenceKey,actor]))?.included===false)throw write?denied():missing();
  return {x,o}}
 const manages=(x,actor)=>!!x.edit&&[x.r.organizer_id,x.cal.owner_id].includes(actor);
 async function attendance(c,id,k,user){const base=await one(c,"SELECT * FROM dice_calendar.attendees a WHERE event_id=$1 AND user_id=$2 AND to_jsonb(a)->>'removed_at' IS NULL",[id,user]);if(!base)throw missing();return {base,row:await one(c,'SELECT * FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,user])}}
 async function get(c,actor,id,key){
  const {x,o}=await ctx(c,actor,id,key);const {rows}=await c.query("SELECT a.*,o.included,o.response AS override_response,o.revision AS override_revision FROM dice_calendar.attendees a LEFT JOIN dice_calendar.occurrence_attendance o ON o.event_id=a.event_id AND o.user_id=a.user_id AND o.occurrence_key=$2 WHERE a.event_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL ORDER BY a.user_id",[id,key]);
  const guests=rows.map(r=>att(r,r.override_revision==null?null:{included:r.included,response:r.override_response,revision:r.override_revision}));
  const r=await one(c,'SELECT * FROM dice_calendar.occurrence_reminders WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,key,actor]);
  return {...o,canManage:manages(x,actor),ownAttendance:guests.find(g=>g.userId===actor)??null,attendees:guests,reminder:r?{...rem(r),stale:!current(r,o)}:null}
 }
 async function personalAllowed(c,actor,x,o){
  if(manages(x,actor))return;
  if(!x.attendee)throw denied();
  const {base,row}=await attendance(c,x.r.id,o.occurrenceKey,actor),a=att(base,row);
  if(!a.included||a.response==='no')throw denied()
 }
 return {
  get:(actor,id,k)=>tx(c=>get(c,actor,id,k)),
  setAttendance:(actor,id,k,d,op)=>tx(c=>command(c,actor,op,'occurrence.attendance',[id,k,d],async key=>{
   const {x,o}=await ctx(c,actor,id,k,true);assertOccurrenceVersion(o,d);object(d);
   const user=d.userId??actor;if(typeof user!=='string')throw bad();await account(c,user);
   const {base,row}=await attendance(c,id,k,user),before=att(base,row);if(rev(d.expectedRevision,0)!==before.revision)throw conflict();
   let included=before.included,response=row?.response??null;
   if(Object.hasOwn(d,'included')){if(!manages(x,actor)||typeof d.included!=='boolean'||Object.hasOwn(d,'response'))throw denied();included=d.included;if(!included)response=null}
   else {if(user!==actor||!included)throw denied();response=choice(d.response,['yes','no','maybe'])}
   const r=await one(c,'INSERT INTO dice_calendar.occurrence_attendance(event_id,occurrence_key,user_id,included,response) VALUES($1,$2,$3,$4,$5) ON CONFLICT(event_id,occurrence_key,user_id) DO UPDATE SET included=EXCLUDED.included,response=EXCLUDED.response,revision=dice_calendar.occurrence_attendance.revision+1 RETURNING *',[id,k,user,included,response]);
   const value=att(base,r);await record(c,actor,key,x.cal,x.r,'occurrence.attendance_changed',{occurrenceKey:k,before,after:value});return {ref:{id,k,user},value}
  },async ref=>{await ctx(c,actor,ref.id,ref.k);const {base,row}=await attendance(c,ref.id,ref.k,ref.user);return att(base,row)})),
  setReminder:(actor,id,k,d,op)=>tx(c=>command(c,actor,op,'occurrence.reminder',[id,k,d],async key=>{
   const {x,o}=await ctx(c,actor,id,k,true);assertOccurrenceVersion(o,d);await personalAllowed(c,actor,x,o);
   if(o.time.allDay||typeof d.enabled!=='boolean'||!Number.isSafeInteger(d.minutesBefore)||d.minutesBefore<0||d.minutesBefore>10080)throw bad();
   const prior=await one(c,'SELECT * FROM dice_calendar.occurrence_reminders WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,actor]);if(rev(d.expectedRevision,0)!==Number(prior?.revision??0))throw conflict();
   const r=await one(c,'INSERT INTO dice_calendar.occurrence_reminders(event_id,occurrence_key,user_id,event_revision,series_revision,exception_revision,enabled,minutes_before) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(event_id,occurrence_key,user_id) DO UPDATE SET event_revision=EXCLUDED.event_revision,series_revision=EXCLUDED.series_revision,exception_revision=EXCLUDED.exception_revision,enabled=EXCLUDED.enabled,minutes_before=EXCLUDED.minutes_before,revision=dice_calendar.occurrence_reminders.revision+1,acknowledged=false RETURNING *',[id,k,actor,o.eventRevision,o.seriesRevision,o.exceptionRevision,d.enabled,d.minutesBefore]);
   await bump(c,[actor]);return {ref:{id,k},value:rem(r)}
  },async ref=>{const v=await get(c,actor,ref.id,ref.k);return v.reminder})),
  due:actor=>tx(async c=>{
   await account(c,actor);if(!await occurrenceOpsReady(c))return {items:[]};const {rows}=await c.query('SELECT *,occurrence_key::text AS key FROM dice_calendar.occurrence_reminders WHERE user_id=$1 AND enabled AND NOT acknowledged ORDER BY occurrence_key LIMIT 501',[actor]);if(rows.length>500)throw fail(422,'Narrow reminder scope');
   const items=[];for(const r of rows){try{const {x,o}=await ctx(c,actor,r.event_id,r.key);await personalAllowed(c,actor,x,o);if(!current(r,o)||o.time.allDay)continue;if(await one(c,'SELECT 1 WHERE $1::timestamptz-make_interval(mins=>$2::int)<=now() AND $3::timestamptz>now()',[o.time.startsAt,r.minutes_before,o.time.endsAt]))items.push({...rem(r),eventId:r.event_id,occurrenceKey:r.key,title:x.r.title,startsAt:o.time.startsAt})}catch(e){if(![403,404].includes(e.status))throw e}}return {items}
  }),
  acknowledge:(actor,id,k,d,op)=>tx(c=>command(c,actor,op,'occurrence.reminder_ack',[id,k,d],async key=>{
   const {x,o}=await ctx(c,actor,id,k,true);await personalAllowed(c,actor,x,o);
   const r=await one(c,'SELECT * FROM dice_calendar.occurrence_reminders WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,actor]);
   if(!current(r,o)||!r.enabled||r.acknowledged||rev(d.expectedRevision)!==Number(r.revision)||o.time.allDay)throw conflict();
   if(!await one(c,'SELECT 1 WHERE $1::timestamptz-make_interval(mins=>$2::int)<=now() AND $3::timestamptz>now()',[o.time.startsAt,r.minutes_before,o.time.endsAt]))throw conflict();
   await c.query('UPDATE dice_calendar.occurrence_reminders SET acknowledged=true,revision=revision+1 WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,actor]);await bump(c,[actor]);return {ref:{id,k},value:{acknowledged:true}}
  },async ref=>{await ctx(c,actor,ref.id,ref.k);return {acknowledged:true}}))
 }
}
