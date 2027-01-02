-- Additive, disabled-by-default internal synthetic mailbox delivery.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM dice_mail.schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'Mail schema v1 required';
 END IF;
END $$;
ALTER TABLE dice_mail.drafts ADD COLUMN internal_sent_at timestamptz;
CREATE TABLE dice_mail.internal_deliveries (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 draft_id uuid NOT NULL REFERENCES dice_mail.drafts(id),
 draft_revision bigint NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 sent_message_id uuid NOT NULL,
 recipient_count smallint NOT NULL CHECK(recipient_count BETWEEN 1 AND 10),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(draft_id), UNIQUE(actor_id,operation_id),
 FOREIGN KEY(draft_id,draft_revision) REFERENCES dice_mail.draft_versions(draft_id,revision),
 FOREIGN KEY(sent_message_id) REFERENCES dice_mail.messages(id)
);
REVOKE ALL ON dice_mail.internal_deliveries FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.internal_deliveries TO dice_mail_runtime;
COMMIT;
