-- Additive meeting pilot schema. Apply explicitly to an isolated schema-18 DB.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM dice_meta WHERE key='core_schema') IS DISTINCT FROM '18' THEN
  RAISE EXCEPTION 'DICE core schema 18 required';
 END IF;
END $$;
CREATE TABLE IF NOT EXISTS dice_meetings (
 id uuid PRIMARY KEY,
 room_id text NOT NULL REFERENCES rooms(id),
 host_id text NOT NULL REFERENCES users(id),
 creator_id text NOT NULL REFERENCES users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL,
 title text NOT NULL CHECK(length(title) BETWEEN 1 AND 100),
 kind text NOT NULL CHECK(kind IN ('call','meeting')),
 mode text NOT NULL CHECK(mode IN ('audio','video')),
 state text NOT NULL CHECK(state IN ('scheduled','ringing','active','ended','cancelled','declined','missed')),
 starts_at timestamptz,
 started_at timestamptz,
 ended_at timestamptz,
 ring_expires_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 version bigint NOT NULL DEFAULT 1,
 generation int NOT NULL DEFAULT 1 CHECK(generation>0),
 lobby boolean NOT NULL DEFAULT false,
 sharing text NOT NULL DEFAULT 'all' CHECK(sharing IN ('all','hosts')),
 share_owner_id text REFERENCES users(id),
 share_claimed_at timestamptz,
 recording_state text NOT NULL DEFAULT 'off' CHECK(recording_state IN ('off','consent','starting','recording','stopping','ready','failed')),
 recording_id uuid,
 egress_id text,
 UNIQUE(creator_id,operation_id)
);
CREATE INDEX IF NOT EXISTS dice_meetings_room_idx ON dice_meetings(room_id,created_at DESC);
CREATE TABLE IF NOT EXISTS dice_meeting_members (
 meeting_id uuid NOT NULL REFERENCES dice_meetings(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES users(id),
 membership_epoch text NOT NULL,
 media_id uuid NOT NULL UNIQUE,
 role text NOT NULL CHECK(role IN ('host','cohost','member')),
 state text NOT NULL CHECK(state IN ('invited','pending','admitted','left','declined','removed','denied','missed')),
 consent boolean NOT NULL DEFAULT false,
 accepted_at timestamptz,
 PRIMARY KEY(meeting_id,user_id)
);
CREATE INDEX IF NOT EXISTS dice_meeting_user_idx ON dice_meeting_members(user_id,meeting_id);
CREATE TABLE IF NOT EXISTS dice_meeting_events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 meeting_id uuid NOT NULL REFERENCES dice_meetings(id) ON DELETE CASCADE,
 actor_id text NOT NULL REFERENCES users(id),
 action text NOT NULL,
 target_id text,
 at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dice_meeting_attendance (
 meeting_id uuid NOT NULL REFERENCES dice_meetings(id) ON DELETE CASCADE,
 media_id uuid NOT NULL REFERENCES dice_meeting_members(media_id),
 participant_sid text NOT NULL,
 joined_at timestamptz NOT NULL,
 last_seen_at timestamptz NOT NULL,
 left_at timestamptz,
 PRIMARY KEY(meeting_id,participant_sid)
);
CREATE TABLE IF NOT EXISTS dice_meeting_retired_rooms (
 meeting_id uuid NOT NULL REFERENCES dice_meetings(id),
 room_name text PRIMARY KEY,
 created_at timestamptz NOT NULL DEFAULT now(),
 attempts int NOT NULL DEFAULT 0,
 closed_at timestamptz
);
CREATE TABLE IF NOT EXISTS dice_meeting_recordings (
 id uuid PRIMARY KEY,
 meeting_id uuid NOT NULL REFERENCES dice_meetings(id),
 requested_by text NOT NULL REFERENCES users(id),
 kind text NOT NULL CHECK(kind IN ('audio','video','detail')),
 state text NOT NULL CHECK(state IN ('consent','starting','recording','stopping','processing','ready','failed')),
 egress_id text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 bytes bigint,
 sha256 text,
 format text,
 duration_seconds double precision,
 error_code text,
 retry_count int NOT NULL DEFAULT 0,
 next_attempt_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS dice_meeting_recording_members (
 recording_id uuid NOT NULL REFERENCES dice_meeting_recordings(id),
 user_id text NOT NULL REFERENCES users(id),
 membership_epoch text NOT NULL,
 PRIMARY KEY(recording_id,user_id)
);
INSERT INTO dice_meta(key,value) VALUES ('meeting_schema','1') ON CONFLICT(key) DO NOTHING;
COMMIT;
