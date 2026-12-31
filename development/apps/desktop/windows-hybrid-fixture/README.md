# Windows hybrid research fixture (NOT A PRODUCT RELEASE)

One bounded experiment for proposed ADR-006. The existing DICE web source is unchanged.
The static packer derives the current desktop and Phase 2 route allowlists from services/server.mjs, then packages the original bytes with SHA-256 and size. The reader serves only exact routes on a reserved synthetic origin. The fixture has a fresh profile, no production configuration or credentials, no host objects/web messages, no external navigation or device permissions, and rejects live authentication and all writes. Browser engine background activity and actual Windows behavior remain unverified.

Context7 library: /websites/learn_microsoft_en-us_microsoft-edge_webview2
Official Microsoft references:
- https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/working-with-local-content
- https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/security
- https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/frames

Context7 served current documentation because the exact 1.0.4370.26 version was not indexed; the cross-build against that actual SDK succeeded. No stock Electron claim follows from Lark ASAR evidence.

From repository root, choose a fresh private output directory:
```sh
out=$(mktemp -d)
node development/tools/build-windows-ui-bundle.mjs "$out/bundle.json"
node --test development/tests/windows-hybrid-bundle.test.mjs
dotnet build development/tests/windows-hybrid-client/HybridBundleChecks.csproj -c Release --artifacts-path "$out/checks" -p:NuGetAudit=false
dotnet "$out/checks/bin/HybridBundleChecks/release/HybridBundleChecks.dll" "$out/bundle.json"
dotnet publish development/apps/desktop/windows-hybrid-fixture/Dice.HybridFixture.csproj -c Release -r win-x64 --self-contained true --artifacts-path "$out/artifacts" -o "$out/win-x64" -p:BundleFile="$out/bundle.json" -p:NuGetAudit=false
```

Optional isolated Chromium bootstrap smoke:
```sh
node development/tests/windows-hybrid-browser-smoke.mjs "$out/bundle.json" "$out/browser.json"
```
Use DICE_PLAYWRIGHT_MODULE and DICE_CHROME_PATH if existing dependency/browser paths are external to the worktree.

The SHA-256 manifest tests integrity against expected bundled bytes, not independent authenticity: a production asset update needs an authenticated signed manifest, version binding, atomic switch/rollback and trusted package provenance. The fixture omits the dynamically loaded LiveKit SDK, admin/join/mobile surfaces and all live API data. It is not an offline messenger, full native shell, updater or deployable installer. Do not ship it to employees.


## Post-Neon review: signed updater research schema 2

See development/architecture/windows-hybrid-review-remediation-20261215.md for exact finding disposition and limitations.
The shared route inventory now lives at development/apps/web/desktop-ui-routes.json.
The candidate web server and Windows packer consume the same validated registry;
existing feature gates remain in the web server. This change is research-branch only. The signed store uses separate test manifest
and observation keys, challenge-bound short-lived server observations, a
pre-provisioned authority-signed historical floor, bounded transfers, exact signed aliases,
and content-addressed staging. Store paths are confined to a caller-supplied
application-owned boundary. The GUI still uses the isolated embedded bundle;
no live integration. This is not OS-protected anti-rollback or real authority
transport. To run in a new private directory from repository root:

```sh
out=$(mktemp -d)
node development/tests/windows-hybrid-update/make-fixture.mjs "$out/signed.json"
dotnet build development/tests/windows-hybrid-update/HybridUpdateChecks.csproj -c Release --artifacts-path "$out/checks" -p:NuGetAudit=false
dotnet "$out/checks/bin/HybridUpdateChecks/release/HybridUpdateChecks.dll" "$out/signed.json" "$out/store"
```

The fixture generator uses ephemeral private signing keys; only public keys and
synthetic signed records are written. See the Windows benchmark protocol for
requirements that remain unverified. No product-release change.
