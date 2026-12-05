# DICE v0.0.24 release and continuation handoff — 2026-12-05

## Status
Active operating version: v0.0.24, PostgreSQL password-only pilot. The existing service origin, volume and protected identity store were retained. Site-specific addresses, paths, account details, deployment evidence and backup locations are recorded in protected local storage, not this source repository.

## Deployment and incident
1. Verified the 20-file candidate manifest against development and the original operating source. Earlier integrated API (27), browser (40), PostgreSQL (10 suites), attachment integrity (5), backup restore (5) and isolated preflight restore all passed in prior work.
2. First coordinated backup succeeded. Original cutover script failed at immediate launchctl bootstrap (exit 5). Its rollback restored the old application files, but immediate agent bootstrap also failed. Re-registered the original agent after a delay; v0.0.23 health and all 15 checked tables matched the pre-cutover data.
3. Added retry-cutover.sh with registration settle check, bounded bootstrap retries, and verified rollback. Second coordinated backup succeeded; v0.0.24 service registration and HTTPS health passed. Three identity and twelve domain tables had identical hashes and row counts before and after. 44 served assets matched runtime source; anonymous room requests returned 401. 20 changed active files and preserved old files matched manifest hashes.
4. Current macOS native binary --self-test passed over HTTPS on the new server: login page, PostgreSQL health, anonymous denial, secure context. This is not authenticated native or physical-device acceptance.

## Release artifacts
DICE-v0.0.24-connected-macos-arm64.zip
DICE-v0.0.24-win-x64-Setup.exe
SHA256SUMS

Artifacts were copied from the prior final build and verified byte-for-byte. macOS archive integrity and ad-hoc code signature verified, no Apple notarization. Windows x64 payload/build and NSIS packaging verified; real Windows installation, launch, authenticated use, and publisher signature remain unverified. Files are stored in the private local release directory, not yet distributed through a download or update server.

## Next work, not yet completed
- Real macOS and Windows installation/login, notification and physical input tests; signing/notarization.
- Installer distribution and signed auto-update with rollback. Current app supports server version check, not verified auto-install.
- Remaining identity administration (creation/password reset/enabling), device authentication/SSO, independent object storage, external backup and retention.
- Multi-device/host and long-outage/load tests, original Lark visual/interaction acceptance.
- Git: main has no commits and no remote. CI configuration exists but GitHub synchronization and actual CI execution remain pending. Do not commit secrets, private site configuration, backups, build artifacts, or evidence.
- Keep working in development/; any subsequent deployment requires a new candidate and verified backup/rollback. Do not run the original or retry cutover scripts again on the current live release.
