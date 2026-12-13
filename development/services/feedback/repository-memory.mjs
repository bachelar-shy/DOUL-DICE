// Transactional in-memory repository mirroring dice_feedback PostgreSQL constraints.
// Used for isolated deterministic unit/fixture tests without mutating any live DB.

import { randomUUID } from 'node:crypto';
import { fail, vietnamDateStamp } from './constants.mjs';

const clone = (v) => structuredClone(v);

export function createMemoryFeedbackRepository({ users = [], roleAssignments = [] } = {}) {
  const userMap = new Map(users.map((u) => [u.id, { ...u }]));
  const roles = new Map(roleAssignments.map((r) => [r.user_id, { ...r }]));
  const reports = new Map();
  const comments = new Map(); // report_id -> comment[]
  const attachments = new Map(); // id -> attachment
  const duplicateLinks = new Map(); // duplicate_report_id -> link
  const packages = new Map(); // id -> package
  const packageReports = new Map(); // package_id -> Set<report_id>
  const auditLog = [];
  const receipts = new Map(); // actor|op|key -> receipt
  let reportSeq = 0;
  let packageSeq = 0;
  let auditSeq = 0;
  let readyFlag = true;

  return {
    async ready() {
      return readyFlag;
    },
    setReady(v) {
      readyFlag = Boolean(v);
    },
    async getUser(userId) {
      const u = userMap.get(userId);
      return u ? { ...u } : null;
    },
    async listActiveUsers() { return [...userMap.values()].filter(u=>Number(u.enabled)===1).map(({id,name})=>({id,name})); },
    async getFeedbackRole(userId) {
      const r = roles.get(userId);
      return r ? { ...r } : null;
    },
    async listFeedbackRoles() {
      return [...roles.values()]
        .map((r) => ({ ...r }))
        .sort((a, b) => a.user_id.localeCompare(b.user_id));
    },
    async setFeedbackRole({ user_id, role, granted_by, now }) {
      const prev = roles.get(user_id) ?? null;
      if (role === null) {
        roles.delete(user_id);
        return { previous: prev ? { ...prev } : null, current: null };
      }
      const next = {
        user_id,
        role,
        granted_by,
        granted_at: now.toISOString(),
        revision: prev ? prev.revision + 1 : 1,
      };
      roles.set(user_id, next);
      return { previous: prev ? { ...prev } : null, current: { ...next } };
    },
    async getIdempotencyReceipt(actorId, operation, idempotencyKey) {
      const rec = receipts.get(`${actorId}|${operation}|${idempotencyKey}`);
      return rec ? clone(rec) : null;
    },
    async saveIdempotencyReceipt(actorId, operation, idempotencyKey, requestHash, responseStatus, responseJson) {
      const k = `${actorId}|${operation}|${idempotencyKey}`;
      if (receipts.has(k)) {
        const existing = receipts.get(k);
        if (existing.request_hash !== requestHash) {
          throw fail(409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key already used with different payload');
        }
        return clone(existing);
      }
      const rec = {
        actor_id: actorId,
        operation,
        idempotency_key: idempotencyKey,
        request_hash: requestHash,
        response_status: responseStatus,
        response_json: clone(responseJson),
        created_at: new Date().toISOString(),
      };
      receipts.set(k, rec);
      return clone(rec);
    },
    async countStagedAttachments(uploaderId) {
      let n = 0;
      for (const a of attachments.values()) {
        if (a.uploader_id === uploaderId && a.state === 'staged') n++;
      }
      return n;
    },
    async createStagedAttachment(record) {
      const row = {
        id: record.id ?? randomUUID(),
        report_id: null,
        ordinal: null,
        attached_at: null,
        deleted_at: null,
        ...clone(record),
      };
      attachments.set(row.id, row);
      return clone(row);
    },
    async getAttachment(id) {
      const a = attachments.get(id);
      return a ? clone(a) : null;
    },
    async listReportAttachments(reportId) {
      return [...attachments.values()]
        .filter((a) => a.report_id === reportId && a.state === 'attached')
        .sort((a, b) => (a.ordinal ?? 0) - (b.ordinal ?? 0))
        .map(clone);
    },
    async markAttachmentDeleted(id, { state, deletedAt }) {
      const a = attachments.get(id);
      if (!a) return null;
      a.state = state;
      a.deleted_at = deletedAt.toISOString();
      a.expires_at = null;
      return clone(a);
    },
    async listExpiredStagedAttachments(now, limit) {
      const cutoff = now.getTime();
      return [...attachments.values()]
        .filter((a) => a.state === 'staged' && a.report_id === null && a.expires_at && Date.parse(a.expires_at) <= cutoff)
        .sort((a, b) => Date.parse(a.expires_at) - Date.parse(b.expires_at))
        .slice(0, limit)
        .map(clone);
    },
    async createReport({ reporter_id, category, description, context_json, attachment_ids, now }) {
      // Atomic check of staged attachments before mutating
      const staged = [];
      for (const id of attachment_ids) {
        const a = attachments.get(id);
        if (!a) throw fail(404, 'NOT_FOUND', `Attachment ${id} not found`);
        if (a.uploader_id !== reporter_id) throw fail(403, 'FORBIDDEN', 'Cannot attach another user image');
        if (a.state !== 'staged' || a.report_id !== null) {
          throw fail(409, 'ATTACHMENT_NOT_STAGED', `Attachment ${id} is not available in staged state`);
        }
        if (a.expires_at && Date.parse(a.expires_at) <= now.getTime()) {
          throw fail(409, 'ATTACHMENT_NOT_STAGED', `Attachment ${id} has expired`);
        }
        staged.push(a);
      }

      reportSeq += 1;
      const fb_number = `FB-${vietnamDateStamp(now)}-${String(reportSeq).padStart(4, '0')}`;
      const id = randomUUID();
      const iso = now.toISOString();
      const row = {
        id,
        fb_number,
        reporter_id,
        category,
        description,
        status: 'received',
        severity: null,
        priority: null,
        assignee_id: null,
        classified_module: context_json.module ?? null,
        classified_feature: context_json.feature ?? null,
        context_json: clone(context_json),
        duplicate_of_id: null,
        verified_at: null,
        verified_by: null,
        verification_note: null,
        deployed_at: null,
        deployed_version: null,
        deployed_by: null,
        resolved_at: null,
        completion_notice_pending: false,
        completion_notice_acked_at: null,
        revision: 1,
        created_at: iso,
        updated_at: iso,
      };
      reports.set(id, row);
      comments.set(id, []);
      staged.forEach((a, idx) => {
        a.report_id = id;
        a.ordinal = idx;
        a.state = 'attached';
        a.attached_at = iso;
        a.expires_at = null;
      });
      return clone(row);
    },
    latestAutomationProgress:async id=>clone(auditLog.findLast(a=>a.entity_type==='report'&&a.entity_id===id&&a.action==='report.automation_progress')??null),
    async getReportByNumber(number) {
      const r=[...reports.values()].find(r=>r.fb_number===number);
      return r?clone(r):null;
    },
    async releaseReportIds(numbers) {
      return [...reports.values()].filter(r=>numbers.includes(r.fb_number))
        .sort((a,b)=>a.fb_number.localeCompare(b.fb_number)).map(r=>r.id);
    },
    async findReleaseLinks(evidenceId,version,ids) {
      const found=[];
      for(const p of packages.values()){
        const meta=auditLog.find(a=>a.entity_id===p.id&&a.action==='dev_package.automation_link_release')?.metadata_json;
        if(meta?.evidence_id===evidenceId||
          (([version,'v'+version].includes(p.release_version)||meta?.version===version)&&
           ids.some(id=>packageReports.get(p.id).has(id))))found.push({id:p.id,hash:meta?.hash});
      }
      return found;
    },
    async listDevPackagesForReport(reportId) {
      return (await this.listDevPackages()).filter(p=>p.report_ids.includes(reportId)).slice(0,25);
    },
    async getReport(id) {
      const r = reports.get(id);
      return r ? clone(r) : null;
    },
    async updateReport(id, expectedRevision, mutator, now) {
      const r = reports.get(id);
      if (!r) throw fail(404, 'NOT_FOUND', 'Feedback report not found');
      if (expectedRevision !== null && r.revision !== expectedRevision) {
        throw fail(409, 'REVISION_CONFLICT', 'Report was modified concurrently; refresh and retry');
      }
      const before = clone(r);
      mutator(r);
      r.revision += 1;
      r.updated_at = now.toISOString();
      return { before, after: clone(r) };
    },
    async listReports({ reporterId = null, status = null, category = null, severity = null, priority = null, assigneeId = null, module = null, q = null, limit = 25, cursor = null }) {
      let rows = [...reports.values()];
      if (reporterId) rows = rows.filter((r) => r.reporter_id === reporterId);
      const countsByStatus = {};
      for (const r of rows) countsByStatus[r.status] = (countsByStatus[r.status] ?? 0) + 1;
      const pendingNotices = reporterId
        ? rows.filter((r) => r.completion_notice_pending).length
        : 0;

      if (status) rows = rows.filter((r) => r.status === status);
      if (category) rows = rows.filter((r) => r.category === category);
      if (severity) rows = rows.filter((r) => r.severity === severity);
      if (priority) rows = rows.filter((r) => r.priority === priority);
      if (assigneeId) rows = rows.filter((r) => r.assignee_id === assigneeId);
      if (module) rows = rows.filter((r) => (r.classified_module ?? r.context_json?.module) === module);
      if (q) {
        const needle = q.toLowerCase();
        rows = rows.filter(
          (r) =>
            r.fb_number.toLowerCase().includes(needle) ||
            r.description.toLowerCase().includes(needle) ||
            (r.classified_feature ?? '').toLowerCase().includes(needle)
        );
      }
      rows.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id));
      let startIdx = 0;
      if (cursor) {
        const idx = rows.findIndex((r) => r.id === cursor);
        startIdx = idx >= 0 ? idx + 1 : 0;
      }
      const slice = rows.slice(startIdx, startIdx + limit);
      const next_cursor = startIdx + limit < rows.length ? slice[slice.length - 1].id : null;
      return {
        items: slice.map(clone),
        total_filtered: rows.length,
        counts_by_status: countsByStatus,
        pending_notices: pendingNotices,
        next_cursor,
      };
    },
    async addComment({ report_id, author_id, visibility, kind, body, now }) {
      if (!reports.has(report_id)) throw fail(404, 'NOT_FOUND', 'Feedback report not found');
      const row = {
        id: randomUUID(),
        report_id,
        author_id,
        visibility,
        kind,
        body,
        created_at: now.toISOString(),
      };
      comments.get(report_id).push(row);
      return clone(row);
    },
    async listComments(reportId, { includePrivate }) {
      const list = comments.get(reportId) ?? [];
      return list.filter((c) => includePrivate || c.visibility === 'public').map(clone);
    },
    async upsertDuplicateLink({ duplicate_report_id, canonical_report_id, linked_by, reason, now }) {
      if (duplicate_report_id === canonical_report_id) {
        throw fail(409, 'DUPLICATE_CYCLE', 'Report cannot be linked as duplicate of itself');
      }
      // Walk canonical chain to forbid cycles
      let cur = canonical_report_id;
      const seen = new Set([duplicate_report_id]);
      while (cur) {
        if (seen.has(cur)) throw fail(409, 'DUPLICATE_CYCLE', 'Duplicate link would create a cycle');
        seen.add(cur);
        cur = duplicateLinks.get(cur)?.canonical_report_id ?? null;
      }
      const link = {
        duplicate_report_id,
        canonical_report_id,
        linked_by,
        reason,
        created_at: now.toISOString(),
      };
      duplicateLinks.set(duplicate_report_id, link);
      return clone(link);
    },
    async removeDuplicateLink(duplicateReportId) {
      const old = duplicateLinks.get(duplicateReportId) ?? null;
      duplicateLinks.delete(duplicateReportId);
      return old ? clone(old) : null;
    },
    async listDuplicatesOf(canonicalReportId) {
      return [...duplicateLinks.values()]
        .filter((l) => l.canonical_report_id === canonicalReportId)
        .map(clone);
    },
    async createDevPackage({ data, created_by, sanitized_environments, now }) {
      for (const rid of data.report_ids) {
        if (!reports.has(rid)) throw fail(404, 'NOT_FOUND', `Report ${rid} not found`);
      }
      packageSeq += 1;
      const id = randomUUID();
      const iso = now.toISOString();
      const pkg = {
        id,
        package_code: `FBPKG-${vietnamDateStamp(now)}-${String(packageSeq).padStart(4, '0')}`,
        title: data.title,
        created_by,
        priority: data.priority,
        accountable_lane: data.accountable_lane,
        scope_summary: data.scope_summary,
        observed_behavior: data.observed_behavior,
        reproduction_steps: data.reproduction_steps,
        acceptance_criteria: clone(data.acceptance_criteria),
        sanitized_environments: clone(sanitized_environments),
        linked_tasks: [],
        linked_patches: [],
        linked_commits: [],
        test_evidence: [],
        release_version: null,
        approval_state: 'draft',
        revision: 1,
        created_at: iso,
        updated_at: iso,
      };
      packages.set(id, pkg);
      packageReports.set(id, new Set(data.report_ids));
      return { ...clone(pkg), report_ids: [...data.report_ids] };
    },
    async getDevPackage(id) {
      const pkg = packages.get(id);
      if (!pkg) return null;
      return { ...clone(pkg), report_ids: [...(packageReports.get(id) ?? [])] };
    },
    async listDevPackages() {
      return [...packages.values()]
        .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))
        .map((p) => ({ ...clone(p), report_ids: [...(packageReports.get(p.id) ?? [])] }));
    },
    async updateDevPackage(id, expectedRevision, patch, now) {
      const pkg = packages.get(id);
      if (!pkg) throw fail(404, 'NOT_FOUND', 'Development package not found');
      if (pkg.revision !== expectedRevision) {
        throw fail(409, 'REVISION_CONFLICT', 'Development package changed concurrently; refresh and retry');
      }
      const before = clone(pkg);
      Object.assign(pkg, clone(patch));
      pkg.revision += 1;
      pkg.updated_at = now.toISOString();
      return {
        before,
        after: { ...clone(pkg), report_ids: [...(packageReports.get(id) ?? [])] },
      };
    },
    async appendAudit(entry) {
      auditSeq += 1;
      const row = Object.freeze({
        id: auditSeq,
        ...clone(entry),
      });
      auditLog.push(row);
      return clone(row);
    },
    async listAuditForEntity(entityType, entityId) {
      return auditLog
        .filter((e) => e.entity_type === entityType && e.entity_id === String(entityId))
        .map(clone);
    },
    async listAllAudit() {
      return auditLog.map(clone);
    },
  };
}
