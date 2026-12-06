# I / Calendar — independent development plan, increment 01
Status: M0 handoff performed; M1 incremental schema/route and permissions implemented; M2/M3 first slice tested. No reference parity or release approval.
## Milestones
| Stage | Deliverable and exit gate | State |
|---|---|---|
| M0 | Retain 73 scoped obligations incl shared cases; source hashes, 151 docs / 337 FAQ reference; distinguish evidence vs parity. Reconcile unlinked documents and real recurrence/invite/share/admin behavior. | Handoff done; research gaps open |
| M1 | Additive dice_calendar v1, explicit grants, typed timed/all-day, immutable history, revision and idempotency receipts, same DB identity/project authority. Finalize full recurrence, resources, provider, content, role and DTO contracts. | Increment 01 tested |
| M2 | Calendar CRUD, busy/detail/edit rights, invite internal user/RSVP, date-bounded query, cancellation. Then recurrence series/exception/following, reminders/preferences, search, availability and booking. | Core slice tested; remaining open |
| M3 | Native shell mount, mini month and time-grid, agenda, separate event/editor/availability panes, keyboard, drag/drop, error/conflict handling, 3 locales/theme, restored state. | Provisional browser preview tested |
| M4 | Read-only Tasks milestones via existing native Task projection and source ACL; event-card share through transactional core writer; meeting service links and recording, no duplicate task/meeting writes. | Open |
| M5 | Google Calendar official OAuth/sync adapter with synthetic provider and approved sandbox; delta cursor and recurrence mapping, tombstones, expired token, retries. Microsoft/CalDAV capability review. | Open |
| M6 | Multiuser/negative ACL, concurrent bookings, DST, recurrence, independent original vs candidate cases, real app browser, backup/restore, common regressions, Windows/macOS and release gate. | Partial fixture tests |
| M7 | Review latest main, reconcile A-H/J, production grants/feature flag/migration/restore, integration QA, draft PR and owner approval before merge/deploy. | Open |
## Implemented increment
- 8 tables: schema_version, calendars, calendar_grants, events, attendees, event_versions, activity, command_receipts. Personal/project calendar; organization-wide calendars not yet supported.
- GET/POST calendars, PATCH user grant (none/busy/detail/edit, owner manage), GET event range/detail, POST event/create, PATCH event, POST cancel/RSVP. Date range uses startDate/endDateExclusive/zone and optional repeated calendarId. Timed values explicit offset; all-day date-exclusive. Input supports single event only; unsupported recurrence and provider side effects fail closed.
- Private event and busy-only projection omit identifying details; project membership checked afresh. Serializability, operation receipts, expected revision, append-only event versions/activity, shared stream bumps.
- UI mount is provisional, day/week/month/agenda grid (not final hour-positioned timeline), edit dialog, calendar selection/creation, basic KR/VI/EN and theme. It is not the separate native Lark-style editor window and does not yet expose attendees, grants, free/busy pane or keyboard/drag interactions.
- Real PG fixture includes actual existing core and Tasks v4; restricted module role, no shared identity mutation. Browser fixture invokes actual route adapter/backend. See I01-I11 in tests/postgres-calendar-v1.mjs.
## Remaining high-priority cases
C02 full guest/editor flow, C03 drag, C04 reminder, C06-C13 recurring scopes/move/transfer/duplicate, C14-C18 permission/share, C19 availability, C20-C24 booking/approval/offboarding, C25-C28 provider/export, C29-C35 check-in/scheduler/meeting notes/task projection. X01/X02 partial concurrency/time-range; actual DST recurrence and integration still open. No source-copy or platform parity claim.
## Task projection contract
Use existing Task service authorization and source masking. Return taskId, source revision, milestoneKind (requested/proposed/committed/execution/check), timestamp or local date precision, readonly=true. Do not query unfiltered task tables or persist a duplicate event. Editing a milestone calls existing Task command, not Calendar update.

## Shared integration requirements
- Current baseline: GitHub main 1b4a5ad (v0.0.29), nine prerequisite SQL files byte-identical to the prior design evidence. No edits to main, A-H worktrees, common server/client assets, existing migrations or production config.
- Module route adapters accept only a verified DICE actor from the host. Existing session validation and account recheck must wrap them, with new module feature flags OFF by default. The test browser host is explicitly synthetic, loopback only, not the real DICE server/auth.
- Host mounts module under DICE sidebar; inject existing API client, locale, theme, approved icon assets and navigation lifecycle. API client must send UUID Idempotency-Key and preserve it on ambiguous retries; module receipts store references and re-read currently authorized state, not cached private content (intentional refinement of exact-result replay proposal). If-Match or expectedRevision DTO integration and route namespace review required.
- Reuse existing core stream revision invalidation, not duplicate account, organization, room, task or meeting records. Core stream bumps verified; actual websocket/polling and rendering not yet wired.
- DOUL Auth and Decision Engine are independently developed A-H contracts. No second identity service or mandatory AI dependency. AI suggestions need explicit user confirmation. No Level 2-5 ontology.
- Reference evidence: 151 public documents, 337 FAQ answers, 155 inherited cases (10 bounded verified, 27 partial, 118 open); 21 previous design-SQL tests are not implementation verification. No raw screenshots, proprietary artifacts or employee data committed. Keep the remaining original/runtime gaps separate from new implementation results.
- Integrated database rehearsal: both new migrations applied after core18/Tasks4 in one network-none disposable PostgreSQL 17 container. Schema dump restored into a second synthetic DB; table counts 21 Tasks, 8 Calendar, 19 Mail, core18/Tasks4 preserved. This is schema restore, not production-data or combined application acceptance.

## Increment 02: common Projects integration
See PROJECT_LINK_HANDOFF.md and project-contract-evidence.json for the implemented link adapters, API, schema, verification and remaining scope. Prior feature/REA obligations remain open.

## Increment 03
See INCREMENT_03.md and increment-03-evidence.json for new implementation, constraints and test scope.

## Increment 04
See INCREMENT_04.md and increment-04-evidence.json for implementation, validation and limits.

## Increment 05
See INCREMENT_05.md and increment-05-evidence.json for implementation and limits.

## Increment 06
See INCREMENT_06.md and increment-06-evidence.json for implementation, validation and limits.

## Increment 07
See INCREMENT_07.md and increment-07-evidence.json. Case-level QA reconciliation is recorded in backlog.json. This is fixture subset completion, not production readiness.

## Increment 08
See INCREMENT_08.md, increment-08-evidence.json and reconciliation_08 in backlog.json. Independently verified subsets only; no production activation.
