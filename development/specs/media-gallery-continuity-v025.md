# Media gallery continuity checkpoint — B2.5

Baseline: exact worktree `6d92c2a62656f44d7fb63043508abf192bfe6d22` (Gen13). Owner: current implementer. Independent reviewer and host QA owner: Boram. Scope: `development/apps/web/v018/media-ui.js`, its bounded-window integration, and focused SQLite/PostgreSQL/browser tests. No release or deployment scope.

## Evidence and limits

- Source observation: `v017/media-ui.js` is byte-identical to `v016/media-ui.js` (SHA-256 `5175151f8c3baa527c93910ac7ac23b73c5f2171df61624b1c94a689c3a2c9a3`). In the legacy default, room entry consumes the full event history into `rendered`; the gallery therefore sees image attachments throughout resident history.
- Source observation: the v018 bounded path enters `latest` with a limit of 80. `buildGallery()` enumerates only `rendered`, `imageURL()` currently requires `availableItem(id)`, and the shared eviction call invokes `removeMessageMedia()`, which closes the viewer when its current message is evicted.
- Original/candidate browser evidence: Boram ran the original fixture on the authorized host. `/tmp/dice-gen13-gallery-repro2.log` records legacy `{resident:92, early:true, recent:true, initial:"2 / 2", prevDisabled:false}` and bounded `{resident:80, early:false, recent:true, initial:"1 / 1", prevDisabled:true}`. The fixture failed on its explicit bounded previous-control assertion, confirming the reported regression. Boram's `/tmp/dice-gen14-gallery-browser2.log` passed the first corrected 4-entry fixture for legacy and bounded paths, including eviction, hide/recall, and late epoch cleanup. The fixture now expands to 35 image entries and must be rerun for the 30-item page transition, URL cap, zoom, and stale-old-open/new-gallery race.
- Current window API: `/api/rooms/:room/messages/window` is room and actor authorized, epoch checked, and projects message bodies plus attachment metadata. SQLite and PostgreSQL implementations already support before/after bounded cursors and hidden/recalled projection. It is not a suitably narrow gallery metadata API.
- Current attachment API: `/api/rooms/:room/messages/:id/attachment` rechecks actor access and social visibility before reading the requested part. Reuse this for final source revalidation; never treat gallery cursor metadata as authorization to fetch bytes.
- REA status: no current original-app capture or Lark equivalence claim is attached to this bounded-window regression. The legacy/candidate fixture tests DICE behavior only.

## Implemented contract, pending host evidence

Added `GET /api/rooms/:room/messages/gallery`, a bounded cursor returning verified image attachment metadata only, ordered by message sequence and part. It requires room membership and checks an optional membership epoch, excludes actor-hidden and recalled messages, and returns at most 30 items plus total/rank counts. It does not project message bodies or attachment bytes and adds no schema migration or index. SQLite and PostgreSQL implement the same contract. On every bytes request the existing attachment endpoint remains the authorization boundary.

Keep gallery cursor state separate from timeline `rendered` state and read state. Preserve the gallery anchor across timeline eviction. Hide/recall, membership revoke or epoch change, room/account change, explicit close, or failed authorization invalidates active gallery state and late loads. Eviction preserves the current viewer image. Keep the 30 object URL bound and current zoom controls. The legacy default continues to derive gallery order from full resident history without cursor requests.

## Acceptance evidence

1. Browser: legacy full-history previous/next remains unchanged; bounded candidate navigates across the 90-message gap, crosses a 30-item metadata cursor page, and preserves the true total; timeline contents, position, and read state remain unchanged.
2. Browser: multipart ordering and part-specific navigation; exactly 30 object URLs after requesting 35 image parts; fit/zoom behavior; timeline eviction; hide and recall; late epoch response cleanup; and a held stale open response that must not close or replace a newly opened gallery.
3. SQLite and real PostgreSQL: actor/room/epoch authorization, hidden/recalled filtering, bounded pagination, stale anchor and membership epoch behavior; unauthorized cursor results contain no attachment metadata. Verify final fetch is still denied after access changes.
4. PostgreSQL benchmark: 10,000 room messages with 10 sparse image messages (11 image entries including multipart) plus 30,000 cross-room multipart messages (60,000 image parts). Print full `EXPLAIN (ANALYZE, BUFFERS)` JSON and concise scan/index summaries for count and page before assertions; require room scoping through `messages_room_seq`, no sequential scan of messages or attachment tables, and report execution/buffer cost. Responses remain capped at 30 items; no index or migration without benchmark evidence.
5. Independent QA (Boram): run the updated browser fixture and real PostgreSQL suite on an authorized host and review the contract. Implementation, regression, reference equivalence, and production readiness remain separate; no Lark parity claim.

## Current validation limit

The implementer host blocks loopback listeners, so the updated real-browser fixture and PostgreSQL Docker suite are not run here. The SQLite gallery service unit suite runs without a listener. Boram owns the authorized browser and PostgreSQL runs and must append their results before acceptance.
