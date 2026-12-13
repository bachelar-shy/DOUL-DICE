BEGIN;
CREATE TABLE dice_calendar.view_preferences(
 user_id text PRIMARY KEY REFERENCES public.users(id),zone text NOT NULL,
 default_view text NOT NULL CHECK(default_view IN ('day','week','month','agenda')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE TABLE dice_calendar.organizer_transfers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),event_id uuid NOT NULL,source_revision bigint NOT NULL,
 from_user_id text NOT NULL REFERENCES public.users(id),to_user_id text NOT NULL REFERENCES public.users(id),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','accepted','cancelled')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 CHECK(from_user_id<>to_user_id)
);
CREATE UNIQUE INDEX one_pending_organizer_transfer ON dice_calendar.organizer_transfers(event_id) WHERE state='pending';
REVOKE ALL ON dice_calendar.view_preferences,dice_calendar.organizer_transfers FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.view_preferences,dice_calendar.organizer_transfers TO dice_calendar_runtime;
GRANT UPDATE(zone,default_view,revision) ON dice_calendar.view_preferences TO dice_calendar_runtime;
GRANT UPDATE(state,revision) ON dice_calendar.organizer_transfers TO dice_calendar_runtime;
COMMIT;
