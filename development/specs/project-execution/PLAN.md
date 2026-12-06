# K Projects — DOUL execution management baseline v0.1

> **Owner direction update (2026-12-06):** [MONOGRAPH_REFERENCE_BASELINE.md](MONOGRAPH_REFERENCE_BASELINE.md) now controls primary product selection and UX/workflow reference priority. Monograph is the sole primary reference; all other products are gap-driven supplementary candidates. Historical multi-core research statements below remain evidence history, not the current development direction. Existing common contracts and safety/acceptance gates remain applicable.
Date: 2026-12-06 ICT. Status: proposed functional/process model and staged engineering plan, not an approved SOP or implemented feature. Research covers eight products: core REA targets Monograph, Newforma Project Center (NPC), and Projectworks; five focused REA/comparison targets Total Synergy, BQE CORE, Milient Project Flow by Moment, Deltek PIM, and Mosaic. Scope expanded on 2026-12-06 following the owner instruction to continue after the eight-product recommendation. Focused scope is not a mandate for whole-product replication. Newforma Konekt and other standalone Newforma products remain excluded; NPC-linked components are in scope only when relevant to NPC workflows; release gates below are fail-closed.

## Product constraint — owner decision 2026-12-06
Target a 15–30 person architecture/engineering/supervision practice, not an enterprise ERP. Minimize operational administrators, learning time, duplicate entry and interaction burden. SMALL_FIRM_PRODUCT_CONTRACT.md is the controlling K product acceptance overlay: progressive disclosure, reuse of native DICE work records, one accountable PM, existing finance/admin roles, templates, exception-first management, evidence-bound approvals. All 13 capability scopes remain, but no mandatory enterprise workflow or new dedicated operating role. Research is comparative, not a mandate to reproduce every vendor feature. Numeric usability targets in that file are provisional until pilot validation.

## Baseline and ownership
- Isolated worktree feature/projects at 1b4a5ad, /Users/automation/DOUL/dice-projects. Main and production untouched. Calendar fdbd52c and Mail b011476 are separate branches with reported isolated synthetic PG17 and browser fixture checks, not verified live integration.
- Common contract is under active development in integration/native-tasks-next: development/specs/projects/COMMON_PROJECT_CONTRACT_V1.md, registry.mjs. Last observed contract SHA256 381a65b495b2aedde1f565c010ea793d2e599a310817367185fe11c1b9c0f1ba; refresh before merge. A-H owns registry/overview/shared shell; I/J/H owner owns Calendar/Mail/Decision adapters; K owns execution namespace and screens. Do not copy or edit shared registry independently.
- Canonical UUID FK dice_tasks.projects(id); dice_tasks.project_members and existing text users.id. Existing Tasks derives project through categories, not duplicate item.project_id. No second project master, user directory or graph/ontology. Scope immutable; additive migration; retain source IDs.
- Registry active membership plus module-native permission per operation. Archived projects read-only; organization admin metadata does not imply content access. Current source ACL before pagination, counts, report or drilldown. No blanket grant from association. Unavailable adapter is not zero results.
- Common GET /api/projects and /api/projects/:uuid/overview stay A-H-owned; K candidate namespace /api/projects/:uuid/execution/...; common adapter list(c, actor, projectId, {limit,after}) if accepted. Mail exact message/version only; Calendar inherits calendar project and explicit event association only by reviewed design. Room link does not imply message or meeting linkage. No automatic AI mutations or external transmission.

## Research decision
Primary parallel REA lanes: Monograph Web/Desktop (phase planning, fees, staffing and time); NPC Windows client and relevant NPC-linked components (project information, network-file references, correspondence, document revisions, RFI, submittals, transmittals and change control); Projectworks cloud client (multidiscipline capacity, time/expenses, rate cards, forecasts, invoices, receivables and margin). Compare Monograph and Projectworks overlapping behaviors; do not create duplicate DICE modules. Each edition/build and evidence scope separately recorded. DOUL retains independent implementation, data authority and all 13 requirements. Lark shell conventions and Feishu Project, ClickUp, Monday, Autodesk Docs complementary. See REA_RESEARCH_PLAN.md; no UI equivalence claims from documentation. Product manuals and public videos support provisional behavior questions, not authenticated execution evidence.
## DOUL model
Contract/service package defines scope, exclusions, stages and required output; project templates are editable, versioned and not legally presumed. Parallel/reopened phases supported.
| Gate | Required output / evidence |
|---|---|
| G0 Initiation | authorized scope, project profile, PM, client requirements and exclusions |
| G1 Plan | approved WBS/phase baseline, deliverable register, responsibility, staffing and budget |
| G2 Execute | native Task references, inputs, progress evidence, technical decisions, risks |
| G3 Review | exact deliverable revision, discipline check, coordination, QA/QC disposition, recorded reviewer/approver |
| G4 Issue | approved version, immutable package manifest, authorized issue, transmission evidence; receipt and client acceptance separate |
| G5 Commercial | contract-based client progress claims and supplier progress payments; certified performance, invoice/receipt/payment reconciliation, pending vs authorized variations |
| G6 Close | residual issues treated, final output, settlement, completion approval and archive request |
G5 may repeat; no automatic contractual progress from task completion. Templates: architecture concept/basic/detailed/final; industrial requirements/BEDD/basic/coordination/detailed/IFC; supervision mobilize/periodic oversight/inspection/handover; permitting requirements/prepare/submit/supplement/approval; combined service packages run independently. These labels are candidates, actual contract governs.

