# DICE meetings pilot: M1–M7 handoff

Date: 2026-12-05 (Asia/Bangkok). Development only; live release remains v0.0.24. This is not a commercial-readiness or release declaration. Scope: browser-to-browser calls and meetings; exclude PSTN/SIP, native/mobile applications, M8 AI and M9/M10 release work.

## Implemented and verified

| Milestone | Pilot result | Remaining acceptance gate |
|---|---|---|
| M1 | Existing 45-contract research ledger and web-first meeting design | Authorized original Lark call/meeting interaction observation; full comparative UX acceptance |
| M2 | Native ARM64 LiveKit 1.13.11, isolated PostgreSQL and exact SDK pins; adaptive stream, dynacast, simulcast | Different physical devices/networks, NAT/TURN and sustained performance |
| M3 | Direct invitation, accept, decline, cancel, missed, end; actual 2-browser media | Real camera/mic/device interoperability and network disruption timings |
| M4 | Four independent browsers with media, synthetic screen capture decoded remotely; exclusive share lease and non-disruptive voluntary leave; 8/12 participant thumbnail load | 12 participants at normal production video quality, screen capture on actual devices |
| M5 | Room/epoch scoped admission, lobby, host/cohost, schedule, attendance observations, old-room token rejection, recording consent gating | Full adversarial/security matrix, actual recording provider lifecycle |
| M6 | Integrated call buttons, meeting list and modal, controls, gallery/speaker and minimize, device selector, notifications and KO/VI/EN strings; screenshot checked | Real-user usability, viewport/language/assistive-technology matrix |
| M7 | HEVC VideoToolbox and Opus local archive processing; verified local staging, checksum/decode, idempotent archive, simulated mount-loss retry; provider worker tested with a mock | Real Egress, NAS write access, authorized archive retrieval/playback, retention policy and complete recording workflow |

## Evidence

Private pilot directory identified by root `.data/meeting-pilot-current` (this run: `[private evidence directory]`). Do not commit its contents. `integration-full-r4.json`: 15 passed scenarios. `recording-local-r2.json`: 7 passed scenarios. `regression-unit.log`: 28 passed. `regression-browser-smoke-r2.log`: passed desktop/mobile viewport messaging and offline retry. Initial browser smoke invocation lacked DICE_PLAYWRIGHT_PATH; corrected without changing the existing test. Earlier UI integration failures were corrected; full r4 passed. Screenshot `integration-full-r4-group-share.png` visually checked: shared tile and call controls visible. All identities, media and meetings in tests are synthetic.

8/12 actual SFU participants published 160x90 / 8 fps thumbnail streams; each synthetic subscriber decoded one remote thumbnail. One momentary LiveKit process sample per count: 20.5% / 138 MiB (8) and 24.9% / 149 MiB (12); CPU percentages use a single logical core scale, not aggregate CPU or sustained capacity. This is not 12-person full-HD/all-stream stress or real office network performance.

30-second 720p H.264 synthetic source 11,371,097 bytes; general HEVC 2,861,438 bytes, Opus 187,637 bytes, detail HEVC 7,075,927 bytes. Extrapolated 30-min sizes 682, 172, 11, 425 MB respectively. These are synthetic input measurements, not production guarantees. Archive source retained. Real Egress not run.

## Operational blockers and decisions

- NAS `/Volumes/DOUL-Development/work` was mounted with free space, but actual output writes returned EIO, including an independent small write/fsync/read probe. `recording-report.json` records the failed real-mount attempt. No unmount, repair, remount, or existing NAS-data change. Encode locally, verify, stage and atomically publish to a healthy mounted target; failed transfers retain verified local data and retry. Actual NAS transfer remains blocked; simulated failure/recovery succeeded on isolated local directories.
- Existing Docker VM has two CPUs and about 2.83 GiB RAM, below LiveKit Egress baseline recommendation (4 CPUs/4 GB; separate worker and Redis required). Do not resize/restart shared Docker or operate real Egress without an authorized operational plan. Recording remains feature-gated if no provider/archive configuration. Official reference: https://docs.livekit.io/home/self-hosting/egress/
- Do not expose test listeners or change operating identity/database. Native test SFU was loopback-only, `auto_create: false`; room retirement and scoped, short-lived tokens are necessary. Removal reconciliation has bounded asynchronous gaps; external/provider failure and race coverage remain incomplete. Existing media room safety policy must be maintained in deployment.
- Archive formats selected for measured M4 efficiency, not original-client compatibility. Real browser HEVC playback and authenticated archive access remain unverified. Original recordings are not automatically deleted. Production retention/access policy is required.
- Do not claim M7 accepted or complete before real provider, safe storage and end-to-end archive access are verified. M1–M6 also have the acceptance gates above. Do not proceed to M8 automatically.

## Source and reproducibility

Main source: `services/meeting-media.mjs`, `services/postgres-meetings.mjs`, `services/meeting-recording-worker.mjs`, `services/recording-archive.mjs`, `infra/postgres/meetings-schema-v1.sql`, `apps/web/v018/meeting-ui.js`, `apps/web/v018/meeting.css`, optional integration in `services/server.mjs` and web core/shell/updates/i18n. Dependencies: livekit-client 2.26.2, livekit-server-sdk 2.20.1. Native LiveKit binary provenance in pilot directory. Apply additive schema to isolated test DB only, as integration harness does. Feature disabled by default. Preexisting initial-admin files remain unrelated and must be preserved.

From repository root, read `out=$(cat .data/meeting-pilot-current)`; then in `development/`, run `DICE_LIVEKIT_BIN="$out/livekit-server" node tests/meetings-integration-v025.mjs "$out/integration-next.json"`, `node tests/meeting-recording-pilot.mjs "$out" "$out" "$out/recording-local-next.json" --local-fixture`, `node --test --test-concurrency=2 tests/*.test.mjs`, and `DICE_PLAYWRIGHT_PATH="$PWD/node_modules/playwright" DICE_CHROME_PATH='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' node tests/browser-smoke.mjs`. Use only synthetic accounts and test harness, no production configuration. Use a healthy separate target and explicitly authorized test directory for any real storage test. No current development changes committed or pushed. Existing live `/health` verified version 0.0.24 with database=true; no test LiveKit or meeting QA containers left running.
