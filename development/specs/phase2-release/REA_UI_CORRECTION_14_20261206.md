# DICE — original UI comparison correction 14 (2026-12-06)

Applied in the existing integrated worktree on feature/projects-monograph-intake.
The cycle-13 archive predates these changes and remains superseded for development.

## Applied and verified
- Calendar / Mail workspace begins at x180, matching the source rail edge.
  Calendar sidebar width 276 and mode controls 56 x 23 at 1788/1400/1000 widths.
  Calendar monthly scroll reset and bounded dense cells regression remains passed.
- Mail reader width 1022/634/344 at 1788/1400/1000 respectively, matching the
  archived original geometry. Header shortened by 20px; remaining vertical
  layout difference and native compose-window difference are not resolved.
- Project portfolio row minimum reduced from 62 to 48px, more compact name/ring
  layout, weekly date ranges, and correctly resolved project color for staffing cards.
- Staffing has an additional continuous 28-day forecast/recorded reservation
  timeline with accessible per-day blocks and drilldown; existing allocation grid
  retained. Authenticated test verifies exact 180-minute persisted reservation.
- Budget phase creation action opens the existing canonical phase form directly.
  Finance editing remains separate from schedule editing; no bypass of authority.
  Schedule link routes to Plan. This new shortcut is not separately mutation-tested.
- New project registration modal compacted to 500px / 620px; actual browser
  template registration and same-project handoff passed. Contract review remains
  distinct from automatic contract extraction.
- Utilization adds completed-month period presets using real authorized data.
- Admin employee row heights now 45–45.7px in the captured desktop fixture
  versus source 45px pitch. Other tree/header offsets remain different.

## Verification
189 unit tests, 57 Calendar fixture PASS lines, 44 integrated host grouped checks,
including authenticated Projects workflow, staffing timeline, finance authority,
and actual disposable PostgreSQL restore, all passed.
Evidence: development/.data/rea-parity-correction-14/.
No production DB migration, deployment, commit or push.
No new database tables or accounting assumptions introduced.

## Remaining
Source parity is not certified. Original matched-state gate remains HOLD.
Timesheet Activity/Overhead require an explicit data and approval model;
contract automatic extraction, complete planned-fee/hours curve, non-billable
filter, firm-wide utilization, native secondary windows, Mail card width
at 1200/1000, original paired interaction replay and entitlement-limited
admin states remain open. Existing authorized data and permissions preserved.
