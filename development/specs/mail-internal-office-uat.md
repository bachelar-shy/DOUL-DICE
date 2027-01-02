# Internal synthetic Mail UAT candidate

This candidate adds native DICE Mail delivery between the fixed synthetic office identities. It does not connect to SMTP, a mail provider, or external recipients. The existing Mail composer remains the UI. The candidate is not deployed.

## Gate and scope

The default is disabled. The normal private pilot runtime JSON may opt in only with these two non-secret fields:

```json
{
  "serverProfile": "dedicated-synthetic-uat",
  "mailInternalOfficeUat": "office-simulation-v1",
  "mailInternalOfficeUatActors": [
    "qa-01", "qa-02", "qa-03", "qa-04", "qa-05", "qa-06",
    "dice-uat-07", "dice-uat-08", "dice-uat-09", "dice-uat-10"
  ]
}
```

The broker requires the existing loopback pilot runner, the established dedicated test password policy, an enabled Attendance test config, Phase 2/native Tasks/project links, and only `:8444` workplace-test hosts. The Mail actor array must exactly match the compiled ten-account allowlist, in order. It is deliberately separate from `workplaceTest.accounts` so the leave test roster cannot broaden or constrain Mail scope. Any partial or different profile/flag/roster fails closed. The allowlist is compiled into `services/mail/internal-office-test.mjs`: `qa-01` through `qa-06` and `dice-uat-07` through `dice-uat-10`, each at `<exact-id>@office-simulation.dice-uat.invalid`; it never includes `minh`. Runtime feature wiring uses the validated private config boolean and does not read ambient environment variables.

The repo-side root operation manifest is `infra/mail-internal-office-uat-operation-v1.json`; it pins `core 18 / Tasks 4 / Mail 1`, exact synthetic actors, ordered additive migration and provisioning SQL, paired-backup ordering, and rollback semantics. The provisioning SQL is a distinct transaction, rejects non-admin runtime roles, validates all ten enabled profiles and collisions, uses a transaction advisory lock, records one durable receipt, and creates no mailbox grants. Runtime Mail grants remain unchanged except the already-reviewed delivery-table grants in the migration.

**Installed broker integration blocker:** the available single-lifecycle source authorizes only `test-preflight`, `test-deploy`, and `test-rollback`; its manifest is exact-keyed and has no migration operation field. Its `backupAndVerify()` precedes activation, but there is no callback between backup and activation for root-admin SQL. The broker implementation is outside this Git source and remains untouched. Do not execute these SQL files directly or through the application role. The broker owner must add this manifest as a root-only operation after `backupAndVerify` and before activation, then preserve existing lifecycle approval, receipt, and rollback checks. App rollback alone does not undo DB changes; restore the paired pre-operation snapshot only through the broker if database rollback is required.

Every To, Cc, and Bcc address must resolve to that fixed map. Delivery, inbox copies, sent copy, immutable versions, per-mailbox copy provenance, command receipt, and activity write in one serializable transaction. Replay of an identical actor/operation/payload returns the original result. A different operation cannot send an already-sent draft. Sent drafts use the terminal `sent` state as well as a timestamp, so they stay out of the draft list even after the feature is disabled. Recipient copies omit Bcc addresses except that each Bcc recipient sees their own Bcc entry. Replies are accepted only from messages with verified internal-copy provenance and reuse the conversation's per-mailbox thread key; unsupported sources fail closed. A self-recipient gets distinct Sent and Inbox message rows. Any exception rolls back all copies and the receipt. No worker or provider fallback is called.

## Disposable test procedure

The integration harness creates a randomly named `postgres:17-alpine` container with `--network none`, no published port, a tmpfs data directory, and a mode-0600 local Unix-socket bridge. It uses synthetic identities and removes the container in `finally`. The browser fixture binds only to loopback. It does not contact the DICE 8444 host. Run from `development/` on a host with Docker access and Playwright plus Chrome available:

```sh
npm run test:mail:internal-uat
```

Set `DICE_CHROME_PATH` if Chrome is not at `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. The harness applies the additive migration to the disposable database, provisions the ten fixed accounts twice to check idempotency, verifies rejected To/Cc/Bcc and `minh` addresses, Bcc privacy, one-shot replay, rollback after a post-insert database error, self Inbox/Sent copies, reply thread continuity, and hidden-recipient preservation in reply-all. It then sends through the existing native composer and opens the delivered message in the recipient's native DICE Mail UI.

The self-hosted CI runner deliberately has no Docker socket. `.github/workflows/hosted-checks.yml` runs the harness in a separate GitHub-hosted Ubuntu PR job, using that runner's disposable Docker daemon and the same network-none database bridge. It uses no workflow secrets, live DICE service, or deployment step. `npm test` includes the no-database allowlist and default-off gate tests.

## Test server application

The migration is `infra/postgres/mail-internal-office-uat-v1.sql`; apply it only after the existing Mail schema and before constructing the Phase 2 Mail service. Use only a disposable dedicated synthetic UAT database. Keep the three gate settings off elsewhere. This candidate has not run against an application database, the 8444 test server, or any deployed runtime.
