# Boram routine release handoff

Herdr supplies implementation and test results only. The protected deployment
operator owns confirmation, existing release approvals, backup, cutover and
live readback. The Feedback service cannot perform those actions. Use existing
noninteractive service access and the authorized operating probe. A missing
probe or approval holds the release. Never request an owner session, copy
browser cookies, grant roles or substitute a synthetic check for live evidence.

## Recompute before each stage

Run the trusted copy of `node tools/feedback-mcp/release-candidate.mjs` from
a clean release checkout under development. Feed a private JSON object on
stdin. Keep input, output, receipts and evidence outside Git under existing
operator access controls. There is no network client or deployment command.
The CLI reads Git objects and prints a manifest and next step. Nonzero exit
means hold. This is a consistency check, never a source of authorization.
Only the protected operator may supply the journal or validate its original
evidence. Do not give raw gate records to MCP or the model.

- Set `base` to the verified running artifact commit before cutover, `head`
  to the independently reconfirmed release tip, `version` to the next patch,
  `ticket_number` to one new fix and `verification_revision` to the revision
  from the verification transition. Preserve base on resume. Check the live
  pin is still base before switching and head afterward. Refresh the trusted
  tip independently each time. A local HEAD check cannot observe a remote move.
- The whole-tree diff permits one to three existing presentation files under
  development/apps/web/v018 from feedback.css, feedback-ui.js, panels.css,
  panels.js, conversation.css, navigation.css and navigation-ui.js. Only the
  exact version substitutions in package.json, package-lock.json and the
  phase2 releaseVersion literal in infra/run-pg-password-pilot.mjs are allowed
  alongside them. No launcher logic, dependency, test, server, DB, permission,
  credential or deployment-tool change qualifies. This automation patch itself
  requires separate review. Preserve all existing release and UX gates.
- The first run omits `journal`. Persist the returned manifest with the exact
  paths and SHA-256 hashes. Build from pinned blobs, never ambient or ignored
  files. Verify the built and served bytes against that manifest. Changed
  input or revision requires fresh review. Do not silently rebind evidence.

## Private journal

Append verified checkpoints to `journal.checks` in the order below. Each
object contains exactly `stage`, `manifest` (returned digest), `status`
(`pass`), `environment` (`operating`, the protected release process),
`at` (UTC ISO timestamp with milliseconds) and `ref` (sha256: followed by
64 lowercase hex digits of a distinct immutable evidence object). Use only
checks from the last 24 hours. Rehash and authenticate the originals in
the deployment gate. The CLI checks references and order, cannot authenticate
a user-authored journal, and never generates an approved record.

1. **presentation_review** adds `scope` equal to `presentation_only`.
   Independently inspect the entire diff. Paths cannot establish semantics.
   Reject auth, role, storage, data flow, network, secret, execution and
   release logic changes even in a listed file. Hold any uncertain scope.
2. **regression** and **ticket_test** record the actual pinned build's
   regression and ticket-specific acceptance results. Preserve separate
   fixture, device, cross-host and live classifications in the evidence.
3. **backup**, **restore**, **rollback_ready** require a coordinated write
   pause, fresh paired checkpoint via the existing backup operator, isolated
   restore verification per infra/README.md and verified prior artifact,
   configuration, gate pins and recovery procedure. Confirm snapshot coverage
   of all active domains. Hold if any are missing.
4. **deployment**, **health**, **authenticated_readback** each add `commit`
   and `version` from the operating observation. Use only the current
   authorized site cutover procedure. Never reuse the retired v024 scripts.
   Verify HTTPS health, live version, artifact inventory, anonymous denial,
   integrity and authenticated reproduction of the fixed behavior. A failure
   stops linkage. Follow the operator rollback procedure, restore prior pins
   and service, verify health and integrity, and reconcile before resuming.
   Never replay an uncertain cutover or restore data automatically.
5. At **verify_private_gate**, the existing gate independently verifies the
   originals, installs its startup snapshot and reconfirms the running build.
   Supply only the matching one-record projection as `journal.gate`, using
   the README release_gate schema. The evidence ID is `release:` plus the
   manifest digest. Use this release as first_fixed_version, both test refs,
   deployment and authenticated readback refs. Prior fixes and multi-ticket
   releases stay on the existing separate path.
6. Send only the returned selectors and a persisted operation UUID to
   **link_feedback_release**. Save the actual response as `journal.linked`.
   Obtain a fresh **get_feedback** response, retaining only ticket number,
   revision, status, deployed_version and packages as `journal.view`.
   Recheck the live pin and linked evidence on resume. Use the returned
   **complete_feedback_after_live_verification** selectors only with the
   separate completion credential, its own persisted UUID, truthful internal
   readback note and a reviewed reporter-safe summary. Retry identical writes
   only. A conflict stops the workflow for reconciliation.
7. Refresh the view. **confirm_completion_audit** requires the matching
   completion receipt, audit and single notification outcome. A resolved
   status alone cannot certify who closed it. Never send another completion
   to repair an uncertain response.
