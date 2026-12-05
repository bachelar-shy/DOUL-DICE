# Employee lifecycle and organization administration — v0.0.25 candidate

## Evidence and boundaries
- Reuse analysis/lark-functional-contracts-20261202.md ADM01–ADM03 and the archived official Lark FAQ records for 600988648634 (invite/add), 360045420154 (member information), 360046356174 (department change), 991833181800 (suspension), 360048487851 (delete/reallocate), 754852485999 (restore).
- ADMIN-01 in the existing screen-verification ledger has only historical public entrance and static admin shell evidence. No isolated authenticated original Lark organization is available. The layout is independent and provisional; do not assert original equivalence.
- Implement administrator registration (1–10 accounts, default member role), department and job title, display-name changes, password setup/reset, reversible suspension and enable, session count and recent presence, filter/search, audit. No hard delete, resource transfer, invitations by link/email, multiple departments, custom roles, last-login history, or external IdP integration in this iteration.
- Lark suspension retains data and permits other users to send to the suspended member. DICE preserves existing history/membership and disables login, but its prior disabled-directory policy remains unchanged. Document difference, do not claim exact parity.

## Identity invariants
- PostgreSQL remains the domain authority; SQLite remains the password verifier. Keycloak and NAS are untouched.
- PG advisory organization lock serializes lifecycle authorization. Super admin manages other accounts; organization admin adds/manages members; IT admin sets/resets member passwords and manages permitted sessions; auditors read audit only. New accounts cannot grant roles at registration. No self-disable or self-reset through admin.
- Creation validates the entire batch, stages disabled local credentials with nonsecret audit markers, commits PG registration, then explicitly activates credentials. Failure before domain commit leaves an inaccessible staged local identity. A retry may reuse only that explicitly selected staged ID. Failure after domain commit exposes Password pending, requiring an authorized password reset. No password/hash/token in API inventory or audit.
- Suspension preserves user IDs, memberships and messages, revokes local sessions and expires presence. Re-enabling never restores old tokens. Password reset rotates the verifier and revokes sessions. Cross-store failure must remain fail-closed and visible, never blindly retry a committed local operation.
- Refuse suspend/reset for known active/ringing meeting participants to avoid independent media-token races. Existing media reconciliation remains a separate safety layer; real cross-device mid-call revocation is not established.
- Activity means recent authenticated heartbeat (35-second expiry), not guaranteed physical presence or last-login time. Active sessions and account state are independent. Manual refresh provides a timestamped snapshot.

## Acceptance
Use isolated PG/SQLite fixtures and browser actions, including denied member/IT/org actions, duplicate and invalid batch, injected local and deferred PG commit failures, recovery, cross-listener login/revoke, existing no-credential users, immutable IDs and retained messages. Verify existing admin/session, identity, and messenger regression. Production cutover requires a fresh candidate, no live calls, paired backup, health and static asset verification, rollback. No actual employee account mutation as part of deployment.
