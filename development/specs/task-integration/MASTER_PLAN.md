# DICE Tasks integration — 2026-12-05

Owner decision: integrate DOUL Task as a native DICE capability and use existing DOUL Auth (Keycloak/OIDC) as the central authentication provider. DICE remains the organization and product-authorization authority. Do not embed the existing Task web app or include supervision integration.

## Baselines
- DICE v0.0.26, commit 3df0b8c; Task 1.0.5 / AI 3.0.5, commit 58fcdb7.
- DICE currently has a PostgreSQL domain authority and SQLite password verifier; both remain untouched in production.
- Task uses a SQLite service with OIDC and subject-to-employee mappings. Retain the Python service and its domain validation until a tested migration is justified.
- Separate integration branch. Use disposable synthetic fixtures only; never copy staff records or credentials into the repository.

## Milestones and exit criteria
| Milestone | Deliverable | Exit gate | State |
|---|---|---|---|
| M0 | Baseline inventory, feature mapping, UI rules and contract | Review all existing feature and regression obligations | Baseline recorded; full parity audit pending |
| M1 | OIDC client, reviewed identity mappings, session/revocation policy, native Tasks API contract | Signed-token/PKCE/state/nonce/issuer/audience, disabled-user and cross-account denial tests; no production account changes | TLS discovery, persistent mapping, fixture session revocation and delegation signature verified; production client and refresh pending |
| M2 | Native rail/navigation/list/details and core Task actions | Existing feature matrix, DICE shared UI tokens and KR/VI/EN, existing backend permissions, browser and visual tests | Native lifecycle, filters, calendar, recurrence, template and history verified; full legacy admin/feature parity pending |
| M3 | Chat-to-task, task request card, source links | Membership and privacy tests, request/accept/change/complete, retries and idempotency | Two-account automatic update verified; production gateway and authorization gate pending |
| M4 | AI, quick-add, desktop and notifications | Existing AI review, date semantics, explicit registration, hotkey/installation on actual platforms, reporting | Not started |
| M5 | Data migration rehearsal, full regression and recovery | No lost/duplicated records, permissions verified, rollback tested, no release-blocking defects | Not started |
| M6 | Pilot, explicit production approval and cutover | Single authoritative writer, verified backup and restore, employee pilot, release approval | Not started |

## Parallel tracks
A architecture/contracts; B authentication and directory; C Task domain adapters; D native UI/UX; E chat integration; F AI and reports; G desktop; H QA, migration and release. Integrate only tested contracts; keep real data and production client credentials outside development.

## UI acceptance
Reuse the current v018 DICE rail, navigation state, typography, icons, common input/button/popover/modal and theme/localization components. Do not use iframe, duplicated app navigation, or separate Task login. Native Task views must preserve keyboard/focus/resize behavior and not regress chat/contacts. New Tasks-specific visual design is provisional until native browser screenshots and interaction tests are reviewed. Compare with the actual DICE baseline; no claim of Lark equivalence without separate evidence. Preserve fast Quick Add with explicit review before registration.

## Security and release
Separate DICE, Task and IdP application sessions; browser/desktop login through OIDC authorization code + PKCE, not password forwarding. Validate identity at the trusted server boundary and map exact (issuer, subject) to immutable existing IDs. Never auto-link by name/email or import password hashes. Missing/ambiguous/disabled links fail closed. Task access is separately authorized by the Task domain. No shared admin credential or client-supplied identity override. Specify revocation and session behavior before production use. Existing local DICE auth is retained for isolated legacy tests and transition until cutover gates. No production realm changes, rollout, or data migration in M0/M1.
