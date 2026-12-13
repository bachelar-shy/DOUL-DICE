-- Atomic first-use template receipt, independent of the versioned execution domain.
BEGIN;
DO $$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7,8] THEN RAISE EXCEPTION 'Execution setup requires v8'; END IF;
END $$;
CREATE TABLE dice_project_execution.setup_receipts (
 project_id uuid PRIMARY KEY REFERENCES dice_tasks.projects(id),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 template_key text NOT NULL,
 template_version integer NOT NULL CHECK(template_version=1),
 result jsonb NOT NULL CHECK(jsonb_typeof(result)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER execution_setup_receipt_immutable BEFORE UPDATE OR DELETE ON dice_project_execution.setup_receipts
 FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.setup_receipts FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.setup_receipts TO dice_runtime;
COMMIT;
