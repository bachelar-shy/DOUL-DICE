-- Apply after project-master-data-v1. Previous revisions have no allocations.
-- Immutable fee revisions hold their own details, no separate mutable totals.
ALTER TABLE dice_project_execution.project_fee_versions
 ADD COLUMN allocations jsonb NOT NULL DEFAULT '[]'::jsonb
 CHECK (jsonb_typeof(allocations)='array' AND jsonb_array_length(allocations)<=200);
