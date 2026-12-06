-- K6 schema increment: operational profile and reusable versioned internal QA templates.
BEGIN;
DO $check$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Execution v6 prerequisites missing'; END IF;
END $check$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3,4,5,6));
INSERT INTO dice_project_execution.schema_version(version) VALUES(6);
CREATE TABLE dice_project_execution.profile_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 revision bigint NOT NULL CHECK(revision>0),
 project_type text CHECK(length(btrim(project_type)) BETWEEN 1 AND 100),
 location_label text CHECK(length(btrim(location_label)) BETWEEN 1 AND 200),
 service_scope text CHECK(length(btrim(service_scope)) BETWEEN 1 AND 2000),
 note text CHECK(length(btrim(note)) BETWEEN 1 AND 1000),
 actor_id text NOT NULL REFERENCES public.users(id),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,revision), UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.qa_templates(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(project_id,id)
);
CREATE TABLE dice_project_execution.qa_template_versions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL, template_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
 discipline text NOT NULL CHECK(length(btrim(discipline)) BETWEEN 1 AND 80),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items) BETWEEN 1 AND 50),
 actor_id text NOT NULL REFERENCES public.users(id),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,template_id) REFERENCES dice_project_execution.qa_templates(project_id,id),
 UNIQUE(project_id,id), UNIQUE(project_id,template_id,revision), UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.qa_review_template_refs(
 project_id uuid NOT NULL, deliverable_id uuid NOT NULL, revision_id uuid NOT NULL, review_id uuid NOT NULL,
 template_version_id uuid NOT NULL,
 PRIMARY KEY(project_id,review_id),
 FOREIGN KEY(project_id,deliverable_id,revision_id,review_id) REFERENCES dice_project_execution.deliverable_reviews(project_id,deliverable_id,revision_id,id),
 FOREIGN KEY(project_id,template_version_id) REFERENCES dice_project_execution.qa_template_versions(project_id,id)
);
DO $immut$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['profile_versions','qa_templates','qa_template_versions','qa_review_template_refs']
 LOOP
  EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',n,n);
 END LOOP;
END $immut$;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.profile_versions,dice_project_execution.qa_templates,dice_project_execution.qa_template_versions,dice_project_execution.qa_review_template_refs TO dice_runtime;
COMMIT;
