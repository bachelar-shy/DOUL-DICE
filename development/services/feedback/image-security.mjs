// Zero-dependency binary image verification & safe EXIF/metadata stripping
// for Feedback Center attachments: PNG, JPEG, WebP ONLY.
// Rejects SVG, HTML, scripts, polyglots, oversize files, and decompression bombs.

import { createHash } from 'node:crypto';
import { LIMITS, fail } from './constants.mjs';

const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_SAFE_CHUNKS = new Set([
  'IHDR',
  'PLTE',
  'tRNS',
  'IDAT',
  'IEND',
  'sRGB',
  'gAMA',
  'cHRM',
  'bKGD',
  'sBIT',
]);

const SOF_MARKERS = new Set([
  0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
]);

// Precomputed CRC32 table for PNG chunk validation
const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  CRC32_TABLE[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function checkDimensions(width, height) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1
  ) {
    throw fail(415, 'INVALID_IMAGE_BINARY', 'Invalid image dimensions');
  }
  const pixelCount = width * height;
  if (
    width > LIMITS.maxImageWidth ||
    height > LIMITS.maxImageHeight ||
    pixelCount > LIMITS.maxImagePixels
  ) {
    throw fail(
      415,
      'IMAGE_DIMENSIONS_EXCEEDED',
      `Image exceeds safe dimension/pixel limits (max ${LIMITS.maxImageWidth}x${LIMITS.maxImageHeight}, ${LIMITS.maxImagePixels} pixels)`
    );
  }
  return { width, height, pixelCount };
}

