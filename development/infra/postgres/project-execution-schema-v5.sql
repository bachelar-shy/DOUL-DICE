-- K4 operational staffing/time and K3 native file provenance. Fixture-first.
BEGIN;
DO $check$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4]
 OR (SELECT array_agg(version ORDER BY version) FROM dice_projects.schema_version) IS DISTINCT FROM ARRAY[1]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
  RAISE EXCEPTION 'Execution v5 prerequisites missing';
 END IF;
END $check$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3,4,5));
INSERT INTO dice_project_execution.schema_version(version) VALUES(5);
CREATE TABLE dice_project_execution.work_records(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL,
 phase_id uuid NOT NULL,
 person_id text NOT NULL REFERENCES public.users(id),
 work_date date NOT NULL CHECK(work_date BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 kind text NOT NULL CHECK(kind IN ('allocation','actual')),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id),
 UNIQUE(project_id,id), UNIQUE(project_id,phase_id,person_id,work_date,kind)
);
CREATE INDEX execution_work_person_date ON dice_project_execution.work_records(person_id,work_date,kind);
CREATE INDEX execution_work_project_date ON dice_project_execution.work_records(project_id,work_date,id);
CREATE TABLE dice_project_execution.work_versions(
 project_id uuid NOT NULL, record_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 minutes integer NOT NULL CHECK(minutes BETWEEN 1 AND 1440),
 state text NOT NULL CHECK(state IN ('planned','cancelled','draft','submitted','returned','approved','void')),
 note text NOT NULL CHECK(length(note)<=500),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,record_id) REFERENCES dice_project_execution.work_records(project_id,id),
 PRIMARY KEY(project_id,record_id,revision), UNIQUE(actor_id,operation_id)
);
-- The actual/plan authority and transition gates are checked by the service.
-- No attendance, rates, payroll, billing or utilization calculation.
CREATE TABLE dice_project_execution.revision_file_refs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL,
 revision_id uuid NOT NULL,
 messenger_link_id uuid NOT NULL REFERENCES dice_projects.messenger_links(id),
 link_revision bigint NOT NULL CHECK(link_revision>0),
 source_revision bigint NOT NULL CHECK(source_revision>=0),
 part integer NOT NULL CHECK(part BETWEEN 0 AND 4),
 source_sha256 text NOT NULL CHECK(source_sha256 ~ '^[0-9a-f]{64}$'),
 source_size bigint NOT NULL CHECK(source_size BETWEEN 1 AND 5242880),
 linked_by text NOT NULL REFERENCES public.users(id),
 membership_epoch text NOT NULL,
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,revision_id) REFERENCES dice_project_execution.deliverable_revisions(project_id,id),
 UNIQUE(project_id,revision_id,messenger_link_id,link_revision,part),
 UNIQUE(linked_by,operation_id)
);
CREATE INDEX execution_revision_file_refs ON dice_project_execution.revision_file_refs(project_id,revision_id,id);
DO $immut$ DECLARE n text; BEGIN
 FOREACH n IN ARRAY ARRAY['work_records','work_versions','revision_file_refs']
 LOOP
  EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',n,n);
 END LOOP;
END $immut$;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.work_records,dice_project_execution.work_versions,dice_project_execution.revision_file_refs TO dice_runtime;
COMMIT;
