# Monograph-inspired project management: internal review increment

## Source and scope

Public Monograph support documentation on Money Gantt, Project Financials,
Project Profit, staffing, Client Hub, contract extraction and QuickBooks
integration was reviewed on 2026-12-06. The actual vendor login route was
reached with a clean browser at https://app.monograph.com/login; it required
authentication. No authenticated vendor workflow or pixel parity is claimed.

DICE remains the canonical project and time system. This increment adds:
- Phase fee budgets, explicitly declared blended billing and cost rates,
  approved-time valuation and fee-consumption indicators on the portfolio.
- Estimated labor costs, reported expenses, estimated contribution and
  compatible net reported invoice/allocated cash totals. Missing input,
  differing currency or incomplete accounting is not silently estimated.
- Project-granted cross-project planned/approved hours and utilization.
  Self-declared capacity less leave is used only when all seven days are
  known. No payroll, attendance or firm-wide billable-hours certification.
- Project-scoped client/consultant records with explicit manager editing;
  no organization-wide canonical directory or external invitation.
- Local text/PDF (2 MiB) extraction of explicitly labeled phase records,
  source hash and excerpts, human review and atomic application to an
  existing empty registered project. No OCR, general AI contract extraction
  or automatic creation of the project registry itself.
- Reported expense records and an accounting review CSV joining the
  existing contract/claim/invoice/cash-allocation reports. No accounting
  connector, posting, invoice issuance, payment, VAT or tax determination.

## Workflow and authority

Admin > Projects > Management access: a super-admin explicitly grants or
revokes project finance reader/drafter or person-scoped workforce viewer
authority, with a reason and immutable audit. No self-grant and no automatic
permission expansion. Project members may see the project directory;
only project managers may edit it. Finance readers cannot edit budgets or
expenses. Contract apply requires project manager and finance drafter.

Projects > Portfolio: phase Money Gantt indicators when authorized.
Project > Budget & profit: budget/rates, estimated contributions, reported
expenses, accounting CSV and (manager + drafter) Import contract.
Project > Clients & consultants: scoped contacts.
Project > More tools > Cross-project workload: utilization and daily totals.

## Storage, deployment and rollback

The additive project-management-schema-v1.sql creates two new tables,
management_versions and management_access_events, and one narrow audited
grant function. It does not replace the existing project registry or the
finance/workforce grant tables. The project host defaults to management off;
internal_review requires internal_records finance mode and successful
migration readiness. Existing production permissions remain unchanged.
Test fixtures use disposable databases and synthetic values only.
A release requires backup, original-table digest comparison, readiness
and HTTP/browser regression checks. On startup failure restore the previous
launch configuration; the additive schema may remain without enabling the
feature. Never restore/drop production data automatically.

## Remaining product gates

Authenticated vendor comparison, true organization-wide resource and
client management, historical/individual cost valuation and billable/non-
billable classification, general contract extraction, accounting system
mapping and real posting/reconciliation are not implemented as full parity.
The selected accounting product and an authorized test tenant are required
before live integration; real finance and workforce grants must be made
explicitly by the organization.
