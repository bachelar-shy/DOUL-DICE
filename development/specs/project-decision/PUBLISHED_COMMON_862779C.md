# Published common project contract integration — 2026-12-06

Baseline: 862779cbc8b6d6e08e353c59503d369d33c01428 (integration/native-tasks-next). Prior feature head: 74c6c86. Merged actual published commit; no edits to main, A-H or K worktrees. Common UUID remains dice_tasks.projects(id), membership dice_tasks.project_members. Null is unassigned, never all. Existing module-owned typed links and native permissions remain authoritative.

## Changes and mount handoff
- Published common project registry/overview and project-context used from this branch; combined test no longer reads A-H working tree. Calendar/Mail remain explicit existing worktree inputs: DICE_CALENDAR_WORKTREE and DICE_MAIL_WORKTREE. No shared registry or authentication duplication.
- Project proposal remains local authorized candidate ranking; source and project membership, revision and native ACL revalidated on view/review; multi-project and unassigned/deferred supported. User confirmed Task creation uses existing native Task transaction and explicit category/metadata, not model output alone.
- createCommonProjectAssessment({service,client,budget,model,mode,approveSourceTransfer}) takes the SAME approved A-H SDK client and createAiBudget instance. No independent SDK initialization, API key, budget schema or quota. Assessor uses common kinds responses/decisions and common received/unavailable metadata and token usage; quota denial does not call the provider. Host must expose trusted shared runtime injection (createDoulAI currently returns provider/status only) and explicitly approve source transfer. No default external source transfer; project registry/roster not passed. DP12 shares the actual PostgreSQL call ledger between manual draft and project assessment using synthetic clients.
- New migrations: none in Decision; common ai-schema-v1.sql from A-H; Mail calendar handoff migration in Mail branch. Existing project decision / work advisory / reviewed task migration order unchanged.
- Combined recovery uses 163 synthetic tables and exact ordered SHA256 row digests, verifies new native private event and Task, budget usage and immutable ACL. No live data or production paired identity/key restore.
- Remaining: real Responses/Decisions SDK/provider validation and approved policy via A-H; no external network call in tests; host mounting for Calendar/Mail project directory and reviewed forms; Meetings typed native association adapter; authorized provider retries and full remaining REA cases. No claim of exact Lark parity or complete release readiness.

## Validation
120/120 unit tests; joint 29/29 PostgreSQL/Chrome groups incl DP12 K11 R02; existing native Tasks/common Project regression 37/37 incl authenticated Chrome; 163-table combined exact SHA256 restore.

## Integration gate
Use a separate integration candidate after all three feature branches are reviewed. Existing integration/phase2-rc has older common snapshot and host wiring, so reconcile it rather than treating it as the published common baseline. Do not overwrite shared server/HTML/auth/i18n/admin changes. Source transfer and operational release require explicit approvals. No production deployment, main merge, actual staff accounts, external sends, or paid inference in this increment.
