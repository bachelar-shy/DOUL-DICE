# Internal synthetic Mail UAT candidate

This candidate adds native DICE Mail delivery between the fixed synthetic office identities. It does not connect to SMTP, a mail provider, or external recipients. The existing Mail composer remains the UI. The candidate is not deployed.

## Gate and scope

The default is disabled. The Phase 2 runtime enables the feature only when all three startup values match exactly:

```sh
DICE_MODE=pilot
DICE_SERVER_PROFILE=dedicated-synthetic-uat
DICE_MAIL_INTERNAL_UAT=office-simulation-v1
```

Any partial or different combination makes runtime construction fail. The allowlist is compiled into `services/mail/internal-office-test.mjs`: `qa-01` through `qa-06` and `dice-uat-07` through `dice-uat-10`, each at `<exact-id>@office-simulation.dice-uat.invalid`. It never includes `minh`. Provisioning inserts only missing fixture mailboxes and verified sender identities under the dedicated authority; it never updates an existing row or changes mailbox grants. The delivery service also checks exact actor, mailbox owner, authority, remote mailbox key, and sender address.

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
