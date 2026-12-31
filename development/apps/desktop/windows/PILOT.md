# DICE Windows x64 private installer pilot

Source base `c6a63a9484f7a89d3be88303b1ff9435de891e5d`, DICE 0.9.10. The NSIS installer is per user and the WinForms app is self-contained for AMD64. Windows must already have a supported Evergreen WebView2 Runtime with Ed25519 WebCrypto support for native updates. The current Windows service origin must have a certificate chain accepted by Windows and WebView2. Configure the approved DNS HTTPS origin at build time.

## Operator settings

| Setting | Value |
|---|---|
| `DICE_SERVER_URL` | Approved existing HTTPS origin, with no path, credentials, or literal IP |
| `DICE_DESKTOP_VERSION` | Three-part Windows file version, defaulting to `development/package.json` |
| `DICE_CATALOG_KEY_SPKI` | Base64 DER Ed25519 public SPKI for the desktop catalog |
| `DICE_PUBLISHER_SHA256` | Hex SHA-256 of the approved Authenticode leaf signing certificate |
| `DICE_MIN_RELEASE_SEQUENCE` | Bootstrap's minimum accepted sequence, defaulting to 1 |
| `DOTNET` | Optional path to the .NET 8 SDK executable |

Run `bash development/apps/desktop/windows/build.sh <private-output-directory>` with those settings. Both public pins are required for the updater. A build with neither runs as an installed web shell with native updates disabled. Fixture builds use a reserved DNS name, generated catalog keys, and a synthetic certificate digest. Signed Windows pilot packages require a separately approved, already-trusted publisher. The final Authenticode-signed installer bytes are the bytes to hash and list in the signed catalog. Keep the catalog key stable within a pilot; rotating either embedded trust pin requires an approved bootstrap or a planned transition signed under the current policy.

The existing authenticated `/api/desktop/release` and `/api/desktop/artifact` routes stay in place. The updater builds its requests locally for `windows-x64`. It checks the signed format-1 catalog containing both artifacts and derives the package identity from the signed Windows entry. A release must advance both catalog sequence and version, except that an identical accepted catalog may be retried while valid. An expired or superseded package loses eligibility. Repair an issued release by building a higher version and sequence.

## App behavior

- Startup loads the current web assets. While open, DICE checks the server build after two minutes of inactivity in the signed-in Messenger view, with at least five minutes between version requests. It compares the page's startup `/api/info` version with a fresh version from the configured HTTPS pilot and confirms the same signed-in account through `/api/me/profile` before reloading the current tab. Automatic refresh requires the deployment to advance the reported stable version. The check defers for drafts and draft synchronization, uploads, meetings, dialogs, other DICE windows, or an unfamiliar work state. The shell records one automatic attempt per newer build for the life of the tab, including across reloads that land on the older build. **DICE → Reload** remains available. DICE serves its app HTML and scripts with `Cache-Control: no-store`.
- Sign in through the normal DICE screen. The Windows WebView profile keeps the existing web session across launches and updates. The browser retains only the existing session bearer in same-origin profile storage. The normal web startup reauthorizes it and normal logout or session rejection clears it. Server expiry and revocation still apply. Authenticated update requests use that same session inside WebView2 and pass response bytes to the native updater.
- A signed-in shell checks on launch and about hourly after a successful check. It streams the package into a bounded local staging file. Ed25519 verification runs in a separate private WebView2 profile that serves a local blank document and blocks network resources. Before setup is eligible the native updater checks signed size and SHA-256, checks Authenticode with Windows chain and revocation policy, pins the verified leaf certificate, and matches the installer file version. It holds the verified file open against writes and replacement through launch.
- Exit DICE normally after finishing work. The native installer launches silently only after the main window has passed its work checks, allowed page navigation away, and finished the application message loop. It does not relaunch DICE. The check defers while other DICE windows or known unsaved work remain open. Windows shutdown, forced exit, and crashes do not start installation.
- Setup stages the replacement next to the installed app, runs the staged app's headless version/loader and running-instance checks, then swaps application directories under a per-user lock. Failed promotion restores the prior app when the file system permits it. A subsequent setup invocation can restore the retained app if an interruption left the active directory missing. A successful upgrade keeps the preceding binaries in `DICE.previous`. The separate WebView profile, existing shortcut target, and sign-in preference stay in place. This rollback handles staging and swap failures. A release defect discovered after successful installation requires an approved corrective higher-version package.

