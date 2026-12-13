# Monograph-first P1 master data and fee planning candidate

Date: 2026-12-06 ICT. Baseline production v0.2.4 (143c65d). This increment builds on the authenticated Monograph screen contract in MONOGRAPH_AUTHENTICATED_REA_20261206.md and MONOGRAPH_P0_CONTINUATION_20261206.md. Source observations 07/53/59/79/81, 18/19/20, 24-26/68/73/74 and continuation 111-116 establish the workflow and visible input fields, not the vendor's storage or calculation implementation.

## Data contract and independent implementation

- project-master-data-v1.sql adds eleven typed tables, immutable identities and append-only revisions. It reuses dice_tasks.projects.id, public.users.id and dice_project_execution.phases.id. No existing records are deleted, copied by name, or automatically converted.
- Firm party can be client, consultant or both. Stable case-insensitively unique code, display name/type/active state, reasons and history. Individual contacts have a stable owner. Projects link an existing party by role and optional contact. The same master may be linked to multiple projects. A contact from another firm cannot be linked. Inactive links and role eligibility are reevaluated; ordinary project members receive active eligible links only and no inactive contact details. Legacy project-scoped party records are retained separately, pending reviewed reconciliation.
- Firm role has stable code and immutable versions. Billing rates use explicit currency, minor-unit scale and effective-from date; duplicate effective dates are rejected, no overlapping explicit intervals. Staff role assignments use existing enabled employee IDs and effective dates; null role is explicit removal. The as-of view chooses latest applicable recorded entry. This is declared billing-rate history, not payroll or automatic revaluation of recorded hours.
- Project fee plan: fixed/hourly/hybrid; net planned firm service fees, consultant fees and direct expense allowances, exact minor-unit currency and scale, evidence and revision. Planned total is the sum of these three explicit declared allowances (DICE design choice, not demonstrated Monograph formula). Existing phase budgets remain the sole amount records. Allocation and unallocated amounts use only service-fee budget; missing phase budget is not a zero-valued phase record. Phase fee type and optional same-project link are versioned; phase link is descriptive, not an automatic schedule dependency.
- A phase fee edit writes metadata and existing budget in one transaction. Database guards enforce compatible fee types and currency, allocated service-fee limit and cycle-free linked phases. Existing management budget writes also pass the fee guard after the migration, including when older UI is used. No change to signed contracts, certified values or real invoices.
- Global directory and role/rate management require super_admin; project party linking requires super_admin plus active project manager membership. Ordinary project members can read only their active linked contacts. Fee plan and phase fee mutation require existing explicit finance drafter grant and active project membership; finance readers cannot edit. No automatic grant, self-grant, employee identity duplication or external communication. Organization roles/rates are not compensation.

## UI and entry points

- Projects > Contacts > Clients / Consultants: administrator master registration, search, edit, contact registration; project users see only authorized project projections.
- Projects > Staff > Roles & rates: administrator role creation/edit, effective-date rates, employee role assignment, as-of view and rate/assignment histories.
- Project > Clients & consultants: canonical linked directory plus legacy project records. Link edit and deactivation restricted to authorized administrator manager.
- Project > Budget: declared fee split, allocated/unallocated cards, phase type/fee type, linked phase and per-phase allocation rate. When a plan exists, the existing budget editor is read-only on the estimate table; new phase editor writes to the same ledger. Project dates/name remain editable through the existing Plan flow, not a combined atomic date/fee editor.
- UI in KR/EN/VI; preserve DICE theme and app shell. Contract import remains the existing reviewed phase extraction, not a full automatic project creation workflow.

## Validation and release gate

- Feature requires projectMasterMode=internal_review with existing finance/internal_records and management/internal_review. Default off; schema readiness check before serving. Existing production v0.2.4 has no migration in this task.
- Tests: project-master-data-check.mjs covers canonical identities, roles, revisions/replays, scoped reads/writes, link constraints, historic rate selection, budget compatibility and concurrent allocation. lead-project-rea-browser.mjs adds authenticated registration, plan/phase editing, cap rejection and access revocation. Logs and synthetic screenshots under development/.data/monograph-master-p1/.
- Before release: full green tests, migration/restore verification on current production backup, privilege comparison, explicit approval of access policy and unresolved migration reconciliation. No operating data import or deployment here.

## Remaining gaps

P1 is not complete end-to-end intake: project code/color/category/start/billable fields and initial master links/fee plan are not yet integrated into the canonical new-project transaction; custom template master/versioned copy and general contract AI extraction/OCR remain open. Consultant/direct expense budgets are project-level allowances only, not separate phase-specific consultant/direct-expense allocation editors. Role rates are not yet linked to phase role allocations or historical recorded time snapshots. P2 activity/overhead, staffing and rate valuation; P3 cumulative performance and invoice lifecycle; P4 enterprise analytics and pipeline/real accounting; P5 full source equivalence remain open. Source persistent writes, external integrations and permission-specific vendor replay remain unverified. No Monograph-equivalence claim.

## Verified result

Unit: 179 passed. Final project DB/browser: 49 grouped scenarios passed. Final existing host: 44 grouped scenarios passed, including MASTER_BROWSER and disposable PostgreSQL restore. No operating schema migration or release.
