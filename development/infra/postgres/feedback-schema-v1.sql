-- DICE Feedback Center additive PostgreSQL schema (v1).
-- Dedicated schema dice_feedback; zero mutations to existing core/calendar/mail/tasks/projects tables.
-- Reuses existing public.users and public.employee_profiles identities.
-- Apply with a privileged migration role; grant least privilege only to dice_feedback_runtime (never PUBLIC).

BEGIN;

CREATE SCHEMA IF NOT EXISTS dice_feedback;
REVOKE ALL ON SCHEMA dice_feedback FROM PUBLIC;

CREATE SEQUENCE IF NOT EXISTS dice_feedback.report_number_seq START 1 INCREMENT 1 NO CYCLE;
CREATE SEQUENCE IF NOT EXISTS dice_feedback.package_number_seq START 1 INCREMENT 1 NO CYCLE;

-- Explicit isolated Feedback Center roles. Never implies finance, org-governance, or messenger admin access.
CREATE TABLE IF NOT EXISTS dice_feedback.role_assignments (
  user_id text PRIMARY KEY REFERENCES public.users(id),
  role text NOT NULL CHECK (role IN ('feedback_triage', 'feedback_manager')),
  granted_by text NOT NULL REFERENCES public.users(id),
  granted_at timestamptz NOT NULL DEFAULT now(),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0)
);

CREATE TABLE IF NOT EXISTS dice_feedback.reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fb_number text NOT NULL UNIQUE CHECK (fb_number ~ '^FB-[0-9]{8}-[0-9]{4,}$'),
  reporter_id text NOT NULL REFERENCES public.users(id),
  category text NOT NULL CHECK (category IN ('bug', 'improvement', 'feature', 'other')),
  description text NOT NULL CHECK (length(trim(description)) BETWEEN 10 AND 8000),
  status text NOT NULL DEFAULT 'received' CHECK (
    status IN ('received', 'triage', 'planned', 'in_progress', 'verification', 'resolved', 'deferred', 'duplicate', 'reopened')
  ),
  severity text CHECK (severity IS NULL OR severity IN ('low', 'medium', 'high', 'critical')),
  priority text CHECK (priority IS NULL OR priority IN ('p0', 'p1', 'p2', 'p3')),
  assignee_id text REFERENCES public.users(id),
  classified_module text CHECK (
    classified_module IS NULL OR classified_module IN (
      'messenger', 'contacts', 'tasks', 'calendar', 'mail', 'meetings', 'projects', 'settings', 'admin', 'shell', 'other'
    )
  ),
  classified_feature text CHECK (classified_feature IS NULL OR length(trim(classified_feature)) BETWEEN 1 AND 80),
  context_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(context_json) = 'object'),
  duplicate_of_id uuid REFERENCES dice_feedback.reports(id),
  verified_at timestamptz,
  verified_by text REFERENCES public.users(id),
  verification_note text CHECK (verification_note IS NULL OR length(verification_note) <= 2000),
  deployed_at timestamptz,
  deployed_version text CHECK (deployed_version IS NULL OR deployed_version ~ '^[0-9A-Za-z._+-]{1,40}$'),
  deployed_by text REFERENCES public.users(id),
  resolved_at timestamptz,
  completion_notice_pending boolean NOT NULL DEFAULT false,
  completion_notice_acked_at timestamptz,
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (duplicate_of_id IS NULL OR duplicate_of_id <> id)
);

