-- Additive typed master records. Existing identities, project membership and phase
-- budgets remain authoritative. No data migration, guessed matches or access grants.
BEGIN;
DO $$ BEGIN
 IF to_regclass('dice_project_execution.management_versions') IS NULL
 OR (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7,8]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Master data prerequisites missing'; END IF;
END $$;
CREATE TABLE dice_project_execution.firm_parties(
 id uuid PRIMARY KEY, code text NOT NULL CHECK(length(btrim(code)) BETWEEN 1 AND 80), created_by text NOT NULL REFERENCES public.users(id), created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX firm_party_code_unique ON dice_project_execution.firm_parties(lower(code));
CREATE TABLE dice_project_execution.firm_party_versions(
 party_id uuid NOT NULL REFERENCES dice_project_execution.firm_parties(id), revision bigint NOT NULL CHECK(revision>0),
 display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 1 AND 200),
 party_type text NOT NULL CHECK(party_type IN ('company','person')), is_client boolean NOT NULL,is_consultant boolean NOT NULL, active boolean NOT NULL,
 note text CHECK(length(note)<=500), reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(party_id,revision), UNIQUE(actor_id,operation_id),CHECK(is_client OR is_consultant)
);
CREATE TABLE dice_project_execution.firm_contacts(
 id uuid PRIMARY KEY,party_id uuid NOT NULL REFERENCES dice_project_execution.firm_parties(id),created_by text NOT NULL REFERENCES public.users(id),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(party_id,id)
);
CREATE TABLE dice_project_execution.firm_contact_versions(
 contact_id uuid NOT NULL REFERENCES dice_project_execution.firm_contacts(id),revision bigint NOT NULL CHECK(revision>0),
 first_name text CHECK(length(first_name)<=100),last_name text CHECK(length(last_name)<=100),
 display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 1 AND 200),email text CHECK(length(email)<=200),phone text CHECK(length(phone)<=80),
 active boolean NOT NULL,reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(contact_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.firm_roles(
 id uuid PRIMARY KEY,code text NOT NULL CHECK(length(btrim(code)) BETWEEN 1 AND 80),created_by text NOT NULL REFERENCES public.users(id),created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX firm_role_code_unique ON dice_project_execution.firm_roles(lower(code));
CREATE TABLE dice_project_execution.firm_role_versions(
 role_id uuid NOT NULL REFERENCES dice_project_execution.firm_roles(id),revision bigint NOT NULL CHECK(revision>0),
 display_name text NOT NULL CHECK(length(btrim(display_name)) BETWEEN 1 AND 160),active boolean NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(role_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.firm_role_rates(
 role_id uuid NOT NULL REFERENCES dice_project_execution.firm_roles(id),effective_from date NOT NULL CHECK(effective_from BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),scale integer NOT NULL CHECK(scale BETWEEN 0 AND 6),
 billing_minor numeric(30,0) NOT NULL CHECK(billing_minor>=0),reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(role_id,effective_from),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.firm_employee_roles(
 person_id text NOT NULL REFERENCES public.users(id),effective_from date NOT NULL CHECK(effective_from BETWEEN DATE '1900-01-01' AND DATE '9999-12-31'),
 role_id uuid REFERENCES dice_project_execution.firm_roles(id),reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(person_id,effective_from),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.project_party_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),party_id uuid NOT NULL REFERENCES dice_project_execution.firm_parties(id),
 party_role text NOT NULL CHECK(party_role IN ('client','consultant')),revision bigint NOT NULL CHECK(revision>0),contact_id uuid,active boolean NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,party_id,party_role,revision),UNIQUE(actor_id,operation_id),
 FOREIGN KEY(party_id,contact_id) REFERENCES dice_project_execution.firm_contacts(party_id,id)
);
CREATE TABLE dice_project_execution.project_fee_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),revision bigint NOT NULL CHECK(revision>0),
 fee_type text NOT NULL CHECK(fee_type IN ('fixed','hourly','hybrid')),currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),scale integer NOT NULL CHECK(scale BETWEEN 0 AND 6),
 services_minor numeric(30,0) NOT NULL CHECK(services_minor>=0),
 consultants_minor numeric(30,0) NOT NULL CHECK(consultants_minor>=0),
 direct_minor numeric(30,0) NOT NULL CHECK(direct_minor>=0),
 source text NOT NULL CHECK(length(btrim(source)) BETWEEN 1 AND 240),reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,revision),UNIQUE(actor_id,operation_id)
);
CREATE TABLE dice_project_execution.phase_fee_versions(
 project_id uuid NOT NULL,phase_id uuid NOT NULL,revision bigint NOT NULL CHECK(revision>0),
 phase_type text NOT NULL CHECK(length(btrim(phase_type)) BETWEEN 1 AND 100),fee_type text NOT NULL CHECK(fee_type IN ('fixed','hourly')),
 linked_phase_id uuid,reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 actor_id text NOT NULL REFERENCES public.users(id),operation_id uuid NOT NULL,request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,phase_id,revision),UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,phase_id) REFERENCES dice_project_execution.phases(project_id,id),
 FOREIGN KEY(project_id,linked_phase_id) REFERENCES dice_project_execution.phases(project_id,id),CHECK(linked_phase_id IS DISTINCT FROM phase_id)
);
-- Same project-row write serialization used by existing budget service.
-- Guard old budget/API/import writers too; no second authoritative phase amount.
CREATE FUNCTION dice_project_execution.guard_fee_budget() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE plan dice_project_execution.project_fee_versions%ROWTYPE; allocated numeric; incompatible boolean;
BEGIN
 PERFORM 1 FROM dice_tasks.projects WHERE id=NEW.project_id FOR NO KEY UPDATE;
 IF TG_TABLE_NAME='project_fee_versions' THEN
  plan:=NEW;
  IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(phase_id) fee_type FROM dice_project_execution.phase_fee_versions WHERE project_id=NEW.project_id ORDER BY phase_id,revision DESC) x WHERE plan.fee_type<>'hybrid' AND x.fee_type<>plan.fee_type) THEN
   RAISE EXCEPTION 'Phase fee type conflicts with project plan' USING ERRCODE='23514'; END IF;
 ELSE
  SELECT * INTO plan FROM dice_project_execution.project_fee_versions WHERE project_id=NEW.project_id ORDER BY revision DESC LIMIT 1;
  IF NOT FOUND THEN RETURN NEW; END IF;
 END IF;
 IF TG_TABLE_NAME='management_versions' THEN
  IF jsonb_typeof(NEW.payload->'budget_minor') IS DISTINCT FROM 'string'
   OR COALESCE(NEW.payload->>'budget_minor','') !~ '^(0|[1-9][0-9]{0,29})$'
   OR NOT EXISTS(SELECT 1 FROM dice_project_execution.phases WHERE project_id=NEW.project_id AND id=NEW.record_id)
   OR jsonb_typeof(NEW.payload->'scale') IS DISTINCT FROM 'number'
   OR COALESCE(NEW.payload->>'scale','') !~ '^[0-6]$'
  THEN RAISE EXCEPTION 'Invalid phase budget' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(sum((payload->>'budget_minor')::numeric),0),COALESCE(bool_or(payload->>'currency' IS DISTINCT FROM plan.currency OR (payload->>'scale')::int IS DISTINCT FROM plan.scale),false)
   INTO allocated,incompatible FROM (SELECT DISTINCT ON(record_id) payload FROM dice_project_execution.management_versions WHERE project_id=NEW.project_id AND kind='budget' AND record_id<>NEW.record_id ORDER BY record_id,revision DESC) b;
  allocated:=allocated+(NEW.payload->>'budget_minor')::numeric;
  incompatible:=incompatible OR NEW.payload->>'currency' IS DISTINCT FROM plan.currency OR (NEW.payload->>'scale')::int IS DISTINCT FROM plan.scale;
 ELSE
  IF EXISTS(SELECT 1 FROM (SELECT DISTINCT ON(record_id) record_id,payload FROM dice_project_execution.management_versions WHERE project_id=NEW.project_id AND kind='budget' ORDER BY record_id,revision DESC)b
   LEFT JOIN dice_project_execution.phases ph ON ph.project_id=NEW.project_id AND ph.id=b.record_id
   WHERE ph.id IS NULL OR jsonb_typeof(b.payload->'budget_minor') IS DISTINCT FROM 'string'
   OR COALESCE(b.payload->>'budget_minor','') !~ '^(0|[1-9][0-9]{0,29})$'
   OR jsonb_typeof(b.payload->'scale') IS DISTINCT FROM 'number'
   OR COALESCE(b.payload->>'scale','') !~ '^[0-6]$')
  THEN RAISE EXCEPTION 'Existing phase budget invalid' USING ERRCODE='23514'; END IF;
  SELECT COALESCE(sum((payload->>'budget_minor')::numeric),0),COALESCE(bool_or(payload->>'currency' IS DISTINCT FROM plan.currency OR (payload->>'scale')::int IS DISTINCT FROM plan.scale),false)
   INTO allocated,incompatible FROM (SELECT DISTINCT ON(record_id) payload FROM dice_project_execution.management_versions WHERE project_id=NEW.project_id AND kind='budget' ORDER BY record_id,revision DESC) b;
 END IF;
 IF incompatible OR allocated>plan.services_minor THEN RAISE EXCEPTION 'Phase budgets exceed or differ from declared service fee' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
