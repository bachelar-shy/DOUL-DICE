import assert from 'node:assert/strict';
import test from 'node:test';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, rm, stat, readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  LIMITS,
  assertStorageKey,
  createFeedbackService,
  createFileAttachmentStore,
  createMemoryAttachmentStore,
  createMemoryFeedbackRepository,
  validateAndSanitizeImage,
} from '../services/feedback/index.mjs';

// --- Minimal valid synthetic binary image builders (no external libs) ---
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
function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([t, data])), 0);
  return Buffer.concat([len, t, data, crcBuf]);
}
function buildSyntheticPng({ width = 16, height = 12, extraChunks = [] } = {}) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  const idat = Buffer.from([0x78, 0x9c, 0x63, 0x00, 0x00, 0x00, 0x02, 0x00, 0x01]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), ...extraChunks, pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}
function buildSyntheticJpeg({ width = 32, height = 24, withExif = false } = {}) {
  const soi = Buffer.from([0xff, 0xd8]);
  const app0 = Buffer.from([0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]);
  const exifPayload = Buffer.from('Exif\0\0SECRET_GPS_COORD_12345', 'ascii');
  const app1 = withExif
    ? Buffer.concat([Buffer.from([0xff, 0xe1, (exifPayload.length + 2) >> 8, (exifPayload.length + 2) & 0xff]), exifPayload])
    : Buffer.alloc(0);
  const comPayload = Buffer.from('PRIVATE_COMMENT', 'ascii');
  const com = withExif
    ? Buffer.concat([Buffer.from([0xff, 0xfe, (comPayload.length + 2) >> 8, (comPayload.length + 2) & 0xff]), comPayload])
    : Buffer.alloc(0);
  const sof0 = Buffer.from([0xff, 0xc0, 0x00, 0x0b, 0x08, (height >> 8) & 0xff, height & 0xff, (width >> 8) & 0xff, width & 0xff, 0x01, 0x01, 0x11, 0x00]);
  const sos = Buffer.from([0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00, 0x00]);
  const eoi = Buffer.from([0xff, 0xd9]);
  return Buffer.concat([soi, app0, app1, com, sof0, sos, eoi]);
}
function riffChunk(fourcc, payload) {
  const header = Buffer.alloc(8);
  header.write(fourcc, 0, 'ascii');
  header.writeUInt32LE(payload.length, 4);
  const pad = payload.length & 1 ? Buffer.from([0]) : Buffer.alloc(0);
  return Buffer.concat([header, payload, pad]);
}
function buildSyntheticWebp({ width = 40, height = 30, withExif = false } = {}) {
  const vp8xPayload = Buffer.alloc(10);
  vp8xPayload[0] = withExif ? (0x08 | 0x04) : 0x00; // EXIF + XMP flags
  const w1 = width - 1;
  const h1 = height - 1;
  vp8xPayload[4] = w1 & 0xff;
  vp8xPayload[5] = (w1 >> 8) & 0xff;
  vp8xPayload[6] = (w1 >> 16) & 0xff;
  vp8xPayload[7] = h1 & 0xff;
  vp8xPayload[8] = (h1 >> 8) & 0xff;
  vp8xPayload[9] = (h1 >> 16) & 0xff;
  const vp8l=Buffer.alloc(6);vp8l[0]=0x2f;vp8l.writeUInt32LE(w1+(h1<<14),1);
  const chunks = [riffChunk('VP8X', vp8xPayload), riffChunk('VP8L', vp8l)];
  if (withExif) {
    chunks.push(riffChunk('EXIF', Buffer.from('SECRET_WEBP_EXIF_DATA', 'ascii')));
    chunks.push(riffChunk('XMP ', Buffer.from('<x:xmpmeta>SECRET</x:xmpmeta>', 'ascii')));
  }
  const body = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + body.length, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, body]);
}

