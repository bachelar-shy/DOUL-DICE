BEGIN;
-- Typed reference only. Actual mail content is never copied to core message storage.
CREATE TABLE dice_mail.chat_card_refs(
 chat_message_id text PRIMARY KEY,room_id text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('mail_share','mail_assistant')),source_ref uuid NOT NULL,
 UNIQUE(kind,source_ref),
 FOREIGN KEY(room_id,chat_message_id) REFERENCES public.messages(room_id,id)
);
CREATE FUNCTION dice_mail.validate_chat_card() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.kind='mail_share' THEN
  IF NOT EXISTS(SELECT 1 FROM dice_mail.share_targets t WHERE t.id=NEW.source_ref AND t.room_id=NEW.room_id AND t.chat_message_id=NEW.chat_message_id) THEN RAISE EXCEPTION 'Unbound mail share card' USING ERRCODE='23514'; END IF;
 ELSE
  IF NOT EXISTS(SELECT 1 FROM dice_mail.bot_notifications n WHERE n.id=NEW.source_ref AND n.room_id=NEW.room_id AND n.chat_message_id=NEW.chat_message_id AND n.state='posted') THEN RAISE EXCEPTION 'Unbound mail assistant card' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE CONSTRAINT TRIGGER mail_chat_card_bound AFTER INSERT ON dice_mail.chat_card_refs DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION dice_mail.validate_chat_card();
CREATE TRIGGER mail_chat_card_immutable BEFORE UPDATE OR DELETE ON dice_mail.chat_card_refs FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.chat_card_refs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.chat_card_refs TO dice_mail_runtime;
-- Core publishing and lock permissions intentionally NOT granted by this migration.
-- Approved deployment must configure a narrowly scoped common transactional publisher.
COMMIT;
