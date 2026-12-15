# ADR-006 follow-up — standard HTTP cache candidate

Scope: independent research branch feature/windows-standard-cache-20261215,
based on 2667de8. Owner directed evaluating standards before further custom
local update work. No main merge, actual release, deployment, production
credentials or production data. Previous signed hybrid branch remains intact.
All architecture/release gates remain mandatory.

## Standards and implementation

- RFC 9110 conditional requests/entity tags, RFC 9111 cache controls, RFC 8246
  immutable responses. Use the normal browser HTTP cache rather than a separate
  signed local UI store for this candidate.
- Context7 consulted Microsoft WebView2 official docs (user-data-folder),
  Node.js HTTP/crypto docs, and Playwright browser context routing docs.
  Requested SDK 1.0.4370.26 and Node 26.11.0 exact docs were not indexed;
  latest docs were served. Actual SDK and Node version tested in this worktree.
  https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/user-data-folder
  https://playwright.dev/docs/api/class-browsercontext#browser-context-route
  https://www.rfc-editor.org/rfc/rfc9110.html
  https://www.rfc-editor.org/rfc/rfc9111.html
  https://www.rfc-editor.org/rfc/rfc8246.html
- Existing Windows remote WinForms/WebView2 shell already uses a persistent
  per-user WebView2 UDF, normal remote HTTPS Navigate, and guarded web version
  refresh; no new native cache code, UI duplication, disabling security,
  cache clearing, signing of web assets or installer change was needed.
- Candidate server adds explicit standardWebCache=true for isolated shared-shell
  SQLite fixtures only; default false preserves previous server behavior.
  web-ui-cache.mjs snapshots the existing validated static registry at server
  construction. HTML uses exact SHA-256 query URLs for 62 literal static src/href
  references (not changing the underlying JS/CSS/image bytes). The exact
  fingerprinted base resources receive private, max-age=31536000, immutable.
  Unversioned URLs and feature-gated static assets receive private, no-cache,
  must-revalidate with strong ETags, conditional GET/HEAD and 304.
- Capability resolution is first, before conditional responses, so a disabled
  Phase 2/Projects route returns 404/no-store even with If-None-Match:*.
  Malformed/incorrect reserved SHA-256 URL returns 404/no-store, never a different
  representation under the immutable URL. HTML and user/API/login/admin data
  retain their no-store policy. No Service Worker or native interception for A1.

## Compared alternatives (research only)

A0 existing remote WebView2 no-store control; A1 normal remote browser HTTP
cache; B1 actual server HTML plus locally fulfilled static resources;
B2 local HTML plus locally fulfilled static resources. The B arms are Chromium
routing simulations with only enabled base assets; routing disables browser HTTP
cache. They do not certify the existing signed hybrid updater or native WebView2.
C retired separate native messenger remains preserved; unequal feature scope
prevents comparative ranking. D bundled Chromium remains alternative.

## Verification

31/31 Node tests, including actual HTTP resource fingerprint/ETag/304/HEAD
and capability denial, web navigation, earlier desktop release and REA tests.
Windows remote shell cross-publish succeeds with WebView2 SDK 1.0.4370.26,
reserved dice.invalid origin; not a distributed installer or Windows runtime.

Browser update and protocol evidence:
herdr-command/evidence/windows-standard-update-20261215.5GTpXU/
cache-update-browser.json, cache-update-browser.log. Chromium 159.0.8154.59.
Disposable synthetic source versions 1, 2, 3. V1 warm visit no static network
requests. V2 new attendance fixture menu and script: exactly one static network
200, existing JS/CSS reused, click executes script and authorized mock API.
V3 changed script: exactly one new fingerprinted static response and updated
button behavior. Old hash request returns 404 rather than incorrect bytes.
No native binary replacement. Not an implemented attendance module.

Actual loopback mock WebSocket: A0, A1, B1 authorized message received and
post-logout handshake reached server and returned 403. B2 authorized and
post-logout attempts both blocked before handshake by Chromium
ERR_BLOCKED_BY_LOCAL_NETWORK_ACCESS_CHECKS; record as UNTESTED for revocation,
not a pass. No browser policy bypass. This confirms a viable diagnostic
alternative without top-level HTML interception; actual Windows HTTPS/WSS
and production login remain unverified.

## Remaining release constraints

