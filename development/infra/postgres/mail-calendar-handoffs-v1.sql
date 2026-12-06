-- Apply only with approved Calendar/Tasks/Project links and common runtime grants.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM dice_mail.project_link_schema_version WHERE version=1)
 OR NOT EXISTS(SELECT 1 FROM dice_calendar.schema_version WHERE version=1)
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Mail Calendar handoff prerequisites missing'; END IF;
END $$;
CREATE TABLE dice_mail.calendar_handoffs(
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),project_revision bigint NOT NULL CHECK(project_revision>0),
 link_id uuid NOT NULL REFERENCES dice_mail.message_project_links(id),
 relation_revision bigint NOT NULL CHECK(relation_revision>0),
 message_id uuid NOT NULL,source_version bigint NOT NULL,
 event_id uuid NOT NULL UNIQUE,event_revision bigint NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,operation_id),
 FOREIGN KEY(message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE TRIGGER mail_calendar_handoffs_immutable BEFORE UPDATE OR DELETE ON dice_mail.calendar_handoffs FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.calendar_handoffs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.calendar_handoffs TO dice_runtime;
-- Restricted common transaction role must be explicitly approved to create
-- native private events via the reviewed in-process command. No event updates.
GRANT INSERT ON dice_calendar.events,dice_calendar.event_versions,dice_calendar.activity TO dice_runtime;
GRANT USAGE ON SEQUENCE dice_calendar.activity_seq_seq TO dice_runtime;
COMMIT;
