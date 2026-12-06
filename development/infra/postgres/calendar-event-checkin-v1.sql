BEGIN;
CREATE TABLE dice_calendar.event_checkins(
 event_id uuid NOT NULL REFERENCES dice_calendar.events(id), occurrence_key text NOT NULL CHECK(length(occurrence_key)<=10),
 user_id text NOT NULL REFERENCES public.users(id),event_revision bigint NOT NULL,series_revision bigint NOT NULL DEFAULT 0,exception_revision bigint NOT NULL DEFAULT 0,
 checked_in_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id,occurrence_key,user_id,event_revision,series_revision,exception_revision),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE TRIGGER event_checkins_immutable BEFORE UPDATE OR DELETE ON dice_calendar.event_checkins FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON dice_calendar.event_checkins FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.event_checkins TO dice_calendar_runtime;
COMMIT;
