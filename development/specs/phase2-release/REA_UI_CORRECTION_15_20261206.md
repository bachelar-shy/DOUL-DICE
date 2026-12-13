# DICE — original UI comparison correction 15 (2026-12-06)

Existing integrated development worktree, feature/projects-monograph-intake, baseline 5b228f5. Previous changes preserved.

## Applied
- Performance hours adds a distinct illustrative cumulative planned-hours curve using current saved phase team allocation totals and inclusive forecast calendar dates. All phases require valid dates and a team plan tied to the current budget revision. Missing, stale or invalid plans remain unknown. No approved time-phased baseline or new ledger.
- Performance adds a project-level exclusion toggle based on the latest declared project billable flag. Unknown declarations remain visible. This is not an entry-level billing classification; no invented Activity/Overhead metadata.
- Budget directly opens the canonical phase schedule editor with the phase revision, separate from finance revision and finance writes. Manager authority retained. Schedule controls and phase navigation disabled while the fee editor is open. The direct shortcut's mutation path was not independently replayed in this round.
- Responsive native shared-Mail card now caps at 300px for mid-narrow desktop and 259px at narrow desktop. At 1000–1100px the message feed uses icons without saving a different preference. Existing authorization/revocation tested.
- No DB schema migration or production configuration change.

## Verification
Unit 190/190, Projects independent synthetic PostgreSQL/browser 50 grouped scenarios, integrated authenticated host 44 grouped checks, all exit zero. Restored database project/staffing/fee/intake/utilization data digests pass. Actual saved six-hour team plan plotted and keyboard/legend behavior verified. Unknown charge-class retained with filter enabled. Non-billable exclusion branch not separately browser-replayed.
Mail widths at viewport 1788/1600/1400/1200/1000: 607/607/497/300/259; original observed 607/607/500/300/259. Four widths match; remaining 3px at 1400. This is a geometry comparison, not full card equivalence.

## Remaining
Strict matched-original gate HOLD (218 states open, 41 components, 2 entitlement-blocked components, 114 evidence hashes verified). Existing source parity contract unchanged. Activity/Overhead schema and approval semantics, firm-wide utilization permissions/aggregation, contract intake automation, native separate composer window, remaining Budget workflow differences and paired source replay require further work. No production deployment, Git commit or push. Prior cycle13 archive is not current candidate.
