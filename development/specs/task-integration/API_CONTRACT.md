# Integration contract v0 (development only)

## Identity boundary
The OIDC adapter must verify signature, issuer, audience, expiry, nonce and authorization flow state before handing claims to the identity resolver. Its input is a trusted server-side validated claims object, never arbitrary HTTP request data. Resolve by exact issuer and subject using an approved mapping registry. Map to existing DICE ID and, when provisioned, existing Task ID; no guessed or automatic link. The DICE and Task account states must be checked authoritatively on access; a valid IdP session does not imply Task access.

Initial pure `createIdentityLinks` module validates an injected fixture registry and resolves only enabled links; it has no HTTP routes or production integration. The `resolve` method is not a JWT verifier and must not be called on unverified claims. Task-only disable or absent mapping denies Task access but does not block an otherwise authorized DICE user. The final adapter will recheck live account state and revoke sessions on suspension, reset, or unmapping. Signed OIDC authorization-code exchange and a browser-bound one-use session exchange are implemented in explicitly enabled loopback fixture mode. Persistent mapping storage, admin-authorized mapping, production callback, token refresh/revocation and rollback remain pending.

## Task domain boundary
Proposed DICE `/api/tasks/*` service routes derive the actor from verified server session, reauthorize DICE and Task access, then translate explicitly allowed operations to the existing Python domain service. Task `/api/live` currently uses authenticated browser sessions and is not a service-to-service interface; do not replay cookies, forward passwords or use a universal admin token. Define a scoped service audience, authenticated delegation, per-user authorization, idempotency, revisions, bounded input and error mapping before enabling routes. Keep existing Task permissions and private tasks by default. The existing Python service remains the single writer; existing app continues operating during development.

## Chat source boundary
A source link consists of immutable DICE room/message IDs and a Task ID. It is not authorization. Recheck room membership and Task visibility when retrieving; do not expose private message contents to unrelated Task users or ingest messages automatically. Task cards reference authoritative state, and retries may not create duplicate tasks or messages.

## M2/M3 fixture implementation
The optional fixture-only Tasks routes invoke the pinned Task Python domain engine with a disposable SQLite database. Assignment negotiation and source-link metadata are written with the domain state. Source reads are reauthorized in DICE. Assignment creation preserves existing Task admin policy. Cards are permission-scoped links rendered below source messages, not a broadcast message type. The chat preview uses polling and Tasks uses refresh; durable event delivery and production service-to-service delegation remain release gates. No production flag or database migration is enabled.

## Continuation
Persistent identity approval/revision and linked fixture-session invalidation are implemented. A scoped RS256 service delegation candidate binds the exact operation, body, approved user link and short-lived unique nonce; Python verifier persists replay prevention. The live gateway, Keycloak client and provider refresh/logout are not enabled. Task mutations use scoped DICE invalidation notifications in the fixture, with a periodic reconciliation and deferred refresh when editing. The original Task engine also runs a bounded recurrence tick in the fixture.

## PostgreSQL replacement decision (2026-12-06)
The previous Task sample-pilot API adapter is a non-release compatibility fixture. Target authority is DICE PostgreSQL with actual DICE user IDs, work-item commands, relational task records, immutable source revisions and versioned semantic mappings. Do not enable sample-pilot configuration or copy legacy sample data. Exact API DTO mapping and PG command implementation are still pending. See db-design/DATABASE_ARCHITECTURE.md.

## Accepted staged scope (2026-12-06)
See db-design/CURRENT_SCOPE.md. Domain Bridge, model adapters and inference are deferred. The native PostgreSQL API uses direct DICE identity, typed local project/task/assignment/deadline/source references and revisioned history. There is no separate Task authentication session or remote Task service required. Historic sample-pilot and delegation contracts are retained as reference only.

## Native PostgreSQL v1 API
The implementation is development/services/tasks/{postgres-tasks,native-routes}.mjs. Existing DICE identity/session and direct user IDs are authoritative. Native API feature flag is test-only until UI and security gates pass. GET /api/tasks/access, /catalog, /items, /detail; POST /api/tasks/action, /api/admin/tasks/projects, /api/admin/tasks/membership. No sample user mapping and no Domain Bridge. See db-design/NATIVE_POSTGRES_V1.md for coverage and limits.

## Native Tasks UI contract v2
Native view and replies, recurrence-preview, and GET admin/tasks/projects added; native schema readiness requires migrations 1 and 2. Existing task action endpoint handles owner-scoped preferences, confirmed deletion, batch recurrence, followup classification/recheck. Analyze endpoint requires explicitly injected provider, otherwise 404; /api/info advertises capability separately, result contains review-only drafts and operation count, never executable existing-task commands. See db-design/NATIVE_POSTGRES_PARALLEL_01.md.
