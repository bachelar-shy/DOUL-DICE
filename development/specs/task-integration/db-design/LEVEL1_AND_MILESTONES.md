# DICE integration milestones - Level 1 and Decision Engine

Current source baseline: 8c064aa, integration/native-tasks-next. Prior M0-M6 IDs retained. Operational DICE v0.0.26 is separate; no new Tasks schema deployed. All statuses refer to development unless specified.

## Scope decision
Apply Level 1 now: stable operational IDs, typed local references, user/project access boundaries, append-only versioned business history, original message/version references, file/version linkage only where an authorized source identity is available, independent task/assignment/deadline lifecycles. No requirement to build a domain ontology, canonical domain objects, graph or external domain-model server. Level 2-5 deferred. Parallel H track introduces a reusable advisory Decision Engine, starting with work decisions. H is not an operational write dependency. Failure must not break messaging, manual Tasks or the existing Responses path.

## Milestone ledger
| ID | Evidence already available | Remaining exit gates |
|---|---|---|
| M0 Analysis/design | scope, PostgreSQL plan, DICE UI and migration design, feature matrix, Level 1 architecture | exact remaining parity/REA evidence; acceptance criteria review |
| M1 Identity | existing DICE session, direct account IDs, OIDC fixture and assurance tests, password policy contract | production provider client, immutable subject link, enrollment/MFA, actual 8-char policy/screening, refresh/logout/revocation, failure/recovery |
| M2 Tasks | native PG core commands, 17 tables in v1/v2, real Chrome UI, templates, filters, favorites, batch recurrence, project administration | persistent recurrence, independent requester check, category/settings, assignment cancellation/reassignment, global pagination/search/filter/calendar, project sharing controls, complete parity |
| M3 Chat/task | pinned message revision, ACL and stream, private tasks, source masking | all two-user UI/card pathways, historical revision presentation, attachment/document version linkage, revoke/edit/recall and retention tests |
| M4 AI/desktop | draft review with synthetic provider, offline Task v3 contract, Ctrl+Space, cross-build | approved real Responses provider/quality evaluation, H shadow comparison, Quick Add UX, reporting, real Windows/macOS device, install/update/signing |
| M5 Level 1/QA | stable IDs, immutable event ledger, tests below | complete coverage incl child changes and identity lifecycle, versioned attachments/documents, authorized replay/reanalysis, runtime DB roles/defense in depth, load/concurrency/privacy, full regression, migration and backup/restore rehearsal |
| M6 Deployment | LAN and tailnet healthy, old production protected | verified candidate release, additive v1/v2 migration and runtime configuration, empty Tasks records with DICE user authority, backup/rollback, controlled staff pilot, acceptance and stabilization |
| H Decision Engine | v0.1 work question contract and offline score evaluator, six synthetic tests | approved provider adapter, model inference and comparative benchmark, optional shadow mode, review UX, diagnostics, rollout |

## Level 1 first increment
No new schema added: use existing task event JSONB envelope with explicit history_version=1, operation_at (the persisted row update time), initial state or before/after changed fields, separate assignment state snapshots, existing recorded_at and stable seq event ID. Only whitelisted fields. Source revocation continues masking content and event details. No AI guesses stored as canonical facts. Prior unversioned events are preserved, never retroactively fabricated. Task title/deadline/status/plan/deletion and assignment changes now traceable. Full subtask and file provenance, historical reconstruction beyond existing read limits, account/project identity lifecycle and legal retention/redaction remain explicit gates.

Verification: unit regression 61/61 including 3 new history tests; isolated PostgreSQL integration 20/20 including before/after title/deadline/status and distinct assignment state, event IDs and existing privacy/revocation tests. Prior Chrome 2/2 and desktop compile evidence from baseline 8c064aa; not rerun in this increment. No production migration or actual password change. H contract recorded in ../decision-engine/WORK_DECISION_V01.md; engine not yet implemented; no paid API calls. New local changes not committed/pushed in this iteration.

## Execution priorities and tracks
A native UI/chat; B task feature parity; C project/category/admin; D authentication; E Responses AI/Quick Add; F desktop/install/update; G Level 1 + security/QA/migration/operations; H independent Decision Engine.
First wave: A/B/C and G finish operational behavior and data history in parallel with D and H design. Next wave: real authentication + AI provider verification, H shadow comparison, device packaging. Final wave: full integration, restoration, controlled production rollout. H must have no mandatory network dependency on core operations; if the live benchmark is not yet accepted, leave Decisions disabled rather than delay a verified manual-task release. Do not deploy the retired sample SQLite adapter. No full Level 2-5 semantic integration in this release.

Offline H increment: provider-independent work-judgment module and six synthetic tests completed. No live inference or external call. This does not remove the original provider-integration blocker.

## Latest parallel increment 02
See [NATIVE_POSTGRES_PARALLEL_02.md](NATIVE_POSTGRES_PARALLEL_02.md). Schema v3 candidate (20 tables) adds persistent recurrence and pinned attachment versions; category administration, child event details and offline benchmark evaluator implemented. 71 unit, 24 integration and 2 browser checks passed. Live auth/AI, actual installer, document lifecycle and production migration remain pending. No full semantic model deployment.

## Latest parallel increment 03
See [NATIVE_POSTGRES_PARALLEL_03.md](NATIVE_POSTGRES_PARALLEL_03.md). Independent requester followup and assignment execution IDs are now linked; no inferred approval. v1-v4 schema and 21-table isolated restore verified. M1 actual provider and M4 real AI/device/update, M5 production restore/grants, M6 deployment remain open. H request/response validation is offline, not actual inference.

## Operating release v0.0.27
[NATIVE_POSTGRES_RELEASE_027.md](NATIVE_POSTGRES_RELEASE_027.md) records the verified manual/native Tasks production rollout. M2/M3 core and Level 1 operational foundation are now deployed; M6 core release completed, broader stabilization and remaining functionality open. M1 actual SSO, M4 live AI/device/update and H actual provider accuracy remain open. Standalone document lifecycle remains deferred.
