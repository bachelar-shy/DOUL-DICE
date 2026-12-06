BEGIN;
ALTER TABLE dice_calendar.resources ADD COLUMN auto_release_after_minutes int CHECK(auto_release_after_minutes BETWEEN 1 AND 120);
ALTER TABLE dice_calendar.resource_bookings ADD COLUMN occurrence_key date;
DROP INDEX dice_calendar.resource_event_active;
CREATE UNIQUE INDEX resource_event_active ON dice_calendar.resource_bookings(event_id,resource_id,COALESCE(occurrence_key,'-infinity'::date)) WHERE released_at IS NULL;
CREATE TABLE dice_calendar.resource_requests(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),resource_id uuid NOT NULL REFERENCES dice_calendar.resources(id),
 event_id uuid NOT NULL,source_revision bigint NOT NULL,resource_revision bigint NOT NULL,
 requester_id text NOT NULL REFERENCES public.users(id),starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL CHECK(ends_at>starts_at),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','approved','rejected','cancelled')),
 booking_id uuid UNIQUE REFERENCES dice_calendar.resource_bookings(id),reviewer_id text REFERENCES public.users(id),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 CHECK((state='approved')=(booking_id IS NOT NULL)),CHECK((state='pending')=(reviewer_id IS NULL))
);
CREATE UNIQUE INDEX resource_request_pending ON dice_calendar.resource_requests(event_id,resource_id) WHERE state='pending';
CREATE TABLE dice_calendar.occurrence_attendance(
 event_id uuid NOT NULL REFERENCES dice_calendar.recurrence_series(event_id),occurrence_key date NOT NULL,
 user_id text NOT NULL, included boolean NOT NULL DEFAULT true,
 response text CHECK(response IN ('yes','no','maybe')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(event_id,occurrence_key,user_id),
 FOREIGN KEY(event_id,user_id) REFERENCES dice_calendar.attendees(event_id,user_id)
);
CREATE TABLE dice_calendar.occurrence_reminders(
 event_id uuid NOT NULL REFERENCES dice_calendar.recurrence_series(event_id),occurrence_key date NOT NULL,user_id text NOT NULL REFERENCES public.users(id),
 event_revision bigint NOT NULL,series_revision bigint NOT NULL,exception_revision bigint NOT NULL,
 enabled boolean NOT NULL,minutes_before int NOT NULL CHECK(minutes_before BETWEEN 0 AND 10080),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),acknowledged boolean NOT NULL DEFAULT false,
 PRIMARY KEY(event_id,occurrence_key,user_id),
 FOREIGN KEY(event_id,event_revision) REFERENCES dice_calendar.event_versions(event_id,revision)
);
REVOKE ALL ON dice_calendar.resource_requests,dice_calendar.occurrence_attendance,dice_calendar.occurrence_reminders FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.resource_requests,dice_calendar.occurrence_attendance,dice_calendar.occurrence_reminders TO dice_calendar_runtime;
GRANT UPDATE(state,booking_id,reviewer_id,revision) ON dice_calendar.resource_requests TO dice_calendar_runtime;
GRANT UPDATE(included,response,revision) ON dice_calendar.occurrence_attendance TO dice_calendar_runtime;
GRANT UPDATE(event_revision,series_revision,exception_revision,enabled,minutes_before,revision,acknowledged) ON dice_calendar.occurrence_reminders TO dice_calendar_runtime;
COMMIT;
