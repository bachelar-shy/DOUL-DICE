import {calendarProjectPredicate,calendarSelectionPredicate} from './project-scope.mjs';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,date,time,object,fingerprint} from './validation.mjs';
import {anchorDay,expandRecurrence,ruleFor,intersects,addDays,occurrenceOn,projectionStart} from './recurrence-rules.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const exceptionDto=r=>r?{occurrenceKey:String(r.occurrence_key).slice(0,10),state:r.state,time:r.replacement_time,revision:Number(r.revision)}:null;
const seriesDto=r=>({eventId:r.event_id,sourceRevision:Number(r.source_revision),revision:Number(r.revision),rule:r.rule,anchorTime:r.anchor_time});
function canonicalTime(t){
 const v=time(t);
 return v.all_day?{allDay:true,zone:v.zone,startDate:v.start_date,endDateExclusive:v.end_date}:{allDay:false,zone:v.zone,startsAt:v.starts_at,endsAt:v.ends_at}
}
export async function recurrenceReady(c){return !!(await one(c,"SELECT to_regclass('dice_calendar.recurrence_series') IS NOT NULL AS ready")).ready}
export async function hasSeries(c,id){return await recurrenceReady(c)&&!!await one(c,'SELECT 1 FROM dice_calendar.recurrence_series WHERE event_id=$1',[id])}
export function createCalendarRecurrence(pool,{loadEvent,eventDto,account,bump,audience}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function source(c,actor,id,write=false){
  await account(c,actor);
  if(!await recurrenceReady(c))throw fail(503,'Recurrence unavailable');
  const x=await loadEvent(c,uuid(id),actor,write);
  if(!x.detail||x.r.state!=='confirmed')throw missing();
  if(write&&(!x.edit||![x.r.organizer_id,x.cal.owner_id].includes(actor)))throw denied();
  return x
 }
 async function series(c,id,lock=false){const r=await one(c,'SELECT * FROM dice_calendar.recurrence_series WHERE event_id=$1'+(lock?' FOR UPDATE':''),[id]);if(!r)throw missing();return r}
 async function get(c,actor,id){
  const x=await source(c,actor,id),s=await series(c,id);
  const independent=[x.r.organizer_id,x.cal.owner_id].includes(actor)||['detail','edit','manage'].includes(x.p)&&x.r.visibility!=='private';
  let exceptions=(await c.query('SELECT event_id,occurrence_key::text AS occurrence_key,state,replacement_time,revision FROM dice_calendar.recurrence_exceptions WHERE event_id=$1 ORDER BY occurrence_key',[id])).rows;
  if(x.attendee&&!independent&&(await one(c,"SELECT to_regclass('dice_calendar.occurrence_attendance') IS NOT NULL AS ok")).ok){
   const excluded=new Set((await c.query('SELECT occurrence_key::text AS k FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND user_id=$2 AND NOT included',[id,actor])).rows.map(r=>r.k));
   exceptions=exceptions.filter(r=>!excluded.has(r.occurrence_key))
  }
  return {...seriesDto(s),exceptions:exceptions.map(exceptionDto)}
 }
 async function apply(c,actor,x,key,kind,data,work,replay){
  key=uuid(key);await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['calendar:'+actor+':'+key]);
  const hash=fingerprint([kind,x.r.id,data]),old=await one(c,'SELECT fingerprint,result FROM dice_calendar.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,key]);
  if(old){if(old.fingerprint!==hash)throw conflict();return replay(old.result)}
  const result=await work();
  await c.query('INSERT INTO dice_calendar.recurrence_history(event_id,actor_id,operation_id,kind,before_state,after_state) VALUES($1,$2,$3,$4,$5,$6)',[x.r.id,actor,key,kind,result.before===null?null:JSON.stringify(result.before),JSON.stringify(result.value)]);
  await c.query('INSERT INTO dice_calendar.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,key,hash,JSON.stringify(result.ref)]);
  await bump(c,await audience(c,x.cal,x.r.id));
  return result.value
 }
 // Shared series insertion, invoked only inside an existing authorized transaction.
 async function insertSeries(c,actor,x,rawRule){
   const id=x.r.id;
   if(await one(c,'SELECT 1 FROM dice_calendar.recurrence_series WHERE event_id=$1',[id]))throw conflict();
   if((await one(c,"SELECT to_regclass('dice_calendar.resource_bookings') IS NOT NULL AS ready")).ready){if(await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE event_id=$1 AND released_at IS NULL',[id])||await one(c,'SELECT 1 FROM dice_calendar.reminders WHERE event_id=$1 AND enabled',[id]))throw fail(422,'Release bookings and disable reminders before adding recurrence')}
   const anchor=canonicalTime(eventDto(x.r).time),rule=ruleFor(rawRule,anchor);
   if(rule.count!==null&&expandRecurrence(anchor,rule,addDays(anchorDay(anchor),3660)).length!==rule.count)throw fail(422,'Repeat count exceeds supported ten-year horizon');
   const r=await one(c,'INSERT INTO dice_calendar.recurrence_series(event_id,source_revision,rule,anchor_time,created_by) VALUES($1,$2,$3,$4,$5) RETURNING *',[id,x.r.revision,JSON.stringify(rule),JSON.stringify(anchor),actor]);
   return seriesDto(r)
 }
 // Internal only: event.create owns the one command receipt and writes the
 // native event version first (the series has a foreign key to that version).
 async function createInitial(c,actor,id,rawRule,operation){
  const x=await source(c,actor,id,true);
  if(Number(x.r.revision)!==1||x.r.created_by!==actor||x.r.organizer_id!==actor)throw denied();
  const value=await insertSeries(c,actor,x,rawRule);
  await c.query('INSERT INTO dice_calendar.recurrence_history(event_id,actor_id,operation_id,kind,before_state,after_state) VALUES($1,$2,$3,$4,NULL,$5)',[id,actor,uuid(operation),'recurrence.create',JSON.stringify(value)]);
  return value
 }
 async function create(actor,id,data,key){return tx(async c=>{
  const x=await source(c,actor,id,true),d=object(data);
  return apply(c,actor,x,key,'recurrence.create',d,async()=>{
   if(rev(d.expectedRevision)!==Number(x.r.revision))throw conflict();
   return {before:null,value:await insertSeries(c,actor,x,d.rule),ref:{id}}
  },ref=>get(c,actor,ref.id))
 })}
 async function update(actor,id,data,op){return tx(async c=>{
  const x=await source(c,actor,id,true),d=object(data);
  return apply(c,actor,x,op,'recurrence.update',d,async()=>{
   if(!(await one(c,"SELECT to_regclass('dice_calendar.recurrence_rule_updates') IS NOT NULL AS ready")).ready)throw fail(503,'Rule update unavailable');
   const s=await series(c,id);
   if(rev(d.expectedSeriesRevision)!==Number(s.revision)||rev(d.expectedEventRevision)!==Number(x.r.revision))throw conflict();
   const rule=ruleFor(d.rule,s.anchor_time),all=rule.forever?[]:expandRecurrence(s.anchor_time,rule,addDays(anchorDay(s.anchor_time),3660));
   if(rule.count!==null&&all.length!==rule.count)throw fail(422,'Repeat count exceeds supported horizon');
   const keys=new Set(all.map(o=>o.occurrenceKey)),hasKey=k=>rule.forever?!!occurrenceOn(s.anchor_time,rule,k):keys.has(k);
   if((await one(c,"SELECT to_regclass('dice_calendar.series_splits') IS NOT NULL AS ok")).ok){
    const boundary=await one(c,'SELECT split_key::text AS k FROM dice_calendar.series_splits WHERE original_event_id=$1',[id]);
    if(boundary&&(rule.forever||all.some(o=>o.occurrenceKey>=boundary.k)))throw fail(422,'Rule crosses an immutable split boundary')
   }
   const exceptions=(await c.query('SELECT occurrence_key::text AS key FROM dice_calendar.recurrence_exceptions WHERE event_id=$1',[id])).rows;
   if(exceptions.some(e=>!hasKey(e.key)))throw fail(422,'Rule would orphan existing occurrence history');
   if((await one(c,"SELECT to_regclass('dice_calendar.occurrence_attendance') IS NOT NULL AS ok")).ok){
    const used=(await c.query('SELECT occurrence_key::text AS key FROM dice_calendar.occurrence_attendance WHERE event_id=$1 UNION SELECT occurrence_key::text FROM dice_calendar.occurrence_reminders WHERE event_id=$1',[id])).rows;
    if(used.some(e=>!hasKey(e.key)))throw fail(422,'Rule would orphan attendance or reminders');
    if(await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE event_id=$1 AND released_at IS NULL',[id]))throw fail(422,'Release occurrence bookings before changing recurrence');
   }

   if(fingerprint(rule)===fingerprint(s.rule))throw conflict();
   const r=await one(c,'UPDATE dice_calendar.recurrence_series SET rule=$2,revision=revision+1 WHERE event_id=$1 RETURNING *',[id,JSON.stringify(rule)]);
   return {before:seriesDto(s),value:seriesDto(r),ref:{id}}
  },ref=>get(c,actor,ref.id))
 })}
 async function exception(actor,id,keyDate,data,op){return tx(async c=>{
  const x=await source(c,actor,id,true),d=object(data),k=date(keyDate);
  return apply(c,actor,x,op,'recurrence.exception',[k,d],async()=>{
   const s=await series(c,id);
   if(rev(d.expectedSeriesRevision)!==Number(s.revision)||rev(d.expectedEventRevision)!==Number(x.r.revision))throw conflict();
   if(!occurrenceOn(s.anchor_time,s.rule,k))throw missing();
   if(!['cancelled','moved','original'].includes(d.state))throw bad();
   const prior=await one(c,'SELECT event_id,occurrence_key::text AS occurrence_key,state,replacement_time,revision FROM dice_calendar.recurrence_exceptions WHERE event_id=$1 AND occurrence_key=$2 FOR UPDATE',[id,k]);
   if(rev(d.expectedRevision,0)!==Number(prior?.revision??0)||!prior&&d.state==='original')throw conflict();
   if((await one(c,"SELECT to_regclass('dice_calendar.occurrence_attendance') IS NOT NULL AS ok")).ok&&await one(c,'SELECT 1 FROM dice_calendar.resource_bookings WHERE event_id=$1 AND occurrence_key=$2 AND released_at IS NULL',[id,k]))throw fail(422,'Release occurrence bookings before changing this occurrence');
   const nextTime=d.state==='moved'?canonicalTime(d.time):null;
   if(d.state!=='moved'&&d.time!=null||nextTime&&(nextTime.allDay!==s.anchor_time.allDay||nextTime.zone!==s.anchor_time.zone))throw bad();
   if(nextTime&&Math.abs((Date.parse(anchorDay(nextTime))-Date.parse(k))/86400000)>366)throw bad('Occurrence move exceeds one year');
   if(prior&&prior.state===d.state&&fingerprint(prior.replacement_time)===fingerprint(nextTime))throw conflict();
   const r=await one(c,'INSERT INTO dice_calendar.recurrence_exceptions(event_id,occurrence_key,state,replacement_time) VALUES($1,$2,$3,$4) ON CONFLICT(event_id,occurrence_key) DO UPDATE SET state=EXCLUDED.state,replacement_time=EXCLUDED.replacement_time,revision=dice_calendar.recurrence_exceptions.revision+1 RETURNING event_id,occurrence_key::text AS occurrence_key,state,replacement_time,revision',[id,k,d.state,nextTime?JSON.stringify(nextTime):null]);
   return {before:exceptionDto(prior),value:exceptionDto(r),ref:{id,key:k}}
  },async ref=>{const r=await one(c,'SELECT event_id,occurrence_key::text AS occurrence_key,state,replacement_time,revision FROM dice_calendar.recurrence_exceptions WHERE event_id=$1 AND occurrence_key=$2',[ref.id,ref.key]);if(!r)throw missing();return exceptionDto(r)})
 })}
 async function list(c,actor,{start,end,zone,calendarIds,projectFilter=null,invitationMode='off'}){
  if(!await recurrenceReady(c))return [];
  const {rows}=await c.query(`SELECT s.* FROM dice_calendar.recurrence_series s JOIN dice_calendar.events e ON e.id=s.event_id JOIN dice_calendar.calendars cal ON cal.id=e.calendar_id
  WHERE e.state='confirmed' AND cal.archived_at IS NULL
  AND (cal.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members pm WHERE pm.project_id=cal.project_id AND pm.user_id=$1))
  AND ${calendarSelectionPredicate(2,invitationMode)}
  AND (cal.owner_id=$1 OR EXISTS(SELECT 1 FROM dice_calendar.calendar_grants g WHERE g.calendar_id=cal.id AND g.user_id=$1 AND g.revoked_at IS NULL) OR EXISTS(SELECT 1 FROM dice_calendar.attendees a WHERE a.event_id=e.id AND a.user_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL))
  ${projectFilter?.enabled?calendarProjectPredicate(1,3):""} ORDER BY e.id LIMIT 101`,projectFilter?.enabled?[actor,calendarIds,projectFilter.projectId]:[actor,calendarIds]);
  if(rows.length>100)throw fail(422,'Narrow recurring calendar selection');
  const out=[];
  for(const s of rows){
   let x;try{x=await loadEvent(c,s.event_id,actor)}catch(e){if([403,404].includes(e.status))continue;throw e}
   if(!x.detail&&x.r.availability!=='busy')continue;
   // Include moved occurrences outside the nominal query dates, without clones.
   const exceptions=(await c.query('SELECT event_id,occurrence_key::text AS occurrence_key,state,replacement_time,revision FROM dice_calendar.recurrence_exceptions WHERE event_id=$1 ORDER BY occurrence_key LIMIT 1001',[s.event_id])).rows;
   if(exceptions.length>1000)throw fail(422,'Too many recurrence exceptions');
   const overrides=new Map(exceptions.map(r=>[r.occurrence_key,r]));
   // Two days account for viewer/event timezone boundary; moved rows are checked separately.
   const last=addDays(end,2),occurrences=expandRecurrence(s.anchor_time,s.rule,last,{from:projectionStart(s.anchor_time,start)}),seen=new Set();
   const attendance=await one(c,"SELECT to_regclass('dice_calendar.occurrence_attendance') IS NOT NULL AS ok");
   const mine=x.attendee&&attendance.ok?new Map((await c.query('SELECT occurrence_key::text AS k,included,response FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND user_id=$2',[s.event_id,actor])).rows.map(a=>[a.k,a])):new Map();
   function append(k,t,r){
    if(!intersects(t,start,end,zone))return;
    const own=mine.get(k),organizer=[x.r.organizer_id,x.cal.owner_id].includes(actor);
    const calendarDetail=organizer||['detail','edit','manage'].includes(x.p)&&x.r.visibility!=='private';
    const independentCalendar=organizer||!!x.p;
    const excluded=own?.included===false;
    if(excluded&&(!independentCalendar||invitationMode==='only'||invitationMode==='include'&&!calendarIds.includes(x.cal.id)))return;
    const detail=excluded?calendarDetail:x.detail;
    // An occurrence exclusion removes the invitation's detail grant. Only
    // independently authorized calendar access remains, including busy-only.
    if(!detail&&(projectFilter?.enabled||x.r.availability!=='busy'))return;
    if(detail)out.push({...eventDto(x.r),time:t,kind:'event',myResponse:own?.included===false?null:own?.response??x.attendee?.response??null,occurrenceKey:k,occurrenceId:s.event_id+':'+k,seriesRevision:Number(s.revision),exceptionRevision:Number(r?.revision??0),canEdit:false,canEditOccurrence:!!x.edit&&[x.r.organizer_id,x.cal.owner_id].includes(actor)});
    else out.push({kind:'busy',time:t,availability:x.r.availability});
    if(out.length>500)throw fail(422,'Narrow recurring date range')
   }
   for(const o of occurrences){seen.add(o.occurrenceKey);const r=overrides.get(o.occurrenceKey);if(r?.state==='cancelled')continue;append(o.occurrenceKey,r?.state==='moved'?r.replacement_time:o.time,r)}
   for(const r of exceptions){if(r.state==='moved'&&!seen.has(r.occurrence_key))append(r.occurrence_key,r.replacement_time,r)}
  }
  return out
 }
 return {ready:()=>recurrenceReady(pool),get:(actor,id)=>tx(c=>get(c,actor,id)),create,createInitial,update,exception,list}
}
