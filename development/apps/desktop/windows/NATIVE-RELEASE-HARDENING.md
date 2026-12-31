# Windows Native Installer & Updater Release Hardening Notes (`E-01`, `E-05`, `E-06`)

Scope: Native Windows WinForms shell, NSIS installer, and offline portable `.NET` / Node checks on branch `feature/windows-native-release-hardening-20261215` (baseline `e184f2a`). No server/web/infra modifications, no production activation, no Authenticode signing, and no waiver of Windows release gates (`REL-01`–`REL-04`).

---

## 1. `E-01` — Catalog-Key Namespaced Update Cache & Recovery Strategy

### Implementation (`ReleaseCatalog.cs`, `ReleaseUpdater.cs`)
- `ReleaseCatalog.ParseEd25519Spki(string key)` validates that the embedded `DiceCatalogKey` is a canonical 44-byte Ed25519 SubjectPublicKeyInfo (SPKI) DER key (`30 2a 30 05 06 03 2b 65 70 03 21 00` + 32-byte key, canonical base64 without leading/trailing whitespace).
- `ReleaseCatalog.CatalogKeyDigest(string key)` computes the lowercase 64-hex SHA-256 digest of the canonical 44-byte SPKI DER bytes.
- `ReleaseCacheStore` namespaces **both** cached catalog and staged installer paths under `%LOCALAPPDATA%\DOUL\DICE\Updates\`:
  - Catalog: `catalog-<spki-sha256>.json` (atomic temp: `catalog-<spki-sha256>.json.tmp`)
  - Package: `package-<spki-sha256>.exe` (staging part: `package-<spki-sha256>.exe.part`)
- **Fail-closed same-key invariant:** When `catalog-<spki-sha256>.json` exists for the active embedded key, `ReleaseCacheStore.LoadCachedCatalogAsync()` parses and verifies its Ed25519 signature and restores `seen = cached.Stamp`. If the file is corrupted, truncated, or fails signature verification under the same key, `LoadCachedCatalogAsync()` **throws and leaves the file untouched** — it never silently deletes or ignores corrupt same-key state and never resets the authenticated sequence high-water mark.

### Pre-Release Legacy Migration Constraints
- **No prior approved pinned production installer is established.** All prior Windows lifecycle builds were unsigned research fixtures with native updates disabled (`DICE_CATALOG_KEY_SPKI` and `DICE_PUBLISHER_SHA256` empty).
- If any pre-release QA host ever ran a pinned prototype that wrote unnamespaced `Updates\catalog.json` or `Updates\package.exe`, this build intentionally **does not read, migrate, or delete** those legacy unnamespaced filenames; it begins cleanly in the new key-namespaced files (`catalog-<spki-sha256>.json`, `package-<spki-sha256>.exe`) enforced by the installer's compiled-in `DiceMinReleaseSequence` floor and `installed` version check.

### Trusted New-Key / Bootstrap Recovery Strategy
- **Planned key rotation (or recovery from unrecoverable same-key local cache corruption):**
  1. Generate a new Ed25519 catalog keypair `K2` and advance `DiceMinReleaseSequence` to a strictly higher approved floor (`floor_K2`) alongside a higher installer version.
  2. Build, Authenticode-sign (with the approved publisher certificate), and distribute an approved bootstrap installer embedding `DiceCatalogKey = K2` and `DiceMinReleaseSequence = floor_K2`.
  3. Installing the bootstrap preserves `%LOCALAPPDATA%\DOUL\DICE\`. On launch, `ReleaseUpdater` computes `CatalogKeyDigest(K2)`, starts cleanly in `catalog-<digest(K2)>.json` / `package-<digest(K2)>.exe` without colliding with or deleting `K1`'s state, and enforces `floor_K2` + `installed` version monotonicity immediately.

---

## 2. `E-05` — Early Binary File-Version Downgrade Refusal (`installer.nsi`)

- In `Section "DICE"`, immediately **after** interrupted-swap recovery (`Rename "$Previous" "$INSTDIR"`) and **before** staging/extraction (`RMDir /r "$Stage"` / `File /r "${PUBLISH_DIR}/*"`), `installer.nsi` reads the PE `VS_FIXEDFILEINFO` directly from `$INSTDIR\Dice.exe` using NSIS's built-in `GetDLLVersion` and compares `Major.Minor.Build` against `${DICE_VERSION}` via `${VersionCompare}` (`WordFunc.nsh`).
- If the installed `Dice.exe` binary is strictly newer (`$5 == 1`), setup fails closed (`failed`, exit code `1`) **without extracting the 474-file payload**.
- **Never relies on registry alone:** Even if `HKCU\...\Uninstall\DOUL-DICE\DisplayVersion` is missing, stale, or tampered with, the binary `GetDLLVersion` check enforces downgrade refusal.
- **Preserved safeguards:** Exclusive `$INSTDIR.lock` (`AcquireInstallLock`), reparse-point checks (`CheckInstallDirectories`), interrupted-swap recovery (`$Previous` -> `$INSTDIR`), final staged `ExecWait '"$Stage\Dice.exe" --verify-install "${DICE_VERSION}" "$INSTDIR\Dice.exe"'` (which re-checks x64 runtime, `WebView2Loader.dll`, version, and running instances), atomic swap with `$Previous` rollback, and exact `UNINSTALL_LIST` are all retained unchanged.

---

## 3. `E-06` — `SafeFileHandle` Lifetime & Native Cleanup (`WindowsPublisher.cs`)

- `WindowsPublisher.IsTrusted(FileStream file, byte[] publisher, Version version)` now validates `publisher.Length == 32`, acquires `file.SafeFileHandle` inside `try`, rejects invalid/closed handles, and calls `handle.DangerousAddRef(ref handleAdded)` before passing `handle.DangerousGetHandle()` to `WinVerifyTrust`.
- Cleanup in `finally` executes in strict reverse dependency order:
  1. `WinVerifyTrust(..., StateAction = Close, ...)` (only when `Verify` completed, while `TrustFile` and the handle reference are still valid).
  2. `Marshal.DestroyStructure<TrustFile>(infoPtr)` (only if marshaled).
  3. `Marshal.FreeHGlobal(infoPtr)` (only if allocated).
  4. `handle.DangerousRelease()` (only if `handleAdded` is `true`).
- Disposed `FileStream` inputs are caught cleanly (`ObjectDisposedException`) and return `false`.
