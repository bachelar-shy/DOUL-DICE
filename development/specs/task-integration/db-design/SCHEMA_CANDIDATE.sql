-- HISTORICAL EXPANSION STUDY: deferred; see CURRENT_SCOPE.md. Not the active migration.
-- DICE operational database candidate, not a production migration.
-- Baseline: PostgreSQL 17; existing public.users, rooms, messages, message_edits.
-- Never run on production before reviewed migration, authorization and rollback gates.
BEGIN;
CREATE SCHEMA dice_core;
CREATE SCHEMA dice_tasks;
CREATE SCHEMA dice_bridge;
REVOKE ALL ON SCHEMA dice_core,dice_tasks,dice_bridge FROM PUBLIC;

-- Workspaces are operational access boundaries, not yet a validated shared
-- enterprise ontology. Existing DICE accounts remain authoritative.
CREATE TABLE dice_core.workspaces (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code text NOT NULL UNIQUE CHECK(length(code) BETWEEN 1 AND 80),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 200),
 timezone text NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 archived_at timestamptz
);
CREATE TABLE dice_core.workspace_accounts (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 user_id text NOT NULL REFERENCES public.users(id),
 enabled boolean NOT NULL DEFAULT true,
 joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(workspace_id,user_id)
);
CREATE TABLE dice_core.projects (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 code text NOT NULL CHECK(length(code) BETWEEN 1 AND 100),
 name text NOT NULL CHECK(length(name) BETWEEN 1 AND 300),
 status text NOT NULL CHECK(status IN ('planned','active','on_hold','closed','archived')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,code)
);
CREATE TABLE dice_core.project_memberships (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workspace_id uuid NOT NULL, project_id uuid NOT NULL, user_id text NOT NULL,
 project_role text NOT NULL CHECK(project_role IN ('member','manager','reviewer','viewer')),
 valid_from timestamptz NOT NULL, valid_to timestamptz,
 granted_by text NOT NULL,
 FOREIGN KEY(workspace_id,project_id) REFERENCES dice_core.projects(workspace_id,id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,granted_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK(valid_to IS NULL OR valid_to>valid_from)
);
CREATE UNIQUE INDEX project_one_open_membership
 ON dice_core.project_memberships(workspace_id,project_id,user_id,project_role) WHERE valid_to IS NULL;
CREATE INDEX project_members_by_user ON dice_core.project_memberships(workspace_id,user_id,project_id,valid_from);
-- Explicit room scope registration, no automatic project membership or ACL inheritance.
CREATE TABLE dice_core.room_scopes (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 room_id text NOT NULL UNIQUE REFERENCES public.rooms(id),
 PRIMARY KEY(workspace_id,room_id)
);
CREATE TABLE dice_core.project_room_links (
 workspace_id uuid NOT NULL, project_id uuid NOT NULL, room_id text NOT NULL,
 linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,project_id,room_id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES dice_core.projects(workspace_id,id),
 FOREIGN KEY(workspace_id,room_id) REFERENCES dice_core.room_scopes(workspace_id,room_id)
);
-- Namespace + immutable provider subject. No names/emails as identifiers.
-- Provider owns credentials; never store refresh tokens/passwords here.
CREATE TABLE dice_core.external_subjects (
 issuer text NOT NULL, subject text NOT NULL, user_id text NOT NULL REFERENCES public.users(id),
 enabled boolean NOT NULL DEFAULT true, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(issuer,subject), UNIQUE(issuer,user_id),
 CHECK(length(issuer)>0 AND length(subject)>0)
);

CREATE FUNCTION dice_core.protect_subject_identity() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF (NEW.issuer,NEW.subject,NEW.user_id) IS DISTINCT FROM (OLD.issuer,OLD.subject,OLD.user_id) OR NEW.revision<>OLD.revision+1 THEN
  RAISE EXCEPTION 'Subject identity and account link cannot be reassigned' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER protect_subject_identity BEFORE UPDATE ON dice_core.external_subjects
 FOR EACH ROW EXECUTE FUNCTION dice_core.protect_subject_identity();

CREATE TABLE dice_core.module_releases (
 module_code text NOT NULL CHECK(module_code ~ '^[a-z][a-z0-9_]{1,39}$'),
 release_version text NOT NULL, schema_version integer NOT NULL CHECK(schema_version>0),
 api_version integer NOT NULL CHECK(api_version>0),
 source_commit text NOT NULL CHECK(length(source_commit)>0),
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(module_code,release_version)
);
CREATE TABLE dice_core.workspace_modules (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 module_code text NOT NULL, release_version text NOT NULL,
 enabled boolean NOT NULL DEFAULT false, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(workspace_id,module_code),
 FOREIGN KEY(module_code,release_version) REFERENCES dice_core.module_releases(module_code,release_version)
);

CREATE TABLE dice_tasks.categories (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 project_id uuid, name text NOT NULL CHECK(length(name) BETWEEN 1 AND 150),
 enabled boolean NOT NULL DEFAULT true, revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES dice_core.projects(workspace_id,id)
);
CREATE UNIQUE INDEX category_general_name ON dice_tasks.categories(workspace_id,lower(name)) WHERE project_id IS NULL;
CREATE UNIQUE INDEX category_project_name ON dice_tasks.categories(workspace_id,project_id,lower(name)) WHERE project_id IS NOT NULL;
CREATE TABLE dice_tasks.work_items (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 category_id uuid NOT NULL, project_id uuid,
 owner_id text NOT NULL, created_by text NOT NULL,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 description text NOT NULL DEFAULT '',
 kind text NOT NULL CHECK(kind IN ('action','followup')),
 visibility text NOT NULL CHECK(visibility IN ('private','project')),
 status text NOT NULL CHECK(status IN ('draft','open','in_progress','waiting','blocked','on_hold','done','cancelled')),
 priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high')),
 planned_on date, completed_at timestamptz, deleted_at timestamptz,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,category_id) REFERENCES dice_tasks.categories(workspace_id,id),
 FOREIGN KEY(workspace_id,project_id) REFERENCES dice_core.projects(workspace_id,id),
 FOREIGN KEY(workspace_id,owner_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,created_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK(visibility<>'project' OR project_id IS NOT NULL),
 CHECK((status='done')=(completed_at IS NOT NULL))
);
CREATE INDEX work_by_owner ON dice_tasks.work_items(workspace_id,owner_id,status,planned_on) WHERE deleted_at IS NULL;
CREATE INDEX work_by_project ON dice_tasks.work_items(workspace_id,project_id,status) WHERE deleted_at IS NULL AND visibility='project';
CREATE FUNCTION dice_tasks.check_category_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM dice_tasks.categories c WHERE c.workspace_id=NEW.workspace_id AND c.id=NEW.category_id AND c.project_id IS NOT DISTINCT FROM NEW.project_id) THEN
  RAISE EXCEPTION 'Category and project scope mismatch' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_category_scope BEFORE INSERT OR UPDATE OF workspace_id,category_id,project_id ON dice_tasks.work_items
 FOR EACH ROW EXECUTE FUNCTION dice_tasks.check_category_scope();
