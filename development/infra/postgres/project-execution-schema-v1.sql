-- K-owned additive execution phase plan. Apply only to disposable fixture until
-- migration/restore and shared-host integration gates are approved.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM public.dice_meta WHERE key='core_schema') IS DISTINCT FROM '18'
 OR (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4] THEN
  RAISE EXCEPTION 'Project execution requires core 18 and Tasks v4';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
  RAISE EXCEPTION 'Restricted runtime required';
 END IF;
END $$;
CREATE SCHEMA dice_project_execution;
REVOKE ALL ON SCHEMA dice_project_execution FROM PUBLIC;
CREATE TABLE dice_project_execution.schema_version(
 version integer PRIMARY KEY CHECK(version=1),
 applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO dice_project_execution.schema_version(version) VALUES(1);

-- Forecast only, not signed/approved baseline or contractual progress.
CREATE TABLE dice_project_execution.phases(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 state text NOT NULL DEFAULT 'planned' CHECK(state IN ('planned','active','on_hold','complete')),
 forecast_start date, forecast_finish date,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),
 updated_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(project_id,id),
 CHECK(forecast_start IS NULL OR forecast_start BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 CHECK(forecast_finish IS NULL OR forecast_finish BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 CHECK(forecast_start IS NULL OR forecast_finish IS NULL OR forecast_start<=forecast_finish)
);
CREATE INDEX execution_phase_page ON dice_project_execution.phases(project_id,id);
CREATE TABLE dice_project_execution.phase_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 project_id uuid NOT NULL,
 phase_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 before_state jsonb,
 after_state jsonb NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id),
 UNIQUE(project_id,phase_id,revision),
 UNIQUE(actor_id,operation_id),
 CHECK(before_state IS NULL OR jsonb_typeof(before_state)='object'),
 CHECK(jsonb_typeof(after_state)='object'),
 CHECK((revision=1)=(before_state IS NULL))
);
CREATE FUNCTION dice_project_execution.guard_phase() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Execution phase identity immutable' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.project_id,NEW.created_by,NEW.created_at) IS DISTINCT FROM
 (OLD.id,OLD.project_id,OLD.created_by,OLD.created_at) OR NEW.revision<>OLD.revision+1 THEN
  RAISE EXCEPTION 'Execution phase identity/revision invalid' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER execution_phase_guard BEFORE UPDATE OR DELETE ON dice_project_execution.phases
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.guard_phase();
CREATE FUNCTION dice_project_execution.immutable_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only execution phase history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER execution_event_guard BEFORE UPDATE OR DELETE ON dice_project_execution.phase_events
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT USAGE ON SCHEMA dice_project_execution TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_project_execution TO dice_runtime;
GRANT INSERT ON dice_project_execution.phases,dice_project_execution.phase_events TO dice_runtime;
GRANT UPDATE(name,state,forecast_start,forecast_finish,revision,updated_by,updated_at) ON dice_project_execution.phases TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_project_execution TO dice_runtime;
COMMIT;
