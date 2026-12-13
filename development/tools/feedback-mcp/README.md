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
| POST /packages/link-release | link_release | evidence_id, ticket_numbers, commit, live_version. Returns released package metadata only. |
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
   Provision each approved write scope separately. A link-only connector needs no read access.
3. Install the MCP's pinned dependencies with `npm ci --ignore-scripts` in
   this directory. Launch `node server.mjs` via a stdio MCP host. Set
   `DICE_FEEDBACK_MCP_CONFIG` to a separate permission-0600 regular file with:
   `{ "api_origin": "<private HTTPS origin>", "tokens": { "read": "<token>" } }`.
   IPv4 loopback HTTP is accepted only for a same-machine test. TLS validation
   remains enabled; redirects are rejected. Optional distinct `progress`,
   `link_release` and `complete` tokens expose the corresponding tools; omit them for read-only.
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

## Release linking backlog

- Implemented the scoped link. PostgreSQL fixture execution remains pending.
- Boram owns full regression, deployment approval, provisioning and operating checks.

### Narrow provisioning and rollback

1. Only the existing deployment gate may install `feedback.automation.release_gate`
   in the private server runtime file. Restrict writes to the gate and give
   DICE read access. Keep that file, deployment permissions and raw evidence
   inaccessible to the MCP process, model and operator token. This is a startup
   snapshot. No API accepts approvals or changes this configuration.
2. Set `running_commit` independently from the verified running artifact manifest.
   DICE supplies the running version. Refresh the pin and records on every
   rollout or rollback, including same-version rebuilds. Omit the gate when
   the running source cannot be established. The API compares these values
   with the request and approval. It cannot attest the filesystem or inspect
   external evidence. The gate must verify passing tests, deployment and
   operating readback for that build and exact report set before installation.
3. Use the following synthetic shape. Use unique immutable evidence IDs, 1–50
   distinct approved tickets with the same first-fixed version, canonical
   versions without a leading v, lowercase full SHAs and 1–100 passing tests.
   Use short opaque nonsecret references only. They are retained in package
   history and audit. Never include credentials, paths, URLs or personal data.

```json
{
  "running_commit": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
  "records": [{
    "evidence_id": "synthetic-approval-1",
    "approved": true,
    "ticket_numbers": ["FB-20000101-0001"],
    "commit": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "version": "0.9.5",
    "first_fixed_version": "0.9.4",
    "tests": [{"status": "pass", "ref": "synthetic-test-1"}],
    "deployment_ref": "synthetic-deploy-1",
    "readback_ref": "synthetic-readback-1"
  }]
}
```

4. Add a dedicated expiring credential with only `["link_release"]` to the
   existing automation credentials. Put its unique token in the private
   MCP file under `tokens.link_release`. This can be the only token. Restart
   the server and connector under normal release controls. Call
   `link_feedback_release` with the four HTTP selectors and `operation_id`.
   A missing approval denies linking. Malformed gate configuration fails
   startup. The new scope grants no report reads, progress, completion,
   attachment access, SQL, deployment or manager permissions.
5. The operation creates one released Development Package under the gate's
   explicit approval, with default priority p2 and integration lane. It leaves
   report revisions, comments and notices alone. The existing Feedback lock
   covers package creation, audit and receipt. Matching retries reuse the
   package even with a different UUID. Changed evidence, archived links or
   overlapping manual packages for that version cause a conflict. Review
   those through the existing console. Check audit action
   `dev_package.automation_link_release` for the credential label, actor,
   approved set, build, evidence references and first-fixed version.
6. To disable, remove the link credential and gate records (omit the entire
   `release_gate`), remove the connector token and restart both. Revoke the
   scope before reverting code. Existing packages, audit and receipts remain.
   Revoking linking does not withdraw released packages. Archive an incorrect
   package through the existing authorized manual workflow before completion.
   No migration, grant or data deletion is required.

The recovered 0.9.4 source `14e521a70aba111e941e520d53f9523f54bc31bb`
was reconstructed after deployment and verified against 739 files and 22
original manifest entries. The original deployment SHA is unknown. The
0.9.4 mapping is labeled `post_deploy_reconstruction`. Never use that pin
for a changed candidate. For a later build that reconfirms those fixes,
retain `first_fixed_version` 0.9.4 and use the new build's own commit,
version, tests, deployment and readback. The existing separate completion
step still requires an authorized operating check and public summary.

### Worktree verification

Focused synthetic tests cover scope separation, invalid approvals, build and
ticket mismatch, retry conflicts, audit, reconstruction and separate completion.
The SDK in-memory test uses a mocked HTTP transport. A separate stdio smoke
check verified link-only discovery and invalid input rejection. The extended
PostgreSQL HTTP/stdio lifecycle test includes concurrent writes and audit
readback. It remains unverified here because the sandbox denied the CI Docker
socket. No real report, device, cross-host or production checks were run.
