# DICE PostgreSQL expansion architecture v0.1 candidate

> **Historical expansion study - not the current implementation baseline.** The accepted staged direction is [CURRENT_SCOPE.md](CURRENT_SCOPE.md). Domain Bridge, enterprise semantic interoperability, multi-company identity and generic platform infrastructure are deferred; retain this document and its 29-table DDL/tests as reference only. Operational Tasks has no domain-model dependency. The earlier G2/G6 research gates do not gate release on semantic integration.

Owner request: discontinue the old DOUL Task sample accounts and data; adopt DICE identity and PostgreSQL for Tasks and future modules. No legacy sample import or account auto-mapping. This is a design and executable DDL candidate, not authorization to drop old DBs or deploy a new login policy. Do not release the prior isolated sample-pilot implementation.

## Source and design authority
- DICE baseline commit 3df0b8c, integration 6b84716 plus existing local changes. PostgreSQL 17; public.users / employee_profiles / departments / rooms / messages / message_edits are existing authoritative operational data. Password verifier and sessions are still in separate SQLite in deployed v0.0.26.
- DOUL AX research repo https://github.com/bachelar-shy/domain-based-DOUL-AX, inspected main commit 72b448229d197991d217a020a148e94ac8cb37bc. Read README, project/PROGRAM_ARCHITECTURE.md, domain-model/executable/v2.6/{README,CONTRACT,FILE_DOMAIN_MAPPING}.md, ax-platform/enterprise-domain-strategy/{README,MODEL}.md. v2.6 is E0 research, not production ontology. Enterprise shared core is explicitly unvalidated; do not promote shared concepts solely because names match.
- Other historical related models for follow-up: DOUL-Design-Review-Core, DOUL-Attendance-Domain-Model, Source & Evidence Infrastructure, PICCS. Do not import their tables or assume current implementation equivalence without fresh source review.

## Architecture decisions
1. One operational PostgreSQL database initially, distinct namespaces and owned tables. Existing DICE tables stay public until compatibility migration is tested. DICE Tasks uses existing user IDs (TEXT) and new stable UUIDs. No duplicate employee table; workspace and project memberships are relationships, not duplicate accounts.
2. DOUL Auth/Keycloak owns authentication after cutover; DICE owns organization and application authorization. Exact issuer+subject mapping to immutable DICE account; no email/name guessing, password copy, or identity reassignment. Keep legacy login through controlled cutover. One Person may have multiple Employment or Account records; do not equate a credential with a person. Create a shared Person/Organization identity only after cross-domain mapping is validated.
3. Workspace is an operational security boundary, not a proven Enterprise Core. Single company pilot first. Future multiple legal entities, subsidiaries, clients, guest/project users and SSO providers require explicit scoped memberships and a separate migration of legacy messaging tables. Adding workspace_id to Tasks alone does not make the existing product multi-tenant.
4. Project is a minimal operational master candidate; choose authoritative project master with DOUL AX before creating real project records. Keep immutable ID and editable code/name, explicit external reference; project phases and discipline responsibilities belong to the project module. Chat group != project; many-to-many explicit links grant no access by themselves.
5. Modular monolith/API boundaries first. PostgreSQL transactions and typed FKs for known local relations; versioned outbox/inbox and adapters for independent apps. No giant EAV, universal objects table or arbitrary type/id foreign key for core business data. JSONB for versioned extension settings/event payload, never the entire authoritative task DB.
6. Preserve old Task engine behavior through a parity matrix, not by copying SQLite JSON state. New schema replaces duplicated requester followup/assignee action as appropriate only after behavior mapping: separate WorkItem, Assignment, DeadlineEvent, optional linked followup WorkItem, checklist Subtask. The old engine remains useful as a reference and AI engine, not a second writer. All persistent task writes through one PostgreSQL command API.
7. Private task remains private even to organization admins by default. Separate permission for audited aggregate oversight; approved break-glass for exceptional content review. Project views return least-privilege summaries. Assigning a task does not confer room/document/project access. Check participant access at action/read, source revision and membership epoch; recheck after employee disable, role change, project transfer, recall, restricted sharing, guest expiry. No private message content copied to general events, logs or AI inputs.
8. Time: timestamptz for instants, original timezone for intent; local date for planned day; effective vs recorded times separate. Preserve requested/committed/check dates and prior proposals, actual completion, reopening and cancellation separately. Timezone/DST/month-end/holiday policy and recurrence rule versions explicit.
9. Concurrent commands: row locks and expected revision, unique idempotency key per actor/workspace/operation + request hash, replay same request returns same result; different payload same key conflicts. Transaction includes state, audit, deadline/assignment events, and outbox. Never claim exactly-once delivery; consumers deduplicate, retry, reconcile and dead-letter. UI uses DICE update stream + authorized reload.
10. Files: binary bytes live in authorized NAS/object storage or existing attachment storage; exact FileVersion, SourceArtifact/Segment, ArtifactRevision, InformationRepresentation are separate. Location/hash/name/date never automatically prove semantic identity. No path-based foreign keys, no duplicate document archive engine. Source retention/recall and approved evidence preservation have separate policy; references alone do not preserve or authorize content. Backup and restore include identity + DB + file manifests and event cursors.
11. AI suggestions: separate original source, extraction, candidate task/interpretation, reviewer, model/prompt/rule version and accepted command. Never auto-promote inferred work, decision, authority or causation. Store minimum content; redact by scope and retention policy. No automatic employee performance judgments from activity counts.
12. Audit: append-only business event history with actor, occurred/recorded times, reason, revision, correlation and causation. Security audit separate, no secrets. Legal retention and privacy deletion need approved redaction/tombstone workflow; immutability is not unlimited retention. Privileged DB owner can bypass ordinary controls: separate migration/runtime roles, backups, restore, read replica/report role, security tests.
13. Future analytics derive WorkCase/WorkThread/ProjectGraph and process variants as views; do not turn every inferred relation into a canonical object. Human adjudication and evidence needed for domain acceptance.

