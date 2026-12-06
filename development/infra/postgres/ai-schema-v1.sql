-- Independent common AI service budget; apply only to approved databases.
BEGIN;
CREATE SCHEMA dice_ai;
REVOKE ALL ON SCHEMA dice_ai FROM PUBLIC;
CREATE TABLE dice_ai.schema_version(version integer PRIMARY KEY CHECK(version=1),applied_at timestamptz NOT NULL DEFAULT clock_timestamp());
INSERT INTO dice_ai.schema_version(version) VALUES(1);
CREATE TABLE dice_ai.call_budget(
 period_kind text NOT NULL CHECK(period_kind IN ('day','month')),
 period_start date NOT NULL,
 requests integer NOT NULL DEFAULT 0 CHECK(requests>=0),
 PRIMARY KEY(period_kind,period_start)
);
CREATE TABLE dice_ai.daily_usage(
 day date NOT NULL,
 kind text NOT NULL CHECK(kind IN ('responses','decisions')),
 received integer NOT NULL DEFAULT 0 CHECK(received>=0),
 failed integer NOT NULL DEFAULT 0 CHECK(failed>=0),
 input_tokens bigint NOT NULL DEFAULT 0 CHECK(input_tokens>=0),
 output_tokens bigint NOT NULL DEFAULT 0 CHECK(output_tokens>=0),
 PRIMARY KEY(day,kind)
);
REVOKE ALL ON ALL TABLES IN SCHEMA dice_ai FROM PUBLIC;
GRANT USAGE ON SCHEMA dice_ai TO dice_runtime;
GRANT SELECT ON dice_ai.schema_version TO dice_runtime;
GRANT SELECT,INSERT,UPDATE ON dice_ai.call_budget,dice_ai.daily_usage TO dice_runtime;
COMMIT;
