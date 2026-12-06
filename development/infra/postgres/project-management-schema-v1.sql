-- Monograph management extension: explicit project-scoped inputs and immutable revisions.
-- Deliberately independent from execution schema v1..8; no change to existing data.
BEGIN;
DO $check$ BEGIN
 IF (SELECT array_agg(version ORDER BY version) FROM dice_project_execution.schema_version) IS DISTINCT FROM ARRAY[1,2,3,4,5,6,7,8]
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls)
 THEN RAISE EXCEPTION 'Management prerequisites missing'; END IF;
END $check$;
CREATE TABLE dice_project_execution.management_versions(
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 kind text NOT NULL CHECK(kind IN ('budget','expense','party','import_preview','import_applied')),
 record_id uuid NOT NULL,
 revision bigint NOT NULL CHECK(revision>0),
 payload jsonb NOT NULL CHECK(jsonb_typeof(payload)='object' AND octet_length(payload::text)<=30000),
 actor_id text NOT NULL REFERENCES public.users(id),
 operation_id uuid NOT NULL,
 request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,kind,record_id,revision), UNIQUE(actor_id,operation_id)
);
CREATE TRIGGER immutable_management_versions BEFORE UPDATE OR DELETE ON dice_project_execution.management_versions FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.management_versions FROM PUBLIC;
GRANT SELECT,INSERT ON dice_project_execution.management_versions TO dice_runtime;
-- Explicit delegation only, no automatic grants and no direct runtime table mutation.
CREATE TABLE dice_project_execution.management_access_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_id text NOT NULL REFERENCES public.users(id),
 kind text NOT NULL CHECK(kind IN ('finance','workforce')), project_id uuid REFERENCES dice_tasks.projects(id),
 grantee_id text NOT NULL REFERENCES public.users(id), subject_id text REFERENCES public.users(id),
 previous_capability text NOT NULL, next_capability text NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(actor_id,operation_id),
 CHECK(actor_id<>grantee_id), CHECK(grantee_id IS DISTINCT FROM subject_id),
 CHECK((kind='finance' AND project_id IS NOT NULL AND subject_id IS NULL) OR (kind='workforce' AND project_id IS NULL AND subject_id IS NOT NULL))
);
CREATE TRIGGER immutable_management_access_events BEFORE UPDATE OR DELETE ON dice_project_execution.management_access_events FOR EACH ROW EXECUTE FUNCTION dice_project_execution.immutable_event();
REVOKE ALL ON dice_project_execution.management_access_events FROM PUBLIC;
GRANT SELECT ON dice_project_execution.management_access_events TO dice_runtime;
CREATE FUNCTION dice_project_execution.set_management_access(a text,k text,p uuid,g text,s text,prev text,nxt text,why text,op uuid,hash text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $function$
DECLARE current_cap text; old_event dice_project_execution.management_access_events%ROWTYPE; result uuid;
BEGIN
 IF a=g OR NOT EXISTS(SELECT 1 FROM public.employee_profiles WHERE user_id=a AND enabled=1 AND role='super_admin' FOR SHARE) THEN
 RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Management delegation unavailable'; END IF;
 IF k='finance' THEN
  IF p IS NULL OR s IS NOT NULL OR prev NOT IN ('none','reader','drafter') OR nxt NOT IN ('none','reader','drafter') THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid grant'; END IF;
 ELSIF k='workforce' THEN
  IF p IS NOT NULL OR s IS NULL OR g=s OR prev NOT IN ('none','granted') OR nxt NOT IN ('none','granted') THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid grant'; END IF;
 ELSE RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid grant'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.users WHERE id=g) OR (s IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.users WHERE id=s)) THEN RAISE EXCEPTION USING ERRCODE='22023',MESSAGE='Invalid grantee'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(concat_ws('/',k,p,g,s),0));
 SELECT * INTO old_event FROM dice_project_execution.management_access_events WHERE actor_id=a AND operation_id=op;
 IF FOUND THEN
  IF old_event.request_hash<>hash OR old_event.kind<>k OR old_event.project_id IS DISTINCT FROM p OR old_event.grantee_id<>g OR old_event.subject_id IS DISTINCT FROM s OR old_event.previous_capability<>prev OR old_event.next_capability<>nxt OR old_event.reason<>why THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Operation conflict'; END IF;
  RETURN old_event.id;
 END IF;
 IF nxt<>'none' THEN
  IF NOT EXISTS(SELECT 1 FROM public.employee_profiles WHERE user_id=g AND enabled=1 FOR SHARE) OR (s IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.employee_profiles WHERE user_id=s AND enabled=1 FOR SHARE)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Disabled grantee'; END IF;
 END IF;
 IF k='finance' THEN
  IF nxt<>'none' AND NOT EXISTS(SELECT 1 FROM dice_tasks.project_members m JOIN dice_tasks.projects x ON x.id=m.project_id WHERE m.project_id=p AND m.user_id=g AND x.archived_at IS NULL FOR SHARE OF m,x) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Project membership unavailable'; END IF;
  SELECT capability INTO current_cap FROM dice_project_execution.finance_grants WHERE project_id=p AND user_id=g FOR UPDATE;
 ELSE
  SELECT 'granted' INTO current_cap FROM dice_project_execution.workforce_grants WHERE planner_id=g AND person_id=s FOR UPDATE;
 END IF;
 IF coalesce(current_cap,'none')<>prev OR prev=nxt THEN RAISE EXCEPTION USING ERRCODE='23505',MESSAGE='Grant changed'; END IF;
 IF k='finance' THEN
  IF nxt='none' THEN DELETE FROM dice_project_execution.finance_grants WHERE project_id=p AND user_id=g;
  ELSE INSERT INTO dice_project_execution.finance_grants(project_id,user_id,capability,granted_by) VALUES(p,g,nxt,a) ON CONFLICT(project_id,user_id) DO UPDATE SET capability=EXCLUDED.capability,granted_by=EXCLUDED.granted_by,granted_at=clock_timestamp(); END IF;
 ELSE
  IF nxt='none' THEN DELETE FROM dice_project_execution.workforce_grants WHERE planner_id=g AND person_id=s;
  ELSE INSERT INTO dice_project_execution.workforce_grants(planner_id,person_id,granted_by) VALUES(g,s,a); END IF;
 END IF;
 INSERT INTO dice_project_execution.management_access_events(actor_id,kind,project_id,grantee_id,subject_id,previous_capability,next_capability,reason,operation_id,request_hash) VALUES(a,k,p,g,s,prev,nxt,why,op,hash) RETURNING id INTO result;
 RETURN result;
END $function$;
REVOKE ALL ON FUNCTION dice_project_execution.set_management_access(text,text,uuid,text,text,text,text,text,uuid,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION dice_project_execution.set_management_access(text,text,uuid,text,text,text,text,text,uuid,text) TO dice_runtime;
COMMIT;
