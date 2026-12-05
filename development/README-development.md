# DICE development source (0.0.24)

This is the persistent next-version development tree. Subsequent implementation
changes belong here, not in one-off REA evidence copies. The operating runtime is separately managed; do not mutate its files or database as part of feature development.

Run synthetic development on loopback only from this directory:
```sh
DICE_MODE=fixture DICE_UI_VERSION=v024 DICE_DB=.data/dice-v024-dev.sqlite PORT=18823 node services/server.mjs
```

The schema-16 migration is additive, but old binaries refuse the newer schema.
A real release requires an approved backup, migration plan, and rollback to
the pre-migration copy. Do not point the next build at the existing service DB.

Origin: continuation-next-20261205.rGHGZe/continuation-next-summary.json.
Included: attachment expected-inventory and hash checking, membership epochs,
durable operation queue, Mac search shortcut guard. Full Lark equivalence,
PostgreSQL migration, SSO, and S3 tenancy are not release-accepted.

## v0.0.23 implementation
- Operation-keyed IndexedDB queue, attachment inventory integrity checks, membership lifetime validation, reconnect retry in the active chat, blocked-item review and explicit recovery/discard.
- Mac global search shortcuts with input composition and modal guards.
- Optional injected PostgreSQL workspace adapter: chat-list preference and room read-cursor GET/POST routes. Fixture-only; no default PostgreSQL connection or production fallback. The compatibility schema in infra/postgres is v15, not a completed schema-16 port.
- Tests: npm test; the browser scripts (DICE_PLAYWRIGHT_PATH and DICE_CHROME_PATH); npm run test:storage; npm run test:inventory; npm run test:postgres:workspace (requires local Docker and pg, or DICE_PG_MODULE). Create .data before report-producing tests.
- Remaining release gates: full backend migration and atomic signals, SSO/device auth, S3 tenant isolation, multi-host recovery, long-outage and multi-device verification, full original UI acceptance.

## PostgreSQL core API and cross-room recovery (2026-12-05)
- The optional postgresCore adapter now implements room membership/epochs, message history and send, edit, attachment delivery, mention/format/quote projection, event pages, read state, draft GET and chat-list preference GET/POST.
- Apply the v15 compatibility schema and core-schema-v16.sql only to an isolated PostgreSQL fixture. The upgrade rejects known-corrupt attachments; observed legacy inventory is not historical proof. The two imported event triggers are replaced by explicit atomic event inserts.
- Message/event/recipient revision writes share one transaction. The repository serializes writes per room and orders recipient stream updates. Membership INSERT/DELETE also wakes affected recipients. The optional core HTTP API reports its backend and refuses unmigrated routes and HTML entry points (501); it is not a complete PostgreSQL-backed product.
- Test with npm run test:postgres:core. Identity still resides in the synthetic SQLite fixture. No live deployment or default PostgreSQL connection is enabled.
- The ordinary SQLite-backed web UI drains admitted pending work in inactive rooms and threads at reconnect/visibility/room-change wakes, up to 12 inactive operations per wake. Unsent drafts do not enter the queue automatically. Dedicated chat windows only drain the active chat; unrelated local drafts are retained.
- Test with npm run test:browser:inactive-outbox. Full tenant security, group/social/search/thread/draft write migration, long-poll scaling, SSO, S3, real-device offline and operating-scale cutover remain release gates.

## Five-stage trial delivery (2026-12-05)
- PostgreSQL schema migrations v15 compatibility, core v16, workspace v17, stream notification v18. New room/group/directory/profile, labels/flags, global search, inbox, ephemeral activity and durable scheduling APIs are connected to the same core backend.
- Explicit postgresWebFixture mode serves the real web UI; SQLite identity is restricted to synthetic fixture accounts. Admin and external translation remain gated. No staff deployment or silent SQLite domain fallback.
- importSyntheticFixture verifies schema-16 fixture snapshots, all migrated table row hashes, preserved membership epochs and identity high-water values. Credentials and sessions excluded; nonempty target refused. No real operating data imported.
- PostgreSQL NOTIFY is only a wake hint; authorized database revision and event cursor remain authoritative. Poll fallback remains. Independent processes tested for concurrent commits, restart catchup and timer scheduling.
- Native Apple Silicon app bundles Node and WebKit, with independent search window and same-origin handoff. Browser and actual hidden WebKit tests cover search and draft/caret restoration. Native physical keyboard, multi-monitor, notification and full Lark parity not release-certified.
- Separate loopback synthetic trial only. SSO and S3 IAM remain blocked by prior execution restrictions; attachments use verified database bytes, not a production object-store backend.

## Active v0.0.24 release
The v0.0.24 application was deployed to the existing PostgreSQL password-only pilot with its protected identity store retained. See `specs/release-handoff-v024.md` for the verified release status and remaining gates. Consult the protected local deployment records for the actual runtime paths, endpoint and backups. Do not reuse prior cutover scripts or target a live database from fixture tests.