-- Separate wrapper trigger conditions avoid referencing nonexisting NEW.kind on plan rows.
CREATE TRIGGER guard_existing_phase_budget BEFORE INSERT ON dice_project_execution.management_versions FOR EACH ROW WHEN (NEW.kind='budget') EXECUTE FUNCTION dice_project_execution.guard_fee_budget();
CREATE TRIGGER guard_project_fee_budget BEFORE INSERT ON dice_project_execution.project_fee_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.guard_fee_budget();
CREATE FUNCTION dice_project_execution.guard_phase_fee() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog AS $$
DECLARE plan_type text; cycle_found boolean;
BEGIN
 PERFORM 1 FROM dice_tasks.projects WHERE id=NEW.project_id FOR NO KEY UPDATE;
 SELECT fee_type INTO plan_type FROM dice_project_execution.project_fee_versions WHERE project_id=NEW.project_id ORDER BY revision DESC LIMIT 1;
 IF NOT FOUND OR (plan_type<>'hybrid' AND plan_type<>NEW.fee_type) THEN RAISE EXCEPTION 'Phase fee type requires compatible project fee plan' USING ERRCODE='23514'; END IF;
 IF NEW.linked_phase_id IS NOT NULL THEN
  WITH RECURSIVE latest AS (SELECT DISTINCT ON(phase_id) phase_id,linked_phase_id FROM dice_project_execution.phase_fee_versions WHERE project_id=NEW.project_id ORDER BY phase_id,revision DESC),
  chain(id) AS (SELECT NEW.linked_phase_id UNION SELECT l.linked_phase_id FROM chain c JOIN latest l ON l.phase_id=c.id WHERE l.linked_phase_id IS NOT NULL)
  SELECT EXISTS(SELECT 1 FROM chain WHERE id=NEW.phase_id) INTO cycle_found;
  IF cycle_found THEN RAISE EXCEPTION 'Linked phase cycle' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER guard_phase_fee_link BEFORE INSERT ON dice_project_execution.phase_fee_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.guard_phase_fee();
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['firm_parties','firm_party_versions','firm_contacts','firm_contact_versions','firm_roles','firm_role_versions','firm_role_rates','firm_employee_roles','project_party_versions','project_fee_versions','phase_fee_versions'] LOOP
  EXECUTE format('CREATE TRIGGER immutable_%I BEFORE UPDATE OR DELETE ON dice_project_execution.%I FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event()',t,t);
  EXECUTE format('REVOKE ALL ON dice_project_execution.%I FROM PUBLIC',t);
  EXECUTE format('GRANT SELECT,INSERT ON dice_project_execution.%I TO dice_runtime',t);
 END LOOP;
END $$;
REVOKE ALL ON FUNCTION dice_project_execution.guard_fee_budget() FROM PUBLIC;
REVOKE ALL ON FUNCTION dice_project_execution.guard_phase_fee() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dice_project_execution.guard_fee_budget(),dice_project_execution.guard_phase_fee() TO dice_runtime;
COMMIT;
