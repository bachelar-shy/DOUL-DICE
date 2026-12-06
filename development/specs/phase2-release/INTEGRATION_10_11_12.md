# Phase 2 integration candidate (rounds 9-12)

Status: **draft candidate; not production approved**.

## Implemented and checked
- Round 9 feature commits: Calendar finite owner-scoped ICS export and attendee check-in; conservative Google/Microsoft change-page plans. Mail Gmail/Microsoft change-page plans and per-recipient unknown-delivery reconciliation. Decision bounded synthetic reference evaluator. No live provider integration.
- Round 10: injected, authorized, bounded read-only provider transport; actual provider credentials and network access remain disabled. Synthetic reader tests are part of the merged unit suite.
- Round 11: separate integration branch merges all three feature commits. Host capability-gated routes and UI wiring reuse native login/session; typed card markers do not include mail body and subject. The merged module route integration test exercises actor, operation key and native source ACL boundaries. Host mounting code is present but new authenticated end-to-end browser flow is not proven.
- Round 12: release-preparation only. Existing baseline/core and Tasks backup/restore regressions pass. Full Phase 2 backup/restore and operational migration remain required.

## Installation and migration contract
Do not apply these scripts to production. The tested disposable combined schema order is in development/tests/postgres-project-integration-v1.mjs. The candidate depends on the common project registry, overview, and projects-links schema from the A-H working tree; these have not been vendored or merged. Their read-only snapshot hashes are recorded in EVIDENCE_09_12.json. The new core card read grant must be reviewed along with the runtime role and publication transaction privileges; do not grant mailbox-content read to the common chat role. Enable the host only after complete schema readiness and authenticated integration acceptance. No provider, scheduler or worker is activated by this candidate.

## Mandatory release gates
1. Commit and reconcile A-H shared contract and K native execution implementation. Resolve overlapping files without overwriting either worktree.
2. Prove integrated password/DOUL Auth browser navigation, calendar/task handoff, Messenger card viewing, Mail Assistant deep link, revocation invalidation, responsive measurements, locale and theme. A new authenticated host test-generation tool call was blocked; this gate is still open.
3. Verify provider credentials via approved test connections, cursor persistence, bounded sync, retries and delivery safety. No actual mail send or paid inference has occurred.
4. Run full Phase 2 migration plus isolated backup and restore with row hashes, privileges, encryption keys, identity roster and rollback. Current recovery regressions are not the full Phase 2 proof.
5. Resolve unmatched reference cases and verify the remaining conditions of subset-linked cases, security review, then obtain release approval before main merge, production deployment or desktop installer/update.

## Evidence
See EVIDENCE_09_12.json for precise scope and counts, and the feature branch increment records for case-level acceptance. Case coverage is not overall completion percentage.
