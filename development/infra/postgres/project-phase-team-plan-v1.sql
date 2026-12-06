-- A phase fee breakdown, not a second fee total or dated workforce record.
BEGIN;
CREATE TABLE dice_project_execution.phase_team_plan_versions(
 project_id uuid NOT NULL,phase_id uuid NOT NULL,revision bigint NOT NULL CHECK(revision>0),
 budget_kind text NOT NULL DEFAULT 'budget' CHECK(budget_kind='budget'),
 budget_revision bigint NOT NULL CHECK(budget_revision>0),
 copied_from_phase_id uuid,copied_from_revision bigint,copy_basis text CHECK(copy_basis IN ('minutes','basis_points')),
 rate_as_of date NOT NULL CHECK(rate_as_of BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 items jsonb NOT NULL CHECK(jsonb_typeof(items)='array' AND jsonb_array_length(items)<=201 AND octet_length(items::text)<=180000),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,phase_id,revision),UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id),
 FOREIGN KEY(project_id,budget_kind,phase_id,budget_revision) REFERENCES dice_project_execution.management_versions(project_id,kind,record_id,revision),
 FOREIGN KEY(project_id,copied_from_phase_id,copied_from_revision) REFERENCES dice_project_execution.phase_team_plan_versions(project_id,phase_id,revision),
 CHECK((copied_from_phase_id IS NULL AND copied_from_revision IS NULL AND copy_basis IS NULL) OR (copied_from_phase_id IS NOT NULL AND copied_from_phase_id<>phase_id AND copied_from_revision IS NOT NULL AND copied_from_revision>0 AND copy_basis IS NOT NULL))
);
CREATE TRIGGER immutable_phase_team_plan BEFORE UPDATE OR DELETE ON dice_project_execution.phase_team_plan_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.phase_team_plan_versions FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.phase_team_plan_versions TO dice_runtime;
COMMIT;
