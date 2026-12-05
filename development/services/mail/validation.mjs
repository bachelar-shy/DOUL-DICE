import {createHash} from 'node:crypto';
export const fail=(status,message)=>Object.assign(new Error(message),{status});
export const bad=(m='Invalid mail request')=>fail(400,m);
export const denied=()=>fail(403,'Mail access unavailable');
export const missing=()=>fail(404,'Mail item unavailable');
export const conflict=()=>fail(409,'Mail changed; refresh and retry');
export const object=v=>{if(!v||typeof v!=='object'||Array.isArray(v))throw bad();return v};
export const uuid=v=>{if(typeof v!=='string'||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(v))throw bad();return v.toLowerCase()};
export const str=(v,max,min=1)=>{if(typeof v!=='string'||v.length>max||v.trim().length<min||v.includes('\0'))throw bad();return v};
export const choice=(v,a)=>{if(!a.includes(v))throw bad();return v};
export const rev=(v,min=1)=>{if(!Number.isSafeInteger(v)||v<min)throw bad();return v};
export const bool=v=>{if(typeof v!=='boolean')throw bad();return v};
export const address=v=>{const s=str(v,254).trim();if(!/^[^\s@<>;,\x00-\x1f]+@[^\s@<>;,\x00-\x1f]+\.[^\s@<>;,\x00-\x1f]+$/.test(s))throw bad('Invalid address');return s};
export function instant(v){if(typeof v!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v))throw bad('Explicit offset required');const a=new Date(v.slice(0,10)+'T00:00:00Z'),d=new Date(v);if(!Number.isFinite(+a)||a.toISOString().slice(0,10)!==v.slice(0,10)||+v.slice(11,13)>23||+v.slice(14,16)>59||!Number.isFinite(+d))throw bad('Invalid timestamp');return d.toISOString()}
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
export const hash=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
export function recipients(data){object(data);const out={};for(const k of ['to','cc','bcc']){const a=data[k]??[];if(!Array.isArray(a)||a.length>100)throw bad();out[k]=a.map(address)}const all=Object.values(out).flat().map(x=>x.toLowerCase());if(all.length>100||new Set(all).size!==all.length)throw bad('Duplicate or too many recipients');return out}
export function envelope(v){object(v);const result={...recipients(v),subject:str(v.subject??'',998,0)};if(/[\r\n]/.test(result.subject))throw bad('Invalid subject');return result}
