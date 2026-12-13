BEGIN;
LOCK TABLE dice_mail.drafts,dice_mail.draft_versions IN SHARE ROW EXCLUSIVE MODE;
-- Before this migration, every draft was constrained to its initial identity.
-- Snapshot every historical version without updating immutable draft_versions.
CREATE TABLE dice_mail.draft_version_senders(
 draft_id uuid NOT NULL, revision bigint NOT NULL, mailbox_id uuid NOT NULL,
 sender_identity_id uuid NOT NULL,
 PRIMARY KEY(draft_id,revision),
 FOREIGN KEY(draft_id,revision) REFERENCES dice_mail.draft_versions(draft_id,revision),
 FOREIGN KEY(mailbox_id,sender_identity_id) REFERENCES dice_mail.sender_identities(mailbox_id,id)
);
INSERT INTO dice_mail.draft_version_senders(draft_id,revision,mailbox_id,sender_identity_id)
 SELECT v.draft_id,v.revision,d.mailbox_id,d.sender_identity_id
 FROM dice_mail.draft_versions v JOIN dice_mail.drafts d ON d.id=v.draft_id;
CREATE TABLE dice_mail.draft_version_attachments(
 draft_id uuid NOT NULL, revision bigint NOT NULL, attachment_id uuid NOT NULL,
 source_message_id uuid NOT NULL, source_version bigint NOT NULL,
 PRIMARY KEY(draft_id,revision,attachment_id),
 FOREIGN KEY(draft_id,revision) REFERENCES dice_mail.draft_version_senders(draft_id,revision),
 FOREIGN KEY(attachment_id,source_message_id,source_version) REFERENCES dice_mail.attachments(id,message_id,source_version)
);
CREATE TRIGGER draft_sender_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_version_senders FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER draft_attachment_ref_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_version_attachments FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.draft_version_senders,dice_mail.draft_version_attachments FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.draft_version_senders,dice_mail.draft_version_attachments TO dice_mail_runtime;
COMMIT;
