BEGIN;
-- Nullable for existing accounts: preserve beta.3 browser choices until
-- the user explicitly migrates them using the module settings panel.
ALTER TABLE dice_calendar.view_preferences ADD COLUMN display_options jsonb
 CHECK(display_options IS NULL OR jsonb_typeof(display_options)='object');
GRANT UPDATE(display_options) ON dice_calendar.view_preferences TO dice_calendar_runtime;
COMMIT;
