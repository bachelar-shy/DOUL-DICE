BEGIN;
CREATE TABLE dice_mail.custom_folders(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),user_id text NOT NULL REFERENCES public.users(id),
 parent_id uuid,name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100),position int NOT NULL CHECK(position BETWEEN 0 AND 100000),
 active boolean NOT NULL DEFAULT true,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 UNIQUE(id,mailbox_id,user_id),FOREIGN KEY(parent_id,mailbox_id,user_id) REFERENCES dice_mail.custom_folders(id,mailbox_id,user_id),
 CHECK(parent_id IS DISTINCT FROM id)
);
CREATE UNIQUE INDEX custom_folder_name ON dice_mail.custom_folders(mailbox_id,user_id,COALESCE(parent_id,'00000000-0000-0000-0000-000000000000'),lower(name)) WHERE active;
CREATE TABLE dice_mail.custom_folder_memberships(
 mailbox_id uuid NOT NULL,user_id text NOT NULL,message_id uuid NOT NULL,folder_id uuid,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),PRIMARY KEY(user_id,message_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id),
 FOREIGN KEY(folder_id,mailbox_id,user_id) REFERENCES dice_mail.custom_folders(id,mailbox_id,user_id)
);
CREATE TABLE dice_mail.smart_preferences(
 mailbox_id uuid NOT NULL REFERENCES dice_mail.mailboxes(id),user_id text NOT NULL REFERENCES public.users(id),
 enabled boolean NOT NULL DEFAULT false,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),PRIMARY KEY(mailbox_id,user_id)
);
CREATE TABLE dice_mail.smart_sender_rules(
 mailbox_id uuid NOT NULL,user_id text NOT NULL,sender_key text NOT NULL,bucket text NOT NULL CHECK(bucket IN ('priority','other')),
 explicit boolean NOT NULL DEFAULT false,revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(mailbox_id,user_id,sender_key),FOREIGN KEY(mailbox_id,user_id) REFERENCES dice_mail.smart_preferences(mailbox_id,user_id)
);
CREATE TABLE dice_mail.smart_classifications(
 mailbox_id uuid NOT NULL,user_id text NOT NULL,message_id uuid NOT NULL,bucket text NOT NULL CHECK(bucket IN ('priority','other')),
 basis text NOT NULL CHECK(basis IN ('default','history','sender_rule','manual')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),PRIMARY KEY(user_id,message_id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id),
 FOREIGN KEY(mailbox_id,user_id) REFERENCES dice_mail.smart_preferences(mailbox_id,user_id)
);
REVOKE ALL ON dice_mail.custom_folders,dice_mail.custom_folder_memberships,dice_mail.smart_preferences,dice_mail.smart_sender_rules,dice_mail.smart_classifications FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.custom_folders,dice_mail.custom_folder_memberships,dice_mail.smart_preferences,dice_mail.smart_sender_rules,dice_mail.smart_classifications TO dice_mail_runtime;
GRANT UPDATE(parent_id,name,position,active,revision) ON dice_mail.custom_folders TO dice_mail_runtime;
GRANT UPDATE(folder_id,revision) ON dice_mail.custom_folder_memberships TO dice_mail_runtime;
GRANT UPDATE(enabled,revision) ON dice_mail.smart_preferences TO dice_mail_runtime;
GRANT UPDATE(bucket,explicit,revision) ON dice_mail.smart_sender_rules TO dice_mail_runtime;
GRANT UPDATE(bucket,basis,revision) ON dice_mail.smart_classifications TO dice_mail_runtime;
COMMIT;
