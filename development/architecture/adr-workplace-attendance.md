# Workplace Attendance phase 1 architecture proposal

Status proposed. Baseline `4b26419`. Scope is the existing DICE loopback fixture and one responsive browser client.

| Alternative | Boundary and measurable criteria |
| --- | --- |
| A. DICE modular extension, shared web UI | Reuse DICE bearer validation and current organization records. Attendance owns its schema, write transactions and UI. Measure added processes and trust boundaries (target zero), feature-off/startup compatibility, authorization negatives and the PRD's 300-request fixture workload. |
| B. Separate Attendance service with DICE identity adapter, shared web UI | Dedicated deployable and database isolate failure and backups. Compare at equivalent scope with at least one extra process and a service identity boundary. Measure revocation/transfer consistency, p95, migration/rollback and recovery while the adapter is unavailable. |
| C. Separate mobile/native UI alongside desktop web | Compare client divergence, offline durability, accessibility and device test cost with a shared browser UI. The PRD prioritizes phone browsers. |

A is the fixture candidate. Its synchronous SQLite transactions match the baseline fixture, and attendance migrations have their own namespace and revision. A production PostgreSQL decision requires independent comparison of A and B for equivalent workloads, permission freshness, operational isolation, migration/backups and rollback. Native code, new services and production integration require the applicable review first.

## Provisional API and state contract

`/api/workplace/attendance` is same-origin, authenticated and off by default. Fixture enablement is an explicit server constructor option. DICE identity and current department remain authoritative. Attendance assigns permissions explicitly, including separate review, configuration and export capabilities. An effective review assignment picks one currently authorized primary or designated alternate. Every request rechecks access.

Raw punches, correction requests, decisions and accepted configuration versions are immutable. A transactional segment projection owns current version, open/closed state and references to evidence. Request receipts are bound to the authenticated account and canonical request payload. Date reporting uses the site time zone, preserves unknown totals, and unions overlapping durations before subtracting the applicable break union. Attendance stores no location coordinates and has no integration to other work modules.

Browser queue records contain only account, punch kind, selected location, device time/zone, correlation and request identifiers. The client sends in FIFO order and removes a row only after a matching server receipt. Offline UI is restored for the same confirmed browser session. Fixture rollback disables routes and preserves the journal and client queue. A separate reversible restore rehearsal uses a temporary snapshot.

The implementer may measure the candidate and record functional results. The reviewer must be assigned independently and sign the architecture and evidence before acceptance.

## Fixture results and comparison limits

The candidate adds zero runtime processes and zero new service identity boundaries. The working-tree suite recorded 300/300 admissions within two seconds and zero duplicate or lost raw punches using in-process HTTP handler timing. Playback, disabled-route rollback, and a forward migration of existing DICE fixture data passed. One Chromium implementation covered both browser layout families. The DICE concept figures and automated candidate runs are the current UI evidence.

The fixture grants organization scope through the existing DICE department, with separate current reviewer, operator and exporter privileges. A production site-specific organization or account mapping needs review with the real operating model. PostgreSQL runtime behavior, separate-service performance, native/device lifecycle and office-network timing have no comparable measurements here. The release lineage identified in the private receipt is newer than this branch baseline. The release gate requires validation against a fresh integration candidate.
