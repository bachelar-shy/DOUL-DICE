# Windows P0 work record — 2026-12-15

## Preserved work and retirement
- Main governance: 4b26419; WebView2 installer/security/update baseline: ff9557c.
- Separate native WinForms Messenger UI/state is retired from active product development per owner direction. Its untracked source tree was relocated to isolated private retired storage, not merged. Test-only archives and QA may be used as bounded comparison evidence; no additional native product implementation.
- This branch is an isolated local hybrid research candidate, not an accepted architecture or release.

## Context7 and design
Microsoft official WebView2 documentation (Context7 /websites/learn_microsoft_en-us_microsoft-edge_webview2) was consulted for local WebResourceRequested response interception, all request-source filters before navigation, virtual host mapping, origin checks and disabling unnecessary host communication. Exact SDK documentation version 1.0.4370.26 was unavailable from the index; actual SDK cross-compilation succeeded. See apps/desktop/windows-hybrid-fixture/README.md.

Production local assets must not silently gain production-origin privileges. The current DICE UI uses relative API paths and same-origin sessionStorage. A separate virtual origin breaks these assumptions; cross-origin auth/CORS or a privileged native proxy must not be introduced casually. Next bounded design experiment: preserve the existing authenticated HTTPS origin and use an exact release-pinned, signed static-asset allowlist only after the server identity/version is independently confirmed, with mismatch/tamper falling back to an authenticated server load. Separately assess an isolated offline startup surface. Do not intercept dynamic API/auth, alter TLS trust, enable arbitrary host bridges, or persist live data without a reviewed contract. Local asset authenticity and atomic activation/rollback are still design/acceptance tasks.

## Parallel work evidence
Private evidence directory: herdr-command/evidence/windows-hybrid-p0-20261215.DyKvrW.
- Control installer cross-built: 49,757,583 bytes; SHA-256 52cc76cfd9d32b780b49e65bac618646c45f2a278368416d25f933edc5f2558a; unsigned, reserved fixture origin.
- Existing desktop release client: 22 portable checks passed.
- Combined Node regression: 18/18 passed (includes 16 baseline and 2 new bundle tests).
- Local shared UI: 77 static routes, 1,749,426 original bytes; two generated bundles byte-identical; bundle SHA-256 05f9edf880dd35bc2fd9ade4dfe7f9a041a722f78c31522454239a6ce8a0df8b.
- Hybrid local bundle loader: 22/22 checks passed, including tampering, size, MIME, traversal, origin, denied live login and denied writes.
- Hybrid fixture cross-built successfully as Windows x64 PE32+ GUI executable; source-level .NET build and fixture tests are not Windows GUI execution.
- Isolated macOS Chromium 159 smoke: login screen visible, production password form and app hidden, 59 static asset requests successful, no page errors, login POST 403 and room data GET 404. This is a browser test double for the native routing contract, not WebView2 runtime acceptance.

## Gates and next work
G-01 verified; R-01/B-01/S-01/B-02 partially implemented. A-01 and release remain blocked. Current work is by one implementer; no independent reviewer or actual Windows GUI has been available. Continue safe source-level work: compare original Lark Windows shell/asset lifecycle when evidence is available; prototype server-origin/version compatibility and signed resource manifest; prepare same-feature A/B Windows benchmark and negative tests. Proposed benchmark targets, to confirm before measurements: cold startup p50 at least 20% or 300 ms better, warm p95 no more than 10% worse, process-tree private working set no more than 15% higher, zero functional/security regressions. These are proposed decision criteria, not measured results. Native candidate cannot be compared on unsupported features. Do not approve architecture or production release without the required evidence and independent review.
