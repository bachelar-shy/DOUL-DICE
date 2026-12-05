# DICE Tasks - staged operational architecture (accepted 2026-12-06)

Status: accepted direction; supersedes the deployment scope in the earlier v0.1 expansion study. The historical expansion candidate and its validation remain research/reference material, not a production migration.

## Decision
Complete and stabilize DICE as an operational messaging and task platform first. Defer application of the historical DOUL AX domain models, ontologies, semantic adapters and inference to a later independently validated project. This is scope deferral, not abandonment of research or an assertion that the models are invalid.

The trade-off is explicit: immediate semantic integration offers early interoperability but increases implementation and verification coupling before real usage is understood. Completely isolated development is initially simpler but risks identity, project and history rework. The chosen middle path preserves stable operational identifiers and history without implementing speculative domain semantics.

## Scope refinement: Level 1 and Decision Engine
The owner subsequently accepted Level 1 as the explicit current data foundation and parallel independent DOUL Decision Engine development. See [LEVEL1_AND_MILESTONES.md](LEVEL1_AND_MILESTONES.md) and [WorkDecision v0.1](../decision-engine/WORK_DECISION_V01.md). Operational events and stable identifiers do not imply a canonical domain-model fact. H starts in advisory/shadow mode; no semantic runtime dependency, extra service/database, or mandatory employee field. Full Level 2-5 application remains deferred.

## Current release scope
- Existing DICE account, organization, authentication and messaging authority; no separate Task employee account or legacy sample import.
- One PostgreSQL database, one company at first; additive module-owned schemas. Stable task/project IDs, direct user FKs, explicit project membership, task-specific visibility.
- Tasks: personal and project work, assignments and acceptance, requested/proposed/committed/check deadlines, subtasks/comments, source message revision, history, filters/templates/recurrence, administrator operations and AI/quick entry parity as incremental implementation gates.
- Concurrency control, idempotency, scoped notification/reconciliation, authorization, migration versioning, recoverable backups and real user acceptance. A durable task event may support later integration without requiring an enterprise event platform today.
- Shared credential policy: minimum eight characters with verified MFA for new central enrollment; retain current verifier compatibility until provider assurance and rollout tests pass. No bulk reset or common password.
- DICE UI/UX and KR/VI/EN preserved. No iframe, second login or second authoritative writer.

## Deferred, not required for current release
- Domain Bridge schema and semantic mappings, DOUL v2.6 conformance/SHACL, Requirement/Decision/Action/Verification/DomainFact canonical objects, graph/inference engines, evidence ontology.
- Enterprise Person/Employment master, multi-company and guest isolation, generic module registries, universal outbox infrastructure, external domain integrations, speculative microservices.
- No domain-model dependency on the operational create/update/query path. No empty ontology tables just to reserve names. Existing domain research stays in its own repository and the historical design files.

## Future compatibility without early implementation
Use immutable identifiers, typed local relationships, explicit source version references, separate task/assignment/deadline lifecycles, timestamped actor/reason/revision history, versioned migrations and APIs. Keep task completion distinct from verification or approval; a chat message is an observed source, not automatically a decision. Keep project/chat membership distinct. Do not add generic semantic fields or duplicate operational records to anticipate a future ontology.

After real operating data exists, evaluate a bounded workflow and map operational events to independently validated domain concepts. Build the adapter then, with versioned mapping, authority, provenance and counterexample tests; do not rewrite historical events or infer facts from completion alone. The historic 29-table candidate is optional reference, not a required future schema.

## Delivery order
1. Native PostgreSQL migration and core task command/read API; direct DICE identity; no sample SQLite.
2. Full task behavior parity, project/category administration, chat integration and DICE UI, notifications and recurrence.
3. Central authentication and safe eight-character MFA rollout; desktop/AI integration and all regression, privacy, concurrency, restore and release tests.
4. Controlled deployment and actual staff use; stabilize with feedback.
5. Independently prioritize additional modules; subsequently assess domain-model integration using real evidence.

Existing production DICE v0.0.26 remains intact until a verified release. The previous sample-pilot adapter is a compatibility fixture only. Do not activate it. No schema deployment or legacy database deletion is implied by this design decision.
