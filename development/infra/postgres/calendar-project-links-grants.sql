BEGIN;
-- Read registry; source/registry locking uses the host's approved transaction role.
GRANT USAGE ON SCHEMA dice_tasks TO dice_calendar_runtime;
GRANT SELECT ON dice_tasks.projects,dice_tasks.project_members TO dice_calendar_runtime;
GRANT SELECT,INSERT ON dice_calendar.event_project_links,dice_calendar.project_link_events TO dice_calendar_runtime;
GRANT UPDATE (source_revision,active,revision,updated_by,updated_at) ON dice_calendar.event_project_links TO dice_calendar_runtime;
GRANT SELECT ON dice_calendar.project_link_schema_version TO dice_calendar_runtime;
GRANT USAGE ON SEQUENCE dice_calendar.project_link_events_seq_seq TO dice_calendar_runtime;

-- Integrated Project adapter runs in the existing common DICE transaction.
-- Requires the existing core/Tasks runtime grants (including FOR SHARE locks).
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Restricted common role required'; END IF;
END $$;
GRANT USAGE ON SCHEMA dice_calendar TO dice_runtime;
GRANT SELECT ON dice_calendar.calendars,dice_calendar.calendar_grants,dice_calendar.events,dice_calendar.attendees,dice_calendar.event_versions,dice_calendar.command_receipts,dice_calendar.event_project_links,dice_calendar.project_link_events,dice_calendar.project_link_schema_version TO dice_runtime;
-- PostgreSQL requires UPDATE privilege for SELECT FOR UPDATE; revision only.
GRANT UPDATE(revision) ON dice_calendar.calendars,dice_calendar.events TO dice_runtime;
GRANT INSERT ON dice_calendar.command_receipts,dice_calendar.event_project_links,dice_calendar.project_link_events TO dice_runtime;
GRANT UPDATE(source_revision,active,revision,updated_by,updated_at) ON dice_calendar.event_project_links TO dice_runtime;
GRANT USAGE ON SEQUENCE dice_calendar.project_link_events_seq_seq TO dice_runtime;
COMMIT;
