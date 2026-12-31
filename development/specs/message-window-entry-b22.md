# M01 B2.2 provisional v018 entry | 2027-01-01

Baseline `14990f6` includes Phase A, B1, B2.1, M03 and M04. Codex owns
`apps/web/v018`, the render and immutable asset checks, and this handoff.
Independent browser QA owns `tests/message-window-entry-browser.mjs`.
The independent review agent reviewed the working changes against that baseline.
Boram owns host verification. LD-03/04 in
`architecture/rea-handoffs/lark-desktop-20261211.md` establish packaging only.
ADR-007 and `specs/message-window-api-m01.md` describe the DICE API.
Original Lark runtime evidence and authenticated comparison remain open.
Compare matched synthetic conversations on original and candidate, including
scroll, unread position, focus, revocation and wake races before UX acceptance.

## B2.2 implemented for fixture research

The default path continues to use legacy sync. The host probe sets
`window.__diceTestBoundedEntry = true` before scripts load. Activation also
requires fixture mode from `/api/info`. No query-string opt-in, persistent
flag or server capability was added. Do not enable for users yet.

- `core.js` binds each visit to actor, opaque login serial, room, membership
  epoch and generation. It lazy-loads the registered controller. Latest requests
  `latest`. Previous requests `first_unread`, including the server's
  `latest_fallback` when caught up. The initial limit is 80.
- Only the documented hybrid 501 for unsupported first-unread storage can
  enter legacy replay during an opted-in visit. Other failures withhold the
  display. Retry uses the controller's resnapshot state. A closed controller
  requires a new visit. A zero watermark is valid for an empty room.
- Reuse the controller's three-page event budget, yield between turns and
  publish only after draining from the snapshot watermark. The journal
  projects creates and edits. Hides and recalls come through social.
  `updates-ui.js` already wakes sync from authenticated long polling.
  New wakes supersede a delayed social response. Local social changes go
  through the same barrier. A post-social room refresh checks membership
  again because events, social and read do not accept an epoch.
- `social.js` installs that same social response for M04 decoration.
  `timeline.js` can render restricted placeholders without author or time.
  The controller owns quote redaction. Keep resident draft replies and
  reconcile confirmed operations through the existing queue. An off-window
  reply stays pending with an explicit cancel action and its draft text.
- Use workflow positioning and the exact controller publication for a read.
  Require active messages navigation, focus, visibility, usable geometry,
  no open dialog or meeting center, and a visible tail at the end without
  a newer gap. Preserve manual unread until the viewport gate.
  Snapshot and DOM sizes are bounded. Room lists and social remain room-wide.

## Verification

The independent review supported the fixture-only approach and identified
hidden-tail reads, delayed social supersession, reply cleanup and return-to-chat
wake issues. Those paths were revised. Browser review of the revisions is open.

- Node 26.11.0 ran 78/78 focused cases in `message-render-index`,
  `message-window-controller`, `message-window-reducer`, `social-index-v018`,
  `communication-reply-draft` and `communication-mail-revalidation` test files.
  The render harness runs actual choose, sync, workflow, controller and timeline
  code with synthetic geometry. Six B2.2 cases include a fourth journal page,
  a 240-row resident cap, epoch rotation, a stale visibility response, hidden
  tail, gap, focus, navigation and restricted fallback.
- Adding `web-ui-cache` and `windows-hybrid-bundle` gave 88 passes in 98
  checks. All ten failures stopped at loopback listen EPERM.
  Phase A `message-window.test.mjs` passed 7/7 with an ephemeral listener
  stub for in-process HTTP dispatch. No actual socket or PG17 host was used.
- An additional local in-process probe combined the render harness with
  `createDice().dispatch`, synthetic SQLite data and the same listener stub.
  Each visit requested one window, one events page after 10,000 and one
  social response. The other room and receipt calls are excluded from those
  counts. Geometry was simulated.

| 10,000 rows, read through 5,000 | Rendered sequences | Read POST |
| --- | --- | --- |
| Previous | 4,962–5,041 | None |
| Latest | 9,921–10,000 | 10,000 after positioning |

### Boram host verification pending

The browser probe passed syntax checking. Sandbox loopback binding returned
EPERM and a separate Chromium launch was denied by macOS. Run from
`development/` on the authorized host with the existing Playwright setup.

```sh
node tests/message-window-entry-browser.mjs
node tests/room-list-v018-rendering-browser.mjs
node --test tests/web-ui-cache.test.mjs tests/windows-hybrid-bundle.test.mjs
npm test
```

