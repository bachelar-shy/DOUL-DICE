# Increment 09
- Gmail history parser preserves arbitrary-precision history IDs, strict chronological order, hydration and final checkpoint. Expired cursor requires reconciliation.
- Microsoft per-folder delta parser restricts continuations to exact approved Graph origin/path; removal is a folder membership review, never permanent deletion.
- Per-recipient outcome contract retains unknown states and forbids automatic resend. Accepted requires receipt ID. No live provider, actual hydration, persistent cursor, worker or send.
- 94/94 unit tests; J01-J32 unchanged PostgreSQL/Chrome pass.
- Provider references: https://developers.google.com/workspace/gmail/api/reference/rest/v1/users.history/list ; https://learn.microsoft.com/en-us/graph/api/message-delta .

No live account, production database, main or A-H/K worktree modified. Full external sync, native host integration, backup/restore and release gates remain.
