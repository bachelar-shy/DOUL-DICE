# DICE v0.0.28 - browser session restoration

Root cause: the existing v018 web and v016 administrator clients retained a
valid server-issued bearer only in the current JavaScript execution context.
A page reload discarded it and forced a new password login.

Fix: pilot-mode clients retain the existing opaque bearer in origin- and
tab-scoped sessionStorage, using separate messenger and admin keys. Passwords
are not stored. On load the client rechecks the server identity and active
authorization before showing authenticated content. No new session is issued,
and the existing server-side 24-hour expiry, account disablement, admin
capability checks, session revocation and logout are unchanged. The storage
entry is removed on sign-out or a 401 for the current token, including the
long-poll update path. An old request cannot invalidate a different current
token. Transient service errors do not erase a valid session. Dedicated chat
popups keep their existing authorization handshake; the native search popup
does not auto-restore an ordinary web session. Fixture login behavior is
unchanged. This is not a persistent cross-browser or cross-origin SSO feature;
storage is script-readable within the trusted application origin. Closing a
tab or expiry may require login again.

Evidence: isolated authenticated PostgreSQL fixture + Chrome: 3 successive
messenger reloads and 2 administrator reloads without additional login POSTs;
503 failure then restoration of the same session; real server-side revocation
and explicit web/admin logout clear the stored session. Existing task workflow,
Quick Add, three-language UI, administrator functions and 30 PostgreSQL scenario
groups passed. No change to production schema, passwords, provider settings or
employee data. Existing tabs predating this fix may need one initial sign-in.
