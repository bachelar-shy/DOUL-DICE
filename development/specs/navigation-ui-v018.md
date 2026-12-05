# dice v0.0.18 - REA-informed navigation and conversation list
Research basis: analysis/lark-behavior-coverage.md; analysis/lark-functional-contracts-20261202.md; retained REA original evidence and public manuals. User requested implementation from the previous analysis, not a screenshot-only redesign.

## Traceable changes
- NAV01/B03: hide/show filter control located in the visible filter heading, moved to chat header when hidden; hover full/icons/hidden controls; independent adjustable widths and existing persistence. Original filter-transition evidence ev_117a5df843347a6bd6c6eee914cf8ddc3e4e13c659acdf99162c0bf80ad706cf.
- NAV02: default order Chats, Unread, Mentions, Groups, DMs, Flagged; additional supported filters retained; existing custom order and visibility preferences preserved. Legacy default order migrated. No nonfunctional suite menu entries.
- NAV04: grouped collapsible labels and management entry. Existing manual assignment remains; automatic rules and full display-policy precedence (NAV03) remain open.
- NAV06: account-scoped chat flags separate from existing message flags. Combined Flagged list with sort and jump, direct unflag, current membership checks, cascade on removal. Schema12 additive migration; independent private data model, not copied original implementation.
- B09: profile/account menu at top and separate create menu for existing direct/group/self conversation actions. Settings, notifications, admin access and logout retained.
- Pinned chats: official guide 360024164774 and earlier observed wrapping/expand behavior. Avatar grid, expand/collapse on overflow, unread badges attached to avatar, context pin/unpin. Existing pinned list membership retained; original duplication rule not certified.
- Independent light/dark neutral palette, icon system and compact list typography. No fixed screenshot pane proportions. No proprietary assets. No Tasks/Docs/Calendar placeholders or unrelated product integration.

## Verification
- Full parallel regression [private evidence directory] exit 0: API 22/22 and browser 21/21.
- Synthetic candidate REA navigation replay ev_47711ba61e25440b70d6c3ae6a7b026ed3e6fab4a2894776242dc17b1cd74e64: 19 actions plus initial state, complete, evidence imported. Candidate replay does not establish original runtime equivalence.
- Visual review of .data/v018-qa/navigation-dark.png and navigation-light.png, with synthetic 18 pinned chats. Asset checks 41/41.
- Migration and restore rehearsal schema11->12 passed: 15 messages and all checked related table counts retained. .data/v018-qa/migration.json. Final stopped-service snapshot .data/verified-backups/v018/dice-2026-12-02T17-14-47-329Z-17430652-74b5-4032-9343-2d787f49f226.sqlite, SHA256 11f447cf0ad52cfbb0d9330778db2b431d0d5a8051a665e9f30ba1030e99bef4.
- Private HTTPS v0.0.18 deployed; health and assets OK. Database schema12, 15 messages, integrity ok, FK0. Live browser smoke passed profile/settings/create menus, flagged view, hide/restore and logout. No new live messages sent. No Git commit/push.

## Limitations
Original full equivalence not certified. No new original runtime actions this increment. NAV03 display precedence, automatic label rules, original Collapsed Chats semantics, full chat tabs, unsupported suite features and native platform parity remain open. Independent fixture-only release; pilot UI unchanged.
