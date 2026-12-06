-- Grant to existing restricted DICE transaction role after approved migration.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Restricted runtime required'; END IF;
END $$;
GRANT USAGE ON SCHEMA dice_project_decision TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_project_decision TO dice_runtime;
GRANT INSERT ON dice_project_decision.runs,dice_project_decision.candidates,dice_project_decision.reviews,dice_project_decision.review_projects TO dice_runtime;
GRANT UPDATE(state,revision) ON dice_project_decision.runs TO dice_runtime;
COMMIT;