test('binary validation verifies PNG/JPEG/WebP and strips EXIF/tEXt/XMP metadata cleanly', () => {
  const pngWithMeta = buildSyntheticPng({
    width: 100,
    height: 80,
    extraChunks: [
      pngChunk('tEXt', Buffer.from('Author\0SECRET_EMPLOYEE_NAME', 'ascii')),
      pngChunk('eXIf', Buffer.from('MM\0*SECRET_CAMERA_EXIF', 'ascii')),
    ],
  });
  const pngRes = validateAndSanitizeImage(pngWithMeta, 'image/png');
  assert.equal(pngRes.mimeType, 'image/png');
  assert.equal(pngRes.width, 100);
  assert.equal(pngRes.height, 80);
  assert.equal(pngRes.strippedSegments, 2);
  assert.equal(pngRes.bytes.includes(Buffer.from('SECRET_EMPLOYEE_NAME')), false);
  assert.equal(pngRes.bytes.includes(Buffer.from('SECRET_CAMERA_EXIF')), false);
  // Re-validating stripped PNG succeeds cleanly
  assert.equal(validateAndSanitizeImage(pngRes.bytes, 'image/png').strippedSegments, 0);

  const jpgWithExif = buildSyntheticJpeg({ width: 64, height: 48, withExif: true });
  const jpgRes = validateAndSanitizeImage(jpgWithExif, 'image/jpeg');
  assert.equal(jpgRes.mimeType, 'image/jpeg');
  assert.equal(jpgRes.width, 64);
  assert.equal(jpgRes.height, 48);
  assert.equal(jpgRes.strippedSegments, 2);
  assert.equal(jpgRes.bytes.includes(Buffer.from('SECRET_GPS_COORD_12345')), false);
  assert.equal(jpgRes.bytes.includes(Buffer.from('PRIVATE_COMMENT')), false);
  assert.equal(validateAndSanitizeImage(jpgRes.bytes, 'image/jpeg').strippedSegments, 0);

  const webpWithExif = buildSyntheticWebp({ width: 120, height: 90, withExif: true });
  const webpRes = validateAndSanitizeImage(webpWithExif, 'image/webp');
  assert.equal(webpRes.mimeType, 'image/webp');
  assert.equal(webpRes.width, 120);
  assert.equal(webpRes.height, 90);
  assert.equal(webpRes.strippedSegments, 2);
  assert.equal(webpRes.bytes.includes(Buffer.from('SECRET_WEBP_EXIF_DATA')), false);
  assert.equal(webpRes.bytes.includes(Buffer.from('x:xmpmeta')), false);
  assert.equal(validateAndSanitizeImage(webpRes.bytes, 'image/webp').strippedSegments, 0);
});

test('rejects SVG, HTML, scripts, polyglots, oversize bytes, and dimension/pixel bombs', () => {
  for (const bad of [
    Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'),
    Buffer.from('<!doctype html><html><body>hi</body></html>'),
    Buffer.from('%PDF-1.7 fake'),
    Buffer.from('not an image at all'),
  ]) {
    assert.throws(() => validateAndSanitizeImage(bad), (e) => e.status === 415);
  }
  // Disguised SVG claiming image/png
  assert.throws(
    () => validateAndSanitizeImage(Buffer.from('<svg></svg>'), 'image/png'),
    (e) => e.status === 415
  );
  // Declared MIME mismatch (valid PNG claiming image/jpeg)
  assert.throws(
    () => validateAndSanitizeImage(buildSyntheticPng(), 'image/jpeg'),
    (e) => e.status === 415
  );
  // Trailing polyglot bytes after PNG IEND
  const polyglot = Buffer.concat([buildSyntheticPng(), Buffer.from('<script>alert(1)</script>')]);
  assert.throws(() => validateAndSanitizeImage(polyglot, 'image/png'), (e) => e.status === 415);
  // Oversized dimension (>8192)
  assert.throws(
    () => validateAndSanitizeImage(buildSyntheticPng({ width: 9000, height: 100 }), 'image/png'),
    (e) => e.status === 415 && e.code === 'IMAGE_DIMENSIONS_EXCEEDED'
  );
  // Decompression pixel bomb (6000x6000 = 36MP > 32MP)
  assert.throws(
    () => validateAndSanitizeImage(buildSyntheticPng({ width: 6000, height: 6000 }), 'image/png'),
    (e) => e.status === 415 && e.code === 'IMAGE_DIMENSIONS_EXCEEDED'
  );
  // Oversize bytes (10 MiB + 1)
  const tooBig = Buffer.alloc(LIMITS.maxAttachmentBytes + 1, 0);
  assert.throws(
    () => validateAndSanitizeImage(tooBig),
    (e) => e.status === 413 && e.code === 'ATTACHMENT_TOO_LARGE'
  );
});

