# Feedback automation access

Isolated v0.9.8 candidate based on 130c2603787587a015708c98dc881e9b951f7f31. The owner specified this DICE feature. No original Lark observation, equivalence evaluation or release acceptance is claimed.

## Backlog and implementation

- [x] Add a provisional super-admin tab to Admin Console → Feedback Center. Keep employee roles and all other settings in place.
- [x] Return only the provisioned functions, nonsecret labels, safe account IDs, expiry, manual and effective states and bounded usage information.
- [x] Apply durable restrictions under the Feedback transaction lock. Test denial, conflict, rollback, restart and image claim invalidation.
- [x] Exercise Admin Console startup and interactions in a synthetic DOM and the server request handler in process.
- [x] Review independent host PG17 evidence for scope, role, restart and image checks. Reproduce delayed package save navigation and guard the original tab.
- [x] Review the host's passing PG17 and Chromium rerun after the navigation fix.
- [x] Add the overlapping two-administrator scenario, audit details and localized audit action.
- [x] Run the expanded PG17 suite on the exact candidate. The unrelated regression failures were resolved separately in f4d7be6.

## Contract and assumptions

GET and PATCH use `/api/phase2/v1/feedback/admin/automation-access` behind the existing session, origin and JSON checks. PATCH requires the standard operation UUID and exactly `revision, enabled` with an optional simultaneous `label, scope` pair. Only active super administrators outside the service identities may manage access. The host rechecks the session before commit. An old revision returns 409. Refresh after any uncertain write. Repeated requests cannot toggle twice.

The existing governance and messenger singletons have fixed fields. The override uses one reserved `public.dice_meta` key, `feedback.automation.access`, with an event of the same name in `public.admin_audit`. No schema or scheduler change. Absence of both means no overrides. Once changed, a missing row, invalid policy, audit revision mismatch or database error prevents automation. Keep the row and audit together through backup and recovery. Loss of both is indistinguishable from an untouched installation.

A restriction follows the configured nonsecret label and scope across restarts. Maintain stable unique labels during private provisioning. A master pause preserves individual restrictions. Re-enabling only removes a restriction. The original dedicated member, credential, expiry, report, release and evidence checks still apply. Effective state is evaluated at refresh and describes function eligibility. Individual tickets may still fail verification. A disabled private configuration has an empty inventory. Nonstandard or secret-shaped account identifiers are masked.

Reads have no durable credential-specific timestamp here. Write receipts can replay without a new audit entry. Last use therefore stays unknown. The separate recorded change is the latest matching mutation by actor, label and action. Label reuse across rotations cannot establish use by a particular token.

Disabling a lease dependency (dedicated read, progress or image scope) or the master invalidates existing affected claims by generation. Progress while blocked cannot mint an image grant. Re-enabling does not recreate a grant. Existing 15-minute deadlines, revision checks, ticket allowlists and the private configuration remain upper bounds.

## Changed files relative to development/

| File | Purpose |
| --- | --- |
| services/feedback/automation-access.mjs | Summary, authorization, validation, transaction writes and request restrictions |
| services/feedback/postgres-host.mjs | Load policy inside the shared or exclusive Feedback lock |
| services/feedback/automation.mjs | Check and record the image claim generation |
| apps/admin/v016/admin.js | Localized action and stable event code in the existing audit log |
| apps/web/v018/feedback-admin.js | Tab, switches, error recovery and focus |
| apps/web/v018/feedback-ui.js | Korean and Vietnamese strings for English keys |
| apps/web/v018/feedback.css | Scoped table and switch styles |
| tests/feedback-access.test.mjs | Request handler, disk reopen, audit, denial, scope and claim tests |
| tests/feedback-access-ui.test.mjs | Synthetic Admin Console DOM interactions |
| tests/feedback-postgres-browser.mjs | Disposable PostgreSQL and browser scenario with fixture-local axe |
| specs/feedback-automation-access.md | Backlog, evidence and release notes |

## Verification from development/

Node v26.11.0. Dependencies were restored offline with lifecycle scripts disabled in both package directories. No production input was used.

```sh
npm ci --offline --ignore-scripts --no-audit --no-fund
(cd tools/feedback-mcp && npm ci --offline --ignore-scripts --no-audit --no-fund)
DICE_QA_FFMPEG=/opt/homebrew/bin/ffmpeg node --test tests/feedback-*.test.mjs tests/admin-v024-a11y.test.mjs tools/feedback-mcp/release-link.test.mjs tools/feedback-mcp/release-candidate.test.mjs tools/feedback-mcp/evidence-images.test.mjs
npm test
(cd tools/feedback-mcp && npm test)
node tests/feedback-badge-browser.mjs
DICE_QA_PG_VERSION=17 node tests/feedback-postgres-browser.mjs node_modules/.feedback-access-qa
for f in apps/admin/v016/admin.js services/feedback/{automation-access,automation,postgres-host}.mjs apps/web/v018/feedback-{admin,ui}.js tests/{feedback-access.test,feedback-access-ui.test,feedback-postgres-browser}.mjs; do node --check "$f" || exit 1; done
git diff --check
```

