-- Additive native Tasks candidate, not applied to production.
BEGIN;
ALTER TABLE dice_tasks.schema_version DROP CONSTRAINT schema_version_version_check;
ALTER TABLE dice_tasks.schema_version ADD CHECK(version IN (1,2,3));
INSERT INTO dice_tasks.schema_version(version) VALUES(3);
CREATE TABLE dice_tasks.recurrence_rules (
 id uuid PRIMARY KEY,
 owner_id text NOT NULL REFERENCES public.users(id),
 source_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 source_revision bigint NOT NULL CHECK(source_revision>0),
 category_id uuid NOT NULL REFERENCES dice_tasks.categories(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 kind text NOT NULL CHECK(kind IN ('action','followup')),
 counterparty text NOT NULL DEFAULT '' CHECK(length(counterparty)<=100),
 priority text NOT NULL CHECK(priority IN ('low','normal','high')),
 frequency text NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
 state text NOT NULL DEFAULT 'active' CHECK(state IN ('active','paused','stopped','complete')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX recurrence_rules_owner ON dice_tasks.recurrence_rules(owner_id,id);
CREATE TABLE dice_tasks.recurrence_slots (
 rule_id uuid NOT NULL REFERENCES dice_tasks.recurrence_rules(id),
 due_at timestamptz NOT NULL,
 item_id uuid UNIQUE REFERENCES dice_tasks.items(id),
 generated_at timestamptz,
 PRIMARY KEY(rule_id,due_at),
 CHECK((item_id IS NULL)=(generated_at IS NULL))
);
CREATE INDEX recurrence_pending_slots ON dice_tasks.recurrence_slots(due_at,rule_id) WHERE item_id IS NULL;
CREATE FUNCTION dice_tasks.freeze_recurrence_slot() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' OR OLD.item_id IS NOT NULL OR NEW.rule_id IS DISTINCT FROM OLD.rule_id OR NEW.due_at IS DISTINCT FROM OLD.due_at OR NEW.item_id IS NULL THEN
  RAISE EXCEPTION 'Recurrence slot is immutable after generation' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER recurrence_slot_once BEFORE UPDATE OR DELETE ON dice_tasks.recurrence_slots FOR EACH ROW EXECUTE FUNCTION dice_tasks.freeze_recurrence_slot();
-- Store the observed immutable version of an existing attachment, never copy bytes.
-- A hash is content identity, not proof that a drawing was approved.
CREATE TABLE dice_tasks.source_files (
 item_id uuid NOT NULL,
 message_id text NOT NULL,
 part integer NOT NULL CHECK(part BETWEEN 0 AND 4),
 sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
 size bigint NOT NULL CHECK(size>0),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 1024),
 mime text NOT NULL CHECK(length(mime) BETWEEN 1 AND 255),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(item_id,message_id,part),
 FOREIGN KEY(item_id,message_id) REFERENCES dice_tasks.message_links(item_id,message_id)
);
CREATE TRIGGER immutable_source_files BEFORE UPDATE OR DELETE ON dice_tasks.source_files FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_tasks FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_tasks FROM PUBLIC;
COMMIT;
