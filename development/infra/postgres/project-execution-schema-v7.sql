-- v7 candidate: independent QA assignments, own project-day availability and restricted finance draft registry.
-- Migration owner provisions explicit finance grants only after integration approval.
BEGIN;
DO $check$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
 RAISE EXCEPTION 'Execution v7 prerequisites missing'; END IF;
END $check$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3,4,5,6,7));
INSERT INTO dice_project_execution.schema_version(version) VALUES(7);
CREATE TABLE dice_project_execution.peer_review_assignments(
 project_id uuid NOT NULL, deliverable_id uuid NOT NULL, revision_id uuid NOT NULL,
 assignment_version bigint NOT NULL CHECK(assignment_version>0),
 reviewer_id text REFERENCES public.users(id), template_version_id uuid,
 assigned_by text NOT NULL REFERENCES public.users(id),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,revision_id,assignment_version),
 FOREIGN KEY(project_id,deliverable_id,revision_id) REFERENCES dice_project_execution.deliverable_revisions(project_id,deliverable_id,id),
 FOREIGN KEY(project_id,template_version_id) REFERENCES dice_project_execution.qa_template_versions(project_id,id),
 UNIQUE(assigned_by,operation_id),
 CHECK((reviewer_id IS NULL)=(template_version_id IS NULL)),
 CHECK(reviewer_id IS DISTINCT FROM assigned_by)
);
CREATE TABLE dice_project_execution.peer_review_refs(
 project_id uuid NOT NULL, deliverable_id uuid NOT NULL, revision_id uuid NOT NULL, review_id uuid NOT NULL,
 assignment_version bigint NOT NULL,
 PRIMARY KEY(project_id,review_id),
 FOREIGN KEY(project_id,deliverable_id,revision_id,review_id) REFERENCES dice_project_execution.deliverable_reviews(project_id,deliverable_id,revision_id,id),
 FOREIGN KEY(project_id,revision_id,assignment_version) REFERENCES dice_project_execution.peer_review_assignments(project_id,revision_id,assignment_version)
);
CREATE TABLE dice_project_execution.availability_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id), person_id text NOT NULL REFERENCES public.users(id),
 work_date date NOT NULL CHECK(work_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 revision bigint NOT NULL CHECK(revision>0),
 available_minutes integer CHECK(available_minutes BETWEEN 0 AND 1440),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,person_id,work_date,revision), UNIQUE(actor_id,operation_id),
 CHECK(actor_id=person_id)
);
CREATE TABLE dice_project_execution.finance_grants(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 user_id text NOT NULL REFERENCES public.users(id),
 capability text NOT NULL CHECK(capability IN ('reader','drafter')),
 PRIMARY KEY(project_id,user_id),
 granted_by text NOT NULL REFERENCES public.users(id),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(granted_by<>user_id)
);
CREATE TABLE dice_project_execution.contract_drafts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 direction text NOT NULL CHECK(direction IN ('receivable','payable')),
 counterparty_label text NOT NULL CHECK(length(btrim(counterparty_label)) BETWEEN 1 AND 240),
 contract_code text NOT NULL CHECK(length(btrim(contract_code)) BETWEEN 1 AND 120),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(project_id,id)
);
CREATE UNIQUE INDEX execution_contract_draft_code ON dice_project_execution.contract_drafts(project_id,direction,lower(contract_code));
CREATE TABLE dice_project_execution.contract_draft_versions(
 project_id uuid NOT NULL, contract_id uuid NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 amount_minor text CHECK(amount_minor ~ '^(0|[1-9][0-9]{0,29})$'),
 currency text CHECK(currency ~ '^[A-Z]{3}$'), amount_scale smallint CHECK(amount_scale BETWEEN 0 AND 6),
 tax_basis text CHECK(tax_basis IN ('net','gross')),
 source_sha256 text CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 clause_locator text CHECK(length(btrim(clause_locator)) BETWEEN 1 AND 240),
 effective_date date CHECK(effective_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 terms_note text CHECK(length(btrim(terms_note)) BETWEEN 1 AND 2000),
 actor_id text NOT NULL REFERENCES public.users(id),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,contract_id,revision), UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,contract_id) REFERENCES dice_project_execution.contract_drafts(project_id,id),
 CHECK((currency IS NULL)=(amount_scale IS NULL)),
 CHECK(amount_minor IS NULL OR (currency IS NOT NULL AND tax_basis IS NOT NULL))
);
CREATE TABLE dice_project_execution.correspondence_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL, packet_id uuid NOT NULL,
 event_kind text NOT NULL CHECK(event_kind IN ('reported_sent','reported_received','reported_accepted','reported_rejected')),
 event_date date NOT NULL CHECK(event_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 message_id uuid NOT NULL, source_version bigint NOT NULL CHECK(source_version>0),
 relation_id uuid NOT NULL, relation_revision bigint NOT NULL CHECK(relation_revision>0),
 manifest_hash text NOT NULL CHECK(manifest_hash ~ '^[0-9a-f]{64}$'),
 recorded_by text NOT NULL REFERENCES public.users(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 FOREIGN KEY(project_id,packet_id) REFERENCES dice_project_execution.review_packets(project_id,id),
 UNIQUE(recorded_by,operation_id), UNIQUE(project_id,packet_id,event_kind,message_id,source_version,relation_revision)
);
CREATE INDEX execution_correspondence_packet ON dice_project_execution.correspondence_reports(project_id,packet_id,id);
DO $immut$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['peer_review_assignments','peer_review_refs','availability_versions','contract_drafts','contract_draft_versions','correspondence_reports']
 LOOP
  EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',n,n);
 END LOOP;
END $immut$;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.peer_review_assignments,dice_project_execution.peer_review_refs,dice_project_execution.availability_versions,dice_project_execution.contract_drafts,dice_project_execution.contract_draft_versions,dice_project_execution.correspondence_reports TO dice_runtime;
GRANT SELECT ON dice_project_execution.finance_grants TO dice_runtime;
COMMIT;
