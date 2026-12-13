BEGIN;
CREATE TABLE dice_project_decision.task_handoffs(
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 advisory_id uuid NOT NULL REFERENCES dice_project_decision.work_advisories(id),
 task_id uuid NOT NULL UNIQUE REFERENCES dice_tasks.items(id),
 source_hash text NOT NULL CHECK(source_hash ~ '^[0-9a-f]{64}$'),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,operation_id)
);
CREATE TRIGGER task_handoff_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.task_handoffs FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
REVOKE ALL ON dice_project_decision.task_handoffs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_decision.task_handoffs TO dice_runtime;
COMMIT;
