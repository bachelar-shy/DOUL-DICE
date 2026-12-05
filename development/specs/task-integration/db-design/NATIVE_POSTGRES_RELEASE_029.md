# DICE v0.0.29 - no sign-in flash during session restoration

The v0.0.28 session restoration succeeded, but the initial HTML showed the
sign-in form before the asynchronous server identity check finished. This
visually flashed the sign-in screen even with a valid session.

Both messenger and administrator HTML now hide sign-in from the first paint
and show a neutral localized loading status. Successful restoration reveals
the authenticated workspace directly. No-session and failed authentication
paths reveal the sign-in form; explicit sign-out, session expiry and revocation
remain unchanged. The detached chat authorization handshake and native search
popup retain their separate behavior. No storage, identity, password or
database schema changes.

Chrome tests deliberately held the server identity response while observing
rendered animation frames. Neither sign-in form appeared in any observed
frame; both authenticated workspaces opened directly after the response.
Existing no-session, repeated reload, temporary service failure, revoked
session and sign-out cases passed. 81 unit tests, 30 PostgreSQL integration
scenario groups, 2 native Tasks/admin browser scenarios, 2 detached chat
window scenarios and 2 native search window scenarios passed.