CREATE INDEX IF NOT EXISTS feedback_reports_reporter_idx ON dice_feedback.reports (reporter_id, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS feedback_reports_status_idx ON dice_feedback.reports (status, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS feedback_reports_assignee_idx ON dice_feedback.reports (assignee_id, status) WHERE assignee_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS feedback_reports_module_idx ON dice_feedback.reports (classified_module, status) WHERE classified_module IS NOT NULL;

-- Originals are never deleted; duplicates are linked explicitly in duplicate_links.
CREATE OR REPLACE FUNCTION dice_feedback.prevent_report_delete() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Feedback reports are immutable originals and cannot be deleted' USING ERRCODE = '42501';
END $$;

DROP TRIGGER IF EXISTS feedback_reports_no_delete ON dice_feedback.reports;
CREATE TRIGGER feedback_reports_no_delete
  BEFORE DELETE ON dice_feedback.reports
  FOR EACH ROW EXECUTE FUNCTION dice_feedback.prevent_report_delete();

CREATE TABLE IF NOT EXISTS dice_feedback.comments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid NOT NULL REFERENCES dice_feedback.reports(id),
  author_id text NOT NULL REFERENCES public.users(id),
  visibility text NOT NULL CHECK (visibility IN ('public', 'private')),
  kind text NOT NULL CHECK (kind IN ('clarification', 'public_response', 'private_note', 'reopen_request')),
  body text NOT NULL CHECK (length(trim(body)) BETWEEN 1 AND 4000),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (
    (visibility = 'private' AND kind = 'private_note')
    OR (visibility = 'public' AND kind IN ('clarification', 'public_response', 'reopen_request'))
  )
);

CREATE INDEX IF NOT EXISTS feedback_comments_report_idx ON dice_feedback.comments (report_id, created_at ASC, id ASC);

-- Protected dedicated attachment metadata; bytes stored outside webroot under server-owned opaque storage_key.
CREATE TABLE IF NOT EXISTS dice_feedback.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  report_id uuid REFERENCES dice_feedback.reports(id),
  uploader_id text NOT NULL REFERENCES public.users(id),
  state text NOT NULL CHECK (state IN ('staged', 'attached', 'orphan_deleted', 'deleted')),
  original_filename text NOT NULL CHECK (length(original_filename) BETWEEN 1 AND 180),
  mime_type text NOT NULL CHECK (mime_type IN ('image/png', 'image/jpeg', 'image/webp')),
  size_bytes integer NOT NULL CHECK (size_bytes BETWEEN 1 AND 10485760),
  width integer NOT NULL CHECK (width BETWEEN 1 AND 8192),
  height integer NOT NULL CHECK (height BETWEEN 1 AND 8192),
  pixel_count bigint NOT NULL CHECK (pixel_count BETWEEN 1 AND 33554432),
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  metadata_stripped boolean NOT NULL DEFAULT true,
  storage_key text NOT NULL UNIQUE CHECK (storage_key ~ '^[0-9a-f]{2}/[0-9a-f-]{36}[.]bin$'),
  encryption_key_id text CHECK (encryption_key_id IS NULL OR encryption_key_id ~ '^[A-Za-z0-9_.-]{1,80}$'),
  encryption_nonce bytea CHECK (encryption_nonce IS NULL OR octet_length(encryption_nonce) = 12),
  encryption_tag bytea CHECK (encryption_tag IS NULL OR octet_length(encryption_tag) = 16),
  ordinal smallint CHECK (ordinal IS NULL OR ordinal BETWEEN 0 AND 4),
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  attached_at timestamptz,
  deleted_at timestamptz,
  CHECK (
    (state = 'staged' AND report_id IS NULL AND ordinal IS NULL AND expires_at IS NOT NULL)
    OR (state = 'attached' AND report_id IS NOT NULL AND ordinal IS NOT NULL AND attached_at IS NOT NULL)
    OR (state IN ('orphan_deleted', 'deleted') AND deleted_at IS NOT NULL)
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS feedback_attachments_report_ordinal_uidx
  ON dice_feedback.attachments (report_id, ordinal) WHERE report_id IS NOT NULL AND state = 'attached';
CREATE INDEX IF NOT EXISTS feedback_attachments_staged_uploader_idx
  ON dice_feedback.attachments (uploader_id, created_at DESC) WHERE state = 'staged';
CREATE INDEX IF NOT EXISTS feedback_attachments_staged_expiry_idx
  ON dice_feedback.attachments (expires_at ASC) WHERE state = 'staged';

CREATE TABLE IF NOT EXISTS dice_feedback.duplicate_links (
  duplicate_report_id uuid PRIMARY KEY REFERENCES dice_feedback.reports(id),
  canonical_report_id uuid NOT NULL REFERENCES dice_feedback.reports(id),
  linked_by text NOT NULL REFERENCES public.users(id),
  reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 3 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (duplicate_report_id <> canonical_report_id)
);

CREATE INDEX IF NOT EXISTS feedback_duplicate_links_canonical_idx
  ON dice_feedback.duplicate_links (canonical_report_id);

CREATE TABLE IF NOT EXISTS dice_feedback.dev_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  package_code text NOT NULL UNIQUE CHECK (package_code ~ '^FBPKG-[0-9]{8}-[0-9]{4,}$'),
  title text NOT NULL CHECK (length(trim(title)) BETWEEN 3 AND 200),
  created_by text NOT NULL REFERENCES public.users(id),
  priority text NOT NULL CHECK (priority IN ('p0', 'p1', 'p2', 'p3')),
  accountable_lane text NOT NULL CHECK (
    accountable_lane IN ('A_backend', 'B_user_ui', 'C_attachments', 'D_admin_ui', 'E_dev_package', 'F_i18n_a11y', 'G_integration', 'other')
  ),
  scope_summary text NOT NULL CHECK (length(trim(scope_summary)) BETWEEN 10 AND 4000),
  observed_behavior text NOT NULL CHECK (length(trim(observed_behavior)) BETWEEN 1 AND 8000),
  reproduction_steps text NOT NULL DEFAULT '' CHECK (length(reproduction_steps) <= 8000),
  acceptance_criteria jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(acceptance_criteria) = 'array'),
  sanitized_environments jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(sanitized_environments) = 'array'),
  linked_tasks jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(linked_tasks) = 'array'),
  linked_patches jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(linked_patches) = 'array'),
  linked_commits jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(linked_commits) = 'array'),
  test_evidence jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(test_evidence) = 'array'),
  release_version text CHECK (release_version IS NULL OR release_version ~ '^[0-9A-Za-z._+-]{1,40}$'),
  approval_state text NOT NULL DEFAULT 'draft' CHECK (
    approval_state IN ('draft', 'approved_for_handoff', 'in_delivery', 'verified', 'released', 'archived')
  ),
  revision integer NOT NULL DEFAULT 1 CHECK (revision > 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS dice_feedback.dev_package_reports (
  package_id uuid NOT NULL REFERENCES dice_feedback.dev_packages(id),
  report_id uuid NOT NULL REFERENCES dice_feedback.reports(id),
  added_by text NOT NULL REFERENCES public.users(id),
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (package_id, report_id)
);

CREATE INDEX IF NOT EXISTS feedback_dev_package_reports_report_idx
  ON dice_feedback.dev_package_reports (report_id);

-- Immutable append-only audit trail.
CREATE TABLE IF NOT EXISTS dice_feedback.audit_log (
  id bigserial PRIMARY KEY,
  entity_type text NOT NULL CHECK (
    entity_type IN ('report', 'comment', 'attachment', 'duplicate_link', 'dev_package', 'role_assignment', 'orphan_cleanup')
  ),
  entity_id text NOT NULL CHECK (length(entity_id) BETWEEN 1 AND 120),
  action text NOT NULL CHECK (length(action) BETWEEN 1 AND 80),
  actor_id text NOT NULL REFERENCES public.users(id),
  actor_role text NOT NULL CHECK (length(actor_role) BETWEEN 1 AND 40),
  before_json jsonb,
  after_json jsonb,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(metadata_json) = 'object'),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS feedback_audit_entity_idx ON dice_feedback.audit_log (entity_type, entity_id, id ASC);

CREATE OR REPLACE FUNCTION dice_feedback.immutable_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Feedback audit log is immutable' USING ERRCODE = '42501';
END $$;

DROP TRIGGER IF EXISTS feedback_audit_no_mutate ON dice_feedback.audit_log;
CREATE TRIGGER feedback_audit_no_mutate
  BEFORE UPDATE OR DELETE ON dice_feedback.audit_log
  FOR EACH ROW EXECUTE FUNCTION dice_feedback.immutable_audit();

-- Idempotency receipts prevent duplicate reports/mutations on retry or concurrent submit.
CREATE TABLE IF NOT EXISTS dice_feedback.idempotency_receipts (
  actor_id text NOT NULL REFERENCES public.users(id),
  operation text NOT NULL CHECK (length(operation) BETWEEN 1 AND 80),
  idempotency_key uuid NOT NULL,
  request_hash text NOT NULL CHECK (request_hash ~ '^[0-9a-f]{64}$'),
  response_status integer NOT NULL CHECK (response_status BETWEEN 200 AND 299),
  response_json jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor_id, operation, idempotency_key)
);

