-- Add after project-work-activity-v1. Existing records remain unclassified.
BEGIN;
SET LOCAL lock_timeout = '3s';
ALTER TABLE dice_project_execution.work_versions
 ADD COLUMN activity_billable boolean,
 ADD COLUMN exclude_leave boolean,
 ADD CONSTRAINT work_activity_charge_scope CHECK (
   activity_billable IS NULL OR (activity IS NOT NULL AND work_category IS DISTINCT FROM 'overhead')
 ),
 ADD CONSTRAINT work_leave_scope CHECK (
   exclude_leave IS NULL OR (activity IS NOT NULL AND work_category IS NOT DISTINCT FROM 'overhead')
 );
COMMIT;
