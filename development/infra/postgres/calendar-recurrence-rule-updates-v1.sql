BEGIN;
CREATE TABLE dice_calendar.recurrence_rule_updates(version int PRIMARY KEY CHECK(version=1));
INSERT INTO dice_calendar.recurrence_rule_updates VALUES(1);
REVOKE ALL ON dice_calendar.recurrence_rule_updates FROM PUBLIC;
GRANT SELECT ON dice_calendar.recurrence_rule_updates TO dice_calendar_runtime;
GRANT UPDATE(rule,revision) ON dice_calendar.recurrence_series TO dice_calendar_runtime;
COMMIT;
