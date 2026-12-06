BEGIN;
-- Immutable synthetic scanner results. Absence or non-clean verdict never grants file access.
CREATE TABLE dice_mail.attachment_scan_results(
 attachment_id uuid PRIMARY KEY REFERENCES dice_mail.attachments(id),
 verdict text NOT NULL CHECK(verdict IN ('clean','quarantined','unavailable')),
 engine_version text NOT NULL CHECK(length(engine_version) BETWEEN 1 AND 100),
 scanned_at timestamptz NOT NULL DEFAULT now()
);
CREATE TRIGGER attachment_scan_immutable BEFORE UPDATE OR DELETE ON dice_mail.attachment_scan_results FOR EACH ROW EXECUTE FUNCTION dice_mail.immutable_history();
REVOKE ALL ON dice_mail.attachment_scan_results FROM PUBLIC;
GRANT SELECT,INSERT ON dice_mail.attachment_scan_results TO dice_mail_runtime;
COMMIT;
