// Dedicated protected attachment byte store for Feedback Center.
// Server-generated opaque keys only (<hex2>/<uuid>.bin). Never exposes public paths
// or user-controlled filenames on disk. Enforces 0o700 dirs and 0o600 files.

import { createCipheriv, createDecipheriv, randomBytes, randomUUID } from 'node:crypto';
import { chmod, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fail } from './constants.mjs';

const STORAGE_KEY_RE = /^[0-9a-f]{2}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.bin$/;

export function generateStorageKey() {
  const id = randomUUID().toLowerCase();
  return `${id.slice(0, 2)}/${id}.bin`;
}

export function assertStorageKey(storageKey) {
  if (typeof storageKey !== 'string' || !STORAGE_KEY_RE.test(storageKey)) {
    throw fail(400, 'INVALID_INPUT', 'Invalid opaque storage key');
  }
  return storageKey;
}

function sealBytes(plainBytes, encryption) {
  if (!encryption) {
    return { payload: plainBytes, encryption_key_id: null, encryption_nonce: null, encryption_tag: null };
  }
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', encryption.key, nonce);
  const payload = Buffer.concat([cipher.update(plainBytes), cipher.final()]);
  return {
    payload,
    encryption_key_id: encryption.keyId,
    encryption_nonce: nonce,
    encryption_tag: cipher.getAuthTag(),
  };
}

function openBytes(storedBytes, envelope, encryption) {
  if (!envelope?.encryption_key_id) {
    return storedBytes;
  }
  if (!encryption || encryption.keyId !== envelope.encryption_key_id) {
    throw fail(503, 'SCHEMA_UNAVAILABLE', 'Attachment decryption key unavailable');
  }
  const decipher = createDecipheriv('aes-256-gcm', encryption.key, envelope.encryption_nonce);
  decipher.setAuthTag(envelope.encryption_tag);
  return Buffer.concat([decipher.update(storedBytes), decipher.final()]);
}

export function createFileAttachmentStore({ rootDir, encryption = null } = {}) {
  if (typeof rootDir !== 'string' || !rootDir.trim()) {
    throw new TypeError('Explicit protected rootDir is required for Feedback file attachment store');
  }
  const resolvedRoot = path.resolve(rootDir);

  function resolveSafePath(storageKey) {
    const safeKey = assertStorageKey(storageKey);
    const fullPath = path.resolve(resolvedRoot, safeKey);
    if (!fullPath.startsWith(resolvedRoot + path.sep)) {
      throw fail(400, 'INVALID_INPUT', 'Storage key escaped protected root');
    }
    return fullPath;
  }

  return Object.freeze({
    async put(storageKey, plainBytes) {
      const target = resolveSafePath(storageKey);
      const shardDir = path.dirname(target);
      await mkdir(resolvedRoot, { recursive: true, mode: 0o700 });
      await chmod(resolvedRoot, 0o700).catch(() => {});
      await mkdir(shardDir, { recursive: true, mode: 0o700 });
      await chmod(shardDir, 0o700).catch(() => {});

      const sealed = sealBytes(plainBytes, encryption);
      const tmp = `${target}.${randomUUID()}.tmp`;
      await writeFile(tmp, sealed.payload, { mode: 0o600, flag: 'wx' });
      await chmod(tmp, 0o600).catch(() => {});
      await rename(tmp, target);
      return {
        storage_key: storageKey,
        encryption_key_id: sealed.encryption_key_id,
        encryption_nonce: sealed.encryption_nonce,
        encryption_tag: sealed.encryption_tag,
      };
    },

    async get(storageKey, envelope = null) {
      const target = resolveSafePath(storageKey);
      let raw;
      try {
        raw = await readFile(target);
      } catch (err) {
        if (err?.code === 'ENOENT') throw fail(404, 'NOT_FOUND', 'Attachment content not found');
        throw err;
      }
      return openBytes(raw, envelope, encryption);
    },

    async delete(storageKey) {
      const target = resolveSafePath(storageKey);
      try {
        await unlink(target);
        return true;
      } catch (err) {
        if (err?.code === 'ENOENT') return false;
        throw err;
      }
    },
  });
}

export function createMemoryAttachmentStore({ encryption = null } = {}) {
  const blobs = new Map();
  return Object.freeze({
    async put(storageKey, plainBytes) {
      const key = assertStorageKey(storageKey);
      const sealed = sealBytes(plainBytes, encryption);
      blobs.set(key, Buffer.from(sealed.payload));
      return {
        storage_key: key,
        encryption_key_id: sealed.encryption_key_id,
        encryption_nonce: sealed.encryption_nonce,
        encryption_tag: sealed.encryption_tag,
      };
    },
    async get(storageKey, envelope = null) {
      const key = assertStorageKey(storageKey);
      const raw = blobs.get(key);
      if (!raw) throw fail(404, 'NOT_FOUND', 'Attachment content not found');
      return openBytes(Buffer.from(raw), envelope, encryption);
    },
    async delete(storageKey) {
      const key = assertStorageKey(storageKey);
      return blobs.delete(key);
    },
    size() {
      return blobs.size;
    },
  });
}
