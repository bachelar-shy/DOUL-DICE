BEGIN;

CREATE SCHEMA dice_attendance;
REVOKE ALL ON SCHEMA dice_attendance FROM PUBLIC;
SET LOCAL search_path = pg_catalog, dice_attendance;
SET LOCAL lock_timeout = '5s';

CREATE TABLE dice_attendance.attendance_schema (
  version integer PRIMARY KEY CHECK (version = 1)
);

CREATE TABLE dice_attendance.attendance_settings (
  revision integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('location','schedule','override','reviewers')),
  target text NOT NULL,
  effective_from text COLLATE "C" NOT NULL,
  value jsonb NOT NULL,
  actor text NOT NULL REFERENCES public.users(id),
  recorded_at text COLLATE "C" NOT NULL
);
CREATE INDEX attendance_effective ON dice_attendance.attendance_settings (kind,target,effective_from DESC,revision DESC);

CREATE TABLE dice_attendance.attendance_declared_locations (
  id text PRIMARY KEY,
  employee text NOT NULL REFERENCES public.users(id),
  name text NOT NULL,
  declared_at text COLLATE "C" NOT NULL,
  UNIQUE (employee,name)
);
CREATE INDEX attendance_declared_owner ON dice_attendance.attendance_declared_locations (employee,declared_at);

CREATE TABLE dice_attendance.attendance_segments (
  id text PRIMARY KEY,
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  employee text NOT NULL REFERENCES public.users(id),
  department text,
  work_date text COLLATE "C" NOT NULL,
  schedule jsonb,
  start_location jsonb,
  end_location jsonb,
  state text NOT NULL CHECK (state IN ('open','closed','missing_in','missing_out','missing_both')),
  revision integer NOT NULL CHECK (revision > 0),
  raw_in text,
  raw_out text,
  approved text,
  reviewed_revision integer,
  slice_revision integer,
  UNIQUE (employee,id)
);
CREATE UNIQUE INDEX attendance_one_open ON dice_attendance.attendance_segments (employee) WHERE state = 'open';
CREATE INDEX attendance_employee_day ON dice_attendance.attendance_segments (employee,work_date);

CREATE TABLE dice_attendance.attendance_correlations (
  employee text NOT NULL,
  correlation text NOT NULL,
  segment text NOT NULL,
  PRIMARY KEY (employee,correlation),
  FOREIGN KEY (employee,segment) REFERENCES dice_attendance.attendance_segments(employee,id)
);

CREATE TABLE dice_attendance.attendance_punches (
  id text PRIMARY KEY,
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  segment text NOT NULL REFERENCES dice_attendance.attendance_segments(id),
  kind text NOT NULL CHECK (kind IN ('in','out','additional_in','move')),
  device_at text COLLATE "C" NOT NULL,
  device_zone text NOT NULL,
  server_at text COLLATE "C" NOT NULL,
  recorded_at text COLLATE "C" NOT NULL,
  delayed integer NOT NULL CHECK (delayed IN (0,1)),
  location jsonb NOT NULL,
  UNIQUE (segment,id)
);
CREATE INDEX attendance_punch_segment ON dice_attendance.attendance_punches (segment,rowid);

CREATE TABLE dice_attendance.attendance_day_slices (
  segment text NOT NULL REFERENCES dice_attendance.attendance_segments(id),
  revision integer NOT NULL,
  day text COLLATE "C" NOT NULL,
  started_at text COLLATE "C" NOT NULL,
  ended_at text COLLATE "C" NOT NULL CHECK (ended_at >= started_at),
  PRIMARY KEY (segment,revision,day)
);

CREATE TABLE dice_attendance.attendance_requests (
  id text PRIMARY KEY,
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  segment text NOT NULL,
  requester text NOT NULL,
  base_revision integer NOT NULL,
  original jsonb NOT NULL,
  proposed_in text COLLATE "C" NOT NULL,
  proposed_out text COLLATE "C" NOT NULL CHECK (proposed_out >= proposed_in),
  reason text NOT NULL,
  submitted_at text COLLATE "C" NOT NULL,
  route text NOT NULL DEFAULT 'attendance' CHECK (route = 'attendance'),
  UNIQUE (segment,id),
  FOREIGN KEY (requester,segment) REFERENCES dice_attendance.attendance_segments(employee,id)
);
CREATE INDEX attendance_request_segment ON dice_attendance.attendance_requests (segment,rowid);

CREATE TABLE dice_attendance.attendance_pending (
  segment text PRIMARY KEY,
  request text NOT NULL UNIQUE,
  FOREIGN KEY (segment,request) REFERENCES dice_attendance.attendance_requests(segment,id)
);
CREATE TABLE dice_attendance.attendance_decisions (
  id text PRIMARY KEY,
  rowid bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
  segment text NOT NULL REFERENCES dice_attendance.attendance_segments(id),
  request text UNIQUE,
  actor text NOT NULL REFERENCES public.users(id),
  action text NOT NULL CHECK (action IN ('approve','reject','withdraw','confirm')),
  reason text,
  decided_at text COLLATE "C" NOT NULL,
  base_revision integer NOT NULL,
  CHECK ((request IS NULL) = (action = 'confirm')),
  UNIQUE (segment,id),
  FOREIGN KEY (segment,request) REFERENCES dice_attendance.attendance_requests(segment,id)
);
CREATE INDEX attendance_decision_segment ON dice_attendance.attendance_decisions (segment,rowid);

ALTER TABLE dice_attendance.attendance_segments
  ADD FOREIGN KEY (id,raw_in) REFERENCES dice_attendance.attendance_punches(segment,id),
  ADD FOREIGN KEY (id,raw_out) REFERENCES dice_attendance.attendance_punches(segment,id),
  ADD FOREIGN KEY (id,approved) REFERENCES dice_attendance.attendance_decisions(segment,id);

CREATE TABLE dice_attendance.attendance_receipts (
  actor text NOT NULL REFERENCES public.users(id),
  request_id text NOT NULL,
  payload text NOT NULL,
  result json NOT NULL,
  PRIMARY KEY (actor,request_id)
);

CREATE FUNCTION dice_attendance.reject_journal_change() RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'Attendance journal is immutable' USING ERRCODE = '55000';
END;
$$;
REVOKE ALL ON FUNCTION dice_attendance.reject_journal_change() FROM PUBLIC;

DO $$
DECLARE
  relation text;
BEGIN
  FOREACH relation IN ARRAY ARRAY['attendance_settings','attendance_declared_locations','attendance_punches',
    'attendance_day_slices','attendance_requests','attendance_decisions','attendance_receipts']
  LOOP
    EXECUTE format('CREATE TRIGGER attendance_append_only BEFORE UPDATE OR DELETE OR TRUNCATE ON dice_attendance.%I
      FOR EACH STATEMENT EXECUTE FUNCTION dice_attendance.reject_journal_change()', relation);
  END LOOP;
END;
$$;

REVOKE ALL ON ALL TABLES IN SCHEMA dice_attendance FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA dice_attendance FROM PUBLIC;
INSERT INTO dice_attendance.attendance_schema VALUES (1);
COMMIT;
