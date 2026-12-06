BEGIN;
-- Immutable boundary/lineage. Prior occurrence history remains in its source series.
CREATE TABLE dice_calendar.series_splits(
 original_event_id uuid PRIMARY KEY REFERENCES dice_calendar.recurrence_series(event_id),
 next_event_id uuid NOT NULL UNIQUE REFERENCES dice_calendar.recurrence_series(event_id),
 split_key date NOT NULL,
 source_event_revision bigint NOT NULL, source_series_revision bigint NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 before_rule jsonb NOT NULL,prior_rule jsonb NOT NULL,next_rule jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(original_event_id,source_event_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 UNIQUE(actor_id,operation_id), CHECK(original_event_id<>next_event_id)
);
CREATE TRIGGER series_split_immutable BEFORE UPDATE OR DELETE ON dice_calendar.series_splits FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON dice_calendar.series_splits FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.series_splits TO dice_calendar_runtime;
COMMIT;
