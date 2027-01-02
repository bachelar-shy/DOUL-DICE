-- Root/admin-only one-shot provisioning. Invoke only after the broker has
-- validated the dedicated-synthetic-uat private profile and verified backup.
-- This script never grants runtime access and never inserts mailbox grants.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='30s';
DO $$ BEGIN
 IF current_user IN ('dice_runtime','dice_mail_runtime')
 THEN RAISE EXCEPTION 'Root migration/admin role required'; END IF;
 IF current_database() IS DISTINCT FROM 'dice'
 OR NOT EXISTS(SELECT 1 FROM public.dice_meta WHERE key='core_schema' AND value='18')
 OR NOT EXISTS(SELECT 1 FROM dice_tasks.schema_version WHERE version=4)
 OR NOT EXISTS(SELECT 1 FROM dice_mail.schema_version WHERE version=1)
 OR to_regclass('dice_mail.internal_office_uat_provision_receipts') IS NULL
 THEN RAISE EXCEPTION 'Internal Mail UAT schema/profile preflight failed'; END IF;
END $$;
SELECT pg_advisory_xact_lock(hashtextextended('dice-mail-internal-office-provision-v1',0));
CREATE TEMP TABLE office_uat_accounts(id text PRIMARY KEY,address text UNIQUE NOT NULL) ON COMMIT DROP;
INSERT INTO office_uat_accounts VALUES
 ('qa-01','qa-01@office-simulation.dice-uat.invalid'),
 ('qa-02','qa-02@office-simulation.dice-uat.invalid'),
 ('qa-03','qa-03@office-simulation.dice-uat.invalid'),
 ('qa-04','qa-04@office-simulation.dice-uat.invalid'),
 ('qa-05','qa-05@office-simulation.dice-uat.invalid'),
 ('qa-06','qa-06@office-simulation.dice-uat.invalid'),
 ('dice-uat-07','dice-uat-07@office-simulation.dice-uat.invalid'),
 ('dice-uat-08','dice-uat-08@office-simulation.dice-uat.invalid'),
 ('dice-uat-09','dice-uat-09@office-simulation.dice-uat.invalid'),
 ('dice-uat-10','dice-uat-10@office-simulation.dice-uat.invalid');
DO $$ BEGIN
 IF (SELECT count(*) FROM office_uat_accounts)<>10
 OR EXISTS(SELECT 1 FROM office_uat_accounts a LEFT JOIN public.employee_profiles p ON p.user_id=a.id AND p.enabled=1 WHERE p.user_id IS NULL)
 THEN RAISE EXCEPTION 'Exact ten enabled synthetic Mail profiles required'; END IF;
 IF EXISTS(SELECT 1 FROM dice_mail.mailboxes m JOIN office_uat_accounts a ON m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND m.remote_mailbox_id='office-simulation-v1:'||a.id WHERE m.owner_id<>a.id OR lower(m.address)<>lower(a.address) OR m.state<>'active')
 OR EXISTS(SELECT 1 FROM dice_mail.mailboxes m JOIN office_uat_accounts a ON lower(m.address)=lower(a.address) WHERE NOT (m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND m.remote_mailbox_id='office-simulation-v1:'||a.id AND m.owner_id=a.id))
 OR EXISTS(SELECT 1 FROM dice_mail.mailboxes m JOIN office_uat_accounts a ON m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND m.remote_mailbox_id='office-simulation-v1:'||a.id LEFT JOIN dice_mail.sender_identities s ON s.mailbox_id=m.id AND lower(s.address)=lower(a.address) WHERE s.id IS NOT NULL AND (s.verified IS NOT TRUE OR s.enabled IS NOT TRUE))
 THEN RAISE EXCEPTION 'Internal Mail UAT mailbox collision or sender mismatch'; END IF;
 IF EXISTS(SELECT 1 FROM dice_mail.mailboxes m WHERE m.authority='dice-uat-office-simulation-v1' AND NOT EXISTS(SELECT 1 FROM office_uat_accounts a WHERE m.provider='fixture' AND m.remote_mailbox_id='office-simulation-v1:'||a.id))
 THEN RAISE EXCEPTION 'Unexpected mailbox in Internal Mail UAT authority'; END IF;
 IF EXISTS(SELECT 1 FROM dice_mail.internal_office_uat_provision_receipts r WHERE r.profile='office-simulation-v1' AND (r.account_count<>10 OR (SELECT count(*) FROM dice_mail.mailboxes m WHERE m.authority='dice-uat-office-simulation-v1')<>10 OR (SELECT count(*) FROM dice_mail.sender_identities s JOIN dice_mail.mailboxes m ON m.id=s.mailbox_id WHERE m.authority='dice-uat-office-simulation-v1' AND s.verified AND s.enabled)<>10 OR EXISTS(SELECT 1 FROM dice_mail.mailbox_grants g JOIN dice_mail.mailboxes m ON m.id=g.mailbox_id WHERE m.authority='dice-uat-office-simulation-v1')))
 THEN RAISE EXCEPTION 'Prior provisioning receipt no longer matches exact scope'; END IF;
END $$;
INSERT INTO dice_mail.mailboxes(owner_id,provider,authority,remote_mailbox_id,address)
SELECT a.id,'fixture','dice-uat-office-simulation-v1','office-simulation-v1:'||a.id,a.address
FROM office_uat_accounts a
WHERE NOT EXISTS(SELECT 1 FROM dice_mail.mailboxes m WHERE m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND m.remote_mailbox_id='office-simulation-v1:'||a.id);
INSERT INTO dice_mail.sender_identities(mailbox_id,address,verified,enabled)
SELECT m.id,a.address,true,true FROM office_uat_accounts a
JOIN dice_mail.mailboxes m ON m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND m.remote_mailbox_id='office-simulation-v1:'||a.id
WHERE NOT EXISTS(SELECT 1 FROM dice_mail.sender_identities s WHERE s.mailbox_id=m.id AND lower(s.address)=lower(a.address));
DO $$ BEGIN
 IF (SELECT count(*) FROM dice_mail.mailboxes WHERE provider='fixture' AND authority='dice-uat-office-simulation-v1')<>10
 OR (SELECT count(*) FROM dice_mail.sender_identities s JOIN dice_mail.mailboxes m ON m.id=s.mailbox_id WHERE m.provider='fixture' AND m.authority='dice-uat-office-simulation-v1' AND s.verified AND s.enabled)<>10
 OR EXISTS(SELECT 1 FROM dice_mail.mailbox_grants g JOIN dice_mail.mailboxes m ON m.id=g.mailbox_id WHERE m.authority='dice-uat-office-simulation-v1')
 THEN RAISE EXCEPTION 'Provisioning readback failed or unexpected grants exist'; END IF;
 INSERT INTO dice_mail.internal_office_uat_provision_receipts(profile,account_count) VALUES('office-simulation-v1',10) ON CONFLICT(profile) DO NOTHING;
 IF NOT EXISTS(SELECT 1 FROM dice_mail.internal_office_uat_provision_receipts WHERE profile='office-simulation-v1' AND account_count=10)
 THEN RAISE EXCEPTION 'Provision receipt mismatch'; END IF;
END $$;
COMMIT;
