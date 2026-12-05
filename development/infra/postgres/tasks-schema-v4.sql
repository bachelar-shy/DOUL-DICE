-- Candidate only: requester check is a distinct, private operational task.
BEGIN;
ALTER TABLE dice_tasks.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_tasks.schema_version ADD CHECK(version IN (1,2,3,4));
INSERT INTO dice_tasks.schema_version(version) VALUES(4);
CREATE TABLE dice_tasks.requester_checks (
 assignment_id uuid PRIMARY KEY REFERENCES dice_tasks.assignments(id),
 check_item_id uuid NOT NULL UNIQUE REFERENCES dice_tasks.items(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TRIGGER immutable_requester_check BEFORE UPDATE OR DELETE ON dice_tasks.requester_checks FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_tasks FROM PUBLIC;
COMMIT;
