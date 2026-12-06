# J / Mail — independent development plan, increment 01
Status: M0 handoff performed; M1 incremental schema/route/ACL implemented; M2/M3 and card adapter first slice tested. Real provider and full messenger integration not activated.
## Architecture decision
Use a unified mail client connected to existing email providers, not a new mail server. Prior original observations included a business mailbox and a Google-connected account; actual company provider/tenant policy and available OAuth scope still need confirmation. Initial implementation accepts only synthetic fixture provider. Google first in sandbox is a proposed sequencing decision; Microsoft and IMAP/SMTP later according to actual provider capability. Do not copy private mail protocol or create new credentials.
## Milestones
| Stage | Deliverable and exit gate | State |
|---|---|---|
| M0 | Retain 116 scoped obligations incl shared cases, evidence hashes, original card/bot response and measured layout. Close original multi-target, attachments, mute/offline and admin gaps. | Handoff done; research gaps open |
| M1 | Additive dice_mail v1, mailbox-scoped provider IDs, immutable original/draft versions, actor-scoped grants/receipts, notification and card link state, separate mailbox/chat reads. Finalize encrypted content/attachment storage, provider/capability and consent. | Increment 01 tested |
| M2 | Mailbox list, inbox/folder states, search/thread, mark/read/star, drafts, recipient review and fixture send-job lifecycle. Add real reply/reply-all/forward, attachments, labels/folders, autocomplete, signatures, filters. | Core slice tested |
| M3 | Native 3-column UI, compose popup, share picker, card and bot responsive; full DICE shell, separate viewer, multi-target note, translation, keyboard/hover/attachments, rich editor, settings and locale parity. | Provisional browser preview tested |
| M4 | Real transactional core writer with existing organization/room rules; actual card/notification resolution and independent unread state; Task/event creation with source revision and permission masking. | Fixture publisher tested; real integration open |
| M5 | Official provider OAuth, encrypted credential vault, read/sync/delta and dedup; real approved sandbox send, cancellation, uncertain-send reconciliation, multi-account/offline. | Open; no external send/connection |
| M6 | Browser tests with actual app authentication, cross-user ACL, attachment security, concurrent sends, notification mute/preferences, multi-account, restore, original/candidate checks and common regression. | Partial fixture tests |
| M7 | Latest main integration, grants/policy/retention, provider consent, secure backup/rollback, candidate PR and owner approval. | Open |
## Implemented increment
- 19 module tables: mailbox/grants/sender, threads/messages/immutable versions/recipients, drafts/versions/fixture jobs, shares/targets/epoch grants, bot rooms/notifications/preferences, activity/receipts/schema version. Provider CHECK admits fixture only. Plain-text content is for synthetic test records; production encrypted object storage/retention and attachment scanning are required before activation.
- Account and mailbox-scoped list/read/search/thread, explicit read/star/folder mutation, draft create/get/list/update, notification preferences. Initial import suppression, incoming dedup, bot queue, transactional test publisher. Read does not touch room cursor; bot read belongs to existing room_reads. Real incoming service and stream delivery not implemented.
- Single-target explicit share requires current membership epoch and source version. Pinned card contains subject/sender/time/body preview and full plain text via authorized detail only. Bcc/address envelope and mailbox ID not returned. Grant snapshot checks live membership epoch, active source authorization, source owner/actor enabled, chat recall/hide and room restriction. New join/rejoin denied by default (design choice; review policy). Revocation denies access. No attachments, optional note, multi-target or auto-share yet.
- Core publisher is injected and must transact with message + room event + attachment inventory + existing organization/room posting checks. Tests use a synthetic implementation; no production core writer or bot provisioning created, no credentialed bot account. Role grants deliberately exclude core message writes; test-only extras grant insert on fixture database. No raw content in core message fallback.
- Fixture-only queue verifies recipient hash and prevents duplicate active job; no dispatching or delivered status. POST /send explicitly returns 503. Real provider state machine and uncertain reconciliation remain open.
- UI: three-column mailbox preview, actual data retrieval and mark unread, drafts, single-target picker with selected panel, confirm/cancel and stable operation ID retry within dialog, safe-text card and responsive buttons. Card actions callback contract; no live title window or translation pipeline, full dual card and action behavior remain open. Host mounts native UI later. See J01-J12 in tests/postgres-mail-v1.mjs.
## Remaining high-priority cases
MC04/05/07 multi-target/note/new chat, MC10/11/12 attachment/unavailable, MC13/14 reply identity, MC15 live provider, MC17/18/19 broader history/recall/deletion, MC20 response loss across restart, MC21-30 search/forward/tasks/calendar/auto-share/restricted external roles; MB02 offline replay, MB03 detail window, MB04 reverse order and real badge, MB05 mute/OS/preview, MB06/07/08 account/security/retry, MB09 translation, MB10 platform parity. Actual M02 send, M04 reply/forward, M07-09 folders/labels/filters, M12-17 attachment/signature/auto-reply/forward, M24-35 advanced functions. No release until explicitly verified or owner-approved deferral.

