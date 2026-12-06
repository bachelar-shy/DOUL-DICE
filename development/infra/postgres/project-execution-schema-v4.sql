-- K3: project-local deliverable register, exact revision QA and issue tracking.
-- Metadata only; never treated as verified file bytes or external issuance.
BEGIN;
DO $$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3]
 OR (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
  RAISE EXCEPTION 'Execution v4 prerequisites missing';
 END IF;
END $$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3,4));
INSERT INTO dice_project_execution.schema_version(version) VALUES(4);
CREATE TABLE dice_project_execution.deliverables(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 phase_id uuid,
 code text NOT NULL CHECK(length(btrim(code)) BETWEEN 1 AND 80),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 240),
 discipline text NOT NULL CHECK(length(btrim(discipline)) BETWEEN 1 AND 80),
 registered_by text NOT NULL REFERENCES public.users(id),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 UNIQUE(project_id,id), UNIQUE(registered_by,operation_id),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id)
);
CREATE UNIQUE INDEX execution_deliverable_code ON dice_project_execution.deliverables(project_id,lower(code));
CREATE TABLE dice_project_execution.deliverable_revisions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL, deliverable_id uuid NOT NULL,
 revision_no bigint NOT NULL CHECK(revision_no>0),
 revision_label text NOT NULL CHECK(length(btrim(revision_label)) BETWEEN 1 AND 80),
 declared_sha256 text CHECK(declared_sha256 ~ '^[0-9a-f]{64}$'),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 500),
 registered_by text NOT NULL REFERENCES public.users(id), registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 FOREIGN KEY(project_id,deliverable_id) REFERENCES dice_project_execution.deliverables(project_id,id),
 UNIQUE(project_id,id), UNIQUE(project_id,deliverable_id,id), UNIQUE(project_id,deliverable_id,revision_no),
 UNIQUE(project_id,deliverable_id,revision_label), UNIQUE(registered_by,operation_id)
);
-- A disposition is an internal human record against one exact declared revision.
-- It is not verified file review, technical acceptance or client approval.
CREATE TABLE dice_project_execution.deliverable_reviews(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL, deliverable_id uuid NOT NULL, revision_id uuid NOT NULL,
 decision_no bigint NOT NULL CHECK(decision_no>0),
 outcome text NOT NULL CHECK(outcome IN ('pass','rework','reject')),
 checklist jsonb NOT NULL CHECK(jsonb_typeof(checklist)='array' AND jsonb_array_length(checklist) BETWEEN 1 AND 50),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 500),
 reviewer_id text NOT NULL REFERENCES public.users(id), reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 FOREIGN KEY(project_id,deliverable_id,revision_id) REFERENCES dice_project_execution.deliverable_revisions(project_id,deliverable_id,id),
 UNIQUE(project_id,revision_id,decision_no), UNIQUE(project_id,deliverable_id,revision_id,id), UNIQUE(reviewer_id,operation_id)
);
CREATE TABLE dice_project_execution.issues(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 deliverable_revision_id uuid, node_id uuid,
 kind text NOT NULL CHECK(kind IN ('issue','risk','rfi','nonconformity')),
 raised_by text NOT NULL REFERENCES public.users(id), raised_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,deliverable_revision_id) REFERENCES dice_project_execution.deliverable_revisions(project_id,id),
 FOREIGN KEY(project_id,node_id) REFERENCES dice_project_execution.plan_nodes(project_id,id),
 UNIQUE(project_id,id)
);
CREATE TABLE dice_project_execution.issue_versions(
 project_id uuid NOT NULL, issue_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 240),
 description text NOT NULL CHECK(length(description)<=2000),
 severity text NOT NULL CHECK(severity IN ('low','normal','high','critical')),
 state text NOT NULL CHECK(state IN ('open','in_progress','resolved','verified','cancelled')),
 owner_id text REFERENCES public.users(id), due_date date,
 resolution_note text CHECK(length(btrim(resolution_note)) BETWEEN 1 AND 1000),
 actor_id text NOT NULL REFERENCES public.users(id), recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 FOREIGN KEY(project_id,issue_id) REFERENCES dice_project_execution.issues(project_id,id),
 PRIMARY KEY(project_id,issue_id,revision), UNIQUE(actor_id,operation_id),
 CHECK(due_date IS NULL OR due_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 CHECK(state NOT IN ('resolved','verified') OR resolution_note IS NOT NULL)
);
CREATE INDEX execution_issues_project ON dice_project_execution.issues(project_id,id);
CREATE INDEX execution_issue_revision_ref ON dice_project_execution.issues(project_id,deliverable_revision_id);
-- Frozen metadata candidate only. No recipient, transport or issue permission.
CREATE TABLE dice_project_execution.review_packets(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 packet_name text NOT NULL CHECK(length(btrim(packet_name)) BETWEEN 1 AND 240),
 manifest jsonb NOT NULL CHECK(jsonb_typeof(manifest)='object'),
 manifest_hash text NOT NULL CHECK(manifest_hash ~ '^[0-9a-f]{64}$'),
 created_by text NOT NULL REFERENCES public.users(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 UNIQUE(project_id,id), UNIQUE(created_by,operation_id)
);
CREATE TABLE dice_project_execution.review_packet_items(
 project_id uuid NOT NULL, packet_id uuid NOT NULL, deliverable_id uuid NOT NULL,
 revision_id uuid NOT NULL, review_id uuid NOT NULL,
 PRIMARY KEY(project_id,packet_id,deliverable_id),
 FOREIGN KEY(project_id,packet_id) REFERENCES dice_project_execution.review_packets(project_id,id),
 FOREIGN KEY(project_id,deliverable_id,revision_id,review_id) REFERENCES dice_project_execution.deliverable_reviews(project_id,deliverable_id,revision_id,id)
);
DO $immutable$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['deliverables','deliverable_revisions','deliverable_reviews','issues','issue_versions','review_packets','review_packet_items']
 LOOP
  EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',n,n);
 END LOOP;
END $immutable$;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.deliverables,dice_project_execution.deliverable_revisions,dice_project_execution.deliverable_reviews,dice_project_execution.issues,dice_project_execution.issue_versions,dice_project_execution.review_packets,dice_project_execution.review_packet_items TO dice_runtime;
COMMIT;