-- Prevent changing the meaning of an already referenced category.
CREATE FUNCTION dice_tasks.freeze_category_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.project_id IS DISTINCT FROM OLD.project_id AND EXISTS (SELECT 1 FROM dice_tasks.work_items t WHERE t.workspace_id=OLD.workspace_id AND t.category_id=OLD.id) THEN
  RAISE EXCEPTION 'Referenced category scope cannot change' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER freeze_category_scope BEFORE UPDATE OF project_id ON dice_tasks.categories
 FOR EACH ROW EXECUTE FUNCTION dice_tasks.freeze_category_scope();

-- Assignment is a distinct lifecycle, not a synonym for task completion.
CREATE TABLE dice_tasks.assignments (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), work_item_id uuid NOT NULL,
 requester_id text NOT NULL, assignee_id text NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','accepted','declined','cancelled','superseded')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 requested_at timestamptz NOT NULL DEFAULT clock_timestamp(), accepted_at timestamptz,
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,work_item_id,id),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,requester_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,assignee_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK(requester_id<>assignee_id),
 CHECK(state<>'accepted' OR accepted_at IS NOT NULL),
 CHECK(accepted_at IS NULL OR accepted_at>=requested_at)
);
CREATE UNIQUE INDEX one_current_accountable_assignment ON dice_tasks.assignments(workspace_id,work_item_id) WHERE state IN ('pending','accepted');
CREATE INDEX assignments_by_assignee ON dice_tasks.assignments(workspace_id,assignee_id,state);

