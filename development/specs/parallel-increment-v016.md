# v0.0.16 parallel increment
Date: 2026-12-02. Private loopback fixture. Implemented and candidate-tested, not full original-parity or production certification.

## Delivered
- Durable plain-text scheduling: one pending message per account/chat, create/edit/cancel/send-now, transactional exactly-once insertion, restart recovery and membership/employee authorization at delivery. Removed-member jobs fail. Attachments, rich schedules, mentions and replies remain open.
- Account-scoped text/format/mention draft synchronization, CAS conflict handling and conditional clearing on send. Local attachment/reply context is not synchronized. Independent browser contexts tested, not native devices.
- Private archive, visible incoming-message reappearance, global important messages, jump/unflag. Archive is sequence based; if newer messages become hidden or recalled it may reappear.
- Expiring foreground presence/typing and private inbox, latest 100 visible incoming messages, read state and deep links. No OS push or persisted activity history. Activity expires rather than clearing instantly.
- Chat-specific automatic translation preferences and display. Deterministic provider browser test passed; actual local-model automatic translation speed/quality remains unverified.
- 48 independent Unicode reaction choices, recent selections, 20 distinct reactions per user/message. Full original catalog unverified.
- Authenticated bounded UTF-8 plain-text preview, TXT/CSV/TSV/LOG/MD/JSON up to 512 KiB. No PDF/Office preview.
- Department hierarchy moves, authorization, cycle/duplicate sibling checks and audit.
- Verified local SQLite backup, integrity/FK checks, SHA256 manifest. Running 6-hour agent, cap 12 snapshots, 4 GiB free-space guard; no automatic deletion, offsite storage or boot persistence.

## Evidence
- Full regression [private evidence directory] exit 0: 21 API and 19 browser scenarios passed. New tests workspace-v016.test.mjs, browser-workspace-v016.mjs, browser-activity-v016.mjs.
- Visual QA .data/v016-qa; prior file/hover behavior retained.
- REA static selected evidence ev_6e14fedc7e0a68892430de72bceda18c3f803223e9a8847a7260cef1ae42083a, 12000 nodes, 7819 relations. Controlled candidate schedule replay ev_9368d53c9b6f214e06dec78b4a96db227843bbe59c0a4e6c8b68bb51adbc3aaf, 10 actions plus initial state, completed/imported. No new controlled original GUI equivalence.
- Restore rehearsal .data/v016-qa/migration.json, schema10->11, 15 messages preserved, integrity ok, zero FK violations.
- Pre-release snapshot .data/verified-backups/v016/dice-2026-12-02T12-36-32-892Z-5de87136-df45-4821-96a9-ac50295b1fb1.sqlite, SHA256 537ab2321f11636da1575c0712955b920b08ac8f3daa747f916eede332c0ce7a.
- Deployed v0.0.16 HTTPS health/assets/browser smoke passed, including inbox, global important, translation settings, schedule control, admin departments and logout. No live message/settings edits. Schema11, 15 messages retained.
- First periodic schema11 snapshot verified; .data/verified-backups/periodic/status.json, SHA256 056cb15851cb7479d5d4ec109882830b79bad63b9390aa285d8da3ddbb5b92cc.

## Open
Full rich composer/@All, broader group history/policy, employee bulk import/granular RBAC, document/large-file/media support, transport/load tests, OS push, native/desktop installers and signed updates, service auto-restart, offsite/retention policy, actual-provider auto translation and original UI comparison. No all-track completion claim, production employee activation, public exposure, Git commit or push.
