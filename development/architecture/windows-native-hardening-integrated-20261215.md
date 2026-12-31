# Integrated standard cache and native release hardening

Web/server cutover commit 0b8008a; independent native implementation
02700da cherry-picked as f7c1c5f. Integration remains on research branch;
no main merge, push, signing, production activation or release approval.

## E-01, E-05, E-06

Neon native worktree: windows-native-release-hardening-20261215.
Private report .native-review/REPORT.md and source note
development/apps/desktop/windows/NATIVE-RELEASE-HARDENING.md.
Catalog and package names now use the canonical Ed25519 SPKI digest.
Same-key invalid/corrupt catalog fails closed, not silently reset.
A new trusted key and approved bootstrap floor allow planned rotation
and corruption recovery without reading a previous key's cache. Legacy
unnamespaced pre-release cache is ignored. No approved pinned production
client is established; inventory any earlier approved pinned clients
before adopting this storage format, and preserve their high-water state
through an explicitly reviewed migration. This is not OS-protected
anti-rollback storage or automatic same-key corruption recovery.

Early downgrade refusal checks actual installed binary version, not
registry, after interrupted directory recovery and before full
extraction. Existing final staged verify-install and swap safeguards
remain. WindowsPublisher balances SafeFileHandle references and native
state cleanup; no trust weakening.

## Actual Windows follow-up

Unsigned reserved dice.invalid test installer built by Neon from native
commit 02700da, equivalent native source in integrated f7c1c5f:
49,760,020 bytes, SHA-256
3f254288d123d0a961bef0850c57746365ca5d08152161c4b99ea7f8640176f9.
No production keys and updater disabled.
Actual Windows 11 standard-user test, known-empty DICE paths checked.
Placed only the newly cross-built higher-version 0.9.11 test Dice.exe
in fixed application folder, never launched it. Actual improved
0.9.10 installer executed:
- higher binary without registry entry: exit 1, 1342.3901 ms;
- simulated interrupted active-to-previous rename: restored exact
  higher binary, exit 1, 225.3441 ms.
No staging observed at 25 ms polling intervals; active binary hash
preserved. Timing is two individual observations, not a benchmark.
All test-created app files/lock removed and absence verified. No
registry/shortcut/profile created. This is an early-refusal test with
a staged higher-version fixture, not another full clean installation
or signed upgrade.

Rebuilt Dice.TrustProbe linking revised WindowsPublisher source:
actual WinVerifyTrust denied unsigned setup, accepted existing signed
non-DICE Node control only with exact pin/version, rejected wrong pin
and version. No new signer approved, no actual revoked certificate
negative or full signed catalog/update execution.

## Verification

- Integrated full Node suite 505/505 pass, no failure.
- Native portable .NET tests 42/42 pass, including key scope, invalid
  key, same-key high-water, corrupt cache refusal, rotated key isolation,
  symlink rejection and handle/pin guards. Signature callback tests use
  real fixture signatures as documented in native report; this is not
  actual installed updater execution.
- Native targeted Node suite 21/21 pass and x64 crossbuild + NSIS pass.
- Prior cutover PG and relay rehearsals, 41/41 isolated real LiveKit
  checks, actual Windows 80-sample loopback cache test and unsigned
  installer lifecycle retained. Different suites have overlapping
  cases; totals are not added as unique test counts.
- Actual Windows final report SHA-256
  f96dd321031c095a83190072b9da385552abbbd11e5ef545c07d1b29deb17e48
  in .packaging-research/https-trust-evidence/native-final-report.json.

## Release status

No authorized DOUL signing identity found on tested hosts and desktop
catalog pins not configured. Signed release and authenticated actual
installed Windows HTTPS/WSS pilot, OS integration and final independent
architecture/release approval remain mandatory. Previous custom signed
hybrid defects do not apply to standard HTTP cache if unshipped. The
full Node/fixture tests and Windows early-refusal results do not establish
production TLS/proxy behavior with A1 enabled or complete native parity.
No production switch or trust changes.
