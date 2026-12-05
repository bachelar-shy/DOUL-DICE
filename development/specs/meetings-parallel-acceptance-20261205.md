# DICE meeting parallel acceptance — 2026-12-05

Release: v0.0.25 / parallel-r3, existing private web endpoint.

Integrated meeting 29/29; unit 28/28; PostgreSQL core 12/12; PostgreSQL room workspace 9/9. Total 78/78.
22 data-table digests unchanged during backup; 46 served asset hashes verified. Local paired verified backup; no offsite backup. No schema changes.

Contract ledger: 45 total; partial 27, scoped_pass 11, missing 6, disabled 1. Full matched original equivalence 0/45; open 45/45. These are scoped implementation/test classifications, not equivalence scores.

| ID | Contract | Candidate | Remaining gate |
|---|---|---|---|
| MTG-A01 | 발신 진입 | partial | Chat entry and video menu exercised; contact-profile and voice entry roundtrip remain. |
| MTG-A02 | 수신·응답 | scoped_pass | Synthetic incoming card/accept and terminal states; original incoming/cancel not observed. |
| MTG-A03 | 음성·영상 전환 | partial | Mic/camera toggles tested; voice-to-video transition and original defaults unverified. |
| MTG-A04 | 통화 종료 | scoped_pass | End and old-token rejection verified in fixture. |
| MTG-A05 | 1:1에서 그룹으로 | partial | Host-only conversion preserves meeting id, generation, two existing media participants; new participant invited, not yet tested joining expanded call. No private messages copied. |
| MTG-B01 | 즉시 회의 | partial | Authenticated Lark home and actual tile geometry observed. Candidate room-scoped create flow differs; no full original create roundtrip. |
| MTG-B02 | 채팅방 회의 카드 | partial | Live chat banner, not persistent original-style meeting event cards. |
| MTG-B03 | ID·링크 참여 | partial | Same-origin authenticated UUID link resolves after login, no automatic join; numeric ID and guest join not implemented. |
| MTG-B04 | 회의 예약 | partial | Host schedule edit with optimistic conflict, selected members and start tested; calendar/reminders and original schedule flow open. |
| MTG-B05 | 시작 권한·초대 | partial | Host invite existing room members and selected initial invitees tested; original invite role and live expanded third join open. |
| MTG-C01 | 참가 전 미리보기 | scoped_pass | Explicit local camera/mic test and cancellation track release; original matched flow and physical devices open. |
| MTG-C02 | 갤러리·발표자 | scoped_pass | Four candidate layouts tested; original live transitions not observed. |
| MTG-C03 | 참가자 고정·숨김 | partial | Pin and self-hide tested; hide-muted added, separate edge cases and original match open. |
| MTG-C04 | 소형창·채팅 복귀 | scoped_pass | Web mini-panel and chat layout checked; separate native window semantics excluded. |
| MTG-C05 | 공유 화면 배치·순서 | partial | Actual participant keyboard reorder and width adjustment tested; drag, host layout synchronization and original behavior open. |
| MTG-D01 | 화면 공유 시작/종료 | scoped_pass | Real SFU synthetic screen track; actual OS share picker not exercised. |
| MTG-D02 | 공유 권한·경합 | scoped_pass | Host policy and exclusive share contention verified. |
| MTG-D03 | 공유 중 제어 | partial | Share start/stop; pause/switch/presenter controls incomplete. |
| MTG-D04 | 회의 채팅·반응 | partial | Actual SFU bidirectional escaped chat and reaction tested; no persistence, no host chat policy, full original behavior open. |
| MTG-D05 | 주석·화이트보드 | missing | Shared annotation/whiteboard absent. |
| MTG-E01 | 통화 알림 | partial | Decline during active meeting preserves four participants; background/OS and multiple-device original behavior open. |
| MTG-E02 | 부재중·통화 내역 | partial | Authenticated original search and Organizer visible. Candidate recent authorized title/organizer filter tested; source filter results and participant/date/full history remain. |
| MTG-E03 | 시간 및 참석 기록 | partial | Host/member visibility and observation-based duration tested; exact timing and original comparison open. |
| MTG-E04 | 예정 회의 알림 | partial | Scheduled list; reminder/notification cadence unverified. |
| MTG-E05 | 기록 상세·내보내기 | partial | Scoped history search and attendance API verified; CSV UI implemented, download and original match open. |
| MTG-F01 | 마이크·카메라 토글 | scoped_pass | Synthetic devices publish real SFU tracks; physical device matrix remains. |
| MTG-F02 | 입출력 장치 선택 | partial | Local camera/mic tests, device controls and speaker test UI; physical output and full original settings contents unverified. |
| MTG-F03 | 장치 설정 저장 | partial | Account-scoped local device preference implementation; persistence roundtrip and original defaults unverified. |
| MTG-F04 | 음질 조절 | partial | AEC/noise suppression/AGC configured; quality and volume control unverified. |
| MTG-F05 | 영상 효과 | missing | Virtual background/effects absent. |
| MTG-G01 | 인증 및 참여 권한 | scoped_pass | Authorized room membership, pre-accept denial, ended-room rejoin rejection. |
| MTG-G02 | 주최자·공동주최자 | partial | Host/role permission tests; all transfer/cohost paths not exercised. |
| MTG-G03 | 대기실·참가 제한 | scoped_pass | Synthetic lobby admit/deny and access control; original exact dialog open. |
| MTG-G04 | 음소거·퇴장·강제종료 | partial | Removal/end tested; mute-all/speaking permission and full original workflow remain. |
| MTG-G05 | 외부 참가 및 감사 | missing | External/anonymous participation excluded from internal scope. |
| MTG-H01 | 녹화·녹음 | disabled | Recording pipeline mock only; production Egress/NAS disabled. |
| MTG-H02 | 실시간 자막 | partial | Three-language offline synthetic ASR and VTT artifact only (asr-synthetic/asr-report.json); live multi-speaker captions not integrated. |
| MTG-H03 | 실시간 자막 번역 | missing | Caption translation absent. |
| MTG-H04 | 회의록 생성 | missing | AI minutes absent. |
| MTG-H05 | 기록 조회 및 권한 | missing | Minutes sharing/access/export absent. |
| MTG-I01 | 공개/인증 참가 폼 | partial | Authenticated link verified, original public form six non-submitting input states inspected; public/guest flow deliberately not exposed. |
| MTG-I02 | 연결 장애·재접속 | scoped_pass | Forced SFU disconnect/rejoin preserves generation and obtains new participant SID without silently enabling media; WAN and matched original recovery open. |
| MTG-I03 | 기기·네트워크 진단 | partial | Local device tests and online/SDK connection indicator; bandwidth, latency and physical diagnosis open. |
| MTG-I04 | 통신 품질 저하 | partial | Low-resolution load tests, not impaired-network quality adaptation. |
| MTG-I05 | 웹 수신 범위 | partial | Foreground web receiving; background/push/closed-browser platform parity unverified. |

## Limits
- No controlled authenticated original live-call comparison. No staff account or meeting data used for testing.
- Synthetic local browser contexts and media; physical WAN and full quality capacity remain open.
- NAS mounted but probe failed EIO; recording and live AI pipelines remain disabled.
- Offline ASR fixture only, no production audio ingestion.
- Guest access excluded; no PSTN/SIP or native/mobile development.

## Evidence
Private evidence: [private evidence directory]/parallel-equivalence-ledger.json.
Release rollback: [private evidence directory]/runtime-before; coordinated-backup manifest.
Development changes are not committed or pushed.