test('attachment auth isolation (same-user, other-user, admin), 5-image limit, and bounded orphan cleanup', async () => {
  let clockMs = Date.parse('2026-12-13T06:00:00.000Z');
  const repo = createMemoryFeedbackRepository({
    users: [
      { id: 'u-minh', name: 'Minh', role: 'member', enabled: 1 },
      { id: 'u-linh', name: 'Linh', role: 'member', enabled: 1 },
      { id: 'u-jiwon', name: 'Jiwon', role: 'member', enabled: 1 },
      { id: 'u-hana', name: 'Hana', role: 'member', enabled: 1 },
    ],
    roleAssignments: [
      { user_id: 'u-jiwon', role: 'feedback_triage', granted_by: 'u-hana', granted_at: '2026-12-13T00:00:00Z', revision: 1 },
      { user_id: 'u-hana', role: 'feedback_manager', granted_by: 'u-hana', granted_at: '2026-12-13T00:00:00Z', revision: 1 },
    ],
  });
  const store = createMemoryAttachmentStore();
  const service = createFeedbackService({ repo, attachmentStore: store, now: () => new Date(clockMs) });
  const pngB64 = buildSyntheticPng().toString('base64');

  // Path traversal filename is rejected fail-closed with 400 INVALID_FILENAME
  await assert.rejects(
    () =>
      service.stageAttachment('u-minh', randomUUID(), {
        filename: '../../etc/passwd.png',
        content_type: 'image/png',
        data_base64: pngB64,
      }),
    (e) => e.status === 400 && e.code === 'INVALID_FILENAME'
  );

  // Stage 6 valid images; verify 6th triggers TOO_MANY_ATTACHMENTS on report submit
  const ids = [];
  for (let i = 0; i < 6; i++) {
    const res = await service.stageAttachment('u-minh', randomUUID(), {
      filename: `shot-${i}.png`,
      content_type: 'image/png',
      data_base64: pngB64,
    });
    assert.equal(res.status, 201);
    ids.push(res.body.attachment.id);
  }

  // While staged: uploader can read; other reporter AND triage cannot read
  const stagedRead = await service.readAttachmentContent('u-minh', ids[0]);
  assert.equal(stagedRead.status, 200);
  assert.equal(stagedRead.headers['Cache-Control'], 'private, no-store');
  assert.equal(stagedRead.headers['X-Content-Type-Options'], 'nosniff');
  await assert.rejects(() => service.readAttachmentContent('u-linh', ids[0]), (e) => e.status === 403);
  await assert.rejects(() => service.readAttachmentContent('u-jiwon', ids[0]), (e) => e.status === 403);

  // Other user cannot attach Minh's staged image
  await assert.rejects(
    () =>
      service.submitReport('u-linh', randomUUID(), {
        category: 'bug',
        description: 'Trying to steal another user staged attachment ID.',
        context: { module: 'calendar' },
        attachment_ids: [ids[0]],
      }),
    (e) => e.status === 403
  );

  // Submitting 6 images fails with 413 TOO_MANY_ATTACHMENTS
  await assert.rejects(
    () =>
      service.submitReport('u-minh', randomUUID(), {
        category: 'bug',
        description: 'Submitting six attachments exceeds the five-image limit.',
        context: { module: 'calendar' },
        attachment_ids: ids,
      }),
    (e) => e.status === 413 && e.code === 'TOO_MANY_ATTACHMENTS'
  );

  // Submitting 5 images succeeds; leaves ids[5] staged as an orphan candidate
  const sub = await service.submitReport('u-minh', randomUUID(), {
    category: 'bug',
    description: 'Submitting five valid PNG images with report.',
    context: { module: 'calendar' },
    attachment_ids: ids.slice(0, 5),
  });
  assert.equal(sub.body.report.attachments.length, 5);

  // Once attached: reporter & triage can read; other user Linh gets 403; cannot delete attached image
  assert.equal((await service.readAttachmentContent('u-minh', ids[0])).status, 200);
  assert.equal((await service.readAttachmentContent('u-jiwon', ids[0], { download: true })).headers['Content-Disposition'].startsWith('attachment;'), true);
  await assert.rejects(() => service.readAttachmentContent('u-linh', ids[0]), (e) => e.status === 403);
  await assert.rejects(() => service.deleteStagedAttachment('u-minh', randomUUID(), ids[0]), (e) => e.status === 409);

  // Advance clock past 24h TTL: orphan cleanup removes ONLY expired unattached ids[5], preserving ids[0..4]
  clockMs += LIMITS.stagedAttachmentTtlMs + 60_000;
  const dry = (await service.cleanupOrphanAttachments('u-hana', randomUUID(), { dry_run: true, limit: 100 })).body;
  assert.equal(dry.matched_count, 1);
  assert.equal(dry.deleted_count, 0);
  assert.equal(store.size(), 6);

  const cleaned = (await service.cleanupOrphanAttachments('u-hana', randomUUID(), { dry_run: false, limit: 100 })).body;
  assert.equal(cleaned.deleted_count, 1);
  assert.deepEqual(cleaned.candidate_ids, [ids[5]]);
  assert.equal(store.size(), 5);
  assert.equal((await service.readAttachmentContent('u-minh', ids[0])).status, 200);
  await assert.rejects(() => service.readAttachmentContent('u-minh', ids[5]), (e) => e.status === 404);
});

