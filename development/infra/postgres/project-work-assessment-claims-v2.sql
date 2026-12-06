BEGIN;
-- An assessment attempt is a command receipt, not a second usage/billing ledger.
-- The corresponding immutable work_advisory is the only completed result.
-- An uncompleted claim remains indeterminate; never automatically call again.
CREATE TABLE dice_project_decision.assessment_claims(
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 run_id uuid NOT NULL REFERENCES dice_project_decision.runs(id),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(actor_id,operation_id)
);
CREATE TRIGGER assessment_claim_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.assessment_claims
 FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
REVOKE ALL ON dice_project_decision.assessment_claims FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_decision.assessment_claims TO dice_runtime;
COMMIT;
