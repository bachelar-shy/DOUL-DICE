-- K v8: reported finance records and explicit organization workload permissions.
-- No actual payment/approval/HR leave decision. Migration must be authorized.
BEGIN;
DO $check$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Execution v8 prerequisites missing'; END IF;
END $check$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3,4,5,6,7,8));
INSERT INTO dice_project_execution.schema_version(version) VALUES(8);
CREATE TABLE dice_project_execution.finance_reports(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL, contract_id uuid NOT NULL, contract_revision bigint NOT NULL,
 event_kind text NOT NULL CHECK(event_kind IN ('claim','certification','invoice','credit','cash','allocation','allocation_reversal','advance','advance_recovery','retention_hold','retention_release','deduction')),
 reference_code text NOT NULL CHECK(length(btrim(reference_code)) BETWEEN 1 AND 120),
 event_date date NOT NULL CHECK(event_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 due_date date CHECK(due_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 period_start date, period_end_exclusive date,
 amount_minor numeric(30,0) NOT NULL CHECK(amount_minor>0),
 parent_id uuid, second_parent_id uuid,
 evidence_sha256 text NOT NULL CHECK(evidence_sha256 ~ '^[0-9a-f]{64}$'),
 evidence_locator text NOT NULL CHECK(length(btrim(evidence_locator)) BETWEEN 1 AND 240),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,contract_id,contract_revision) REFERENCES dice_project_execution.contract_draft_versions(project_id,contract_id,revision),
 UNIQUE(project_id,contract_id,id), UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,contract_id,parent_id) REFERENCES dice_project_execution.finance_reports(project_id,contract_id,id),
 FOREIGN KEY(project_id,contract_id,second_parent_id) REFERENCES dice_project_execution.finance_reports(project_id,contract_id,id),
 CHECK((period_start IS NULL)=(period_end_exclusive IS NULL)),
 CHECK(period_start IS NULL OR (event_kind='claim' AND period_start>=DATE '1900-01-01' AND period_start<period_end_exclusive AND period_end_exclusive<=event_date)),
 CHECK(parent_id IS NULL OR parent_id<>id), CHECK(second_parent_id IS NULL OR second_parent_id<>id)
);
CREATE UNIQUE INDEX finance_report_ref ON dice_project_execution.finance_reports(project_id,contract_id,event_kind,lower(reference_code));
CREATE INDEX finance_report_contract ON dice_project_execution.finance_reports(project_id,contract_id,recorded_at,id);
CREATE TABLE dice_project_execution.workforce_grants(
 planner_id text NOT NULL REFERENCES public.users(id),
 person_id text NOT NULL REFERENCES public.users(id),
 granted_by text NOT NULL REFERENCES public.users(id),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(planner_id,person_id), CHECK(planner_id<>person_id), CHECK(granted_by<>planner_id)
);
CREATE TABLE dice_project_execution.workforce_day_versions(
 person_id text NOT NULL REFERENCES public.users(id),
 work_date date NOT NULL CHECK(work_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 revision bigint NOT NULL CHECK(revision>0),
 capacity_minutes integer CHECK(capacity_minutes BETWEEN 0 AND 1440),
 leave_minutes integer CHECK(leave_minutes BETWEEN 0 AND 1440),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(person_id,work_date,revision), UNIQUE(actor_id,operation_id),
 CHECK(actor_id=person_id), CHECK(leave_minutes IS NULL OR capacity_minutes IS NOT NULL AND leave_minutes<=capacity_minutes)
);
DO $immut$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['finance_reports','workforce_day_versions'] LOOP
 EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',n,n);
 END LOOP;
END $immut$;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.finance_reports,dice_project_execution.workforce_day_versions TO dice_runtime;
GRANT SELECT ON dice_project_execution.workforce_grants TO dice_runtime;
COMMIT;
