# Worker 2 Mail handoff — beta.3

Baseline: 13f912637be77c5c8c73ca57a21fe3e771dd679a. Existing feature branch fast-forwarded; no shared host or live environment writes.

## Changes
- Module-owned mountMailSettings(root,{api,locale,initialOptions,persistOptions,onSaved,onRefresh,isActive}) in mail-ui.js. Retains beta.3 mailbox preferences/managers; local per-account browser options include layout,density,threadMode,order,attachmentPlacement. persistOptions is synchronous and must use the current authenticated account's existing storage. onSaved receives normalized options; onRefresh requests module refresh after server-owned changes. No browser email body or attachment storage added.
- Server newest/oldest and filter-bound cursor on GET /mail/messages. Stable timestamp (microseconds) and UUID ordering, authorization before cursor. UI group mode groups loaded rows only; native conversation opens the existing thread reader. Focused Up/Down navigation tested; not full original shortcut mapping.
- Reader refresh refetches authorized source, removes revoked list/detail and open dialogs. Public module revalidate() is an explicit refresh contract; common stream/offline hook is owner work, no automatic cross-device cache claim. Refresh resets the list to first page, including after opening an older item.
- New mail-auto-share-scope-v2.sql after mail-auto-share-v1.sql. Audience hash pins enabled members and membership epochs at explicit consent. Changed audience cancels publication. Legacy rules without hash are not enqueued and pending jobs fail closed; disable and recreate after reviewing current scope. No unattended activation or external sending.
- External accounts, send, auto reply/forward, import, richer compose, provider delivery, offline cache and matched reference images remain open.

## Lead integration contract
Mount mountMailSettings in the existing common settings panel, with normalized options from existing per-account browser store, actor/generation-safe isActive, persistOptions scoped to that actor, onSaved -> mounted.applyPreferences, onRefresh -> mounted.revalidate. Preserve additional option keys in host viewOptions() rather than returning only layout/density. Call revalidate on approved stream changes and reconnect/offline transition; independently verify open-dialog, out-of-order and device behavior. Add migration to the owner-controlled isolated migration manifest; show review-required legacy rules and obtain fresh consent before any future enabled dispatch.

## Verification
39 isolated PostgreSQL/Chrome groups (historical J01–J36 plus J38–J40; J37 is integrated). npm test: 149 pass. J38 audience change, J39 pagination/sort/grouping/preference persistence/keyboard, J40 grant revocation. Candidate local capture .data/worker2-beta3-captures/mail-conversation.png (1500x850), synthetic, not matched original. The attachment position setting was persisted in the fixture; its full original rendering/attachment workflow still requires matched acceptance. No actual provider calls.