## Physical design candidate and module ownership
See SCHEMA_CANDIDATE.sql. Existing public tables unchanged. dice_core: workspace and access relationships, project reference, room mapping, external subject, command receipt, outbox. dice_tasks: categories, work items, assignment, deadline events, subtask, comment, business event, pinned source links, template/filter, recurrence rule/occurrence. dice_bridge: versioned external object references and typed append-only mapping assertions. Runtime grants deliberately absent. Additional candidate tables: typed task links, immutable module releases, workspace module flags, policy versions and preferences. Remaining planned decisions: dependency-cycle and cancellation command policy, assignment event history/projections, explicit project role and category access policies, attachment retention, notification receipts, project phase, AI proposals and their evidence. Do not claim this candidate is complete service implementation.

## Domain model interoperability
| Operational concept | Proposed relation | Classification (not final research result) |
|---|---|---|
| DICE User / workspace access | exact account ID, external subject mapping | operational shared identity; Person/Employment mapping pending |
| Project | stable operational project ID, mapped authoritative external project reference | Shared candidate; confirm against mature domains |
| Task / WorkItem | implements_action -> versioned Action, possibly many tasks per Action | Mapped; not automatically identical |
| Task assignment / acceptance | responsibility and execution commitment | Domain-specific; NOT Design Approval |
| Task completion | observed work-state event; candidate evidence for later verification | Domain-specific; NOT Verification or accepted DomainFact |
| Message/revision | SourceArtifact / SourceSegment mapping; source-native observed event | Mapped; NOT instruction/decision merely because text says so |
| File / attachment | exact FileVersion and location observation | Mapped; NOT ArtifactRevision |
| Requirement / Decision / Approval / Verification | domain-owned canonical references; distinct target versions and authorities | Domain-specific canonical semantic ownership |
| Task due-date change | local operational commitment history | Domain-specific; not Requirement supersession |
| Work thread / dashboard | derived views over scoped sources and object relations | Derived; not new canonical source |

Bridge accepts local typed mapping proposals/confirmations only. A confirmed mapping is not a canonical DomainFact, approval, verified result, or an accepted v2.6 RelationAssertion. Keep independent valid-time and recorded-time and append-only corrections, same tuple/scope on revision, old relation retraction then new target when wrong, conflicting independent assertions visible. Canonical generates/blockedBy/supersedesRequirement/supersedesDecision belong to v2.6 RelationAssertion with EvidenceUse, scope/gate, effective and known times, status; do not generate direct edges from a task status. Use owner adapter for actual versioned export and execute v2.6 SHACL/behavior tests against mapped data. A source/target URI alone grants no read authority. Record source segment, extraction vs interpretation, reviewer and method versions. Register unknown/missing version as pending rather than fabricate one.

Example: LAYEX message -> observed source revision -> reviewed Task draft -> assigned WorkItem -> committed date -> completed result -> actual design file version -> related ArtifactRevision -> separate authorized Verification -> VerificationResultAssertion -> FactAcceptance by responsible domain. At any point insufficient evidence remains unknown. A completed task cannot imply a checked drawing or approved design.

