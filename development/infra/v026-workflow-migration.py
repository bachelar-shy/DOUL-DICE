"""Emit the v0.2.5 to v0.2.6-beta.1 migration, without connecting to a database."""
from pathlib import Path
base = Path(__file__).resolve().parent / "postgres"
print("""BEGIN;
SET LOCAL lock_timeout = '3s';
SET LOCAL statement_timeout = '45s';
DO $$ BEGIN
 IF current_database() NOT IN ('dice','dice_project_preflight')
 OR (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7,8]
 OR to_regclass('dice_project_execution.phase_fee_versions') IS NULL
 OR to_regclass('dice_project_execution.phase_team_plan_versions') IS NOT NULL
 OR to_regclass('dice_project_execution.project_intake_versions') IS NOT NULL
 OR to_regclass('dice_project_execution.phase_order_versions') IS NOT NULL
 OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='dice_project_execution.work_versions'::regclass AND attname IN ('activity','work_category') AND NOT attisdropped)
 OR EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid='dice_project_execution.work_records'::regclass AND attname='activity_slot' AND NOT attisdropped)
 THEN RAISE EXCEPTION 'Unexpected v0.2.5 workflow baseline'; END IF;
END $$;
""")
for name in ["project-phase-team-plan-v1.sql","project-intake-v1.sql","project-work-activity-v1.sql","project-execution-workflow-v1.sql"]:
    for line in (base/name).read_text().splitlines():
        if line.strip() not in ("BEGIN;", "COMMIT;"):
            print(line)
print("COMMIT;")
