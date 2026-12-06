-- Meeting-owner candidate migration; separate from K schema versions.
-- Apply only to isolated fixture or after meeting owner approves the typed relation.
BEGIN;
DO $check$ BEGIN
 IF to_regclass('public.dice_meetings') IS NULL OR to_regclass('public.dice_meeting_members') IS NULL OR to_regclass('dice_tasks.projects') IS NULL OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='dice_runtime' AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls) THEN RAISE EXCEPTION 'Meeting project link prerequisites missing'; END IF;
END $check$;
CREATE TABLE public.dice_meeting_project_links(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 project_id uuid NOT NULL REFERENCES dice_tasks.projects(id),
 meeting_id uuid NOT NULL REFERENCES public.dice_meetings(id),
 UNIQUE(project_id,meeting_id), UNIQUE(project_id,id)
);
CREATE TABLE public.dice_meeting_project_link_versions(
 project_id uuid NOT NULL, link_id uuid NOT NULL, revision bigint NOT NULL CHECK(revision>0),
 active boolean NOT NULL, source_version bigint NOT NULL CHECK(source_version>0),
 actor_id text NOT NULL REFERENCES public.users(id), actor_epoch text NOT NULL,
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 operation_id uuid NOT NULL, request_hash text NOT NULL CHECK(request_hash ~ '^[0-9a-f]{64}$'),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(project_id,link_id,revision), UNIQUE(actor_id,operation_id),
 FOREIGN KEY(project_id,link_id) REFERENCES public.dice_meeting_project_links(project_id,id)
);
CREATE FUNCTION public.dice_meeting_project_link_immutable() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN RAISE EXCEPTION 'Immutable meeting project link' USING ERRCODE='23514'; END
$body$;
CREATE TRIGGER meeting_project_link_immutable BEFORE UPDATE OR DELETE ON public.dice_meeting_project_links FOR EACH ROW EXECUTE FUNCTION public.dice_meeting_project_link_immutable();
CREATE TRIGGER meeting_project_link_version_immutable BEFORE UPDATE OR DELETE ON public.dice_meeting_project_link_versions FOR EACH ROW EXECUTE FUNCTION public.dice_meeting_project_link_immutable();
REVOKE ALL ON public.dice_meeting_project_links,public.dice_meeting_project_link_versions FROM PUBLIC;
REVOKE ALL ON FUNCTION public.dice_meeting_project_link_immutable() FROM PUBLIC;
GRANT SELECT,INSERT ON public.dice_meeting_project_links,public.dice_meeting_project_link_versions TO dice_runtime;
COMMIT;
