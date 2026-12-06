BEGIN;
-- At most one task for a particular reviewed obligation, across revisions.
-- Use the existing native task handoff and its transaction, never a second task table.
CREATE TABLE dice_project_decision.obligation_task_handoffs(
 advisory_id uuid NOT NULL, obligation_id uuid NOT NULL,
 obligation_revision bigint NOT NULL,
 actor_id text NOT NULL, operation_id uuid NOT NULL,
 PRIMARY KEY(advisory_id,obligation_id),
 UNIQUE(actor_id,operation_id),
 FOREIGN KEY(advisory_id,obligation_id,obligation_revision) REFERENCES dice_project_decision.obligation_reviews(advisory_id,obligation_id,revision),
 FOREIGN KEY(actor_id,operation_id) REFERENCES dice_project_decision.task_handoffs(actor_id,operation_id)
);
CREATE TRIGGER obligation_task_handoff_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.obligation_task_handoffs
 FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
REVOKE ALL ON dice_project_decision.obligation_task_handoffs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_decision.obligation_task_handoffs TO dice_runtime;
COMMIT;
