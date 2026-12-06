-- Provenance of replies/forwards; original mail stays in its owning mailbox.
BEGIN;
ALTER TABLE dice_mail.drafts ADD CONSTRAINT mail_draft_mailbox_id_unique UNIQUE(mailbox_id,id);
CREATE TABLE dice_mail.draft_sources(
 draft_id uuid PRIMARY KEY, mailbox_id uuid NOT NULL,
 message_id uuid NOT NULL, source_version bigint NOT NULL CHECK(source_version>0),
 kind text NOT NULL CHECK(kind IN ('reply','reply_all','forward')),
 created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(mailbox_id,draft_id) REFERENCES dice_mail.drafts(mailbox_id,id),
 FOREIGN KEY(mailbox_id,message_id) REFERENCES dice_mail.messages(mailbox_id,id),
 FOREIGN KEY(message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version)
);
CREATE TRIGGER mail_draft_source_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_sources FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.draft_sources FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.draft_sources TO dice_mail_runtime;
COMMIT;
