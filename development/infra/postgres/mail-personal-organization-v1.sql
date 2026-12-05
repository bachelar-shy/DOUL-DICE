BEGIN;
-- A mailbox-scoped personal catalog. It cannot change another user's mailbox state.
CREATE TABLE dice_mail.personal_entries(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),
 user_id text NOT NULL REFERENCES public.users(id),kind text NOT NULL CHECK(kind IN ('label','contact','signature','template','filter')),
 value jsonb NOT NULL CHECK(jsonb_typeof(value)='object'),active boolean NOT NULL DEFAULT true,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(id,mailbox_id,user_id)
);
CREATE INDEX mail_personal_entries_owner ON dice_mail.personal_entries(mailbox_id,user_id,kind) WHERE active;
CREATE TABLE dice_mail.personal_labels(
 mailbox_id uuid NOT NULL,user_id text NOT NULL,label_id uuid NOT NULL,message_id uuid NOT NULL,
 active boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(label_id,message_id),
 FOREIGN KEY(label_id,mailbox_id,user_id) REFERENCES dice_mail.personal_entries(id,mailbox_id,user_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id)
);
CREATE TABLE dice_mail.personal_history(
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id text NOT NULL REFERENCES public.users(id),
 entry_id uuid NOT NULL REFERENCES dice_mail.personal_entries(id), operation_id uuid NOT NULL,
 before_state jsonb,after_state jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER mail_personal_history_immutable BEFORE UPDATE OR DELETE ON dice_mail.personal_history FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.personal_entries,dice_mail.personal_labels,dice_mail.personal_history FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.personal_entries,dice_mail.personal_labels,dice_mail.personal_history TO dice_mail_runtime;
GRANT UPDATE(value,active,revision) ON dice_mail.personal_entries TO dice_mail_runtime;
GRANT UPDATE(active,revision) ON dice_mail.personal_labels TO dice_mail_runtime;
GRANT USAGE ON SEQUENCE dice_mail.personal_history_seq_seq TO dice_mail_runtime;
COMMIT;
