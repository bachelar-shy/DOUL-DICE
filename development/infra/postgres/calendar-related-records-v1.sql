-- Typed event relations. No new project master, no copied message or meeting content.
BEGIN;
DO $$ BEGIN
 IF to_regclass('dice_calendar.event_project_links') IS NULL OR to_regclass('dice_projects.messenger_links') IS NULL OR to_regclass('public.dice_meetings') IS NULL THEN RAISE EXCEPTION 'Related record prerequisites missing'; END IF;
END $$;
CREATE TABLE dice_calendar.event_message_links(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL,project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 source_link_id uuid NOT NULL REFERENCES dice_projects.messenger_links(id),
 room_id text NOT NULL,message_id text NOT NULL,
 event_revision bigint NOT NULL,source_revision bigint NOT NULL CHECK(source_revision>=0),source_link_revision bigint NOT NULL CHECK(source_link_revision>0),
 revision bigint NOT NULL CHECK(revision>0),active boolean NOT NULL,actor_id text NOT NULL REFERENCES public.users(id),
 UNIQUE(event_id,project_id,source_link_id),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 FOREIGN KEY(room_id,message_id) REFERENCES public.messages(room_id,id)
);
CREATE TABLE dice_calendar.event_meeting_links(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL,project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 meeting_id uuid NOT NULL REFERENCES public.dice_meetings(id),
 event_revision bigint NOT NULL,source_revision bigint NOT NULL CHECK(source_revision>0),
 revision bigint NOT NULL CHECK(revision>0),active boolean NOT NULL,actor_id text NOT NULL REFERENCES public.users(id),
 UNIQUE(event_id,project_id,meeting_id),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE TABLE dice_calendar.event_message_link_history(
 link_id uuid NOT NULL REFERENCES dice_calendar.event_message_links(id),revision bigint NOT NULL,actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),snapshot jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(link_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_calendar.event_meeting_link_history(
 link_id uuid NOT NULL REFERENCES dice_calendar.event_meeting_links(id),revision bigint NOT NULL,actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),snapshot jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(link_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER cal_message_history_immutable BEFORE UPDATE OR DELETE ON dice_calendar.event_message_link_history FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE TRIGGER cal_meeting_history_immutable BEFORE UPDATE OR DELETE ON dice_calendar.event_meeting_link_history FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON dice_calendar.event_message_links,dice_calendar.event_meeting_links,dice_calendar.event_message_link_history,dice_calendar.event_meeting_link_history FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.event_message_links,dice_calendar.event_meeting_links,dice_calendar.event_message_link_history,dice_calendar.event_meeting_link_history TO dice_runtime;
GRANT UPDATE(event_revision,source_revision,source_link_revision,revision,active,actor_id) ON dice_calendar.event_message_links TO dice_runtime;
GRANT UPDATE(event_revision,source_revision,revision,active,actor_id) ON dice_calendar.event_meeting_links TO dice_runtime;
GRANT SELECT ON public.dice_meetings,public.dice_meeting_members TO dice_runtime;
COMMIT;
