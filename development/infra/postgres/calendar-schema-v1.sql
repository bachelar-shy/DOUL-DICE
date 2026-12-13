-- Additive Calendar increment. Migration runner must validate backup and baseline.
BEGIN;
DO $$ BEGIN
 IF (SELECT value FROM public.dice_meta WHERE key='core_schema') IS DISTINCT FROM '18'
 OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4) THEN
  RAISE EXCEPTION 'Calendar requires core 18 and Tasks v4';
 END IF;
END $$;
CREATE SCHEMA dice_calendar;
REVOKE ALL ON SCHEMA dice_calendar FROM PUBLIC;
CREATE TABLE dice_calendar.schema_version(version int PRIMARY KEY CHECK(version=1),applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO dice_calendar.schema_version(version) VALUES(1);
CREATE TABLE dice_calendar.calendars (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL REFERENCES public.users(id),
 kind text NOT NULL CHECK(kind IN ('personal','project')), project_id uuid REFERENCES dice_tasks.projects(id),
 name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200), zone text NOT NULL,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), archived_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 CHECK((kind='project')=(project_id IS NOT NULL))
);
CREATE INDEX calendar_owner_idx ON dice_calendar.calendars(owner_id);
CREATE TABLE dice_calendar.calendar_grants (
 calendar_id uuid REFERENCES dice_calendar.calendars(id), user_id text REFERENCES public.users(id),
 permission text NOT NULL CHECK(permission IN ('busy','detail','edit')), granted_by text NOT NULL REFERENCES public.users(id),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), revoked_at timestamptz, PRIMARY KEY(calendar_id,user_id)
);
CREATE TABLE dice_calendar.events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), calendar_id uuid NOT NULL REFERENCES dice_calendar.calendars(id),
 organizer_id text NOT NULL REFERENCES public.users(id), created_by text NOT NULL REFERENCES public.users(id),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 300), description text NOT NULL DEFAULT '',
 location text NOT NULL DEFAULT '', visibility text NOT NULL CHECK(visibility IN ('default','private')),
 availability text NOT NULL CHECK(availability IN ('busy','free')), state text NOT NULL DEFAULT 'confirmed' CHECK(state IN ('confirmed','cancelled')),
 all_day boolean NOT NULL, zone text NOT NULL, starts_at timestamptz, ends_at timestamptz, start_date date, end_date date,
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK((all_day AND start_date IS NOT NULL AND end_date IS NOT NULL AND end_date>start_date AND starts_at IS NULL AND ends_at IS NULL)
 OR (NOT all_day AND starts_at IS NOT NULL AND ends_at IS NOT NULL AND ends_at>starts_at AND start_date IS NULL AND end_date IS NULL))
);
CREATE INDEX calendar_timed_idx ON dice_calendar.events(calendar_id,starts_at,ends_at) WHERE state='confirmed' AND NOT all_day;
CREATE INDEX calendar_allday_idx ON dice_calendar.events(calendar_id,start_date,end_date) WHERE state='confirmed' AND all_day;
CREATE TABLE dice_calendar.attendees (
 event_id uuid REFERENCES dice_calendar.events(id), user_id text REFERENCES public.users(id),
 role text NOT NULL CHECK(role IN ('required','optional')),
 response text NOT NULL DEFAULT 'pending' CHECK(response IN ('pending','yes','no','maybe')),
 revision bigint NOT NULL DEFAULT 1 CHECK(revision>0), PRIMARY KEY(event_id,user_id)
);
CREATE TABLE dice_calendar.event_versions (
 event_id uuid REFERENCES dice_calendar.events(id), revision bigint CHECK(revision>0),
 actor_id text NOT NULL REFERENCES public.users(id), snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
 recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(event_id,revision)
);
CREATE TABLE dice_calendar.activity (
 seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id text NOT NULL REFERENCES public.users(id),
 calendar_id uuid REFERENCES dice_calendar.calendars(id), event_id uuid REFERENCES dice_calendar.events(id),
 kind text NOT NULL, operation_id uuid NOT NULL, details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
 recorded_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE dice_calendar.command_receipts (
 actor_id text REFERENCES public.users(id), operation_id uuid, fingerprint text NOT NULL CHECK(fingerprint ~ '^[0-9a-f]{64}$'),
 result jsonb NOT NULL, recorded_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(actor_id,operation_id)
);
CREATE FUNCTION dice_calendar.immutable_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'immutable calendar history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER calendar_versions_immutable BEFORE UPDATE OR DELETE ON dice_calendar.event_versions FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE TRIGGER calendar_activity_immutable BEFORE UPDATE OR DELETE ON dice_calendar.activity FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
CREATE TRIGGER calendar_receipts_immutable BEFORE UPDATE OR DELETE ON dice_calendar.command_receipts FOR EACH ROW EXECUTE FUNCTION dice_calendar.immutable_history();
REVOKE ALL ON ALL TABLES IN SCHEMA dice_calendar FROM PUBLIC;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA dice_calendar FROM PUBLIC;
COMMIT;
