// Strict input validation, privacy allowlist sanitization, and UUID/revision checks.
import { createHash } from 'node:crypto';
import {
  ACCOUNTABLE_LANES,
  CATEGORIES,
  CONTEXT_ALLOWLIST,
  FEEDBACK_ROLES,
  LIMITS,
  LOCALES,
  MODULES,
  PACKAGE_APPROVAL_STATES,
  PRIORITIES,
  SEVERITIES,
  STATUSES,
  THEMES,
  fail,
} from './constants.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const SINGLE_LINE_CONTROL_RE = /[\u0000-\u001f\u007f]/;
const FEATURE_RE = /^[a-zA-Z0-9._:/ -]{1,80}$/;
const VERSION_RE = /^[0-9A-Za-z._+-]{1,40}$/;
const AGENT_FAMILY_RE = /^[A-Za-z0-9 ._/-]{1,60}$/;
const VIEWPORT_RE = /^[0-9]{3,5}x[0-9]{3,5}$/;
const ACTOR_ID_RE = /^[A-Za-z0-9._:@-]{1,80}$/;

export function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function assertUuid(value, fieldName = 'id') {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw fail(400, 'INVALID_INPUT', `Invalid ${fieldName}`);
  }
  return value.toLowerCase();
}

export function assertIdempotencyKey(value) {
  if (typeof value !== 'string' || !UUID_RE.test(value)) {
    throw fail(400, 'IDEMPOTENCY_KEY_REQUIRED', 'Valid UUID Idempotency-Key header is required');
  }
  return value.toLowerCase();
}

export function assertActorId(value, fieldName = 'user_id') {
  if (typeof value !== 'string' || !ACTOR_ID_RE.test(value)) {
    throw fail(400, 'INVALID_INPUT', `Invalid ${fieldName}`);
  }
  return value;
}

export function assertRevision(value) {
  if (!Number.isSafeInteger(value) || value < 1 || value > 2_147_483_646) {
    throw fail(400, 'INVALID_INPUT', 'Valid positive expected_revision is required');
  }
  return value;
}

export function assertText(value, { min, max, fieldName, singleLine = false }) {
  if (typeof value !== 'string') {
    throw fail(400, 'INVALID_INPUT', `${fieldName} must be a string`);
  }
  const normalized = value.normalize('NFC');
  const pattern = singleLine ? SINGLE_LINE_CONTROL_RE : CONTROL_RE;
  if (pattern.test(normalized)) {
    throw fail(400, 'INVALID_INPUT', `${fieldName} contains disallowed control characters`);
  }
  const trimmed = normalized.trim();
  if (trimmed.length < min || trimmed.length > max) {
    throw fail(400, 'INVALID_INPUT', `${fieldName} length must be between ${min} and ${max}`);
  }
  return trimmed;
}

export function sanitizeFilename(raw) {
  if (typeof raw !== 'string') {
    throw fail(400, 'INVALID_FILENAME', 'Filename is required');
  }
  const cleaned = raw
    .normalize('NFC')
    .replace(/[/\\\u0000-\u001f\u007f]/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 180 || cleaned === '.' || cleaned === '..' || cleaned.includes('..')) {
    throw fail(400, 'INVALID_FILENAME', 'Invalid attachment filename');
  }
  return cleaned;
}

