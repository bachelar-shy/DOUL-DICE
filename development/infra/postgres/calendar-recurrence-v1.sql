-- Series/exception metadata owned by the original native event; no event clones.
BEGIN;
CREATE TABLE dice_calendar.recurrence_series(
 event_id uuid PRIMARY KEY REFERENCES dice_calendar.events(id),
 source_revision bigint NOT NULL,
 rule jsonb NOT NULL CHECK(jsonb_typeof(rule)='object'),
 anchor_time jsonb NOT NULL CHECK(jsonb_typeof(anchor_time)='object'),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE TABLE dice_calendar.recurrence_exceptions(
 event_id uuid NOT NULL REFERENCES dice_calendar.recurrence_series(event_id),
 occurrence_key date NOT NULL,
 state text NOT NULL CHECK(state IN ('cancelled','moved','original')),
 replacement_time jsonb,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(event_id,occurrence_key),
 CHECK((state='moved')=(replacement_time IS NOT NULL))
);
CREATE TABLE dice_calendar.recurrence_history(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 event_id uuid NOT NULL REFERENCES dice_calendar.recurrence_series(event_id),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL, kind text NOT NULL,
 before_state jsonb, after_state jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER recurrence_history_immutable BEFORE UPDATE OR DELETE ON dice_calendar.recurrence_history FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE FUNCTION dice_calendar.freeze_series_anchor() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM dice_calendar.recurrence_series WHERE event_id=OLD.id) AND
 (NEW.all_day,NEW.zone,NEW.starts_at,NEW.ends_at,NEW.start_date,NEW.end_date)
 IS DISTINCT FROM (OLD.all_day,OLD.zone,OLD.starts_at,OLD.ends_at,OLD.start_date,OLD.end_date)
 THEN RAISE EXCEPTION 'Recurring event time requires explicit series migration' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER recurring_anchor_immutable BEFORE UPDATE ON dice_calendar.events FOR EACH ROW EXECUTE FUNCTION dice_calendar.freeze_series_anchor();
REVOKE ALL ON dice_calendar.recurrence_series,dice_calendar.recurrence_exceptions,dice_calendar.recurrence_history FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.recurrence_series,dice_calendar.recurrence_exceptions,dice_calendar.recurrence_history TO dice_calendar_runtime;
GRANT UPDATE(state,replacement_time,revision) ON dice_calendar.recurrence_exceptions TO dice_calendar_runtime;
GRANT USAGE ON SEQUENCE dice_calendar.recurrence_history_seq_seq TO dice_calendar_runtime;
COMMIT;
