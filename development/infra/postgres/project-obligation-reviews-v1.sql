BEGIN;
-- Private human review evidence, not another task or project master.
-- A revision refers to a span in the original source; no copied source text.
CREATE TABLE dice_project_decision.obligation_reviews(
 advisory_id uuid NOT NULL REFERENCES dice_project_decision.work_advisories(id),
 obligation_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 start_offset int NOT NULL CHECK(start_offset>=0 AND start_offset<20000),
 end_offset int NOT NULL CHECK(end_offset>start_offset AND end_offset<=20000 AND end_offset-start_offset<=1000),
 disposition text NOT NULL CHECK(disposition IN ('action','followup','existing_task','clarify','information','deferred')),
 span_hash text NOT NULL CHECK(span_hash ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(advisory_id,obligation_id,revision),
 UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER obligation_reviews_immutable BEFORE UPDATE OR DELETE ON dice_project_decision.obligation_reviews
 FOR EACH ROW EXECUTE FUNCTION dice_project_decision.immutable_evidence();
REVOKE ALL ON dice_project_decision.obligation_reviews FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_decision.obligation_reviews TO dice_runtime;
COMMIT;
