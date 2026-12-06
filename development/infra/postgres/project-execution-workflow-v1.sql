BEGIN;
DO $$ BEGIN
 IF to_regclass('dice_project_execution.phase_team_plan_versions') IS NULL
 OR to_regclass('dice_project_execution.work_versions') IS NULL
 OR to_regclass('dice_project_execution.project_intake_versions') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Execution workflow prerequisites missing'; END IF;
END $$;
ALTER TABLE dice_project_execution.phases DROP CONSTRAINT phases_state_check;
ALTER TABLE dice_project_execution.phases ADD CONSTRAINT phases_state_check CHECK(state IN ('planned','active','on_hold','complete','retired'));
CREATE TABLE dice_project_execution.phase_order_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 revision bigint NOT NULL CHECK(revision>0),
 phase_ids uuid[] NOT NULL CHECK(cardinality(phase_ids)<=200),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[a-f0-9]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER immutable_phase_order BEFORE UPDATE OR DELETE ON dice_project_execution.phase_order_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
ALTER TABLE dice_project_execution.work_records ADD COLUMN activity_slot uuid CHECK(activity_slot IS NULL OR kind='actual');
DO $$ DECLARE c text; BEGIN
 SELECT conname INTO STRICT c FROM pg_constraint
 WHERE conrelid='dice_project_execution.work_records'::regclass AND contype='u'
 AND (SELECT array_agg(a.attname::text ORDER BY k.ord) FROM unnest(conkey) WITH ORDINALITY k(attnum,ord) JOIN pg_attribute a ON a.attrelid=conrelid AND a.attnum=k.attnum)
 = ARRAY['project_id','phase_id','person_id','work_date','kind'];
 EXECUTE format('ALTER TABLE dice_project_execution.work_records DROP CONSTRAINT %I',c);
END $$;
CREATE UNIQUE INDEX execution_work_primary_slot ON dice_project_execution.work_records(project_id,phase_id,person_id,work_date,kind) WHERE activity_slot IS NULL;
CREATE UNIQUE INDEX execution_work_additional_slot ON dice_project_execution.work_records(person_id,activity_slot) WHERE activity_slot IS NOT NULL;
REVOKE ALL ON dice_project_execution.phase_order_versions FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.phase_order_versions TO dice_runtime;
COMMIT;
