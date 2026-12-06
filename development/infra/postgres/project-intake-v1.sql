BEGIN;
DO $$ BEGIN
 IF to_regclass('dice_project_execution.firm_parties') IS NULL
 OR to_regclass('dice_project_execution.project_party_versions') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Intake prerequisites missing'; END IF;
END $$;
-- Nonfinancial metadata only; project ID, category, parties and fee plan are reused.
CREATE TABLE dice_project_execution.project_intake_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),revision bigint NOT NULL CHECK(revision>0),
 color text CHECK(color ~ '^#[0-9A-F]{6}$'),start_date date CHECK(start_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 billable boolean,creation_method text NOT NULL CHECK(creation_method IN ('manual','template','contract_review','existing')),
 preferred_template text CHECK(length(preferred_template) BETWEEN 1 AND 80),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,revision), UNIQUE(actor_id,operation_id),
 CHECK(preferred_template IS NULL OR creation_method='template')
);
CREATE TRIGGER immutable_project_intake BEFORE UPDATE OR DELETE ON dice_project_execution.project_intake_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.project_intake_versions FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.project_intake_versions TO dice_runtime;
COMMIT;