export function validateContextAllowlist(raw) {
  if (!isPlainObject(raw)) {
    throw fail(400, 'INVALID_INPUT', 'context must be an object containing at least module');
  }
  for (const key of Object.keys(raw)) {
    if (!CONTEXT_ALLOWLIST.includes(key)) {
      throw fail(400, 'CONTEXT_KEY_NOT_ALLOWED', `Context field '${key}' is not on the privacy allowlist`);
    }
  }
  const out = {};
  if (!MODULES.includes(raw.module)) {
    throw fail(400, 'INVALID_INPUT', 'context.module must be an allowlisted DICE module');
  }
  out.module = raw.module;

  if (raw.feature !== undefined && raw.feature !== null && raw.feature !== '') {
    if (typeof raw.feature !== 'string' || raw.feature.includes('?') || raw.feature.includes('#') || !FEATURE_RE.test(raw.feature.trim())) {
      throw fail(400, 'INVALID_INPUT', 'context.feature must be a sanitized label without query strings');
    }
    out.feature = raw.feature.trim();
  }
  if (raw.app_version !== undefined && raw.app_version !== null && raw.app_version !== '') {
    if (typeof raw.app_version !== 'string' || !VERSION_RE.test(raw.app_version.trim())) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.app_version');
    }
    out.app_version = raw.app_version.trim();
  }
  if (raw.browser_family !== undefined && raw.browser_family !== null && raw.browser_family !== '') {
    if (typeof raw.browser_family !== 'string' || !AGENT_FAMILY_RE.test(raw.browser_family.trim())) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.browser_family');
    }
    out.browser_family = raw.browser_family.trim();
  }
  if (raw.os_family !== undefined && raw.os_family !== null && raw.os_family !== '') {
    if (typeof raw.os_family !== 'string' || !AGENT_FAMILY_RE.test(raw.os_family.trim())) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.os_family');
    }
    out.os_family = raw.os_family.trim();
  }
  if (raw.viewport !== undefined && raw.viewport !== null && raw.viewport !== '') {
    if (typeof raw.viewport !== 'string' || !VIEWPORT_RE.test(raw.viewport.trim())) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.viewport');
    }
    out.viewport = raw.viewport.trim();
  }
  if (raw.locale !== undefined && raw.locale !== null && raw.locale !== '') {
    if (!LOCALES.includes(raw.locale)) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.locale');
    }
    out.locale = raw.locale;
  }
  if (raw.theme !== undefined && raw.theme !== null && raw.theme !== '') {
    if (!THEMES.includes(raw.theme)) {
      throw fail(400, 'INVALID_INPUT', 'Invalid context.theme');
    }
    out.theme = raw.theme;
  }
  return out;
}

export function validateCreateReportPayload(payload) {
  if (!isPlainObject(payload)) {
    throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  }
  const allowedKeys = new Set(['category', 'description', 'context', 'attachment_ids']);
  for (const k of Object.keys(payload)) {
    if (!allowedKeys.has(k)) {
      throw fail(400, 'INVALID_INPUT', `Field '${k}' cannot be set on report submission`);
    }
  }
  if (!CATEGORIES.includes(payload.category)) {
    throw fail(400, 'INVALID_INPUT', 'Invalid feedback category');
  }
  const description = assertText(payload.description, {
    min: LIMITS.descriptionMinLength,
    max: LIMITS.descriptionMaxLength,
    fieldName: 'description',
  });
  const context = validateContextAllowlist(payload.context);
  const rawIds = payload.attachment_ids ?? [];
  if (!Array.isArray(rawIds)) {
    throw fail(400, 'INVALID_INPUT', 'attachment_ids must be an array');
  }
  if (rawIds.length > LIMITS.maxAttachmentsPerReport) {
    throw fail(413, 'TOO_MANY_ATTACHMENTS', `At most ${LIMITS.maxAttachmentsPerReport} images are allowed per report`);
  }
  const attachment_ids = rawIds.map((id) => assertUuid(id, 'attachment_id'));
  if (new Set(attachment_ids).size !== attachment_ids.length) {
    throw fail(400, 'INVALID_INPUT', 'Duplicate attachment_ids are not allowed');
  }
  return { category: payload.category, description, context, attachment_ids };
}