-- Append-only deadlines distinguish the requested, proposed, committed and
-- follow-up check dates. The effective date is a projection, not a second truth.
CREATE TABLE dice_tasks.deadline_events (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), work_item_id uuid NOT NULL,
 assignment_id uuid, ordinal bigint NOT NULL CHECK(ordinal>0),
 kind text NOT NULL CHECK(kind IN ('requested','proposed','committed','proposal_rejected','check_set','execution_set','withdrawn')),
 deadline_at timestamptz, timezone text NOT NULL,
 actor_id text NOT NULL, reason text, based_on_id uuid,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,work_item_id,id), UNIQUE(workspace_id,work_item_id,ordinal),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,work_item_id,assignment_id) REFERENCES dice_tasks.assignments(workspace_id,work_item_id,id),
 FOREIGN KEY(workspace_id,work_item_id,based_on_id) REFERENCES dice_tasks.deadline_events(workspace_id,work_item_id,id),
 FOREIGN KEY(workspace_id,actor_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK((kind IN ('proposal_rejected','withdrawn'))=(deadline_at IS NULL)),
 CHECK(kind NOT IN ('requested','proposed','committed','proposal_rejected') OR assignment_id IS NOT NULL),
 CHECK(kind NOT IN ('committed','proposal_rejected','withdrawn') OR based_on_id IS NOT NULL),
 CHECK(based_on_id IS NULL OR based_on_id<>id)
);
CREATE INDEX deadline_work_item_order ON dice_tasks.deadline_events(workspace_id,work_item_id,ordinal DESC);
CREATE FUNCTION dice_tasks.check_deadline_basis() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior dice_tasks.deadline_events%ROWTYPE; request dice_tasks.assignments%ROWTYPE;
BEGIN
 IF NEW.based_on_id IS NOT NULL THEN
  SELECT * INTO prior FROM dice_tasks.deadline_events WHERE workspace_id=NEW.workspace_id AND work_item_id=NEW.work_item_id AND id=NEW.based_on_id;
  IF NOT FOUND OR prior.ordinal>=NEW.ordinal OR prior.assignment_id IS DISTINCT FROM NEW.assignment_id THEN
   RAISE EXCEPTION 'Invalid deadline basis' USING ERRCODE='23514';
  END IF;
  IF NEW.kind='committed' AND (prior.kind NOT IN ('requested','proposed') OR prior.deadline_at IS DISTINCT FROM NEW.deadline_at) THEN
   RAISE EXCEPTION 'Commitment must reference the agreed deadline' USING ERRCODE='23514';
  END IF;
  IF NEW.kind='proposal_rejected' AND prior.kind<>'proposed' THEN
   RAISE EXCEPTION 'Rejection requires a proposal' USING ERRCODE='23514';
  END IF;
 END IF;
 IF NEW.assignment_id IS NOT NULL AND NEW.kind IN ('requested','proposed','committed','proposal_rejected') THEN
  SELECT * INTO request FROM dice_tasks.assignments WHERE workspace_id=NEW.workspace_id AND id=NEW.assignment_id;
  IF NOT FOUND OR
   (NEW.kind='requested' AND NEW.actor_id<>request.requester_id) OR
   (NEW.kind='proposed' AND NEW.actor_id<>request.assignee_id) OR
   (NEW.kind='committed' AND prior.kind='requested' AND NEW.actor_id<>request.assignee_id) OR
   (NEW.kind='committed' AND prior.kind='proposed' AND NEW.actor_id<>request.requester_id) OR
   (NEW.kind='proposal_rejected' AND NEW.actor_id<>request.requester_id) THEN
   RAISE EXCEPTION 'Invalid deadline decision actor' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_deadline_basis BEFORE INSERT ON dice_tasks.deadline_events
 FOR EACH ROW EXECUTE FUNCTION dice_tasks.check_deadline_basis();

