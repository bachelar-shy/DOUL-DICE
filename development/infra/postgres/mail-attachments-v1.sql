-- Only synthetic fixtures. Real provider objects require encrypted storage and approved scanning.
BEGIN;
ALTER TABLE dice_mail.shares ADD CONSTRAINT mail_share_source_unique UNIQUE(id,source_message_id,source_version);
CREATE TABLE dice_mail.attachments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), message_id uuid NOT NULL,source_version bigint NOT NULL,
 ordinal integer NOT NULL CHECK(ordinal BETWEEN 0 AND 9),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 180),
 media_type text NOT NULL CHECK(media_type IN ('text/plain','application/octet-stream')),
 size_bytes integer NOT NULL CHECK(size_bytes BETWEEN 1 AND 1048576),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 fixture_bytes bytea NOT NULL CHECK(octet_length(fixture_bytes)=size_bytes),
 UNIQUE(message_id,source_version,ordinal),UNIQUE(id,message_id,source_version),
 FOREIGN KEY(message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version)
);
CREATE TABLE dice_mail.share_attachments(
 share_id uuid NOT NULL,attachment_id uuid NOT NULL,source_message_id uuid NOT NULL,source_version bigint NOT NULL,
 PRIMARY KEY(share_id,attachment_id),
 FOREIGN KEY(share_id,source_message_id,source_version) REFERENCES dice_mail.shares(id,source_message_id,source_version),
 FOREIGN KEY(attachment_id,source_message_id,source_version) REFERENCES dice_mail.attachments(id,message_id,source_version)
);
CREATE TRIGGER mail_attachment_immutable BEFORE UPDATE OR DELETE ON dice_mail.attachments FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER mail_share_attachment_immutable BEFORE UPDATE OR DELETE ON dice_mail.share_attachments FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.attachments,dice_mail.share_attachments FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.attachments,dice_mail.share_attachments TO dice_mail_runtime;
COMMIT;
