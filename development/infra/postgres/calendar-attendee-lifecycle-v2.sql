BEGIN;
-- Keep historical attendance identities and revisions. Revocation is not deletion.
ALTER TABLE dice_calendar.attendees ADD COLUMN removed_at timestamptz;
CREATE INDEX active_attendees_by_user ON dice_calendar.attendees(user_id,event_id) WHERE removed_at IS NULL;
COMMIT;
