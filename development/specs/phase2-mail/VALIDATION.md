# J increment 01 validation

Baseline 1b4a5ad; PostgreSQL 17; real Chrome headless; synthetic fixtures only.

| Test group | Result | Scope |
|---|---|---|
| J01 | PASS | Additive baseline, restricted role and private mailbox |
| J02 | PASS | Mailbox-scoped provider ID, replay dedup, thread and search ACL |
| J03 | PASS | Initial import and inbox-only notification suppression |
| J04 | PASS | Private bot fixture publication and separate read states |
| J05 | PASS | Explicit mail state and stale revision |
| J06 | PASS | Transactional fixture card, rollback, Bcc excluded and replay |
| J07 | PASS | Member epoch, revocation and room restriction |
| J08 | PASS | Immutable draft, sender scope, recipient review, fixture queue/cancel, send disabled |
| J09 | PASS | Notification preference and actor recheck |
| J10 | PASS | Original source version immutable |
| J11 | PASS | Chrome inbox/read/draft, safe text, locales/theme and responsive bot card |
| J12 | PASS | Chrome single-target share picker and authorized recipient detail |

- Common unit regression: 81 passed, 0 failed, 0 skipped. Existing common code is byte-identical to main at increment creation. This does not establish full existing authenticated app regression.
- Combined synthetic database schema restore: core 18 and Tasks version 4, 21 Task, 8 Calendar, 19 Mail tables; initial users count 0. Network-none disposable container. No operating data or deployed migration.
- Test data only; no external mail or event invitation, paid service, new external account or production change. Raw local evidence is retained privately. Chrome tests are loopback module preview with a fixed synthetic actor, not full DICE authentication.

Remaining: see PLAN.md and backlog.json; no release or equivalence completion claim.
