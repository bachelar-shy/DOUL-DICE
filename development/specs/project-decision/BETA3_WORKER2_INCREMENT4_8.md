# Worker 2, beta.3 increments 4-8 handoff
Baseline: 13f912637be77c5c8c73ca57a21fe3e771dd679a (integration/web-beta).
Scope: module-owned implementation, isolated synthetic PostgreSQL and Chrome validation, no production mail, provider calls, production migration, main merge, shared host edits or deployment.
Status: all five planned development/verification stages were processed continuously; bounded supported features are implemented, not every original feature or equivalence criterion. Lead owns merged integration/production approval.

## Implementation
- Human-reviewed individual obligation -> native private Task for current action/followup only. Explicit human review, existing-work acknowledgment, exact source/project/category/review revisions, native task creation and handoff in one transaction. Unique advisory/item receipt prevents second creation; same operation replay returns existing native task. Item cannot be edited after handoff. Task identity returned only under current native Task ACL; no duplicate task master, automatic assignment or AI API invocation.
- Existing general handoff remains compatible. Review UI shows each item's handoff and disables mutation; authorized handoff uses current risk and obligation packet. Unassigned project review and other workflow variants still need lead acceptance; no synthetic approval of original UI parity.

## Lead migration
Apply project-obligation-task-handoffs-v1.sql after project-obligation-reviews-v1 and project-reviewed-task-handoff-v1. Existing authenticated route and service guard accept optional obligation:{id,revision}. No separate approval/identity system. Merge after independently verifying the native Task owner/rights and existing handoff route; preserve both original decision review and new immutable receipt.
## Evidence
151/151 npm unit tests, D-W2-01 separate Chrome 3-language check, 37 PostgreSQL+browser integration groups (D-W2-04 new item-specific handoff, exact revision/type, one-per-item, freeze and replay). R02 backup and restored row SHA256 match for 171 tables. This combined test uses the Decision feature branch's previous Calendar/Mail versions, not the new Calendar/Mail increment 4-8 branch commits. Lead must rerun with all three latest branches merged.
## Acceptance summary
The companion BETA3_WORKER2_INCREMENT4_8.json records 155 obligations, current bounded evidence and remaining criteria. Original controlled runtime status and no retained matching raster remain unchanged. Do not equate partial implementation with original UI/UX acceptance. No production deployment.
