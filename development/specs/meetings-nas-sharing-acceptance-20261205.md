# DICE NAS and sharing parallel development - 2026-12-05

Release v0.0.25 / nas-sharing-r1 active. 85 integration/unit/database tests passed; browser smoke passed; 22 original table digests and 46 web assets verified. No schema change.
AX NAS direct archive tested with synthetic recordings; 30-minute audio archive 11,522,759 bytes, verified readback; accelerated offline encode, not realtime capture. Egress remains disabled.
Presenter-only board and pause/resume tested; no multiuser annotation parity.
Local synthetic ASR/translation and source-linked minutes draft; classification and translation still require human review. No production audio collected.
Original Lark home and Join entry observed; original live-meeting matched tests remain open.

{'partial': 30, 'scoped_pass': 11, 'missing': 3, 'disabled': 1}

| Contract | Candidate | Remaining gate |
|---|---|---|
| MTG-A01 | partial | Chat entry and video menu exercised; contact-profile and voice entry roundtrip remain. |
| MTG-A02 | scoped_pass | Synthetic incoming card/accept and terminal states; original incoming/cancel not observed. |
| MTG-A03 | partial | Mic/camera toggles tested; voice-to-video transition and original defaults unverified. |
| MTG-A04 | scoped_pass | End and old-token rejection verified in fixture. |
| MTG-A05 | partial | Host-only conversion preserves meeting id, generation, two existing media participants; new participant invited, not yet tested joining expanded call. No private messages copied. |
| MTG-B01 | partial | Authenticated Lark home and actual tile geometry observed. Candidate room-scoped create flow differs; no full original create roundtrip. |
| MTG-B02 | partial | Live chat banner, not persistent original-style meeting event cards. |
| MTG-B03 | partial | Same-origin authenticated UUID link resolves after login, no automatic join; numeric ID and guest join not implemented. |
| MTG-B04 | partial | Host schedule edit with optimistic conflict, selected members and start tested; calendar/reminders and original schedule flow open. |
| MTG-B05 | partial | Host invite existing room members and selected initial invitees tested; original invite role and live expanded third join open. |
| MTG-C01 | scoped_pass | Explicit local camera/mic test and cancellation track release; original matched flow and physical devices open. |
| MTG-C02 | scoped_pass | Four candidate layouts tested; original live transitions not observed. |
| MTG-C03 | partial | Pin and self-hide tested; hide-muted added, separate edge cases and original match open. |
| MTG-C04 | scoped_pass | Web mini-panel and chat layout checked; separate native window semantics excluded. |
| MTG-C05 | partial | Actual participant keyboard reorder and width adjustment tested; drag, host layout synchronization and original behavior open. |
| MTG-D01 | scoped_pass | Real SFU synthetic screen track; actual OS share picker not exercised. |
| MTG-D02 | scoped_pass | Host policy and exclusive share contention verified. |
| MTG-D03 | partial | Pause/resume uses muted published screen and retains exclusive lease; verified remote paused status and resume. Capture remains local while paused. Source switch and exact original behavior remain. |
| MTG-D04 | partial | Actual SFU bidirectional escaped chat and reaction tested; no persistence, no host chat policy, full original behavior open. |
| MTG-D05 | partial | Presenter canvas pen/eraser/clear shared as actual screen media, tested drawing and remote decode; no participant joint editing, annotations on external screen, undo/pages or original runtime parity. |
| MTG-E01 | partial | Decline during active meeting preserves four participants; background/OS and multiple-device original behavior open. |
| MTG-E02 | partial | Authenticated original search and Organizer visible. Candidate recent authorized title/organizer filter tested; source filter results and participant/date/full history remain. |
| MTG-E03 | partial | Host/member visibility and observation-based duration tested; exact timing and original comparison open. |
| MTG-E04 | partial | Scheduled list; reminder/notification cadence unverified. |
| MTG-E05 | partial | Scoped history search and attendance API verified; CSV UI implemented, download and original match open. |
| MTG-F01 | scoped_pass | Synthetic devices publish real SFU tracks; physical device matrix remains. |
| MTG-F02 | partial | Local camera/mic tests, device controls and speaker test UI; physical output and full original settings contents unverified. |
| MTG-F03 | partial | Account-scoped local device preference implementation; persistence roundtrip and original defaults unverified. |
| MTG-F04 | partial | AEC/noise suppression/AGC configured; quality and volume control unverified. |
| MTG-F05 | missing | Virtual background/effects absent. |
| MTG-G01 | scoped_pass | Authorized room membership, pre-accept denial, ended-room rejoin rejection. |
| MTG-G02 | partial | Host/role permission tests; all transfer/cohost paths not exercised. |
| MTG-G03 | scoped_pass | Synthetic lobby admit/deny and access control; original exact dialog open. |
| MTG-G04 | partial | Removal/end tested; mute-all/speaking permission and full original workflow remain. |
| MTG-G05 | missing | External/anonymous participation excluded from internal scope. |
| MTG-H01 | disabled | AX direct SMB archive 6 tests pass, actual 1800-second synthetic audio archived and verified, authorized file retrieval and Opus browser metadata verified. Real Egress disabled because existing Docker VM below recommended resources; no real capture lifecycle or retention policy. |
| MTG-H02 | partial | Three-language local ASR and VTT generated for 3 distinct synthetic speaker fixtures; no live captions/diarization. |
| MTG-H03 | partial | Offline per-segment KR/VI/EN translation proposals with numeric/weekday evidence validation. Cross-segment model hallucination and missing weekday rejected; per-segment retry produced draft. No live translations or semantic accuracy acceptance. |
| MTG-H04 | partial | Offline source-linked decisions/actions draft produced for 3 utterances; unresolved issue classified as discussion, needs quality correction. Fixture labels not diarization; no production AI integration. |
| MTG-H05 | missing | Authorized recording download/preview implemented and tested, but AI minutes persistence/share/export ACL remain unimplemented. |
| MTG-I01 | partial | Authenticated link verified, original public form six non-submitting input states inspected; public/guest flow deliberately not exposed. |
| MTG-I02 | scoped_pass | Forced SFU disconnect/rejoin preserves generation and obtains new participant SID without silently enabling media; WAN and matched original recovery open. |
| MTG-I03 | partial | Local device tests and online/SDK connection indicator; bandwidth, latency and physical diagnosis open. |
| MTG-I04 | partial | Low-resolution load tests, not impaired-network quality adaptation. |
| MTG-I05 | partial | Foreground web receiving; background/push/closed-browser platform parity unverified. |

Evidence: [private evidence directory]/next-equivalence-ledger.json
Rollback: [private evidence directory]/runtime-before
No commit/push. Synthetic NAS artifacts remain in separately named QA directories.
