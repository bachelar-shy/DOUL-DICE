import {createHash} from 'node:crypto';
export const fail=(status,message)=>Object.assign(new Error(message),{status});
export const bad=(message='Invalid calendar request')=>fail(400,message);
export const denied=()=>fail(403,'Calendar access unavailable');
export const missing=()=>fail(404,'Calendar item unavailable');
export const conflict=()=>fail(409,'Calendar changed; refresh and retry');
export const object=v=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v};
export const uuid=v=>{if(typeof v!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v))throw bad();return v.toLowerCase()};
export const string=(v,max,min=1)=>{if(typeof v!=='string'||v.trim().length<min||v.length>max||v.includes('\0'))throw bad();return v.trim()};
export const choice=(v,a)=>{if(!a.includes(v))throw bad();return v};
export const rev=(v,min=1)=>{if(!Number.isSafeInteger(v)||v<min)throw bad();return v};
export function zone(v){if(typeof v!=='string'||v.length>100||!(/^[A-Za-z][A-Za-z0-9_+/-]*$/.test(v)))throw bad('Invalid time zone');try{return new Intl.DateTimeFormat('en',{timeZone:v}).resolvedOptions().timeZone}catch{throw bad('Invalid time zone')}}
export function date(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\d$/.test(v))throw bad('Invalid date');let d=new Date(v+'T00:00:00Z');if(!Number.isFinite(+d)||d.toISOString().slice(0,10)!==v||v.slice(0,4)==='0000')throw bad('Invalid date');return v}
export function instant(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v))throw bad('Explicit offset required');date(v.slice(0,10));if(+v.slice(11,13)>23||+v.slice(14,16)>59||v.slice(17,19).match(/^\d\d$/)&&+v.slice(17,19)>59)throw bad('Invalid time');const d=new Date(v);if(!Number.isFinite(+d))throw bad('Invalid time');return d.toISOString()}
export function time(t){object(t);const z=zone(t.zone);if(t.allDay===true){if(t.startsAt!=null||t.endsAt!=null)throw bad('Mixed all-day and timed values');const a=date(t.startDate),b=date(t.endDateExclusive);if(b<=a||(+new Date(b)-+new Date(a))>366*86400000)throw bad('Invalid all-day range');return {all_day:true,zone:z,starts_at:null,ends_at:null,start_date:a,end_date:b}}if(t.allDay!==false||t.startDate!=null||t.endDateExclusive!=null)throw bad('Invalid time representation');const a=instant(t.startsAt),b=instant(t.endsAt);if(b<=a||(+new Date(b)-+new Date(a))>366*86400000)throw bad('Invalid time range');return {all_day:false,zone:z,starts_at:a,ends_at:b,start_date:null,end_date:null}}
export function range(q){const start=date(q.startDate),end=date(q.endDateExclusive),z=zone(q.zone);if(end<=start||(+new Date(end)-+new Date(start))>93*86400000)throw bad('Range must be within 93 days');return [start,end,z]}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const fingerprint=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
