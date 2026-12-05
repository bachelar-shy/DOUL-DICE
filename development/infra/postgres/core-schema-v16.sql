-- Add the core-domain additions to the validated v15 compatibility schema.
-- Not a complete production migration. The caller runs this once before core API use.
BEGIN;
-- Refuse known-corrupt surviving bytes before recording a legacy inventory.
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM message_attachments WHERE size<=0 OR octet_length(content)<>size OR sha256<>encode(sha256(content),'hex'))
 OR EXISTS(SELECT 1 FROM attachment_parts WHERE size<=0 OR octet_length(content)<>size OR sha256<>encode(sha256(content),'hex') OR part NOT BETWEEN 1 AND 4)
 OR EXISTS(SELECT 1 FROM attachment_parts p WHERE NOT EXISTS(SELECT 1 FROM message_attachments a WHERE a.message_id=p.message_id) OR (SELECT count(*) FROM attachment_parts x WHERE x.message_id=p.message_id AND x.part BETWEEN 1 AND p.part)<>p.part)
 THEN RAISE EXCEPTION 'Legacy attachment inventory failed';END IF;
END $$;
-- The core repository appends events explicitly in the same transaction.
-- Remove only the two known event triggers from the earlier compatibility import.
DROP TRIGGER IF EXISTS dice_message_created ON messages;
DROP TRIGGER IF EXISTS dice_message_edited ON message_edits;
ALTER TABLE departments ADD CONSTRAINT departments_unique_parent_name UNIQUE NULLS NOT DISTINCT(name,parent_id);
ALTER TABLE messages ADD CONSTRAINT messages_room_id_unique UNIQUE(room_id,id);
ALTER TABLE messages ADD CONSTRAINT same_room_reply FOREIGN KEY(room_id,reply_to) REFERENCES messages(room_id,id);
CREATE TABLE member_epochs(room_id text NOT NULL,user_id text NOT NULL,epoch text NOT NULL CHECK(epoch ~ '^[a-f0-9]{32}$'),PRIMARY KEY(room_id,user_id),FOREIGN KEY(room_id,user_id) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
INSERT INTO member_epochs SELECT room_id,user_id,replace(gen_random_uuid()::text,'-','') FROM members;
CREATE FUNCTION dice_create_member_epoch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO member_epochs VALUES(NEW.room_id,NEW.user_id,replace(gen_random_uuid()::text,'-',''));
 RETURN NEW;
END $$;
CREATE TRIGGER dice_member_epoch AFTER INSERT ON members FOR EACH ROW EXECUTE FUNCTION dice_create_member_epoch();
CREATE TABLE attachment_inventory(message_id text PRIMARY KEY REFERENCES messages(id) ON DELETE CASCADE,expected_json jsonb NOT NULL CHECK(jsonb_typeof(expected_json)='array'),provenance text NOT NULL CHECK(provenance IN ('captured','legacy_observed')));
INSERT INTO attachment_inventory
SELECT m.id,COALESCE((SELECT jsonb_agg(jsonb_build_object('part',a.part,'filename',a.filename,'mime',a.mime,'size',a.size,'sha256',a.sha256) ORDER BY a.part)
 FROM (SELECT 0 AS part,filename,mime,size,sha256 FROM message_attachments WHERE message_id=m.id
 UNION ALL SELECT part,filename,mime,size,sha256 FROM attachment_parts WHERE message_id=m.id) a),'[]'::jsonb),'legacy_observed' FROM messages m;
CREATE TABLE dice_core_stream(user_id text PRIMARY KEY REFERENCES users(id),revision bigint NOT NULL CHECK(revision>=0));
-- A membership change wakes the removed account as well as remaining recipients.
CREATE FUNCTION dice_membership_signal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE rid text; affected text;
BEGIN
 IF TG_OP='DELETE' THEN rid:=OLD.room_id;affected:=OLD.user_id;ELSE rid:=NEW.room_id;affected:=NEW.user_id;END IF;
 INSERT INTO dice_core_stream(user_id,revision)
 SELECT user_id,1 FROM (SELECT user_id FROM members WHERE room_id=rid UNION SELECT affected) audience
 ORDER BY user_id COLLATE "C"
 ON CONFLICT(user_id) DO UPDATE SET revision=dice_core_stream.revision+1;
 IF TG_OP='DELETE' THEN RETURN OLD;END IF;RETURN NEW;
END $$;
CREATE TRIGGER dice_member_signal AFTER INSERT OR DELETE ON members FOR EACH ROW EXECUTE FUNCTION dice_membership_signal();

INSERT INTO dice_meta VALUES('core_epoch',gen_random_uuid()::text),('core_schema','16');
COMMIT;
