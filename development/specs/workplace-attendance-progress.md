# Workplace Attendance phase 1 progress

## Intake and backlog

- Baseline `4b26419`, source 0.9.9. PRD and Attendance figure blob digests match `d51b70b`. The docs and release histories are separate from the requested implementation baseline.
- Implementer owns Attendance service, SQLite migration, shared web client, fixture tests and this trace. Independent architecture and acceptance reviewer assignment is pending.
- The bounded work covers the versioned contract, Attendance journal and projection, shared browser client, T01–T12 and the applicable 12C checks. All runs use temporary synthetic databases on loopback.
- Source observations and limits are in the handoff. The architecture proposal remains open pending independent review. No operations integration or architecture-dependent expansion is authorized.

## Contract and acceptance trace

| PRD | Candidate contract | Verification |
| --- | --- | --- |
| AT-01 | Effective-dated work locations, schedules, weekdays, holidays and daily overrides. Each record retains its effective snapshot. | T01, T09, T10 |
| AT-02 | Account and request ID scoped receipts with payload conflict detection. Database enforces one open segment per account. | T02, T04 |
| AT-03 | Account-scoped durable FIFO. The receipt and its server clock are authoritative for delivery. | T03, T04, T11 |
| AT-04 | Immutable raw and proposed/approved clocks. Show scheduled versus recorded minutes as a difference for review. | T03, T06, T07, T12 |
| AT-05 | Missing and unknown work remain visible. The next shift can start independently. | T05, T06, T09 |
| AT-06 | Selected segment or missing date, base version, proposed times and reason. One pending request per segment. | T05, T06 |
| AT-07 | Effective scoped primary or alternate reviewer, no self-decision, unassigned state. | T07, T11 |
| AT-08 | Approve, reasoned reject, requester withdrawal and append-only history. | T06, T07 |
| AT-09 | Transactional decisions and time evidence reconciliation, including late conflicting punches. | T02, T07 |
| AT-10 | Own and current scoped review, date/site/status filters and daily reconciliation export. | T08, T10, T11, T12 |

12C work items include PC 1366×768 and 1920×1080, mobile 360 and 390, KO/VI/EN and both themes, 44 px targets, keyboard focus and preserved list context, loading/empty/error/forbidden/offline states, normal one-action punch, exceptions, and 300-request performance with 285 replies within 2 seconds. The 12 integration table's four Attendance cases are covered by the Attendance trace. Later modules remain outside this candidate.

The fixture is implemented and automated evidence is recorded below. Independent module acceptance, reference equivalence and release readiness are pending.

## Read-only source and release lineage

- Candidate worktree starts at `4b26419` and `development/package.json` identifies 0.9.9. The supplied PRD and desktop, clock and review figures match their Git blobs at `d51b70b`.
- Local private source and activation receipts identify the installed web release as 0.9.14 at `fcd8b174dc37cc15a351e8c7ad62cb0e36ff7fda`, succeeding 0.9.13. The activation receipt records verified HTTPS and rollback preparation. The registered runtime package, server and web core files match that commit byte-for-byte. Its lineage and `4b26419` diverge at `b6ad082`; no rebase or release-line change was made.
- A fresh GET to the registered runtime's local `/health` was blocked by sandbox loopback permissions. Runtime receipts and file comparison are historical/deployed-source evidence. A fresh health result remains pending.

## Implemented fixture

