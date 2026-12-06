# Residual Phase 2 integration candidate

Baseline: published A-H 862779c, latest Calendar/Mail/Decision feature branches. Original A-H, K, main and operating server remain unchanged.

## Implemented
- Reconciled both sides of shared server/auth/admin and host test conflicts. All new host routes use established authenticated DICE actor; no alternate auth.
- Native Mail Task and Calendar handoff: private user-entered item, explicit source/relation/project revisions, current native ACL, common project and category/calendar scope. Atomic provenance in Mail-owned tables. No inferred or copied private body, external invitation, or automated registration.
- Calendar related records: typed event-to-existing-common-Messenger-link and native Meetings relations. Same project scope and independent native ACL; message revision and participant membership epoch; immutable history and explicit review. No implicit project classification of meetings, no recording/transcript retrieval. K deliverables unavailable until K contract/adapter integration.
- Native host project picker/list, Task/Event confirmation forms, source relation editor, message drilldown, mail event provenance navigation, KR/VI/EN, light/dark theme.
- Shared A-H AI runtime exposes projectAssessmentFor only with separate explicit source-transfer approval, authorized callback and supported SDK method; same client and budget. Do not enable external providers by default.

## Mount and migrations
See published common handoffs and actual combined fixture schema order in tests/postgres-project-integration-v1.mjs. Apply calendar-related-records-v1.sql after project links and native meeting schema. Apply mail-task-handoffs-v1.sql and existing mail-calendar-handoffs-v1.sql after native schemas and grants. Inject calendarRelated, mailCalendarHandoffs, mailTaskHandoffs into createPhase2Routes; capability flags control UI. Existing production runner remains disabled; require approved runtime role review before activation. This is not a release authorization.

## Evidence and residual gates
See EVIDENCE_RESIDUAL_INTEGRATION.json and QA_RECONCILIATION_11.json. Test data synthetic only. Shared-card-only users cannot create from native original without its own ACL; dedicated scoped card handoff remains a separate acceptance obligation. Actual provider account/OAuth sync, sending/RSVP, paid inference and policy require approved test environment. K deliverable and meeting-owned overview adapter remain separate. Full offline/cross-device and open-dialog revocation, remaining reference cases, production migration/paired backup and signed desktop rollout remain open. No main merge or production deployment.
