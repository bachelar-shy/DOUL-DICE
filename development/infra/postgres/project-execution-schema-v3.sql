-- K2 operational reference snapshots and native Task links. Additive fixture-first migration.
BEGIN;
DO $$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2]
 OR (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN
  RAISE EXCEPTION 'Execution v3 prerequisites missing';
 END IF;
END $$;
ALTER TABLE dice_project_execution.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_project_execution.schema_version ADD CHECK(version IN (1,2,3));
INSERT INTO dice_project_execution.schema_version(version) VALUES(3);
-- Operational reference only. No contractual acceptance, financial or source payload.
CREATE TABLE dice_project_execution.plan_baselines(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 version bigint NOT NULL CHECK(version>0),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 snapshot_hash text NOT NULL CHECK(snapshot_hash ~ '^[0-9a-f]{64}$'),
 confirmed_by text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 confirmed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(project_id,version), UNIQUE(confirmed_by,operation_id)
);
CREATE TRIGGER execution_baseline_immutable BEFORE UPDATE OR DELETE ON dice_project_execution.plan_baselines
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
CREATE TABLE dice_project_execution.node_task_links(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL,
 node_id uuid NOT NULL,
 task_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 node_revision bigint NOT NULL CHECK(node_revision>0),
 task_revision bigint NOT NULL CHECK(task_revision>0),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 active boolean NOT NULL,
 changed_by text NOT NULL REFERENCES public.users(id),
 changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,node_id) REFERENCES dice_project_execution.plan_nodes(project_id,id),
 UNIQUE(project_id,node_id,task_id), UNIQUE(project_id,id)
);
CREATE INDEX execution_task_link_page ON dice_project_execution.node_task_links(project_id,node_id,id) WHERE active;
CREATE TABLE dice_project_execution.node_task_link_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 project_id uuid NOT NULL, link_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 before_state jsonb, after_state jsonb NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(project_id,link_id) REFERENCES dice_project_execution.node_task_links(project_id,id),
 UNIQUE(project_id,link_id,revision), UNIQUE(actor_id,operation_id),
 CHECK(before_state IS NULL OR jsonb_typeof(before_state)='object'),
 CHECK(jsonb_typeof(after_state)='object'),
 CHECK((revision=1)=(before_state IS NULL))
);
CREATE FUNCTION dice_project_execution.guard_task_link() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Task link identity immutable' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.project_id,NEW.node_id,NEW.task_id) IS DISTINCT FROM (OLD.id,OLD.project_id,OLD.node_id,OLD.task_id) OR NEW.revision<>OLD.revision+1 THEN
  RAISE EXCEPTION 'Task link identity/revision invalid' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER execution_task_link_guard BEFORE UPDATE OR DELETE ON dice_project_execution.node_task_links
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.guard_task_link();
CREATE TRIGGER execution_task_link_event_guard BEFORE UPDATE OR DELETE ON dice_project_execution.node_task_link_events
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_execution FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_execution FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.plan_baselines,dice_project_execution.node_task_links,dice_project_execution.node_task_link_events TO dice_runtime;
GRANT UPDATE(node_revision,task_revision,revision,active,changed_by,changed_at) ON dice_project_execution.node_task_links TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_project_execution TO dice_runtime;
COMMIT;