test('file attachment store enforces 0o700/0o600 permissions, opaque keys, and AES-256-GCM encryption', async () => {
  const tmpDir = await mkdtemp(path.join(os.tmpdir(), 'dice-fb-store-'));
  try {
    const key = randomBytes(32);
    const store = createFileAttachmentStore({
      rootDir: tmpDir,
      encryption: { keyId: 'fb-test-k1', key },
    });
    const plain = buildSyntheticPng({ width: 20, height: 20 });
    const storageKey = `${'ab'}/${randomUUID()}.bin`;
    const meta = await store.put(storageKey, plain);
    assert.equal(meta.encryption_key_id, 'fb-test-k1');

    const diskPath = path.join(tmpDir, storageKey);
    const [dirStat, fileStat, diskBytes] = await Promise.all([
      stat(path.dirname(diskPath)),
      stat(diskPath),
      readFile(diskPath),
    ]);
    assert.equal(dirStat.mode & 0o777, 0o700);
    assert.equal(fileStat.mode & 0o777, 0o600);
    // Ciphertext on disk must NOT equal plaintext PNG
    assert.equal(diskBytes.equals(plain), false);

    const decrypted = await store.get(storageKey, meta);
    assert.equal(decrypted.equals(plain), true);

    assert.throws(() => assertStorageKey('../escape.bin'), (e) => e.status === 400);
    assert.equal(await store.delete(storageKey), true);
  } finally {
    await rm(tmpDir, { recursive: true, force: true });
  }
});
