import {LIMITS,fail} from './constants.mjs';
import {assertStorageKey} from './attachment-store.mjs';
import {attachmentResponse} from './attachment-response.mjs';
import {validateAndSanitizeImage} from './image-security.mjs';
import {assertUuid} from './validation.mjs';

// The automation dispatcher has checked both the actor and this exact ticket.
// Resolve even a single requested UUID through the submitted report collection.
export async function readEvidenceImages({repo,attachmentStore,verifyImage,report,number,id}){
  if(!report||report.fb_number!==number)throw fail(404,'NOT_FOUND','Report not found');
  const rows=await repo.listReportAttachments(report.id);
  const unavailable=()=>fail(409,'CONTENT_UNAVAILABLE','Evidence image unavailable');
  if(rows.length>LIMITS.maxAttachmentsPerReport)throw unavailable();
  for(const a of rows){
    if(a.state!=='attached'||a.report_id!==report.id||a.uploader_id!==report.reporter_id||
      !a.attached_at||a.deleted_at||!LIMITS.allowedAttachmentMimes.includes(a.mime_type)||
      !Number.isSafeInteger(a.size_bytes)||a.size_bytes<1||a.size_bytes>LIMITS.maxAttachmentBytes||
      !Number.isInteger(a.width)||a.width<1||a.width>LIMITS.maxImageWidth||
      !Number.isInteger(a.height)||a.height<1||a.height>LIMITS.maxImageHeight||
      a.width*a.height>LIMITS.maxImagePixels)throw unavailable();
    assertUuid(a.id,'attachment_id');
  }
  if(!id)return {images:rows.map(({id,mime_type,size_bytes})=>({id,mime_type,size_bytes}))};
  const row=rows.find(a=>a.id===id);
  if(!row)throw fail(404,'NOT_FOUND','Evidence image not found');
  try{
    assertStorageKey(row.storage_key);
    const result=await attachmentResponse(attachmentStore,row);
    const image=validateAndSanitizeImage(result.body,row.mime_type);
    if(image.width!==row.width||image.height!==row.height||!image.bytes.equals(result.body))throw unavailable();
    await verifyImage(image);
    return {raw:true,...result};
  }catch{
    throw unavailable();
  }
}