function inspectAndStripPng(buf) {
  if (buf.length < 33 || !buf.subarray(0, 8).equals(PNG_SIG)) {
    throw fail(415, 'INVALID_IMAGE_BINARY', 'Corrupt PNG header');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  let sawIhdr = false;
  let sawIdat = false;
  let sawIend = false;
  let strippedCount = 0;
  const keptChunks = [PNG_SIG];

  while (offset < buf.length) {
    if (offset + 12 > buf.length) {
      throw fail(415, 'INVALID_IMAGE_BINARY', 'Truncated PNG chunk');
    }
    const len = buf.readUInt32BE(offset);
    const type = buf.toString('ascii', offset + 4, offset + 8);
    if (!/^[A-Za-z]{4}$/.test(type)) {
      throw fail(415, 'INVALID_IMAGE_BINARY', 'Invalid PNG chunk type');
    }
    const end = offset + 12 + len;
    if (end > buf.length) {
      throw fail(415, 'INVALID_IMAGE_BINARY', 'Truncated PNG chunk payload');
    }
    const storedCrc = buf.readUInt32BE(end - 4);
    const computedCrc = crc32(buf.subarray(offset + 4, end - 4));
    if (storedCrc !== computedCrc) {
      throw fail(415, 'INVALID_IMAGE_BINARY', `PNG CRC mismatch in chunk ${type}`);
    }

    if (!sawIhdr) {
      if (type !== 'IHDR' || len !== 13) {
        throw fail(415, 'INVALID_IMAGE_BINARY', 'PNG must begin with valid IHDR');
      }
      width = buf.readUInt32BE(offset + 8);
      height = buf.readUInt32BE(offset + 12);
      sawIhdr = true;
    }
    if (type === 'IDAT') sawIdat = true;
    if (type === 'IEND') {
      if (len !== 0) throw fail(415, 'INVALID_IMAGE_BINARY', 'Invalid IEND chunk');
      sawIend = true;
      keptChunks.push(buf.subarray(offset, end));
      offset = end;
      break;
    }

    if (PNG_SAFE_CHUNKS.has(type)) {
      keptChunks.push(buf.subarray(offset, end));
    } else {
      strippedCount++;
    }
    offset = end;
  }

  if (!sawIhdr || !sawIdat || !sawIend || offset !== buf.length) {
    throw fail(415, 'INVALID_IMAGE_BINARY', 'Incomplete PNG or trailing data after IEND');
  }
  const dims = checkDimensions(width, height);
  const sanitized = strippedCount > 0 ? Buffer.concat(keptChunks) : Buffer.from(buf);
  return {
    mimeType: 'image/png',
    ...dims,
    bytes: sanitized,
    metadataStripped: true,
    strippedSegments: strippedCount,
  };
}

function inspectAndStripJpeg(buf) {
  if(buf.length<12||buf[0]!==0xff||buf[1]!==0xd8)throw fail(415,'INVALID_IMAGE_BINARY','Corrupt JPEG header');
  let i=2,width=0,height=0,sawSof=false,sawSos=false,sawEoi=false,strippedCount=0,inScan=false;
  const kept=[buf.subarray(0,2)];
  while(i<buf.length){
    if(inScan){
      // Preserve entropy-coded scan bytes including byte stuffing and restart
      // markers; a real marker ends the scan (progressive JPEG may have many).
      const start=i;
      while(i<buf.length){
        if(buf[i]!==0xff){i++;continue}
        let j=i+1;while(j<buf.length&&buf[j]===0xff)j++;
        if(j>=buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Truncated JPEG scan');
        const marker=buf[j];
        if(marker===0x00||(marker>=0xd0&&marker<=0xd7)){i=j+1;continue}
        break
      }
      if(i>start)kept.push(buf.subarray(start,i));
      inScan=false;continue
    }
    if(buf[i]!==0xff)throw fail(415,'INVALID_IMAGE_BINARY','Malformed JPEG marker sequence');
    const start=i;while(i<buf.length&&buf[i]===0xff)i++;
    if(i>=buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Truncated JPEG marker');
    const marker=buf[i++];
    if(marker===0xd9){
      if(!sawSos||i!==buf.length)throw fail(415,'INVALID_IMAGE_BINARY','JPEG trailing data or missing scan');
      kept.push(buf.subarray(start,i));sawEoi=true;break
    }
    if(marker===0xd8||marker===0x00)throw fail(415,'INVALID_IMAGE_BINARY','Unexpected JPEG marker');
    if(marker===0x01||(marker>=0xd0&&marker<=0xd7)){kept.push(buf.subarray(start,i));continue}
    if(i+2>buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Truncated JPEG segment');
    const len=buf.readUInt16BE(i),end=i+len;
    if(len<2||end>buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Invalid JPEG segment length');
    if(SOF_MARKERS.has(marker)){
      if(len<8||sawSof)throw fail(415,'INVALID_IMAGE_BINARY','Invalid JPEG frame');
      height=buf.readUInt16BE(i+3);width=buf.readUInt16BE(i+5);checkDimensions(width,height);sawSof=true;
    }
    if(marker===0xda){if(!sawSof)throw fail(415,'INVALID_IMAGE_BINARY','JPEG missing frame');sawSos=true;inScan=true}
    // Strip metadata in all marker segments, including between progressive scans.
    // Keep only the fixed-size JFIF header with no thumbnail and Adobe color
    // transform header (no embedded user metadata).
    const fixedJfif=marker===0xe0&&len===16&&buf.toString('ascii',i+2,i+7)==='JFIF\0'&&buf[end-2]===0&&buf[end-1]===0;
    const adobe=marker===0xee&&len===14&&buf.toString('ascii',i+2,i+7)==='Adobe';
    if(((marker>=0xe0&&marker<=0xef)&&!fixedJfif&&!adobe)||marker===0xfe)strippedCount++;
    else kept.push(buf.subarray(start,end));
    i=end
  }
  if(!sawSof||!sawSos||!sawEoi)throw fail(415,'INVALID_IMAGE_BINARY','Incomplete JPEG');
  return {mimeType:'image/jpeg',...checkDimensions(width,height),bytes:Buffer.concat(kept),metadataStripped:true,strippedSegments:strippedCount}
}

function inspectAndStripWebp(buf) {
  if(buf.length<20||buf.toString('ascii',0,4)!=='RIFF'||buf.toString('ascii',8,12)!=='WEBP'||buf.readUInt32LE(4)+8!==buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Corrupt WebP container');
  let offset=12,width=0,height=0,canvas=null,frame=false,alpha=false,strippedCount=0;
  const kept=[];
  while(offset<buf.length){
    if(offset+8>buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Truncated WebP chunk');
    const type=buf.toString('ascii',offset,offset+4),size=buf.readUInt32LE(offset+4),start=offset+8,end=start+size+(size&1);
    if(end>buf.length)throw fail(415,'INVALID_IMAGE_BINARY','Truncated WebP payload');
    if(type==='VP8X'){
      if(size!==10||canvas||offset!==12||(buf[start]&0x02))throw fail(415,'INVALID_IMAGE_BINARY','Only static WebP images are supported');
      canvas={width:1+buf.readUIntLE(start+4,3),height:1+buf.readUIntLE(start+7,3)};checkDimensions(canvas.width,canvas.height);
      const copy=Buffer.from(buf.subarray(offset,end));copy[8]&=~(0x20|0x08|0x04);kept.push(copy)
    }else if(type==='VP8L'||type==='VP8 '){
      if(frame)throw fail(415,'INVALID_IMAGE_BINARY','Multiple WebP frames');
      if(type==='VP8L'){
        if(size<5||buf[start]!==0x2f)throw fail(415,'INVALID_IMAGE_BINARY','Invalid WebP lossless frame');
        const bits=buf.readUInt32LE(start+1);width=1+(bits&0x3fff);height=1+((bits>>>14)&0x3fff)
      }else{
        if(size<10||buf[start+3]!==0x9d||buf[start+4]!==0x01||buf[start+5]!==0x2a)throw fail(415,'INVALID_IMAGE_BINARY','Invalid WebP frame');
        width=buf.readUInt16LE(start+6)&0x3fff;height=buf.readUInt16LE(start+8)&0x3fff
      }
      checkDimensions(width,height);if(canvas&&(canvas.width!==width||canvas.height!==height))throw fail(415,'INVALID_IMAGE_BINARY','WebP frame and canvas differ');
      frame=true;kept.push(buf.subarray(offset,end))
    }else if(type==='ALPH'){
      if(alpha||frame||!canvas)throw fail(415,'INVALID_IMAGE_BINARY','Invalid WebP alpha chunk');alpha=true;kept.push(buf.subarray(offset,end))
    }else if(type==='ANIM'||type==='ANMF')throw fail(415,'INVALID_IMAGE_BINARY','Only static WebP images are supported');
    else strippedCount++;
    offset=end
  }
  if(!frame)throw fail(415,'INVALID_IMAGE_BINARY','WebP frame missing');
  const body=Buffer.concat(kept),header=Buffer.alloc(12);header.write('RIFF');header.writeUInt32LE(4+body.length,4);header.write('WEBP',8);
  return {mimeType:'image/webp',...checkDimensions(width,height),bytes:Buffer.concat([header,body]),metadataStripped:true,strippedSegments:strippedCount}
}

function rejectDisallowedTextFormats(buf) {
  const head = buf.subarray(0, Math.min(buf.length, 256)).toString('utf8').trimStart().toLowerCase();
  if (
    head.startsWith('<svg') ||
    head.startsWith('<?xml') ||
    head.startsWith('<!doctype html') ||
    head.startsWith('<html') ||
    head.startsWith('<script') ||
    head.startsWith('%pdf-')
  ) {
    throw fail(415, 'UNSUPPORTED_IMAGE_TYPE', 'SVG, HTML, XML, PDF, and script files are forbidden');
  }
}

export function validateAndSanitizeImage(rawBytes, declaredMime = null) {
  if (!Buffer.isBuffer(rawBytes)) {
    throw fail(400, 'INVALID_INPUT', 'Image bytes must be a Buffer');
  }
  if (rawBytes.length === 0) {
    throw fail(400, 'INVALID_INPUT', 'Empty image upload');
  }
  if (rawBytes.length > LIMITS.maxAttachmentBytes) {
    throw fail(413, 'ATTACHMENT_TOO_LARGE', `Image exceeds ${LIMITS.maxAttachmentBytes} bytes (10 MiB) limit`);
  }
  if (declaredMime && !LIMITS.allowedAttachmentMimes.includes(declaredMime)) {
    throw fail(415, 'UNSUPPORTED_IMAGE_TYPE', 'Only PNG, JPEG, and WebP images are allowed');
  }

  rejectDisallowedTextFormats(rawBytes);

  let parsed;
  if (rawBytes.length >= 8 && rawBytes.subarray(0, 8).equals(PNG_SIG)) {
    parsed = inspectAndStripPng(rawBytes);
  } else if (rawBytes.length >= 3 && rawBytes[0] === 0xff && rawBytes[1] === 0xd8) {
    parsed = inspectAndStripJpeg(rawBytes);
  } else if (
    rawBytes.length >= 12 &&
    rawBytes.toString('ascii', 0, 4) === 'RIFF' &&
    rawBytes.toString('ascii', 8, 12) === 'WEBP'
  ) {
    parsed = inspectAndStripWebp(rawBytes);
  } else {
    throw fail(415, 'UNSUPPORTED_IMAGE_TYPE', 'Unsupported or unrecognized image format; only PNG, JPEG, and WebP are allowed');
  }

  if (declaredMime && declaredMime !== parsed.mimeType) {
    throw fail(415, 'UNSUPPORTED_IMAGE_TYPE', `Declared MIME ${declaredMime} does not match decoded image ${parsed.mimeType}`);
  }
  if (parsed.bytes.length > LIMITS.maxAttachmentBytes) {
    throw fail(413, 'ATTACHMENT_TOO_LARGE', 'Sanitized image exceeds 10 MiB limit');
  }

  const sha256 = createHash('sha256').update(parsed.bytes).digest('hex');
  return {
    mimeType: parsed.mimeType,
    width: parsed.width,
    height: parsed.height,
    pixelCount: parsed.pixelCount,
    sizeBytes: parsed.bytes.length,
    sha256,
    metadataStripped: parsed.metadataStripped,
    strippedSegments: parsed.strippedSegments,
    bytes: parsed.bytes,
  };
}

export function decodeBase64Image(dataBase64) {
  if (typeof dataBase64 !== 'string' || !dataBase64.length) {
    throw fail(400, 'INVALID_INPUT', 'data_base64 is required');
  }
  const maxB64Len = Math.ceil(LIMITS.maxAttachmentBytes / 3) * 4 + 4;
  if (dataBase64.length > maxB64Len) {
    throw fail(413, 'ATTACHMENT_TOO_LARGE', 'Image exceeds 10 MiB limit');
  }
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(dataBase64) || dataBase64.length % 4 !== 0) {
    throw fail(400, 'INVALID_INPUT', 'Malformed base64 image data');
  }
  const buf = Buffer.from(dataBase64, 'base64');
  if (buf.length === 0 || buf.length > LIMITS.maxAttachmentBytes) {
    throw fail(413, 'ATTACHMENT_TOO_LARGE', 'Image exceeds 10 MiB limit');
  }
  return buf;
}