## Candidate model: separate execution schema (dice_project_execution)
All new project-local objects have stable UUID and project_id FK; composite same-project child FK, optimistic revision, idempotent operations, transaction audit and existing stream invalidation; no duplicate source payload. Schema independently versioned, no executed DDL in this plan.
| User scope | Candidate relations / ownership |
|---|---|
| 1 profile/stages | profiles(project_id PK), service_packages, versioned phase templates, project_phases |
| 2 contract/scope | client and supplier contracts, signed/proposed revisions, scope_items, exclusions, versioned clause-based payment terms; exact contractual authority |
| 3 organization | existing members plus execution_role_bindings, responsibility matrix; no new identities |
| 4 WBS/milestones | wbs_nodes/edges, milestones, approved baseline versions, forecast/actual; no cycles |
| 5 tasks/schedule | WBS-to-native-task link with project/category check and native ACL; native owner writes; Calendar read adapter; no duplicated due dates |
| 6 deliverables | register, revisions, authorized file version/hash refs, issue_packages/items, receipt_acceptance; unverified references not certified |
| 7 issues/risks | issue register, responses, risk assessments, mitigations, due/owner and decision history |
| 8 changes | change_requests, impact reviews, authorized/rejected/deferred decisions and fee/scope/schedule impact; approved only affects baseline via new version |
| 9 QA/QC | review workflow versions, requests, steps, decisions pinned to exact deliverable version; no approval inheritance on revision |
| 10 people/time | planned_allocations, time_entries, submissions/approvals and corrections; no employee surveillance |
| 11 commercial | incoming and outgoing contract progress claims, verified supplier claims, approved variations, certification, invoice/receipt/payment allocations, commitments, cost and cash flow forecast; accounting source remains authoritative. See CONTRACT_PROGRESS_CLAIMS.md |
| 12 communication | typed owner-module references, original and edit/source version, current ACL; source links not copying correspondence; no blanket thread access |
| 13 reports | rule/version/as-of, authorized project scope, source coverage; no hidden counts or guesses |
Permission capabilities proposed: PM, discipline lead, reviewer, QC approver, document controller, contract officer, finance editor/viewer/approver, management reader. These are responsibilities assigned to existing people, not separate staffing positions; use a small default role preset set, permit compatible responsibilities on one person, and preserve necessary segregation of duties. All also require enabled account and project membership; separation of duties; registry manager not finance or contract approver by default. Policy approval for real time tracking, finance access/retention, currency/VAT/FX and official approval roles before production pilot.
Money decimal numeric + ISO currency, explicit tax basis; approved snapshots immutable. Original file link only through verified authorized source adapter; not invent document store or source authority. Source revocation rechecked before disclosure, including historical views/export.

## KPI contracts (candidate)
Schedule variance = forecast finish minus approved baseline finish (day basis labeled); no baseline overwrite. Contractual progress = agreed weights of accepted deliverables / total agreed weights; unavailable if no approved weights or incomplete scope; do not equate with time or internal completion. Operational task progress = distinct visible done tasks / visible in-scope tasks, not contractual progress. Booked fee = signed fee + authorized fee change (consistent currency/VAT), excludes proposals. Receivables/payables = applicable reconciled client/supplier invoices minus allocated receipts/payments and adjustments, tracked separately from certified but unbilled amounts. Contract-based payment schedules, earned/certified amounts, commitments and actual cash movement remain distinct; see CONTRACT_PROGRESS_CLAIMS.md. Forecast final cost = approved actual cost + forecast remaining cost (coverage explicit); margin = (recognized or booked fee - corresponding cost) / that fee, distinguish actual vs forecast, no cross-currency sum. Missing value is unavailable, not zero. Time/expense/cost definitions require actual company policy.

