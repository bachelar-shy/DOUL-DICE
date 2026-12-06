// Bounded local-date recurrence. No provider RRULE import or event materialization.
import {bad,choice,date,time,object,fail} from './validation.mjs';
const day=86400000,utc=d=>Date.parse(d+'T00:00:00Z');
export const addDays=(d,n)=>new Date(utc(d)+n*day).toISOString().slice(0,10);
const diff=(a,b)=>(utc(a)-utc(b))/day;
const weekday=d=>(new Date(utc(d)).getUTCDay()+6)%7+1;
const fmtCache=new Map();
function local(value,zone){
 let f=fmtCache.get(zone);if(!f){f=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});if(fmtCache.size>64)fmtCache.clear();fmtCache.set(zone,f)}
 const parts=Object.fromEntries(f.formatToParts(new Date(value)).map(x=>[x.type,x.value]));return parts.year+'-'+parts.month+'-'+parts.day+'T'+parts.hour+':'+parts.minute+':'+parts.second+'.'+String(new Date(value).getUTCMilliseconds()).padStart(3,'0')
}
function resolveLocal(target,zone){
 const base=Date.parse(target+'Z'),candidates=new Set();
 for(const h of [-36,-12,0,12,36]){const sample=base+h*3600000,offset=Date.parse(local(sample,zone)+'Z')-sample,actual=base-offset;if(local(actual,zone)===target)candidates.add(actual)}
 // Gap: skip, never silently move. Fold: first chronological instant.
 return candidates.size?Math.min(...candidates):null
}
export function anchorDay(t){return t.allDay?t.startDate:local(t.startsAt,t.zone).slice(0,10)}
export function ruleFor(input,t){
 object(input);time(t);const anchor=anchorDay(t),frequency=choice(input.frequency,['daily','weekly','monthly','yearly']),interval=input.interval??1;
 if(!Number.isSafeInteger(interval)||interval<1||interval>52)throw bad();
 const forever=input.forever===true;
 if(input.forever!==undefined&&typeof input.forever!=='boolean')throw bad('Invalid end condition');
 if(forever?input.count!=null||input.until!=null:(input.count==null)===(input.until==null))throw bad('Specify count, end date or no end');
 const count=input.count??null,until=input.until==null?null:date(input.until);
 if(count!==null&&(!Number.isSafeInteger(count)||count<1||count>1000)||until!==null&&(until<anchor||diff(until,anchor)>3660))throw bad();
 let weekdays=[];
 if(frequency==='weekly'){weekdays=input.weekdays??[weekday(anchor)];if(!Array.isArray(weekdays)||!weekdays.length||weekdays.length>7||new Set(weekdays).size!==weekdays.length||weekdays.some(w=>!Number.isInteger(w)||w<1||w>7)||!weekdays.includes(weekday(anchor)))throw bad();weekdays=[...weekdays].sort()}
 else if(input.weekdays?.length)throw bad();
 const monthlyMode=input.monthlyMode??'date';
 if(!['date','ordinal_weekday'].includes(monthlyMode)||monthlyMode!=='date'&&frequency!=='monthly')throw bad('Invalid monthly repeat mode');
 // Keep the historic canonical JSON identical for date-based rules. Derive
 // ordinal and weekday from the immutable anchor, rather than separate guesses.
 return {frequency,interval,count,until,weekdays,...(monthlyMode==='ordinal_weekday'?{monthlyMode}:{}),...(forever?{forever:true}:{})}
}
function scheduled(d,a,r){
 const n=diff(d,a);if(n<0)return false;
 if(r.frequency==='daily')return n%r.interval===0;
 if(r.frequency==='weekly')return Math.floor((n+weekday(a)-1)/7)%r.interval===0&&r.weekdays.includes(weekday(d));
 const months=(+d.slice(0,4)-+a.slice(0,4))*12+(+d.slice(5,7)-+a.slice(5,7));
 if(r.frequency==='monthly')return months%r.interval===0&&(r.monthlyMode==='ordinal_weekday'?weekday(d)===weekday(a)&&Math.ceil(Number(d.slice(8))/7)===Math.ceil(Number(a.slice(8))/7):d.slice(8)===a.slice(8));
 return (+d.slice(0,4)-+a.slice(0,4))%r.interval===0&&d.slice(5)===a.slice(5)
}
function occurrence(t,a,d){
 if(t.allDay)return {...t,startDate:d,endDateExclusive:addDays(d,diff(t.endDateExclusive,t.startDate))};
 if(d===a)return t; // Preserve exact original offset including a chosen fold.
 const localStart=local(t.startsAt,t.zone),start=resolveLocal(d+localStart.slice(10),t.zone);
 // Repeat wall-clock start, preserve elapsed duration; no invented local time.
 if(start===null)return null;
 return {...t,startsAt:new Date(start).toISOString(),endsAt:new Date(start+(Date.parse(t.endsAt)-Date.parse(t.startsAt))).toISOString()}
}
// For no-end rules only a bounded requested window is evaluated. Count-based
// legacy rules still count from the anchor, preserving skipped DST dates.
export function expandRecurrence(t,rule,through,{from=null}={}){
 const r=ruleFor(rule,t),a=anchorDay(t),end=date(through),first=from===null?a:date(from);
 if(end<a||end<first)return [];
 const lower=first>a?first:a,horizon=r.forever?end:addDays(a,3660),bounded=end>horizon?horizon:end;
 const max=r.until&&r.until<bounded?r.until:bounded,out=[];
 if(max<lower)return [];
 if(r.forever&&diff(max,lower)>3660)throw fail(422,'Narrow the no-end recurrence window');
 let count=0;
 for(let d=r.count===null?lower:a;d<=max;){
  if(scheduled(d,a,r)){
   const value=occurrence(t,a,d);if(value){count++;if(d>=lower)out.push({occurrenceKey:d,time:value});if(r.count!==null&&count>=r.count)break}
  }
  if(d===max)break;d=addDays(d,1)
 }
 return out
}
export function occurrenceOn(t,rule,key){
 const k=date(key);return expandRecurrence(t,rule,k,{from:k})[0]??null
}
// Maximum duration is validated at 366 days. Use actual duration plus two
// days for date/timezone boundaries, so no earlier overlapping item vanishes.
export function projectionStart(t,start){
 const days=t.allDay?diff(t.endDateExclusive,t.startDate):Math.ceil((Date.parse(t.endsAt)-Date.parse(t.startsAt))/day);
 return new Date(Math.max(utc('0001-01-01'),utc(date(start))-(days+2)*day)).toISOString().slice(0,10)
}

