# dice — Parallel development master backlog
Baseline: 2026-12-02, v0.0.10, private synthetic preview. No DOUL Task or supervision-app integration. Lark/Feishu user-visible behavior is the reference; independent backend/transport. This document is a proposed execution backlog, not a claim of work started or parity achieved.

Priority: P0 critical defects and shared foundations; P1 core operational completeness; P2 extensions/production hardening. Status: OPEN, PARTIAL, BLOCKED, IMPLEMENTED, VERIFIED, PARITY-VERIFIED. Existing features with missing interaction steps remain PARTIAL. Each ticket needs original evidence or documented provisional contract, owner path, dependency, test and outcome. No claim of parity from candidate-only tests.

## P0 regression: actual @ mention
| ID | Task | Status | Acceptance |
|---|---|---|---|
| BUG-001 | Trigger candidate popup from typing @ in composer | PARTIAL | Typed @ opens member list without toolbar click; cancel/empty input safe |
| BUG-002 | Live name and alias matching, diacritics, Korean/Vietnamese/English | OPEN | Typed query narrows current-room members, no unrelated directory results |
| BUG-003 | Keyboard and pointer selection; IME-safe Enter, arrows, Esc | OPEN | Selection does not send draft; cancellation and focus restoration |
| BUG-004 | Stable ID-backed mention ranges; highlighted display | PARTIAL | Duplicate display names resolved by identity; edits/deletions update ranges; no false mention from plain text |
| BUG-005 | Recipient marker, mention filter, jump, real unread semantics | PARTIAL | Two users receive expected state; read/delete/recall clears correctly |
| BUG-006 | Mobile, multiple mentions, paste, room switch, draft/retry | OPEN | Desktop/mobile viewport and actual device/IME where available |
| BUG-007 | @All and allowed group/department mention | OPEN P1 | Server enforces role/recipient scope; no unauthorized fan-out |
| BUG-008 | Thread/edit/notification integration | OPEN P1 | Explicit behavior and permission tests, no spurious notification |
Existing evidence: apps/web/v010/social.js openMentionPicker only bound to mention-toggle, mentionIds extracts chosen IDs. tests/browser-social-v007.mjs clicks mention-toggle. services/social.mjs validates current membership and name text. Existing button support is not direct @ workflow completion.

## Independent workstreams
| Track | Priority | Work packages | Dependencies / boundary |
|---|---|---|---|
| R01 REA research | P0 | R01-1 official Lark/Feishu user + administrator manual catalog; R01-2 trace selected shipped UI modules and native boundaries; R01-3 controlled current-version original scenarios; R01-4 evidence ledger/coverage, unresolved gaps | Independent; one operator per real GUI; synthetic test group and consent only; no proprietary source or protocol copying |
| U01 UI/UX | P0 | U01-1 typography, spacing, list/message density and controls from redacted original evidence; U01-2 layout/resizing and hover/context/keyboard behavior; U01-3 desktop/mobile accessibility and KR/VN/EN; U01-4 shared tokens/component library | R01 contracts; no fixed panel proportions |
| C01 Composer | P0 | BUG-001..008; C01-1 inline rich text with lists/quote/links/code; C01-2 editing retains format; C01-3 persistent draft/retry and device synchronization; C01-4 emoji/stickers/screenshots | Stable mention and rich-content schema shared with group and media tracks |
| T01 Translation | P0/P1 | T01-1 language detection and per-user language settings; T01-2 auto translation/original toggle; T01-3 draft translation preview/send; T01-4 cache, limits, failure fallback, audit and privacy policy | Provider abstraction and synthetic/mock tests first; real message transmission/cost requires approved policy |
| M01 Media/files | P0/P1 | M01-1 image inline thumbnail/viewer/zoom/gallery; M01-2 upload progress/cancel/resume and larger files; M01-3 video/audio and PDF/Office preview; M01-4 folder, file history, quota, scanner/object storage | M01 interface; security scan/format validation; never execute untrusted files |

