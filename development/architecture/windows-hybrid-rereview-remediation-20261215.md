# DICE Windows hybrid and shared web UI — follow-up to Neon a4598dc

Scope: bounded research branch based on a4598dc. No production deployment,
production keys/accounts, main merge or independent architecture approval.
Second independent review: Herdr t2h, report review-a4598dc/NEON-REVIEW.md,
2026-12-15 21:11 ICT. The previous review identified four new P1 defects
(N-01..04), one P2 cluster (N-05), and retained the production gates.

## Finding disposition (implementer; independent re-review pending)

| Finding | Fixture change and test | Residual |
|---|---|---|
| N-01 | Normalize cache/floor/boundary paths; reject floor within cache including trailing separator. Remove invalid-length and unneeded regular files only in dedicated disposable object cache, then check quota. Oversize-object repair and stray metadata tests pass. | Production cache ownership/ACL, handle-based confinement, quotas and NTFS races still require approval. |
| N-02 | Separate staging and commit; hash staged and selected objects outside short commit lock; bounded 250 ms retry for lock contention. Transient contention, four simultaneous selectors and persistent contention tested. | Actual Windows multi-process stress, AV sharing and durable replacement remain unverified. |
| N-03 | Historical floor now stores separately authority-signed observation proof, verified only as historical stamp, not a live lease. Revoked release key cannot select/activate old UI; approved newer-key manifest can recover. Store refuses observations verified under a different authority. | Production trust provisioning, authority rotation/revocation, anti-rollback protection and recovery still open. |
| N-04 | Explicit existing app-owned boundary; reject links within it, allow legitimate redirected ancestor above it; tests include redirected parent, linked boundary and linked cache/lock. | Windows ownership/ACL and handle-level no-reparse enforcement not implemented. |
| N-05 | Exact same final bundle/fixture for final test logs; recheck persisted generation across instances on reads; tighten real Windows benchmark protocol; add real loopback WebSocket handshake probe. | Local Chromium fulfilled-document WebSocket is blocked by local-network-access policy, see evidence below. No browser security override. Real Windows/WSS and race-free session invalidation pending. |

The authority floor remains a user-writable research file. An attacker who can
replace the entire trusted application directory is not defeated by this fixture.
Read-time persisted generation checks are not atomic with browser execution.
The prior F-04/F-12 production P0 gates remain open. Program.cs remains an
embedded-bundle render-only GUI, not a live signed updater.

## Shared web UI change

Prior server route definitions and desktop-only inventory were duplicate
sources. Candidate server now loads development/apps/web/desktop-ui-routes.json
through development/services/desktop-ui-routes.mjs. The Windows packer loads the
same validated registry. The current 77 resources and original source bytes are
preserved. Registry validates route grammar, MIME, source containment and
capability classification. Existing phase2 and projectExecution gates remain
in the server; the registry is not API authorization. Older web previews and
the on-demand LiveKit SDK retain their existing distinct handling.

Actual loopback SQLite fixture tested root and base resource HTTP status/MIME/
SHA-256 against the Windows bundle, disabled Phase 2 routes return 404, and
the unavailable LiveKit resource remains denied. Resolver tests check enabled
Phase 2 and Projects resources and their capability gates. No real production
account was used. A synthetic source copy with an additional menu and a new
script verifies that one registry registration feeds both resolver and packer.
A separately signed fixture release with synthetic menu and script proves that
the update store downloads exactly the changed root and new script (two objects)
and refuses the previous incompatible generation. This is NOT an implemented
attendance module or actual native automatic update.

The next joint release contract must generate and sign the bundle from the
same reviewed commit and enabled features as the web deployment, bind exact
generation/build to authenticated API negotiation, publish assets and signed
metadata atomically, and keep browser/desktop parity tests in CI. Add actual
feature/menu and API authorization once in shared web code; no duplicate native
menu implementation for common functions. Windows-only OS integrations still
need native releases. Do not enable interception or production signing until
the ADR and security gates pass.

## Final verification (single source revision, before docs-only changes)

Private evidence: herdr-command/evidence/windows-hybrid-rereview-20261215.rOwQIM.
Only the following final logs belong to this batch's final evidence set;
earlier security-first/browser retry logs are diagnostic failures/superseded.

- security-final.log: 90/90 signed updater/negative tests; store-only warm macOS
  p50 3.72 ms / p95 7.33 ms. No claim of Windows startup timing.
- regression-final.log: 24/24 Node tests (includes actual web HTTP parity and
  navigation regression); 22/22 C# bundle checks; Windows x64 cross-build passes.
  DLL SHA-256 999e290f5dc5810bc0d9aed892d6dd3cd919e38f8e00cc5b1687d1d355b5e847.
- shared-ui-bundle-final.json: 77 resources, 1,749,426 bytes;
  SHA-256 7f41b30373931a8a57f93b64fc302b7cefe092078084a1819c62258d2e45b2dc.
- signed-fixture-final.json: public fixture keys and signed records only.
- browser-result.log, origin-benchmark-final.json, browser-smoke-final.json:
  120 measured loads, identical static data, no smoke script errors. Mock HTTP
  bearer/cookie/CSRF/upload/SSE/logout checks pass. Remote WebSocket receives
  synthetic event and post-logout handshake returns 403. Local fulfilled
  document's authorized and post-logout WebSocket both fail before handshake
  with ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS on Chromium 159.0.8154.59.
  This is an explicit unresolved compatibility gate, NOT a successful local
  WebSocket test or evidence that the real Windows WebView2 behavior is identical.

Diagnostic only (cache disabled in both, loopback HTTP, synthetic login):
remote fresh p50/p95 51.50/55.73 ms, local 46.69/48.65 ms; remote reload
32.93/37.48 ms, local 28.88/31.26 ms. Not real Windows performance.

Node dependency lock content matched the canonical checkout except app version;
read-only dependency symlinks were created in the ignored worktree node_modules
for tests; no production packages installed/changed. Context7 .NET API docs
were consulted (exact version 8.0 not indexed; compiled with .NET 8.0.425).
No new dependencies. Third independent code review required.