- Explicit fixture-only `attendanceFixture` option, off by default, with an authenticated `/api/workplace/attendance` and a Workplace entry in the existing DICE shell. The same responsive browser client serves PC and mobile. The module provides today's work, records and corrections, reviewer and team views, daily reconciliation, and versioned settings.
- Attendance owns its SQLite schema, eligible schedules, locations and reviewer scope. Settings require explicit configuration permission and a version-checked write. Reviewer and export privileges are separate from system admin and Projects roles. DICE account status and department records mediate access. Review uses the captured and current department intersection. A designated alternate can act when the primary is unavailable or is the requester. Operators see their scoped unassigned queue.
- The append-only journal retains device and server time, request receipts, correction proposals and decisions, and local-day slices. Projections enforce one open segment and retain missing/evidence states. Delayed raw evidence arriving after an approval never replaces approved times. Schedule and location snapshots survive later changes. Work and breaks are unioned and elapsed time is expressed in whole minutes. The fixture assumes the Vietnam site timezone and uses a 60-second transport tolerance to identify clock evidence that needs review. No lateness, overtime, absence or pay rules are inferred.
- An account-scoped IndexedDB queue stores the punch fields and keeps them until an authenticated receipt arrives. The service worker caches static Attendance files for an offline reload. Confirmed browser context and draft forms are scoped to the session/account. A workplace outside the roster can be entered online as an account-scoped declaration, then selected without collecting coordinates.
- Attendance has zero integration dependencies on leave, common approvals, Calendar, Messenger, Projects, month close or payroll. The base DICE shell remains the identity entry point. Migration is additive with its own version and rollback uses the default-off option with the journal intact. The synthetic fixture also rehearses restoring a database snapshot and rerunning the migration.

## Automated evidence

Build under test is the working-tree Attendance candidate on `4b26419`. Fixtures use test identities and controlled clocks.

| Evidence | Expected and observed result |
| --- | --- |
| T01 | Office and field punch once per action. In/out each produced a receipt with server time. Real Chromium exercised the one-action controls and location exception. |
| T02 | Parallel requests mapped to one open segment and one check-in receipt. Exact replay returned the same receipt and payload reuse conflicted. A lost browser response was retried without a duplicate raw punch. |
| T03 | Device 07:58 and receipt 08:03 both preserved. Pending transmission preceded receipt, then delayed evidence appeared for review. |
| T04 | Two IndexedDB items survived a full offline shell reload, appeared only for the originating account, and synchronized FIFO to one segment. An injected IndexedDB failure displayed the correction path. |
| T05 | The prior day remained missing an end time and the next day's shift opened separately. A prior queued completed shift also replayed alongside a newer active shift. |
| T06 | A lone checkout kept its raw receipt. Approved check-in was separate from the absent raw check-in. Rejection and withdrawal left punches intact. SQL refused mutation of the journal. |
| T07 | Both arrival orders retained raw 17:08 and approved 17:05, showed a conflict for the reviewer and counted 485 minutes once. Approval replay and conflicting decisions were exercised. |
| T08 | Site A to site B produced one segment and one derived movement. A private declared location was unavailable to another employee. The route rejects coordinate fields and the browser geolocation policy is disabled. |
| T09 | 22:00–06:00 remained one 480-minute segment. Persisted date slices and the daily report yielded 120 and 360 minutes. Midnight still offered checkout. |
| T10 | Unassigned and historical raw evidence kept the original schedule/location snapshot. Future assignments, renamed location, holiday and daily override were exercised. Stale settings versions were refused. |
| T11 | Outside-team detail, list and export were refused. Self-approval was refused, alternate authorization was exercised, and transfer revoked old-team list/detail/export and decisions. Browser account switching hid pending records. |
| T12 | The daily file was scoped and excluded reasons and coordinates. 08:00–17:05 less 60 minutes was 485. Blank/unknown and numeric zero were distinguished. Overlapping segments did not duplicate minutes. |
| 12C layout and language | Chromium checked 24 combinations of 1366×768, 1920×1080, 360 and 390 px widths, EN/KO/VI and both themes. Primary punch controls were at least 44×44 px, visible and inside the viewport, and the page had no horizontal overflow. Synthetic desktop/mobile today screens and desktop reviewer detail were inspected visually. |
| 12C interaction | Chromium exercised keyboard detail entry, visible focus, required rejection reason, row focus, scroll position and date filter restoration, error vs empty state, permission denial at the service, replay and a CSV download. Correction, rejection and configuration drafts are scoped to the originating session/account. |
| 12C load | 300/300 responses within 2 seconds and 300 persisted raw punches with no lost or duplicate records. Isolated in-process handler p95 was 15.43 ms in the focused run and 28.77 ms during full-suite execution. This is local handler timing. Office-network timing remains pending. |
| Migration and rollback | A populated pre-Attendance fixture migrated additively twice. DICE IDs and membership generations were identical. Integrity and foreign-key checks passed. Default-off restored the original route surface while preserving SQLite Attendance evidence and core health. |

