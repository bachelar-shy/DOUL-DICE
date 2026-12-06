# DICE Tasks integration — 2026-12-05

> **Accepted scope decision (2026-12-06):** [CURRENT_SCOPE.md](db-design/CURRENT_SCOPE.md) is the controlling implementation baseline. Develop a simple native PostgreSQL Tasks module first. Defer DOUL AX Domain Bridge, ontology, semantic mappings, enterprise person and multi-company models until after operational stabilization. Preserve stable IDs, explicit access scopes, source revisions and business history. The 29-table expansion study is historical reference, not a migration or release dependency.

> Architecture decision superseding prior sample pilot (2026-12-06): The old DOUL Task user and work records are disposable samples and will not be migrated. Use the existing DICE account ID directly and normalized PostgreSQL tables, not an independent Task SQLite or demo account registry. The former sample-pilot code is retained only as a behavioral test/reference and must not be deployed. See [database architecture candidate](db-design/DATABASE_ARCHITECTURE.md), [DDL](db-design/SCHEMA_CANDIDATE.sql), and [fixture tests](db-design/SCHEMA_TEST.sql). The target company password enrollment policy is minimum 8 characters with MFA; existing password-only login remains compatible during controlled transition. Native PG command implementation, source and project authorization, and production authentication remain release gates. Model interoperability is deferred, not a release gate.

Owner decision: integrate DOUL Task as a native DICE capability and use existing DOUL Auth (Keycloak/OIDC) as the central authentication provider. DICE remains the organization and product-authorization authority. Do not embed the existing Task web app or include supervision integration.

## Baselines
- DICE v0.0.26, commit 3df0b8c; Task 1.0.5 / AI 3.0.5, commit 58fcdb7.
- DICE currently has a PostgreSQL domain authority and SQLite password verifier; both remain untouched in production.
- Task uses a SQLite service with OIDC and subject-to-employee mappings. Retain the Python engine as a behavioral/AI reference only; native PostgreSQL is the new task write authority. No sample data migration.
- Separate integration branch. Use disposable synthetic fixtures only; never copy staff records or credentials into the repository.

## Milestones and exit criteria
| Milestone | Deliverable | Exit gate | State |
|---|---|---|---|
| M0 | Baseline inventory, feature mapping, UI rules and contract | Review all existing feature and regression obligations | Baseline recorded; full parity audit pending |
| M1 | OIDC client, reviewed identity mappings, session/revocation policy, native Tasks API contract | Signed-token/PKCE/state/nonce/issuer/audience, disabled-user and cross-account denial tests; no production account changes | TLS discovery, persistent mapping, fixture session revocation and delegation signature verified; production client and refresh pending |
| M2 | Native rail/navigation/list/details and core Task actions | Existing feature matrix, DICE shared UI tokens and KR/VI/EN, existing backend permissions, browser and visual tests | Native PostgreSQL core commands and authenticated API verified in isolated fixture; UI/admin parity pending |
| M3 | Chat-to-task, task request card, source links | Membership and privacy tests, request/accept/change/complete, retries and idempotency | Native PostgreSQL source and transactional stream checks verified; browser/UI parity pending |
| M4 | AI, quick-add, desktop and notifications | Existing AI review, date semantics, explicit registration, hotkey/installation on actual platforms, reporting | Not started |
| M5 | Data migration rehearsal, full regression and recovery | No lost/duplicated records, permissions verified, rollback tested, no release-blocking defects | Not started |
| M6 | Pilot, explicit production approval and cutover | Single authoritative writer, verified backup and restore, employee pilot, release approval | Not started |

## Parallel tracks
A architecture/contracts; B authentication and directory; C Task domain adapters; D native UI/UX; E chat integration; F AI and reports; G desktop; H QA, migration and release. Integrate only tested contracts; keep real data and production client credentials outside development.

## UI acceptance
Reuse the current v018 DICE rail, navigation state, typography, icons, common input/button/popover/modal and theme/localization components. Do not use iframe, duplicated app navigation, or separate Task login. Native Task views must preserve keyboard/focus/resize behavior and not regress chat/contacts. New Tasks-specific visual design is provisional until native browser screenshots and interaction tests are reviewed. Compare with the actual DICE baseline; no claim of Lark equivalence without separate evidence. Preserve fast Quick Add with explicit review before registration.

