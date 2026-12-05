# DICE meeting UI/UX equivalence audit — 2026-12-05

**Full equivalence remains OPEN (0/45 accepted).** Candidate: 18 isolated integration cases passed. Candidate contract classifications are not parity percentages.

## Evidence boundaries

- Actual authenticated Lark in-meeting/incoming-call trials not executed; no source staff calls or meeting creation.
- Original Join/Settings entry pressed, resulting dialogs unverified; later native focus safety gate blocked retries.
- Allowlisted original AX supplemental observations, not REA controlled replay. Prior REA imports establish record authentication, not parity.
- Candidate tests use same-Mac synthetic devices/identities; no independent physical network or real OS picker.
- History limited to authorized recent list (100 API rows), no participant/date/global history filtering.
- Room-scoped invitations and UUIDs are independent DICE policies.
- Original authenticated home: 1788 x 653; Join tile 147 x 114. Candidate exact same measured tile. Actual original history-search entry and Organizer control observed; candidate title/organizer and Escape tested. First test failed Escape, corrected and retested.
- Five prior REA bundles imported, eight records validated. Formal original/candidate obligation bindings and full reconstruction coverage not established. Private evidence ledger and file hashes retained on host.

## Candidate status

| Status | Contracts |
|---|---:|
| scoped_pass | 9 |
| partial | 25 |
| missing | 10 |
| disabled | 1 |

Scoped pass means the named candidate scenario passed within its bounds, never full Lark equivalence.

## Per-contract review

