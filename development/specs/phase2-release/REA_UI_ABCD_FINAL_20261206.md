# DICE integrated UI/UX — A–D verification, 2026-12-06
## Actual changes
- A: project Overview forecast timeline with phase/milestone bars, Today/range navigation, recorded status cards; Budget phase index focus/selection. Existing authorization and monetary semantics preserved.
- B: Calendar editor expand/restore and retained form. Mail separate authenticated browser compose window; verified synthetic sender; saved draft persists and appears in parent. No external delivery enabled. Saved draft popout implemented; fresh regression specifically covers new draft.
- C: Tasks Board/List, grouped authorized records and selection persistence. Messenger, Contacts, Meetings list, Admin regression rerun.
- D: current candidate subchecks annotated for 104 distinct required states, source geometry compared at 3 widths using previous live/archived evidence. Not a fresh matched original replay.

## Results
193 unit tests; 50 grouped Project execution; 57 Calendar PASS lines; 49 Mail PASS lines; 44 grouped integrated host; independent Messenger, Contacts, Meetings list, Admin waves 3–4 passed. Host initial selector ambiguity and missing synthetic sender corrected; final host exit 0, disposable PostgreSQL restore/digests verified. Meetings media disabled in this round.
Source strict gate unchanged: 0 of 218 verified, 2 entitlement-blocked components, 114 evidence hashes checked, HOLD.
Geometry: Calendar sidebar x=180,width=276 and mode 56x23 at all 3 widths; mode x differences +12,+12,-10 and narrow sidebar height +11. Mail folder/list/reader widths all match at 1788/1400/1000; vertical offset remains (reader y58 vs source y6). Shared Mail card widths 607/607/497/300/259 vs reference 607/607/500/300/259.
Evidence: .data/rea-abcd-final-20261206/comparison-ledger-updated.json, geometry-comparison.json, strict-gate.json, host-retest.log, retest-captures/ and independent logs.
## Remaining
Not certified for release. Exact same-scenario original/candidate replay and authority-blocked states unresolved. Overview differs from original full financial/card layout. Budget canonical phase reorder/removal; staffing and Task drag/drop; multiple Activity records and standalone Overhead; Calendar independent creation window; complete organizational utilization; remaining toolbar and geometry differences. Original live call/recording replay not performed. Prior additive DB migrations not applied to production. No production deploy or commit/push performed.