- Post-fix targeted tests passed 55/55. The tests use the actual Admin Console scripts at `?page=feedback` with linkedom, simulated fetch and focus. The in-process handler uses fixture login and a synthetic core. The host test reopens a disk-backed SQLite adapter that translates PostgreSQL syntax and omits advisory locks. These tests cannot establish PostgreSQL concurrency or real browser behavior.
- Post-fix sandbox suite passed 432/456. 23 failures were loopback listen EPERM and one was the missing pre-existing calendar editor250.log trace. The initial sandbox MCP run passed 24/25 with disposable Docker socket access denied.
- Browser badge stopped at listen EPERM. The PostgreSQL browser scenario stopped at Docker image inspection. Standalone Chromium and Chrome launches also failed. The browser fixture directory requires 320×180 synthetic.png, synthetic.jpg, synthetic.webp and a trusted local axe.min.js. Synthetic images were generated in ignored storage. The follow-up used the supplied trusted axe fixture and still stopped at Docker socket access. The independent host rerun below covers the browser after the navigation fix. Device and cross-host verification remain open.
- Syntax and whitespace checks passed.

## Browser navigation follow-up

Independent host evidence before the follow-up showed MCP 25/25 and full suite 453/455. The missing calendar trace and staffing UUID assertion were left untouched. Disposable PG17 passed the API, restart, scope, role and image scenarios. Chromium reached package management and then timed out waiting for Unknown in the English automation tab.

Adding a task reference updates the displayed count before saving. The browser test could enter Automation access with the package PATCH in flight. Its completion checked the current navigation generation against itself and reopened Packages. The original log did not include controller state, but a delayed response reproduced this exact loss of selection in the Admin Console DOM. The new regression failed before the guard and passed after it. Run `node --test tests/feedback-access-ui.test.mjs` for the five DOM cases.

The controller captures the initiating generation before awaiting a save. Only that generation can display completion, errors or navigate. The browser test checks PATCH success, persisted reference readback and the automation GET, retaining Enter, localized Unknown, switch, focus, effective state and accessibility checks. Package creation uses POST. Package link edits and automation edits use PATCH with the existing operation ID header. On failure the browser test records selection, panel state, response status and page errors without dumping credentials or request bodies.

## Audit and concurrent edit follow-up

The independent host's pg-browser-r2.log and postgres-browser.json recorded a successful PG17 and Chromium rerun after the navigation fix. The receipt contains 20 passing checks, including real EN/KO/VI switches, API enforcement, keyboard focus, accessibility scans, restart and image restrictions. MCP passed 25/25. These results predate the following audit changes and concurrency test.

The existing feedback.automation.access event retains revision, scope and enabled. It adds boolean before and after for the manual setting, plus the validated nonsecret credential label only on scoped writes. The existing audit screen displays a translated description alongside the unchanged event code. The exact previous-value comparison, role checks and transactional boundary remain in place.

The new disposable PG test logs in two distinct super administrators, reads the same revision in each session and submits different scope edits. A test transaction holds a shared Feedback advisory lock until pg_locks shows two distinct waiting writer processes. Releasing it must yield one 200 and one 409. The losing session reads the exact winning policy. The test counts exactly one additional audit event and checks actor, revision, label, scope and both booleans before restoring the fixture.

After these edits the targeted command above passed 55/55, including exact audit fields and all three translated action labels. The sandbox suite remained at 432/456 with the same loopback and missing fixture failures. The expanded PG17 run stopped at Docker socket permission denial before starting the fixture. Run the same browser command with a fresh output directory containing the trusted fixtures to verify the new checkpoint before pinning. No deployment or live data was involved.

## Rollout and rollback gates

Before any separately approved rollout, run isolated PG and browser QA with two concurrent administrators editing the same revision. Confirm one change and one conflict, durable restart, scoped service requests, expiry and no revived claims. Verify runtime access to metadata and audit, retention of the latest event and query latency on representative synthetic audit volumes. Review the current private handoff and release gates, verify backup and restore, and replace all serving instances together. Older instances ignore the override. No live inspection or deployment was performed.

For a manual reversal, restore the previous switches using a fresh revision and verify the resulting access. For binary rollback, first keep automation disabled at the private provisioning boundary under separate authorization. An old binary ignores the restriction and generation checks. Preserve audit and metadata, drain outstanding claims through their original deadlines and verify the intended private limits before any reactivation. Never clear the policy to repair an error.


## Independent integration checkpoint — 2026-12-14

The integration worktree is based on f4d7be6 and preserved the original uncommitted development worktree. All eleven original change files matched the SHA-256 snapshot before this documentation update. No production data or access settings were changed.

- Full development regression: 457/457 passed.
- Real isolated PostgreSQL 17 and authenticated Chromium: 21/21 scenario checks passed, including concurrent administrator edits, revoked claims, restarts, and localized UI.
- MCP package test command: 25/25 passed.
- Automated WCAG checks: zero reported violations across seven scoped snapshots; not a full accessibility certification.
- Evidence: private herdr-command/evidence/qa-feedback-integration-20261214/ (full-suite.log, pg-browser.log, mcp-suite-full.log, candidate-source-sha256.json, axe-*.json).
- Status: verified source integration candidate. Production rollout, production trust distribution, and private rollback/retention gates remain separate. Do not interpret candidate verification as a production deployment or activate any new permission.