| G01 Group management | P0/P1 | G01-1 owner/admin/member roles, membership add/remove/leave, ownership transfer; G01-2 group name/avatar/announcement; G01-3 invite/member history and role rules; G01-4 sharing restrictions, mute, @All policy | Identity/permission contract from A01/A02; synthetic roles until approved |
| W01 Chat workspace | P1 | W01-1 thread subscription/replies/notification/share; W01-2 global flags, labels ordering, Done/archive, starred contacts; W01-3 search types/advanced syntax/result context; W01-4 message links, combined attachments/forward and chat tabs | G01/M01 permission contract; no deep links leak membership |
| A01 Admin Console + organization | P0 | A01-1 independent console shell and authorized entry; A01-2 org/department/team/position/employee directory; A01-3 invite/activate/deactivate/offboarding/reset, bulk import dry-run; A01-4 super/org/IT/auditor roles, scoped least privilege, device/session management | Shared identity & RBAC model first; do not expose personal message contents by default |
| A02 Policy/security/audit | P0/P1 | A02-1 permission matrix/server enforcement for all routes; A02-2 append-only admin audit, non-secret exports; A02-3 sharing/DLP, retention, data deletion, quota; A02-4 password/MFA/SSO policy, session revoke and security tests | A01 role contract; actual retention/external IdP/production data choices require approval |
| N01 Notifications & scheduling | P1 | N01-1 in-app notification center, mention/thread unread and deep link; N01-2 personal quiet hours, sound, DND; N01-3 durable schedule send/update/cancel/failure; N01-4 presence/typing/Buzz; N01-5 desktop/mobile push | C01/G01 event contract; P1 delivery adapter mocks until provider approved |
| S01 Service/infra | P0/P1 | S01-1 shared versioned API/schema, durable event cursors and reconnection; S01-2 production DB/storage choice, reversible migrations; S01-3 real-time transport, queue/idempotency, load and fault tests; S01-4 TLS, backup/restore drills, logs/metrics/alerts, deploy/rollback, key/secret hygiene; S01-5 update service and signed manifests | Keep fixture separate; no public exposure or real-account rollout without approval |
| P01 Desktop/mobile | P1 | P01-1 Windows/macOS packaged desktop UI; P01-2 Android/iOS native interaction and background sync; P01-3 secure session/outbox, push/deep link; P01-4 signed installer and authenticated auto-update/rollback, real-device QA | Stable API and permission contract; signing/OS provider accounts may require approval |
| Q01 Integration and quality | P0 | Q01-1 independently authored acceptance tests for each ticket; Q01-2 original vs candidate REA evidence, desktop/mobile/locale/IME; Q01-3 ACL/negative tests, two users, concurrency/retry/restart, schema/data rollback; Q01-4 visual and regression gates, release smoke; Q01-5 production-readiness gate | Runs continuously alongside every track; missing original comparison remains OPEN |
| X01 Optional advanced collaboration | P2 | X01-1 voice/video call, screen sharing; X01-2 polls, contact/group cards, custom stickers | Separate research and security/operations design; no expansion into DOUL Task, supervision, docs/calendar integration |

### M01 gallery continuity — B2.5 checkpoint (2027-01-01)

Regression confirmed by Boram's actual browser run: legacy full-history had both images and previous enabled; bounded 80-row candidate omitted the early image and disabled previous. Implemented metadata-only SQLite/PG cursor, bounded viewer paging, and cleanup changes are recorded in [the continuity checkpoint](../specs/media-gallery-continuity-v025.md). Status: IMPLEMENTED, candidate regression suite and real PG benchmark pending Boram host QA. No Lark equivalence or production readiness claim. Boram owns host QA, CI and any later merge/deploy decisions.

