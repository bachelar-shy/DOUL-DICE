// Safe bounded plain-text previews. No executable documents, markup or external fetches.
import {TextDecoder} from 'node:util';
import {readStoredAttachment} from './attachment-integrity.mjs';
const fail=(status,message)=>Object.assign(new Error(message),{status});
const allowed=/\.(?:txt|csv|tsv|log|md|json)$/i;
export function createTextPreview(db,social){
 function read(room,user,id,raw){
  social.active(room,user,id);
  if(raw!==null&&!/^[0-4]$/.test(raw))throw fail(400,'Invalid attachment part');
  const part=raw===null?0:Number(raw);
  if(!Number.isSafeInteger(part)||part<0||part>4)throw fail(400,'Invalid attachment part');
  const a=readStoredAttachment(db,id,part);
  if(!a)throw fail(404,'Attachment unavailable');
  if(!allowed.test(a.filename)||a.size>512*1024)throw fail(415,'Text preview unavailable');
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(a.content)}catch{throw fail(415,'Text preview unavailable')}
  if(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))throw fail(415,'Text preview unavailable');
  return {filename:a.filename,text,size:a.size}
 }
 return {read}
}
