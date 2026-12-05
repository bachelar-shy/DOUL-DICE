# Product baseline — 2026-12-02
Confirmed: brand dice; independent business messenger; AI-led engineering; Lark familiar UI/UX as research input using REA; no DOUL Task or supervision integration.
Initial targets: web, Windows, macOS, Android, iOS. Employees use ordinary HTTPS without VPN; Tailscale is an administrator/developer channel.
MVP: invite-only staff accounts, rooms/DMs, text, replies, search, attachments, unread/read state, notifications, offline retry and ordered catch-up, multilingual Korean/Vietnamese/English.
Out of first prototype: native installs, file sharing, push, group administration, search, production authentication. No Lark source or credentials in dice.
Production gates: authentication/authorization and session revocation, no duplicate or missing committed messages in failure tests, durable storage and restore rehearsal on another host, external HTTPS, Android and iOS background notification tests, cross-device session tests, observability, dependency and license review, security review and user approval.
