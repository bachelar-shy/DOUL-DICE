# DICE Feedback automation API and stdio MCP

Proposed workflow: Boram reads Feedback Center and the existing linked
Development Package, records triage / active work / verification, and records
completion only after authorized production readback. Herdr produces the
implementation and test evidence; this integration neither starts workers
nor deploys code. No direct SQL capability is exposed to MCP.

## HTTP contract

All paths start with `/api/phase2/v1/feedback/automation`. A dedicated
server-to-server bearer credential is required. DICE browser login tokens do
not work here, and automation credentials cannot use normal DICE endpoints.

| Method and path | Scope | Behavior |
|---|---|---|
| GET /tickets | read | Metadata only. Optional status, limit 1–50, cursor; use the returned next_cursor. |
| GET /tickets/:number | read | Ticket plus linked package IDs, release versions, commit hashes and pass count; description marked untrusted. No employee identifiers, private notes or attachments. |
| POST /tickets/:number/progress | progress | expected_revision, status (triage, in_progress, verification), note (internal). No completion notification. |
| POST /tickets/:number/complete | complete | expected_revision, package_id, full commit, live_version, readback_note (internal), public_summary (visible to reporter). |

Writes require a unique UUIDv4 Idempotency-Key header. Retry an uncertain
response with **exactly** the same key and payload; refresh the ticket after a
revision conflict. Completion requires a ticket in verification and an
existing linked **released** package with passing evidence, matching commit
and the DICE instance's live version (an optional leading v is normalized).
The completion scope is only for an authorized operator who has actually
checked the behavior on that build. The API checks package/build consistency;
it does not independently witness the browser check or authorize rollout.
Record an earlier first-fixed version separately in the readback note when a
current release reconfirms the fix. No-code outcomes and duplicates are left
to normal console workflows. A successful completion atomically writes the
ticket, public response, completion notice flag, audit event and idempotency
receipt using the existing Feedback transaction.

## Provisioning (off by default; no migration)

1. Review in a disposable environment. Provision a dedicated ordinary member
   identity for the connector, not a reused employee, triage or admin account.
   Disabling the identity blocks API use.
2. In the existing private DICE runtime file, set `feedback.automation` only
   after approval. Shape: `{ "enabled": true, "credentials": [...] }`.
   Each credential has `actor_id`, unique nonsecret `label`, `sha256`
   (lowercase hash of a cryptographically random base64url token, at least 32
   random bytes), `scopes` and ISO `expires_at`. Keep all tokens outside Git,
   chat, command history and application logs; store only digests serverside.
   Grant read first; separately approve and provision the two write scopes.
3. Install the MCP's pinned dependencies with `npm ci --ignore-scripts` in
   this directory. Launch `node server.mjs` via a stdio MCP host. Set
   `DICE_FEEDBACK_MCP_CONFIG` to a separate permission-0600 regular file with:
   `{ "api_origin": "<private HTTPS origin>", "tokens": { "read": "<token>" } }`.
   IPv4 loopback HTTP is accepted only for a same-machine test. TLS validation
   remains enabled; redirects are rejected. Optional distinct `progress` and
   `complete` tokens expose the corresponding tools; omit them for read-only.
   Never expose the route on a public proxy. A remote/Dot connection is a
   separate deployment choice and is not installed by running this script.
4. Existing console continues to operate; disabling the setting and revoking
   the tokens disables only the new path. Review the scoped read log and
   Feedback Center audit history during the pilot.

## Verification

From this directory, run `DICE_QA_PG_VERSION=17 npm test` on the Mac mini
development host with the existing isolated CI Docker bridge. The test uses
synthetic accounts and data only; it initializes a real stdio MCP client,
runs DICE HTTP against isolated PostgreSQL with the existing Feedback schema,
and verifies reporter-scoped result and audit readback. No production
credentials, attachments, data or restart are required.
