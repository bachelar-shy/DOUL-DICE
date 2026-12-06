BEGIN;
CREATE TABLE dice_mail.auto_share_rules(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 actor_id text NOT NULL REFERENCES public.users(id),sender_address text NOT NULL,room_id text NOT NULL REFERENCES public.rooms(id),
 membership_epoch text NOT NULL CHECK(membership_epoch ~ '^[a-f0-9]{32}$'),
 enabled boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE TABLE dice_mail.auto_share_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mailbox_id uuid NOT NULL,message_id uuid NOT NULL,
 room_id text NOT NULL REFERENCES public.rooms(id),rule_id uuid NOT NULL REFERENCES dice_mail.auto_share_rules(id),
 rule_revision bigint NOT NULL CHECK(rule_revision>0),
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','posted','cancelled')),
 target_id uuid REFERENCES dice_mail.share_targets(id),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(mailbox_id,message_id,room_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id),
 CHECK((state='posted')=(target_id IS NOT NULL))
);
CREATE INDEX auto_share_job_pending ON dice_mail.auto_share_jobs(created_at,id) WHERE state='pending';
REVOKE ALL ON dice_mail.auto_share_rules,dice_mail.auto_share_jobs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.auto_share_rules,dice_mail.auto_share_jobs TO dice_mail_runtime;
GRANT UPDATE(enabled,revision) ON dice_mail.auto_share_rules TO dice_mail_runtime;
GRANT UPDATE(state,target_id) ON dice_mail.auto_share_jobs TO dice_mail_runtime;
COMMIT;
