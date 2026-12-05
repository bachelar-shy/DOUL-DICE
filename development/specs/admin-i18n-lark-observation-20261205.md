# Admin localization and observed Lark member-directory follow-up (2026-12-05)

## Original authenticated UI observation
- Evidence: [private evidence directory]/member-page.json (1,263 accessibility nodes; generic allowlisted labels and dimensions only).
- Observed Organization > Member and Department > Member / Department, department-side area, member table, Status/All, Invite Member, Add Members, Name, Work email, Department, Job title, Active, Details, checkboxes.
- No employee values, passwords, cookies or session credentials exported. Browser JavaScript via Apple Events was disabled and left disabled.
- The attempted Add Members navigation did not establish a distinct form state. Actual add/invite submission, detail panel internals, suspension and recovery were not replayed. Do not mark original equivalence complete.
- DICE retains its independent data model. Work email, external invitation, resource transfer, permanent deletion and multiple departments are not implemented by this UI iteration.

## Implemented
- 222 explicit English/Korean/Vietnamese catalog keys; system language default; shared dice.ui.language preference and cross-tab changes. Native employee, department, account ID and title values preserved.
- Localized login, all current admin sections, registration and batch dialogs, role/status, confirmation, known errors, timestamps, recognized audit event labels. Raw audit codes and detail payloads preserved.
- Department hierarchy filtering and counts using existing inventory, authorized read-only detail dialog, responsive table action wrapping. Detail data is a timestamped snapshot, not real-time monitoring.
- No API, database, auth server or permissions change in this release.

## Acceptance and deployment
- Evidence: [private evidence directory]/final/admin-i18n-report.json, management-regression.log, final screenshots, live-admin-i18n-release.json, live-browser.json.
- Three language full password/PG fixture flows, department filter, detail fields, literal-data preservation, desktop table fit, cross-tab preference, preservation of unsaved edits, mobile login, existing browser management regression: pass.
- Live unauthenticated HTTPS login and three language persistence verified; all four admin API endpoints require authentication. No live employee mutation or credential submission.
- Static admin.js/admin.css/index.html deployed atomically per file without server restart. Prior files retained in static-before. No Git commit or push.
