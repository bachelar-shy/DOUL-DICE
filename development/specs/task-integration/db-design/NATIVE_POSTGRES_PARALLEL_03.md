# DICE native Tasks - parallel increment 03 (A-H)

Development branch integration/native-tasks-next; last published baseline 8c064aa. Changes from increments 02 and 03 and the Level 1/Decision Engine foundation remain in this worktree. Existing production v0.0.26, legacy sample adapter disabled. No production data, authentication or runtime configuration changes.

## Implemented and verified

| Track | Result |
|---|---|
| A | Native view filters authorized records before pagination; search, type, assignment scope, sort, calendar date and month. Calendar counts from the filtered dataset rather than the current page. Restricted source title masked before matching/sorting; source-room and linked-item cards queried independently of current page. Bounded 5,000 candidate records, explicit failure beyond cap, room source-card cap 100. |
| B | Schema v4 adds requester_checks, mapping one assignment to a separate private requester-owned followup item. Requester uses existing check deadline preset; requested assignee deadline and negotiated committed deadline are separate. Atomic creation with source references, independent check/recheck/completion and stable IDs. No inferred approval from completion. Requester cancellation / assignee decline commands preserve old assignment and execution history; terminal cancelled/declined execution cannot resume, requester tracking remains explicit. Reassignment as an atomic replacement workflow is not implemented; legacy existing assignment rows are not fabricated or retroactively paired. |
| C | Administrator project rename, archive and reactivate with optimistic revision, reason and before/after audit. Project code immutable. Existing records remain readable by authorized members; archived project blocks writes and new tasks. UI and API tested. Existing super_admin boundary retained; scoped manager authority and full policy settings remain pending. |
| D | Native identity binding contract validates trusted verified OIDC login result, issuer/subject, immutable DICE account ID, link revision, expiry and active account. Recheck rejects stale/disabled bindings; no separate legacy Task identity needed. Synthetic tests only: no real provider client, production session integration or new password policy activation. |
| E | Local normalized exact-title duplicate suggestions in authorized own active tasks in same category/type, max five per draft; review cap 1,000 candidates explicitly flagged. Existing task contents not sent to provider. No auto suppression, merge, create or change. Current provider remains synthetic; actual AI inference not verified. |
| F | Actual macOS arm64 app ZIP (ad-hoc signed) and Windows x64 NSIS installer built using existing scripts and test-only https://dice.invalid origin, candidate version 0.0.27. Output retained in the protected local candidate directory; no staff installation, signed release, notarization, updater or distribution. |
| G | Applied v1-v4 to disposable PostgreSQL fixture, 21 Tasks tables. Actual custom-format pg_dump and pg_restore into distinct fixture DB in same disposable container. Verified row counts and full-row comparison digests across all 21 tables, restored repository readiness, access checks, search and immutable events. Not a rehearsal against production snapshot, production privileges or paired real identity data. |
| H | Pure provider request and named predicate-response validation; partial/refused answers remain unavailable, invalid/duplicate names or probabilities rejected, 8-question ruleset. No network transport, credentials, real model output or live provider validation. Earlier remote provider command blocker remains; only approved integration path may enable actual provider. |

## Evidence
- 81/81 unit and regression tests.
- 29/29 PostgreSQL integration scenarios, plus 2/2 Chrome user/admin scenarios with real local PostgreSQL; search beyond page 1, calendar totals, assignment/check separation and cancellation, revoked source search, archive/reactivation, duplicate review, restore. Existing offline DOUL Task v3 three-language fixture passed. Browser tested search, source-file display, category admin, project archive and KR/VI/EN; full two-user assignment browser flows still pending.
- macOS archive SHA-256 2b38ab7d80d9e0cd63c76e38f2549ab7fcf9f964eec47dc88dc69b661520be6f; Windows installer SHA-256 ad7772e62e5b13b964a3affa3992a5bf7b63484402a97c2335b041ac86e571ad. Candidate artifacts only, non-operating URL.
- Live loopback, trusted TLS LAN and tailnet health all report v0.0.26 and database=true. Test container removed by fixture cleanup.
- Working changes stored locally; no commit or push in this increment.

## Remaining release gates
A/B: full two-user/browser source cards and assignment lifecycle, explicit reassignment, cross-scope result performance and cap policy, broader parity and real timer test.
C: scoped manager/admin roles and remaining settings, retention/governance.
D: actual DOUL Auth client/provider mapping, MFA enrollment, real minimum-eight password policy and screening, login/session refresh/revocation and rollback. Do not lower production password-only validation.
E/H: live approved Responses/Decisions transport, quotas, privacy, real labeled KR/VI/EN comparative benchmark (target 1,000 cases), review UX, shadow evaluation. Do not allow H to block core task operation.
F: approved endpoint, real Windows/macOS device install and shortcut/IME tests, signing and verified updater/rollback.
G: standalone document revision links, runtime DB grants and production schema compatibility, paired backup/restore and rollback rehearsal, controlled v1-v4 deployment. Level 2-5 full domain semantics remain deferred.
