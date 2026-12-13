BEGIN;
-- Common core role gets only the typed reference kind/ID marker, not mail body.
GRANT USAGE ON SCHEMA dice_mail TO dice_runtime;
GRANT SELECT(chat_message_id,kind) ON dice_mail.chat_card_refs TO dice_runtime;
COMMIT;
