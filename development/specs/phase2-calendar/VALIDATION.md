# I increment 01 validation

Baseline 1b4a5ad; PostgreSQL 17; real Chrome headless; synthetic fixtures only.

| Test group | Result | Scope |
|---|---|---|
| I01 | PASS | Additive baseline; restricted module grants |
| I02 | PASS | Native identity and private calendar; replay conflict |
| I03 | PASS | Event creation and concurrent idempotency; admin denied |
| I04 | PASS | Timed/all-day, invalid date and exclusive range; unsupported recurrence rejected |
| I05 | PASS | Busy redaction, private event, read-only grant |
| I06 | PASS | Delegated edit, optimistic concurrency, version history |
| I07 | PASS | Internal invitation, independent RSVP, cancellation |
| I08 | PASS | Grant revocation and project membership |
| I09 | PASS | Route adapter actor and disabled account |
| I10 | PASS | Shared stream revision |
| I11 | PASS | Chrome create/edit, week/month, persisted reload and KR/VI/EN theme sample |

- Common unit regression: 81 passed, 0 failed, 0 skipped. Existing common code is byte-identical to main at increment creation. This does not establish full existing authenticated app regression.
- Combined synthetic database schema restore: core 18 and Tasks version 4, 21 Task, 8 Calendar, 19 Mail tables; initial users count 0. Network-none disposable container. No operating data or deployed migration.
- Test data only; no external mail or event invitation, paid service, new external account or production change. Raw local evidence is retained privately. Chrome tests are loopback module preview with a fixed synthetic actor, not full DICE authentication.

Remaining: see PLAN.md and backlog.json; no release or equivalence completion claim.
