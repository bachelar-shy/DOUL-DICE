BEGIN;
-- Read registry; source/registry locking uses the host's approved transaction role.
GRANT USAGE ON SCHEMA dice_tasks TO dice_mail_runtime;
GRANT SELECT ON dice_tasks.projects,dice_tasks.project_members TO dice_mail_runtime;
GRANT SELECT,INSERT ON dice_mail.message_project_links,dice_mail.project_link_events TO dice_mail_runtime;
GRANT UPDATE (source_version,active,revision,updated_by,updated_at) ON dice_mail.message_project_links TO dice_mail_runtime;
GRANT SELECT ON dice_mail.project_link_schema_version TO dice_mail_runtime;
GRANT USAGE ON SEQUENCE dice_mail.project_link_events_seq_seq TO dice_mail_runtime;

-- Integrated Project adapter runs in the existing common DICE transaction.
-- Requires the existing core/Tasks runtime grants (including FOR SHARE locks).
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Restricted common role required'; END IF;
END $$;
GRANT USAGE ON SCHEMA dice_mail TO dice_runtime;
GRANT SELECT ON dice_mail.mailboxes,dice_mail.mailbox_grants,dice_mail.threads,dice_mail.messages,dice_mail.message_versions,dice_mail.command_receipts,dice_mail.message_project_links,dice_mail.project_link_events,dice_mail.project_link_schema_version TO dice_runtime;
-- PostgreSQL requires UPDATE privilege for SELECT FOR UPDATE; revision only.
GRANT UPDATE(revision) ON dice_mail.mailboxes,dice_mail.messages TO dice_runtime;
GRANT INSERT ON dice_mail.command_receipts,dice_mail.message_project_links,dice_mail.project_link_events TO dice_runtime;
GRANT UPDATE(source_version,active,revision,updated_by,updated_at) ON dice_mail.message_project_links TO dice_runtime;
GRANT USAGE ON SEQUENCE dice_mail.project_link_events_seq_seq TO dice_runtime;
COMMIT;
