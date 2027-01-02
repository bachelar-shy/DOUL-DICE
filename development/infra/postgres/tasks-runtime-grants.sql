-- Existing dedicated DICE runtime role. Never grant schema ownership or DDL.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Expected restricted DICE runtime role'; END IF;
 IF (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4] THEN RAISE EXCEPTION 'Unexpected Tasks schema'; END IF;
END $$;
REVOKE ALL ON SCHEMA dice_tasks FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA dice_tasks FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA dice_tasks FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_tasks FROM PUBLIC;
GRANT USAGE ON SCHEMA dice_tasks TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_tasks TO dice_runtime;
DO $$ BEGIN
 IF to_regclass('dice_tasks.item_description_schema_version') IS NOT NULL THEN
  EXECUTE 'GRANT SELECT ON dice_tasks.item_description_schema_version TO dice_runtime';
 END IF;
END $$;
GRANT INSERT ON dice_tasks.projects,dice_tasks.project_members,dice_tasks.categories,dice_tasks.items,dice_tasks.assignments,dice_tasks.deadline_events,dice_tasks.subtasks,dice_tasks.comments,dice_tasks.message_links,dice_tasks.events,dice_tasks.command_receipts,dice_tasks.admin_events,dice_tasks.delete_confirmations,dice_tasks.templates,dice_tasks.saved_filters,dice_tasks.favorites,dice_tasks.recurrence_rules,dice_tasks.recurrence_slots,dice_tasks.source_files,dice_tasks.requester_checks TO dice_runtime;
GRANT UPDATE ON dice_tasks.projects,dice_tasks.categories,dice_tasks.items,dice_tasks.assignments,dice_tasks.subtasks,dice_tasks.recurrence_rules,dice_tasks.recurrence_slots,dice_tasks.delete_confirmations,dice_tasks.templates,dice_tasks.saved_filters TO dice_runtime;
-- Required by SELECT FOR SHARE of project membership; no whole-row UPDATE.
GRANT UPDATE(role) ON dice_tasks.project_members TO dice_runtime;
GRANT DELETE ON dice_tasks.project_members,dice_tasks.delete_confirmations,dice_tasks.templates,dice_tasks.saved_filters,dice_tasks.favorites TO dice_runtime;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA dice_tasks TO dice_runtime;
COMMIT;
