-- Immutable, private evidence journal; never an operational task or risk register.
BEGIN;
CREATE TABLE dice_project_decision.work_advisories(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),run_id uuid NOT NULL REFERENCES dice_project_decision.runs(id),
 decision_revision bigint NOT NULL CHECK(decision_revision>1),actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,project_id uuid REFERENCES dice_tasks.projects(id),project_revision bigint,
 source_hash text NOT NULL CHECK(source_hash ~ '^[0-9a-f]{64}$'),
 ruleset text NOT NULL,model_version text NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='object'),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id),CHECK((project_id IS NULL)=(project_revision IS NULL))
);
CREATE TABLE dice_project_decision.work_advisory_tasks(
 advisory_id uuid REFERENCES dice_project_decision.work_advisories(id),
 task_id uuid REFERENCES dice_tasks.items(id),task_revision bigint NOT NULL CHECK(task_revision>0),
 PRIMARY KEY(advisory_id,task_id)
);
CREATE TRIGGER work_advisory_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.work_advisories FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
CREATE TRIGGER work_advisory_task_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.work_advisory_tasks FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
REVOKE ALL ON dice_project_decision.work_advisories,dice_project_decision.work_advisory_tasks FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_decision.work_advisories,dice_project_decision.work_advisory_tasks TO dice_runtime;
COMMIT;