## Security and release
One DICE application session for native Tasks; separate IdP authentication session; browser/desktop login through OIDC authorization code + PKCE, not password forwarding. Validate identity at the trusted server boundary and map exact (issuer, subject) to immutable existing IDs. Never auto-link by name/email or import password hashes. Missing/ambiguous/disabled links fail closed. Task access is separately authorized by the Task domain. No shared admin credential or client-supplied identity override. Specify revocation and session behavior before production use. Existing local DICE auth is retained for isolated legacy tests and transition until cutover gates. No production realm changes, rollout, or data migration in M0/M1.

## Native PostgreSQL implementation ledger
See [NATIVE_POSTGRES_V1.md](db-design/NATIVE_POSTGRES_V1.md) for the active 13-table schema, core repository/API and test evidence. The native service is not deployed; no semantic-model runtime dependency.

## Parallel increment 01
See [NATIVE_POSTGRES_PARALLEL_01.md](db-design/NATIVE_POSTGRES_PARALLEL_01.md). Native PostgreSQL UI, preferences/deletion/batch recurrence, administrator project access, signed authentication assurance, draft review (synthetic provider), and desktop Quick Add source are integrated in the isolated development candidate. Production rollout, full parity and live authentication/AI activation remain gated. Domain-model application is deferred.

## Current milestone ledger (Level 1 and H track)
[LEVEL1_AND_MILESTONES.md](db-design/LEVEL1_AND_MILESTONES.md) supersedes prior milestone status rows and track naming; original M0-M6 identifiers are retained. Add independent H Decision Engine with [WorkDecision v0.1](decision-engine/WORK_DECISION_V01.md). Adopt Level 1 operational data foundations now; full semantic integration remains deferred.

## Parallel increment 02
See [NATIVE_POSTGRES_PARALLEL_02.md](db-design/NATIVE_POSTGRES_PARALLEL_02.md) for finite persistent recurring schedules, Level 1 attachment and child history, category administration, offline Decision Engine evaluation, 71 unit / 24 PostgreSQL / 2 browser checks, remaining gates and no production deployment.

## Parallel increment 03
[NATIVE_POSTGRES_PARALLEL_03.md](db-design/NATIVE_POSTGRES_PARALLEL_03.md) records A-H, v4 schema with 21 Tasks tables, independent requester tracking, server-side search/calendar, project lifecycle, identity/protocol fixtures, actual candidate package builds and isolated dump/restore. Verified 81 unit, 29 PostgreSQL and 2 Chrome checks. No production release, commit or push.

## Native Tasks v0.0.27 operating release
[NATIVE_POSTGRES_RELEASE_027.md](db-design/NATIVE_POSTGRES_RELEASE_027.md): verified v1-v4 schema and native Tasks installed, restricted runtime role, paired actual backup/restore rehearsal, existing service addresses and accounts preserved. 81 unit, 30 integration, 2 Chrome checks. AI/Decisions and new identity policy not activated; remaining gates explicitly listed.

## Browser session restoration v0.0.28
[NATIVE_POSTGRES_RELEASE_028.md](db-design/NATIVE_POSTGRES_RELEASE_028.md) records the scoped session fix and verified reload, transient error, revocation and sign-out behavior.

## Initial render session restoration v0.0.29
[NATIVE_POSTGRES_RELEASE_029.md](db-design/NATIVE_POSTGRES_RELEASE_029.md) records the first-paint sign-in visibility fix and delayed-response browser tests.

## Parallel increment 04
[NATIVE_POSTGRES_PARALLEL_04.md](db-design/NATIVE_POSTGRES_PARALLEL_04.md) records atomic reassignment, scoped manager authority, history replay, optional native OIDC/AI/desktop release connections, real candidate package builds and remaining verification gates. 87 unit, 32 PG and 2 existing browser scenarios passed. New optional services not activated; production remains v0.0.29.

## Common project contract and integration verification
[COMMON_PROJECT_CONTRACT_V1.md](../projects/COMMON_PROJECT_CONTRACT_V1.md) establishes the existing Tasks project UUID and registry as the common contract for A-K. The common registry, explicit Messenger links, project overview and scoped admin routes are implemented in this development branch. Existing Tasks data and aliases are preserved. Latest verified results: 90 unit/regression tests, 37 PostgreSQL scenario groups, browser tests for native Tasks, scoped project administration and two-user message-linked assignment through completion, and isolated backup/restore including the new project-link and AI-budget schemas. Shared AI reservation tested with 12 concurrent callers. Calendar, Mail and Meetings overview adapters remain unavailable until independently integrated and verified. Real SSO, external AI inference/benchmark, desktop updater/device acceptance, standalone document history and production release gates remain open. No production migration or activation.