The first command exercises the immutable shell and synthetic SQLite service,
10k counts, gap arrival, contacts return, reply and outbox acknowledgement,
A–B–A, malformed and denied windows, private hide during a delayed response and
membership removal. Record host results separately. Real devices, cross-host
behavior, equivalence and production readiness remain unverified.

## B2.3a+b directional paging candidate | baseline f8892db | 2027-01-01

The approved starting revision was `f8892db693bc84b2aead8d181f9a39538b0dbe70`.
Codex owns `apps/web/v018/core.js`, `apps/web/v018/workflow.js` and the entry
probe additions in `tests/message-window-entry-browser.mjs`. The independent
reviewer is pending; Boram owns host Chromium verification. The original Lark
runtime evidence, authenticated comparison and corresponding equivalence
review remain open, so this is fixture implementation only.

- The bounded visit now schedules one before/after position operation, binds
  it to the visit turn and position serial, and suppresses anchor restoration
  after user movement. Existing controller requests still carry actor, opaque
  login serial, room, membership epoch and generation; teardown aborts the
  active fetch. The controller drains events and installs fresh social before
  each publication; the caller refreshes membership before rendering.
- The renderer reconciles ordered resident rows, removes only evicted nodes,
  retires their media URLs, and rebuilds date and five-minute sender grouping
  boundaries. It captures the first visible message and viewport-relative
  offset for directional publication and restores within 2 CSS px. Resident
  content remains capped at 240, with an explicit “Load newer messages”
  continuation for a known newer gap. Around resolution, saved anchors and
  deliberate latest jumps were deferred to the B2.3c slice below.
- Follow-up review fixes rebuild the resident map, reply index and last-row
  pointer from the accepted chronological window after every publication.
  Hidden-only windows probe older pages automatically for a three-page budget,
  then expose an older continuation. Scroll paging requires user scroll intent;
  programmatic positioning cannot trigger edge requests. Anchor intent retains
  visible neighbor candidates across wake supersession, skips zero-size hidden
  rows, and is discarded after user movement. Superseded position completion
  cannot clear a newer turn's `syncing` state.
- Added real synthetic Chromium coverage for sparse sequence pages, variable
  row heights, a date boundary, hidden rows, three prepends to 240, reverse
  continuation, six alternating capped pages, chronological map/DOM/reply-index
  integrity, hidden-only underflow, delayed hide plus wake anchor fallback,
  stale-turn ownership, programmatic scroll suppression, and read withholding.
  The existing probe continues to cover A–B–A, revocation and logout. The
  corrected synthetic fixture uses natural global-sequence gaps from a separate
  filler room and preserves all journal rows. Paging seeding occurs after the
  general-room sequence assertions.

The provisional host rerun passed the middle-gap assertion, then found the new
paging-room selection running while Contacts remained active. The fixture now
returns to Messages first, retains the Contacts no-read assertion, and checks
the one general-tail read with `visible: true` after the viewport gate. Current
fixture syntax and `git diff --check` pass. Boram owns the immediate host rerun
below. Independent review follows its exact result.

Validation on this checkout: Node 26 ran 61/61 tests in
`message-render-index`, `message-window-controller` and
`message-window-reducer`; `node --check` passed for the changed JavaScript and
browser probe. No Chromium, real-device, cross-host, REA-equivalence or
production-readiness result is claimed. Host rerun:

```sh
node tests/message-window-entry-browser.mjs
```

## B2.3c bounded entry positioning candidate

This work starts from the committed B2.3a+b host pass. The fixture switch
remains required. `jumpToMessage` keeps its existing room and focus callers but
uses one shared position intent in the opted-in path. Each intent binds actor,
login serial, room, membership epoch, generation, visit turn, position serial
and user-movement serial before room selection or any awaited work. ID-only `around` is permitted only after the visit
snapshot is ready; every accepted page still drains events, fetches fresh social
and passes the post-social membership refresh before publishing. Denied,
malformed, missing and restricted targets never enter legacy event replay.

