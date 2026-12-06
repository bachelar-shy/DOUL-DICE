import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,denied,missing,conflict,fail,uuid,rev,choice} from './validation.mjs';
import {hasSeries} from './recurrence-service.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const dto=r=>({id:r.id,resourceId:r.resource_id,eventId:r.event_id,requesterId:r.requester_id,startsAt:new Date(r.starts_at).toISOString(),endsAt:new Date(r.ends_at).toISOString(),state:r.state,bookingId:r.booking_id,revision:Number(r.revision),sourceRevision:Number(r.source_revision),resourceRevision:Number(r.resource_revision)});
export function createResourceApproval(pool,{account,loadEvent,command,record,bump,authorizeAdmin=null}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function ready(c){if(!(await one(c,"SELECT to_regclass('dice_calendar.resource_requests') IS NOT NULL AS ok")).ok)throw fail(503,'Resource approval unavailable')}
 async function admin(c,actor,id){await account(c,actor);if(typeof authorizeAdmin!=='function'||await authorizeAdmin(c,actor,id)!==true)throw denied()}
 async function own(c,actor,id,write=false){await account(c,actor);const x=await loadEvent(c,id,actor,write);if(!x.detail||!x.edit||![x.r.organizer_id,x.cal.owner_id].includes(actor))throw denied();return x}
 async function eligible(c,actor,id){const r=await one(c,'SELECT r.* FROM dice_calendar.resources r JOIN dice_calendar.resource_grants g ON g.resource_id=r.id AND g.user_id=$2 AND g.revoked_at IS NULL WHERE r.id=$1 AND r.active',[uuid(id),actor]);if(!r)throw missing();return r}
 async function request(c,id){const r=await one(c,'SELECT * FROM dice_calendar.resource_requests WHERE id=$1',[uuid(id)]);if(!r)throw missing();return r}
 async function see(c,actor,id){const r=await request(c,id);if(r.requester_id!==actor)await admin(c,actor,r.resource_id);else await own(c,actor,r.event_id);return dto(r)}
 return {
  list:(actor,eventId)=>tx(async c=>{await ready(c);await own(c,actor,eventId);return {requests:(await c.query('SELECT * FROM dice_calendar.resource_requests WHERE event_id=$1 AND requester_id=$2 ORDER BY created_at DESC LIMIT 100',[eventId,actor])).rows.map(dto)}}),
  pending:(actor,resourceId)=>tx(async c=>{await ready(c);await admin(c,actor,uuid(resourceId));return {requests:(await c.query("SELECT * FROM dice_calendar.resource_requests WHERE resource_id=$1 AND state='pending' ORDER BY created_at,id LIMIT 100",[resourceId])).rows.map(dto)}}),
  request:(actor,id,d,op)=>tx(c=>command(c,actor,op,'resource.request',[id,d],async key=>{
   await ready(c);const x=await own(c,actor,id,true),r=await eligible(c,actor,d.resourceId);
   if(!r.approval_required||x.r.state!=='confirmed'||x.r.all_day||await hasSeries(c,id)||rev(d.expectedEventRevision)!==Number(x.r.revision)||rev(d.expectedResourceRevision)!==Number(r.revision))throw conflict();
   if(+new Date(x.r.ends_at)<=Date.now())throw fail(422,'Event has ended');
   let q;try{q=await one(c,'INSERT INTO dice_calendar.resource_requests(resource_id,event_id,source_revision,resource_revision,requester_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *',[r.id,id,x.r.revision,r.revision,actor,x.r.starts_at,x.r.ends_at])}catch(e){if(e.code==='23505')throw conflict();throw e}
   await record(c,actor,key,x.cal,x.r,'resource.approval_requested',{requestId:q.id,resourceId:r.id});return {ref:{id:q.id},value:dto(q)}
  },ref=>see(c,actor,ref.id))),
  decide:(actor,id,d,op)=>tx(c=>command(c,actor,op,'resource.request_decide',[id,d],async key=>{
   await ready(c);const r=await request(c,id),state=choice(d.state,['approved','rejected','cancelled']);
   if(state==='cancelled'){if(r.requester_id!==actor)throw denied()}else {await admin(c,actor,r.resource_id);if(r.requester_id===actor)throw denied()}
   if(r.state!=='pending'||rev(d.expectedRevision)!==Number(r.revision))throw conflict();
   let bookingId=null;
   if(state==='approved'){
    const x=await own(c,r.requester_id,r.event_id,true),catalog=await eligible(c,r.requester_id,r.resource_id);
    if(x.r.state!=='confirmed'||x.r.all_day||await hasSeries(c,r.event_id)||!catalog.approval_required||Number(catalog.revision)!==Number(r.resource_revision)||Number(x.r.revision)!==Number(r.source_revision)||+new Date(x.r.ends_at)<=Date.now())throw conflict();
    try{bookingId=(await one(c,'INSERT INTO dice_calendar.resource_bookings(resource_id,event_id,source_revision,actor_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5,$6) RETURNING id',[r.resource_id,r.event_id,r.source_revision,r.requester_id,r.starts_at,r.ends_at])).id}catch(e){if(['23505','23P01'].includes(e.code))throw conflict();throw e}
   }
   const next=await one(c,'UPDATE dice_calendar.resource_requests SET state=$2,booking_id=$3,reviewer_id=$4,revision=revision+1 WHERE id=$1 RETURNING *',[id,state,bookingId,actor]);
   // Admin reviews intentionally disclose no title/description to reviewers.
   await c.query('INSERT INTO dice_calendar.activity(actor_id,operation_id,event_id,kind,details) VALUES($1,$2,$3,$4,$5)',[actor,key,r.event_id,'resource.approval_decided',JSON.stringify({requestId:id,resourceId:r.resource_id,state,bookingId})]);await bump(c,[r.requester_id]);return {ref:{id},value:dto(next)}
  },ref=>see(c,actor,ref.id))),
  // Explicit authorized bounded tick. Never starts its own timer.
  expireUnclaimed:(actor,resourceId,limit=50)=>tx(async c=>{
   await ready(c);await admin(c,actor,uuid(resourceId));if(!Number.isInteger(limit)||limit<1||limit>100)throw bad();
   const {rows}=await c.query(`SELECT b.id,b.event_id FROM dice_calendar.resource_bookings b JOIN dice_calendar.resources r ON r.id=b.resource_id
    WHERE r.id=$1 AND r.active AND r.auto_release_after_minutes IS NOT NULL AND b.released_at IS NULL AND now()>=b.starts_at+make_interval(mins=>r.auto_release_after_minutes) AND NOT EXISTS(SELECT 1 FROM dice_calendar.resource_checkins c WHERE c.booking_id=b.id) ORDER BY b.starts_at,b.id LIMIT $2`,[resourceId,limit]);
   const released=[];for(const x of rows){
    // Same calendar/event lock order as check-in, move, cancel and manual release.
    await c.query('SELECT c.id FROM dice_calendar.calendars c JOIN dice_calendar.events e ON e.calendar_id=c.id WHERE e.id=$1 FOR UPDATE OF c',[x.event_id]);
    await c.query('SELECT id FROM dice_calendar.events WHERE id=$1 FOR UPDATE',[x.event_id]);
    const r=await one(c,`UPDATE dice_calendar.resource_bookings b SET released_at=now(),revision=b.revision+1 FROM dice_calendar.resources r WHERE b.id=$1 AND r.id=b.resource_id AND r.id=$2 AND r.active AND r.auto_release_after_minutes IS NOT NULL AND b.released_at IS NULL AND now()>=b.starts_at+make_interval(mins=>r.auto_release_after_minutes) AND NOT EXISTS(SELECT 1 FROM dice_calendar.resource_checkins ck WHERE ck.booking_id=b.id) RETURNING b.id,b.actor_id,b.event_id`,[x.id,resourceId]);
    if(!r)continue;await c.query("INSERT INTO dice_calendar.activity(actor_id,operation_id,event_id,kind,details) VALUES($1,gen_random_uuid(),$2,'resource.auto_released',$3)",[actor,r.event_id,JSON.stringify({bookingId:r.id,resourceId})]);await bump(c,[r.actor_id]);released.push(r.id)
   }return {released}
  })
 }
}
