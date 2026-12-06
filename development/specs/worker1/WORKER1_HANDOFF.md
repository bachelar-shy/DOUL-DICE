# Worker 1 - common settings and administration reconciliation

## Baseline and scope

- Independent worktree: dice-worker1; branch: feature/worker1-ui-reconcile.
- Parent: 13f912637be77c5c8c73ca57a21fe3e771dd679a (integration/web-beta).
- Previous A-H commit 862779c is already in the parent history.
- This is a bounded implementation handoff, not a release or full REA parity acceptance.
- No worker 2/3 worktree changes, main/integration merges, deployment, operating database changes, purchases, or desktop installer/update work.

## Implemented

- Admin shell: available organization and product destinations computed from existing capability rules; empty groups omitted; product areas grouped; active state, breadcrumb, collapse and responsive navigation.
- Feature search: authorized destinations only; keyboard traversal and selection, escape and focus restoration. Stale page requests cannot overwrite the new page's error state; loading state exposed.
- Member selection: visible row handling and batch cap; filtered-out selection clearing retained. Dedicated batch boundary case is still open.
- Common settings: separate common-settings-frame.js, continuous scroll-to-section synchronization, active tab and roving keyboard focus, Home/End/arrow movement. Existing Calendar/Mail control ownership retained.
- Settings host: section grouping, focus/close behavior, inert workspace, diagnostic request timeout and visible error state. Existing meeting settings entry connected; actual meeting service exercise remains open.
- Static asset registration for the new frame; no schema or new backend permission API.

## Evidence and tests

REA_RECONCILIATION.json preserves original references, acceptance criteria, candidate file anchors, prior differences, scoped changes, test references and remaining gates. Counts: 103 admin routes, 37 parent areas, 87 atomic obligations, 45 screen rows, 17 detail rows, 110 A-H contracts, 12 observed settings sections plus Lab label-only. They are overlapping inventories, not a completion percentage. Mapped candidate files are not equivalent to implementation certification.

- npm test: 149/149 passed.
- postgres-tasks-v1.mjs with DICE_PHASE2_HOST_FIXTURE=1 and DICE_CHROME_PATH: 38/38 integration groups passed. Real disposable PostgreSQL, authorized browser fixtures, common settings, admin KR/VI/EN navigation, scoped project manager, two-user task flow, HTTP authority, backup/restore integrity.
- New worker1-common-ui-browser.mjs is called by existing shared settings and native task browser suites.
- Original settings reference: 1788x653 viewport, 240px nav, 47px row pitch, 63px header. Candidate measured 240/47/63.
- Original admin Member AX row 236x40, candidate 235x40 at 1920x847. Candidate search 230x34 vs retained original AX 351x22; candidate department 220x228 vs original AX 239x240. AX elements and browser boxes are not necessarily identical measurement boundaries.
- Candidate screenshots visually inspected. Original full screenshots with the same role, language, theme and action states were not newly captured. No pixel/behavior equivalence claimed.
- Local synthetic evidence: .data/worker1-ui-evidence/ (two screenshots and two logs; hashes in ledger). Original evidence stays in canonical dice .data. No raw original captures or dependency links committed.

## Open gates and decisions

1. Admin: replay all route/atomic obligations using the original evidence, expand role/organization/member/invite/bulk/lifecycle policy scenarios, compare layout and states, and resolve paid feature applicability without purchase.
2. Settings: common frame currently mounted by existing phase2 host; independent mounting when both optional modules are unavailable remains open. Complete actual account/security, privacy, efficiency, notifications, shortcut, Tasks and diagnostics controls only where observed. Lab is a clipped label only, not an established control set. Calendar and Mail control details belong to worker 2.
3. Contacts: static review identified possible stale projected information in an already-open profile after permission change. Follow-up editing command was blocked by tool safety review, so no Contacts fix is included. Require fresh projection and browser revocation verification before acceptance.
4. Meetings: native settings entry wired; actual native meeting service/device/notification behavior not exercised in this run.
5. A-H: individual source states, empty/error/reconnect/revocation, full original visual/interaction comparison remain open. Real DOUL Auth/MFA, live provider approvals and 1,000-case AI benchmark, independent Level 1 document lifecycle are not certified. Shared AI and project contract remain intact. Project judgment is coordinated with worker 2.
6. Desktop installers and automatic updates remain deferred as instructed.
7. Lead independently reviews and integrates this branch against latest integration/web-beta, runs merged regression suite, and owns operational migration/deployment/release. No deployment is authorized by this handoff.

## Wave 2 - independent settings host and expanded regression

Parent: d13000a84a48f54c4de0bdd4f27acc5dcfcf83db. The integration/web-beta remote was still at 13f9126 at start. No changes to other workers, live DB, deployment, desktop packaging or paid services.

- Extracted common-settings-host.js: settings shell lifecycle, localized common controls and module loader registration. Calendar/Mail implementations are unchanged (the calendarSettings through autoShareSettings source block is byte-identical). Existing API, revision, preference and auth contracts retained. Common settings mount when native Tasks or Meetings are enabled even without Calendar/Mail; unavailable modules show an explicit unavailable state and generate no optional provider calls. Existing meeting settings are linked and tested.
- Admin search now recognizes retained original supported-route terminology and localized aliases, including accent-insensitive Vietnamese. It still returns only authorized existing routes. At 1920x847 the measured search input is 352x34 and department pane 240x240; previous 230x34 and 220x228. The reference AX field is 351x22: retained readable 34px input is intentional, not exact pixel parity. Member nav 235x40.
- Verified actual visible-row selection/clearing with filtering, navigation keyboard interaction, localized search and scoped project manager.
- REA_WAVE2.json overlays original inventory with actual case evidence, candidate source digests, scope decisions, screenshots/log digests and remaining obligations. Wave 1 historical source/evidence hashes are preserved.
- Isolated native Tasks/standalone host: 37/37 integration groups passed. Unit: 149/149. Admin waves 1-4: 34/34 groups passed; all four disposable containers removed. Meetings: 40/40 groups passed with verified native ARM64 LiveKit 1.13.11, independent browser contexts, fake media devices, actual local SFU; no external network/TURN, physical device, real screen picker or real Egress acceptance. Meeting general settings/reminder/device section verified through new common settings entry, and original home tile measured 147x114.
- Phase 2 full integration gate remains FAILED. Two candidate runs and a clean archived d13000a baseline reproduced the same line 9 timeout in phase2-calendar-reference-browser.mjs: after direct slot creation, the subsequent drag does not open the editor. The previous baseline had passed on its earlier run, so this is a reproducible current baseline failure, not proof of its root cause. Initial Calendar preference save and geometry passed. Later Mail and full shared-host tests were not reached; no full release acceptance is claimed. Worker 2 / lead must diagnose the Calendar interaction and rerun full integration. Do not bypass or weaken this test.
- New evidence directory: /Users/automation/DOUL/dice-worker1/.data/worker1-wave2. Original raw evidence and synthetic test captures remain local. The new report records evidence digests.
- Remaining P0: original action/state equivalence and individual source route replay, all detailed account/privacy/notifications/shortcut/Tasks setting semantics, Lab applicability, Contacts open-profile revocation (prior blocked edit), independent role/empty/error/original visual states. Existing SSO/AI/document gates and deferred desktop scope unchanged. Lead independently validates and merges.