-- Explicit work-item relations: neither a dependency nor a follow-up implies
-- a verified domain fact or permission inheritance. Cycle and cancellation
-- policies must be tested in the serialized command service before release.
CREATE TABLE dice_tasks.work_item_links (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 from_item_id uuid NOT NULL, to_item_id uuid NOT NULL,
 relation text NOT NULL CHECK(relation IN ('followup_of','depends_on','parent_of','related_to')),
 linked_by text NOT NULL, linked_at timestamptz NOT NULL DEFAULT clock_timestamp(), ended_at timestamptz,
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,from_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,to_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,linked_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK(from_item_id<>to_item_id),CHECK(ended_at IS NULL OR ended_at>=linked_at)
);
CREATE UNIQUE INDEX one_active_task_link ON dice_tasks.work_item_links(workspace_id,from_item_id,to_item_id,relation) WHERE ended_at IS NULL;
CREATE TABLE dice_tasks.policy_versions (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 version integer NOT NULL CHECK(version>0),
 timezone text NOT NULL, workday_end time NOT NULL,
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),
 effective_from timestamptz NOT NULL,
 created_by text NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,version),
 FOREIGN KEY(workspace_id,created_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);
CREATE TABLE dice_tasks.preferences (
 workspace_id uuid NOT NULL, user_id text NOT NULL,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 definition_version integer NOT NULL CHECK(definition_version>0),
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),
 PRIMARY KEY(workspace_id,user_id),
 FOREIGN KEY(workspace_id,user_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);


CREATE TABLE dice_tasks.subtasks (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), work_item_id uuid NOT NULL,
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300),
 sort_key bigint NOT NULL, done_at timestamptz, done_by text,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), deleted_at timestamptz,
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,done_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK((done_at IS NULL)=(done_by IS NULL))
);
CREATE INDEX subtasks_order ON dice_tasks.subtasks(workspace_id,work_item_id,sort_key,id);
CREATE TABLE dice_tasks.comments (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), work_item_id uuid NOT NULL,
 author_id text NOT NULL, body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 1500),
 request_id uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,author_id,request_id),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,author_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);
CREATE INDEX task_comments_order ON dice_tasks.comments(workspace_id,work_item_id,created_at,id);
CREATE TABLE dice_tasks.events (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 workspace_id uuid NOT NULL, work_item_id uuid NOT NULL, aggregate_revision bigint NOT NULL CHECK(aggregate_revision>0),
 actor_id text NOT NULL, event_type text NOT NULL CHECK(length(event_type)>0),
 occurred_at timestamptz NOT NULL, recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reason text, payload jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(payload)='object'),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,actor_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);
CREATE INDEX task_events_by_revision ON dice_tasks.events(workspace_id,work_item_id,aggregate_revision,seq);