## Dependency and integration rules
- P0 immediately: C01 BUG-001..006, U01, R01, A01 shared identity/RBAC and console shell, A02 permissions/audit foundation, G01 membership model, T01/M01 provider-independent interfaces and S01 durable API/storage contracts, Q01 tests. These may run concurrently on disjoint paths.
- A01 owns account/org identity schema; G01 owns chat membership/roles; A02 owns policy and audit contracts; S01 owns shared migrations/event schema; feature modules use contracts and do not independently alter the same migration or common UI entry.
- After contracts are agreed, P1 modules can be implemented in isolation with fixtures before production policy/provider decisions. Integrate one bounded release candidate at a time, retain old versioned assets, rehearse backup/restore and keep current preview available.
- Each acceptance gate distinguishes implementation, candidate test, original parity, production readiness. No fake progress percentage or unverified completion.
- No request for routine user approval. Explicit decision gates only for real employee/production data, external provider billing/privacy, public exposure, identity/signing accounts or irreversible changes. Current task creates backlog only; no release or app change.

## P0 message-surface fidelity correction (2026-12-02)
User reported hover actions, emoji reactions, translation presentation and uploaded-file appearance differ. Reopen these as incomplete original-comparison obligations MP01–MP05, not additional cosmetic polish. Reference analysis/message-ui-parity-audit-20261202.md. v015 is an isolated candidate, not a release. Existing original group capture and official manual support a subset of behavior. Original full picker, file card and remaining modes need controlled test-specific evidence. Do not release as parity-complete from candidate tests alone; do not inspect active business chat. Use a known synthetic test conversation or self-note when a safe original UI session is available.

## 2026-12-02 v0.0.16 increment status
Implemented and candidate-verified bounded portions of R01, C01 draft synchronization, translation preferences, reactions, M01 text preview, W01 archive/global flags, N01 inbox/activity/scheduling, A01 department movement and S01 local backup, with Q01 regression. See specs/parallel-increment-v016.md. Remaining full parity, permissions, production data, media, transport, installers and OS lifecycle gates stay open. No all-track completion claim.

## FB-20261214-0006 Feedback Center badge

Implemented in the web widget. Rendering an active own-report detail acknowledges its pending completion notice through the existing owner write route. The badge uses the confirmed unread count and keeps manual retry available if the write fails. The in-process widget check and 11 feedback service tests passed. The synthetic Chromium regression was blocked by local sandbox restrictions on loopback and browser launch.

## P01-4 DICE Windows x64 private installer pilot

- Windows desktop owns WebView2 session continuity, user-initiated reload and clean exit, the signed catalog client, and the per-user NSIS swap.
- Existing desktop release routes and password-pilot authorization are the contract. QA uses synthetic artifacts and fixture trust settings.
- Track cross-build, portable verification, and actual Windows lifecycle evidence separately in [the pilot runbook](../apps/desktop/windows/PILOT.md).

## P08 Decision execution-context adapter pilot wiring — 2027-01-02

- Status: IMPLEMENTED, synthetic config/runtime and DOM regressions pass; real Chrome loopback regression blocked by sandbox `listen EPERM`.
- Added strict `off | internal_review` pilot configuration, authenticated Phase 2/project-host prerequisites, sanitized config preflight, and runner wiring. Phase 2's exact K v1-v8 schema and SELECT privilege readiness remains the activation gate.
- Added opt-in native Decision review metadata rendering for plan nodes, latest issues and latest deliverable revisions. Each request carries the current decision revision, reviewed project, exact object/revision, and fixed `purpose=internal_review`; UI validates metadata-only responses and shows unavailable/denied states.
- External provider, export, mutation, finance and workforce data are outside this view. Existing adapter remains read-only and project ACL scoped.
- Verification: 16 focused node tests pass, including default-off, invalid config, readiness, denial/stale/foreign behavior, provider non-invocation and synthetic UI metadata consumption. Chrome scenario is present in `tests/project-decision-review-browser.mjs` but could not bind local loopback here. Lark evidence and original/candidate comparison remain open; this is not parity or release acceptance.
