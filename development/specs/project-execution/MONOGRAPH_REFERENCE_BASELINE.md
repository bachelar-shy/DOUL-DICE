# Projects — Monograph-first reference decision
Date: 2026-12-06 ICT.
Owner decision: "모노그래프를 rea 분석으로 재현하는 것으로 하고 나머지 앱들중 우리한테 필요한 기능을 추가하는 것으로 하자."
This decision supersedes the equal/multiple-core-product research and UI composition strategy in PLAN.md. It does not supersede existing DICE common contracts, access boundaries, evidence rules or operational policies.

## Reference hierarchy
1. Monograph is the sole primary reference for Projects information architecture, navigation, screen composition, fields, task flows, interaction states and data relationships. Implement independently in DICE, retaining DICE identity, shell, languages and authorized common module contracts. Do not copy proprietary code, assets or branding.
2. Other products are supplementary candidates only when a specific DOUL need is unmet or materially better supported than in Monograph. No automatic inclusion. A source observation, DOUL requirement, gap, proposed placement in the Monograph workflow, data and permissions impact, and scenario acceptance are required before adopting an extension.
3. If a function already exists in Monograph, default to its workflow. Avoid parallel menus or duplicated workflows. Document intentional deviations from the reference.
4. Preserve existing backend, canonical project UUID, employee identity, Tasks/Calendar/Mail/Meetings/Messenger relationships, source ACLs, existing production data and small-firm acceptance overlay. Do not equate work-hours, operational task progress or fee budgets with certified contractual progress.
5. Existing v0.2.2 and the uncommitted feature/projects-rea-workflows candidate are preserved. The Milient-based timesheet, reservations, review and portfolio views are provisional extension candidates, not approved primary layout. Reconcile them against Monograph before integration.

## Monograph evidence baseline and focused analysis
Existing R01–R11 evidence remains valid within its recorded limitations. R11 records 21 selected Monograph renderer sources and 29 selected Monograph web sources; selected static examination is not authenticated functional/UI verification. OFFICIAL_MANUAL_FAQ_REVIEW_03.md M-D20–M-D27 documents project creation (contract, template, blank), contract budget extraction, project overview, fixed/hourly fees, milestones/deliverables, unbilled report and batch invoicing. K0_RX_CROSS_PRODUCT_SYNTHESIS_01.md notes no authorized tenant. Reuse all existing artifact/evidence IDs; no wholesale reanalysis. Confirm relevant product version and edition; public manuals/screens/videos and legitimate REA artifacts must be distinguished from authenticated behavior. No purchase, access-control bypass or fictitious parity claims.

Proposed analysis lanes (not assertions of exact Monograph menu names):
- A: global navigation, project list, filters, project detail navigation, empty/error/loading/responsive states.
- B: creation (blank/template/contract), client, project profile, project manager, phases and budget, staffing defaults.
- C: project overview, schedule, phase editing, milestones, deliverables and actual versus forecast.
- D: staffing, availability, planned allocation, timesheet entry, review/corrections.
- E: fee/budget, consultants, expenses, invoice/receipt and management reports.
- F: permissions, role-specific screens, settings, localization and cross-module interactions.
For each: source/version/evidence ID, before/after screen captures where available, visible labels/controls, inputs and validation, interaction and state transition, permissions, exception behavior, data mapping, DICE implementation target and actual browser acceptance. Unknown observations remain explicitly open. No implementation-by-guessing.

## Supplementary candidates (lead proposals, not blanket owner approvals)
- Milient: time entry, approval or staffing workflow only where Monograph gaps justify it.
- Mosaic: cross-project workload and capacity visualization.
- Newforma: email filing, action item and source-linked project information.
- Deltek PIM: controlled document revision, superseding and issue packages.
- Total Synergy / BQE CORE: contract-based claims, certification, invoices, receipts, payments and reconciliation, subject to DOUL authority and accounting rules.
- Projectworks: management reporting and forecast metrics only if needed after Monograph baseline.
Keep design-review, supervision, permitting, QA/QC and contractual evidence requirements as independent DOUL needs; choose extensions only after a concrete gap review.

## Release sequence
1. Reconcile existing Monograph evidence and prioritize missing primary scenarios. No repeat of completed static work.
2. Establish a source-linked screen and workflow contract before new main-workspace UI development.
3. Implement Monograph-first base, preserve underlying DICE contracts and migrate existing data only if necessary after restore/permission verification.
4. Evaluate and integrate DOUL extensions individually into the primary workflow.
5. Compare real browser behavior with source evidence and test persistence, permissions, regression and input burden. Record discrepancies and unverified cases.
6. Release only after applicable gates; do not treat synthetic test counts or visual resemblance as complete user acceptance.

No code, schema, production server, GitHub branch or release version change is authorized by this decision record alone.
