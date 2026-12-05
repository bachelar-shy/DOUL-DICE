-- Requires release-approved btree_gist extension, installed by DB administrator.
BEGIN;
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='btree_gist') THEN RAISE EXCEPTION 'btree_gist prerequisite missing'; END IF; END $$;
CREATE TABLE dice_calendar.resources(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 kind text NOT NULL CHECK(kind IN ('room','equipment')),capacity integer CHECK(capacity>0),active boolean NOT NULL DEFAULT true
);
CREATE TABLE dice_calendar.resource_grants(
 resource_id uuid REFERENCES dice_calendar.resources(id),user_id text REFERENCES public.users(id),
 revoked_at timestamptz,PRIMARY KEY(resource_id,user_id)
);
CREATE TABLE dice_calendar.resource_bookings(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),resource_id uuid NOT NULL REFERENCES dice_calendar.resources(id),
 event_id uuid NOT NULL,source_revision bigint NOT NULL,actor_id text NOT NULL REFERENCES public.users(id),
 starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 released_at timestamptz,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 EXCLUDE USING gist(resource_id WITH =,tstzrange(starts_at,ends_at,'[)') WITH &&) WHERE(released_at IS NULL)
);
CREATE UNIQUE INDEX resource_event_active ON dice_calendar.resource_bookings(event_id,resource_id) WHERE released_at IS NULL;
CREATE TABLE dice_calendar.resource_booking_history(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,booking_id uuid NOT NULL REFERENCES dice_calendar.resource_bookings(id),
 revision bigint NOT NULL,state text NOT NULL CHECK(state IN ('reserved','released')),
 recorded_at timestamptz NOT NULL DEFAULT now(),UNIQUE(booking_id,revision)
);
CREATE FUNCTION dice_calendar.audit_booking() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN INSERT INTO dice_calendar.resource_booking_history(booking_id,revision,state) VALUES(NEW.id,NEW.revision,CASE WHEN NEW.released_at IS NULL THEN 'reserved' ELSE 'released' END);RETURN NEW; END $$;
CREATE TRIGGER resource_booking_audit AFTER INSERT OR UPDATE ON dice_calendar.resource_bookings FOR EACH ROW EXECUTE FUNCTION dice_calendar.audit_booking();
CREATE TRIGGER resource_booking_history_immutable BEFORE UPDATE OR DELETE ON dice_calendar.resource_booking_history FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE FUNCTION dice_calendar.guard_booked_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM dice_calendar.resource_bookings WHERE event_id=OLD.id AND released_at IS NULL) THEN
  IF NEW.state='cancelled' THEN
   UPDATE dice_calendar.resource_bookings SET released_at=now(),revision=revision+1 WHERE event_id=OLD.id AND released_at IS NULL;
  ELSIF (NEW.starts_at,NEW.ends_at,NEW.all_day,NEW.zone,NEW.start_date,NEW.end_date)
       IS DISTINCT FROM (OLD.starts_at,OLD.ends_at,OLD.all_day,OLD.zone,OLD.start_date,OLD.end_date) THEN
   RAISE EXCEPTION 'Release active resource bookings before changing event time' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER booked_event_guard BEFORE UPDATE ON dice_calendar.events FOR EACH ROW EXECUTE FUNCTION dice_calendar.guard_booked_event();
CREATE TABLE dice_calendar.reminders(
 event_id uuid REFERENCES dice_calendar.events(id),user_id text REFERENCES public.users(id),
 minutes_before int NOT NULL CHECK(minutes_before BETWEEN 0 AND 10080),
 enabled boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(event_id,user_id)
);
CREATE TABLE dice_calendar.reminder_acknowledgements(
 event_id uuid NOT NULL,user_id text NOT NULL,event_revision bigint NOT NULL,reminder_revision bigint NOT NULL,
 acknowledged_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(event_id,user_id,event_revision,reminder_revision),
 FOREIGN KEY(event_id,user_id) REFERENCES dice_calendar.reminders(event_id,user_id),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
CREATE TRIGGER reminder_ack_immutable BEFORE UPDATE OR DELETE ON dice_calendar.reminder_acknowledgements FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON dice_calendar.resources,dice_calendar.resource_grants,dice_calendar.resource_bookings,dice_calendar.resource_booking_history,dice_calendar.reminders,dice_calendar.reminder_acknowledgements FROM PUBLIC;
GRANT SELECT ON dice_calendar.resources,dice_calendar.resource_grants,dice_calendar.resource_bookings,dice_calendar.resource_booking_history,dice_calendar.reminders,dice_calendar.reminder_acknowledgements TO dice_calendar_runtime;
GRANT INSERT ON dice_calendar.resource_bookings,dice_calendar.resource_booking_history,dice_calendar.reminders,dice_calendar.reminder_acknowledgements TO dice_calendar_runtime;
GRANT UPDATE(released_at,revision) ON dice_calendar.resource_bookings TO dice_calendar_runtime;
GRANT UPDATE(minutes_before,enabled,revision) ON dice_calendar.reminders TO dice_calendar_runtime;
GRANT USAGE ON SEQUENCE dice_calendar.resource_booking_history_seq_seq TO dice_calendar_runtime;
COMMIT;
