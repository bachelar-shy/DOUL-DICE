BEGIN;
ALTER TABLE dice_calendar.resources ADD COLUMN revision bigint NOT NULL DEFAULT 1 CHECK(revision>0);
ALTER TABLE dice_calendar.resources ADD COLUMN approval_required boolean NOT NULL DEFAULT false;
CREATE TABLE dice_calendar.resource_admin_history(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,resource_id uuid NOT NULL REFERENCES dice_calendar.resources(id),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,kind text NOT NULL,
 before_state jsonb,after_state jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_calendar.resource_checkins(
 booking_id uuid PRIMARY KEY REFERENCES dice_calendar.resource_bookings(id),actor_id text NOT NULL REFERENCES public.users(id),
 booking_revision bigint NOT NULL CHECK(booking_revision>0),checked_in_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER resource_admin_history_immutable BEFORE UPDATE OR DELETE ON dice_calendar.resource_admin_history FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE TRIGGER resource_checkin_immutable BEFORE UPDATE OR DELETE ON dice_calendar.resource_checkins FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON dice_calendar.resource_admin_history,dice_calendar.resource_checkins FROM PUBLIC;
-- Privileged catalog writes require a separately injected admin pool. The regular
-- Calendar runtime cannot create or administer catalog objects.
GRANT SELECT,INSERT ON dice_calendar.resource_checkins TO dice_calendar_runtime;
COMMIT;
