import { createHash } from 'node:crypto';
import { fail } from './constants.mjs';

// Callers authorize the row before any storage access.
export async function attachmentResponse(attachmentStore, att, { download = false } = {}) {
  const bytes = await attachmentStore.get(att.storage_key, {
    encryption_key_id: att.encryption_key_id,
    encryption_nonce: att.encryption_nonce,
    encryption_tag: att.encryption_tag,
  });
  if(bytes.length!==Number(att.size_bytes)||createHash('sha256').update(bytes).digest('hex')!==att.sha256)throw fail(409,'CONTENT_UNAVAILABLE','Attachment unavailable');
  const encodedName = download && encodeURIComponent(att.original_filename).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase());
  return {
    status: 200,
    headers: {
      'Content-Type': att.mime_type,
      'Content-Disposition': download ? `attachment; filename*=UTF-8''${encodedName}` : 'inline',
      'Content-Length': String(bytes.length),
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
    body: bytes,
  };
}
