-- Requires project-phase-team-plan-v1. Apply project-intake-v1 before enabling.
-- Monthly revisions are internal review snapshots only. Never post to finance_reports.
BEGIN;
CREATE TABLE dice_project_execution.hourly_invoice_drafts(
 project_id uuid NOT NULL,phase_id uuid NOT NULL,
 period date NOT NULL CHECK(extract(day from period)=1),
 revision integer NOT NULL CHECK(revision>0),
 team_revision bigint NOT NULL CHECK(team_revision>0),
 snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object' AND octet_length(snapshot::text)<=2097152),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,phase_id,period,revision),UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,phase_id,team_revision) REFERENCES dice_project_execution.phase_team_plan_versions(project_id,phase_id,revision)
);
CREATE TRIGGER immutable_hourly_invoice_draft BEFORE UPDATE OR DELETE ON dice_project_execution.hourly_invoice_drafts FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.hourly_invoice_drafts FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.hourly_invoice_drafts TO dice_runtime;
COMMIT;