Run the following commands from the repository root.

- `node --test development/tests/attendance.test.mjs` — 16 passed.
- `node development/tests/attendance-browser.mjs --intercepted` — real Chromium over an intercepted synthetic HTTP handler, including service-worker cache fallback with all network requests failed on reload. The fixture and test also support actual loopback sockets with `node development/tests/attendance-fixture.mjs` and `node development/tests/attendance-browser.mjs` on a host that permits them.
- `cd development && npm test` — 456 passed, 23 failed with sandbox `listen EPERM`. The same 23 socket failures reproduced on the requested baseline. The archived baseline also had two source-path test bootstrap failures unique to the archive. The current suite had no failure absent from that comparison.
- `node development/tools/check-rea-gate.mjs development/architecture/rea-handoffs/workplace-attendance.json preflight` — passed. The architecture and release gates remain blocked by the open review and evidence entries.

## Remaining acceptance and release work

- Independent reviewer assignment, architecture decision, and comparative equivalent-workload evidence are pending. The recorded comparison measured only the DICE fixture. The separate service/native alternatives still require independent review before expansion.
- Independent T01–T12 and applicable 12C reruns on real PC and phones, actual network load and cross-host recovery, plus authenticated matching Lark Attendance/reference observations are pending. The figures are product design inputs. Required product comparisons and reference equivalence remain unverified.
- Release requires a fresh current-lineage candidate and health result, production identity/authorization and operational review, approved real schedules/reviewers, retention and privacy decisions, backup/restore/rollback and pilot authorization. The fixture remains default-off. No production data or service state was changed.

## Independent review follow-up on the implementation candidate

Neon's earlier frozen input received a HOLD. The 18-case defect-reproduction suite passed on that frozen input, where a pass denotes reproduction or a verified baseline. It hardcodes that snapshot and is preserved unchanged. The independent target suite ran against this worktree before changes with 7/9 passing. The 06:01 overnight checkout and the forged future clock failed. Added host regressions reproduced the cross-department grant refusal, orphan overnight checkout date, missing-date resubmission conflict and slash-route failure. The final dispositions below supersede the corresponding earlier fixture descriptions. Neon owns the frozen latest-input review. Codex1 owns release-line integration analysis.

