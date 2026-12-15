# Windows installer lifecycle — actual unsigned fixture

Source eb2a158 (Neon NSIS UTF-8 locale fix on 0a7e697). Windows 11 Pro
x64, non-elevated token, Home MCP authorized test host. Initial inspection
confirmed no DICE app, stage, previous, lock, profile, registration, shortcut,
or running DICE. No system settings or production services were changed.

## Artifacts

Reserved https://dice.invalid origin, native updater disabled, no publisher
signature, not staff distribution. Actual NSIS files and verified SHA-256:

- 0.9.10, 49,752,157 bytes:
  aff7e947df92550e7e4f368549d90d85e2c6370e68de04b57f2a5cdb28c67610
- 0.9.11, 49,750,973 bytes:
  49a214a66900e3f1ca6670ab125bf80ac3bbda4a9a7bb840825b8f313479b0ea

Version 0.9.11 is a synthetic upgrade fixture, not a released version.
Built with pinned local cached packages and C locale; UTF-8 packaging fix
works without compression change. No installation of production software.

## Results

Seven verified JSON records under .packaging-research/windows-lifecycle-evidence/
(Windows original hashes independently matched after strict-host-key SSH copy).

| Check | Actual result |
|---|---|
| Clean standard-user install | Exit 0; 475 files including uninstaller, correct version and shortcut; actual Dice.exe headless verification exit 0 |
| Exclusive install lock | Exit 2; original version and hash intact, no stage or previous |
| Upgrade 0.9.10 to 0.9.11 | Final file/registry version, changed active DLL, exact previous DLL, stable shortcut and sentinel hash verified; process exited, original exit code unavailable |
| Downgrade | Exit 1, active 0.9.11 and prior backup unchanged |
| Interrupted-swap recovery | Simulated on-disk interruption by moving the known QA active directory to previous; actual installer restored exact 0.9.11 and refused lower version (exit 1) |
| Uninstall | Exit 0, app/stage/previous, registration and shortcut removed; profile sentinel hash preserved |
| QA cleanup | Only test-created profile marker, empty profile dirs and lock removed; no DICE app/registration/profile or process left |

The first upgrade test harness used a reserved PowerShell parameter name;
no setup started. Corrected the harness and repeated. The successful
upgrade exceeded the harness 90-second wait; monitored continuing
extraction (305, 394, 473 files) then confirmed completed state. Original
exit code cannot be recovered and no exact duration is claimed.
Downgrade/recovery used longer bounded waits. No Defender or security
settings changed. A complete extraction before downgrade rejection is
a potential installer performance improvement, not a proven security bug.

Profile preservation was checked using a synthetic sentinel, not real
login/cookies. Recovery reproduced the relevant directory state, not an
actual power failure, forced mid-swap termination, or every rollback branch.
Startup registration was absent before and after, not positive boot testing.
The actual signed updater, trusted publisher, HTTPS/WSS, OS integration,
multi-DPI/IME, session revoke/soak, changed-build/API compatibility,
production static release promotion/retention, and formal release approval
remain open. Existing production /api/info stayed version 0.9.10 with no
ui_generation. No release gate waived. No main merge/push/deployment.
