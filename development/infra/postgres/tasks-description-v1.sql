-- Additive native Task description capability. Existing rows receive empty text.
BEGIN;
DO $$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_tasks.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4]
    OR to_regclass('dice_tasks.items') IS NULL
    OR to_regclass('dice_tasks.item_description_schema_version') IS NOT NULL THEN
  RAISE EXCEPTION 'Unexpected Task description baseline';
 END IF;
END $$;
ALTER TABLE dice_tasks.items ADD COLUMN description text NOT NULL DEFAULT '' CHECK(char_length(description)<=10000);
CREATE TABLE dice_tasks.item_description_schema_version(
 version integer PRIMARY KEY CHECK(version=1),
 applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO dice_tasks.item_description_schema_version(version) VALUES(1);
REVOKE ALL ON dice_tasks.item_description_schema_version FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime') THEN
  EXECUTE 'GRANT SELECT ON dice_tasks.item_description_schema_version TO dice_runtime';
 END IF;
END $$;
COMMIT;