export function validateAdminPatchPayload(payload) {
  if (!isPlainObject(payload)) {
    throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  }
  const allowed = new Set([
    'expected_revision',
    'category',
    'classified_module',
    'classified_feature',
    'severity',
    'priority',
    'assignee_id',
  ]);
  for (const k of Object.keys(payload)) {
    if (!allowed.has(k)) {
      throw fail(400, 'INVALID_INPUT', `Field '${k}' is not modifiable on PATCH /admin/reports/:id`);
    }
  }
  const expected_revision = assertRevision(payload.expected_revision);
  const patch = {};
  if (Object.hasOwn(payload, 'category')) {
    if (!CATEGORIES.includes(payload.category)) throw fail(400, 'INVALID_INPUT', 'Invalid category');
    patch.category = payload.category;
  }
  if (Object.hasOwn(payload, 'classified_module')) {
    if (payload.classified_module !== null && !MODULES.includes(payload.classified_module)) {
      throw fail(400, 'INVALID_INPUT', 'Invalid classified_module');
    }
    patch.classified_module = payload.classified_module;
  }
  if (Object.hasOwn(payload, 'classified_feature')) {
    if (payload.classified_feature === null || payload.classified_feature === '') {
      patch.classified_feature = null;
    } else {
      const f = assertText(payload.classified_feature, { min: 1, max: 80, fieldName: 'classified_feature', singleLine: true });
      if (!FEATURE_RE.test(f)) throw fail(400, 'INVALID_INPUT', 'Invalid classified_feature');
      patch.classified_feature = f;
    }
  }
  if (Object.hasOwn(payload, 'severity')) {
    if (payload.severity !== null && !SEVERITIES.includes(payload.severity)) throw fail(400, 'INVALID_INPUT', 'Invalid severity');
    patch.severity = payload.severity;
  }
  if (Object.hasOwn(payload, 'priority')) {
    if (payload.priority !== null && !PRIORITIES.includes(payload.priority)) throw fail(400, 'INVALID_INPUT', 'Invalid priority');
    patch.priority = payload.priority;
  }
  if (Object.hasOwn(payload, 'assignee_id')) {
    patch.assignee_id = payload.assignee_id === null ? null : assertActorId(payload.assignee_id, 'assignee_id');
  }
  if (Object.keys(patch).length === 0) {
    throw fail(400, 'INVALID_INPUT', 'At least one mutable triage field is required');
  }
  return { expected_revision, patch };
}

export function validateStatusTransitionPayload(payload) {
  if (!isPlainObject(payload)) throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  const expected_revision = assertRevision(payload.expected_revision);
  if (!STATUSES.includes(payload.to_status)) {
    throw fail(400, 'INVALID_TRANSITION', 'Invalid target status');
  }
  const reason =
    payload.reason == null || payload.reason === ''
      ? null
      : assertText(payload.reason, { min: 1, max: 1000, fieldName: 'reason' });
  return { expected_revision, to_status: payload.to_status, reason };
}

export function validateCreatePackagePayload(payload) {
  if (!isPlainObject(payload)) throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  const title = assertText(payload.title, { min: 3, max: 200, fieldName: 'title', singleLine: true });
  if (!Array.isArray(payload.report_ids) || payload.report_ids.length < 1 || payload.report_ids.length > LIMITS.maxReportsPerPackage) {
    throw fail(400, 'INVALID_INPUT', `report_ids must contain 1..${LIMITS.maxReportsPerPackage} report IDs`);
  }
  const report_ids = payload.report_ids.map((id) => assertUuid(id, 'report_id'));
  if (new Set(report_ids).size !== report_ids.length) {
    throw fail(400, 'INVALID_INPUT', 'Duplicate report_ids in package');
  }
  if (!PRIORITIES.includes(payload.priority)) throw fail(400, 'INVALID_INPUT', 'Invalid priority');
  if (!ACCOUNTABLE_LANES.includes(payload.accountable_lane)) throw fail(400, 'INVALID_INPUT', 'Invalid accountable_lane');
  const scope_summary = assertText(payload.scope_summary, { min: 10, max: 4000, fieldName: 'scope_summary' });
  const observed_behavior = assertText(payload.observed_behavior, { min: 1, max: 8000, fieldName: 'observed_behavior' });
  const reproduction_steps =
    payload.reproduction_steps == null || payload.reproduction_steps === ''
      ? ''
      : assertText(payload.reproduction_steps, { min: 1, max: 8000, fieldName: 'reproduction_steps' });
  const acceptance_criteria = Array.isArray(payload.acceptance_criteria)
    ? payload.acceptance_criteria.map((c, idx) =>
        assertText(c, { min: 1, max: 500, fieldName: `acceptance_criteria[${idx}]` })
      )
    : [];
  if (acceptance_criteria.length > 50) {
    throw fail(400, 'INVALID_INPUT', 'Too many acceptance_criteria entries');
  }
  return {
    title,
    report_ids,
    priority: payload.priority,
    accountable_lane: payload.accountable_lane,
    scope_summary,
    observed_behavior,
    reproduction_steps,
    acceptance_criteria,
  };
}

