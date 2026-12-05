// Structured formatting only. No executable markup, CSS or arbitrary URLs.
const fail=(status,message)=>Object.assign(new Error(message),{status});
export const formatStyles=['bold','italic','underline','strike','code'];
export function validateMessageFormat(text,ranges){
  if(ranges==null)return [];
  if(!Array.isArray(ranges)||ranges.length>80)throw fail(400,'Invalid message formatting');
  const result=ranges.map(r=>{
   if(!r||typeof r!=='object'||!formatStyles.includes(r.style)||!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<0||r.end>text.length||r.start>=r.end)throw fail(400,'Invalid message formatting');
   // UTF-16 offsets must not split a surrogate pair.
   const split=i=>i>0&&i<text.length&&/[\uD800-\uDBFF]/.test(text[i-1])&&/[\uDC00-\uDFFF]/.test(text[i]);
   if(split(r.start)||split(r.end))throw fail(400,'Invalid message formatting');
   return {style:r.style,start:r.start,end:r.end}
  }).sort((a,b)=>a.style.localeCompare(b.style)||a.start-b.start||a.end-b.end);
  const merged=[];for(const r of result){const last=merged.at(-1);if(last?.style===r.style&&last.end>=r.start)last.end=Math.max(last.end,r.end);else merged.push(r)}return merged
 }
export function createMessageFormat(db){
 db.exec('CREATE TABLE IF NOT EXISTS message_formats(message_id TEXT PRIMARY KEY REFERENCES messages(id),ranges TEXT NOT NULL)');
 function put(id,ranges){if(ranges.length)db.prepare('INSERT INTO message_formats VALUES(?,?)').run(id,JSON.stringify(ranges))}
 function original(id){const row=db.prepare('SELECT ranges FROM message_formats WHERE message_id=?').get(id);return row?JSON.parse(row.ranges):[]}
 function visible(m){return m.revision?[]:original(m.id)}
 return {validate:validateMessageFormat,put,original,visible};
}
