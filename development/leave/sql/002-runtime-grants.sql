-- This deployment-specific role is provisioned by the owner beforehand.
BEGIN;
GRANT USAGE ON SCHEMA dice_leave TO dice_leave_runtime;
GRANT SELECT, UPDATE (state, revision, updated_at) ON dice_leave.tenant_state TO dice_leave_runtime;
COMMIT;
