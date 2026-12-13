BEGIN;
CREATE TABLE dice_tasks.personal_order (
 owner_id text NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
 presentation text NOT NULL CHECK (presentation IN ('list','board')),
 revision integer NOT NULL CHECK (revision > 0),
 task_ids uuid[] NOT NULL CHECK (cardinality(task_ids) <= 800 AND array_position(task_ids,NULL) IS NULL),
 PRIMARY KEY (owner_id,presentation)
);
REVOKE ALL ON dice_tasks.personal_order FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dice_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON dice_tasks.personal_order TO dice_runtime;
 END IF;
END $$;
COMMIT;
