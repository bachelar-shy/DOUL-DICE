-- Additive fixture-first Mail increment. No provider credentials or live mail.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM public.dice_meta WHERE key='core_schema') IS DISTINCT FROM '18'
 OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4) THEN RAISE EXCEPTION 'Mail requires core 18 and Tasks v4'; END IF;
END $$;
CREATE SCHEMA dice_mail;
REVOKE ALL ON SCHEMA dice_mail FROM PUBLIC;
CREATE TABLE dice_mail.schema_version(version int PRIMARY KEY CHECK(version=1),applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO dice_mail.schema_version(version) VALUES(1);
CREATE TABLE dice_mail.mailboxes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public.users(id),
 provider text NOT NULL CHECK(provider='fixture'), authority text NOT NULL, remote_mailbox_id text NOT NULL,
 address text NOT NULL, state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','paused','revoked')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), UNIQUE(provider,authority,remote_mailbox_id)
);
CREATE TABLE dice_mail.mailbox_grants (
 mailbox_id uuid REFERENCES dice_mail.mailboxes(id), user_id text REFERENCES public.users(id),
 can_read boolean NOT NULL,can_send boolean NOT NULL,can_share boolean NOT NULL,revoked_at timestamptz,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), PRIMARY KEY(mailbox_id,user_id), CHECK(NOT can_share OR can_read)
);
CREATE TABLE dice_mail.sender_identities (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 address text NOT NULL, verified boolean NOT NULL DEFAULT false, enabled boolean NOT NULL DEFAULT true, UNIQUE(mailbox_id,id)
);
CREATE UNIQUE INDEX mail_sender_idx ON dice_mail.sender_identities(mailbox_id,lower(address));
CREATE TABLE dice_mail.threads (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 remote_thread_id text NOT NULL, UNIQUE(mailbox_id,remote_thread_id), UNIQUE(mailbox_id,id)
);
CREATE TABLE dice_mail.messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 thread_id uuid NOT NULL, remote_message_id text NOT NULL, rfc_message_id text, source_hash text NOT NULL CHECK(source_hash ~ '^[0-9a-f]{64}$'),
 received_at timestamptz NOT NULL, folder text NOT NULL CHECK(folder IN ('inbox','sent','archive','trash','spam')),
 is_read boolean NOT NULL DEFAULT false, is_starred boolean NOT NULL DEFAULT false, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 UNIQUE(mailbox_id,remote_message_id), UNIQUE(mailbox_id,id),
 FOREIGN KEY(mailbox_id,thread_id) REFERENCES dice_mail.threads(mailbox_id,id)
);
CREATE INDEX mail_recent ON dice_mail.messages(mailbox_id,received_at DESC,id);
-- Synthetic plain text only. Real provider activation requires encrypted content storage.
CREATE TABLE dice_mail.message_versions (
 message_id uuid REFERENCES dice_mail.messages(id), version bigint CHECK(version>0),
 subject text NOT NULL, sender_address text NOT NULL, body_text text NOT NULL,
 captured_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(message_id,version)
);
CREATE TABLE dice_mail.recipients (
 message_id uuid,version bigint,ordinal int CHECK(ordinal>=0),kind text NOT NULL CHECK(kind IN ('to','cc','bcc')),
 address text NOT NULL,PRIMARY KEY(message_id,version,ordinal),FOREIGN KEY(message_id,version) REFERENCES dice_mail.message_versions(message_id,version)
);
CREATE TABLE dice_mail.drafts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 owner_id text NOT NULL REFERENCES public.users(id), sender_identity_id uuid NOT NULL,
 state text NOT NULL DEFAULT 'editing' CHECK(state IN ('editing','scheduled','queued','cancelled')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 FOREIGN KEY(mailbox_id,sender_identity_id) REFERENCES dice_mail.sender_identities(mailbox_id,id)
);
CREATE TABLE dice_mail.draft_versions (
 draft_id uuid REFERENCES dice_mail.drafts(id),revision bigint CHECK(revision>0),
 envelope jsonb NOT NULL CHECK(jsonb_typeof(envelope)='object'),body_text text NOT NULL,
 content_hash text NOT NULL CHECK(content_hash ~ '^[0-9a-f]{64}$'),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(draft_id,revision)
);
CREATE TABLE dice_mail.send_jobs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), draft_id uuid NOT NULL,draft_revision bigint NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 not_before timestamptz NOT NULL,state text NOT NULL CHECK(state IN ('queued','scheduled','cancelled')),
 created_at timestamptz NOT NULL DEFAULT now(),revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 UNIQUE(actor_id,operation_id),FOREIGN KEY(draft_id,draft_revision) REFERENCES dice_mail.draft_versions(draft_id,revision)
);
CREATE UNIQUE INDEX mail_single_active_send ON dice_mail.send_jobs(draft_id) WHERE state IN ('queued','scheduled');
CREATE TABLE dice_mail.shares (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), source_message_id uuid NOT NULL,source_version bigint NOT NULL,
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id),FOREIGN KEY(source_message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version)
);
CREATE TABLE dice_mail.share_targets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),share_id uuid NOT NULL REFERENCES dice_mail.shares(id),
 room_id text NOT NULL,chat_message_id text NOT NULL UNIQUE,revoked_at timestamptz,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 UNIQUE(share_id,room_id),FOREIGN KEY(room_id,chat_message_id) REFERENCES public.messages(room_id,id)
);
CREATE TABLE dice_mail.share_grants (
 target_id uuid REFERENCES dice_mail.share_targets(id),user_id text REFERENCES public.users(id),
 membership_epoch text NOT NULL CHECK(membership_epoch ~ '^[a-f0-9]{32}$'),revoked_at timestamptz,PRIMARY KEY(target_id,user_id)
);
CREATE TABLE dice_mail.bot_rooms (
 user_id text PRIMARY KEY REFERENCES public.users(id),room_id text UNIQUE NOT NULL REFERENCES public.rooms(id),
 bot_actor_id text NOT NULL REFERENCES public.users(id),CHECK(user_id<>bot_actor_id),UNIQUE(user_id,room_id)
);
CREATE TABLE dice_mail.bot_notifications (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mailbox_id uuid NOT NULL,message_id uuid NOT NULL,
 user_id text NOT NULL REFERENCES public.users(id),source_version bigint NOT NULL,
 state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','posted','cancelled')),
 room_id text,chat_message_id text UNIQUE,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(mailbox_id,message_id,user_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id),
 FOREIGN KEY(message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version),
 FOREIGN KEY(user_id,room_id) REFERENCES dice_mail.bot_rooms(user_id,room_id),
 FOREIGN KEY(room_id,chat_message_id) REFERENCES public.messages(room_id,id),
 CHECK((state='posted')=(room_id IS NOT NULL AND chat_message_id IS NOT NULL)),
 CHECK((room_id IS NULL)=(chat_message_id IS NULL))
);
CREATE TABLE dice_mail.notification_preferences (
 user_id text REFERENCES public.users(id),mailbox_id uuid REFERENCES dice_mail.mailboxes(id),
 new_mail_enabled boolean NOT NULL DEFAULT true,scope text NOT NULL DEFAULT 'inbox' CHECK(scope IN ('inbox','all')),
 banner boolean NOT NULL DEFAULT true,sound boolean NOT NULL DEFAULT true,show_preview boolean NOT NULL DEFAULT false,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),PRIMARY KEY(user_id,mailbox_id)
);
CREATE TABLE dice_mail.command_receipts (
 actor_id text REFERENCES public.users(id),operation_id uuid,fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 result jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(actor_id,operation_id)
);
CREATE TABLE dice_mail.activity (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,actor_id text REFERENCES public.users(id),mailbox_id uuid REFERENCES dice_mail.mailboxes(id),
 kind text NOT NULL,operation_id uuid,details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION dice_mail.immutable_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable mail history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER mail_version_immutable BEFORE UPDATE OR DELETE ON dice_mail.message_versions FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER mail_recipients_immutable BEFORE UPDATE OR DELETE ON dice_mail.recipients FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER mail_draft_version_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_versions FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER mail_activity_immutable BEFORE UPDATE OR DELETE ON dice_mail.activity FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER mail_receipts_immutable BEFORE UPDATE OR DELETE ON dice_mail.command_receipts FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_mail FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_mail FROM PUBLIC;
COMMIT;
