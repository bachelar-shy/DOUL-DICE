-- Run as the migration owner. Existing DICE schemas and roles are outside this migration.
BEGIN;
CREATE SCHEMA IF NOT EXISTS dice_leave;
REVOKE ALL ON SCHEMA dice_leave FROM PUBLIC;

CREATE TABLE IF NOT EXISTS dice_leave.tenant_state (
  tenant_id text PRIMARY KEY CHECK (tenant_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,79}$'),
  state jsonb NOT NULL CHECK (
    jsonb_typeof(state) = 'object' AND state @> '{"schemaVersion":1}'::jsonb
    AND COALESCE(jsonb_typeof(state -> 'employees') = 'object', false)
    AND COALESCE(jsonb_typeof(state -> 'schedules') = 'object', false)
    AND COALESCE(jsonb_typeof(state -> 'types') = 'object', false)
    AND COALESCE(jsonb_typeof(state -> 'grants') = 'array', false)
    AND COALESCE(jsonb_typeof(state -> 'requests') = 'array', false)
    AND COALESCE(jsonb_typeof(state -> 'transfers') = 'array', false)
    AND COALESCE(jsonb_typeof(state -> 'journal') = 'array', false)
    AND COALESCE(jsonb_typeof(state -> 'receipts') = 'array', false)
  ),
  revision bigint NOT NULL DEFAULT 0 CHECK (revision >= 0),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
REVOKE ALL ON TABLE dice_leave.tenant_state FROM PUBLIC;
COMMIT;