CREATE TABLE IF NOT EXISTS dice_feedback.attachment_blobs (
 storage_key text PRIMARY KEY CHECK (storage_key ~ '^[0-9a-f]{2}/[0-9a-f-]{36}[.]bin$'),
 content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 10485760),
 sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$')
);
REVOKE ALL ON ALL TABLES IN SCHEMA dice_feedback FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA dice_feedback FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime') THEN
  GRANT USAGE ON SCHEMA dice_feedback TO dice_runtime;
  GRANT SELECT,INSERT,UPDATE,DELETE ON dice_feedback.role_assignments,dice_feedback.duplicate_links,dice_feedback.attachment_blobs TO dice_runtime;
  GRANT SELECT,INSERT,UPDATE ON dice_feedback.reports,dice_feedback.attachments,dice_feedback.dev_packages TO dice_runtime;
  GRANT SELECT,INSERT ON dice_feedback.comments,dice_feedback.dev_package_reports,dice_feedback.audit_log,dice_feedback.idempotency_receipts TO dice_runtime;
  GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA dice_feedback TO dice_runtime;
 END IF;
END $$;


-- Pre-production rehearsal rollback (explicitly manual, never auto-run):
--   BEGIN; DROP SCHEMA IF EXISTS dice_feedback CASCADE; COMMIT;
-- Does not touch any tables in public, dice_calendar, dice_mail, dice_tasks, or dice_projects.

COMMIT;