-- Pinned message revision. NULL edit_revision means the immutable original.
-- Source visibility is checked by the authorized service on create AND read;
-- this FK is not a grant to read message contents or a new retention entitlement.
CREATE TABLE dice_tasks.message_links (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), work_item_id uuid NOT NULL,
 room_id text NOT NULL, message_id text NOT NULL REFERENCES public.messages(id),
 edit_revision bigint, linked_by text NOT NULL,
 linked_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,work_item_id,id),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,room_id) REFERENCES dice_core.room_scopes(workspace_id,room_id),
 FOREIGN KEY(message_id,edit_revision) REFERENCES public.message_edits(message_id,revision),
 FOREIGN KEY(workspace_id,linked_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 CHECK(edit_revision IS NULL OR edit_revision>0)
);
CREATE UNIQUE INDEX unique_task_message_version ON dice_tasks.message_links(workspace_id,work_item_id,message_id,COALESCE(edit_revision,0));
CREATE FUNCTION dice_tasks.check_message_scope() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM public.messages m WHERE m.id=NEW.message_id AND m.room_id=NEW.room_id) THEN
  RAISE EXCEPTION 'Source room mismatch' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_message_scope BEFORE INSERT ON dice_tasks.message_links
 FOR EACH ROW EXECUTE FUNCTION dice_tasks.check_message_scope();

CREATE TABLE dice_tasks.templates (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), owner_id text NOT NULL, category_id uuid NOT NULL,
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100), title text NOT NULL,
 kind text NOT NULL CHECK(kind IN ('action','followup')), revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,owner_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,category_id) REFERENCES dice_tasks.categories(workspace_id,id)
);
CREATE TABLE dice_tasks.saved_filters (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), owner_id text NOT NULL,
 name text NOT NULL, definition_version integer NOT NULL CHECK(definition_version>0),
 definition jsonb NOT NULL CHECK(jsonb_typeof(definition)='object'),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,owner_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);
CREATE TABLE dice_tasks.recurrence_rules (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(), owner_id text NOT NULL, template_id uuid NOT NULL,
 timezone text NOT NULL, starts_local timestamp NOT NULL, ends_local timestamp,
 frequency text NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
 state text NOT NULL CHECK(state IN ('active','paused','stopped','completed')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0),
 PRIMARY KEY(workspace_id,id),
 FOREIGN KEY(workspace_id,owner_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,template_id) REFERENCES dice_tasks.templates(workspace_id,id),
 CHECK(ends_local IS NULL OR ends_local>=starts_local)
);
CREATE TABLE dice_tasks.recurrence_occurrences (
 workspace_id uuid NOT NULL, rule_id uuid NOT NULL, local_slot timestamp NOT NULL,
 rule_revision bigint NOT NULL CHECK(rule_revision>0), scheduled_at timestamptz NOT NULL,
 work_item_id uuid NOT NULL,
 PRIMARY KEY(workspace_id,rule_id,local_slot), UNIQUE(workspace_id,work_item_id),
 FOREIGN KEY(workspace_id,rule_id) REFERENCES dice_tasks.recurrence_rules(workspace_id,id),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id)
);

-- Cross-module reliability: only minimal typed envelope payloads, no message,
-- password, AI prompt, or private task content in a general event stream.
CREATE TABLE dice_core.command_receipts (
 workspace_id uuid NOT NULL, actor_id text NOT NULL, operation text NOT NULL, request_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'), result_ref uuid,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,actor_id,operation,request_id),
 FOREIGN KEY(workspace_id,actor_id) REFERENCES dice_core.workspace_accounts(workspace_id,user_id)
);
CREATE TABLE dice_core.outbox (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 producer text NOT NULL, event_type text NOT NULL, schema_version integer NOT NULL CHECK(schema_version>0),
 aggregate_type text NOT NULL, aggregate_id uuid NOT NULL, aggregate_revision bigint NOT NULL CHECK(aggregate_revision>0),
 correlation_id uuid NOT NULL, causation_id uuid,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 payload jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(payload)='object'),
 UNIQUE(workspace_id,producer,aggregate_type,aggregate_id,aggregate_revision,event_type)
);
CREATE TABLE dice_core.outbox_deliveries (
 event_id uuid NOT NULL REFERENCES dice_core.outbox(id), consumer text NOT NULL,
 state text NOT NULL CHECK(state IN ('pending','processing','delivered','dead_letter')),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts>=0),
 next_attempt_at timestamptz NOT NULL DEFAULT clock_timestamp(), delivered_at timestamptz,
 PRIMARY KEY(event_id,consumer), CHECK(state<>'delivered' OR delivered_at IS NOT NULL)
);
CREATE INDEX outbox_pending ON dice_core.outbox_deliveries(next_attempt_at) WHERE state='pending';

