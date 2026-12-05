# Autonomous parallel development — 2026-12-02
Owner confirmed dice, independent business messenger, AI-led implementation, and maximum safe parallelization. No DOUL Task/supervision integration.
Each workstream owns distinct files; freeze the shared interface before parallel implementation, then integrate and verify. Ask for approval only for real employee data, production identity/retention choices, public service activation, external account or signing actions, irreversible/cost-bearing changes.
## Shared prototype contract v0.0.2
- GET /api/rooms returns id,name,last_read,unread,last_seq for current member.
- GET /api/rooms/{room}/messages?after={seq} returns ordered rows with reply_to/reply_text/reply_sender and bounded pagination.
- POST /api/rooms/{room}/messages accepts client_id,text,reply_to (nullable); replay with same client_id must preserve the original message; conflicting retry is rejected.
- POST /api/rooms/{room}/read {seq}: member only, same-room cursor, monotonic. GET /read returns member read cursors.
- GET /api/rooms/{room}/search?q=...: member only, bounded 50 results, simple substring prototype.
- Synthetic login remains deliberately separate from production authentication. HTTP loopback only. No live conversation data.
## Next decision gates
A. Research: actual authorized test-room journeys on Lark desktop and mobile; no unrelated conversations.
B. Protocol: evaluate Matrix vs bespoke event API with durable queue, background push, read receipts, secure auth, retention, backup and migration. Current SQLite fixture is not production selection.
C. Identity: invite-only accounts, external IdP candidate evaluation without changes to existing DOUL auth service.
D. Native: standalone Android and iOS release builds, secure device auth, persistent outbox, FCM/APNs, real network handoff.
E. Portability: Docker reproducibility, AMD64/ARM64, separate host restore; then PostgreSQL and media/key consistency.
F. QA: feature, load, fault injection, permission/security, accessibility and real device testing.
