# DICE-REA-M01 Phase A Specification — Additive Bounded Message Window API

- **Scope**: Server-only additive read-only endpoint (`GET /api/rooms/:room/messages/window`).
- **Branch / Base**: `fix/rea-message-window-api-20270101` based on `a3c3a8b78e2baee65bc3dd392bce24dd71fd3ac2`.
- **Related ADR**: `development/architecture/adr-007-bounded-message-window-api.md`.
- **Legacy Preservation**: `GET /api/rooms/:room/messages` (`history`), `GET /api/rooms/:room/events` (`events`), and all frontend files under `development/apps/` are untouched in Phase A.
- **REA Evidence Classification**:
  - **Observed DICE source**: `development/services/events.mjs`, `development/services/postgres-messages.mjs`, `development/apps/web/v018/core.js:572` (`events?after=0` pages 100 events per call -> 1/10/100 calls for 100/1k/10k fixtures).
  - **Background reference**: Lark static package separates first screen / previous page / specified position (design inspiration only; no proprietary code/protocol copied; no Lark-equivalence asserted).
  - **Independent DICE implementation**: `development/services/message-window.mjs`, wired symmetrically into `development/services/server.mjs`, `development/services/postgres-messages.mjs`, and `development/services/postgres-core-routes.mjs`.

---

## 1. Endpoint Contract

```http
GET /api/rooms/:room/messages/window
Authorization: Bearer <64-hex session token>
```