export function validatePackageLinksPayload(payload) {
  if (!isPlainObject(payload)) throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  const expected_revision = assertRevision(payload.expected_revision);
  const patch = {};
  const validateRefList = (list, keys, name) => {
    if (!Array.isArray(list) || list.length > 100) throw fail(400, 'INVALID_INPUT', `Invalid ${name}`);
    return list.map((item) => {
      if (!isPlainObject(item)) throw fail(400, 'INVALID_INPUT', `Invalid ${name} entry`);
      const out = {};
      for (const k of keys) {
        out[k] = assertText(item[k], { min: 1, max: 200, fieldName: `${name}.${k}`, singleLine: true });
      }
      return out;
    });
  };
  if (Object.hasOwn(payload, 'linked_tasks')) patch.linked_tasks = validateRefList(payload.linked_tasks, ['id', 'label'], 'linked_tasks');
  if (Object.hasOwn(payload, 'linked_patches')) patch.linked_patches = validateRefList(payload.linked_patches, ['ref', 'sha256'], 'linked_patches');
  if (Object.hasOwn(payload, 'linked_commits')) patch.linked_commits = validateRefList(payload.linked_commits, ['sha', 'repo'], 'linked_commits');
  if (Object.hasOwn(payload, 'test_evidence')) patch.test_evidence = validateRefList(payload.test_evidence, ['name', 'status', 'ref'], 'test_evidence');
  if (Object.hasOwn(payload, 'release_version')) {
    if (payload.release_version === null || payload.release_version === '') {
      patch.release_version = null;
    } else if (typeof payload.release_version === 'string' && VERSION_RE.test(payload.release_version.trim())) {
      patch.release_version = payload.release_version.trim();
    } else {
      throw fail(400, 'INVALID_INPUT', 'Invalid release_version');
    }
  }
  if (Object.hasOwn(payload, 'approval_state')) {
    if (!PACKAGE_APPROVAL_STATES.includes(payload.approval_state)) {
      throw fail(400, 'INVALID_INPUT', 'Invalid approval_state');
    }
    patch.approval_state = payload.approval_state;
  }
  if (Object.keys(patch).length === 0) throw fail(400, 'INVALID_INPUT', 'No updatable package link fields provided');
  return { expected_revision, patch };
}

export function validateRoleAssignmentPayload(payload) {
  if (!isPlainObject(payload)) throw fail(400, 'INVALID_INPUT', 'Request body must be an object');
  const user_id = assertActorId(payload.user_id, 'user_id');
  const action = payload.action;
  if (!['grant', 'revoke'].includes(action)) throw fail(400, 'INVALID_INPUT', 'action must be grant or revoke');
  if (action === 'grant' && !FEEDBACK_ROLES.includes(payload.role)) {
    throw fail(400, 'INVALID_INPUT', 'role must be feedback_triage or feedback_manager');
  }
  return { user_id, action, role: action === 'grant' ? payload.role : null };
}

export function hashRequestPayload(operation, canonicalPayload) {
  return createHash('sha256')
    .update(operation + ':' + JSON.stringify(canonicalPayload))
    .digest('hex');
}
