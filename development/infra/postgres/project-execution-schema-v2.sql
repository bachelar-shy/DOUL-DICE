-- K2 WBS and milestones: additive, isolated fixture first. No native Tasks or Calendar writes.
BEGIN;
DO $$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1] THEN
  RAISE EXCEPTION 'Execution v2 requires v1';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Restricted runtime required'; END IF;
END $$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2));
INSERT INTO dice_project_execution.schema_version(version) VALUES(2);
CREATE TABLE dice_project_execution.plan_nodes(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL, phase_id uuid NOT NULL,
 kind text NOT NULL CHECK(kind IN ('work_package','milestone')),
 parent_id uuid,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 state text NOT NULL CHECK(state IN ('planned','active','on_hold','complete')),
 forecast_start date, forecast_finish date,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),
 updated_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id),
 UNIQUE(project_id,id), UNIQUE(project_id,phase_id,id),
 FOREIGN KEY(project_id,phase_id,parent_id) REFERENCES dice_project_execution.plan_nodes(project_id,phase_id,id),
 CHECK(parent_id IS DISTINCT FROM id),
 CHECK(kind<>'milestone' OR forecast_start IS NULL),
 CHECK(forecast_start IS NULL OR forecast_start BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 CHECK(forecast_finish IS NULL OR forecast_finish BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 CHECK(forecast_start IS NULL OR forecast_finish IS NULL OR forecast_start<=forecast_finish)
);
CREATE INDEX execution_plan_page ON dice_project_execution.plan_nodes(project_id,id);
CREATE INDEX execution_milestone_dates ON dice_project_execution.plan_nodes(project_id,forecast_finish,id) WHERE kind='milestone';
CREATE TABLE dice_project_execution.plan_dependencies(
 project_id uuid NOT NULL, node_id uuid NOT NULL, predecessor_id uuid NOT NULL,
 PRIMARY KEY(project_id,node_id,predecessor_id),
 FOREIGN KEY(project_id,node_id) REFERENCES dice_project_execution.plan_nodes(project_id,id),
 FOREIGN KEY(project_id,predecessor_id) REFERENCES dice_project_execution.plan_nodes(project_id,id),
 CHECK(node_id<>predecessor_id)
);
CREATE TABLE dice_project_execution.plan_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 project_id uuid NOT NULL, node_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id), operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 before_state jsonb, after_state jsonb NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,node_id) REFERENCES dice_project_execution.plan_nodes(project_id,id),
 UNIQUE(project_id,node_id,revision), UNIQUE(actor_id,operation_id),
 CHECK(before_state IS NULL OR jsonb_typeof(before_state)='object'),
 CHECK(jsonb_typeof(after_state)='object'),
 CHECK((revision=1)=(before_state IS NULL))
);
CREATE FUNCTION dice_project_execution.guard_plan_node() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Plan node identity immutable' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.project_id,NEW.phase_id,NEW.kind,NEW.created_by,NEW.created_at) IS DISTINCT FROM
 (OLD.id,OLD.project_id,OLD.phase_id,OLD.kind,OLD.created_by,OLD.created_at) OR NEW.revision<>OLD.revision+1 THEN
  RAISE EXCEPTION 'Plan node identity/revision invalid' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER execution_plan_guard BEFORE UPDATE OR DELETE ON dice_project_execution.plan_nodes
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.guard_plan_node();
CREATE TRIGGER execution_plan_event_guard BEFORE UPDATE OR DELETE ON dice_project_execution.plan_events
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT ON dice_project_execution.plan_nodes,dice_project_execution.plan_dependencies,dice_project_execution.plan_events TO dice_runtime;
GRANT INSERT ON dice_project_execution.plan_nodes,dice_project_execution.plan_dependencies,dice_project_execution.plan_events TO dice_runtime;
GRANT UPDATE(parent_id,name,state,forecast_start,forecast_finish,revision,updated_by,updated_at) ON dice_project_execution.plan_nodes TO dice_runtime;
GRANT DELETE ON dice_project_execution.plan_dependencies TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_project_execution TO dice_runtime;
COMMIT;