| Finding | Disposition and evidence |
| --- | --- |
| DEFECT-PUNCH-01 | Already repaired on the resumed candidate. The insert names all nine columns explicitly. Normal punches, idempotent and concurrent requests, and the independent 300-punch check passed. |
| DEFECT-SNAP-01 | The older package omitted the SQLite DDL and host. Both are in this candidate. Pristine startup, populated migration, rollback, bearer expiry, origin denial, CSP and worker scope passed host verification. Packaging and independent verification of the next frozen input belong to Neon. |
| DEFECT-OFF-01 / SEC-03 | The host already returned authoritative expiry. The browser now replaces it only with a finite value and gives reconnect, sign-in and correction guidance on expiry. Chromium exercised full offline reload and recovery after session expiry. |
| DEFECT-SEC-01 | Future clocks beyond the existing 60-second transport tolerance return 400. Small positive skew uses server time. Delayed times are visibly provisional and withheld from the CSV's applied clocks, confirmed minutes and variance until review. Historical delayed check-in stays out of the live open-slot projection and unverified intervals do not materialize persisted daily slices. Delayed evidence and both clocks are kept without inventing an HR replay-age cutoff. Verified by forged-time, replay, review, date split and CSV tests. |
| DEFECT-OVN-01 | At 06:01 the open overnight interval still offers checkout. The captured overnight schedule and the next configured start determine continuation, while the next genuine shift can start separately. No overtime grace added. Independent T09 and T05 passed. |
| DEFECT-SEC-02A | Configuration and UI support explicit cross-department appointments and export grants scoped to named departments. Grants recheck active membership and the recorded department of each appointed account. Tested scoped cross-department export and the existing alternate and self-approval cases. |
| DEFECT-SEC-02B | The resumed candidate already restricted operator access to cases without a designated reviewer. Preserved that boundary and verified denial of assigned private details and daily data. The scoped unassigned queue passed. |
| DEFECT-SEC-02C | The current designated reviewer can resolve a transferred employee's pending correction. The former reviewer loses access. Former-department history and CSV stay protected. After resolution, only the authenticated deciding reviewer can replay the same receipt while still designated. Verified list/detail/decision/replay and daily restrictions. |
| DEFECT-OVN-02 | A 06:05 orphan checkout belongs to the prior scheduled overnight shift before the next scheduled start. For already mis-anchored missing check-ins, an approved prior-day correction can re-anchor the projection without altering the raw punch. Verified the new orphan path and original receipt retention. |
| DEFECT-OVN-03 | Prior-day spillover still contributes its date-sliced minutes while state derives from that day's own shift. The next scheduled shift shows no shortfall before it has a record. Verified 60 spillover minutes, Scheduled, and blank variance. |
| DEFECT-CONC-01 | Retrying a date-only missing-punch request after withdrawal or rejection reuses the audit segment. Pending or real punch evidence still blocks unsafe duplication. Verified both terminal decisions and a fresh resubmission. |
| DEFECT-CONC-02 | The SQLite Attendance connection waits on write contention. Host WAL was already configured. Mutation authorization is inside the transaction. The outbox schedules another drain when a punch lands during refresh. A competing SQLite connection and a held Chromium refresh verified both races. |
| DEFECT-OFF-02 | The worker canonicalizes both shell URLs, refreshes cached same-origin static assets on successful responses, and evicts older Attendance cache versions. API traffic bypasses the cache. Chromium verified a changed online shell and a full offline reload via the slash URL. |
| DEFECT-UX-01 | Today's status and receipt stay separate from yesterday's missing-checkout notice. Pending check-in offers an explicitly labeled checkout action and shows pending until acknowledged. An accessible discard removes same-interval dependent punches atomically. Verified past-day context, both queued punches, and no orphan send after discard. |
| DEFECT-UX-02 | Gateway HTML keeps its HTTP status and a recoverable error. A real fetch failure enables offline state. Expired offline capture provides sign-in and correction guidance without deleting the originating outbox. Chromium verified HTML 504, expiry and re-sign-in. |
| DEFECT-UX-03 | Reviewer history requires a recorded reviewer decision and excludes currently pending requests. Existing row focus, filters and scroll restoration passed. Browser verified pending list versus history and keyboard return to the original row and scroll offset. |
| DEFECT-TIME-01 | Evidence timestamps display seconds. The PRD fixes this fixture to Vietnam's site timezone. Generalized timezone support and HR rounding policy remain outside this pass. Verified exact requested durations and unchanged whole-minute fixture arithmetic. |
| DEFECT-SEC-04 | Host account header enforcement already returned 403 on wrong identity. Mutation authorization and receipt replay now use the same SQLite transaction. Verified wrong-account replay, reauthorization after transfer and write contention. |
| DEFECT-UX-04 | Added a tablet record layout, accessible inline discard, and a neutral shell before localized startup. Mobile and desktop tests passed, including keyboard confirmation. |
| DEFECT-HOST-01 | Host checks verified bearer 401, foreign Origin 403, account binding, CSP and Attendance worker scope. Fixture uses bearer auth. Production cookie and transport decisions stay under the release gate. |

