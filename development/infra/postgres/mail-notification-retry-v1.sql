BEGIN;
CREATE TABLE dice_mail.notification_retries(
 notification_id uuid PRIMARY KEY REFERENCES dice_mail.bot_notifications(id),
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 8),
 next_attempt_at timestamptz NOT NULL DEFAULT now(),
 last_outcome text NOT NULL CHECK(last_outcome IN ('retry','blocked','done')),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_retry_due ON dice_mail.notification_retries(next_attempt_at) WHERE last_outcome='retry';
REVOKE ALL ON dice_mail.notification_retries FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.notification_retries TO dice_mail_runtime;
GRANT UPDATE(attempts,next_attempt_at,last_outcome,updated_at) ON dice_mail.notification_retries TO dice_mail_runtime;
COMMIT;
