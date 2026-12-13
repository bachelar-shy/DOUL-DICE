import {createBookingOffers} from './booking-offers.mjs';
import {splitRecurrencePlan} from './recurrence-rules.mjs';
import {calendarSelectionPredicate} from './project-scope.mjs';
import {validateViewOptions} from './view-options.mjs';
import {calendarProjectFilter,calendarProjectPredicate} from './project-scope.mjs';
import {exportCalendarProjection} from './ical-export.mjs';
import {resolveOccurrence,assertOccurrenceVersion,createOccurrenceOperations,occurrenceOpsReady} from './occurrence-operations.mjs';
import {createResourceApproval} from './resource-approval.mjs';
import {withPgTransaction} from '../postgres-workspace.mjs';
import {createResourceReminderService,resourceReady,activeBooking,enabledReminder} from './resource-reminder-service.mjs';
import {createCalendarRecurrence,recurrenceReady,hasSeries} from './recurrence-service.mjs';
import {fail,bad,denied,missing,conflict,object,uuid,string,choice,rev,zone,time,range,fingerprint} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const iso=x=>x==null?null:new Date(x).toISOString();
const date=x=>x==null?null:String(x).slice(0,10);
const eventCols="e.*,e.start_date::text AS start_date,e.end_date::text AS end_date";
const calDto=(r,permission)=>({id:r.id,ownerId:r.owner_id,kind:r.kind,projectId:r.project_id,name:r.name,zone:r.zone,revision:Number(r.revision),permission});
function eventDto(r){return {id:r.id,calendarId:r.calendar_id,organizerId:r.organizer_id,title:r.title,description:r.description,location:r.location,visibility:r.visibility,availability:r.availability,state:r.state,time:r.all_day?{allDay:true,zone:r.zone,startDate:date(r.start_date),endDateExclusive:date(r.end_date)}:{allDay:false,zone:r.zone,startsAt:iso(r.starts_at),endsAt:iso(r.ends_at)},revision:Number(r.revision)}}
function busyDto(r){const {time,availability}=eventDto(r);return {kind:'busy',time,availability}}
async function account(c,id){if(typeof id!=='string'||!await one(c,'SELECT 1 FROM public.employee_profiles WHERE user_id=$1 AND enabled=1',[id]))throw denied()}
async function project(c,id,actor,write=false){if(!id)return;const p=await one(c,'SELECT p.archived_at,m.role FROM dice_tasks.projects p JOIN dice_tasks.project_members m ON m.project_id=p.id WHERE p.id=$1 AND m.user_id=$2',[id,actor]);if(!p||write&&p.archived_at)throw denied()}
async function permission(c,r,actor,write=false){await project(c,r.project_id,actor,write);if(r.archived_at)throw missing();if(r.owner_id===actor)return 'manage';const g=await one(c,'SELECT permission FROM dice_calendar.calendar_grants WHERE calendar_id=$1 AND user_id=$2 AND revoked_at IS NULL',[r.id,actor]);return g?.permission??null}
async function calendar(c,id,actor,write=false){const r=await one(c,'SELECT * FROM dice_calendar.calendars WHERE id=$1'+(write?' FOR UPDATE':''),[uuid(id)]);if(!r)throw missing();const p=await permission(c,r,actor,write);if(!p)throw missing();return {r,p}}
export async function loadEvent(c,id,actor,write=false){
 const initial=await one(c,'SELECT calendar_id FROM dice_calendar.events WHERE id=$1',[uuid(id)]);if(!initial)throw missing();
 // Calendar lock serializes edits and grant changes. Revalidate after lock acquisition.
 const cal=await one(c,'SELECT * FROM dice_calendar.calendars WHERE id=$1'+(write?' FOR UPDATE':''),[initial.calendar_id]);if(!cal||cal.archived_at)throw missing();
 const r=await one(c,'SELECT '+eventCols+' FROM dice_calendar.events e WHERE e.id=$1'+(write?' FOR UPDATE OF e':''),[id]);
 if(!r)throw missing();
 let p=null;try{p=await permission(c,cal,actor,write)}catch(e){if(e.status!==403)throw e;throw missing()}
 const attendee=await one(c,"SELECT user_id,role,response,revision FROM dice_calendar.attendees a WHERE event_id=$1 AND user_id=$2 AND to_jsonb(a)->>'removed_at' IS NULL",[id,actor]);
 if(!p&&!attendee)throw missing();
 const own=r.organizer_id===actor||cal.owner_id===actor;
 const detail=own||!!attendee||p&&p!=='busy'&&r.visibility!=='private';
 const edit=own||p==='edit'&&r.visibility!=='private';
 return {r,cal,p,attendee,detail,edit}
}
async function attendeeLifecycleReady(c){return !!(await one(c,"SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dice_calendar' AND table_name='attendees' AND column_name='removed_at') AS ok")).ok}
async function eventDetail(c,id,actor){const x=await loadEvent(c,id,actor);if(!x.detail||x.r.state==='cancelled'&&x.r.organizer_id!==actor&&x.cal.owner_id!==actor)throw missing();return {...eventDto(x.r),canManageRecurrence:!!x.edit&&[x.r.organizer_id,x.cal.owner_id].includes(actor),canTransferOrganizer:x.r.organizer_id===actor,canManageAttendees:!!x.edit&&[x.r.organizer_id,x.cal.owner_id].includes(actor)&&x.r.state==='confirmed'&&await attendeeLifecycleReady(c)&&!await hasSeries(c,id),canManageSeriesAttendees:!!x.edit&&[x.r.organizer_id,x.cal.owner_id].includes(actor)&&x.r.state==='confirmed'&&await attendeeLifecycleReady(c)&&await hasSeries(c,id),attendees:(await c.query("SELECT user_id AS \"userId\",role,response,revision::int FROM dice_calendar.attendees a WHERE event_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL ORDER BY user_id",[id])).rows,canEdit:!!x.edit}}
async function bump(c,ids){for(const id of [...new Set(ids)].sort())await c.query('INSERT INTO public.dice_core_stream(user_id,revision) VALUES($1,1) ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1',[id])}
async function audience(c,cal,eventId){return [cal.owner_id,...(await c.query('SELECT user_id FROM dice_calendar.calendar_grants WHERE calendar_id=$1 AND revoked_at IS NULL',[cal.id])).rows.map(x=>x.user_id),...(eventId?(await c.query("SELECT user_id FROM dice_calendar.attendees a WHERE event_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL",[eventId])).rows.map(x=>x.user_id):[])]}
async function record(c,actor,op,cal,event,kind,details){await c.query('INSERT INTO dice_calendar.activity(actor_id,operation_id,calendar_id,event_id,kind,details) VALUES($1,$2,$3,$4,$5,$6)',[actor,op,cal.id,event?.id??null,kind,JSON.stringify(details)]);if(event&&['event.created','event.updated','event.cancelled'].includes(kind))await c.query('INSERT INTO dice_calendar.event_versions(event_id,revision,actor_id,snapshot) VALUES($1,$2,$3,$4)',[event.id,event.revision,actor,JSON.stringify(eventDto(event))]);await bump(c,await audience(c,cal,event?.id))}
async function command(c,actor,op,action,payload,work,replay){
 await account(c,actor);op=uuid(op);
 // Module-local operation receipt; replay never returns private cached content.
 await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['calendar:'+actor+':'+op]);
 const fp=fingerprint([action,payload]),old=await one(c,'SELECT fingerprint,result FROM dice_calendar.command_receipts WHERE actor_id=$1 AND operation_id=$2',[actor,op]);
 if(old){if(old.fingerprint!==fp)throw conflict();return replay(old.result)}
 const r=await work(op);await c.query('INSERT INTO dice_calendar.command_receipts(actor_id,operation_id,fingerprint,result) VALUES($1,$2,$3,$4)',[actor,op,fp,JSON.stringify(r.ref)]);return r.value
}
function eventInput(data){object(data);if(data.recurrence!=null||data.repeatRule!=null||data.resources?.length||data.meeting!=null||data.notifyGuests===true)throw fail(422,'Feature not available in this increment');return {title:string(data.title,300),description:string(data.description??'',10000,0),location:string(data.location??'',500,0),visibility:choice(data.visibility??'default',['default','private']),availability:choice(data.availability??'busy',['busy','free']),...time(data.time)}}
function attendees(raw){if(raw===undefined)return [];if(!Array.isArray(raw)||raw.length>50)throw bad();const v=raw.map(x=>({userId:string(object(x).userId,200),role:choice(x.role??'required',['required','optional'])}));if(new Set(v.map(x=>x.userId)).size!==v.length)throw bad();return v}
const values=x=>[x.title,x.description,x.location,x.visibility,x.availability,x.all_day,x.zone,x.starts_at,x.ends_at,x.start_date,x.end_date];
export function createPostgresCalendar(pool,{authorizeResourceAdmin=null}={}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 const read=(actor,fn)=>tx(async c=>{await account(c,actor);return fn(c)});
 const recurrence=createCalendarRecurrence(pool,{loadEvent,eventDto,account,bump,audience});
 async function preferenceReady(c){if(!(await one(c,"SELECT to_regclass('dice_calendar.view_preferences') IS NOT NULL AS ready")).ready)throw fail(503,'Calendar preferences unavailable')}
 const prefDto=r=>r?{zone:r.zone,defaultView:r.default_view,revision:Number(r.revision),...(r.display_options?{options:r.display_options}:{})}:{zone:null,defaultView:'week',revision:0};
 const transferDto=r=>({id:r.id,eventId:r.event_id,sourceRevision:Number(r.source_revision),fromUserId:r.from_user_id,toUserId:r.to_user_id,state:r.state,revision:Number(r.revision)});
 async function transfer(c,actor,id){await preferenceReady(c);const r=await one(c,'SELECT * FROM dice_calendar.organizer_transfers WHERE id=$1',[uuid(id)]);if(!r||![r.from_user_id,r.to_user_id].includes(actor))throw missing();const x=await loadEvent(c,r.event_id,actor);if(!x.detail)throw missing();return r}
 async function referenceReady(c){if(!(await one(c,"SELECT to_regclass('dice_calendar.event_references') IS NOT NULL AS ok")).ok)throw fail(503,'Event references unavailable')}
 // A reference is never a capability to read a private event. Both issuer and
 // recipient must independently retain current native detail rights.
 async function referenceSource(c,actor,id,k){
  await account(c,actor);const x=await loadEvent(c,id,actor);
  if(!x.detail||x.r.state!=='confirmed')throw missing();
  if(k==null){if(await hasSeries(c,id))throw missing();return {x,occurrence:null}}
  const occurrence=await resolveOccurrence(c,x,k);
  const independent=[x.r.organizer_id,x.cal.owner_id].includes(actor)||['detail','edit','manage'].includes(x.p)&&x.r.visibility!=='private';
  if(x.attendee&&!independent&&await occurrenceOpsReady(c)&&(await one(c,'SELECT included FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,actor]))?.included===false)throw missing();
  return {x,occurrence}
 }
 const referenceDto=r=>({id:r.id,eventId:r.event_id,occurrenceKey:r.occurrence_key??null,expiresAt:iso(r.expires_at),revoked:!!r.revoked_at,grantsAccess:false});
 async function referenceRow(c,id){await referenceReady(c);const r=await one(c,'SELECT *,occurrence_key::text AS occurrence_key FROM dice_calendar.event_references WHERE id=$1',[uuid(id)]);if(!r)throw missing();return r}
 function referenceCurrent(r,source){const {x,occurrence:o}=source;return Number(r.source_revision)===Number(x.r.revision)&&Number(r.series_revision??0)===(o?.seriesRevision??0)&&Number(r.exception_revision??0)===(o?.exceptionRevision??0)}
 async function referenceValue(c,actor,id){
  const r=await referenceRow(c,id);
  if(r.revoked_at||!await one(c,'SELECT 1 WHERE now()<$1::timestamptz',[r.expires_at]))throw missing();
  try{
   const issuer=await referenceSource(c,r.created_by,r.event_id,r.occurrence_key);
   const viewer=r.created_by===actor?issuer:await referenceSource(c,actor,r.event_id,r.occurrence_key);
   if(!referenceCurrent(r,issuer)||!referenceCurrent(r,viewer))throw missing();
   const e=await eventDetail(c,r.event_id,actor),o=viewer.occurrence;
   // Do not expose issuer identity or arbitrary reference lists to the recipient.
   return {id:r.id,event:{...e,...(o?{kind:'event',time:o.time,occurrenceKey:o.occurrenceKey,seriesRevision:o.seriesRevision,exceptionRevision:o.exceptionRevision,canEdit:false,canEditOccurrence:!!viewer.x.edit&&[viewer.x.r.organizer_id,viewer.x.cal.owner_id].includes(actor)}:{})},expiresAt:iso(r.expires_at),grantsAccess:false}
  }catch(e){if([403,404,409,422].includes(e.status))throw missing();throw e}
 }
 async function eventsInRange(c,actor,q){
   const [start,end,z]=range(q);const ids=q.calendarIds??[];if(!Array.isArray(ids)||ids.length>100)throw bad();
   const recurrenceEnabled=await recurrenceReady(c);
   const invitationMode=choice(q.invitationMode??'off',['off','include','only']),selection=calendarSelectionPredicate(5,invitationMode),projectFilter=await calendarProjectFilter(c,actor,q),args=[actor,start,end,z,ids.map(uuid)];if(projectFilter.enabled)args.push(projectFilter.projectId);
   const {rows}=await c.query("SELECT "+eventCols+" FROM dice_calendar.events e JOIN dice_calendar.calendars cal ON cal.id=e.calendar_id WHERE e.state='confirmed' AND cal.archived_at IS NULL AND (cal.project_id IS NULL OR EXISTS(SELECT 1 FROM dice_tasks.project_members pm WHERE pm.project_id=cal.project_id AND pm.user_id=$1)) AND "+selection+" AND (cal.owner_id=$1 OR EXISTS(SELECT 1 FROM dice_calendar.calendar_grants g WHERE g.calendar_id=cal.id AND g.user_id=$1 AND g.revoked_at IS NULL) OR EXISTS(SELECT 1 FROM dice_calendar.attendees a WHERE a.event_id=e.id AND a.user_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL)) AND ((e.all_day AND e.start_date<$3::date AND e.end_date>$2::date) OR (NOT e.all_day AND e.starts_at<($3::date::timestamp AT TIME ZONE $4) AND e.ends_at>($2::date::timestamp AT TIME ZONE $4))) "+(recurrenceEnabled?" AND NOT EXISTS(SELECT 1 FROM dice_calendar.recurrence_series s WHERE s.event_id=e.id)":"")+(projectFilter.enabled?calendarProjectPredicate(1,6):"")+" ORDER BY COALESCE(e.starts_at,e.start_date::timestamp AT TIME ZONE $4),e.id LIMIT 501",args);
   if(rows.length>500)throw fail(422,'Narrow calendar range');const out=[];
   for(const r of rows){try{const x=await loadEvent(c,r.id,actor);if(x.detail)out.push({...eventDto(r),kind:'event',myResponse:x.attendee?.response??null,canEdit:!!x.edit});else if(r.availability==='busy')out.push(busyDto(r))}catch(e){if(![403,404].includes(e.status))throw e}}
   if(recurrenceEnabled)out.push(...await recurrence.list(c,actor,{start,end,zone:z,calendarIds:ids.map(uuid),projectFilter,invitationMode}));
   if(out.length>500)throw fail(422,'Narrow calendar range');
   return {events:out}

 }
 const createEvent=(actor,id,data,op,guard=null)=>tx(c=>command(c,actor,op,guard?'event.reviewed_create':'event.create',guard?[id,data,guard.fingerprint]:[id,data],async key=>{
   const {r,p}=await calendar(c,id,actor,true);if(!['edit','manage'].includes(p))throw denied();if(guard)await guard.before(c,{calendar:r,permission:p});
   object(data);if(data.repeatRule!=null&&(guard||data.reminderMinutes!=null))throw fail(422,'Initial recurrence requires direct creation without personal reminder');
   const d=eventInput({...data,repeatRule:undefined}),a=attendees(data.attendees);for(const g of a){if(g.userId===actor)throw bad();await account(c,g.userId);if(r.project_id)await project(c,r.project_id,g.userId)}
   const e=await one(c,'INSERT INTO dice_calendar.events(calendar_id,organizer_id,created_by,title,description,location,visibility,availability,all_day,zone,starts_at,ends_at,start_date,end_date) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[id,actor,...values(d)]);
   for(const g of a)await c.query('INSERT INTO dice_calendar.attendees(event_id,user_id,role) VALUES($1,$2,$3)',[e.id,g.userId,g.role]);
   // Explicit personal reminder only; no external notifications or attendee defaults.
   if(data.reminderMinutes!=null){
    if(guard||d.all_day||!Number.isInteger(data.reminderMinutes)||data.reminderMinutes<0||data.reminderMinutes>10080)throw bad('Only a new timed personal reminder is supported');
    if(!(await one(c,"SELECT to_regclass('dice_calendar.reminders') IS NOT NULL AS ok")).ok)throw fail(503,'Reminders unavailable');
    await c.query('INSERT INTO dice_calendar.reminders(event_id,user_id,minutes_before) VALUES($1,$2,$3)',[e.id,actor,data.reminderMinutes])
   }
   await record(c,actor,key,r,e,'event.created',{after:eventDto(e),attendees:a});if(data.repeatRule!=null)await recurrence.createInitial(c,actor,e.id,data.repeatRule,key);const value=await eventDetail(c,e.id,actor);if(guard)await guard.after(c,{event:value,replayed:false});return {ref:{id:e.id},value}
  },async ref=>{const value=await eventDetail(c,ref.id,actor);if(guard){const {r,p}=await calendar(c,value.calendarId,actor,true);await guard.before(c,{calendar:r,permission:p});await guard.after(c,{event:value,replayed:true})}return value}));
 return {
  recurrence,
  bookingOffers:createBookingOffers(pool,{account,calendar,command,record,bump,eventsInRange,createReviewedEvent:createEvent,loadEvent}),
  occurrence:createOccurrenceOperations(pool,{account,loadEvent,command,record,bump}),
  approvals:createResourceApproval(pool,{account,loadEvent,command,record,bump,authorizeAdmin:authorizeResourceAdmin}),
  resources:createResourceReminderService(pool,{account,loadEvent,command,record,bump}),
  ready:async()=>{try{return !!await one(pool,'SELECT 1 FROM dice_calendar.schema_version WHERE version=1')}catch(e){if(e.code==='42P01'||e.code==='3F000')return false;throw e}},
  getViewPreferences:actor=>read(actor,async c=>{await preferenceReady(c);return prefDto(await one(c,'SELECT * FROM dice_calendar.view_preferences WHERE user_id=$1',[actor]))}),
  setViewPreferences:(actor,data,op)=>tx(c=>command(c,actor,op,'calendar.view_preferences',data,async key=>{
   await preferenceReady(c);const d=object(data),prior=await one(c,'SELECT * FROM dice_calendar.view_preferences WHERE user_id=$1',[actor]);
   if(rev(d.expectedRevision,0)!==Number(prior?.revision??0))throw conflict();
   let r;
   if(Object.hasOwn(d,'options')){
    if(!(await one(c,"SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dice_calendar' AND table_name='view_preferences' AND column_name='display_options') AS ok")).ok)throw fail(503,'Extended calendar preferences unavailable');
    const options=validateViewOptions(d.options);
    r=await one(c,'INSERT INTO dice_calendar.view_preferences(user_id,zone,default_view,display_options) VALUES($1,$2,$3,$4) ON CONFLICT(user_id) DO UPDATE SET zone=EXCLUDED.zone,default_view=EXCLUDED.default_view,display_options=EXCLUDED.display_options,revision=dice_calendar.view_preferences.revision+1 RETURNING *',[actor,zone(d.zone),choice(d.defaultView,['day','week','month','agenda']),JSON.stringify(options)])
   }else r=await one(c,'INSERT INTO dice_calendar.view_preferences(user_id,zone,default_view) VALUES($1,$2,$3) ON CONFLICT(user_id) DO UPDATE SET zone=EXCLUDED.zone,default_view=EXCLUDED.default_view,revision=dice_calendar.view_preferences.revision+1 RETURNING *',[actor,zone(d.zone),choice(d.defaultView,['day','week','month','agenda'])]);
   await c.query('INSERT INTO dice_calendar.activity(actor_id,operation_id,kind,details) VALUES($1,$2,$3,$4)',[actor,key,'calendar.view_preferences',JSON.stringify({before:prefDto(prior),after:prefDto(r)})]);await bump(c,[actor]);return {ref:{actor},value:prefDto(r)}
  },async()=>prefDto(await one(c,'SELECT * FROM dice_calendar.view_preferences WHERE user_id=$1',[actor])))),
  listGrants:(actor,id)=>read(actor,async c=>{const {p}=await calendar(c,id,actor);if(p!=='manage')throw denied();const {rows}=await c.query('SELECT user_id,permission,revision,revoked_at FROM dice_calendar.calendar_grants WHERE calendar_id=$1 ORDER BY user_id LIMIT 201',[id]);if(rows.length>200)throw fail(422,'Too many calendar grants');return {grants:rows.map(r=>({userId:r.user_id,permission:r.revoked_at?'none':r.permission,revision:Number(r.revision)}))}}),
  listTransfers:(actor,id)=>read(actor,async c=>{await preferenceReady(c);const x=await loadEvent(c,id,actor);if(!x.detail)throw missing();return {transfers:(await c.query('SELECT * FROM dice_calendar.organizer_transfers WHERE event_id=$1 AND (from_user_id=$2 OR to_user_id=$2) ORDER BY created_at DESC LIMIT 100',[id,actor])).rows.map(transferDto)}}),
  requestTransfer:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.transfer_request',[id,data],async key=>{
   await preferenceReady(c);const x=await loadEvent(c,id,actor,true),target=string(data.userId,200);
   if(x.r.organizer_id!==actor||!x.detail)throw denied();
   if(x.r.state!=='confirmed'||rev(data.expectedRevision)!==Number(x.r.revision)||target===actor)throw conflict();
   if(await hasSeries(c,id)||await activeBooking(c,id))throw fail(422,'Recurring/booked event transfer unavailable');
   await account(c,target);if(x.cal.project_id)await project(c,x.cal.project_id,target);
   if(!await one(c,"SELECT 1 FROM dice_calendar.attendees a WHERE event_id=$1 AND user_id=$2 AND response<>'no' AND to_jsonb(a)->>'removed_at' IS NULL",[id,target]))throw denied();
   if(await one(c,"SELECT 1 FROM dice_calendar.organizer_transfers WHERE event_id=$1 AND state='pending'",[id]))throw conflict();
   const r=await one(c,'INSERT INTO dice_calendar.organizer_transfers(event_id,source_revision,from_user_id,to_user_id) VALUES($1,$2,$3,$4) RETURNING *',[id,x.r.revision,actor,target]);
   await record(c,actor,key,x.cal,x.r,'organizer.transfer_requested',{transfer:transferDto(r)});return {ref:{id:r.id},value:transferDto(r)}
  },async ref=>transferDto(await transfer(c,actor,ref.id)))),
  resolveTransfer:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.transfer_resolve',[id,data],async key=>{
   const prior=await transfer(c,actor,id),x=await loadEvent(c,prior.event_id,actor,true),state=choice(data.state,['accepted','cancelled']);
   if(prior.state!=='pending'||rev(data.expectedRevision)!==Number(prior.revision))throw conflict();
   if(state==='accepted'){
    if(actor!==prior.to_user_id||!x.attendee||x.attendee.response==='no'||x.r.organizer_id!==prior.from_user_id||Number(x.r.revision)!==Number(prior.source_revision)||x.r.state!=='confirmed')throw conflict();
    await account(c,prior.from_user_id);
    if(await hasSeries(c,x.r.id)||await activeBooking(c,x.r.id))throw fail(422,'Recurring/booked event transfer unavailable');
    const e=await one(c,'UPDATE dice_calendar.events SET organizer_id=$2,revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[x.r.id,actor]);
    await record(c,actor,key,x.cal,e,'event.updated',{before:eventDto(x.r),after:eventDto(e),kind:'organizer_transfer',transferId:id})
   }else await record(c,actor,key,x.cal,x.r,'organizer.transfer_cancelled',{transferId:id});
   const r=await one(c,'UPDATE dice_calendar.organizer_transfers SET state=$2,revision=revision+1 WHERE id=$1 RETURNING *',[id,state]);return {ref:{id},value:transferDto(r)}
  },async ref=>transferDto(await transfer(c,actor,ref.id)))),
  listCalendars:actor=>read(actor,async c=>{const {rows}=await c.query('SELECT c.* FROM dice_calendar.calendars c LEFT JOIN dice_calendar.calendar_grants g ON g.calendar_id=c.id AND g.user_id=$1 AND g.revoked_at IS NULL WHERE c.archived_at IS NULL AND (c.owner_id=$1 OR g.user_id IS NOT NULL) ORDER BY c.name,c.id LIMIT 201',[actor]);if(rows.length>200)throw fail(422,'Too many calendars');const out=[];for(const r of rows){try{const p=await permission(c,r,actor);if(p)out.push(calDto(r,p))}catch(e){if(e.status!==403)throw e}}return {calendars:out}}),
  // First access creates only the authenticated user's own empty personal calendar.
  // Fixed receipt/payload, actor scope and SERIALIZABLE retry make concurrent opens safe.
  ensurePersonal:actor=>withPgTransaction(pool,c=>command(c,actor,'d1ce0000-0000-4000-8000-000000000001','calendar.ensure_personal',{},async key=>{
   const existing=await one(c,"SELECT * FROM dice_calendar.calendars WHERE owner_id=$1 AND kind='personal' AND archived_at IS NULL ORDER BY name,id LIMIT 1",[actor]);
   if(existing)return {ref:{id:existing.id},value:calDto(existing,'manage')};
   const pref=await one(c,'SELECT zone FROM dice_calendar.view_preferences WHERE user_id=$1',[actor]);
   const r=await one(c,"INSERT INTO dice_calendar.calendars(owner_id,kind,name,zone) VALUES($1,'personal','My Calendar',$2) RETURNING *",[actor,pref?.zone??'Asia/Bangkok']);
   await record(c,actor,key,r,null,'calendar.created',{after:calDto(r,'manage')});return {ref:{id:r.id},value:calDto(r,'manage')}
  },async ref=>{const {r,p}=await calendar(c,ref.id,actor);return calDto(r,p)})),
  createCalendar:(actor,data,op)=>tx(c=>command(c,actor,op,'calendar.create',data,async key=>{
   const d=object(data),kind=choice(d.kind??'personal',['personal','project']),projectId=kind==='project'?uuid(d.projectId):null;if(kind==='personal'&&d.projectId!=null)throw bad();
   await project(c,projectId,actor,true);
   const r=await one(c,'INSERT INTO dice_calendar.calendars(owner_id,kind,project_id,name,zone) VALUES($1,$2,$3,$4,$5) RETURNING *',[actor,kind,projectId,string(d.name,200),zone(d.zone)]);
   await record(c,actor,key,r,null,'calendar.created',{after:calDto(r,'manage')});return {ref:{id:r.id},value:calDto(r,'manage')}
  },async ref=>{const {r,p}=await calendar(c,ref.id,actor);return calDto(r,p)})),
  setGrant:(actor,id,userId,data,op)=>tx(c=>command(c,actor,op,'calendar.grant',[id,userId,data],async key=>{
   const {r,p}=await calendar(c,id,actor,true);if(p!=='manage'||userId===actor)throw denied();await account(c,userId);if(r.project_id)await project(c,r.project_id,userId);
   const d=object(data),expected=rev(d.expectedRevision,0),perm=choice(d.permission,['none','busy','detail','edit']);
   const old=await one(c,'SELECT * FROM dice_calendar.calendar_grants WHERE calendar_id=$1 AND user_id=$2 FOR UPDATE',[id,userId]);if(Number(old?.revision??0)!==expected)throw conflict();if(!old&&perm==='none')throw bad();
   const g=await one(c,"INSERT INTO dice_calendar.calendar_grants(calendar_id,user_id,permission,granted_by,revoked_at) VALUES($1,$2,$3,$4,CASE WHEN $5 THEN now() END) ON CONFLICT(calendar_id,user_id) DO UPDATE SET permission=EXCLUDED.permission,granted_by=EXCLUDED.granted_by,revoked_at=EXCLUDED.revoked_at,revision=dice_calendar.calendar_grants.revision+1 RETURNING revision",[id,userId,perm==='none'?(old?.permission??'busy'):perm,actor,perm==='none']);
   const value={calendarId:id,userId,permission:perm,revision:Number(g.revision)};
   await record(c,actor,key,r,null,'calendar.grant_changed',{before:old?{permission:old.revoked_at?'none':old.permission,revision:Number(old.revision)}:null,after:value});await bump(c,[userId]);return {ref:value,value}
  },async ref=>{const {p}=await calendar(c,id,actor);if(p!=='manage')throw denied();return ref})),
  createEvent:(actor,id,data,op)=>createEvent(actor,id,data,op),
  // Trusted in-process command; not a generic HTTP route or client-supplied guard.
  createReviewedEvent(actor,id,data,op,guard){if(typeof guard?.before!=='function'||typeof guard?.after!=='function'||typeof guard.fingerprint!=='string'||!/^[a-f0-9]{64}$/.test(guard.fingerprint))throw bad();return createEvent(actor,id,data,op,guard)},
  duplicateEvent:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.duplicate',[id,data],async key=>{
   const d=object(data),x=await loadEvent(c,id,actor,true);
   if(!x.detail||x.r.state!=='confirmed')throw missing();
   if(rev(d.expectedRevision)!==Number(x.r.revision)||d.confirmScope!==true)throw conflict();
   if(await hasSeries(c,id))throw fail(422,'Select a single occurrence via a separate reviewed command');
   const {r,p}=await calendar(c,d.calendarId,actor,true);if(!['edit','manage'].includes(p))throw denied();
   // Preserve privacy and require the same project scope; never copy attendees,
   // resources, reminders, meeting links or explicit project relations.
   if(r.project_id!==x.cal.project_id||r.owner_id!==actor)throw denied();
   const base=eventDto(x.r),input=eventInput({...base,time:d.time??base.time,visibility:'private'});
   const e=await one(c,'INSERT INTO dice_calendar.events(calendar_id,organizer_id,created_by,title,description,location,visibility,availability,all_day,zone,starts_at,ends_at,start_date,end_date) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[r.id,actor,...values(input)]);
   await record(c,actor,key,r,e,'event.created',{after:eventDto(e),duplicateOf:{eventId:id,revision:Number(x.r.revision)}});
   return {ref:{id:e.id},value:await eventDetail(c,e.id,actor)}
  },ref=>eventDetail(c,ref.id,actor))),
  moveCalendar:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.move_calendar',[id,data],async key=>{
   const d=object(data),x=await loadEvent(c,id,actor,true);
   if(x.r.state!=='confirmed'||rev(d.expectedRevision)!==Number(x.r.revision))throw conflict();
   if(x.cal.owner_id!==actor||x.r.organizer_id!==actor||!x.edit)throw denied();
   const {r,p}=await calendar(c,d.calendarId,actor,true);
   if(r.id===x.cal.id)throw bad();
   // Conservative boundary: no transfer of authority or project scope.
   if(p!=='manage'||r.owner_id!==actor||r.project_id!==x.cal.project_id)throw denied();
   if(x.r.visibility!=='private'||await hasSeries(c,id)||await activeBooking(c,id)||await enabledReminder(c,id)||await one(c,'SELECT 1 FROM dice_calendar.attendees WHERE event_id=$1',[id]))throw fail(422,'Only unshared private single events can be moved');
   if(await one(c,'SELECT 1 FROM dice_calendar.calendar_grants WHERE calendar_id=ANY($1::uuid[]) AND revoked_at IS NULL',[[x.cal.id,r.id]]))throw fail(422,'Calendar grants require explicit scope review');
   const e=await one(c,'UPDATE dice_calendar.events SET calendar_id=$2,revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[id,r.id]);
   await record(c,actor,key,r,e,'event.updated',{before:eventDto(x.r),after:eventDto(e),kind:'calendar_move'});
   return {ref:{id},value:await eventDetail(c,id,actor)}
  },ref=>eventDetail(c,ref.id,actor))),
  getEvent:(actor,id)=>read(actor,c=>eventDetail(c,id,actor)),
  searchEvents:(actor,q)=>read(actor,async c=>{
   const needle=string(q.query,200).normalize('NFKC').toLocaleLowerCase(),out=await eventsInRange(c,actor,q);
   return {events:out.events.filter(e=>e.kind==='event'&&[e.title,e.description,e.location].some(v=>String(v??'').normalize('NFKC').toLocaleLowerCase().includes(needle)))}
  }),
  listEvents:(actor,q)=>read(actor,c=>eventsInRange(c,actor,q)),
  exportCalendar:(actor,q)=>read(actor,async c=>{
   if(!Array.isArray(q.calendarIds)||!q.calendarIds.length||q.calendarIds.length>20||new Set(q.calendarIds).size!==q.calendarIds.length||typeof q.includeDetails!=='boolean')throw bad();
   // Export is deliberately owner-only, not a grant-to-copy capability.
   for(const id of q.calendarIds){const {r}=await calendar(c,id,actor);if(r.owner_id!==actor)throw denied()}
   const data=await eventsInRange(c,actor,{...q,invitationMode:'off'});return exportCalendarProjection(data.events,{includeDetails:q.includeDetails})
  }),
  checkInEvent:(actor,id,d,op)=>tx(c=>command(c,actor,op,'event.checkin',[id,d],async key=>{
   const x=await loadEvent(c,id,actor,true);
   if(!(await one(c,"SELECT to_regclass('dice_calendar.event_checkins') IS NOT NULL AS ok")).ok)throw fail(503,'Event check-in unavailable');
   if(!x.detail||!x.attendee||x.r.state!=='confirmed')throw denied();
   const recurring=await hasSeries(c,id),k=recurring?d.occurrenceKey:'';
   let t=eventDto(x.r).time,sr=0,er=0;
   if(recurring){const o=await resolveOccurrence(c,x,k);assertOccurrenceVersion(o,d);t=o.time;sr=o.seriesRevision;er=o.exceptionRevision;
    const a=await one(c,'SELECT included,response FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[id,k,actor]);if(a?.included===false||(a?.response??x.attendee.response)==='no')throw denied()
   }else if(d.occurrenceKey!=null||rev(d.expectedEventRevision)!==Number(x.r.revision)||x.attendee.response==='no')throw conflict();
   if(t.allDay||!await one(c,"SELECT 1 WHERE now()>=$1::timestamptz-interval '15 minutes' AND now()<$2::timestamptz",[t.startsAt,t.endsAt]))throw fail(422,'Outside event check-in window');
   const r=await one(c,'INSERT INTO dice_calendar.event_checkins(event_id,occurrence_key,user_id,event_revision,series_revision,exception_revision) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING checked_in_at',[id,k,actor,x.r.revision,sr,er]);if(!r)throw conflict();
   await record(c,actor,key,x.cal,x.r,'event.attendee_checked_in',{occurrenceKey:k||null,eventRevision:Number(x.r.revision),seriesRevision:sr,exceptionRevision:er});
   return {ref:{id,k,rev:Number(x.r.revision),sr,er},value:{eventId:id,occurrenceKey:k||null,checkedInAt:iso(r.checked_in_at)}}
  },async ref=>{const x=await loadEvent(c,ref.id,actor);if(!x.detail||!x.attendee||x.r.state!=='confirmed'||Number(x.r.revision)!==ref.rev)throw missing();
   if(ref.k){const o=await resolveOccurrence(c,x,ref.k);if(o.seriesRevision!==ref.sr||o.exceptionRevision!==ref.er)throw conflict();const a=await one(c,'SELECT included,response FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3',[ref.id,ref.k,actor]);if(a?.included===false||(a?.response??x.attendee.response)==='no')throw denied()}else if(x.attendee.response==='no')throw denied();
   const r=await one(c,'SELECT checked_in_at FROM dice_calendar.event_checkins WHERE event_id=$1 AND occurrence_key=$2 AND user_id=$3 AND event_revision=$4 AND series_revision=$5 AND exception_revision=$6',[ref.id,ref.k,actor,ref.rev,ref.sr,ref.er]);if(!r)throw missing();return {eventId:ref.id,occurrenceKey:ref.k||null,checkedInAt:iso(r.checked_in_at)}
  })),

  availability:(actor,q)=>read(actor,async c=>{
   const [startDate,endDateExclusive,z]=range(q),raw=q.calendarIds;
   if(!Array.isArray(raw)||raw.length<1||raw.length>20)throw bad('Select visible calendars');
   const ids=raw.map(uuid);if(new Set(ids).size!==ids.length)throw bad();
   const calendars=[];
   for(const id of ids){
    try{
     await calendar(c,id,actor);
     const {events}=await eventsInRange(c,actor,{startDate,endDateExclusive,zone:z,calendarIds:[id]});
     const busy=events.filter(e=>e.availability==='busy').map(e=>e.time);
     calendars.push({calendarId:id,state:'known',busy})
    }catch(e){if(![403,404].includes(e.status))throw e;calendars.push({calendarId:id,state:'unknown',busy:[]})}
   }
   return {scope:'selected_calendars_only',startDate,endDateExclusive,zone:z,calendars,personAvailabilityComplete:false}
  }),
  createEventReference:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.reference_create',[id,data],async key=>{
   await referenceReady(c);object(data);
   if(data.confirm!==true||!Number.isSafeInteger(data.hours)||data.hours<1||data.hours>168)throw bad();
   const k=data.occurrenceKey??null,source=await referenceSource(c,actor,id,k),{x,occurrence:o}=source;
   if(rev(data.expectedRevision)!==Number(x.r.revision))throw conflict();
   if(o)assertOccurrenceVersion(o,{expectedEventRevision:data.expectedRevision,expectedSeriesRevision:data.expectedSeriesRevision,expectedExceptionRevision:data.expectedExceptionRevision});
   // Serialize reference creation for the native event; rate bound is on
   // active references by this actor, not a new access/identity system.
   await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))',['calendar-reference:'+actor]);
   const count=await one(c,'SELECT count(*)::int AS n FROM dice_calendar.event_references WHERE created_by=$1 AND revoked_at IS NULL AND expires_at>now()',[actor]);if(count.n>=200)throw fail(422,'Too many active references');
   const r=await one(c,"INSERT INTO dice_calendar.event_references(event_id,created_by,source_revision,occurrence_key,series_revision,exception_revision,expires_at) VALUES($1,$2,$3,$4,$5,$6,now()+make_interval(hours=>$7::int)) RETURNING *,occurrence_key::text AS occurrence_key",[id,actor,x.r.revision,k,o?.seriesRevision??null,o?.exceptionRevision??null,data.hours]);
   // Activity is private audit metadata; this does not create a share or grant.
   await record(c,actor,key,x.cal,x.r,'event.reference_created',{referenceId:r.id,occurrenceKey:k,expiresAt:iso(r.expires_at)});
   return {ref:{id:r.id},value:referenceDto(r)}
  },async ref=>{const r=await referenceRow(c,ref.id);if(r.created_by!==actor)throw missing();await referenceValue(c,actor,r.id);return referenceDto(r)})),
  resolveEventReference:(actor,id)=>read(actor,c=>referenceValue(c,actor,id)),
  revokeEventReference:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.reference_revoke',[id,data],async key=>{
   const r=await referenceRow(c,id);if(r.created_by!==actor)throw missing();if(data.confirm!==true)throw bad();
   const next=await one(c,'UPDATE dice_calendar.event_references SET revoked_at=now() WHERE id=$1 AND revoked_at IS NULL RETURNING *,occurrence_key::text AS occurrence_key',[id]);if(!next)throw conflict();
   // The creator may revoke without retaining original event visibility.
   return {ref:{id},value:{id,revoked:true}}
  },async ref=>{const r=await referenceRow(c,ref.id);if(r.created_by!==actor||!r.revoked_at)throw missing();return {id:r.id,revoked:true}})),
  splitSeries:(actor,id,data,op)=>tx(c=>command(c,actor,op,'recurrence.split',[id,data],async key=>{
   const x=await loadEvent(c,id,actor,true);
   if(!x.edit||x.cal.owner_id!==actor||x.r.organizer_id!==actor)throw denied();
   if(x.r.state!=='confirmed'||!await hasSeries(c,id))throw missing();
   if(!(await one(c,"SELECT to_regclass('dice_calendar.series_splits') IS NOT NULL AS ok")).ok)throw fail(503,'Series split unavailable');
   if(data.confirm!==true||data.confirmNewInvitations!==true)throw bad('Confirm split and new guest invitations');
   const s=await one(c,'SELECT * FROM dice_calendar.recurrence_series WHERE event_id=$1',[id]);
   if(rev(data.expectedEventRevision)!==Number(x.r.revision)||rev(data.expectedSeriesRevision)!==Number(s.revision)||await one(c,'SELECT 1 FROM dice_calendar.series_splits WHERE original_event_id=$1',[id]))throw conflict();
   const plan=splitRecurrencePlan(s.anchor_time,s.rule,data.occurrenceKey);
   // History is never moved or rewritten. Refuse a split that would orphan
   // previously recorded future exceptions, attendance, alerts or bookings.
   for(const [table,predicate] of [['recurrence_exceptions','occurrence_key >= $2::date'],['occurrence_attendance','occurrence_key >= $2::date'],['occurrence_reminders','occurrence_key >= $2::date'],['event_checkins',"occurrence_key<>'' AND occurrence_key >= $2::text"]]){
    if((await one(c,"SELECT to_regclass($1) IS NOT NULL AS ok",['dice_calendar.'+table])).ok&&await one(c,'SELECT 1 FROM dice_calendar.'+table+' WHERE event_id=$1 AND '+predicate+' LIMIT 1',[id,plan.splitKey]))throw fail(422,'Future occurrence history needs separate migration')
   }
   for(const table of ['resource_bookings','resource_requests','organizer_transfers','event_project_links','event_message_links','event_meeting_links']){
    if((await one(c,"SELECT to_regclass($1) IS NOT NULL AS ok",['dice_calendar.'+table])).ok){
     const privilege=await one(c,"SELECT has_table_privilege(current_user,$1,'SELECT') AS ok",['dice_calendar.'+table]);
     if(!privilege.ok||await one(c,'SELECT 1 FROM dice_calendar.'+table+' WHERE event_id=$1 LIMIT 1',[id]))throw fail(422,'Linked record or reservation needs separate split review')
    }
   }
   // Preserve inherent project UUID and calendar ACL. No copies of unrelated
   // project, document, chat, mail, room, or task relationships.
   const guests=(await c.query("SELECT user_id,role FROM dice_calendar.attendees a WHERE event_id=$1 AND to_jsonb(a)->>'removed_at' IS NULL ORDER BY user_id",[id])).rows;
   for(const g of guests){await account(c,g.user_id);if(x.cal.project_id)await project(c,x.cal.project_id,g.user_id,true)}
   const next=eventInput({...eventDto(x.r),time:plan.nextAnchor});
   const e=await one(c,'INSERT INTO dice_calendar.events(calendar_id,organizer_id,created_by,title,description,location,visibility,availability,all_day,zone,starts_at,ends_at,start_date,end_date) VALUES($1,$2,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[x.cal.id,actor,...values(next)]);
   for(const g of guests)await c.query('INSERT INTO dice_calendar.attendees(event_id,user_id,role) VALUES($1,$2,$3)',[e.id,g.user_id,g.role]);
   // One immutable native event version precedes the new recurrence FK.
   await record(c,actor,key,x.cal,e,'event.created',{after:eventDto(e),splitFrom:{eventId:id,seriesRevision:Number(s.revision),occurrenceKey:plan.splitKey}});
   await c.query('INSERT INTO dice_calendar.recurrence_series(event_id,source_revision,rule,anchor_time,created_by) VALUES($1,1,$2,$3,$4)',[e.id,JSON.stringify(plan.nextRule),JSON.stringify(plan.nextAnchor),actor]);
   await c.query('UPDATE dice_calendar.recurrence_series SET rule=$2,revision=revision+1 WHERE event_id=$1',[id,JSON.stringify(plan.priorRule)]);
   await c.query('INSERT INTO dice_calendar.series_splits(original_event_id,next_event_id,split_key,source_event_revision,source_series_revision,actor_id,operation_id,before_rule,prior_rule,next_rule) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',[id,e.id,plan.splitKey,x.r.revision,s.revision,actor,key,JSON.stringify(s.rule),JSON.stringify(plan.priorRule),JSON.stringify(plan.nextRule)]);
   return {ref:{id,nextId:e.id},value:{originalEventId:id,nextEventId:e.id,splitKey:plan.splitKey,priorCount:plan.priorCount,nextCount:plan.nextCount}}
  },async ref=>{
   const a=await loadEvent(c,ref.id,actor),b=await loadEvent(c,ref.nextId,actor);if(!a.detail||!b.detail)throw missing();
   const split=await one(c,'SELECT split_key::text AS k,prior_rule,next_rule FROM dice_calendar.series_splits WHERE original_event_id=$1 AND next_event_id=$2',[ref.id,ref.nextId]);if(!split)throw missing();
   return {originalEventId:ref.id,nextEventId:ref.nextId,splitKey:split.k,priorCount:split.prior_rule.count,nextCount:split.next_rule.count}
  })),
  updateEvent:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.update',[id,data],async key=>{
   const x=await loadEvent(c,id,actor,true);if(!x.edit)throw denied();if(x.r.state!=='confirmed'||rev(data.expectedRevision)!==Number(x.r.revision))throw conflict();
   if(data.scope&&!['single','series'].includes(data.scope))throw fail(422,'Occurrence edit requires explicit scope');
   const patch=object(data.patch);let guestChange=null;
   const series=await hasSeries(c,id)?await one(c,'SELECT revision FROM dice_calendar.recurrence_series WHERE event_id=$1',[id]):null;
   if(series){
    if(data.scope!=='series')throw fail(422,'Explicit series edit required');
    if(![x.r.organizer_id,x.cal.owner_id].includes(actor))throw denied();
    if(data.expectedSeriesRevision!=null&&rev(data.expectedSeriesRevision)!==Number(series.revision))throw conflict();
   }else if(data.scope==='series')throw conflict();
   if(Object.hasOwn(patch,'attendees')){
    if(![x.r.organizer_id,x.cal.owner_id].includes(actor))throw denied();
    if(!await attendeeLifecycleReady(c))throw fail(503,'Attendee changes unavailable');
    if(series&&(data.confirmSeriesGuests!==true||data.expectedSeriesRevision==null))throw fail(422,'Confirm whole-series guest changes including historical occurrences');
    if(!Array.isArray(patch.attendees))throw bad();
    const proposed=attendees(patch.attendees),old=(await c.query('SELECT user_id,role,response,revision,removed_at FROM dice_calendar.attendees WHERE event_id=$1 ORDER BY user_id',[id])).rows;
    const active=old.filter(r=>!r.removed_at),removed=active.filter(r=>!proposed.some(g=>g.userId===r.user_id));
    if(removed.some(r=>r.user_id===x.r.organizer_id))throw denied();
    const restored=proposed.filter(g=>old.some(r=>r.user_id===g.userId&&r.removed_at)).map(g=>g.userId),resetHistory=[];
    // Re-invitation must not resurrect an old occurrence response or reminder.
    // Keep the existing immutable activity journal, not a second guest ledger.
    if(series&&await occurrenceOpsReady(c)){
     for(const user of restored){
      const rows=(await c.query('SELECT occurrence_key::text AS key,included,response,revision FROM dice_calendar.occurrence_attendance WHERE event_id=$1 AND user_id=$2 ORDER BY occurrence_key LIMIT 1001',[id,user])).rows;
      if(rows.length>1000||resetHistory.length+rows.length>2000)throw fail(422,'Too much occurrence history for a single review');
      for(const r of rows)resetHistory.push({userId:user,key:r.key,included:r.included,response:r.response,revision:Number(r.revision)});
      await c.query('UPDATE dice_calendar.occurrence_attendance SET included=true,response=NULL,revision=revision+1 WHERE event_id=$1 AND user_id=$2',[id,user]);
     }
    }
    for(const g of proposed){const prior=old.find(r=>r.user_id===g.userId);if(g.userId===x.r.organizer_id&&(!prior||prior.removed_at||prior.role!==g.role))throw bad();
     if(!prior||prior.removed_at){await account(c,g.userId);if(x.cal.project_id)await project(c,x.cal.project_id,g.userId);
      // Restore with a new revision and pending RSVP; never revive old consent.
      await c.query("INSERT INTO dice_calendar.attendees(event_id,user_id,role) VALUES($1,$2,$3) ON CONFLICT(event_id,user_id) DO UPDATE SET role=EXCLUDED.role,response='pending',removed_at=NULL,revision=dice_calendar.attendees.revision+1",[id,g.userId,g.role]);
     }else if(prior.role!==g.role)await c.query('UPDATE dice_calendar.attendees SET role=$3,revision=revision+1 WHERE event_id=$1 AND user_id=$2',[id,g.userId,g.role])
    }
    for(const r of removed){
     await c.query('UPDATE dice_calendar.attendees SET removed_at=now(),revision=revision+1 WHERE event_id=$1 AND user_id=$2',[id,r.user_id]);
     // A removed participant must configure a new personal reminder after reinvitation.
     if(await resourceReady(c))await c.query('UPDATE dice_calendar.reminders SET enabled=false,revision=revision+1 WHERE event_id=$1 AND user_id=$2 AND enabled',[id,r.user_id]);
     if(series&&await occurrenceOpsReady(c))await c.query('UPDATE dice_calendar.occurrence_reminders SET enabled=false,revision=revision+1 WHERE event_id=$1 AND user_id=$2 AND enabled',[id,r.user_id]);
    }
    guestChange={before:active.map(r=>({userId:r.user_id,role:r.role,response:r.response,revision:Number(r.revision)})),after:proposed,removed:removed.map(r=>r.user_id),...(series?{seriesRevision:Number(series.revision),resetOccurrenceResponses:resetHistory}:{})};
   }
   const before=eventDto(x.r),d=eventInput({...before,...object(data.patch)});
   if(await activeBooking(c,id)&&fingerprint(time(before.time))!==fingerprint(time(data.patch?.time??before.time)))throw fail(422,'Release resource bookings before changing time');
   if(d.all_day&&!x.r.all_day&&await enabledReminder(c,id))throw fail(422,'Disable timed reminders before making the event all-day');
   if(series&&fingerprint(time(before.time))!==fingerprint(time(data.patch?.time??before.time)))throw fail(422,'Series anchor changes not supported');
   const e=await one(c,'UPDATE dice_calendar.events SET title=$2,description=$3,location=$4,visibility=$5,availability=$6,all_day=$7,zone=$8,starts_at=$9,ends_at=$10,start_date=$11,end_date=$12,revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *,start_date::text AS start_date,end_date::text AS end_date',[id,...values(d)]);
   await record(c,actor,key,x.cal,e,'event.updated',{before,after:eventDto(e),...(guestChange?{attendees:guestChange}:{})});if(guestChange?.removed.length)await bump(c,guestChange.removed);return {ref:{id},value:await eventDetail(c,id,actor)}
  },ref=>eventDetail(c,ref.id,actor))),
  cancelEvent:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.cancel',[id,data],async key=>{
   const x=await loadEvent(c,id,actor,true);if(!x.edit)throw denied();if(rev(data.expectedRevision)!==Number(x.r.revision)||x.r.state!=='confirmed')throw conflict();const recurring=await hasSeries(c,id);if(recurring?data.scope!=='series':data.scope&&data.scope!=='single')throw fail(422,'Explicit cancellation scope required');
   const e=await one(c,"UPDATE dice_calendar.events SET state='cancelled',revision=revision+1,updated_at=now() WHERE id=$1 RETURNING *,start_date::text AS start_date,end_date::text AS end_date",[id]);
   await record(c,actor,key,x.cal,e,'event.cancelled',{before:eventDto(x.r),after:eventDto(e)});const value={id,state:e.state,revision:Number(e.revision)};return {ref:value,value}
  },async ref=>{const x=await loadEvent(c,id,actor);if(!x.edit)throw denied();return ref})),
  rsvp:(actor,id,data,op)=>tx(c=>command(c,actor,op,'event.rsvp',[id,data],async key=>{
   const x=await loadEvent(c,id,actor,true);if(!x.attendee)throw denied();if(x.r.state!=='confirmed'||rev(data.expectedRevision)!==Number(x.attendee.revision))throw conflict();
   const response=choice(data.response,['yes','no','maybe']);const a=await one(c,'UPDATE dice_calendar.attendees SET response=$3,revision=revision+1 WHERE event_id=$1 AND user_id=$2 RETURNING revision',[id,actor,response]);const value={id,userId:actor,response,revision:Number(a.revision)};
   await record(c,actor,key,x.cal,x.r,'attendee.response',{before:{response:x.attendee.response,revision:Number(x.attendee.revision)},after:value});return {ref:value,value}
  },async ref=>{const x=await loadEvent(c,id,actor);if(!x.attendee||x.r.state!=='confirmed')throw missing();return ref}))
 }
}
