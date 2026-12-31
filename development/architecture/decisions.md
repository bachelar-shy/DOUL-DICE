# Architecture decisions
## ADR-001 (accepted): independence
Application service endpoint must be stable and configurable; no physical server IP embedded in released apps. No dependency on macOS-only runtime APIs. Persist data separately from runtime; ARM64/AMD64 deployment and backup/restore tests are gates. TLS gateway candidates not yet chosen; no public exposure of prototype.
## ADR-002 (provisional): local protocol test
Node built-in HTTP and SQLite are a small, dependency-free fixture for testing durable message writes, membership checks, monotonic cursor catch-up and idempotency. This is not the production backend selection. Production candidates: existing Matrix implementation vs independently designed standard HTTPS event API with PostgreSQL. Compare native SDK maturity, synchronization, push, auth, operation, licensing and migration before selection.
## ADR-003 (open): encryption and retention
Decide organization retention, E2EE/key recovery policy, account identity and audit before real data is admitted.
## ADR-004 (accepted): release discipline
Separate fake dev identity from production login; all prototypes restricted to loopback. No real conversation ingestion. Only enable public HTTPS after security and operations gates. Store secrets/data outside Git; no unapproved production changes.
## ADR-005 (open): migration
Stable domain and identity namespaces, versioned schemas, encrypted offsite backup, media and key consistency, restore tests and cutover/rollback runbook. Initial prototype verifies SQLite restart/restore only, not cross-host production migration.

## ADR-006 (proposed): desktop client architecture
See adr-006-desktop-client.md and rea-handoffs/windows-desktop.json. Shared UI/native shell is preferred for experiment only; comparative measured evidence and independent review required before acceptance.

## ADR-007 (proposed): additive read-only bounded message window API
See adr-007-bounded-message-window-api.md and specs/message-window-api-m01.md. Phase A defines and implements only the additive server endpoint (`GET /api/rooms/:room/messages/window`) symmetrically across SQLite and PostgreSQL without altering legacy `/messages`, `/events`, or frontend files; Phase B frontend integration awaits M02 review and host PostgreSQL validation.