## UI and staff workflow
Default project workspace: Overview, Work (native Tasks/WBS and Calendar), Deliverables, Issues; authorized PM/management/finance users see additional Plan/Scope/Team/Finance/Activity capabilities via contextual tabs or progressive disclosure. Existing staff primarily work in Messenger, Tasks and Calendar; no compulsory parallel reporting. Compact Lark-compatible list/drawer, role-adaptive tabs, baseline vs forecast and evidence links. KR/VI/EN, light/dark, desktop web first. No mandatory repeated task entry. Staff use existing Tasks/Messenger/Mail, Project context selection and evidence references. Finance tab absent if unauthorized. Independent K UI only; shared navigation coordination required. No UI acceptance until related REA and candidate evidence.

## Milestones, parallelization, gates
| Step | Work | Exit condition |
|---|---|---|
| K0-RM | Monograph Web / Desktop REA | authorized artifact, behavior and exception/permission evidence; unresolved cases retained |
| K0-RN | Newforma Project Center REA | NPC Windows artifact and relevant linked client evidence, activity-center workflows, version and access behavior |
| K0-RW | Projectworks REA | authorized web client evidence, resource/time/financial workflows, calculation and permission cases |
| K0-RS | Total Synergy focused REA | contract/stage fees, client claims and supplier bills |
| K0-RB | BQE CORE focused REA | client progress billing, vendor orders/bills, payment and approval |
| K0-RF | Milient Project Flow focused REA | minimum-input workflow, templates, quality and exceptions |
| K0-RD | Deltek PIM focused REA | email/document filing, revision matching, issue and access |
| K0-RO | Mosaic focused REA | project/phase work plans, capacity, workload and forecasts |
| K0-RX | cross-product synthesis | reconcile overlapping capabilities and conflicting assumptions against DOUL processes; one source of truth per business object |
| K0-P | DOUL process model and supporting manual benchmarks | trace 13 scopes to gates, roles, authority, KPI definitions and sources; reconcile actual contract/SOP examples before signoff |
| K1 | data/ACL/API contract and module adapters | accepted common contract, independent migrations/test fixtures, conflict/permission rules and typed linkage, backward compatible |
| K2 | profile/roles/scope/WBS/milestones | registry reuse and cross-project integrity; plan baseline/forecast separate, graph cycle and archive tests |
| K3 | deliverables/review/issue/RFI/change | exact revision review, approval/rejection/rework, frozen issue manifest, source ACL tests |
| K4 | resource/time/financial | time/cost, contract-based incoming/outgoing claims, certification and invoice/receipt/payment reconciliation, commitments and cash flow, permission isolation, CONTRACT_PROGRESS_CLAIMS.md acceptance cases |
| K5 | UI + reports + Decision advisory | comparable original behavior evidence, localized interactions, real browser, authorized reporting and human confirmation |
| K6 | cross-module integration | native Tasks/Messenger/Calendar/Mail/Meetings adapters; unavailable states, revocation, duplicate prevention, regression, concurrency |
| K7 | isolated acceptance + release candidate | migration backup/restore, runtime grants, operational regression, small-firm usability and administrative-load pilot (see SMALL_FIRM_PRODUCT_CONTRACT.md), rollback and owner release decision |

Owner decision 2026-12-06 (updated after stage 5): proceed with scoped independent development and targeted unresolved research in parallel, subject to DEVELOPMENT_GATE_01.md. The original eight research lanes and 45 original-product runtime questions remain open. The initial K1/K2 execution phase plan is authorized as a provisional engineering slice, not as vendor parity or a finalized production workflow. Contract certification, commercial calculation, supplier payment, exact-source ACL/UI equivalence and release gates remain unapproved. Recheck GitHub remote heads, common contract, integration candidate and module handoffs before each increment; avoid competing writes to shared files. No deployment or actual finance data migration. Other proposed models remain hypotheses until their own gates are satisfied.
## Mandatory acceptance scenarios
- Active member vs disabled/nonmember/admin, archived project write denied, no metadata leaks via reports/search/export.
- Task project derived by category; unauthorized cross-project link denied; duplicate request idempotent; stale revision rejected.
- Contract change pending vs approved, baseline retained and controlled amendment; milestone dependency cycle denied.
- Deliverable v1 approved then v2 re-reviewed, stale decision denied; rejected file cannot issue; approved package pinned; recall/unavailable source masked.
- Mail exact version and ACL, private calendar details redacted, room link not inherited to messages/meetings; missing adapter visibly unavailable.
- Time/fee/cost reconciliation, unknown coverage, rounding and currency; authorized reports only. Incoming and outgoing progress claims independently follow signed client/supplier contracts; verify the 12 commercial cases in CONTRACT_PROGRESS_CLAIMS.md.
- Decision candidate outside authorized registry rejected; no automatic confirmation or external sending.
- PG migration/rollback, restore and unchanged old Tasks/API; KR/VI/EN Chrome with real authenticated synthetic sessions; production rollout separate.