On a previous entry with no unread target, a nonresident saved room anchor uses
`around(id)` and restores its stored timeline-relative CSS offset. A first unread
row keeps precedence. The explicit “Jump to latest messages” control opens a
real `latest` snapshot and may read only its accepted visible tail after the
normal viewport gate. Historical around positioning does not read. Superseded
jumps and user movement invalidate late scroll and focus effects. Highlight
expiry is tied to the exact resident node and its own serial, so ordinary sync
turns cannot strand a highlight. An unavailable saved anchor is attempted once
per visit; authoritative denial or a fresh hidden/recalled projection removes it
and returns through the normal initial mode. Transient or malformed responses
preserve the anchor and fail closed without a retry loop.

The browser probe adds a nonresident search jump, hidden and denied targets,
delayed A–B–A visit supersession, saved-anchor offset, explicit latest tail/read,
and a second session without the fixture switch. Boram owns the real Chromium
rerun. The controller/reducer Node suite passes 44/44; syntax and diff checks
pass. This candidate is not host-verified yet.

## Remaining backlog before enabling

1. **Independent B2.3 review and host verification.** Review the candidate
   implementation against the approved baseline and evidence obligations; run
   the synthetic Chromium probe on Boram's host and record exact results.
2. **B2.4 auxiliary compatibility.** Replace the resident wait in
   `panels.js:jumpToMessage` with scoped, permission-checked resolution for
   room/global search, inbox, links and thread roots. Retain link checks and
   focus restoration. Resolve nonresident reply drafts and partial quote
   revisions without dropping draft text. Audit pins, flags, thread pending
   operations, forwarding, file previews and outbox confirmation beyond the
   resident set. A missing row alone cannot establish revocation or delivery.
   Exercise 403/404/409, revoke/rejoin, logout, dedicated windows, mobile
   navigation, hidden views and failed/retried sends. Review an explicit server
   capability and verify all routes before changing defaults.

## Follow-up on t4z visibility findings

Codex owns the fixture-only v018 fixes and Node regressions. Browser QA owns
the Playwright cases. Boram owns the host rerun. The owner supplied the t4z
sequences for the candidate with core SHA-256
`7b2ec5959ac6da797b90b5a8cbe017099c7ae2e17f45fcb6bbb575f00a56d571`.
Prior 653/653 and browser results predate these checks.

- Retire the active generation before any revoked-room queue wait. Release
  an earlier edit during the wait and check for any new message body.
- Delay social and logout. Check clearing before visibility restoration and
  prevent a new visit or late publication throughout logout.
- Evict the active reply source with 240 creates, then hide or recall it.
  Remove the source from composer and saved replies while retaining typed text.

### Results on the corrected fixture candidate

The same final regression file ran against both source versions. The original
passed six existing entry cases and failed the four new cases. The corrected
version passed all ten. The four new assertions cover edit completion during
revocation, logout during withheld social, and both hide and recall after
eviction. These are actual source slices in the Node DOM harness with simulated
layout. The focused six-file suite passed 82/82. The in-process 10k probe
retained both sequence ranges and read counts above.

```sh
node --test --test-name-pattern 't4z|B2.2' tests/message-render-index.test.mjs
node --test tests/{message-render-index,message-window-controller,message-window-reducer,social-index-v018,communication-reply-draft,communication-mail-revalidation}.test.mjs
```

The active edit captures its original rendering path. Membership loss retires
the generation before queue cleanup, retaining root IDs for the outbox.
Logout removes protected rows before restoring timeline visibility and blocks
new visits until authentication. Accepted social lists now invalidate reply
sources independently of resident rows. A pending reply without a source
blocks Send until cancellation. Session storage retains the authored draft
text with a null reply.

Boram's rerun of `node tests/message-window-entry-browser.mjs` and `npm test`
is outstanding for these bytes. The amended probe passed syntax checks and
its host launch here stopped at loopback listen EPERM. The local web release
build identity is `108e0c89d1bb16b0f30ebc7b919725921c2beadbb3fef066f4bb0e78c32d0b9a`.

Follow-up SHA-256 values relative to `development/` follow.

```
08c61b0c06d35458dcb159fc6c00627541c814e907ad08e4c072cc11aa1f3004  apps/web/v018/core.js
88523e898087c42d038c61135ed23609bd4321dc377bf6acc6cab183dc06947b  apps/web/v018/draft-ui.js
c200b9ebf93fafdf4e00dc8f5257605892d26c9a7266e7c2d5c225219118206e  tests/message-render-index.test.mjs
c9e751d88f1794b5eecbcafcb97139c2ea27eed96c0524eead67773b2ff72cd7  tests/message-window-entry-browser.mjs
```

## B2.4 thread panel and active durable outbox — bounded fixture, 2027-01-01

