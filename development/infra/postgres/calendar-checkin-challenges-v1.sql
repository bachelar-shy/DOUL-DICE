BEGIN;
CREATE TABLE dice_calendar.resource_checkin_challenges(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid NOT NULL REFERENCES dice_calendar.resource_bookings(id),
 actor_id text NOT NULL REFERENCES public.users(id),
 booking_revision bigint NOT NULL CHECK(booking_revision>0),
 event_revision bigint NOT NULL CHECK(event_revision>0),
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 CHECK(expires_at>issued_at AND expires_at<=issued_at+interval '5 minutes'),
 CHECK(consumed_at IS NULL OR consumed_at>=issued_at)
);
REVOKE ALL ON dice_calendar.resource_checkin_challenges FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.resource_checkin_challenges TO dice_calendar_runtime;
GRANT UPDATE(consumed_at) ON dice_calendar.resource_checkin_challenges TO dice_calendar_runtime;
COMMIT;
