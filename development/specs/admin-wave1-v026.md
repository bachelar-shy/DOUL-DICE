# Admin console development wave 1 — v026 candidate

## Source and scope
Development follows the v8 analysis ledger, which retains 87 obligations. No commercial-feature exclusion based on cost; commercial product implementation scope is not assumed. This iteration implements the core admin workbench and global messenger defaults. It is not a claim of complete Lark parity.

## Implemented and tested
| Area | Status | Candidate behavior |
|---|---|---|
| NAV01 | implemented_candidate | Organization/product top modes; grouped navigation. Full Lark menu parity remains open. |
| NAV02 | improved_candidate | Compact directory with department rail and table. Exact source geometry and additional columns open. |
| NAV03 | implemented_candidate | Search implemented for currently available authorized settings only. |
| MEM01 | partial_candidate | Row selection, existing status fields and compact layout. Additional personal/organization fields open. |
| MEM03 | partial_candidate | Atomic batch department reassignment; template import/export, batch offboarding not implemented. |
| MEM06 | implemented_candidate | Right nonmodal drawer, tabs, previous/next in filtered results, more-options reuse existing API permissions. Custom field tab explicitly unavailable. |
| MEM07 | partial_candidate | Basic profile and access status shown; extra identity/contact fields open. |
| MEM08 | partial_candidate | Existing department and job title shown in job tab. Managers/start date and richer profile schema open. |
| ORG01 | partial_candidate | Department details, member counts, rename and move. No new department groups/custom fields. |
| PROD01 | partial_candidate | Product settings mode has Messenger policy only; other products not represented as fake links. |
| PROD02 | partial_candidate | Organization-wide defaults and actual API enforcement; hard cap 100, no exceptions/moderator recall yet. |
| SEC04 | partial_candidate | Batch department changes and policy changes logged using existing audit; full activity audit not implemented. |
| I18N01 | implemented_candidate | New admin controls localized and browser-tested in en/ko/vi. New messenger policy error handling remains server enforced; source equivalence not asserted. |

## Contracts
- Existing admin employee POST endpoint accepts batch-department with members [{id,expected_department_id}] and explicit department_id (null for unassigned). 1–100 distinct employee IDs; role scope enforced server-side; stale department, invalid/unknown destination or unauthorized target rejects the entire transaction. Job title is preserved. Per-changed-member audit and notification.
- GET/POST /api/admin/messenger-policy require super_admin via existing roles capability. Optional v19 singleton stores policy revision, group_limit 2–100, independent sender-edit/recall allow flags and time windows (seconds, nullable). Compare-and-set revision prevents stale edits. Defaults preserve v18 behavior. Existing groups are not removed when the cap is reduced. Group capacity includes owner and applies to DICE group creation/member add, including groups created by meeting conversion; no distinct source group-type exemptions or exception precedence implemented.
- Message edit/recall recheck in room transaction. Sender-only rules remain; already committed idempotent requests remain replayable. Group owner/admin recall and exception rules are deferred. Candidate time window boundary is inclusive and maximum one year (31536000 seconds), independent design.
- v18 database without optional table uses existing defaults and returns available=false to policy admin. POST fails 503. Present but missing/invalid singleton fails closed. No release version or base schema migration is implicitly changed.

## Verification
- New integration: 9 groups passed, including two independent HTTP listeners, isolated PostgreSQL v19 and SQLite identity, all three languages and 393px mobile drawer.
- Unit: 34 passed. Prior regressions: locale 4, account lifecycle 8, admin/translation 6, room workspace 9, legacy browser management pass. UI-only final refinements have separate final locale/browser test records.
- Baseline comparison: 8 pre-existing source files changed, 4 new implementation/test files before this spec; other baseline files unchanged. Test artifacts and before-file copies are private evidence.

## Production release gate
Production stays on v0.0.25. No live policy changes, schema changes, credentials, sessions or employee data modifications. Before deploying: stage a fresh candidate, back up production PostgreSQL and identity SQLite, verify restoration in an isolated environment, apply admin-policy-schema-v19.sql transactionally, verify defaults, run smoke/negative authorization tests, and activate versioned assets/backend together. For rollback, retain v19 policy records and verify that any restrictive policy remains enforced; never silently roll back to v18 behavior if an active restriction would be lost. Do not drop the policy table as a routine rollback. Exact operational migration approval is separate.

## Remaining work
Invitation and import workflow, richer staff profile/typed custom fields, multiple departments and policy groups/Unit, custom roles and delegation, field/directory visibility, group exceptions and moderator recall, meeting administration, security/retention/quotas/audit/reporting and scope decisions (trusted parties, terminal/URL controls, workplace, subscription/AI resources). All remain tracked in v8; not implemented merely by adding a UI tab.

## Evidence
[private evidence directory]/development-v026-admin-wave1/implementation-progress.json, tests/, before/
