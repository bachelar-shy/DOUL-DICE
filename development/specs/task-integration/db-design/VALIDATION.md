> Historical 29-table candidate evidence only; not validation of the simplified operational migration. See CURRENT_SCOPE.md.

# Database candidate validation

Date: 2026-12-06 (Asia/Bangkok). Source baseline: existing integration branch 6b84716 and uncommitted predecessor sample implementation. This is local fixture evidence only.

- PostgreSQL 17 (existing Docker image), separate network-isolated container, no host port, temporary storage. Loaded existing compatibility-schema-v15.sql; created candidate dice_core (12 tables), dice_tasks (15), dice_bridge (2). No production connection or migration.
- Executed SCHEMA_TEST.sql: 19 positive/negative checks passed. Existing account FK, workspace/project isolation constraints, category scope, owner membership, completion timestamp, immutable subject binding, one current assignment, commitment authority, immutable deadline, exact source message room/version, source immutability, Action/Decision distinction, evidence and review for confirmed local mapping, same-tuple corrections, valid/known-time and retraction, append-only mapping, occurrence idempotency and command uniqueness. Transaction rolled back; zero task records remained. Container stopped on exit.
- Password-policy.test.mjs: three tests passed: 7/8 length, known weak password screening, MFA requirement, fail-closed screening, Unicode and max length, legacy compatibility and 15-char single-factor target.
- Candidate SQL has NO runtime grants. It does not prove RLS or API authorization, transactional concurrency, complete legacy feature parity, provider MFA/real compromised-password screening, legal retention, actual staff workflows, production data migration, or full DOUL v2.6 conformance. Those are additional release gates. No production schema, accounts, passwords, services or live Task data changed.
- Previous sample-pilot runtime config is explicitly blocked in the development runner. The older fixture adapter remains for behavioral reference.
