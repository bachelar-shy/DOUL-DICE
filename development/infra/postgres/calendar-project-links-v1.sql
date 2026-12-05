-- Additive project links: authoritative registry remains dice_tasks.projects.
-- Apply only after module v1, Tasks v4, and approved backup/grants.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM dice_calendar.schema_version WHERE version=1)
 OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4)
 THEN RAISE EXCEPTION 'Project link baseline missing'; END IF;
END $$;
CREATE TABLE dice_calendar.event_project_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id uuid NOT NULL,
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 source_revision bigint NOT NULL CHECK(source_revision>0),
 active boolean NOT NULL DEFAULT true,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),
 updated_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(event_id,project_id),
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE FUNCTION dice_calendar.guard_project_link_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Project link identity immutable' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.event_id,NEW.project_id,NEW.created_by,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.event_id,OLD.project_id,OLD.created_by,OLD.created_at)
 OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Project link identity/revision invalid' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER calendar_project_link_identity BEFORE UPDATE OR DELETE ON dice_calendar.event_project_links FOR EACH ROW EXECUTE FUNCTION dice_calendar.guard_project_link_identity();
REVOKE ALL ON FUNCTION dice_calendar.guard_project_link_identity() FROM PUBLIC;
CREATE INDEX calendar_project_link_active ON dice_calendar.event_project_links(project_id,event_id) WHERE active;
CREATE TABLE dice_calendar.project_link_events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 link_id uuid NOT NULL REFERENCES dice_calendar.event_project_links(id),
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 before_state jsonb CHECK(before_state IS NULL OR jsonb_typeof(before_state)='object'), after_state jsonb NOT NULL CHECK(jsonb_typeof(after_state)='object'),
 recorded_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(link_id,revision), UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER calendar_project_link_events_immutable BEFORE UPDATE OR DELETE ON dice_calendar.project_link_events FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE TABLE dice_calendar.project_link_schema_version(version int PRIMARY KEY CHECK(version=1));
INSERT INTO dice_calendar.project_link_schema_version VALUES(1);
REVOKE ALL ON dice_calendar.event_project_links,dice_calendar.project_link_events,dice_calendar.project_link_schema_version FROM PUBLIC;
COMMIT;
