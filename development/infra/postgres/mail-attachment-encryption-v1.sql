-- Additive fixture-only encrypted payload format. No legacy row rewrites.
BEGIN;
ALTER TABLE dice_mail.attachments ALTER COLUMN fixture_bytes DROP NOT NULL;
ALTER TABLE dice_mail.attachments ADD COLUMN encryption_key_id text,
 ADD COLUMN encryption_nonce bytea, ADD COLUMN encryption_tag bytea, ADD COLUMN encrypted_bytes bytea;
ALTER TABLE dice_mail.attachments ADD CONSTRAINT attachment_payload_format CHECK(
 (fixture_bytes IS NOT NULL AND encryption_key_id IS NULL AND encryption_nonce IS NULL AND encryption_tag IS NULL AND encrypted_bytes IS NULL)
 OR (fixture_bytes IS NULL AND encryption_key_id IS NOT NULL AND encryption_key_id ~ '^[A-Za-z0-9_.-]{1,80}$'
 AND encryption_nonce IS NOT NULL AND octet_length(encryption_nonce)=12
 AND encryption_tag IS NOT NULL AND octet_length(encryption_tag)=16
 AND encrypted_bytes IS NOT NULL AND octet_length(encrypted_bytes)=size_bytes));
CREATE FUNCTION dice_mail.require_encrypted_attachment() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.fixture_bytes IS NOT NULL OR NEW.encrypted_bytes IS NULL THEN
  RAISE EXCEPTION 'New attachments require encrypted payload' USING ERRCODE='23514';
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER attachment_encryption_required BEFORE INSERT ON dice_mail.attachments FOR EACH ROW EXECUTE FUNCTION dice_mail.require_encrypted_attachment();
COMMIT;