- **Read-Only**: Non-`GET` methods (`POST`, `PUT`, `PATCH`, `DELETE`, etc.) return `405 Method not allowed`.
- **Response Headers**: `Content-Type: application/json; charset=utf-8`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`.
- **Room Identifier Pattern**: `[a-z0-9-]+` (same as `/messages` and `/events`).

### Query Parameters (Strict Whitelist)

Only the following keys are permitted. Any unknown parameter (e.g., `offset`, `skip`, `page`, `q`, `search`, `after`, `before`, `cursor`, `actor`) returns `400 Unsupported window parameter`. Any duplicated key returns `400 Duplicate window parameter`.

| Parameter | Type / Format | Default | Rules |
| --- | --- | --- | --- |
| `mode` | `latest` \| `before` \| `after` \| `around` \| `first_unread` | `latest` | Empty or unknown value -> `400 Invalid window mode` |
| `limit` | Positive safe integer (`/^[1-9]\d*$/`) | `50` | Must satisfy `1 <= limit <= 100` (`MAX_WINDOW_LIMIT = 100`); otherwise `400 Invalid window limit` |
| `anchor_seq` | Positive safe integer (`/^[1-9]\d*$/`) | none | Forbidden for `latest` and `first_unread`; mutually exclusive with `anchor_id`; required (with `anchor_id` alternative) for `before`, `after`, `around` |
| `anchor_id` | Canonical UUID (`/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i`, normalized lowercase) | none | Forbidden for `latest` and `first_unread`; mutually exclusive with `anchor_seq`; required (with `anchor_seq` alternative) for `before`, `after`, `around` |
| `membership_epoch` | 32-char lowercase hex (`/^[a-f0-9]{32}$/`) | omitted | Optional strict epoch check; invalid syntax -> `400 Invalid membership epoch`; mismatch against current `member_epochs.epoch` -> `403 Membership changed; review pending message` |

### Mode Semantics

| Mode | Anchor | Positioning & Window Selection | `event_watermark` | `event_cursor_eligible` |
| --- | --- | --- | --- | --- |
| `latest` | Forbidden | Newest `<= limit` messages in ascending `seq` order (`has_newer: false`, `positioned_by: "latest"`) | Authoritative `MAX(event_seq)` (or `0` if empty) | `true` |
| `first_unread` | Forbidden | Finds earliest message in room with `seq > room_reads.last_seq`, `sender_id <> actor`, not hidden for `actor`, not recalled. If found: centered `around` window with edge backfill (`positioned_by: "first_unread"`). If none: falls back to `latest` (`positioned_by: "latest_fallback"`, `first_unread.seq: null`). | Authoritative `MAX(event_seq)` (or `0` if empty) | `true` |
| `before` | Required (`anchor_seq` or `anchor_id`) | Up to `limit` messages with `seq < anchor.seq`, returned in ascending `seq` order (`has_newer: true`). Anchor itself is never included; any validated in-room anchor is accepted as pagination boundary so scrolling across recalled/hidden edges never stalls. | `null` | `false` |
| `after` | Required (`anchor_seq` or `anchor_id`) | Up to `limit` messages with `seq > anchor.seq`, returned in ascending `seq` order (`has_older: true`). Anchor itself is never included; any validated in-room anchor is accepted as pagination boundary. | `null` | `false` |
| `around` | Required (`anchor_seq` or `anchor_id`) | Balanced window of `<= limit` messages centered on `anchor` (`floor((limit-1)/2)` before + `anchor` + remaining after, with edge backfill if one side hits room start/end), returned in ascending `seq` order. Rejects recalled or actor-hidden anchors with `409 Message unavailable`. | `null` | `false` |

### Response Payload (`200 OK`)

```json
{
  "room_id": "general",
  "mode": "latest",
  "positioned_by": "latest",
  "limit": 50,
  "max_limit": 100,
  "membership_epoch": "0123456789abcdef0123456789abcdef",
  "messages": [],
  "bounds": {
    "oldest_seq": null,
    "newest_seq": null,
    "count": 0
  },
  "has_older": false,
  "has_newer": false,
  "anchor": null,
  "first_unread": null,
  "event_watermark": 0,
  "event_cursor_eligible": true
}
```

- `messages`: Canonical projected messages identical to `GET /api/rooms/:room/messages` and `GET /api/rooms/:room/events` (preserving `hidden`, `recalled`, `reply_partial`/`reply_range`/`reply_text` redaction, `revision`/`edited_at`, `mentions`/`mention_spans`, `format`, `attachments`/`attachment`, PG `attachments_unavailable`, `forwarded`, PG `typed_card_kind`).
- Runtime invariants enforced before serialization (`buildWindowResponse`):
  - `messages.length <= limit <= 100`
  - Strictly ascending `seq`, unique `id`, and `m.room_id === room_id`
  - `event_cursor_eligible === true` and non-negative integer `event_watermark` iff `mode` is `latest` or `first_unread`; `event_cursor_eligible === false` and `event_watermark === null` for `before`, `after`, `around`.

### Error Status Matrix

| Status | Condition |
| --- | --- |
| `400` | Unknown/duplicate query parameter, invalid `mode`, `limit` outside `1..100` or malformed, missing/conflicting/malformed anchor, malformed `membership_epoch` |
| `401` | Missing/invalid/expired Bearer session or pilot session policy expiration |
| `403` | Cross-origin/invalid host, disabled account (`employee_profiles.enabled = 0`), non-member / revoked membership / nonexistent room (`Not a room member`), or stale `membership_epoch` (`Membership changed; review pending message`) |
| `404` | Anchor not found in this room (identical for nonexistent and cross-room `anchor_id` / `anchor_seq` -> zero other-room anchor oracle) |
| `405` | Any HTTP method other than `GET` |
| `409` | `mode=around` targeting an in-room message that is recalled or hidden for the requesting actor (`Message unavailable`) |
| `500` | Fail-closed invariant failure (e.g., snapshot message `(id, revision)` lacks a covering `room_events` row with `event_seq <= event_watermark`) |
| `501` | `mode=first_unread` on deprecated hybrid `postgresWorkspace` fixture (no single-DB atomic transaction across `room_reads` and `messages`) |

---

## 2. Transaction Isolation & Window-to-Events Handoff Semantics

### PostgreSQL (`postgres-messages.mjs`)
1. `withPgTransaction(pool, ...)` opens a `READ COMMITTED` transaction.
2. Pre-lock enabled check (`users LEFT JOIN employee_profiles ... COALESCE(e.enabled,1)=1`) fails closed immediately if the actor is already disabled (takes no row lock before `rooms`).
3. `access(c, room, actor, false, q.membershipEpoch)` executes:
   - `SELECT id FROM rooms WHERE id=$1 FOR SHARE`
   - `SELECT e.epoch FROM members m JOIN member_epochs e USING(room_id,user_id) WHERE m.room_id=$1 AND m.user_id=$2 FOR SHARE OF m,e`
4. Post-lock enabled recheck runs immediately **after** `access()` acquires `rooms FOR SHARE` (still without taking any extra lock before `rooms`, preserving exact lock order `rooms -> members/member_epochs`). This closes the narrow race where an administrator disables `employee_profiles.enabled = 0` while the request was blocked waiting on `rooms FOR SHARE`, failing closed with `403 Account unavailable` before any messages or watermark are read.
5. Every sanctioned room mutation in PostgreSQL (`send`, `edit`, `recall`, `hide`, `bulkHide`, `reply`, `forward`, `scheduled deliver`, `publishTypedMailCard`, `modifyGroup`, `markRead`) acquires `SELECT id FROM rooms WHERE id=$1 FOR UPDATE` before modifying `messages`, `message_edits`, `room_events`, `message_recalls`, `message_visibility`, `members`, or `room_reads`.
6. Because `FOR SHARE` conflicts with `FOR UPDATE`:
   - Any in-flight room write commits (or rolls back) before `access()` returns.
   - Any concurrent room write arriving after `access()` blocks on `FOR UPDATE` until this read transaction commits.
7. Inside the room-locked window:
   - `watermark = COALESCE(MAX(event_seq), 0)` is read from `room_events WHERE room_id=$1`.
   - Window rows are read using existing `messages_room_seq` index.
   - `verifySnapshotCoverage` checks in a single query (`WHERE room_id=$1 AND event_seq<=$2 AND message_id=ANY($3::text[])`) that every returned message `(id, revision)` has a covering `room_events` entry `<= watermark`, failing closed with `500` otherwise.
   - Canonical projections are assembled with `project(c, row)`.
8. Post-snapshot `message.created` and `message.edited` writes allocate strictly greater `event_seq > watermark` after `FOR SHARE` releases and are delivered by `GET /api/rooms/:room/events?after=<event_watermark>` with zero gaps.
9. Post-snapshot `recall` and `hide` mutations (which do not append to `room_events` in DICE's schema) commit after `FOR SHARE` releases, bump `dice_core_stream` (`bump`/`bumpUser`), and propagate via `/api/updates` -> `/api/rooms/:room/social` plus redacted projections on any subsequent `/window` or `/events` read.

### SQLite (`message-window.mjs` + `server.mjs`)
1. Runs inside `BEGIN DEFERRED ... COMMIT` in WAL mode (`PRAGMA journal_mode=WAL`), pinning a single consistent point-in-time read snapshot across disabled-account check, membership + `member_epochs` check, `room_events` watermark, `room_reads`, window queries, `verifySnapshotCoverage`, and canonical `project(m, actor)`.
2. SQLite write transactions serialize via `BEGIN IMMEDIATE` and populate `room_events` via `dice_message_created` / `dice_message_edited` triggers in the same transaction.
3. Verified via `EXPLAIN QUERY PLAN` that window queries use `messages_room_seq` and watermark queries use `room_events_room_seq` with zero schema migration.

### Client Cursor Rule (For Future Phase B)
- Clients MUST ONLY initialize `eventCursor = response.event_watermark` when `response.event_cursor_eligible === true` (initial `latest` or `first_unread` room load).
- Clients MUST NEVER modify `eventCursor` from `before`, `after`, or `around` responses (where `event_watermark === null` and `event_cursor_eligible === false`).
- **`first_unread` with `has_newer === true` Gap Rule**:
  - When `mode=first_unread` positions on an unread message in the middle of a room (`positioned_by: "first_unread"`, `has_newer: true`, `event_cursor_eligible: true`, `event_watermark: W`), the client sets `eventCursor = W` to track post-snapshot events, **but MUST NOT append live `message.created` events (`seq > bounds.newest_seq`) directly onto the loaded middle window while `has_newer === true`** (doing so would silently skip intermediate messages between `bounds.newest_seq` and the live tail).
  - While `has_newer === true`:
    - Live `message.edited` events from `/events?after=eventCursor` update any matching already-loaded message in place.
    - Live `message.created` events advance `eventCursor` and may update unread/new-message indicators, while preserving `has_newer = true`.
    - Forward timeline continuity is loaded sequentially via `mode=after&anchor_seq=<bounds.newest_seq>` until `has_newer === false` (or by jumping to tail via `mode=latest`, which resets `has_newer = false` and refreshes `eventCursor` from the new `event_watermark`).

### In-Process HTTP Test Helper (`createDice(...).dispatch`)
- `development/services/server.mjs` exposes `dispatch(req, res)` on the object returned by `createDice(...)`, forwarding directly to `server.emit('request', req, res)`.
- Purpose: allows deterministic in-process HTTP server tests inside sandboxes where loopback TCP `connect(127.0.0.1)` is blocked (`EPERM`), while still exercising the full HTTP request handler (`Host` allowlist, `Origin` check, Bearer token & pilot session validation, route matching, status codes, headers, and JSON serialization).
- Security boundary: it is a local JavaScript method on the service instance (parallel to `snapshot`/`provision`), NOT a network endpoint, and relaxes zero HTTP or auth checks.

---

## 3. SQLite vs PostgreSQL Symmetry Summary

| Behavior | SQLite (`server.mjs` + `message-window.mjs`) | PostgreSQL (`postgres-messages.mjs` + `postgres-core-routes.mjs`) |
| --- | --- | --- |
| Query validation (`parseWindowQuery`) | Shared module | Shared module |
| Around centering & edge backfill (`sliceAroundAnchor`) | Shared module | Shared module |
| Response invariants (`buildWindowResponse`) | Shared module | Shared module |
| Transaction boundary | `BEGIN DEFERRED ... COMMIT` (WAL snapshot) | `withPgTransaction` + `rooms FOR SHARE` + `members/member_epochs FOR SHARE` |
| Fail-closed watermark coverage check | `(room_id, message_id, revision, event_seq <= watermark)` | Batched `room_events` `(message_id, revision)` check `<= watermark` |
| Cross-room anchor oracle protection | `404 Anchor message not found` | `404 Anchor message not found` |
| Hidden/recalled anchor in `around` | `409 Message unavailable` | `409 Message unavailable` |
| Hidden/recalled boundary in `before`/`after` | Allowed as boundary, excluded from rows | Allowed as boundary, excluded from rows |
| Canonical projections | Existing `project(m, actor)` | Existing `project(c, row)` (incl. `attachments_unavailable`, `typed_card_kind`) |
| Schema migration required | None | None |

---

## 4. Verification Scope & Local Evidence

### Executed Locally (Automated Synthetic Tests — Inside Sandbox)
- **Command**: `cd development && node --test tests/message-window.test.mjs`
- **Coverage (6 test suites)**:
  - Unit tests: `parseWindowQuery` (all valid modes + 39 malformed/unsupported/duplicate cases), `sliceAroundAnchor` (middle/start/end/backfill/`limit=1`), `buildWindowResponse` fail-closed invariant checks.
  - SQLite local server synthetic tests (in-process HTTP `dispatch` through real `server.mjs` handler):
    - Auth (`401`), method restrictions (`405`), host/origin (`403`), empty room (`latest`, `first_unread`, `404` anchors).
    - **100 / 1,000 / 10,000** message synthetic fixtures: verified `latest` (`<=100`) completes in **1 call** vs **1 / 10 / 100** calls on legacy `/events?after=0`; verified full 100-message backward walk with zero gaps/duplicates, bounded `before`/`after`/`around` (by `anchor_seq` and `anchor_id`), empty `before` (`anchor_seq=1`) and empty `after` (`anchor_seq=10000`) boundaries (`event_watermark: null`, `event_cursor_eligible: false`), `first_unread` hit, caught-up `latest_fallback`, and hidden/self/recalled unread fallback to `latest_fallback`, plus `EXPLAIN QUERY PLAN` index usage (`messages_room_seq`, `room_events_room_seq`).
    - Canonical projection byte-for-byte parity with legacy `/messages` (`history`): edits, partial quotes (including stale quote invalidation), reply-to-hidden asymmetric redaction, attachments, mentions/spans, formatting, forwarded cards, edited+hidden, edited+recalled.
    - Cross-room membership denial (`403`), zero other-room anchor oracle (`404` identical for cross-room vs nonexistent on `around`/`before`/`after` for both `anchor_id` and `anchor_seq`), asymmetric visibility (`409` vs `200` on `around`, asymmetric `first_unread`), pagination across hidden/recalled edges.
    - Membership revoke (`403`) and rejoin (new `membership_epoch`, stale epoch `403`, fresh epoch `200`).
    - Concurrent send/edit/recall `window -> events` handoff with interleaved `before` pagination (verifying zero missed events and `event_watermark: null` on older fetch).
    - Fail-closed watermark consistency (`500` when a `room_events` row is missing).
    - Legacy `/messages` and `/events` contracts verified unchanged.
  - PostgreSQL repository + `createCoreRoutes` contract-pool tests:
    - 1,000-message synthetic fixture, `FOR SHARE` room lock verification, all 5 modes (`latest`, `first_unread`, `before`, `after`, `around`), empty `before`/`after` boundaries, hidden/self/recalled `first_unread` `latest_fallback`, malformed/unsupported params, cross-room denied & zero anchor oracle, hidden/recalled asymmetric visibility, damaged attachment projection (`attachments_unavailable`) matching `history`, serialized concurrent `FOR UPDATE` send vs `FOR SHARE` initial snapshot + post-snapshot send/edit `window -> events` handoff, revoke/rejoin epoch checks, steady-state disabled account (`403`) AND wait-on-room-lock disabled-account race (post-`FOR SHARE` recheck returns `403 Account unavailable`), fail-closed missing-event watermark (`500`), and legacy `history`/`events` unchanged.
  - Hybrid `postgresWorkspace` fixture test:
    - Verifies `mode=first_unread` fails closed with `501` while `latest`, `before`, `after`, `around` continue working cleanly on SQLite.

### Expanded Host PostgreSQL 17 Validation (`development/tests/postgres-message-window-m01.mjs`)
- Boram verified against isolated disposable `postgres:17-alpine` Docker container (8 scenario groups):
  1. `pg17_10k_latest_bounded_and_explain`: Representative multi-room distribution (10,000 rows in `general` `seq 1..10000` + 30,000 rows across 4 additional rooms `noise-1..4` `seq 10001..40000`, `VACUUM ANALYZE`). The previous host plan filtered 30,000 unrelated rows via `messages_pkey`. The revised fixture imports the exact service statements for `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)`. It requires a single `messages_room_seq` room scan returning exactly 51 keys for latest, before and after, one for the immediate unread hit, and zero for after-end and caught-up. It also requires one `room_events_room_seq` watermark row. Checks reject sequential scans of those tables, filtered rows, excess rows across loops and more than 200 shared blocks per message scan or 20 per event scan. Actual PG17 host run passed (8/8 groups). Bounded latest/before/after each read 51 keys with 0 rows filtered and 3/4/3 key shared buffers; measured database-only execution 0.432/0.331/0.353 ms. Also verifies `latest <= 100`, room-scoped `event_watermark = 10000` despite global `event_seq = 40000`, malformed `400`, and non-GET `405`.
  2. `pg17_before_after_empty_boundaries_and_around_backfill`: empty `before` (`seq=1`) and empty `after` (`seq=10000`) boundaries with `event_watermark: null`, `around` `anchor_seq === anchor_id`, start/end edge backfill, non-empty `before`/`after`.
  3. `pg17_first_unread_read_and_latest_fallback`: `/read` at 5000 -> `first_unread` at 5001 (`has_newer: true`), `/read` at 10000 -> `latest_fallback`, and self + hidden + recalled messages after `last_read` -> `latest_fallback`.
  4. `pg17_canonical_legacy_projection_parity`: UTF-16 mentions/spans, format, multi-part attachments + damaged `part=1` (`attachments_unavailable: true`), valid & stale partial quotes, asymmetric hide + reply-to-hidden redaction, edit+recall, byte-for-byte parity with legacy `/messages` for both actors, legacy `/messages` & `/events` shapes unchanged.
  5. `pg17_sanctioned_concurrent_send_edit_recall_hide_handoff`: 20 concurrent sends + 4 edits + 2 recalls + 2 hides + 10 `latest` snapshots + 4 `before` pages across two HTTP listeners, verifying zero missed sends/edits via `/events?after=event_watermark` and `/social` recall/hide visibility.
  6. `pg17_management_revoke_rejoin_and_cross_room_oracle`: cross-room denied (`403`), other-room `anchor_id` AND `anchor_seq` zero oracle (`404`), sanctioned concurrent revoke via `POST /api/rooms/general/management`, sanctioned rejoin via `management`, stale `membership_epoch` (`403`) vs fresh epoch (`200`).
  7. `pg17_disabled_account_post_lock_race_fail_closed`: holds `rooms FOR UPDATE`, waits via `pg_stat_activity` until `window` blocks on `rooms FOR SHARE`, sets `employee_profiles.enabled = 0`, releases lock, asserts post-`FOR SHARE` recheck fails closed with `403 Account unavailable`.
  8. `pg17_missing_event_fail_closed`: deletes `room_events` row for unread newest message, asserts `500` on both `mode=latest` and `mode=first_unread`.
- **Live Server**: Untouched; Boram holds integration and deployment authority.
