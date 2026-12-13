// DICE Feedback Center constants, limits, allowlists, and status transition matrix.
// Zero external calls, zero implicit finance/governance grants.

export const API_PREFIX = '/api/phase2/v1/feedback';
export const VIETNAM_TZ = 'Asia/Ho_Chi_Minh';

export const CATEGORIES = Object.freeze(['bug', 'improvement', 'feature', 'other']);
export const STATUSES = Object.freeze([
  'received',
  'triage',
  'planned',
  'in_progress',
  'verification',
  'resolved',
  'deferred',
  'duplicate',
  'reopened',
]);
export const SEVERITIES = Object.freeze(['low', 'medium', 'high', 'critical']);
export const PRIORITIES = Object.freeze(['p0', 'p1', 'p2', 'p3']);
export const MODULES = Object.freeze([
  'messenger',
  'contacts',
  'tasks',
  'calendar',
  'mail',
  'meetings',
  'projects',
  'settings',
  'admin',
  'shell',
  'other',
]);
export const LOCALES = Object.freeze(['en', 'ko', 'vi']);
export const THEMES = Object.freeze(['light', 'dark']);
export const FEEDBACK_ROLES = Object.freeze(['feedback_triage', 'feedback_manager']);
export const ACCOUNTABLE_LANES = Object.freeze([
  'A_backend',
  'B_user_ui',
  'C_attachments',
  'D_admin_ui',
  'E_dev_package',
  'F_i18n_a11y',
  'G_integration',
  'other',
]);
export const PACKAGE_APPROVAL_STATES = Object.freeze([
  'draft',
  'approved_for_handoff',
  'in_delivery',
  'verified',
  'released',
  'archived',
]);

export const LIMITS = Object.freeze({
  descriptionMinLength: 10,
  descriptionMaxLength: 8000,
  commentMinLength: 1,
  commentMaxLength: 4000,
  maxAttachmentsPerReport: 5,
  maxStagedAttachmentsPerUser: 15,
  maxAttachmentBytes: 10 * 1024 * 1024, // 10 MiB
  allowedAttachmentMimes: Object.freeze(['image/png', 'image/jpeg', 'image/webp']),
  maxImageWidth: 8192,
  maxImageHeight: 8192,
  maxImagePixels: 33_554_432, // 32 MP decompression guard
  stagedAttachmentTtlMs: 24 * 60 * 60 * 1000, // 24h
  maxOrphanCleanupLimit: 500,
  maxReportsPerPackage: 50,
  defaultPageLimit: 25,
  maxPageLimit: 100,
});

export const CONTEXT_ALLOWLIST = Object.freeze([
  'module',
  'feature',
  'app_version',
  'browser_family',
  'os_family',
  'viewport',
  'locale',
  'theme',
]);

export const ADMIN_STATUS_TRANSITIONS = Object.freeze({
  received: Object.freeze(['triage', 'planned', 'in_progress', 'duplicate', 'deferred']),
  triage: Object.freeze(['planned', 'in_progress', 'verification', 'deferred', 'duplicate']),
  planned: Object.freeze(['triage', 'in_progress', 'deferred', 'duplicate']),
  in_progress: Object.freeze(['triage', 'planned', 'verification', 'deferred', 'duplicate']),
  verification: Object.freeze(['in_progress', 'resolved', 'reopened', 'deferred']),
  resolved: Object.freeze(['reopened']),
  deferred: Object.freeze(['triage', 'planned', 'reopened']),
  duplicate: Object.freeze(['triage', 'reopened']),
  reopened: Object.freeze(['triage', 'planned', 'in_progress', 'verification', 'deferred', 'duplicate']),
});

export const REPORTER_STATUS_TRANSITIONS = Object.freeze({
  resolved: Object.freeze(['reopened']),
});

export function fail(status, code, message) {
  return Object.assign(new Error(message), { status, code });
}

export function formatVietnamTime(isoOrDate) {
  if (!isoOrDate) return null;
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  if (!Number.isFinite(d.getTime())) return null;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: VIETNAM_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second} +07:00`;
}

export function vietnamDateStamp(isoOrDate) {
  const d = isoOrDate instanceof Date ? isoOrDate : new Date(isoOrDate);
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: VIETNAM_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  return `${parts.year}${parts.month}${parts.day}`;
}
