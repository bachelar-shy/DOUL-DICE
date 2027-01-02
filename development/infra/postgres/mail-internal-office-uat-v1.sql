-- Additive, disabled-by-default internal synthetic mailbox delivery.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM dice_mail.schema_version WHERE version=1) THEN
  RAISE EXCEPTION 'Mail schema v1 required';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conrelid='dice_mail.drafts'::regclass AND conname='drafts_state_check' AND contype='c')
 OR EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema='dice_mail' AND table_name='drafts' AND column_name='internal_sent_at')
 OR to_regclass('dice_mail.internal_deliveries') IS NOT NULL
 OR to_regclass('dice_mail.internal_delivery_copies') IS NOT NULL
 OR to_regclass('dice_mail.internal_office_uat_provision_receipts') IS NOT NULL
 THEN RAISE EXCEPTION 'Expected unmodified Mail v1 baseline; refusing partial or repeated migration'; END IF;
END $$;
ALTER TABLE dice_mail.drafts ADD COLUMN internal_sent_at timestamptz;
ALTER TABLE dice_mail.drafts DROP CONSTRAINT drafts_state_check;
ALTER TABLE dice_mail.drafts ADD CONSTRAINT drafts_state_check CHECK(state IN ('editing','scheduled','queued','cancelled','sent'));
ALTER TABLE dice_mail.drafts ADD CONSTRAINT mail_internal_sent_state_check CHECK((state='sent')=(internal_sent_at IS NOT NULL));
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
CREATE TABLE dice_mail.internal_delivery_copies (
 delivery_id uuid NOT NULL REFERENCES dice_mail.internal_deliveries(id),
 mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 owner_id text NOT NULL REFERENCES public.users(id),
 message_id uuid NOT NULL,
 folder text NOT NULL CHECK(folder IN ('inbox','sent')),
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(delivery_id,message_id), UNIQUE(message_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id)
);
CREATE TABLE dice_mail.internal_office_uat_provision_receipts (
 profile text PRIMARY KEY CHECK(profile='office-simulation-v1'),
 account_count smallint NOT NULL CHECK(account_count=10),
 completed_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON dice_mail.internal_office_uat_provision_receipts FROM PUBLIC;
REVOKE ALL ON dice_mail.internal_deliveries FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.internal_deliveries TO dice_mail_runtime;
REVOKE ALL ON dice_mail.internal_delivery_copies FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.internal_delivery_copies TO dice_mail_runtime;
COMMIT;
