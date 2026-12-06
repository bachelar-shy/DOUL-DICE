-- Additive project registration request ledger. Canonical project creation stays in dice_tasks.
BEGIN;
CREATE TABLE dice_projects.registration_requests (
 id uuid PRIMARY KEY,
 requester_id text NOT NULL REFERENCES public.users(id),
 code text NOT NULL CHECK(length(btrim(code)) BETWEEN 1 AND 80),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 150),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','rejected')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 reviewed_by text REFERENCES public.users(id),
 reviewed_at timestamptz,
 review_note text CHECK(length(btrim(review_note)) BETWEEN 1 AND 500),
 project_id uuid REFERENCES dice_tasks.projects(id),
 CHECK ((status='pending' AND reviewed_by IS NULL AND reviewed_at IS NULL AND review_note IS NULL AND project_id IS NULL)
 OR (status='approved' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_note IS NOT NULL AND project_id IS NOT NULL)
 OR (status='rejected' AND reviewed_by IS NOT NULL AND reviewed_at IS NOT NULL AND review_note IS NOT NULL AND project_id IS NULL))
);
CREATE INDEX registration_requests_by_requester ON dice_projects.registration_requests(requester_id,created_at DESC,id);
CREATE INDEX registration_requests_by_status ON dice_projects.registration_requests(status,created_at DESC,id);
CREATE UNIQUE INDEX registration_one_pending_code_per_requester ON dice_projects.registration_requests(requester_id,lower(code)) WHERE status='pending';
CREATE FUNCTION dice_projects.registration_request_once() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.status <> 'pending' OR NEW.status='pending' OR NEW.id<>OLD.id OR NEW.requester_id<>OLD.requester_id OR NEW.code<>OLD.code OR NEW.name<>OLD.name OR NEW.reason<>OLD.reason OR NEW.created_at<>OLD.created_at THEN
 RAISE EXCEPTION 'Registration history is immutable' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER registration_review_once BEFORE UPDATE ON dice_projects.registration_requests FOR EACH ROW EXECUTE FUNCTION dice_projects.registration_request_once();
CREATE TRIGGER registration_no_delete BEFORE DELETE ON dice_projects.registration_requests FOR EACH ROW EXECUTE FUNCTION dice_tasks.immutable_history();
REVOKE ALL ON dice_projects.registration_requests FROM PUBLIC;
GRANT SELECT,INSERT ON dice_projects.registration_requests TO dice_runtime;
GRANT UPDATE(status,reviewed_by,reviewed_at,review_note,project_id) ON dice_projects.registration_requests TO dice_runtime;
COMMIT;
