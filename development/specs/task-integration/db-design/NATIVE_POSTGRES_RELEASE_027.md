# Native Tasks v0.0.27 operating release - 2026-12-06 local time

Owner instruction: implement and install the verified DICE integration increment rather than continue planning. Scope: verified native Tasks and Level 1 operational data foundation. No live AI inference, SSO cutover, credential policy change, or standalone domain ontology.

## Release verification
- Last Git baseline 8c064aa; working changes from the Level 1 and parallel increments, runtime grants and explicit enablement are locally retained. No new commit/push in this release.
- 81/81 unit tests; 30/30 native PostgreSQL integration scenarios including restricted runtime role; 2/2 Chrome user/admin scenarios. No new physical-device installer acceptance.
- Paired operating PostgreSQL and identity snapshot created, checksum verified and actually restored to a network-isolated container. Existing domain: 8 accounts (7 password credentials), 13 rooms, 38 messages, 6 attachments, 3 threads, 40 events. Identity roster, integrity, foreign keys and attachment bytes verified.
- The same actual restored archive was migrated through Tasks v1-v4 and explicit runtime grants; existing user/room/message/attachment/meeting record digests unchanged. Runtime role has no schema CREATE, audit UPDATE or item DELETE permission.
- Private release candidate copied from existing application and overlaid with 50 reviewed changed/new source files, matching the prior live baseline for replacements; candidate file digests verified. Existing dependencies and operating data preserved. Fresh paired backup while DICE application stopped. Atomic migration committed, existing record digests matched before migration, after migration and after startup. New Tasks data initially empty; one General category. No legacy sample import.
- Existing DICE LaunchAgent switched to candidate; old launch agent, original application and backup retained. Bounded startup and rollback path documented locally; rollback never deletes the new schema or newly entered work. Same original identity DB, PostgreSQL DB, listener, existing TLS ingress and meeting config. No active meetings during cutover.
- Live v0.0.27: loopback, trusted LAN HTTPS and tailnet HTTPS health all report database=true. /api/info advertises native Tasks and existing meeting/password login. Anonymous Tasks and admin APIs return 401. Five served HTML/Tasks asset digests match candidate. 21 Tasks tables, schema versions 1-4; scheduler enabled, no recurrence tick errors in recent service log. Real employee login not performed during cutover; authenticated workflow validated on isolated fixtures.

## Activated
Tasks native list and detail, private/project summaries, task registration/edit/complete/reopen, follow-up and separately linked assignment/requester tracking, recurring tasks (finite schedules; scheduler enabled), subtasks, templates, filters, calendar, source message and observed attachment versions, admin project/category/member and archive/reactivate, Level 1 append-only change history. No new UI parity claim.

## Not activated / remaining
- Decision Engine registry, offline scores and provider request/response contract are in deployed source. Not live inference; no Decisions or Responses provider activated. API flags correctly show native drafts=false. Existing DOUL Task production API configuration and services unchanged. Real authorized provider validation, cost/data controls and accuracy benchmark remain gates. No claims of model quality or 1,000-case evaluation.
- Actual DOUL Auth SSO, MFA/password policy and account changes remain deferred. Existing password verifier maintained.
- Existing connected clients may load updated web UI; test installers from prior increment are not deployable packages and not distributed. Real endpoint package, updater, code signing/device acceptance remain.
- Standalone document/version lifecycle, reassignment, complete cross-user/source UX and extended production monitoring remain. No Level 2-5 full semantic model.
- Production app source and private release evidence preserved locally; no destructive migration, unrelated service change or secret commit.