The independent target suite passed 9/9 against the repaired candidate. Focused implementation tests passed 21/21, including 300/300 timed in-process punches with no admissions lost or duplicated. The full regression suite passed 461 tests and repeated the baseline’s 23 sandbox socket failures with no new failures. Chromium passed all 24 layout/language/theme cells and the expanded offline, queue, settings, and review scenarios over intercepted synthetic transport. Actual device, office-network, and production evidence remain outside this result. Architecture HOLD remains in force pending Neon and the separate release analysis.

## PostgreSQL pilot adapter contract for Codex1

The owner has authorized an early pilot after basic safety checks. This worktree implements and verifies the adapter against synthetic data. Codex1 owns host mounting, integration with the current release line, and release assessment. The SQLite fixture guard stays intact. The proposed ADR and applicable gates remain open.

- Use `createPostgresAttendance({ pool, pilot, authenticate })` from `development/services/attendance/postgres.mjs`. Keep `pilot` omitted or `{ enabled: false }` by default. Enabling requires `{ enabled: true, accounts: [...], configurators: [...] }`. Every configurator must be explicitly enrolled. The adapter copies the lists at construction. Its pool is owned by the host.
- Mount this adapter only in the existing authenticated PostgreSQL password pilot branch. `authenticate(req)` should verify the existing DICE session, enforce existing organization session expiry, and return the account ID and effective expiry as `{ id, expiresAt }`. Pass the authenticated request to `handle(req, { method, url, body })`, with the existing bounded JSON body reader as a callback. The adapter binds punches to `X-Attendance-Account` and rechecks current PostgreSQL employee status and Attendance scope in the domain transaction.
- Use `await adapter.admitted(req)` for identity-scoped capability discovery. A disabled adapter exposes no Attendance routes or capability. `await adapter.ready()` checks the applied Attendance schema and runtime grants before mounting. Existing host origin checks, CSP, static asset handling and CSV response headers remain the host's responsibility.
- Apply the Attendance-owned migration and scoped runtime grants using migration credentials in a synthetic database for verification. Roll back by disabling the adapter and retaining Attendance evidence and the client queue. Keep fixture and pilot data stores separate. This handoff does not request a production migration or release.

The adapter implementation and additive SQL are in this worktree. The existing pilot uses the non-owner `dice_runtime` role. The host should supply the earlier of the stored bearer expiry and the organization policy expiry when constructing the authenticated session result. Compile-time enrollment checks reject empty or wildcard lists. The adapter withholds admission until `ready()` has succeeded. The default-off route and capability require no Attendance database calls. The host integration contract above remains for Codex1 and the fixture guard was left intact.

### Adapter verification

- The asynchronous storage/auth adapter tests passed against a SQLite-backed query harness with injected PostgreSQL driver failures. They verified fail-closed startup, current account and role eligibility, allowlist directory filtering, pending correction transfer, export restrictions, changed-account rejection after body parsing, transaction rollback and receipt replay. Fixture and independent target tests passed alongside them, for 33/33 focused checks.
- Chromium also passed all 24 fixture layout, language and theme cells and the offline, expiry, review and receipt scenarios. The browser test now keeps its synthetic time across reloads independently of the machine clock. The full regression suite passed 464 tests and reproduced the baseline's 23 sandbox socket failures.
- The disposable PostgreSQL 17 scenario is `node development/tests/attendance-postgres-docker.mjs`. It requires the locally cached PostgreSQL image and starts a fresh loopback-only fixture. It exercises migration and restricted role grants, one-open-shift and decision contention, exact receipts, disable and re-enable preservation, and 300 concurrent punch requests. Docker denied access at the image preflight in this sandbox. No PostgreSQL database was created or changed.
- Production-compatible source is ready for Codex1's synthetic host integration. Actual PostgreSQL runtime acceptance, current release-line host checks and the independent architecture gate are still open. No host mounting, runtime configuration, production data or release state was changed.
