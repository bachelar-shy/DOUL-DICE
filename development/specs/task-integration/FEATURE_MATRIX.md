# Baseline feature inventory (initial source review)

Source: DOUL-Work server.py view/mutate/reply_page/task_detail; task_auth.py; README; DICE v0.0.26 services and web shell. This is a first-pass inventory, not exhaustive verification. All rows require fixture acceptance and evidence before completion.

| Capability | Existing implementation | Target | Gate |
|---|---|---|---|
| Login/session/identity | Keycloak OIDC, local links and sessions; DICE own verifier | DOUL Auth, verified immutable account links, DICE domain roles | M1 |
| Active and project lists, detail, archive, deleted history | /api/live view, task_detail, archive_page | Native Task navigation/list/detail, same visibility | M2 |
| Create/edit/delete | mutate create, edit_task, delete_prepare/delete_task, create_reconcile | Preserve revision checks, confirmation and idempotency | M2 |
| Status and dates | done/extend/hold/resume/reopen, recheck/classify, plan_set, confirm | Preserve requested/committed/check dates and transitions | M2 |
| Subtasks/order/priority | subtask_add/check/delete, reorder_project, priority_set | Native controls; preserve domain validation | M2 |
| Categories and projects | available, personal_projects, favorite_project, category/group/user/settings, hide_setting, delete_project | Explicit DICE project mapping; preserve privacy and ownership | M2/M5 |
| Reusable work | template_save/remove, filter_save/remove, recurrence_create/rule_save/rule_state | Native template/filter/recurrence controls | M2 |
| Replies | reply_add, reply_page, task_receipts | Task history, source chat link, permission checks | M2/M3 |
| Chat actions | DICE room/message actions; new Task integration | Message-to-task, request card, source authorization and state sync | M3 |
| AI | /api/ai/draft, /api/ai/review, existing Engine 3.0.5 | Reuse, explicit draft review, three-language regression | M4 |
| Quick Add and desktop | DOUL Task desktop 1.0.5, DICE desktop | DICE global hotkey, notifications, secure updates | M4 |
| Reporting | Existing Task view and user/project task records | Confirmed-task reports, authorized scoped aggregates | M4 |
| Lark bridge | Task legacy integration | Replace only after verified DICE directory/project and event mapping | M5 |
| Existing data | Task SQLite and DICE PostgreSQL/SQLite | Rehearsed reconciliation; no changes until release gate | M5/M6 |
