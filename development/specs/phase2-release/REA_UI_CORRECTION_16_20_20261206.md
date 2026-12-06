# DICE — cycles 16–20 integration verification

Existing worktree dice-all-modules-beta4; feature/projects-monograph-intake.
Previous changes retained.

- Activity and category added to immutable work versions through a nullable
  additive migration. Existing submit/approve authority and daily work bounds
  retained. One activity per existing project/phase/person/date record.
  Overhead is scoped to an explicitly declared non-billable project; no
  standalone firm overhead ledger or multiple activities per slot.
- Monthly workforce report includes explicitly granted employees only, aggregates
  person-days and weighted capacity, redacts other employees' charge classifications.
  Not an automatically authorized organization-wide report.
- Contract registration preview extracts explicit multilingual labels (name,
  code, ISO start date) from bounded PDF/text. Conflicts are withheld. User
  selects and reviews values before canonical registration. No automatic
  project/fee creation, OCR or inferred contract obligations. Existing
  finance-authorized phase extraction remains separate. Browser test uses text.
- Budget finance-only member schedule shortcut denial verified; direct manager
  schedule mutation not independently replayed. Mail editor expand/restore
  in the authenticated application preserves content. Not a separate native
  OS/window composer.
- Final unit 193/193; Projects 50 grouped scenarios; Mail 49 PASS lines;
  integrated host 44 grouped checks; all four exit zero. Disposable additive
  migration and DB restore passed, including the work version table.
- Strict original-match release gate still HOLD: 0/218 verified, 218 open
  states, 2 entitlement-blocked components, 114 original evidence hashes checked.
  No state promoted on candidate-only evidence. Source parity not certified.
- Production migration, deployment, commit and push not performed. Prior
  archive is superseded by working-tree changes. New required migration:
  infra/postgres/project-work-activity-v1.sql.

Evidence: development/.data/rea-parity-correction-16-20/.
