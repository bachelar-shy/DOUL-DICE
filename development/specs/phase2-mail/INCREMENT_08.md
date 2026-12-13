# Increment 08 - Personal folders, Smart Inbox and native message cards

## Verified subsets
- Personal nested folder tree, safe empty-only deactivation and filing overlay (does not change provider/system folder). Cycles, cross-owner parents and stale updates denied.
- Smart Inbox Priority/Other, persisted user setting, manual classification, explicit always-sender rule and last-action hint. Unknown sender defaults Priority. Other suppresses new bot delivery; existing posted notifications are not silently recalled.
- Native transaction-bound mail card publisher uses existing core room lock, membership and stream update; immutable reference, deferred source-binding constraint, generic core message only, scoped resolver and Chrome viewer/deep-link callback.
- Native card and personal folder/Smart Inbox Chrome checks.

## Remaining
- Actual host typed-card mount and edit/forward/search/cache policy; separate native detail window; native badge, live Mail Assistant scheduler and external transport.
- Provider folder sync and destructive subtree semantics intentionally not implemented; organization-aware classifier and independent model calibration, real mailbox provider/OAuth, scheduled sending, real scanner and large-file streaming.

## Integration and release boundary
All tests use disposable PostgreSQL and local headless Chrome; common contract hashes recorded. Main and the A-H/K worktree remain unchanged; independently edited native task/core message extension files must be reconciled with the active A-H branch before merge. No external real mail/calendar provider, AI request, production schema, account, message, server or live job was changed. No scheduler started. Actual production role grants, source/typed card mount, data migration, key/retention policies, provider/OAuth test accounts and independent AI calibration remain release gates.

## Test evidence
- Unit tests: 91/91.
- PostgreSQL/Chrome groups: 32/32.
- Combined integration: 26 groups. Native Tasks regression: 30 checks.
- QA unique cases: 155; linked fixture subsets 108, unmatched 47.
