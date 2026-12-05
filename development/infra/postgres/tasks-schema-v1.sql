-- Active single-company DICE Tasks candidate. Apply only to isolated PG test
-- databases until the release migration and restore gates are approved.
BEGIN;
CREATE SCHEMA dice_tasks;
REVOKE ALL ON SCHEMA dice_tasks FROM PUBLIC;
CREATE TABLE dice_tasks.schema_version (
 version integer PRIMARY KEY CHECK(version=1),
 applied_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
INSERT INTO dice_tasks.schema_version(version) VALUES(1);

-- Operational project directory, shared by future modules through explicit APIs.
-- No new user, workspace, ontology or duplicate legacy Task database.
CREATE TABLE dice_tasks.projects (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE CHECK(length(btrim(code)) BETWEEN 1 AND 80),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
 archived_at timestamptz, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE dice_tasks.project_members (
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 user_id text NOT NULL REFERENCES public.users(id),
 role text NOT NULL CHECK(role IN ('member','manager')),
 added_by text NOT NULL REFERENCES public.users(id),
 added_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,user_id)
);
CREATE INDEX task_project_members_by_user ON dice_tasks.project_members(user_id,project_id);
CREATE TABLE dice_tasks.categories (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), project_id uuid REFERENCES dice_tasks.projects(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 150),
 enabled boolean NOT NULL DEFAULT true,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE UNIQUE INDEX task_general_category_name ON dice_tasks.categories(lower(name)) WHERE project_id IS NULL;
CREATE UNIQUE INDEX task_project_category_name ON dice_tasks.categories(project_id,lower(name)) WHERE project_id IS NOT NULL;
INSERT INTO dice_tasks.categories(id,name) VALUES('00000000-0000-4000-8000-000000000001','General');

CREATE TABLE dice_tasks.items (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 category_id uuid NOT NULL REFERENCES dice_tasks.categories(id),
 owner_id text NOT NULL REFERENCES public.users(id),
 created_by text NOT NULL REFERENCES public.users(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 kind text NOT NULL CHECK(kind IN ('action','followup')),
 visibility text NOT NULL DEFAULT 'private' CHECK(visibility IN ('private','project')),
 counterparty text NOT NULL DEFAULT '' CHECK(length(counterparty)<=100),
 status text NOT NULL DEFAULT 'active' CHECK(status IN ('active','hold','done')),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
 planned_on date, due_at timestamptz NOT NULL, completed_at timestamptz, deleted_at timestamptz,
 delete_reason text, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((status='done')=(completed_at IS NOT NULL)),
 CHECK((deleted_at IS NULL)=(delete_reason IS NULL))
);
CREATE INDEX task_items_owner ON dice_tasks.items(owner_id,status,due_at) WHERE deleted_at IS NULL;
CREATE INDEX task_items_category ON dice_tasks.items(category_id,status,due_at) WHERE deleted_at IS NULL;
CREATE FUNCTION dice_tasks.check_category() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.visibility='project' AND NOT EXISTS(SELECT 1 FROM dice_tasks.categories WHERE id=NEW.category_id AND project_id IS NOT NULL) THEN
  RAISE EXCEPTION 'Project visibility needs a project' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_category_check BEFORE INSERT OR UPDATE OF category_id,visibility ON dice_tasks.items FOR EACH ROW EXECUTE FUNCTION dice_tasks.check_category();
CREATE FUNCTION dice_tasks.freeze_category_project() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN RAISE EXCEPTION 'Category scope immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER task_category_scope BEFORE UPDATE OF project_id ON dice_tasks.categories FOR EACH ROW EXECUTE FUNCTION dice_tasks.freeze_category_project();

-- Single accountable assignee for v1; requests and task completion are distinct.
CREATE TABLE dice_tasks.assignments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL UNIQUE REFERENCES dice_tasks.items(id),
 requester_id text NOT NULL REFERENCES public.users(id), assignee_id text NOT NULL REFERENCES public.users(id),
 state text NOT NULL CHECK(state IN ('pending','accepted','proposed','declined','cancelled')),
 previous_state text CHECK(previous_state IN ('pending','accepted')),
 requested_due timestamptz NOT NULL, committed_due timestamptz, proposed_due timestamptz, proposal_note text,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(requester_id<>assignee_id),
 CHECK((state='proposed')=(proposed_due IS NOT NULL AND proposal_note IS NOT NULL AND previous_state IS NOT NULL)),
 CHECK(state<>'accepted' OR committed_due IS NOT NULL)
);
CREATE INDEX task_assignment_requester ON dice_tasks.assignments(requester_id,item_id);
CREATE TABLE dice_tasks.deadline_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 assignment_id uuid REFERENCES dice_tasks.assignments(id),
 kind text NOT NULL CHECK(kind IN ('execution','check','requested','proposed','committed','rejected')),
 due_at timestamptz, actor_id text NOT NULL REFERENCES public.users(id),
 reason text, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='rejected')=(due_at IS NULL))
);
CREATE INDEX task_deadline_item ON dice_tasks.deadline_events(item_id,id);
CREATE TABLE dice_tasks.subtasks (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 position integer NOT NULL CHECK(position>0), done boolean NOT NULL DEFAULT false, deleted_at timestamptz,
 UNIQUE(item_id,position)
);
CREATE TABLE dice_tasks.comments (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 author_id text NOT NULL REFERENCES public.users(id), request_id uuid NOT NULL,
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 1500),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(author_id,request_id)
);
CREATE INDEX task_comments_item ON dice_tasks.comments(item_id,created_at,id);
CREATE TABLE dice_tasks.message_links (
 item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 room_id text NOT NULL, message_id text NOT NULL,
 edit_revision bigint,
 linked_by text NOT NULL REFERENCES public.users(id),
 linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(item_id,message_id), FOREIGN KEY(room_id,message_id) REFERENCES public.messages(room_id,id),
 FOREIGN KEY(message_id,edit_revision) REFERENCES public.message_edits(message_id,revision),
 CHECK(edit_revision IS NULL OR edit_revision>0)
);
-- These are local operational audit events, not domain-model assertions.
CREATE TABLE dice_tasks.events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 revision bigint NOT NULL CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id), kind text NOT NULL,
 details jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(details)='object'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(item_id,revision)
);
CREATE TABLE dice_tasks.command_receipts (
 actor_id text NOT NULL REFERENCES public.users(id), operation text NOT NULL, request_id uuid NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'), item_id uuid NOT NULL REFERENCES dice_tasks.items(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,operation,request_id)
);
CREATE TABLE dice_tasks.admin_events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 actor_id text NOT NULL REFERENCES public.users(id), kind text NOT NULL,
 target_id uuid NOT NULL, details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE FUNCTION dice_tasks.immutable_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only operational history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_deadlines BEFORE UPDATE OR DELETE ON dice_tasks.deadline_events FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
CREATE TRIGGER immutable_task_events BEFORE UPDATE OR DELETE ON dice_tasks.events FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
CREATE TRIGGER immutable_links BEFORE UPDATE OR DELETE ON dice_tasks.message_links FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
CREATE TRIGGER immutable_comments BEFORE UPDATE OR DELETE ON dice_tasks.comments FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
CREATE TRIGGER immutable_receipts BEFORE UPDATE OR DELETE ON dice_tasks.command_receipts FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
CREATE TRIGGER immutable_admin_events BEFORE UPDATE OR DELETE ON dice_tasks.admin_events FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_tasks FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_tasks FROM PUBLIC;
COMMIT;
