# Published common project contract integration — 2026-12-06

Baseline: 862779cbc8b6d6e08e353c59503d369d33c01428 (integration/native-tasks-next). Prior feature head: 075fe45. Merged actual published commit; no edits to main, A-H or K worktrees. Common UUID remains dice_tasks.projects(id), membership dice_tasks.project_members. Null is unassigned, never all. Existing module-owned typed links and native permissions remain authoritative.

## Changes and mount handoff
- Project filter on GET /calendar/events and /calendar/search: omit projectId for existing all-authorized view, use UUID for selected project or unassigned for no visible project association. Native detailed authorization checked before project-scoped range limits and recurrence expansion; free/busy does not reveal explicit project links. Existing personal calendars and visibility preserved.
- mountCalendar({loadProjects}) calls the existing authenticated /api/projects directory (host callback, not a duplicate registry). Optional picker, project calendar creation and explicit event links use native project UUID and current revision; archived projects read only. Task milestone query carries the chosen scope and references Tasks records, not cloned events.
- createCalendarProjectLinks(pool,{assertProjectAccess}) is the already implemented common list(c,actor,projectId,{limit,after}) adapter. Inject into createProjectService / createPostgresTasks projectAdapters.calendar. Mount calendarProjectRoute for event projects. Existing grants and schema migration order unchanged.
- Trusted in-process createReviewedEvent(actor,calendarId,data,operationId,guard) adds transaction-local pre/post checks on new requests and replay. Mail handoff uses owner-managed project calendar only, private event, explicit title and time, no attendees. Never accept guard or its functions from HTTP. No generic cross-module content copying.
- New migration: none in Calendar; Mail-owned mail-calendar-handoffs-v1.sql adds the exact source-version/event relation. Shared role grants require release review.
- Remaining: full Messenger/Meetings typed event source adapters and deliverable links; true external calendar accounts, invitation/RSVP, provider sync; full native project UI locale/theme and parity verification. Existing linked-record host callback is not a completed Meetings integration.

## Validation
103/103 unit tests; I01-I37 PostgreSQL and Chrome groups; joint IP01/IP02/IP03/K10/K01/K04/K05/K07/K08/K11/R02.

## Integration gate
Use a separate integration candidate after all three feature branches are reviewed. Existing integration/phase2-rc has older common snapshot and host wiring, so reconcile it rather than treating it as the published common baseline. Do not overwrite shared server/HTML/auth/i18n/admin changes. Source transfer and operational release require explicit approvals. No production deployment, main merge, actual staff accounts, external sends, or paid inference in this increment.
