-- Additive, numeric-only daily accounting. Apply explicitly before enabling.
-- No employee, message, credential, prompt, response, or request identifier.
BEGIN;
CREATE TABLE public.dice_translation_usage_daily (
 day date NOT NULL,
 model text NOT NULL CHECK (length(model) BETWEEN 1 AND 80),
 pricing_revision text NOT NULL CHECK (length(pricing_revision) BETWEEN 1 AND 80),
 started bigint NOT NULL DEFAULT 0 CHECK (started >= 0),
 reported bigint NOT NULL DEFAULT 0 CHECK (reported >= 0 AND reported <= started),
 priced bigint NOT NULL DEFAULT 0 CHECK (priced >= 0 AND priced <= reported),
 api_failures bigint NOT NULL DEFAULT 0 CHECK (api_failures >= 0 AND api_failures <= started),
 input_tokens bigint NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
 cached_input_tokens bigint NOT NULL DEFAULT 0 CHECK (cached_input_tokens BETWEEN 0 AND input_tokens),
 output_tokens bigint NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
 estimated_nano_usd numeric(30,0) NOT NULL DEFAULT 0 CHECK (estimated_nano_usd >= 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(day,model,pricing_revision)
);
REVOKE ALL ON public.dice_translation_usage_daily FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='dice_runtime') THEN
  GRANT SELECT,INSERT,UPDATE ON public.dice_translation_usage_daily TO dice_runtime;
 END IF;
END $$;
COMMIT;
