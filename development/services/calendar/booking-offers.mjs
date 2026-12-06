import {withPgTransaction} from '../postgres-workspace.mjs';
import {bad,missing,denied,conflict,fail,uuid,date,instant,rev,string,object,fingerprint} from './validation.mjs';
import {addDays} from './recurrence-rules.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const iso=v=>new Date(v).toISOString();
export function normalizeBookingWindows(raw){
 if(!Array.isArray(raw)||raw.length<1||raw.length>21)throw bad();
 const rows=raw.map(w=>{object(w);if(!Number.isInteger(w.weekday)||w.weekday<1||w.weekday>7||!Number.isInteger(w.start)||!Number.isInteger(w.end)||w.start<0||w.end>1440||w.start>=w.end||w.start%15||w.end%15)throw bad();return {weekday:w.weekday,start:w.start,end:w.end}}).sort((a,b)=>a.weekday-b.weekday||a.start-b.start);
 if(rows.some((w,i)=>i>0&&w.weekday===rows[i-1].weekday&&w.start<rows[i-1].end))throw bad('Overlapping booking windows');return rows
}
const local=(v,z)=>{const f=new Intl.DateTimeFormat('en-CA',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}),p=Object.fromEntries(f.formatToParts(new Date(v)).map(x=>[x.type,x.value]));return {day:p.year+'-'+p.month+'-'+p.day,minute:Number(p.hour)*60+Number(p.minute),second:Number(p.second)}};
export function proposedTime(offer,start,end){
 const a=instant(start),b=instant(end),s=local(a,offer.zone),e=local(b,offer.zone);
 const endMinute=s.day===e.day?e.minute:e.day===addDays(s.day,1)&&e.minute===0?1440:-1;
 if(Date.parse(b)-Date.parse(a)!==offer.duration_minutes*60000||s.second||e.second||Date.parse(a)%1000||Date.parse(b)%1000||s.minute%15||endMinute<0||s.day>offer.valid_until||endMinute-s.minute!==offer.duration_minutes)throw bad('Slot must be a valid local interval');
 const weekday=(new Date(s.day+'T00:00:00Z').getUTCDay()||7);
 if(!offer.windows.some(w=>w.weekday===weekday&&s.minute>=w.start&&endMinute<=w.end))throw bad('Outside offered hours');
 return {startsAt:a,endsAt:b,day:s.day}
}
export function createBookingOffers(pool,{account,calendar,command,record,bump,eventsInRange,createReviewedEvent,loadEvent}){
 const tx=fn=>withPgTransaction(pool,fn,{isolation:'SERIALIZABLE'});
 async function ready(c){if(!(await one(c,"SELECT to_regclass('dice_calendar.booking_offers') IS NOT NULL AS ok")).ok)throw fail(503,'Booking offers unavailable')}
 const offerDto=r=>({id:r.id,calendarId:r.calendar_id,ownerId:r.owner_id,recipientId:r.recipient_id,zone:r.zone,windows:r.windows,duration:r.duration_minutes,validUntil:r.valid_until,active:r.active,revision:Number(r.revision)});
 const requestDto=r=>({id:r.id,offerId:r.offer_id,offerRevision:Number(r.offer_revision),requesterId:r.requester_id,startsAt:iso(r.starts_at),endsAt:iso(r.ends_at),state:r.state,eventId:r.event_id,revision:Number(r.revision)});
 async function offer(c,actor,id){
  await ready(c);await account(c,actor);
  const r=await one(c,'SELECT o.*,o.valid_until::text AS valid_until,cal.zone,cal.archived_at,cal.owner_id AS current_owner,cal.kind FROM dice_calendar.booking_offers o JOIN dice_calendar.calendars cal ON cal.id=o.calendar_id WHERE o.id=$1 AND (o.owner_id=$2 OR o.recipient_id=$2)',[uuid(id),actor]);
  if(!r||r.archived_at||r.kind!=='personal'||r.owner_id!==r.current_owner)throw missing();
  await account(c,r.owner_id);await account(c,r.recipient_id);return r
 }
 async function proposal(c,actor,id){await ready(c);const r=await one(c,'SELECT * FROM dice_calendar.booking_proposals WHERE id=$1',[uuid(id)]);if(!r)throw missing();const o=await offer(c,actor,r.offer_id);return {r,o}}
 async function projected(c,actor,r){const v=requestDto(r);if(v.eventId)try{const x=await loadEvent(c,v.eventId,actor);if(!x.detail)delete v.eventId}catch(e){if(![403,404].includes(e.status))throw e;delete v.eventId}return v}
 async function currentSlot(c,o,r){if(!o.active||Number(o.revision)!==Number(r.offer_revision))throw conflict();const slot=proposedTime(o,iso(r.starts_at),iso(r.ends_at));if(!await one(c,"SELECT 1 WHERE now()<$1::timestamptz AND $1::timestamptz<now()+interval '94 days'",[slot.startsAt]))throw conflict();return slot}
 return {
  list:actor=>tx(async c=>{await ready(c);await account(c,actor);const ids=(await c.query('SELECT id FROM dice_calendar.booking_offers WHERE owner_id=$1 OR recipient_id=$1 ORDER BY id LIMIT 101',[actor])).rows;if(ids.length>100)throw fail(422,'Too many offers');const offers=[],proposals=[];for(const x of ids){try{const o=await offer(c,actor,x.id);offers.push(offerDto(o));const rows=(await c.query('SELECT * FROM dice_calendar.booking_proposals WHERE offer_id=$1 ORDER BY created_at DESC,id LIMIT 21',[o.id])).rows;for(const r of rows.slice(0,20))proposals.push(await projected(c,actor,r))}catch(e){if(![403,404].includes(e.status))throw e}}return {offers,proposals,coverageComplete:false}}),
  set:(actor,d,op)=>tx(c=>command(c,actor,op,'booking.offer',d,async key=>{
   await ready(c);object(d);const {r:cal,p}=await calendar(c,d.calendarId,actor,true);
   if(cal.owner_id!==actor||p!=='manage'||cal.kind!=='personal')throw denied();
   const target=string(d.recipientId,200);if(target===actor||typeof d.active!=='boolean'||d.confirm!==true)throw bad();await account(c,target);
   const windows=normalizeBookingWindows(d.windows),duration=d.duration;
   if(![15,30,45,60,90,120].includes(duration)||windows.some(w=>w.end-w.start<duration))throw bad();
   const valid=date(d.validUntil),today=local(new Date(),cal.zone).day;if(valid<today||valid>addDays(today,93))throw bad('Offer horizon must be within 93 days');
   const old=await one(c,'SELECT * FROM dice_calendar.booking_offers WHERE calendar_id=$1 AND recipient_id=$2',[cal.id,target]);if(rev(d.expectedRevision,0)!==Number(old?.revision??0))throw conflict();
   const r=await one(c,'INSERT INTO dice_calendar.booking_offers(calendar_id,owner_id,recipient_id,windows,duration_minutes,valid_until,active) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(calendar_id,recipient_id) DO UPDATE SET windows=EXCLUDED.windows,duration_minutes=EXCLUDED.duration_minutes,valid_until=EXCLUDED.valid_until,active=EXCLUDED.active,revision=dice_calendar.booking_offers.revision+1 RETURNING id',[cal.id,actor,target,JSON.stringify(windows),duration,valid,d.active]);
   await record(c,actor,key,cal,null,'booking.offer_changed',{offerId:r.id,expectedRevision:d.expectedRevision,active:d.active});await bump(c,[target]);return {ref:{id:r.id},value:offerDto(await offer(c,actor,r.id))}
  },async ref=>offerDto(await offer(c,actor,ref.id)))),
  request:(actor,id,d,op)=>tx(c=>command(c,actor,op,'booking.propose',[id,d],async key=>{
   const o=await offer(c,actor,id);if(o.recipient_id!==actor||d.confirm!==true)throw denied();
   const slot=await currentSlot(c,o,{offer_revision:rev(d.expectedOfferRevision),starts_at:instant(d.startsAt),ends_at:instant(d.endsAt)});
   if((await one(c,"SELECT count(*)::int AS n FROM dice_calendar.booking_proposals WHERE offer_id=$1 AND state='pending'",[id])).n>=20)throw fail(422,'Too many pending proposals');
   const r=await one(c,'INSERT INTO dice_calendar.booking_proposals(offer_id,offer_revision,requester_id,starts_at,ends_at) VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING RETURNING *',[id,o.revision,actor,slot.startsAt,slot.endsAt]);if(!r)throw conflict();
   await record(c,actor,key,{id:o.calendar_id,owner_id:o.owner_id},null,'booking.proposed',{proposalId:r.id,offerId:id,offerRevision:Number(o.revision)});await bump(c,[actor,o.owner_id]);return {ref:{id:r.id},value:requestDto(r)}
  },async ref=>{const {r}=await proposal(c,actor,ref.id);return projected(c,actor,r)})),
  resolve:(actor,id,d,op)=>tx(c=>command(c,actor,op,'booking.resolve',[id,d],async key=>{
   const {r,o}=await proposal(c,actor,id);
   if(d.confirm!==true||r.state!=='pending'||rev(d.expectedRevision)!==Number(r.revision))throw conflict();
   const state=d.state;if(state==='cancelled'?actor!==r.requester_id:state==='rejected'?actor!==o.owner_id:true)throw denied();
   const next=await one(c,'UPDATE dice_calendar.booking_proposals SET state=$2,revision=revision+1 WHERE id=$1 RETURNING *',[id,state]);await record(c,actor,key,{id:o.calendar_id,owner_id:o.owner_id},null,'booking.proposal_resolved',{proposalId:id,state,revision:Number(next.revision)});await bump(c,[o.owner_id,o.recipient_id]);return {ref:{id},value:requestDto(next)}
  },async ref=>{const {r}=await proposal(c,actor,ref.id);return projected(c,actor,r)})),
  async accept(actor,id,d,op){
   if(d.confirm!==true||d.acknowledgePartialAvailability!==true)throw bad();
   const title=string(d.title,300),expected=rev(d.expectedRevision),initial=await tx(async c=>{const {r,o}=await proposal(c,actor,id);if(o.owner_id!==actor)throw denied();return {r,o}});
   const {r,o}=initial,data={title,visibility:'private',time:{allDay:false,zone:o.zone,startsAt:iso(r.starts_at),endsAt:iso(r.ends_at)},attendees:[{userId:r.requester_id,role:'required'}]};
   let prior;
   return createReviewedEvent(actor,o.calendar_id,data,op,{
    fingerprint:fingerprint(['booking.accept',id,d]),
    before:async(c,{calendar:cal})=>{
     const current=await proposal(c,actor,id);prior=current.r;const offerNow=current.o;
     if(offerNow.owner_id!==actor||cal.id!==offerNow.calendar_id||cal.owner_id!==actor||cal.kind!=='personal')throw denied();
     if(prior.state==='accepted'){if(Number(prior.revision)!==expected+1)throw conflict();return}
     if(prior.state!=='pending'||Number(prior.revision)!==expected)throw conflict();
     const slot=await currentSlot(c,offerNow,prior);
     const result=await eventsInRange(c,actor,{startDate:slot.day,endDateExclusive:addDays(slot.day,1),zone:o.zone,calendarIds:[cal.id]});
     const overlap=result.events.some(e=>e.availability==='busy'&&(e.time.allDay||Date.parse(e.time.startsAt)<Date.parse(slot.endsAt)&&Date.parse(e.time.endsAt)>Date.parse(slot.startsAt)));
     if(overlap)throw conflict()
    },
    after:async(c,{event,replayed})=>{
     if(replayed){if(prior?.state!=='accepted'||prior.event_id!==event.id)throw conflict();return}
     if(prior?.state!=='pending')throw conflict();
     if(!(await c.query("UPDATE dice_calendar.booking_proposals SET state='accepted',event_id=$2,revision=revision+1 WHERE id=$1 AND state='pending' RETURNING id",[id,event.id])).rowCount)throw conflict();await record(c,actor,uuid(op),{id:o.calendar_id,owner_id:o.owner_id},null,'booking.proposal_accepted',{proposalId:id,eventId:event.id})
    }
   })
  }
 }
}
