-- Advisory journal only; never an operational project master or association.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM public.dice_meta WHERE key='core_schema') IS DISTINCT FROM '18'
 OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4)
 THEN RAISE EXCEPTION 'Project decision baseline missing'; END IF;
END $$;
CREATE SCHEMA dice_project_decision;
REVOKE ALL ON SCHEMA dice_project_decision FROM PUBLIC;
CREATE TABLE dice_project_decision.schema_version(version int PRIMARY KEY CHECK(version=1));
INSERT INTO dice_project_decision.schema_version VALUES(1);
CREATE TABLE dice_project_decision.runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 actor_id text NOT NULL REFERENCES public.users(id), operation_id uuid NOT NULL,
 source_module text NOT NULL CHECK(source_module IN ('messenger','mail','calendar','meetings','tasks')),
 source_id text NOT NULL CHECK(length(source_id) BETWEEN 1 AND 200),
 source_revision bigint NOT NULL CHECK(source_revision>=0),
 source_hash text NOT NULL CHECK(source_hash ~ '^[0-9a-f]{64}$'),
 ruleset text NOT NULL, model_version text NOT NULL, state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','reviewed')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_decision.candidates (
 run_id uuid REFERENCES dice_project_decision.runs(id),
 project_id uuid REFERENCES dice_tasks.projects(id), project_revision bigint NOT NULL CHECK(project_revision>0),
 score integer NOT NULL CHECK(score BETWEEN 0 AND 100),
 evidence jsonb NOT NULL CHECK(jsonb_typeof(evidence)='array'),
 metadata_revision text, PRIMARY KEY(run_id,project_id)
);
CREATE TABLE dice_project_decision.reviews (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),run_id uuid NOT NULL REFERENCES dice_project_decision.runs(id),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,revision bigint NOT NULL CHECK(revision>1),
 outcome text NOT NULL CHECK(outcome IN ('selected','unassigned','deferred')),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id),UNIQUE(run_id,revision)
);
CREATE TABLE dice_project_decision.review_projects (
 review_id uuid REFERENCES dice_project_decision.reviews(id), project_id uuid REFERENCES dice_tasks.projects(id),
 project_revision bigint NOT NULL CHECK(project_revision>0),PRIMARY KEY(review_id,project_id)
);
CREATE FUNCTION dice_project_decision.immutable_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable project decision evidence' USING ERRCODE='23514'; END $$;
CREATE TRIGGER decision_candidate_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.candidates FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
CREATE TRIGGER decision_review_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.reviews FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
CREATE TRIGGER decision_selection_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.review_projects FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
CREATE FUNCTION dice_project_decision.freeze_run() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'immutable decision run' USING ERRCODE='23514'; END IF;
 IF (to_jsonb(NEW)-'state'-'revision') IS DISTINCT FROM (to_jsonb(OLD)-'state'-'revision') OR NEW.revision<>OLD.revision+1 OR NEW.state<>'reviewed' THEN
 RAISE EXCEPTION 'immutable decision provenance' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER decision_run_frozen BEFORE UPDATE OR DELETE ON dice_project_decision.runs FOR EACH ROW EXECUTE FUNCTION dice_project_decision.freeze_run();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_project_decision FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_project_decision FROM PUBLIC;
COMMIT;
