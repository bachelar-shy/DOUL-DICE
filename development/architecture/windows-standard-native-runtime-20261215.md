# Standard cache actual Windows runtime and authenticated rollout rehearsal

Scope: research continuation on feature/windows-standard-cache-20261215,
baseline abba0da. Owner explicitly authorized Home MCP for the Windows test
host and continued work toward deployment wherever no additional approval
is required. Mac mini remained the source/build environment. No actual
production deployment, signing, trust-store change, main merge or push.

## Independent review disposition

Neon's source/evidence audit of abba0da: no new concrete code-level release
blockers, D-01/D-02/D-04/D-05 fixed in scoped tests, D-03 partial pending
live new-generation refresh. This batch adds runtime evidence and test code
only, not changes to shipped app or server implementation. Independent
architecture and release approval remain pending.

## Actual Windows x64 evidence

Home MCP inspected Windows 11 Pro 64-bit build 26300, Intel Core i5-13500,
15.8 GiB RAM, interactive session; non-elevated token. Installed WebView2
runtime 158.0.4370.61. Node 24.11.1. Context7 consulted Microsoft WebView2
and Node v24 docs for UDF, runtime/process inspection and HTTP fixture/proxy;
exact requested SDK and Node patch docs not indexed, current docs used.
The existing strict-host-key SSH connection was reused to transfer source
and self-contained binaries. The archive SHA-256 was verified on Windows.

Actual unchanged abba0da Dice.exe --verify-install 0.9.10 against a
nonexistent test target exited 0 on Windows x64. Dice.dll SHA-256
37897944b629525232f092f6308870690297bf51434356ad4161b664c38bb0e4.
Authenticode status NotSigned. No actual install, profile access or
installed shell launch. The probe is a separate WinForms executable with
the same WebView2 SDK and a private temporary UDF, HTTP loopback only, no
resource interception, no cache overrides, no installed profile/updater,
no global shortcuts, no external navigation, popups, permissions or
downloads. No TLS certificate exceptions were enabled.

The actual DICE SQLite servers were independently seeded with identical
synthetic messages. A0 is existing no-store; A1 is standard HTTP cache.
Cold: 10 measured new-process/new-profile launches per arm, two discarded
warmup pairs. OS cache not reset. Warm: 30 measured ordinary navigations
per arm in five balanced six-navigation blocks, four discarded warmup
navigations per arm, new process per block and persistent test UDF.
No forced reload, routing intercept, or browser cache clearing. Each
navigation waits for the login screen, performs identical fixture login,
waits for the app and General room, and confirms the seeded message.
80 measured trials; 38 process runs including warmups; zero failures.

| Measurement | A0 | A1 |
|---|---:|---:|
| Cold login ready p50 / p95 ms | 194.86 / 239.30 | 204.02 / 231.70 |
| Cold navigation to usable p50 / p95 ms | 363.38 / 422.54 | 367.07 / 417.60 |
| Cold form construction to usable median ms | 860.84 | 876.27 |
| Warm login ready p50 / p95 ms | 98.19 / 194.12 | 45.44 / 188.18 |
| Warm navigation to usable p50 / p95 ms | 165.25 / 336.04 | 107.86 / 312.93 |
| Warm static transfer p50 bytes | 841946 | 0 |
| Warm process-tree private bytes p50 | 224776192 | 209321984 |

Warm document/static readiness p50 53.7% lower; overall warm usable p50
34.7% lower, including synthetic login/API hydration variability. Cold
startup is similar. Private bytes are Process.PrivateMemorySize64 summed
over probe and WebView2 profile process IDs (private committed bytes,
not private working set). These are loopback results, not WAN/TLS or
production auth, and no B1/B2 equivalent native comparison. Persistent
profile reopen first navigation in final process transferred zero static
bytes. No test process remained running. Production profile unchanged.

## Authenticated two-node generation switch

Actual disposable PostgreSQL 17.12 with two real DICE servers sharing
the same isolated identity/database and identical UI build. A small
loopback-only streaming test proxy validates incoming Host/Origin and
translates only those validated values to the selected fixed loopback
node. No production proxy, TLS or cache changes. Generation 7 to 8
switch, same semver/build. Real browser password login once, real session
restore, synthetic unsent draft in actual work state deferred automatic
reload; removing it allowed WebRefresh.check/reload. New document shows
generation 8, same authenticated actor, no second login, no repeat
reload at current generation. Calendar, Mail, Projects mount; 12 exact
versioned module requests; zero page errors; warm static transfer 0.
Idle/check intervals accelerated only in the test. Existing code does
not automatically reload other active workspaces. No changed schema,
changed build/API compatibility or production deployment established.
The existing full integrated test suite is not claimed run; focused
cache path returns before downstream workflows.

First experiment attempted backend close with a live browser connection;
it did not finish in the bounded test and was terminated. Its exact
disposable container was confirmed absent, logs preserved. Second
experiment's proxy initially preserved the front host, which correctly
failed the backend loopback host check (403). Corrected test proxy first
validates its own Host/Origin and translates them to the fixed node.
The final two-node experiment passed and its disposable fixture was removed.

## Evidence

Private evidence directory:
herdr-command/evidence/windows-standard-native-runtime-20261215.tVkjW2/
- windows-runtime-report.json SHA-256
  d906c8481a896f55b2de6c72ba79bb68a9a702a686c3f0537cc48b318756256f
- windows-probe.tar.gz SHA-256
  f85a6af8b065ed3dd816e503b070c6fa756b97f0d2ad3efff8ebb15ee9566212
- build.log: test-only WinForms x64 cross-publish.
- postgres-rolling-refresh.log, postgres-two-node-refresh.log:
  preserved unsuccessful trials.
- postgres-two-node-refresh-final.log: successful two-node fixture.
- regression-final.log: targeted regressions.
- unsigned-installer.log: first research installer build stopped in restore.
- unsigned-installer-offline.log: pinned cached-package restore, Windows x64
  publish and 474-file inventory succeeded; NSIS 3.13 aborted during packaging
  with std::bad_alloc. No final Setup.exe produced. Offline research packaging
  used NuGetAudit=false; no production dependency or trust change.

## Decision and remaining gates

A1 remains the preferred standard approach. Actual Windows test supports
cache reuse and warm performance, not release acceptance. Current live
loopback /api/info verified unchanged version 0.9.10, no ui_generation.
The standard cache switch is still fixture-only. The real Windows
production-equivalent HTTPS origin, session/transport and signed installer
lifecycle, actual operating proxy compression and caching, production
release provenance/promotion and retention policy, cross-build API/schema
compatibility/rollback, original parity and independent acceptance remain
open. No security policy bypass, staff installation, production switch or
signing key use is permitted merely because a cross-build or bounded
runtime test passes. Owner decisions for signing/production retention
remain separate from routine technical validation.
