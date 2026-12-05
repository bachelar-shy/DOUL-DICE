# M0-M3 development evidence - 2026-12-05
Branch: integration/doul-task. DICE baseline 3df0b8c; DOUL Task baseline 58fcdb7. Source-only worktree, synthetic fixtures.

## Implemented
- M0: integration decision, baseline inventory, feature matrix, API contract.
- M1: immutable issuer/subject links; signed OIDC authorization code + PKCE; browser-bound one-use fixture session exchange; fixture-only routes. Real Keycloak client, approved employee mapping and production revocation not implemented.
- M2: native DICE rail, list/detail, filters/search, action/followup creation, deadline presets, completion/reopen, subtasks and replies; original Task domain action adapter. Remaining native edit/delete, hold, priority, calendar, recurrence/templates/saved views and complete feature parity are pending.
- M3: single/multiple chat message sources, participant-visible task cards, original message navigation, admin assignment, acceptance, proposed/approved deadline, completion status. Real-time durable events, nonfixture authenticated delegation and full production policy validation pending.

## Executed checks
- npm test: 46 passed, zero failed (including 12 identity/OIDC cases).
- dice-task-integration-preview.mjs: passed, access, ownership, source restrictions, replay, revision, lifecycle and replies.
- dice-task-assignment-preview.mjs: passed, multiple sources, assignment rights, acceptance, proposal, approval, revision and completion.
- browser-tasks-preview.mjs: passed on Chrome, native navigation, creation, subtasks, completion, source links, light/dark, KR/VI/EN; no page errors.
- browser-task-assignment-preview.mjs: passed on Chrome with two isolated browser accounts; no page errors.
- Screenshots captured: tasks-light.png, tasks-ko-dark.png, tasks-assignment.png in local fixture evidence directory. Full visual acceptance review not complete.
- Existing main, live DICE, live DOUL Task, DOUL Auth and staff data remain untouched. No production release, migration, merge or remote push. M4-M6 not started.

## Reproduce
Run from development with DICE_TASK_SOURCE pointing to an extracted source-only archive of Task commit 58fcdb7, DICE_TASK_PYTHON pointing to Python 3.14, DICE_CHROME_PATH pointing to installed Chrome. Execute npm test and the four preview scripts listed above with node. Optional DICE_TASK_EVIDENCE is a local screenshot directory. All use disposable synthetic databases. Do not use the live employee database.

## Continuation - 2026-12-05
- Read-only real DOUL Auth TLS/discovery check using existing company CA: issuer, S256, RS256, userinfo, logout endpoint verified. Existing mapping inventory: 18 links, no staff IDs exported or automatically matched.
- Persistent approved identity registry with optimistic revision, duplicate rejection, audit, live domain-account callback and linked fixture session invalidation. OIDC proof is checked on fixture API access; mapping disable revokes the existing token. Production Keycloak client, secure production callback, refresh/logout, authoritative account matching and actual PostgreSQL authentication cutover remain pending.
- Scoped Node RS256 request signer and Python verifier: bind approved identity/revision, audience, exact operation and SHA-256 request body; durable one-use nonce. Cross-language tests pass. Not yet connected to a live Task gateway.
- Native management: edit, two-stage delete, hold/resume, deadline change, followup/reclassify UI, priority/planned day, subtasks deletion, history, project favorites, templates, filters/sorting/compact view, calendar, archive/deleted pagination, batch recurrence and rule registration/first occurrence. Fixture worker runs bounded recurrence tick. Full legacy admin/oversight, organization/project mapping and all feature parity remain to be reviewed.
- M3: successful task mutations produce scoped DICE update notifications; active Tasks and chat cards refresh automatically. Preserve edit dialogs and nonempty reply inputs during background refresh. Independent authorized linked card rows keep links available even outside the archive page. Assignment completion and linked-deadline bypasses guarded; linked-task cancellation is deliberately blocked pending a coordinated cancellation policy.
- Final executed checks: npm test 49/49; API core, assignment and cross-language delegation scenarios 3/3; Chrome native tasks, two-account assignment with automatic refresh, and management/recurrence 3/3; no reported browser page errors. git diff --check clean.
- Visual inspection: 1500x900 calendar-management and assignment screenshots reviewed. Light/dark and KR/VI/EN baseline browser checks passed. Not a complete multi-platform visual review.
- Operations: integration worktree only; no merge, push, production deployment, employee data migration, live credential updates or Keycloak configuration changes. M4-M6 not started.