export function intersects(t,start,end,zone){
 if(t.allDay)return t.startDate<end&&t.endDateExclusive>start;
 // Resolve local midnight; unusual midnight gaps rejected instead of silently shifting.
 const a=resolveLocal(start+'T00:00:00.000',zone),b=resolveLocal(end+'T00:00:00.000',zone);
 if(a===null||b===null)throw fail(422,'Range crosses unsupported midnight transition');
 return Date.parse(t.startsAt)<b&&Date.parse(t.endsAt)>a
}

// Split only at a nominal occurrence, preserving all dates and elapsed times.
// The new anchor may alter interval phase; prove exact equivalence before use.
export function splitRecurrencePlan(anchor,rule,key){
 const k=date(key),a=anchorDay(anchor),r=ruleFor(rule,anchor);
 if(r.forever){
  const at=occurrenceOn(anchor,r,k);
  if(!at||k<=a)throw fail(422,'Choose an occurrence after the first');
  if(diff(k,a)>3661)throw fail(422,'No-end split beyond the supported finite history horizon');
  // A valid occurrence has the same modulo phase (week/month/year);
  // keeping weekdays and ordinal mode preserves the schedule indefinitely.
  // Preserve the earlier series as an inclusive finite end, not a guessed count.
  const priorRule=ruleFor({...r,forever:false,until:addDays(k,-1),count:null},anchor),nextRule=ruleFor(r,at.time);
  const through=addDays(k,3660),original=expandRecurrence(anchor,r,through,{from:k}),next=expandRecurrence(at.time,nextRule,through,{from:k});
  if(original.length!==next.length||original.some((o,i)=>o.occurrenceKey!==next[i].occurrenceKey||o.time.allDay!==next[i].time.allDay||(o.time.allDay?o.time.startDate!==next[i].time.startDate||o.time.endDateExclusive!==next[i].time.endDateExclusive:Date.parse(o.time.startsAt)!==Date.parse(next[i].time.startsAt)||Date.parse(o.time.endsAt)!==Date.parse(next[i].time.endsAt))))throw fail(422,'Split would alter recurrence dates');
  return {splitKey:k,priorRule,nextRule,nextAnchor:at.time,priorCount:null,nextCount:null}
 }
 const original=expandRecurrence(anchor,r,addDays(a,3660)),index=original.findIndex(o=>o.occurrenceKey===k);
 if(index<=0)throw fail(422,'Choose an occurrence after the first');
 const prior=ruleFor({...rule,count:index,until:null},anchor),nextAnchor=original[index].time;
 const next=ruleFor({...rule,count:original.length-index,until:null},nextAnchor);
 const compare=(a,b)=>a.length===b.length&&a.every((o,i)=>o.occurrenceKey===b[i].occurrenceKey&&o.time.allDay===b[i].time.allDay&&(o.time.allDay?o.time.startDate===b[i].time.startDate&&o.time.endDateExclusive===b[i].time.endDateExclusive:Date.parse(o.time.startsAt)===Date.parse(b[i].time.startsAt)&&Date.parse(o.time.endsAt)===Date.parse(b[i].time.endsAt)));
 if(!compare(expandRecurrence(anchor,prior,addDays(anchorDay(anchor),3660)),original.slice(0,index))||!compare(expandRecurrence(nextAnchor,next,addDays(k,3660)),original.slice(index)))throw fail(422,'Split would alter recurrence dates');
 return {splitKey:k,priorRule:prior,nextRule:next,nextAnchor,priorCount:index,nextCount:original.length-index}
}
