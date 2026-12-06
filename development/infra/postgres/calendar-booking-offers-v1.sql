BEGIN;
-- Internal one-to-one booking offers: not public free/busy and not a grant
-- to the owner's calendar. Native event creation remains the sole booking write.
CREATE TABLE dice_calendar.booking_offers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),calendar_id uuid NOT NULL REFERENCES dice_calendar.calendars(id),
 owner_id text NOT NULL REFERENCES public.users(id),recipient_id text NOT NULL REFERENCES public.users(id),
 windows jsonb NOT NULL CHECK(jsonb_typeof(windows)='array'),duration_minutes int NOT NULL CHECK(duration_minutes BETWEEN 15 AND 120),
 valid_until date NOT NULL,active boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 CHECK(owner_id<>recipient_id),UNIQUE(calendar_id,recipient_id)
);
CREATE TABLE dice_calendar.booking_proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),offer_id uuid NOT NULL REFERENCES dice_calendar.booking_offers(id),offer_revision bigint NOT NULL,
 requester_id text NOT NULL REFERENCES public.users(id),starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','rejected','cancelled')),
 event_id uuid UNIQUE REFERENCES dice_calendar.events(id),revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT now(),CHECK(ends_at>starts_at),CHECK((state='accepted')=(event_id IS NOT NULL))
);
CREATE UNIQUE INDEX booking_proposal_pending ON dice_calendar.booking_proposals(offer_id,starts_at) WHERE state='pending';
REVOKE ALL ON dice_calendar.booking_offers,dice_calendar.booking_proposals FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.booking_offers,dice_calendar.booking_proposals TO dice_calendar_runtime;
GRANT UPDATE(windows,duration_minutes,valid_until,active,revision) ON dice_calendar.booking_offers TO dice_calendar_runtime;
GRANT UPDATE(state,event_id,revision) ON dice_calendar.booking_proposals TO dice_calendar_runtime;
COMMIT;
