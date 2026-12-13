BEGIN;
DO $$ BEGIN
 IF to_regclass('dice_project_execution.work_versions') IS NULL
 OR to_regclass('dice_project_execution.project_intake_versions') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Activity prerequisites missing'; END IF;
END $$;
-- Nullable additions preserve historical semantics and old client requests.
ALTER TABLE dice_project_execution.work_versions
 ADD COLUMN activity text CHECK(activity IS NULL OR length(btrim(activity)) BETWEEN 1 AND 120),
 ADD COLUMN work_category text CHECK(work_category IS NULL OR work_category IN ('project','overhead'));
-- The existing immutable version trigger, daily input limit and approval policy remain.
COMMIT;
