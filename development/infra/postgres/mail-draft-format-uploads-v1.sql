BEGIN;
CREATE TABLE dice_mail.draft_format_versions(
 draft_id uuid NOT NULL,revision bigint NOT NULL,
 ranges jsonb NOT NULL CHECK(jsonb_typeof(ranges)='array' AND jsonb_array_length(ranges)<=200),
 PRIMARY KEY(draft_id,revision),
 FOREIGN KEY(draft_id,revision) REFERENCES dice_mail.draft_versions(draft_id,revision)
);
-- Separate draft-owned encrypted objects. Not received messages; no fabricated
-- native source or new identity system. Every draft revision pins its own refs.
CREATE TABLE dice_mail.draft_uploads(
 id uuid PRIMARY KEY,draft_id uuid NOT NULL REFERENCES dice_mail.drafts(id),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 180),
 media_type text NOT NULL CHECK(media_type IN ('text/plain','application/octet-stream')),
 size_bytes int NOT NULL CHECK(size_bytes BETWEEN 1 AND 1048576),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 encryption_key_id text NOT NULL,encryption_nonce bytea NOT NULL CHECK(octet_length(encryption_nonce)=12),
 encryption_tag bytea NOT NULL CHECK(octet_length(encryption_tag)=16),encrypted_bytes bytea NOT NULL,
 engine_version text NOT NULL CHECK(length(engine_version) BETWEEN 1 AND 100),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(octet_length(encrypted_bytes)=size_bytes),UNIQUE(draft_id,id)
);
CREATE TABLE dice_mail.draft_version_uploads(
 draft_id uuid NOT NULL,revision bigint NOT NULL,upload_id uuid NOT NULL,
 PRIMARY KEY(draft_id,revision,upload_id),
 FOREIGN KEY(draft_id,revision) REFERENCES dice_mail.draft_versions(draft_id,revision),
 FOREIGN KEY(draft_id,upload_id) REFERENCES dice_mail.draft_uploads(draft_id,id)
);
CREATE TRIGGER draft_format_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_format_versions FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER draft_upload_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_uploads FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
CREATE TRIGGER draft_upload_refs_immutable BEFORE UPDATE OR DELETE ON dice_mail.draft_version_uploads FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.draft_format_versions,dice_mail.draft_uploads,dice_mail.draft_version_uploads FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.draft_format_versions,dice_mail.draft_uploads,dice_mail.draft_version_uploads TO dice_mail_runtime;
COMMIT;
