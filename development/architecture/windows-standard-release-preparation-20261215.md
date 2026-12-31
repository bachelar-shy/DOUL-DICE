# Windows production HTTPS and configured static release preparation

Research branch based on fdd6e0d. Existing unsigned lifecycle evidence is
preserved. No operational config changes, account access, trust-store
changes, signing, production deploy, push, or ADR acceptance.

## Actual Windows observations

Windows 11 x64, non-elevated test host, WebView2 158.0.4370.61.
HTTPS read-only probe uses a new temporary UDF, rejects certificate
errors, prevents external navigation, denies permissions and does not
enter credentials or read session storage. Existing private tailnet
service origin :10007 returned HTTP 200, real DICE 0.9.10 login page,
59 static resources, secure context, no certificate/process errors.
Single observation ~1031 ms to login visibility; not a benchmark or
installed DICE shell. Public API metadata identifies the PostgreSQL
password pilot; no ui_generation. Its legacy no-store HTML remains
unchanged. Existing media origin :10009 received actual WebSocket
upgrade request without token, TLS 1.3 authorized, HTTP 401, no upgrade.
Authenticated WSS, call media and real user login were not tested.

The WindowsPublisher production verification source was linked unchanged
into a test executable. Actual Windows WinVerifyTrust refused both
unsigned 0.9.10 and synthetic 0.9.11 installers. An existing validly
signed non-DICE node.exe 24.11.1 control was accepted with its actual
certificate hash and matching version, rejected with wrong publisher
pin and wrong version. This verifies the trust routine, not authorization
of Node's signer for DICE. No private key was accessed or certificate
installed. Both examined Mac and Windows certificate stores had zero
available valid code-signing identities with usable private keys;
the live desktopRelease config is disabled/unconfigured. This is not
proof that no other organization-owned signing service exists.

Context7 reviewed Microsoft WebView2 UDF, navigation and certificate-error
documentation; exact 1.0.4370.26 indexed version unavailable, current
documentation returned. Both Windows probes were cross-built with the
existing SDK and executed on the actual test host.

Private evidence: .packaging-research/https-trust-evidence/
- https-report.json: a9ecba3fa55a80ff6b350dff39fde1cdfda97a2f5aff5354826d9e25b13c8309
- trust-results.json: 17c8be4a9af171c838770fa635b66a21ca6ffc6ea941650c1ccdc3455b3b68d5
- wss-report.json: 8be710a2675bf3ff696dd3ac17851f82638a3707cf6298a1f84683c6da362218
- build logs, exact probe transfer hash and configured-release tests.
All three returned report SHA-256 values matched the originals.

## Configured release path (not activated)

The previously fixture-only standard cache now has an explicit private
operator configuration path in the existing pilot runner. Omitting
webUiRelease preserves legacy no-store behavior. The operator must pass
the architecture/release gates before supplying real configuration.

Example shape (illustrative, not a valid active release):
    "webUiRelease": {
      "schema": 1,
      "generation": <approved positive monotonically increasing integer>,
      "activeBuild": "<approved actual SHA-256 build identity>",
      "artifactDirectory": "<absolute canonical private directory>",
      "retainedBuilds": ["<approved retained build identity>"]
    }

The local Unix service owner must own the artifact directory and files;
group/other access is rejected. Canonical absolute paths, no symlink
directory/artifact, exact filenames, strict schema, bounded retained
set and matching active source/artifact digest are required. All retained
artifacts must validate before startup. No automatic discovery, selection,
pruning, silent fallback, file overwrite, release signing or activation.
The already-private runtime configuration is the operator trust input;
its contents do not constitute independent release approval. This
assumes trusted local operator-owned source and parent directories,
not protection against a compromised service account or arbitrary
concurrent local writes.

The current production source comparison covered tracked service, web,
admin and infra files: 713 identical, four modified and three candidate-only
before this batch. It did not audit every runtime-only file, dependency,
schema or configuration. Do not replace deployment wholesale from this
comparison. Initial transition from unversioned legacy documents needs
explicit compatibility/reload planning; hashed retained URLs protect
versioned documents but not arbitrary legacy imports. LiveKit SDK remains
on its existing separate delivery route. Proxy/cache compression, full
production module coverage and changed-build API compatibility require
further evidence. Retention policy and release generation must be
approved outside the loader; its three-retained-artifact cap is a bound,
not a time-based production policy.

## Validation

- 45/45 targeted Node tests, configured cache negative cases include
  wrong source/hash, missing artifact, invalid generation, unsafe path,
  symlink and non-private permissions; default/fixture separation.
- Disposable PostgreSQL 17 integration via existing CI-only harness
  with DICE_STANDARD_WEB_CACHE_FIXTURE=2 exercised actual configured-release
  cache instances. No live runner or production DB started. Two same-origin
  backend nodes generation 7->8, same static build, real fixture login
  and session retained, draft deferral, guarded reload, Calendar/Mail/Projects
  mounted, 12 versioned module requests, zero page errors. Initial static
  bytes 842657; repeat zero. The first run failed at immediate post-draft
  refresh check; the test now polls the unchanged real check for at most
  15 seconds rather than weakening guards. The second run passed. Root cause
  of the transient deferral is not established. Both logs retained.
- Existing full regression test suite and changed-build production-like
  rollout are not claimed. Runtime configuration path tested through
  createDice in the disposable PostgreSQL fixture, not production entrypoint
  activation.

## Release decision

Still blocked: authorized publisher and catalog signing setup, actual
signed update lifecycle, authenticated Windows HTTPS/WSS and OS/user
workflows, production static retention and legacy/cross-build deployment
compatibility, independent ADR/release acceptance. No mandatory gate waived.
No production code-signing identity or public pin fabricated.
