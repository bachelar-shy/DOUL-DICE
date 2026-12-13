// Local-day wall-clock projection; no native data writes or inferred permissions.
const minute=60000;
const fmt=new Map();
export function addDays(day, count) {
 const date=new Date(day+'T12:00:00Z');
 date.setUTCDate(date.getUTCDate()+count);
 return date.toISOString().slice(0,10);
}
export function startOfWeek(day, weekStart) {
 const weekday=new Date(day+'T12:00:00Z').getUTCDay();
 return addDays(day,-((weekday-weekStart+7)%7));
}
export function isoWeekNumber(day) {
 const thursday=new Date(day+'T12:00:00Z');
 thursday.setUTCDate(thursday.getUTCDate()+4-(thursday.getUTCDay()||7));
 const first=new Date(thursday);
 first.setUTCMonth(0,1);
 return Math.ceil(((thursday-first)/86400000+1)/7);
}
// Half-open date range shared by the month grid and the visible-range query.
export function monthGridRange(anchor, weekStart) {
 const first=anchor.slice(0,7)+'-01';
 const last=new Date(first+'T12:00:00Z');
 last.setUTCMonth(last.getUTCMonth()+1,0);
 const lastWeek=startOfWeek(last.toISOString().slice(0,10),weekStart);
 return [startOfWeek(first,weekStart),addDays(lastWeek,7)];
}
export function localParts(value,zone){
 let f=fmt.get(zone);if(!f){f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});if(fmt.size>32)fmt.clear();fmt.set(zone,f)}
 const p=Object.fromEntries(f.formatToParts(new Date(value)).map(x=>[x.type,x.value]));
 return {day:p.year+'-'+p.month+'-'+p.day,minute:Number(p.hour)*60+Number(p.minute)}
}
export function daySlots(events,day,zone){
 const allDay=[],timed=[];
 for(const event of events){
  const t=event.time;
  if(t.allDay){if(t.startDate<=day&&day<t.endDateExclusive)allDay.push(event);continue}
  const a=localParts(t.startsAt,zone),b=localParts(t.endsAt,zone);
  if(a.day>day||b.day<day||b.day===day&&b.minute===0&&a.day<day)continue;
  const start=a.day<day?0:a.minute,end=b.day>day?1440:b.minute;
  // A fold can make elapsed time positive even if wall clock goes backwards.
  if(end<=start){if(a.day===day)timed.push({event,start,end:Math.min(1440,start+Math.max(15,(Date.parse(t.endsAt)-Date.parse(t.startsAt))/minute)),ambiguous:true});continue}
  timed.push({event,start,end,ambiguous:false})
 }
 timed.sort((a,b)=>a.start-b.start||b.end-a.end);
 // Allocate non-overlapping lanes inside connected overlap groups.
 let group=[],lanes=[],groupEnd=-1;
 const flush=()=>{for(const item of group){item.lanes=lanes.length;item.groupStart=group[0].start;item.groupEnd=groupEnd}group=[];lanes=[];groupEnd=-1};
 for(const item of timed){
  if(item.start>=groupEnd)flush();
  let lane=lanes.findIndex(e=>e<=item.start);if(lane<0)lane=lanes.length;lanes[lane]=item.end;
  item.lane=lane;group.push(item);groupEnd=Math.max(groupEnd,item.end)
 }
 flush();return {allDay,timed}
}
export function moveTimed(event,day,minutes,zone,resolve){
 if(!event||event.kind==='busy'||event.time.allDay||!(event.canEdit||event.canEditOccurrence)||!Number.isInteger(minutes)||minutes<0||minutes>=1440||minutes%15!==0)throw Error('Move not permitted');
 const h=String(Math.floor(minutes/60)).padStart(2,'0'),m=String(minutes%60).padStart(2,'0');
 const startsAt=resolve(day,h+':'+m,zone),duration=Date.parse(event.time.endsAt)-Date.parse(event.time.startsAt);
 if(!(duration>0))throw Error('Invalid duration');
 return {allDay:false,zone:event.time.zone,startsAt,endsAt:new Date(Date.parse(startsAt)+duration).toISOString()}
}

export function moveAllDay(event,day){
 if(!event||event.kind==='busy'||!event.time.allDay||!(event.canEdit||event.canEditOccurrence)||!/^\d{4}-\d{2}-\d{2}$/.test(day))throw Error('Move not permitted');
 const start=Date.parse(day+'T00:00:00Z'),length=Date.parse(event.time.endDateExclusive+'T00:00:00Z')-Date.parse(event.time.startDate+'T00:00:00Z');
 if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==day||!(length>0))throw Error('Invalid day');
 return {...event.time,startDate:day,endDateExclusive:new Date(start+length).toISOString().slice(0,10)}
}

// A dense connected group is presented once, with all authorized original
// entries available in a detail list. No event is discarded or re-identified.
export function compactTimedSlots(timed,maxLanes=4){
 if(!Array.isArray(timed)||!Number.isInteger(maxLanes)||maxLanes<2||maxLanes>20)throw Error('Invalid display limit');
 const out=[],groups=new Map();
 for(const item of timed){
  if(item.lanes<=maxLanes){out.push(item);continue}
  const key=item.groupStart+':'+item.groupEnd;
  if(!groups.has(key)){const g={overflow:true,start:item.groupStart,end:item.groupEnd,items:[]};groups.set(key,g);out.push(g)}
  groups.get(key).items.push(item)
 }
 return out
}
