import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  createFeedbackRoute,
  createFeedbackService,
  createMemoryAttachmentStore,
  createMemoryFeedbackRepository,
  validateContextAllowlist,
} from '../services/feedback/index.mjs';

const SCHEMA_PATH = path.resolve(import.meta.dirname, '../infra/postgres/feedback-schema-v1.sql');

test('feedback-schema-v1.sql is purely additive, least-privilege, and preserves immutable audit & originals', async () => {
  const sql = await readFile(SCHEMA_PATH, 'utf8');
  assert.match(sql, /CREATE SCHEMA IF NOT EXISTS dice_feedback;/);
  assert.match(sql, /REVOKE ALL ON SCHEMA dice_feedback FROM PUBLIC;/);
  assert.match(sql, /REVOKE ALL ON ALL TABLES IN SCHEMA dice_feedback FROM PUBLIC;/);
  assert.doesNotMatch(sql, /ALTER TABLE\s+(public\.|dice_calendar\.|dice_mail\.|dice_tasks\.|dice_projects\.|users|employee_profiles|messages|message_attachments|dice_governance)/i);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.role_assignments/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.reports/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.comments/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.attachments/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.duplicate_links/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.dev_packages/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.audit_log/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS dice_feedback\.idempotency_receipts/);
  assert.match(sql, /BEFORE DELETE ON dice_feedback\.reports/);
  assert.match(sql, /BEFORE UPDATE OR DELETE ON dice_feedback\.audit_log/);
  assert.match(sql, /size_bytes BETWEEN 1 AND 10485760/);
  assert.match(sql, /width BETWEEN 1 AND 8192/);
  assert.match(sql, /pixel_count BETWEEN 1 AND 33554432/);
  assert.match(sql, /ordinal BETWEEN 0 AND 4/);
  assert.match(sql, /DROP SCHEMA IF EXISTS dice_feedback CASCADE/);
});

test('privacy allowlist accepts sanitized minimal context and rejects forbidden or extra keys', () => {
  const minimal = validateContextAllowlist({ module: 'calendar' });
  assert.deepEqual(minimal, { module: 'calendar' });

  const full = validateContextAllowlist({
    module: 'projects',
    feature: 'staffing-grid',
    app_version: '0.2.6-beta.4',
    browser_family: 'Chrome 153',
    os_family: 'macOS',
    viewport: '1366x768',
    locale: 'vi',
    theme: 'dark',
  });
  assert.equal(full.module, 'projects');
  assert.equal(full.viewport, '1366x768');

  for (const forbidden of [
    { module: 'messenger', messages: ['secret chat'] },
    { module: 'mail', email_body: 'confidential' },
    { module: 'projects', finance_total: 99999 },
    { module: 'calendar', dom: '<div>...</div>' },
    { module: 'calendar', cookies: 'sid=abc' },
    { module: 'calendar', token: 'Bearer xyz' },
    { module: 'calendar', console_logs: ['err'] },
  ]) {
    assert.throws(
      () => validateContextAllowlist(forbidden),
      (err) => err.status === 400 && err.code === 'CONTEXT_KEY_NOT_ALLOWED'
    );
  }

  assert.throws(
    () => validateContextAllowlist({ module: 'calendar', feature: 'week?token=secret' }),
    (err) => err.status === 400 && err.code === 'INVALID_INPUT'
  );
});

test('HTTP route dispatcher enforces authentication, UUID idempotency key, and schema gate', async () => {
  const repo = createMemoryFeedbackRepository({
    users: [{ id: 'u-minh', name: 'Minh', role: 'member', enabled: 1 }],
  });
  const service = createFeedbackService({ repo, attachmentStore: createMemoryAttachmentStore() });
  const route = createFeedbackRoute(service);

  await assert.rejects(
    () => route({ actor: null, method: 'GET', url: new URL('http://127.0.0.1/api/phase2/v1/feedback/capabilities') }),
    (err) => err.status === 401 && err.code === 'LOGIN_REQUIRED'
  );

  const caps = await route({
    actor: 'u-minh',
    method: 'GET',
    url: new URL('http://127.0.0.1/api/phase2/v1/feedback/capabilities'),
  });
  assert.equal(caps.enabled, true);
  assert.equal(caps.is_triage, false);
  assert.equal(caps.limits.maxAttachmentsPerReport, 5);
  assert.equal(caps.limits.maxAttachmentBytes, 10485760);

  await assert.rejects(
    () =>
      route({
        actor: 'u-minh',
        method: 'POST',
        idempotencyKey: 'not-a-uuid',
        url: new URL('http://127.0.0.1/api/phase2/v1/feedback/reports'),
        body: async () => ({
          category: 'bug',
          description: 'Button overlaps icon in calendar header.',
          context: { module: 'calendar' },
        }),
      }),
    (err) => err.status === 400 && err.code === 'IDEMPOTENCY_KEY_REQUIRED'
  );

  repo.setReady(false);
  await assert.rejects(
    () =>
      route({
        actor: 'u-minh',
        method: 'GET',
        url: new URL('http://127.0.0.1/api/phase2/v1/feedback/capabilities'),
      }),
    (err) => err.status === 503 && err.code === 'SCHEMA_UNAVAILABLE'
  );
});