-- Semantic bridge, not a copy of the DOUL domain ontology.
-- Exact external identities plus versions. Namespace owner resolves objects/ACL.
CREATE TABLE dice_bridge.object_refs (
 workspace_id uuid NOT NULL REFERENCES dice_core.workspaces(id),
 id uuid NOT NULL DEFAULT gen_random_uuid(),
 namespace text NOT NULL, entity_type text NOT NULL, external_key text NOT NULL,
 version_key text NOT NULL, model_profile text NOT NULL,
 registered_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id),
 UNIQUE(workspace_id,id,entity_type),
 UNIQUE(workspace_id,namespace,entity_type,external_key,version_key,model_profile),
 CHECK(length(namespace)>0 AND length(entity_type)>0 AND length(external_key)>0 AND length(version_key)>0 AND length(model_profile)>0)
);
CREATE TABLE dice_bridge.work_item_mappings (
 workspace_id uuid NOT NULL, id uuid NOT NULL DEFAULT gen_random_uuid(),
 chain_id uuid NOT NULL, ordinal integer NOT NULL CHECK(ordinal>0), revises_id uuid,
 work_item_id uuid NOT NULL, target_ref_id uuid NOT NULL, target_type text NOT NULL,
 relation text NOT NULL, scope_key text NOT NULL CHECK(length(scope_key)>0),
 state text NOT NULL CHECK(state IN ('proposed','confirmed','rejected','retracted')),
 asserted_by text NOT NULL, reviewed_by text, authority_scope text,
 evidence_ref_id uuid, evidence_type text, message_link_id uuid,
 model_or_rule_version text NOT NULL,
 valid_from timestamptz NOT NULL, valid_to timestamptz,
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(workspace_id,id), UNIQUE(workspace_id,chain_id,ordinal),
 FOREIGN KEY(workspace_id,work_item_id) REFERENCES dice_tasks.work_items(workspace_id,id),
 FOREIGN KEY(workspace_id,target_ref_id,target_type) REFERENCES dice_bridge.object_refs(workspace_id,id,entity_type),
 FOREIGN KEY(workspace_id,evidence_ref_id,evidence_type) REFERENCES dice_bridge.object_refs(workspace_id,id,entity_type),
 FOREIGN KEY(workspace_id,work_item_id,message_link_id) REFERENCES dice_tasks.message_links(workspace_id,work_item_id,id),
 FOREIGN KEY(workspace_id,asserted_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,reviewed_by) REFERENCES dice_core.workspace_accounts(workspace_id,user_id),
 FOREIGN KEY(workspace_id,revises_id) REFERENCES dice_bridge.work_item_mappings(workspace_id,id),
 CHECK((ordinal=1)=(revises_id IS NULL)), CHECK(revises_id IS NULL OR revises_id<>id),
 CHECK(valid_to IS NULL OR valid_to>valid_from),
 CHECK((evidence_ref_id IS NULL)=(evidence_type IS NULL)),
 CHECK(evidence_type IS NULL OR evidence_type IN ('EvidenceUse','SourceSegment')),
 CHECK(state<>'confirmed' OR (reviewed_by IS NOT NULL AND length(btrim(COALESCE(authority_scope,'')))>0 AND (evidence_ref_id IS NOT NULL OR message_link_id IS NOT NULL))),
 CHECK((relation='implements_action' AND target_type='Action') OR
       (relation='related_requirement' AND target_type='Requirement') OR
       (relation='context_decision' AND target_type='Decision') OR
       (relation='result_candidate' AND target_type='ArtifactRevision') OR
       (relation='source_observation' AND target_type IN ('SourceArtifact','SourceSegment','OperationalObservation')))
);
CREATE UNIQUE INDEX one_mapping_successor ON dice_bridge.work_item_mappings(workspace_id,revises_id) WHERE revises_id IS NOT NULL;
CREATE INDEX mappings_by_task ON dice_bridge.work_item_mappings(workspace_id,work_item_id,chain_id,ordinal);
CREATE FUNCTION dice_bridge.check_mapping_revision() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE prior dice_bridge.work_item_mappings%ROWTYPE;
BEGIN
 IF NEW.revises_id IS NOT NULL THEN
  SELECT * INTO prior FROM dice_bridge.work_item_mappings WHERE workspace_id=NEW.workspace_id AND id=NEW.revises_id;
  IF NOT FOUND OR prior.chain_id<>NEW.chain_id OR prior.ordinal+1<>NEW.ordinal OR
    prior.work_item_id<>NEW.work_item_id OR prior.target_ref_id<>NEW.target_ref_id OR
    prior.relation<>NEW.relation OR prior.scope_key<>NEW.scope_key OR prior.recorded_at>=NEW.recorded_at THEN
   RAISE EXCEPTION 'Invalid mapping correction' USING ERRCODE='23514';
  END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER check_mapping_revision BEFORE INSERT ON dice_bridge.work_item_mappings
 FOR EACH ROW EXECUTE FUNCTION dice_bridge.check_mapping_revision();
