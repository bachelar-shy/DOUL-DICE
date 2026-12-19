CREATE TABLE attendance_schema (version INTEGER PRIMARY KEY CHECK (version = 1));
INSERT INTO attendance_schema VALUES (1);

CREATE TABLE attendance_settings (
  revision INTEGER PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('location','schedule','override','reviewers')),
  target TEXT NOT NULL,
  effective_from TEXT NOT NULL,
  value TEXT NOT NULL CHECK (json_valid(value)),
  actor TEXT NOT NULL REFERENCES users(id),
  recorded_at TEXT NOT NULL
);
CREATE INDEX attendance_effective ON attendance_settings(kind,target,effective_from DESC,revision DESC);

CREATE TABLE attendance_declared_locations (
  id TEXT PRIMARY KEY,
  employee TEXT NOT NULL REFERENCES users(id),
  name TEXT NOT NULL,
  declared_at TEXT NOT NULL
);
CREATE INDEX attendance_declared_owner ON attendance_declared_locations(employee,declared_at);

CREATE TABLE attendance_segments (
  id TEXT PRIMARY KEY,
  employee TEXT NOT NULL REFERENCES users(id),
  department TEXT,
  work_date TEXT NOT NULL,
  schedule TEXT CHECK (schedule IS NULL OR json_valid(schedule)),
  start_location TEXT CHECK (start_location IS NULL OR json_valid(start_location)),
  end_location TEXT CHECK (end_location IS NULL OR json_valid(end_location)),
  state TEXT NOT NULL CHECK (state IN ('open','closed','missing_in','missing_out','missing_both')),
  revision INTEGER NOT NULL CHECK (revision > 0),
  raw_in TEXT REFERENCES attendance_punches(id),
  raw_out TEXT REFERENCES attendance_punches(id),
  approved TEXT REFERENCES attendance_decisions(id),
  reviewed_revision INTEGER,
  slice_revision INTEGER
);
CREATE UNIQUE INDEX attendance_one_open ON attendance_segments(employee) WHERE state='open';
CREATE INDEX attendance_employee_day ON attendance_segments(employee,work_date);
CREATE TABLE attendance_correlations (
  employee TEXT NOT NULL REFERENCES users(id), correlation TEXT NOT NULL,
  segment TEXT NOT NULL REFERENCES attendance_segments(id),
  PRIMARY KEY(employee,correlation)
);

CREATE TABLE attendance_punches (
  id TEXT PRIMARY KEY,
  segment TEXT NOT NULL REFERENCES attendance_segments(id),
  kind TEXT NOT NULL CHECK (kind IN ('in','out','additional_in','move')),
  device_at TEXT NOT NULL,
  device_zone TEXT NOT NULL,
  server_at TEXT NOT NULL,
  recorded_at TEXT NOT NULL,
  delayed INTEGER NOT NULL CHECK (delayed IN (0,1)),
  location TEXT NOT NULL CHECK (json_valid(location))
);
CREATE INDEX attendance_punch_segment ON attendance_punches(segment);

CREATE TABLE attendance_day_slices (
  segment TEXT NOT NULL REFERENCES attendance_segments(id),
  revision INTEGER NOT NULL,
  day TEXT NOT NULL,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  PRIMARY KEY(segment,revision,day)
);

CREATE TABLE attendance_requests (
  id TEXT PRIMARY KEY,
  segment TEXT NOT NULL REFERENCES attendance_segments(id),
  requester TEXT NOT NULL REFERENCES users(id),
  base_revision INTEGER NOT NULL,
  original TEXT NOT NULL CHECK (json_valid(original)),
  proposed_in TEXT NOT NULL,
  proposed_out TEXT NOT NULL,
  reason TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  route TEXT NOT NULL DEFAULT 'attendance' CHECK (route = 'attendance')
);
CREATE INDEX attendance_request_segment ON attendance_requests(segment);
CREATE TABLE attendance_pending (
  segment TEXT PRIMARY KEY REFERENCES attendance_segments(id),
  request TEXT UNIQUE NOT NULL REFERENCES attendance_requests(id)
);
CREATE TABLE attendance_decisions (
  id TEXT PRIMARY KEY,
  segment TEXT NOT NULL REFERENCES attendance_segments(id),
  request TEXT UNIQUE REFERENCES attendance_requests(id),
  actor TEXT NOT NULL REFERENCES users(id),
  action TEXT NOT NULL CHECK (action IN ('approve','reject','withdraw','confirm')),
  reason TEXT,
  decided_at TEXT NOT NULL,
  base_revision INTEGER NOT NULL
);
CREATE INDEX attendance_decision_segment ON attendance_decisions(segment);
CREATE TABLE attendance_receipts (
  actor TEXT NOT NULL REFERENCES users(id),
  request_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  result TEXT NOT NULL CHECK (json_valid(result)),
  PRIMARY KEY(actor,request_id)
);
