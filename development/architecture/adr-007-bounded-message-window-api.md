# ADR-007 (proposed): Additive Read-Only Bounded Message Window API (DICE-REA-M01 Phase A)

- **Status**: Proposed (Phase A server-only implementation complete; pending M02 review before Phase B frontend adoption and host PostgreSQL 17 validation)
- **Date**: 2027-01-01
- **Track / Branch**: `DICE-REA-M01` Phase A on isolated branch `fix/rea-message-window-api-20270101` (base `a3c3a8b78e2baee65bc3dd392bce24dd71fd3ac2`)
- **Integration & Deployment Authority**: Boram (no merge, push, deployment, or frontend edits in Phase A)
- **Spec**: `development/specs/message-window-api-m01.md`

## 1. Context & Source Evidence (Observed vs Background vs Independent Design)

### Observed DICE Source Behavior
- In `development/services/events.mjs` (`page()`, line 40) and `development/services/postgres-messages.mjs` (`events()`, line 264), `GET /api/rooms/:room/events?after=<cursor>` returns at most 100 events per page (`LIMIT 101`, slicing 100).
- In `development/apps/web/v018/core.js` (`sync()`, line 572), opening a room resets `eventCursor = 0` and loops `GET /api/rooms/:room/events?after=<eventCursor>` until `data.more` is `false`.
- Measured on synthetic fixtures in `development/tests/message-window.test.mjs`: a room with **100 / 1,000 / 10,000** messages requires **1 / 10 / 100** sequential `/events?after=...` round-trips before initial positioning.

### Background Reference (Not Equivalence Proof, Not Protocol/Code Copy)
- Static package inspection of Lark suggests separating initial first-screen loading, previous-page loading, and specified-position loading. Per `AGENTS.md` and `analysis/rea-reconstruction-standard.md`, this is treated strictly as background UX direction; no proprietary code, assets, or private protocols are copied, and no Lark-equivalence claim is made.

### Compatibility Constraint
- Legacy `GET /api/rooms/:room/messages` (`history`) and `GET /api/rooms/:room/events` (`events`) are actively consumed by `v018` and legacy clients and MUST remain unchanged in contract, status codes, page size (100), and payload shape.

## 2. Alternatives Considered

| Option | Summary | Assessment |
| --- | --- | --- |
| **A. Mutate `/messages` or `/events` in place** | Add `direction`/`around`/`limit` query parameters to existing endpoints. | **Rejected**: Risks breaking legacy client assumptions, cache/cursor invariants, and blurs live event-stream invalidations with bounded historical window fetches. |
| **B. Offset-based pagination (`?offset=N&limit=M`)** | Allow arbitrary numeric offsets into room history. | **Rejected**: $O(N)$ scan cost on large rooms, unstable under concurrent inserts, and violates no-arbitrary-offset requirement. |
| **C. Additive `GET /api/rooms/:room/messages/window` with keyset/anchor modes + atomic event watermark (Selected)** | Dedicated read-only endpoint supporting `latest`, `before`, `after`, `around`, and `first_unread` with server-bounded `limit <= 100`, strict parameter whitelist, existing `(room_id, seq)` / `(room_id, event_seq)` index scans, and atomic `event_watermark` emitted ONLY for initial snapshot modes (`latest`, `first_unread`). | **Selected**: Zero schema migration, bounded page projection, legacy endpoints untouched, explicit structural separation between initial snapshot watermark and non-cursor-advancing historical/around fetches. |

## 3. Decision