The immutable cache prototype snapshots only the current release. For real
deployment, retain verified previous content-addressed static assets through
rollout/rollback, define bounded retention and immutable build publishing,
and verify proxy/TLS cache headers and content encoding (strong ETag variants
or safe weak validators as appropriate). Old hash currently returns safe
404; continuity of open pages across deploy is NOT solved. Dynamic JS imports
and styles currently remain unversioned and revalidated; a production asset
build must version their dependency closure or prove compatibility across
rolling deploy. Legacy web previews, mobile, admin and gated LiveKit delivery
are outside the optimized static root reference set. Feature/API
authorization remains server-side. Existing guarded client refresh requires
an increased stable server release version and protects drafts/calls etc.;
real user session/refresh and old-generation API compatibility remain gates.
Do not use immutable directives for personalized or permission-dependent data.

Retain 2667de8 and its independent review. R-01/R-03/R-04 remain defects of
the experimental signed store, not claimed fixed by this alternative.
R-02/B2 remains blocked in Chromium; R-05 is correctly recorded as untested
in this new comparison. If A1 is adequate on actual Windows, do not expand
the complex custom updater. Compare real Windows authenticated startup,
actual WebView2 UDF persistence, WAN/HTTPS/WSS, CPU/RAM, feature parity and
real update/rollback before ADR acceptance. Existing architecture review and
release gate status must remain pending. No production feature changes.

## Test procedure notes

Initial benchmark attempt assumed fixture login was restored; the fixture
does not retain login across documents. Second attempt used repeated synthetic
logins on a shared server and exceeded its existing 100-session limit.
Both failed attempts remain in their own evidence directories. Final comparison
uses separate identically seeded isolated servers per arm, same synthetic
sign-in for every warm navigation, never changes server session policy.

## Final comparison results

Evidence: herdr-command/evidence/windows-standard-cache-20261215.HwGfmG/
cache-benchmark.json, cache-benchmark.log and regression.log. 240 measured
navigations, 30 per arm per condition after 4 discarded warm-up pairs;
actual DICE SQLite fixture seeded identically per arm, same Chromium process,
rotating balanced order, loopback HTTP. Fresh context = login visible.
Warm condition includes the same programmatic synthetic login on each ordinary
navigation and waits for the authenticated app and General room, NOT a restored
pilot session. All four arms pass authenticated General chat smoke.

| Arm | Fresh p50 / p95 ms | Warm + login p50 / p95 ms | Warm resource-timing transfer bytes median | Locally fulfilled bytes median |
|---|---:|---:|---:|---:|
| A0 Remote no-store | 40.08 / 53.23 | 351.31 / 494.93 | 842,046 | 0 |
| A1 Standard HTTP cache | 42.33 / 54.00 | 245.87 / 394.59 | 0 | 0 |
| B1 Remote HTML / local static | 50.04 / 69.93 | 245.68 / 360.74 | 842,046 | 824,346 |
| B2 Full local HTML / static | 47.64 / 70.52 | 317.21 / 411.95 | 842,046 | 871,947 |

Resource Timing transferSize for intercepted synthetic responses is not a
physical network-byte measure; distinguish B local fulfillment above. Only
the direct A arms provide comparable actual browser transfer observations.
A1 eliminates measured warm static transfer (59 zero-transfer resources),
with p50 30.0% lower and p95 20.3% lower than A0 in this bounded fixture.
A1 and B1 warm p50 differ by 0.19 ms, insufficient to establish a performance
advantage; B1 p95 is lower in this run. A1 has a small fresh-context cost
versus A0; B1/B2 do not demonstrate an advantage in this diagnostic.
Persistent Chromium profile was closed and reopened: one first visit
97.54 ms / 842,046 static transfer bytes, reopened 59.96 ms / 0 bytes
(58 cache hits; single pair, not statistical Windows startup evidence).

This supports prioritizing A1 as the next actual Windows evaluation because
it avoids native interception and custom signed-store complexity while
delivering the desired common UI update and cache reuse. It does not
accept ADR-006 or establish real Windows performance. Separate actual Windows
benchmark and independent review remain necessary.

Independent review follow-up: see windows-standard-cache-retention-20261215.md for C-05 timing interpretation. The 30% full authenticated timing difference includes variable login/API hydration, not just caching.
