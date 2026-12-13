BEGIN;
-- Authenticated reference only. This table never grants event access.
CREATE TABLE dice_calendar.event_references(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), event_id uuid NOT NULL,
 created_by text NOT NULL REFERENCES public.users(id), source_revision bigint NOT NULL,
 occurrence_key date, series_revision bigint, exception_revision bigint,
 created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
 revoked_at timestamptz,
 FOREIGN KEY(event_id,source_revision) REFERENCES dice_calendar.event_versions(event_id,revision),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '7 days'),
 CHECK((occurrence_key IS NULL AND series_revision IS NULL AND exception_revision IS NULL) OR
 (occurrence_key IS NOT NULL AND series_revision IS NOT NULL AND exception_revision IS NOT NULL AND series_revision>0 AND exception_revision>=0))
);
CREATE INDEX event_reference_creator_idx ON dice_calendar.event_references(created_by,created_at);
REVOKE ALL ON dice_calendar.event_references FROM PUBLIC;
GRANT SELECT,INSERT ON dice_calendar.event_references TO dice_calendar_runtime;
GRANT UPDATE(revoked_at) ON dice_calendar.event_references TO dice_calendar_runtime;
COMMIT;
