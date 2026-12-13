import {randomUUID} from 'node:crypto';
import {bad,missing,fail,uuid} from './validation.mjs';
import {normalizeFixtureAttachments} from './attachments.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
export async function draftContentReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.draft_format_versions') IS NOT NULL AND to_regclass('dice_mail.draft_version_uploads') IS NOT NULL AS ok")).ok}
const styles=['bold','italic','underline'];
export function validateDraftFormat(text,ranges){
 if(!Array.isArray(ranges)||ranges.length>200)throw bad();
 const boundary=i=>i===0||i===text.length||!(/[\uDC00-\uDFFF]/u.test(text[i])&&/[\uD800-\uDBFF]/u.test(text[i-1]));
 let end=0;return ranges.map(r=>{
  if(!r||Object.keys(r).some(k=>!['start','end','styles'].includes(k))||!Number.isSafeInteger(r.start)||!Number.isSafeInteger(r.end)||r.start<end||r.end<=r.start||r.end>text.length||!boundary(r.start)||!boundary(r.end)||!Array.isArray(r.styles)||!r.styles.length||new Set(r.styles).size!==r.styles.length||r.styles.some(x=>!styles.includes(x)))throw bad('Invalid draft formatting');
  end=r.end;return {start:r.start,end:r.end,styles:styles.filter(x=>r.styles.includes(x))}
 })
}
const meta=r=>({id:r.id,name:r.filename,mediaType:r.media_type,size:r.size_bytes,sha256:r.sha256,scanState:'clean'});
// Reuse the reviewed AEAD implementation, with a distinct draft-object namespace
// inside its fixed AAD metadata (never a fabricated database message ID).
const cipherMeta=r=>({...r,message_id:'draft:'+r.draft_id+':'+r.id,source_version:1,ordinal:0});
export async function loadDraftContent(c,draftId,revision){
 if(!await draftContentReady(c))return {contentReady:false,formatRanges:[],uploads:[]};
 const f=await one(c,'SELECT ranges FROM dice_mail.draft_format_versions WHERE draft_id=$1 AND revision=$2',[draftId,revision]);
 const rows=(await c.query('SELECT u.id,u.filename,u.media_type,u.size_bytes,u.sha256 FROM dice_mail.draft_version_uploads v JOIN dice_mail.draft_uploads u ON u.draft_id=v.draft_id AND u.id=v.upload_id WHERE v.draft_id=$1 AND v.revision=$2 ORDER BY u.created_at,u.id',[draftId,revision])).rows;
 return {contentReady:true,formatRanges:f?.ranges??[],uploads:rows.map(meta)}
}
export async function storeDraftContent(c,{draftId,revision,bodyText,ranges,retain=[],raw=[],previousUploads=[],sourceFiles=[],cipher,scanner,approved=false}){
 const ready=await draftContentReady(c);
 if(!ready){if(ranges?.length||retain?.length||raw?.length)throw fail(503,'Draft content unavailable');return}
 const formats=validateDraftFormat(bodyText,ranges??[]);
 if(!Array.isArray(retain)||retain.length>10||!Array.isArray(raw))throw bad();
 const ids=retain.map(uuid);if(new Set(ids).size!==ids.length||ids.some(id=>!previousUploads.some(x=>x.id===id)))throw missing();
 const newFiles=normalizeFixtureAttachments(raw),retained=previousUploads.filter(x=>ids.includes(x.id));
 if(retained.length+newFiles.length+sourceFiles.length>10||[...retained,...newFiles,...sourceFiles].reduce((n,x)=>n+x.size,0)>2097152)throw bad('Draft attachment limits');
 if(newFiles.length){
  if(approved!==true||!cipher||typeof scanner!=='function')throw fail(503,'Approved draft upload scanner and encryption unavailable');
  const count=await one(c,'SELECT count(*)::int n,COALESCE(sum(size_bytes),0)::bigint bytes FROM dice_mail.draft_uploads WHERE draft_id=$1',[draftId]);
  if(count.n+newFiles.length>100||Number(count.bytes)+newFiles.reduce((n,x)=>n+x.size,0)>20*1024*1024)throw fail(422,'Draft attachment history limit');
 }
 for(const file of newFiles){
  let verdict;try{verdict=await scanner({bytes:Buffer.from(file.bytes),sha256:file.sha256,name:file.name,mediaType:file.mediaType,fixtureOnly:true,purpose:'draft_upload'})}catch{}
  if(verdict?.verdict!=='clean'||typeof verdict.engineVersion!=='string'||!verdict.engineVersion.trim()||verdict.engineVersion.length>100)throw fail(422,'Clean scan evidence required');
  const id=randomUUID(),row={draft_id:draftId,id,filename:file.name,media_type:file.mediaType,size_bytes:file.size,sha256:file.sha256};
  const encrypted=await cipher.encrypt(cipherMeta(row),file.bytes);
  await c.query('INSERT INTO dice_mail.draft_uploads(id,draft_id,filename,media_type,size_bytes,sha256,encryption_key_id,encryption_nonce,encryption_tag,encrypted_bytes,engine_version) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',[id,draftId,file.name,file.mediaType,file.size,file.sha256,encrypted.keyId,encrypted.nonce,encrypted.tag,encrypted.encrypted,verdict.engineVersion]);ids.push(id)
 }
 if(formats.length)await c.query('INSERT INTO dice_mail.draft_format_versions(draft_id,revision,ranges) VALUES($1,$2,$3)',[draftId,revision,JSON.stringify(formats)]);
 for(const id of ids)await c.query('INSERT INTO dice_mail.draft_version_uploads(draft_id,revision,upload_id) VALUES($1,$2,$3)',[draftId,revision,id])
}
export async function readDraftUpload(c,draftId,revision,id,cipher){
 if(!await draftContentReady(c))throw missing();
 const row=await one(c,'SELECT u.* FROM dice_mail.draft_version_uploads v JOIN dice_mail.draft_uploads u ON u.draft_id=v.draft_id AND u.id=v.upload_id WHERE v.draft_id=$1 AND v.revision=$2 AND u.id=$3',[draftId,revision,uuid(id)]);
 if(!row)throw missing();if(!cipher)throw fail(503,'Attachment encryption key unavailable');
 const bytes=await cipher.decrypt(cipherMeta(row));
 return {...meta(row),base64:bytes.toString('base64'),fixtureOnly:true}
}
