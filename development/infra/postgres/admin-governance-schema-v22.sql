-- Optional additive admin governance. Requires v19-v21.
BEGIN;
CREATE TABLE IF NOT EXISTS dice_admin_roles (
 id text PRIMARY KEY, name text NOT NULL, parent_id text REFERENCES dice_admin_roles(id),
 permissions text[] NOT NULL, scope_roots text[] NOT NULL,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 CHECK(cardinality(permissions)>0 AND cardinality(scope_roots)>0)
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_admin_roles_name_unique ON dice_admin_roles(lower(name));
CREATE TABLE IF NOT EXISTS dice_admin_role_members (
 role_id text NOT NULL REFERENCES dice_admin_roles(id) ON DELETE CASCADE,
 user_id text NOT NULL REFERENCES employee_profiles(user_id),
 PRIMARY KEY(role_id,user_id)
);
CREATE TABLE IF NOT EXISTS dice_governance (
 singleton boolean PRIMARY KEY CHECK(singleton),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 edit_name boolean NOT NULL DEFAULT true, edit_bio boolean NOT NULL DEFAULT true,
 edit_avatar boolean NOT NULL DEFAULT true, show_bio boolean NOT NULL DEFAULT true,
 show_job_title boolean NOT NULL DEFAULT true, show_avatar boolean NOT NULL DEFAULT true,
 moderator_recall boolean NOT NULL DEFAULT false,
 meeting_recording boolean NOT NULL DEFAULT true,
 attachments_allowed boolean NOT NULL DEFAULT true,
 attachment_download boolean NOT NULL DEFAULT true,
 max_attachment_bytes bigint NOT NULL DEFAULT 5242880 CHECK(max_attachment_bytes BETWEEN 1 AND 5242880),
 storage_limit_bytes bigint CHECK(storage_limit_bytes BETWEEN 1 AND 10995116277760),
 blocked_extensions text[] NOT NULL DEFAULT '{}',
 retention_days integer CHECK(retention_days BETWEEN 1 AND 3650),
 session_seconds integer NOT NULL DEFAULT 86400 CHECK(session_seconds BETWEEN 300 AND 86400)
);
INSERT INTO dice_governance(singleton) VALUES(TRUE) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS dice_room_message_rules (
 room_id text PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
 revision integer NOT NULL DEFAULT 1 CHECK(revision>0),
 edit_allowed boolean NOT NULL DEFAULT true,recall_allowed boolean NOT NULL DEFAULT true,
 moderator_recall boolean NOT NULL DEFAULT false,
 edit_seconds integer CHECK(edit_seconds BETWEEN 1 AND 31536000),
 recall_seconds integer CHECK(recall_seconds BETWEEN 1 AND 31536000)
);
CREATE TABLE IF NOT EXISTS dice_storage_accounting (
 singleton boolean PRIMARY KEY CHECK(singleton), used_bytes bigint NOT NULL CHECK(used_bytes>=0)
);
-- Migration runs with the writers quiesced; the table locks also prevent
-- an insertion between the initial accounting snapshot and trigger creation.
LOCK TABLE message_attachments,attachment_parts IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO dice_storage_accounting VALUES(TRUE,
 (SELECT COALESCE(sum(size),0) FROM message_attachments)+(SELECT COALESCE(sum(size),0) FROM attachment_parts))
 ON CONFLICT(singleton) DO NOTHING;
CREATE OR REPLACE FUNCTION dice_guard_attachment() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE p dice_governance%ROWTYPE; delta bigint; current_bytes bigint; suffix text;
BEGIN
 SELECT * INTO STRICT p FROM dice_governance WHERE singleton FOR SHARE;
 IF TG_OP='DELETE' THEN delta:=-OLD.size;
 ELSE
  delta:=NEW.size;
  IF TG_OP='UPDATE' THEN
   delta:=NEW.size-OLD.size;
   IF NEW.size=OLD.size AND NEW.filename=OLD.filename AND NEW.sha256=OLD.sha256 AND NEW.content=OLD.content THEN RETURN NEW; END IF;
  END IF;
  IF NOT p.attachments_allowed OR NEW.size>p.max_attachment_bytes THEN
   RAISE EXCEPTION USING ERRCODE='P2201',MESSAGE='Organization attachment policy denies this file';
  END IF;
  suffix:=lower(substring(NEW.filename from '\.([^.]+)$'));
  IF suffix=ANY(p.blocked_extensions) THEN RAISE EXCEPTION USING ERRCODE='P2201',MESSAGE='Organization attachment policy denies this file'; END IF;
 END IF;
 UPDATE dice_storage_accounting SET used_bytes=used_bytes+delta WHERE singleton RETURNING used_bytes INTO STRICT current_bytes;
 IF delta>0 AND p.storage_limit_bytes IS NOT NULL AND current_bytes>p.storage_limit_bytes THEN
  RAISE EXCEPTION USING ERRCODE='P2202',MESSAGE='Organization storage limit reached';
 END IF;
 IF TG_OP='DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS dice_attachment_guard ON message_attachments;
CREATE TRIGGER dice_attachment_guard AFTER INSERT OR UPDATE OR DELETE ON message_attachments FOR EACH ROW EXECUTE FUNCTION dice_guard_attachment();
DROP TRIGGER IF EXISTS dice_attachment_part_guard ON attachment_parts;
CREATE TRIGGER dice_attachment_part_guard AFTER INSERT OR UPDATE OR DELETE ON attachment_parts FOR EACH ROW EXECUTE FUNCTION dice_guard_attachment();
COMMIT;