1. **Additive Route**: Introduce `GET /api/rooms/:room/messages/window` in both SQLite (`development/services/server.mjs`) and PostgreSQL (`development/services/postgres-core-routes.mjs`, `development/services/postgres-messages.mjs`), backed by shared validation, window slicing, and invariant checks in `development/services/message-window.mjs`.
2. **Bounded Keyset Modes**:
   - `mode=latest` (default): newest `<= limit` messages (default `50`, max `100`), ascending by `seq`, with authoritative `event_watermark` and `event_cursor_eligible: true`.
   - `mode=first_unread`: positions around the actor's earliest visible, non-recalled, non-self message with `seq > room_reads.last_seq` (matching `rooms.mjs` / `postgres-rooms.mjs` unread rules), falling back to `latest_fallback` if none; emits authoritative `event_watermark` and `event_cursor_eligible: true`.
   - `mode=before` / `mode=after`: strictly older (`seq < anchor.seq`) or strictly newer (`seq > anchor.seq`) messages relative to a validated in-room `anchor_seq` or `anchor_id`; emits `event_watermark: null` and `event_cursor_eligible: false`.
   - `mode=around`: balanced window centered around a validated in-room active (non-hidden, non-recalled) `anchor_seq` or `anchor_id` with edge backfill; emits `event_watermark: null` and `event_cursor_eligible: false`.
3. **Transaction Isolation & Zero-Gap Watermark Proof**:
   - **PostgreSQL**: Runs inside `withPgTransaction` (`READ COMMITTED`). It checks `employee_profiles.enabled` before locking (fail-closed without taking any pre-room lock), then calls `access(c, room, actor, false, membershipEpoch)` which acquires `SELECT id FROM rooms WHERE id=$1 FOR SHARE` and `FOR SHARE OF m, e` on `members`/`member_epochs`, and immediately **rechecks `employee_profiles.enabled` after acquiring `rooms FOR SHARE`** to close the narrow race where an administrator disables the account while the transaction was waiting on `rooms FOR SHARE` — strictly preserving the `rooms -> members/member_epochs` lock order and failing closed (`403 Account unavailable`). Because every sanctioned room write path (`send`, `edit`, `recall`, `hide`, `bulkHide`, `reply`, `forward`, `scheduled deliver`, `publishTypedMailCard`, `modifyGroup`, `markRead`) acquires `rooms WHERE id=$1 FOR UPDATE` before allocating `messages.seq` / `room_events.event_seq`, any in-flight room write commits before `FOR SHARE` succeeds and any new room write waits until the read transaction commits. Therefore `COALESCE(MAX(event_seq), 0)` for `room` and the window rows reflect one serialized room state.
   - **SQLite**: Runs inside a single `BEGIN DEFERRED ... COMMIT` WAL read transaction pinning one consistent snapshot across authorization, epoch check, watermark read, window queries, and canonical message projection.
   - **Fail-Closed Runtime Verification**: Before emitting `event_watermark` on initial snapshots (`latest` / `first_unread`), both SQLite and PostgreSQL verify that every returned message `(id, revision)` has a covering `room_events` row for `room_id` with `event_seq <= event_watermark`. If any row is uncovered (e.g., storage corruption or out-of-band inconsistency), the endpoint fails closed with HTTP `500` rather than returning an unproven watermark.
   - **`first_unread` + `has_newer === true` Gap Cursor Rule**: When `mode=first_unread` positions in the middle of a room (`has_newer: true`, `event_cursor_eligible: true`, `event_watermark: W`), Phase B clients initialize `eventCursor = W` for post-snapshot invalidations (`message.edited` updates loaded messages in place), MUST NOT append live `message.created` events (`seq > bounds.newest_seq`) directly onto the middle window while `has_newer === true` (which would leave an invisible gap), and instead fill forward via `mode=after&anchor_seq=<bounds.newest_seq>` (or jump to tail via `mode=latest`) until `has_newer === false`.
   - **Hybrid Workspace Mode (`postgresWorkspace`)**: Fails closed (`501`) for `mode=first_unread` because `room_reads` and `messages` span two separate databases without a single atomic transaction.
   - **In-Process Test Dispatch Helper (`createDice(...).dispatch`)**: `server.mjs` exposes a non-network JS method `dispatch(req, res)` forwarding to the same `http.Server` `'request'` listener (enforcing identical `Host`, `Origin`, Bearer auth, pilot session, and route checks) so automated unit/server tests can exercise the full HTTP pipeline inside restricted sandboxes without loopback TCP `connect`. It is not an HTTP route and weakens no authentication or authorization boundary.
