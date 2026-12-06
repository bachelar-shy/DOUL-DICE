-- Candidate Level 1 private document store. No auto-migration or deployment.
BEGIN;
CREATE SCHEMA dice_documents;
REVOKE ALL ON SCHEMA dice_documents FROM PUBLIC;
CREATE TABLE dice_documents.schema_version(version integer PRIMARY KEY CHECK(version=1),applied_at timestamptz NOT NULL DEFAULT clock_timestamp());
INSERT INTO dice_documents.schema_version(version) VALUES(1);
CREATE TABLE dice_documents.documents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id text NOT NULL REFERENCES public.users(id),
 project_id uuid REFERENCES dice_tasks.projects(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
 create_request_id uuid NOT NULL,
 current_revision integer NOT NULL CHECK(current_revision BETWEEN 1 AND 32),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(owner_id,create_request_id)
);
CREATE INDEX document_owner_page ON dice_documents.documents(owner_id,id);
CREATE TABLE dice_documents.versions(
 document_id uuid NOT NULL REFERENCES dice_documents.documents(id),
 revision integer NOT NULL CHECK(revision BETWEEN 1 AND 32),
 previous_revision integer,
 request_id uuid NOT NULL,
 fingerprint text NOT NULL CHECK(fingerprint ~ '^[a-f0-9]{64}$'),
 filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 255),
 mime text NOT NULL CHECK(length(mime) BETWEEN 3 AND 120),
 sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),
 size integer NOT NULL CHECK(size BETWEEN 1 AND 2097152),
 content bytea NOT NULL CHECK(octet_length(content)=size),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 1 AND 500),
 created_by text NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(document_id,revision),
 UNIQUE(document_id,request_id),
 FOREIGN KEY(document_id,previous_revision) REFERENCES dice_documents.versions(document_id,revision),
 CHECK((revision=1 AND previous_revision IS NULL) OR (revision>1 AND previous_revision=revision-1))
);
ALTER TABLE dice_documents.documents ADD CONSTRAINT document_current_version FOREIGN KEY(id,current_revision) REFERENCES dice_documents.versions(document_id,revision) DEFERRABLE INITIALLY DEFERRED;
CREATE FUNCTION dice_documents.guard_document() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Document identity retained' USING ERRCODE='23514'; END IF;
 IF (NEW.id,NEW.owner_id,NEW.project_id,NEW.title,NEW.create_request_id,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.owner_id,OLD.project_id,OLD.title,OLD.create_request_id,OLD.created_at)
 OR NEW.current_revision<>OLD.current_revision+1 THEN RAISE EXCEPTION 'Invalid document version transition' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER document_guard BEFORE UPDATE OR DELETE ON dice_documents.documents FOR EACH ROW EXECUTE FUNCTION dice_documents.guard_document();
CREATE FUNCTION dice_documents.immutable_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Document version retained' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_document_version BEFORE UPDATE OR DELETE ON dice_documents.versions FOR EACH ROW EXECUTE FUNCTION dice_documents.immutable_version();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_documents FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_documents FROM PUBLIC;
GRANT USAGE ON SCHEMA dice_documents TO dice_runtime;
GRANT SELECT ON ALL TABLES IN SCHEMA dice_documents TO dice_runtime;
GRANT INSERT ON dice_documents.documents,dice_documents.versions TO dice_runtime;
GRANT UPDATE(current_revision) ON dice_documents.documents TO dice_runtime;
COMMIT;
