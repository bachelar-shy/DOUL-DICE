# Increment 09
- I33/I35: selected owned-calendar bounded 93-day ICS finite projection. UTC timed values, DATE/exclusive end, UTF-8 75-octet folding, escaped text, stable opaque per-occurrence UID. Default excludes description/location; no attendees exported. No series round-trip or delegated export claim.
- I34: timed attendee check-in independent of room check-in, immutable revision-specific receipt, no outsider or declined attendance. Recurring version validation implemented; full recurring check-in UI/QR/attendance export remain.
- Google/MS pure delta page planners: preserve original occurrence identity; no inferred destructive delete, final-page checkpoint only; ambiguous Microsoft all-day/time zone or master requires review. No live provider, token storage or remote writes.
- I01-I35 PostgreSQL/Chrome pass; 4 new unit tests pass.
- Provider references: https://developers.google.com/workspace/calendar/api/v3/reference/events/list ; https://learn.microsoft.com/en-us/graph/delta-query-events .

No live account, production database, main or A-H/K worktree modified. Full external sync, native host integration, backup/restore and release gates remain.