-- As-of query: choose latest known applicable record before checking status/end.
-- This prevents an expired correction or a retraction resurrecting older links.
-- Conflicting independent chains remain visible; downstream ACL is mandatory.
CREATE FUNCTION dice_bridge.mappings_as_of(w uuid, at_time timestamptz, known_at timestamptz)
RETURNS SETOF dice_bridge.work_item_mappings LANGUAGE sql STABLE AS $$
 SELECT * FROM (
  SELECT DISTINCT ON (chain_id) * FROM dice_bridge.work_item_mappings
  WHERE workspace_id=w AND valid_from<=at_time AND recorded_at<=known_at
  ORDER BY chain_id,ordinal DESC
 ) s WHERE state='confirmed' AND (valid_to IS NULL OR at_time<valid_to)
$$;

-- Append-only evidence/history. Production owner and runtime privileges, legal
-- retention/export and erasure workflows still require separate release tests.
CREATE FUNCTION dice_core.reject_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 RAISE EXCEPTION 'History is append-only' USING ERRCODE='23514';
END $$;
CREATE TRIGGER release_immutable BEFORE UPDATE OR DELETE ON dice_core.module_releases FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER policy_immutable BEFORE UPDATE OR DELETE ON dice_tasks.policy_versions FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER deadline_immutable BEFORE UPDATE OR DELETE ON dice_tasks.deadline_events FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER event_immutable BEFORE UPDATE OR DELETE ON dice_tasks.events FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER source_link_immutable BEFORE UPDATE OR DELETE ON dice_tasks.message_links FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER comment_immutable BEFORE UPDATE OR DELETE ON dice_tasks.comments FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER object_ref_immutable BEFORE UPDATE OR DELETE ON dice_bridge.object_refs FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER mapping_immutable BEFORE UPDATE OR DELETE ON dice_bridge.work_item_mappings FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
CREATE TRIGGER outbox_immutable BEFORE UPDATE OR DELETE ON dice_core.outbox FOR EACH ROW EXECUTE FUNCTION dice_core.reject_history_mutation();
-- Deliberately no grants to current runtime role. Authorization (including RLS
-- and pooled-connection isolation) is a release gate, not implied by FKs.
REVOKE ALL ON ALL TABLES IN SCHEMA dice_core,dice_tasks,dice_bridge FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_core,dice_tasks,dice_bridge FROM PUBLIC;
COMMIT;