| ID | Priority | Contract | Candidate | Original evidence | Remaining gate |
|---|---|---|---|---|---|
| MTG-A01 | P0 | 발신 진입 | partial | official_reference_only | Chat entry and video menu exercised; contact-profile and voice entry roundtrip remain. |
| MTG-A02 | P0 | 수신·응답 | scoped_pass | official_reference_only | Synthetic incoming card/accept and terminal states; original incoming/cancel not observed. |
| MTG-A03 | P0 | 음성·영상 전환 | partial | official_reference_only | Mic/camera toggles tested; voice-to-video transition and original defaults unverified. |
| MTG-A04 | P0 | 통화 종료 | scoped_pass | official_reference_only | End and old-token rejection verified in fixture. |
| MTG-A05 | P1 | 1:1에서 그룹으로 | missing | official_reference_only | Adding people to 1:1 and converting to group not implemented. |
| MTG-B01 | P0 | 즉시 회의 | partial | authenticated_home | Authenticated Lark home and actual tile geometry observed. Candidate room-scoped create flow differs; no full original create roundtrip. |
| MTG-B02 | P0 | 채팅방 회의 카드 | partial | official_reference_only | Live chat banner, not persistent original-style meeting event cards. |
| MTG-B03 | P0 | ID·링크 참여 | partial | authenticated_entry | Original Join AXPress succeeded; dialog content not captured. Candidate UUID and authorized detail flow; numeric ID/link parity unverified. |
| MTG-B04 | P1 | 회의 예약 | partial | authenticated_entry | Original Schedule tile observed; candidate title/time/lobby and host start; edit/independent participant selection absent. |
| MTG-B05 | P1 | 시작 권한·초대 | partial | official_reference_only | Host-only scheduled start tested; in-meeting invitation remains. |
| MTG-C01 | P0 | 참가 전 미리보기 | partial | official_reference_only | Private default off and device fields; pre-join camera preview not established. |
| MTG-C02 | P0 | 갤러리·발표자 | scoped_pass | official_reference_only | Four candidate layouts tested; original live transitions not observed. |
| MTG-C03 | P1 | 참가자 고정·숨김 | partial | official_reference_only | Pin/unpin and self-hide; hide-muted/non-video and all original entry routes missing. |
| MTG-C04 | P1 | 소형창·채팅 복귀 | scoped_pass | official_reference_only | Web mini-panel and chat layout checked; separate native window semantics excluded. |
| MTG-C05 | P1 | 공유 화면 배치·순서 | partial | official_reference_only | Side-by-side share; drag ratio and participant reorder missing. |
| MTG-D01 | P0 | 화면 공유 시작/종료 | scoped_pass | official_reference_only | Real SFU synthetic screen track; actual OS share picker not exercised. |
| MTG-D02 | P0 | 공유 권한·경합 | scoped_pass | official_reference_only | Host policy and exclusive share contention verified. |
| MTG-D03 | P1 | 공유 중 제어 | partial | official_reference_only | Share start/stop; pause/switch/presenter controls incomplete. |
| MTG-D04 | P1 | 회의 채팅·반응 | missing | official_reference_only | Meeting chat and meeting-specific reactions absent. |
| MTG-D05 | P2 | 주석·화이트보드 | missing | official_reference_only | Shared annotation/whiteboard absent. |
| MTG-E01 | P0 | 통화 알림 | partial | official_reference_only | Foreground incoming/accept/terminal states; busy/background/multi-device original behavior unverified. |
| MTG-E02 | P0 | 부재중·통화 내역 | partial | authenticated_search_entry | Authenticated original search and Organizer visible. Candidate recent authorized title/organizer filter tested; source filter results and participant/date/full history remain. |
| MTG-E03 | P0 | 시간 및 참석 기록 | partial | official_reference_only | Observed attendance and elapsed status; complete display/accuracy unverified. |
| MTG-E04 | P1 | 예정 회의 알림 | partial | official_reference_only | Scheduled list; reminder/notification cadence unverified. |
| MTG-E05 | P1 | 기록 상세·내보내기 | partial | official_reference_only | Meeting detail/recent history; participant-statistics export and search coverage absent. |
| MTG-F01 | P0 | 마이크·카메라 토글 | scoped_pass | official_reference_only | Synthetic devices publish real SFU tracks; physical device matrix remains. |
| MTG-F02 | P0 | 입출력 장치 선택 | partial | authenticated_entry | Original Settings AXPress, content not captured. Three candidate device selects verified, switching/diagnostic signal not tested. |
| MTG-F03 | P1 | 장치 설정 저장 | partial | official_reference_only | Session device selection; durable preferences and join behavior not proven. |
| MTG-F04 | P1 | 음질 조절 | partial | official_reference_only | AEC/noise suppression/AGC configured; quality and volume control unverified. |
| MTG-F05 | P2 | 영상 효과 | missing | official_reference_only | Virtual background/effects absent. |
| MTG-G01 | P0 | 인증 및 참여 권한 | scoped_pass | official_reference_only | Authorized room membership, pre-accept denial, ended-room rejoin rejection. |
| MTG-G02 | P0 | 주최자·공동주최자 | partial | official_reference_only | Host/role permission tests; all transfer/cohost paths not exercised. |
| MTG-G03 | P1 | 대기실·참가 제한 | scoped_pass | official_reference_only | Synthetic lobby admit/deny and access control; original exact dialog open. |
| MTG-G04 | P0 | 음소거·퇴장·강제종료 | partial | official_reference_only | Removal/end tested; mute-all/speaking permission and full original workflow remain. |
| MTG-G05 | P2 | 외부 참가 및 감사 | missing | official_reference_only | External/anonymous participation excluded from internal scope. |
| MTG-H01 | P2 | 녹화·녹음 | disabled | official_reference_only | Recording pipeline mock only; production Egress/NAS disabled. |
| MTG-H02 | P2 | 실시간 자막 | missing | official_reference_only | Live captions absent. |
| MTG-H03 | P2 | 실시간 자막 번역 | missing | official_reference_only | Caption translation absent. |
| MTG-H04 | P2 | 회의록 생성 | missing | official_reference_only | AI minutes absent. |
| MTG-H05 | P2 | 기록 조회 및 권한 | missing | official_reference_only | Minutes sharing/access/export absent. |
| MTG-I01 | P0 | 공개/인증 참가 폼 | partial | public_capture | REA original public join capture imported. DICE internal UUID/auth-only join, guest entry excluded. |
| MTG-I02 | P0 | 연결 장애·재접속 | partial | official_reference_only | Reconnect code exists; equivalent network drop/rejoin not tested here. |
| MTG-I03 | P0 | 기기·네트워크 진단 | missing | official_reference_only | Device/network diagnostics absent. |
| MTG-I04 | P1 | 통신 품질 저하 | partial | official_reference_only | Low-resolution load tests, not impaired-network quality adaptation. |
| MTG-I05 | P0 | 웹 수신 범위 | partial | official_reference_only | Foreground web receiving; background/push/closed-browser platform parity unverified. |

## Remaining acceptance sequence

1. Authorized synthetic original accounts: source incoming/cancel/missed, in-meeting toolbar/layout/participant panel, sharing, device dialogs, history search results and join/schedule. No actual staff calls.
2. Reproduce equivalent initial conditions on DICE; measure action order, state, dimensions, focus, accessibility and negative cases.
3. Resolve P0 preview/diagnostics/reconnect/notification gaps, then P1 and P2. Keep recording independently gated.
4. Bind actual original and candidate evidence to REA obligation/coverage records; do not mark full parity until all required gates pass.
