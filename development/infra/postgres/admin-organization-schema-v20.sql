BEGIN;
CREATE TABLE IF NOT EXISTS dice_employee_secondary_departments (
 user_id TEXT NOT NULL REFERENCES employee_profiles(user_id) ON DELETE CASCADE,
 department_id TEXT NOT NULL REFERENCES departments(id),
 PRIMARY KEY(user_id,department_id)
);
CREATE TABLE IF NOT EXISTS dice_staff_records (
 user_id TEXT PRIMARY KEY REFERENCES employee_profiles(user_id) ON DELETE CASCADE,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 alias TEXT NOT NULL DEFAULT '',work_email TEXT NOT NULL DEFAULT '',
 employee_number TEXT NOT NULL DEFAULT '',start_date DATE,
 manager_id TEXT REFERENCES employee_profiles(user_id),
 dotted_manager_id TEXT REFERENCES employee_profiles(user_id),
 workforce_type TEXT NOT NULL DEFAULT ''
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_staff_work_email_unique ON dice_staff_records(lower(work_email)) WHERE work_email<>'';
CREATE UNIQUE INDEX IF NOT EXISTS dice_staff_number_unique ON dice_staff_records(employee_number) WHERE employee_number<>'';
CREATE TABLE IF NOT EXISTS dice_org_groups (
 id TEXT PRIMARY KEY,name TEXT NOT NULL,revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0),
 group_limit INTEGER CHECK(group_limit BETWEEN 2 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_org_group_name_unique ON dice_org_groups(lower(name));
CREATE TABLE IF NOT EXISTS dice_org_group_users (
 group_id TEXT REFERENCES dice_org_groups(id) ON DELETE CASCADE,
 user_id TEXT REFERENCES employee_profiles(user_id),PRIMARY KEY(group_id,user_id)
);
CREATE TABLE IF NOT EXISTS dice_org_group_departments (
 group_id TEXT REFERENCES dice_org_groups(id) ON DELETE CASCADE,
 department_id TEXT REFERENCES departments(id),PRIMARY KEY(group_id,department_id)
);
CREATE TABLE IF NOT EXISTS dice_org_units (
 id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL CHECK(kind IN ('region','entity','other')),
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_org_unit_name_unique ON dice_org_units(lower(name));
CREATE TABLE IF NOT EXISTS dice_org_unit_departments (
 unit_id TEXT REFERENCES dice_org_units(id) ON DELETE CASCADE,
 department_id TEXT PRIMARY KEY REFERENCES departments(id)
);
CREATE TABLE IF NOT EXISTS dice_org_fields (
 id TEXT PRIMARY KEY,name TEXT NOT NULL,target TEXT NOT NULL CHECK(target IN ('employee','department')),
 kind TEXT NOT NULL CHECK(kind IN ('text','number','date','choice')),
 options TEXT[] NOT NULL DEFAULT '{}',enabled BOOLEAN NOT NULL DEFAULT TRUE,
 revision INTEGER NOT NULL DEFAULT 1 CHECK(revision>0)
);
CREATE UNIQUE INDEX IF NOT EXISTS dice_org_field_name_unique ON dice_org_fields(target,lower(name));
CREATE TABLE IF NOT EXISTS dice_employee_field_values (
 field_id TEXT REFERENCES dice_org_fields(id),user_id TEXT REFERENCES employee_profiles(user_id) ON DELETE CASCADE,
 value JSONB NOT NULL,PRIMARY KEY(field_id,user_id)
);
CREATE TABLE IF NOT EXISTS dice_department_field_values (
 field_id TEXT REFERENCES dice_org_fields(id),department_id TEXT REFERENCES departments(id),
 value JSONB NOT NULL,PRIMARY KEY(field_id,department_id)
);
CREATE TABLE IF NOT EXISTS dice_room_capacity_overrides (
 room_id TEXT PRIMARY KEY REFERENCES rooms(id) ON DELETE CASCADE,
 group_limit INTEGER NOT NULL CHECK(group_limit BETWEEN 2 AND 100)
);
CREATE TABLE IF NOT EXISTS dice_org_extension (singleton BOOLEAN PRIMARY KEY CHECK(singleton));
INSERT INTO dice_org_extension VALUES(TRUE) ON CONFLICT DO NOTHING;
COMMIT;
