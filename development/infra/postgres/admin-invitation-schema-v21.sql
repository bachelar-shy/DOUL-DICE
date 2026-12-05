-- Optional invite feature; approved invitations are single-use, expiring.
BEGIN;
CREATE TABLE IF NOT EXISTS dice_invitations (
 id TEXT PRIMARY KEY,account_id TEXT NOT NULL,name TEXT NOT NULL,
 department_id TEXT REFERENCES departments(id) ON DELETE SET NULL,job_title TEXT NOT NULL DEFAULT '',
 state TEXT NOT NULL CHECK(state IN ('pending','approved','rejected','revoked','consumed')),
 requested_by TEXT NOT NULL REFERENCES employee_profiles(user_id),
 approved_by TEXT REFERENCES employee_profiles(user_id),
 token_hash TEXT UNIQUE,expires_at TIMESTAMPTZ,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 consumed_at TIMESTAMPTZ,registration_status TEXT CHECK(registration_status IN ('ready','review_required')),
 CHECK ((state='approved' AND token_hash IS NOT NULL AND expires_at IS NOT NULL AND approved_by IS NOT NULL) OR
 (state<>'approved' AND token_hash IS NULL AND expires_at IS NULL)),
 CHECK ((state='consumed' AND consumed_at IS NOT NULL AND registration_status IS NOT NULL) OR
 (state<>'consumed' AND consumed_at IS NULL AND registration_status IS NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_active_invite_account ON dice_invitations(account_id) WHERE state IN ('pending','approved');
COMMIT;
