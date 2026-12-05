-- Independent optional DICE v19 migration. Existing behavior is preserved
-- until an authorized administrator changes this policy. Run in a transaction
-- on a candidate/backup first; do not apply to production automatically.
BEGIN;
CREATE TABLE IF NOT EXISTS dice_org_messenger_policy (
 singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK(singleton),
 revision INTEGER NOT NULL DEFAULT 0 CHECK(revision>=0 AND revision<2147483647),
 group_limit INTEGER NOT NULL DEFAULT 100 CHECK(group_limit BETWEEN 2 AND 100),
 edit_allowed BOOLEAN NOT NULL DEFAULT TRUE,
 edit_seconds INTEGER CHECK(edit_seconds BETWEEN 1 AND 31536000),
 recall_allowed BOOLEAN NOT NULL DEFAULT TRUE,
 recall_seconds INTEGER CHECK(recall_seconds BETWEEN 1 AND 31536000)
);
INSERT INTO dice_org_messenger_policy(singleton) VALUES(TRUE) ON CONFLICT(singleton) DO NOTHING;
COMMIT;