## Extension map
- Design review: Issue/Instruction/ReviewSession/Snapshot and Verification stay in Design Review; connect via bridge and project/actor identity. Maintain immutable revision and result criterion.
- Project control / supervision: site observation, NCR, RFI, Claim, EOT, schedule, BOQ and approvals have independent lifecycles. Link action/request but do not copy states into generic task.
- Documents/knowledge: logical document, revision, representation, file asset/version/location and evidence owned by Archive/Source runtime. DICE emits scoped source events and links; no duplicate archive.
- Meeting/calendar: meeting, participant, event and RSVP differ from assignment. A scheduled calendar date differs from commitment. Meeting transcript is evidence, AI summary interpretation.
- HR/attendance: Person/Employment, work schedule, AttendanceEvent, correction and policy version separate. Logged-in presence or task duration != attendance; WTS work hours != attendance worked hours.
- Commercial/finance: client/contract/revenue/expense/contribution and approval rules in separate schemas. Money uses decimal with currency and recorded exchange rate source; no generic task amount/status. Financial permissions independent.
- AI/reporting: read models, access-aware search/vector indices, per-source provenance, retraction propagation, permission filtered caches; no generic AI superuser. New modules get versioned API, schema migration, owned events and data retention settings, capability namespace.

## Operational and failure gates
| Scenario | Required behavior |
|---|---|
| Renamed employee or project; employee rehire | Identity/history retained; new employment or account only if appropriate; never reuse old subject for another person |
| Account disabled during open desktop session | All write/read APIs reject; notifications and cached views invalidated; session cutover audited |
| Two users edit same task / approve same proposal | One revision wins; other receives conflict and refreshes; no lost update |
| Retry after response lost | Same command receipt returns same record; no duplicate task/comment/recurrence |
| Project member removed, room private, message recalled/edited | Task permission and source permission separately checked; pinned revision never silently changes; unauthorized source hidden |
| Private task with project metadata | Not exposed via project list, search, reports, AI, logs, or admin aggregate drill-down |
| Task completed but drawing wrong | No automatic approval, verification or fact acceptance |
| Deadline agreed then extended / rejected / reopened | Original request and each proposal preserved; status does not overwrite temporal record |
| Future correction recorded later | as-of at/known_at preserves what was known then; no resurrection after retraction/expired correction |
| Same file hash / name, different business identity | No automatic merge; map by authoritative version and evidence |
| Timezone change / DST / month-end | Store intent zone and local slot, one occurrence per rule-slot; rule change only future occurrences |
| Offline duplicate, dropped websocket, DB restart | Durable outbox, dedupe, replay, reconciliation; no lost committed action |
| AI confidently wrong or source deleted | Candidate only; adjudication and provenance; revoke derivative access and mark unsupported |
| NAS unavailable / corrupt backup / restore of old app | Stable DB reference and explicit missing evidence state; test actual restore and app/schema compatibility |
| New module or external integration | Scoped service identity, narrow capabilities, API contract, schema/model version and feature flag; no access to unrelated tables |
| Future multi-company or external guest | Full tenant migration and negative authorization tests before enablement; no assumption current DICE messaging is tenant-safe |

## Rollout sequence and exit gates
G0 freeze prior sample mapping plan; inventory all old behavior including followup, assignment, deadline reasons, calendar, recurrence, filters, drag, confirmation and admin. Confirm project authority and scope.
G1 additive schema candidate + fixture invariant tests, migration checks on cloned PostgreSQL baseline, identity policy contract. No production DDL yet.
G2 native PostgreSQL Task repository/commands, authorization, own/private/project rows, live account state, RLS and safe connection-pool context, source ACL, idempotency, outbox and all domain parity tests. A global role or schema FK alone is insufficient.
G3 native admin project/category/member permissions and status/reporting, message cards, browser/desktop, accessibility and three languages. Use actual DICE accounts in isolated tests; no legacy Task demo data.
G4 DOUL Auth integration, MFA/passkey and lifecycle, verified issuer/subject mapping, recovery, revoked sessions, provider outage policy. Password-only current default preserved until transition; no forced reset.
G5 snapshot DB/identity and files, restore rehearsal with checksums and semantic queries, existing DICE regression, rollback-compatible additive deployment, verify empty Tasks dataset and existing accounts/messages unchanged, then approved production rollout. Keep legacy Task DB offline or archived subject to approved retention; no deletion without separate authorization.
G6 source/evidence/domain-model adapter conformance tests and controlled expansion. Shared Core promotion only after comparison of identity/lifecycle/authority/provenance and counterexamples. Re-run real workflow validation with responsible experts, not only E0.

## Password policy implementation boundary
The new central policy contract is development/services/password-policy.mjs. Existing local password creation/reset/invitation/login validators share the legacy-compatible function; actual 12-character verifier remains unchanged in production. New policy supports 8-128 Unicode code points only under verified MFA and a functioning compromised-password screening service. Future single-factor enrollment requires at least 15 characters, in line with NIST SP 800-63B-4. Target policy is not yet enabled in Keycloak or runtime registration UI; activation must use provider-side assurance and integration tests. Do not silently truncate, reset, share or expose credentials. See https://pages.nist.gov/800-63-4/sp800-63b/authenticators/.
