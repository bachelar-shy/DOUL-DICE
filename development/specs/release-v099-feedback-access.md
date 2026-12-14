# DICE 0.9.9 — Feedback automation access and administration controls

Candidate scope:
- Feedback Center master/scoped access restrictions, restart-safe audit trail, claim invalidation, and localized admin UI. Existing private provisioning remains the upper bound; no new permissions.
- Add direct Change department to the employee detail More menu using the existing authorized single/batch department operation; preserve expected-department concurrency check and cancel focus, without extending role grants.
- Self-contained Calendar synthetic replay and staffing DTO privacy regression, Projects timeline marker measurements.
- PC web application only. No new schema migration, mobile expansion, account deletion/resource-transfer policy, or financial formula changes.

Release gates:
- Exact candidate source, full regression, disposable PostgreSQL and browser scenarios, MCP package test, and a fresh verified backup restore.
- Confirm no active meetings; preserve identity, existing permission scopes, all database paths, and previous runtime. Post-deployment verify health, anonymous denial, trusted TLS endpoints and exact served bytes.
- A verified candidate is not proof of deployment or complete Lark/Monograph equivalence.
- Rollback must not re-enable access revoked in the new build. If an automation-policy mutation has occurred, do not revert to a binary that ignores the restriction.
- No new release-link approval is implied; retain earlier records and do not mark feedback tickets resolved without matching evidence.

Independent pre-release QA: full regression 457/457, Feedback PG17/browser 21/21, Admin PG17/browser and cross-module PG17 scenarios passed; synthetic HTTP authorization and fresh isolated backup restoration passed. Original-equivalence differences and unavailable evidence remain separately tracked.
