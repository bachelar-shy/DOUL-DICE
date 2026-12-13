BEGIN;
-- Old rules cannot automatically disclose mail after this upgrade. They must
-- be explicitly disabled and recreated with current audience consent.
ALTER TABLE dice_mail.auto_share_rules ADD COLUMN audience_hash text
 CHECK(audience_hash IS NULL OR audience_hash ~ '^[a-f0-9]{64}$');
COMMIT;
