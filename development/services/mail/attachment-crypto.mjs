import {createCipheriv,createDecipheriv,randomBytes,createHash,timingSafeEqual} from 'node:crypto';
const unavailable=()=>Object.assign(Error('Encrypted attachment unavailable'),{status:503});
const validKeyId=id=>typeof id==='string'&&/^[A-Za-z0-9_.-]{1,80}$/.test(id);
function aad(meta,keyId){
 // Fixed, versioned encoding binds the ciphertext to the exact original item and metadata.
 return Buffer.from(JSON.stringify(['dice.mail.attachment.v1',meta.message_id,String(meta.source_version),meta.ordinal,meta.filename,meta.media_type,meta.size_bytes,meta.sha256,keyId]),'utf8')
}
function verify(meta,bytes){return Buffer.isBuffer(bytes)&&bytes.length===meta.size_bytes&&typeof meta.sha256==='string'&&/^[0-9a-f]{64}$/.test(meta.sha256)&&timingSafeEqual(createHash('sha256').update(bytes).digest(),Buffer.from(meta.sha256,'hex'))}
export function createAttachmentCipher({activeKeyId,resolveKey}={}){
 if(!validKeyId(activeKeyId)||typeof resolveKey!=='function')throw TypeError('Explicit key resolver required');
 async function key(id){if(!validKeyId(id))throw unavailable();let k;try{k=await resolveKey(id)}catch{throw unavailable()}if(!Buffer.isBuffer(k)||k.length!==32)throw unavailable();return Buffer.from(k)}
 return Object.freeze({
  async encrypt(meta,bytes){
   if(!verify(meta,bytes))throw unavailable();
   const id=activeKeyId,k=await key(id);
   try{const nonce=randomBytes(12),cipher=createCipheriv('aes-256-gcm',k,nonce);cipher.setAAD(aad(meta,id));const encrypted=Buffer.concat([cipher.update(bytes),cipher.final()]);return {keyId:id,nonce,tag:cipher.getAuthTag(),encrypted}}
   finally{k.fill(0)}
  },
  async decrypt(row){
   const k=await key(row.encryption_key_id);
   try{
    if(!Buffer.isBuffer(row.encryption_nonce)||row.encryption_nonce.length!==12||!Buffer.isBuffer(row.encryption_tag)||row.encryption_tag.length!==16||!Buffer.isBuffer(row.encrypted_bytes)||row.encrypted_bytes.length!==row.size_bytes)throw unavailable();
    const decipher=createDecipheriv('aes-256-gcm',k,row.encryption_nonce);decipher.setAAD(aad(row,row.encryption_key_id));decipher.setAuthTag(row.encryption_tag);const bytes=Buffer.concat([decipher.update(row.encrypted_bytes),decipher.final()]);
    if(!verify(row,bytes))throw unavailable();return bytes
   }catch{throw unavailable()}finally{k.fill(0)}
  }
 })
}