## Shared integration requirements
- Current baseline: GitHub main 1b4a5ad (v0.0.29), nine prerequisite SQL files byte-identical to the prior design evidence. No edits to main, A-H worktrees, common server/client assets, existing migrations or production config.
- Module route adapters accept only a verified DICE actor from the host. Existing session validation and account recheck must wrap them, with new module feature flags OFF by default. The test browser host is explicitly synthetic, loopback only, not the real DICE server/auth.
- Host mounts module under DICE sidebar; inject existing API client, locale, theme, approved icon assets and navigation lifecycle. API client must send UUID Idempotency-Key and preserve it on ambiguous retries; module receipts store references and re-read currently authorized state, not cached private content (intentional refinement of exact-result replay proposal). If-Match or expectedRevision DTO integration and route namespace review required.
- Reuse existing core stream revision invalidation, not duplicate account, organization, room, task or meeting records. Core stream bumps verified; actual websocket/polling and rendering not yet wired.
- DOUL Auth and Decision Engine are independently developed A-H contracts. No second identity service or mandatory AI dependency. AI suggestions need explicit user confirmation. No Level 2-5 ontology.
- Reference evidence: 151 public documents, 337 FAQ answers, 155 inherited cases (10 bounded verified, 27 partial, 118 open); 21 previous design-SQL tests are not implementation verification. No raw screenshots, proprietary artifacts or employee data committed. Keep the remaining original/runtime gaps separate from new implementation results.
- Integrated database rehearsal: both new migrations applied after core18/Tasks4 in one network-none disposable PostgreSQL 17 container. Schema dump restored into a second synthetic DB; table counts 21 Tasks, 8 Calendar, 19 Mail, core18/Tasks4 preserved. This is schema restore, not production-data or combined application acceptance.

## Increment 02: common Projects integration
See PROJECT_LINK_HANDOFF.md and project-contract-evidence.json for the implemented link adapters, API, schema, verification and remaining scope. Prior feature/REA obligations remain open.

## Increment 03
See INCREMENT_03.md and increment-03-evidence.json for new implementation, constraints and test scope.

## Increment 04
See INCREMENT_04.md and increment-04-evidence.json for implementation, validation and limits.

## Increment 05
See INCREMENT_05.md and increment-05-evidence.json for implementation and limits.

## Increment 06
See INCREMENT_06.md and increment-06-evidence.json for implementation, validation and limits.

## Increment 07
See INCREMENT_07.md and increment-07-evidence.json. Case-level QA reconciliation is recorded in backlog.json. This is fixture subset completion, not production readiness.

## Increment 08
See INCREMENT_08.md, increment-08-evidence.json and reconciliation_08 in backlog.json. Independently verified subsets only; no production activation.