## Read-only DOUL Task comparison

The source is the operator's `DOUL-Task/UPDATE_SERVER.md` release note. It documents startup and hourly checks, background downloads, tray consent, busy-window and draft refusal, a staged swap retaining the old binaries, and an external profile. DICE uses the existing authenticated format-1 Ed25519 catalog, the user's clean Exit as the install trigger, and adds a Windows Authenticode publisher check. The DOUL Task note records Mac cross-builds with Windows lifecycle tests pending. This pilot has its own Windows verification gate.

## Windows acceptance still required

1. On a disposable AMD64 Windows pilot machine, run the authorized fixture bootstrap as a standard user with an already-present Evergreen Runtime. Verify the installed version and path, shortcut, optional launch at sign-in, single-instance lock and uninstall entry. Exercise the trust failure on an invalid HTTPS test origin and verify normal platform rejection.
2. At an isolated valid HTTPS fixture with a test account, verify first login, manual reload, close/reopen and reboot continuity. Advance the served stable version during a draft, upload, meeting, or open secondary window and verify the page stays in place through the busy period and reloads once after it becomes idle. Exercise an unchanged or lower version, a rejected session check, and a reload that still lands on the older build. Verify explicit logout, logout-all, expiry, and revocation through the normal sign-in flow.
3. Serve a fixture catalog and packages. Positive Windows Authenticode acceptance and rejection of the unsigned fixture still need verification on Windows. Also cover an unexpected publisher, bad chain, matching-hash wrong file version, expired or replayed catalogs, and short or tampered packages. Verify redirects and an interrupted transfer fail safely, the cache survives restart, and a package expiring while staged does not run.
4. During a staged update verify no install while working, during a secondary window, on shutdown or after force-kill. Exit normally, inspect the version and previous directory, reopen, and confirm profile, session and preferences survive. Interrupt the installer before promotion and exercise a blocked swap and recovery from a missing active directory. Test upgrade from the earlier non-updating installer with the old app open and then closed. Verify uninstall does not remove the separate browser profile.

## Automated evidence

Portable tests use Node's existing server signing code to produce fixture catalogs. They exercise the WebView script logic through a synthetic document and Node WebCrypto. The .NET harness runs the production parser, replay rules, and package hash/size checks on macOS. The NSIS cross-build checks the x64 PE payload, WebView2 loader, and generated uninstall inventory.

The follow-on focused Node run passed 10 tests, including newer, unchanged and older builds, busy-to-idle behavior, rejected metadata and authorization, and reload loop prevention. The portable .NET harness passed 22 native release checks. The earlier full Node suite reported 438 passes and 23 failures. All 23 fail on the same localhost bind restriction at both the exact base and the first installer candidate.

```bash
node --test development/tests/{desktop-release,windows-desktop-release}.test.mjs
checks_dir=$(mktemp -d)
dotnet build development/tests/windows-release-client/WindowsReleaseChecks.csproj -c Release --artifacts-path "$checks_dir"
node development/tests/windows-release-client/fixture.mjs --native |
  dotnet "$checks_dir/bin/WindowsReleaseChecks/release/WindowsReleaseChecks.dll"
```

Platform references [WebView2 native-to-web scripting](https://learn.microsoft.com/en-us/microsoft-edge/webview2/howto/js), [WebView2 navigation events](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/navigation-events), [WebCrypto verification](https://developer.mozilla.org/en-US/docs/Web/API/SubtleCrypto/verify), and [Windows Authenticode trust policy](https://learn.microsoft.com/en-us/windows/win32/api/wintrust/ns-wintrust-wintrust_data).
