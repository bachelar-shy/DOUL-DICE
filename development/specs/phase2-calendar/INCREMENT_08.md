# Increment 08 - Calendar approval and occurrence operations

## Verified subsets
- Single timed event approval request, separate administrator decision, replay and no booking before approval; conflicting approval preserves pending request.
- Admin-scoped, explicit opt-in per-resource release delay; bounded release tick protects checked-in reservations.
- Existing recurring-series guests can be included/excluded by organizer and RSVP separately; revision-pinned per-occurrence reminders and acknowledgement; timed direct booking uses native exclusion constraint. Explicit release before occurrence edit; series cancellation releases bookings.
- Chrome requester and administrator approval panels and occurrence attendee operation verified.

## Remaining
- New guests outside original series, following-series split, recurring approval-controlled booking, configurable forms/QR and live reminder/auto-release scheduler.
- Calendar external subscription and OAuth sync, Meetings/deliverables host integration, exact reference UI parity.

## Integration and release boundary
All tests use disposable PostgreSQL and local headless Chrome; common contract hashes recorded. Main and the A-H/K worktree remain unchanged; independently edited native task/core message extension files must be reconciled with the active A-H branch before merge. No external real mail/calendar provider, AI request, production schema, account, message, server or live job was changed. No scheduler started. Actual production role grants, source/typed card mount, data migration, key/retention policies, provider/OAuth test accounts and independent AI calibration remain release gates.

## Test evidence
- Unit tests: 90/90.
- PostgreSQL/Chrome groups: 32/32.
- Combined integration: 26 groups. Native Tasks regression: 30 checks.
- QA unique cases: 155; linked fixture subsets 108, unmatched 47.