4. **Security, Visibility & Anti-Oracle Discipline**:
   - Same or stronger auth/actor checks than `history`: Bearer session + pilot session policy + enabled `employee_profiles` check + room membership + `member_epochs` check (including optional `membership_epoch` query parameter).
   - Strict query whitelist rejects unknown params (`offset`, `skip`, `page`, `q`, `search`, etc.) and duplicate params with `400`.
   - Zero cross-room anchor oracle: cross-room and nonexistent `anchor_id` / `anchor_seq` both return identical `404 'Anchor message not found'`.
   - `mode=around` rejects recalled or actor-hidden anchors with `409 'Message unavailable'` (matching `link-check` / `active()`), preserving asymmetric visibility.
   - `mode=before` / `mode=after` allow any validated in-room boundary anchor (never returning the anchor itself) so timeline scrolling never stalls on a recalled/hidden edge message.
   - All returned messages use the exact canonical `project()` function of SQLite / PostgreSQL, preserving hidden/recalled redaction, partial quotes, revisions, attachments (including PG `attachments_unavailable`), mentions/spans, formatting, and forwarded cards.
5. **No Schema Migration**: Uses existing indexes `messages_room_seq ON messages(room_id, seq)`, `room_events_room_seq ON room_events(room_id, event_seq)`, `messages(id)` / `messages(room_id, id)`, and `room_reads(room_id, user_id)`. PostgreSQL window pages materialize only ordered sequence keys from the requested room before joining the canonical projection on the globally unique sequence. An explicit outer sort preserves each page direction. The unread search evaluates eligibility by sequence and may skip multiple ineligible messages within the requested room.

## 4. Consequences & Next Gate

- **Phase A (Current)**: Server-only additive API implemented and verified locally with unit, SQLite server (100/1k/10k), and PostgreSQL contract-pool tests. No frontend files, legacy endpoints, schemas, or deployment configs were modified.
- **Host Validation (passed)**: Expanded real PostgreSQL 17 Docker integration test (`development/tests/postgres-message-window-m01.mjs`, 8 scenario groups including `EXPLAIN`, empty boundaries, `around` backfill, `first_unread`/fallback, canonical legacy parity, sanctioned concurrent edit/recall/hide/management revoke, disabled-account wait-on-lock race, and missing-event `500`) passed all 8 groups on the host, plus full regression 575/575; independent review approved the exact code.
- **Phase B (Deferred)**: Frontend adoption in `development/apps/web/v018/` is explicitly deferred until after M02 review and acceptance of this ADR/contract.

### PG17 correction backlog — 2027-01-01

Codex owns the window query in `services/postgres-messages.mjs`, its contract and host tests, and M01 evidence updates on the inherited Neon worktree at the base above. Boram owns Docker verification. M02 has already deployed in Gen10. The prior host suite passed 574/574, but the expanded PG17 fixture failed at line 164. A backward global `messages_pkey` scan returned 51 rows after rejecting all 30,000 newer rows from other rooms. The planner can underestimate the distance to the first matching row when room and sequence are correlated. Isolate the room keys before projection and require measured room index scans for both directions before acceptance.

The revised statements and regression checks are in place. Sandbox results on Node 26.11.0 were 4/4 direct unit and contract tests and 7/7 including in-process HTTP dispatch with a temporary listener stub because loopback bind returned EPERM. SQLite showed covering room index searches for all three page directions with 10,000 target and 30,000 unrelated rows. Actual Docker PG17 8/8, full host 575/575, exact index-only room key scans 51/51/51 keys with zero filtered rows and 3/4/3 shared buffers (database execution 0.432/0.331/0.353 ms), independent re-review approved Phase A. These are synthetic database measurements, not end-user network or Lark runtime latency. Phase B adoption remains a separate gate.
