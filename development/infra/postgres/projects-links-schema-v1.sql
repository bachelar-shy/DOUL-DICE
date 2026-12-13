-- Additive project links only; authoritative registry remains dice_tasks.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM public.dice_meta WHERE key='core_schema') IS DISTINCT FROM '18'
 OR (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4] THEN
  RAISE EXCEPTION 'Projects links require core 18 and Tasks v4';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Restricted runtime required'; END IF;
END $$;
CREATE SCHEMA dice_projects;
REVOKE ALL ON SCHEMA dice_projects FROM PUBLIC;
CREATE TABLE dice_projects.schema_version(version int PRIMARY KEY CHECK(version=1),applied_at timestamptz NOT NULL DEFAULT clock_timestamp());
INSERT INTO dice_projects.schema_version(version) VALUES(1);
CREATE TABLE dice_projects.messenger_links(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 kind text NOT NULL CHECK(kind IN ('room','message')),room_id text NOT NULL REFERENCES public.rooms(id),
 message_id text,source_revision bigint CHECK(source_revision>=0),
 active boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),updated_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(room_id,message_id) REFERENCES public.messages(room_id,id),
 CHECK((kind='room' AND message_id IS NULL AND source_revision IS NULL) OR
 (kind='message' AND message_id IS NOT NULL AND source_revision IS NOT NULL))
);
CREATE UNIQUE INDEX project_room_link ON dice_projects.messenger_links(project_id,room_id) WHERE kind='room';
CREATE UNIQUE INDEX project_message_link ON dice_projects.messenger_links(project_id,room_id,message_id) WHERE kind='message';
CREATE INDEX project_link_page ON dice_projects.messenger_links(project_id,kind,id);
CREATE TABLE dice_projects.link_events(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,link_id uuid NOT NULL REFERENCES dice_projects.messenger_links(id),
 revision bigint NOT NULL CHECK(revision>0),actor_id text NOT NULL REFERENCES public.users(id),
 before_state jsonb,after_state jsonb NOT NULL,reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(link_id,revision),
 CHECK(before_state IS NULL OR jsonb_typeof(before_state)='object'),CHECK(jsonb_typeof(after_state)='object')
);
CREATE FUNCTION dice_projects.immutable_link_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only project link history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER project_link_events_immutable BEFORE UPDATE OR DELETE ON dice_projects.link_events FOR EACH ROW EXECUTE FUNCTION dice_projects.immutable_link_event();
CREATE FUNCTION dice_projects.guard_link_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Project link identity immutable' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.project_id,NEW.kind,NEW.room_id,NEW.message_id,NEW.created_by,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.project_id,OLD.kind,OLD.room_id,OLD.message_id,OLD.created_by,OLD.created_at)
 OR NEW.revision<>OLD.revision+1 THEN RAISE EXCEPTION 'Project link identity/revision invalid' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER project_link_identity BEFORE UPDATE OR DELETE ON dice_projects.messenger_links FOR EACH ROW EXECUTE FUNCTION dice_projects.guard_link_identity();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_projects FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_projects FROM PUBLIC;
GRANT USAGE ON SCHEMA dice_projects TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_projects TO dice_runtime;
GRANT INSERT ON dice_projects.messenger_links,dice_projects.link_events TO dice_runtime;
GRANT UPDATE(active,source_revision,revision,updated_by,updated_at) ON dice_projects.messenger_links TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_projects TO dice_runtime;
COMMIT;
