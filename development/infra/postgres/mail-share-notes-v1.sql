-- Optional message accompanying a typed mail card. No note in core fallback.
BEGIN;
ALTER TABLE dice_mail.shares ADD COLUMN note text NOT NULL DEFAULT '' CHECK(length(note)<=2000);
CREATE TRIGGER mail_share_immutable BEFORE UPDATE OR DELETE ON dice_mail.shares FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
COMMIT;
