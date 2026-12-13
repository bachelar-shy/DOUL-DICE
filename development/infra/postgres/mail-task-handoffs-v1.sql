-- Additive typed Mail -> Task provenance; apply only after Mail project links.
BEGIN;
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM dice_mail.project_link_schema_version WHERE version=1) OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4) THEN RAISE EXCEPTION 'Mail Task handoff prerequisites missing'; END IF;
END $$;
CREATE TABLE dice_mail.task_handoffs(
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),project_revision bigint NOT NULL CHECK(project_revision>0),
 link_id uuid NOT NULL REFERENCES dice_mail.message_project_links(id),relation_revision bigint NOT NULL CHECK(relation_revision>0),
 message_id uuid NOT NULL,source_version bigint NOT NULL,task_id uuid NOT NULL UNIQUE REFERENCES dice_tasks.items(id),
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,operation_id),FOREIGN KEY(message_id,source_version) REFERENCES dice_mail.message_versions(message_id,version)
);
CREATE TRIGGER mail_task_handoffs_immutable BEFORE UPDATE OR DELETE ON dice_mail.task_handoffs FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.task_handoffs FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.task_handoffs TO dice_runtime;
COMMIT;