Baseline is exact source commit `f8892db693bc84b2aead8d181f9a39538b0dbe70`.
Owner: Codex. Host verification: Boram. Independent reviewer: pending. Work is
limited to `apps/web/v018/thread-ui.js`, the `applySocialView` hook in
`apps/web/v018/social.js`, the `resumeActiveQueue` function in
`apps/web/v018/core.js`, and focused tests. Legacy UI is unchanged.

### Contract verified before implementation

- `services/server.mjs` exposes thread GET, POST and thread-read POST under the
  room/message route. `services/threads.mjs` calls `social.active` for all
  three; thread POST additionally checks the submitted membership epoch inside
  its transaction. The durable sender persists before POST and blocks actual
  403/404 (and thread 409) rejections through the existing outbox review path.
- `services/message-window.mjs` `around` accepts `anchor_id`, `limit` and
  `membership_epoch`. A valid response identifies room, mode and membership
  epoch, has exact count/bounds/anchor and contains ordered projected messages.
  Recalled and actor-hidden anchors return 409. This is the authoritative
  room-scoped root check; its row is never sent to the timeline controller.
- B2.4 uses limit 1 and checks the envelope, actor/login/room/epoch/generation
  scope and request serial. It checks again after thread GET before any body is
  published. Hide/recall denial clears root and replies to a neutral message.
  A reply read is sent only after accepted visibility, active thread scope and
  visible tail checks. Existing typed draft text survives a denial.
- Active queue retry no longer depends on timeline residency. It still requires
  current actor/login/room/epoch/generation, the same open thread, an unblocked
  durable operation matching that epoch, and the thread submit authorization
  path. It cannot promote an unsaved draft to a send.

### Verification and limits

The initial B2.4 focused suite passed 29/29. A follow-up review then found that
accepted room-wide hide/recall metadata could leave a nonresident open thread
visible. The accepted snapshot hook and follow-up checks are recorded below.

```sh
node --test tests/communication-remaining-races.test.mjs tests/communication-thread-probe.test.mjs tests/message-window-thread-b24.test.mjs tests/message-render-index.test.mjs
```

Coverage includes nonresident open, exact one-row around query, malformed
envelope no-body/no-read, A–B–A late response, hide during thread GET, server
denial with retained typed text, active durable retry without a resident root,
the existing thread service/idempotency probe, and the B2.2 render/logout
regressions. These are Node synthetic fixtures and DOM harnesses. Boram must run
the host browser probe and broader regression suite. No original Lark runtime
observation, independent review, physical-device or cross-host test was done;
equivalence and production readiness remain open.

### Accepted-social thread fence follow-up

At `social.js:applySocialView`, the B2.4 thread hook now runs at the accepted
social snapshot boundary (alongside the attachment preview fence introduced by
`4f449b3`). If the current thread root is in the accepted hidden or recalled
index, it synchronously invalidates the request serial, aborts its active
request, clears root and reply DOM, and shows the neutral unavailable state.
It preserves the typed composer and pending operation for review. Subsequent
thread refresh or submit checks the accepted index and makes no network request.
This handles roots outside the resident timeline, which `wipeUnavailable` does
not visit.

Focused Node verification passed **41/41 checks** after this correction:

```sh
node --test tests/communication-remaining-races.test.mjs tests/communication-thread-probe.test.mjs tests/message-window-thread-b24.test.mjs tests/message-render-index.test.mjs tests/social-index-v018.test.mjs
```

The new race cases cover accepted hide and recall while a thread GET is in
flight, no follow-up request after the accepted denial, draft and pending
operation retention with the existing outbox review block, and an in-flight
read aborted with root/reply DOM kept clear after its late response.
Syntax checks and `git diff --check` also passed. The reported 664/664 host
suite was run before this correction; Boram must rerun the host suite for these
bytes. Independent review remains pending.

SHA-256 values relative to `development/` after the follow-up:

```
d9027a8ab82dc977823cabd7d7184e983786c01f455ace7983c382b0c0e6334c  apps/web/v018/thread-ui.js
8c864258e1d23e2a3d58c48b68665ed872888780619630c0a16852e2a013e998  apps/web/v018/social.js
91e926fcfc07228bcf2a5d464d6210fea7141a1a6f781a8b20c3969c31637634  apps/web/v018/core.js
bdd69dfd32bac41172c345b0cf42b527004beb5b463282299c88dea94378d357  tests/message-window-thread-b24.test.mjs
```
