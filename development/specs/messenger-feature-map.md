# Messenger UX — first research matrix
Status legend: PUBLIC_DOC (documented by Lark, not yet native observation), IMPLEMENTED (dice code with specific evidence), PROPOSED (dice own decision).
| ID | Familiar behavior | Evidence | dice status / acceptance |
|---|---|---|---|
| M01 | Navigation, chat list and conversation area | PUBLIC_DOC: Messenger guide | IMPLEMENTED basic three-column web shell; desktop/mobile browser smoke; refine density after authorized native observation |
| M02 | Private/group conversations and chat selection | PUBLIC_DOC: Messenger guide | Fixed synthetic rooms only; real creation, invites, contacts pending |
| M03 | Text composer and send status | PUBLIC_DOC: Messenger guide, read status guide | IMPLEMENTED basic send/retry and escaped text; offline outbox is memory-only, no durable mobile queue |
| M04 | Chats filtered by unread, mentions, muted, groups | PUBLIC_DOC: Messenger guide | Pending; specify list filters and counts |
| M05 | Reply to original or selected text and view replies | PUBLIC_DOC: reply guide | Pending; parent reference, original deletion and thread view tests |
| M06 | Recipient read status distinct from failed delivery | PUBLIC_DOC: read status guide | Pending; require durable per-user read cursor, sender states and multi-device consistency |
| M07 | Pin, mute, flag, done and labels | PUBLIC_DOC: Messenger guide | Pending; per-user state and search/filter tests |
| M08 | Attachments, images, folders, videos | PUBLIC_DOC: Messenger guide | Pending; size, access, malware and lifecycle rules |
| M09 | Mobile gestures and notifications | UNVERIFIED actual installed app | Pending authorized Android/iOS observations and hardware tests |
| M10 | External access and restore | PROPOSED | Local-only fixture; same-host snapshot restore passed; production host migration gate remains |
