"""Emit the verified additive Projects migration. Does not connect to a database."""
from pathlib import Path
base=Path(__file__).resolve().parent/"postgres"
print("BEGIN;\nSET LOCAL lock_timeout = '3s';\nSET LOCAL statement_timeout = '30s';\nDO $$ BEGIN IF current_database() NOT IN ('dice','dice_project_preflight') OR to_regclass('dice_projects.registration_requests') IS NOT NULL OR to_regclass('dice_project_execution.setup_receipts') IS NOT NULL OR (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7,8] THEN RAISE EXCEPTION 'Unexpected Projects baseline'; END IF; END $$;\n",end="")
for name in ["project-registration-requests-v1.sql","project-setup-receipts-v1.sql"]:
    for line in (base/name).read_text().splitlines():
        if line not in ("BEGIN;","COMMIT;"): print(line)
print("\nCOMMIT;")
