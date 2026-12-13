# Generate the exact additive v0.2.0 migration. No DB connection or execution.
from pathlib import Path
import re, hashlib, sys
base=Path(__file__).resolve().parent/'postgres'
files=['calendar-view-options-v2','calendar-attendee-lifecycle-v2','calendar-event-references-v1','calendar-series-splits-v1','calendar-booking-offers-v1','calendar-checkin-challenges-v1','mail-auto-share-scope-v2','mail-draft-review-v2','mail-draft-format-uploads-v1','project-work-assessment-claims-v2','project-obligation-reviews-v1','project-obligation-task-handoffs-v1']+[f'project-execution-schema-v{i}' for i in range(1,9)]
# No documents, experimental meeting links, test grants or provider credentials.
parts=['BEGIN;','SET LOCAL lock_timeout = \'3s\';','SET LOCAL statement_timeout = \'30s\';',"DO $$ BEGIN IF current_database() NOT IN ('dice','dice_v020_preflight') OR to_regclass('dice_tasks.projects') IS NULL OR to_regclass('dice_calendar.view_preferences') IS NULL OR to_regclass('dice_mail.mailboxes') IS NULL OR to_regclass('dice_project_decision.runs') IS NULL OR to_regnamespace('dice_project_execution') IS NOT NULL OR NOT pg_has_role('dice_runtime','dice_calendar_runtime','MEMBER') OR NOT pg_has_role('dice_runtime','dice_mail_runtime','MEMBER') THEN RAISE EXCEPTION 'Unexpected v0.2.0 baseline'; END IF; END $$;"]
for f in files:
 raw=(base/(f+'.sql')).read_bytes();t=re.sub(r'(?m)^\s*(?:BEGIN|COMMIT);\s*$','',raw.decode());parts+=['\\echo APPLY '+f+' '+hashlib.sha256(raw).hexdigest(),t]
parts+=['COMMIT;','\\echo MIGRATION_V020_ATOMIC_OK']
print('\n'.join(parts))
