import {createHash} from 'node:crypto';
import {bad,choice,uuid,object,missing,fail} from './validation.mjs';
const one=async(c,q,p=[])=>(await c.query(q,p)).rows[0]??null;
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const meta=r=>({id:r.id,name:r.filename,mediaType:r.media_type,size:r.size_bytes,sha256:r.sha256});
export async function attachmentsReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.attachments') IS NOT NULL AS ready")).ready}
export function normalizeFixtureAttachments(raw=[]){
 if(!Array.isArray(raw)||raw.length>10)throw bad('Too many attachments');
 let total=0;
 return raw.map(v=>{
  object(v);const name=v.name?.normalize?.('NFC');
  if(typeof name!=='string'||!name.trim()||name.length>180||/[\\/\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(name)||['.','..'].includes(name.trim()))throw bad('Unsafe filename');
  const mediaType=choice(v.mediaType,['text/plain','application/octet-stream']);
  if(typeof v.base64!=='string'||v.base64.length>1398104||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(v.base64))throw bad('Invalid attachment encoding');
  const bytes=Buffer.from(v.base64,'base64');total+=bytes.length;
  if(!bytes.length||bytes.length>1048576||total>2097152||bytes.toString('base64')!==v.base64)throw bad('Attachment size or encoding');
  return {name,mediaType,size:bytes.length,sha256:digest(bytes),bytes}
 })
}
export async function encryptionReady(c){return !!await one(c,"SELECT 1 FROM information_schema.columns WHERE table_schema='dice_mail' AND table_name='attachments' AND column_name='encrypted_bytes'")}
export async function scanReady(c){return !!(await one(c,"SELECT to_regclass('dice_mail.attachment_scan_results') IS NOT NULL AS ready")).ready}
async function scanFixture(c,id,file,scanner){
 let verdict='unavailable',engineVersion='unconfigured';
 if(typeof scanner==='function')try{
  const v=await scanner({bytes:Buffer.from(file.bytes),sha256:file.sha256,name:file.name,mediaType:file.mediaType,fixtureOnly:true});
  if(v&&['clean','quarantined','unavailable'].includes(v.verdict)&&typeof v.engineVersion==='string'&&v.engineVersion.trim()&&v.engineVersion.length<=100){verdict=v.verdict;engineVersion=v.engineVersion}
 }catch{/* No provider data or errors in journal. */}
 await c.query('INSERT INTO dice_mail.attachment_scan_results(attachment_id,verdict,engine_version) VALUES($1,$2,$3)',[id,verdict,engineVersion])
}
export async function insertFixtureAttachments(c,id,version,files,cipher,scanner){
 if(!files.length)return;
 const encrypted=await encryptionReady(c),scanned=await scanReady(c);
 if(scanned&&!encrypted)throw fail(503,'Encrypted payload required for scan gate');
 if(encrypted&&!cipher)throw fail(503,'Attachment encryption key unavailable');
 for(const [i,a] of files.entries()){
  if(encrypted){
   const meta={message_id:id,source_version:version,ordinal:i,filename:a.name,media_type:a.mediaType,size_bytes:a.size,sha256:a.sha256};
   const v=await cipher.encrypt(meta,a.bytes);
   const inserted=await one(c,'INSERT INTO dice_mail.attachments(message_id,source_version,ordinal,filename,media_type,size_bytes,sha256,encryption_key_id,encryption_nonce,encryption_tag,encrypted_bytes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id',[id,version,i,a.name,a.mediaType,a.size,a.sha256,v.keyId,v.nonce,v.tag,v.encrypted]);if(scanned)await scanFixture(c,inserted.id,a,scanner)
  }else{
   if(cipher)throw fail(503,'Attachment encryption migration unavailable');
   await c.query('INSERT INTO dice_mail.attachments(message_id,source_version,ordinal,filename,media_type,size_bytes,sha256,fixture_bytes) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[id,version,i,a.name,a.mediaType,a.size,a.sha256,a.bytes])
  }
 }
}
export async function nativeAttachments(c,id,version){
 if(!await attachmentsReady(c))return [];
 const scanned=await scanReady(c),rows=(await c.query(scanned?"SELECT a.id,a.filename,a.media_type,a.size_bytes,a.sha256,COALESCE(s.verdict,'unavailable') AS verdict FROM dice_mail.attachments a LEFT JOIN dice_mail.attachment_scan_results s ON s.attachment_id=a.id WHERE a.message_id=$1 AND a.source_version=$2 ORDER BY a.ordinal":"SELECT id,filename,media_type,size_bytes,sha256 FROM dice_mail.attachments WHERE message_id=$1 AND source_version=$2 ORDER BY ordinal",[id,version])).rows;
 return rows.map(r=>({...meta(r),...(scanned?{scanState:r.verdict}:{})}))
}
export async function selectedAttachments(c,id,version,raw=[]){
 if(!Array.isArray(raw)||raw.length>10)throw bad();
 const ids=raw.map(uuid);if(new Set(ids).size!==ids.length)throw bad();
 if(!ids.length)return [];
 if(!await attachmentsReady(c))throw fail(503,'Attachments unavailable');
 const all=await nativeAttachments(c,id,version),selected=all.filter(a=>ids.includes(a.id));if(selected.length!==ids.length)throw missing();if(selected.some(a=>a.scanState&&a.scanState!=='clean'))throw fail(422,'Attachment quarantined or scan unavailable');return selected
}
export async function sharedAttachments(c,shareId){
 if(!await attachmentsReady(c))return [];
 const scanned=await scanReady(c),q='SELECT a.id,a.filename,a.media_type,a.size_bytes,a.sha256 FROM dice_mail.share_attachments s JOIN dice_mail.attachments a ON a.id=s.attachment_id '+(scanned?"JOIN dice_mail.attachment_scan_results scan ON scan.attachment_id=a.id AND scan.verdict='clean' ":"")+'WHERE s.share_id=$1 ORDER BY a.ordinal';
 return (await c.query(q,[shareId])).rows.map(meta)
}
export async function readFixtureAttachment(c,attachmentId,allowed,cipher){
 const id=uuid(attachmentId);if(!allowed.some(x=>x.id===id))throw missing();
 if(await scanReady(c)&&!await one(c,"SELECT 1 FROM dice_mail.attachment_scan_results WHERE attachment_id=$1 AND verdict='clean'",[id]))throw missing();
 const r=await one(c,'SELECT * FROM dice_mail.attachments WHERE id=$1',[id]);if(!r)throw missing();
 let bytes;
 if(r.encrypted_bytes!=null){
  if(!cipher)throw fail(503,'Attachment encryption key unavailable');
  bytes=await cipher.decrypt(r)
 }else{
  // Legacy synthetic rows remain readable only on a pre-encryption schema.
  // Do not silently downgrade encrypted mode or expose old plaintext.
  if(cipher||await encryptionReady(c))throw fail(503,'Legacy attachment migration required');
  bytes=r.fixture_bytes
 }
 if(!Buffer.isBuffer(bytes)||bytes.length!==r.size_bytes||digest(bytes)!==r.sha256)throw fail(503,'Attachment integrity failure');
 // JSON transport for isolated preview. Host must implement authenticated binary
 // download with Content-Disposition attachment, no sniff and no inline preview.
 return {...meta(r),base64:bytes.toString('base64'),fixtureOnly:true}
}
