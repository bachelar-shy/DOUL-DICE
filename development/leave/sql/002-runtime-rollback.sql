-- Disable Leave routes and drain Leave transactions before revoking access.
-- Keep all Leave tables, grants/requests, decisions, and idempotency receipts.
BEGIN;
REVOKE SELECT ON dice_leave.tenant_state FROM dice_leave_runtime;
REVOKE UPDATE (state, revision, updated_at) ON dice_leave.tenant_state FROM dice_leave_runtime;
REVOKE USAGE ON SCHEMA dice_leave FROM dice_leave_runtime;
COMMIT;
