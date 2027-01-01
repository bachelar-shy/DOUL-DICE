// Optional web meeting surface. SDK is lazy loaded only for authenticated meeting participation.
(()=>{
 const $m=id=>document.getElementById(id);
 const labels={
 'Some microphones could not be muted':['일부 참가자의 마이크를 끄지 못했습니다.','Không thể tắt micrô của một số người tham gia.'],
 'Meeting reminders':['회의 시작 알림','Nhắc giờ họp'],'Open meeting details':['회의 정보 보기','Xem thông tin cuộc họp'],'Dismiss reminder':['알림 확인','Bỏ qua nhắc nhở'],'Starting within 5 minutes':['5분 이내 시작 예정','Sắp bắt đầu trong 5 phút'],'Mute all participants':['참가자 전체 음소거','Tắt micrô tất cả người tham gia'],'Mute all except yourself':['본인을 제외한 참가자의 현재 마이크를 끕니다. 참가자가 다시 켤 수 있습니다.','Tắt micrô hiện tại của những người khác. Họ có thể tự bật lại.'],
 'Call sounds':['통화 알림음','Âm thanh cuộc gọi'],'Ring volume':['벨소리 음량','Âm lượng chuông'],'Test ringtone':['전화벨 시험','Thử nhạc chuông'],'Stop sound test':['시험음 정지','Dừng âm thử'],'Enable call sound':['전화벨 소리 허용','Bật âm thanh cuộc gọi'],'Call sound blocked':['브라우저에서 소리 허용이 필요합니다.','Trình duyệt yêu cầu cho phép phát âm thanh.'],'Call sound muted':['전화벨 음소거','Đã tắt chuông'],'Call sound ready':['전화벨 사용 가능','Chuông đã sẵn sàng'],'Call sound playing':['전화벨 재생 중','Đang phát chuông'],'Call sound other tab':['다른 탭에서 통화 알림 재생 중','Chuông đang phát ở tab khác'],'Silence ringtone':['벨소리 정지','Tắt chuông cuộc gọi'],'Meeting starting soon':['회의 시작 예정','Cuộc họp sắp bắt đầu'],
 'Share options':['공유 옵션','Tùy chọn chia sẻ'],'Whiteboard':['화이트보드','Bảng trắng'],'Open whiteboard':['화이트보드 열기','Mở bảng trắng'],'Pause sharing':['공유 일시정지','Tạm dừng chia sẻ'],'Resume sharing':['공유 재개','Tiếp tục chia sẻ'],'Sharing paused':['공유 일시정지 상태','Đã tạm dừng chia sẻ'],'Pen':['펜','Bút'],'Eraser':['지우개','Tẩy'],'Clear board':['모두 지우기','Xóa bảng'],'Presenter board only':['발표자만 그릴 수 있으며 회의 종료 시 저장되지 않습니다.','Chỉ người trình bày được vẽ; bảng không được lưu khi kết thúc.'],'Board color':['펜 색상','Màu bút'],'Board width':['펜 두께','Độ dày bút'],
 'Recording files':['녹화 파일','Tệp ghi cuộc họp'],'Download recording':['녹화 파일 저장','Tải tệp ghi'],'Preview recording':['녹화 미리보기','Xem trước bản ghi'],'Use download for large recordings':['큰 파일은 저장 기능을 이용하세요.','Hãy tải xuống tệp ghi có dung lượng lớn.'],'Playback unsupported':['이 브라우저에서는 코덱을 재생할 수 없습니다. 파일을 저장하여 재생하세요.','Trình duyệt không hỗ trợ codec này. Hãy tải tệp về để phát.'],'Recording download failed':['녹화 파일을 가져오지 못했습니다.','Không thể tải tệp ghi.'],'Recording access required':['녹화 자료 접근 권한이 필요합니다.','Cần quyền truy cập bản ghi.'],'Saved recording':['녹화 파일 저장 완료','Đã lưu bản ghi'],
 'Already in a meeting':['회의 중입니다','Đang trong cuộc họp'],'Test tone finished':['시험음 재생 완료 · 소리가 들렸는지 확인하세요','Đã phát âm thử · kiểm tra bạn có nghe thấy không'],'Cancel waiting':['입장 대기 취소','Hủy chờ tham gia'],
 'General':['일반','Chung'],'Audio':['오디오','Âm thanh'],'Video':['비디오','Video'],'Add participants':['참가자 추가','Thêm người tham gia'],'Group meeting':['그룹회의','Cuộc họp nhóm'],'Create group meeting':['그룹회의 전환','Chuyển sang họp nhóm'],'New group notice':['새 그룹 채팅을 만들며 기존 개인 메시지는 복사하지 않습니다.','Tạo nhóm mới, không sao chép tin nhắn riêng.'],'Stop camera test':['카메라 시험 종료','Dừng thử camera'],'Stop microphone test':['마이크 시험 종료','Dừng thử micrô'],'Test speaker':['스피커 시험','Thử loa'],'Device selection saved':['장치 선택 저장됨','Đã lưu thiết bị'],'Reset video order':['영상 순서 초기화','Đặt lại thứ tự video'],'Move participant':['참가자 순서 변경','Đổi thứ tự người tham gia'],'Connection check':['연결 상태 확인','Kiểm tra kết nối'],'Local test passed':['로컬 시험 성공','Đã thử cục bộ'],'Connection check failed':['연결 상태 확인 실패','Kiểm tra kết nối thất bại'],'Invitees':['초대 대상','Người được mời'],
 'Preview':['참가 전 미리보기','Xem trước'],'Test camera':['카메라 테스트','Thử camera'],'Test microphone':['마이크 테스트','Thử micrô'],'Stop test':['테스트 종료','Dừng thử'],'Local test only':['내 장치에서만 테스트 · 송출하지 않음','Chỉ thử trên thiết bị, không phát đi'],'Device test failed':['장치 테스트 실패','Không thể thử thiết bị'],'Network':['네트워크','Mạng'],'Online':['연결됨','Đang trực tuyến'],'Offline':['오프라인','Ngoại tuyến'],'Connection quality':['연결 품질','Chất lượng kết nối'],'Copy meeting link':['회의 링크 복사','Sao chép liên kết'],'Meeting ID or link':['회의 ID 또는 링크','ID hoặc liên kết cuộc họp'],'Hide muted non-video participants':['음소거·카메라 끈 참가자 숨기기','Ẩn người tắt micrô và camera'],'Shared screen width':['공유 화면 폭','Chiều rộng màn hình chia sẻ'],'Meeting chat':['회의 채팅','Trò chuyện cuộc họp'],'Live chat only':['회의 중에만 표시됩니다. 기록은 저장되지 않습니다.','Chỉ hiển thị trong cuộc họp, không lưu lịch sử.'],'Send':['전송','Gửi'],'Reaction':['반응','Phản ứng'],'Edit schedule':['예약 수정','Sửa lịch'],'Save':['저장','Lưu'],'Invite':['초대','Mời'],'Attendance':['참석 기록','Tham dự'],'Observed duration':['관찰된 접속 시간','Thời gian kết nối quan sát'],'Export attendance':['참석 기록 내보내기','Xuất danh sách tham dự'],'No attendance records':['참석 기록 없음','Chưa có dữ liệu tham dự'],'Share after joining':['참가 후 화면 공유 버튼을 선택하세요.','Sau khi tham gia, chọn chia sẻ màn hình.'],
  'Search meeting history':['회의 기록 검색','Tìm lịch sử cuộc họp'],'Organizer':['주최자','Người tổ chức'],'All organizers':['모든 주최자','Tất cả người tổ chức'],'Search meetings':['회의 검색','Tìm cuộc họp'],'No matching meetings':['검색 결과 없음','Không có cuộc họp phù hợp'],'Recent history':['최근 회의 기록','Lịch sử gần đây'],'Call':['통화','Cuộc gọi'],'New meeting':['새 회의','Cuộc họp mới'],'Meeting details':['회의 정보','Thông tin cuộc họp'],'Meeting ID':['회의 ID','ID cuộc họp'],'Choose chat':['채팅방 선택','Chọn cuộc trò chuyện'],'Ongoing':['진행 중','Đang diễn ra'],'Join meeting':['회의 참여','Tham gia cuộc họp'],'Enter meeting ID':['회의 ID 입력','Nhập ID cuộc họp'],'Copy meeting ID':['회의 ID 복사','Sao chép ID'],'Copied':['복사됨','Đã sao chép'],'Layout':['레이아웃','Bố cục'],'Thumbnail':['썸네일','Hình thu nhỏ'],'Side by side':['좌우 분할','Song song'],'Hide my view':['내 화면 숨기기','Ẩn hình của tôi'],'Pin video':['영상 고정','Ghim video'],'Unpin':['고정 해제','Bỏ ghim'],'Security':['보안','Bảo mật'],'More':['더 보기','Thêm'],'Restore':['복원','Khôi phục'],'Stop sharing':['공유 중지','Dừng chia sẻ'],'Microphone off':['마이크 꺼짐','Micrô tắt'],'Camera off':['카메라 꺼짐','Camera tắt'],'Leave the current meeting first':['현재 회의에서 먼저 나가세요','Hãy rời cuộc họp hiện tại trước'],'Another meeting operation is pending':['회의 요청 처리 중','Đang xử lý yêu cầu cuộc họp'],'Meeting connection timed out':['회의 연결 시간이 초과되었습니다. 다시 연결하거나 통화를 종료하세요.','Hết thời gian kết nối. Hãy kết nối lại hoặc kết thúc cuộc gọi.'],'Meeting ended':['회의 종료','Cuộc họp đã kết thúc'],'No chat available':['선택 가능한 채팅방 없음','Không có cuộc trò chuyện'],'Screen sharing':['화면 공유 중','Đang chia sẻ màn hình'],'Settings':['설정','Cài đặt'],'Back to chat':['채팅으로 돌아가기','Quay lại trò chuyện'],'Voice call':['음성통화','Gọi thoại'],'Cancel call':['통화 취소','Hủy cuộc gọi'],'End call':['통화 종료','Kết thúc cuộc gọi'],'Speaker output':['스피커','Loa'],'Meeting access is unavailable':['회의에 참여할 수 없습니다','Không thể tham gia cuộc họp'],
  'You':['나','Bạn'],'Meetings':['회의','Cuộc họp'],'Audio call':['음성통화','Gọi thoại'],'Video call':['영상통화','Gọi video'],'Start meeting':['회의 시작','Bắt đầu họp'],
  'Schedule':['예약','Lên lịch'],'Title':['제목','Tiêu đề'],'Start time':['시작 시각','Giờ bắt đầu'],'Lobby':['대기실','Phòng chờ'],
  'History':['기록','Lịch sử'],'Upcoming':['예정','Sắp tới'],'Incoming call':['수신 통화','Cuộc gọi đến'],'Calling…':['호출 중…','Đang gọi…'],
  'Accept':['수락','Chấp nhận'],'Decline':['거절','Từ chối'],'Cancel':['취소','Hủy'],'Join':['참가','Tham gia'],'Leave':['나가기','Rời cuộc họp'],
  'End meeting':['회의 종료','Kết thúc cuộc họp'],'Start':['시작','Bắt đầu'],'Close':['닫기','Đóng'],'Minimize':['최소화','Thu nhỏ'],
  'Participants':['참가자','Người tham gia'],'Microphone':['마이크','Micrô'],'Camera':['카메라','Camera'],'Share screen':['화면 공유','Chia sẻ màn hình'],
  'Gallery':['갤러리','Thư viện'],'Speaker':['발표자','Người nói'],'Devices':['장치','Thiết bị'],'Play audio':['음성 재생','Phát âm thanh'],
  'Connect media':['미디어 연결','Kết nối âm thanh/video'],'Connecting…':['연결 중…','Đang kết nối…'],'Connected':['연결됨','Đã kết nối'],
  'Reconnecting…':['재연결 중…','Đang kết nối lại…'],'Media disconnected':['미디어 연결 끊김','Đã ngắt kết nối media'],
  'Choose a chat first':['먼저 채팅을 선택하세요','Chọn cuộc trò chuyện trước'],'No meetings':['회의 없음','Không có cuộc họp'],
  'Sharing':['공유 권한','Quyền chia sẻ'],'Everyone':['모든 참가자','Mọi người'],'Hosts only':['주최자만','Chỉ chủ trì'],
  'Approve':['승인','Cho phép'],'Deny':['거절','Từ chối'],'Remove':['내보내기','Loại bỏ'],'Mute':['음소거','Tắt micrô'],
  'Make host':['주최자 지정','Chuyển quyền chủ trì'],'Make co-host':['공동주최자 지정','Đặt đồng chủ trì'],
  'Recording':['녹화','Ghi cuộc họp'],'Request recording':['녹화 요청','Yêu cầu ghi'],'Consent':['동의','Đồng ý'],
  'Do not consent':['동의하지 않음','Không đồng ý'],'Start recording':['녹화 시작','Bắt đầu ghi'],'Stop recording':['녹화 중지','Dừng ghi'],
  'Audio only':['음성만','Chỉ âm thanh'],'Standard video':['일반 영상','Video tiêu chuẩn'],'Detailed screen':['상세 화면','Màn hình chi tiết'],
  'Recording is active':['녹화 중','Đang ghi'],'Recording is unavailable':['녹화 서비스 미구성','Chưa có dịch vụ ghi'],
  'Waiting for approval':['입장 승인 대기','Chờ phê duyệt'],'Enable notifications':['알림 허용','Bật thông báo'],
  'Join with camera and microphone off':['카메라·마이크를 끈 상태로 참여','Tham gia khi tắt camera và micrô'],
  'Media access needs HTTPS or loopback':['미디어 사용에 HTTPS가 필요합니다','Media cần HTTPS hoặc loopback'],
  'Default':['기본 장치','Mặc định'],'scheduled':['예정','Đã lên lịch'],'ringing':['호출 중','Đang gọi'],'active':['진행 중','Đang diễn ra'],
  'ended':['종료','Đã kết thúc'],'cancelled':['취소','Đã hủy'],'declined':['거절','Đã từ chối'],'missed':['부재중','Bỏ lỡ'],
  'invited':['초대됨','Đã mời'],'pending':['대기','Đang chờ'],'admitted':['입장 승인','Đã duyệt'],'left':['나감','Đã rời'],
  'removed':['내보내짐','Đã loại'],'denied':['입장 거절','Bị từ chối'],'host':['주최자','Chủ trì'],'cohost':['공동주최자','Đồng chủ trì'],'member':['참가자','Thành viên'],
  'consent':['동의 요청','Yêu cầu đồng ý'],'starting':['녹화 시작 중','Đang bắt đầu ghi'],'recording':['녹화 중','Đang ghi'],'stopping':['종료 처리 중','Đang dừng'],'ready':['저장 완료','Đã lưu'],'failed':['실패','Thất bại']
 };
 const lang=()=>typeof uiLanguage==='function'?uiLanguage():document.documentElement.lang;
 const recoveryLabels={'Retry':['다시 시도','Thử lại'],'Meeting unavailable':['회의를 사용할 수 없습니다','Không thể truy cập cuộc họp']};
 const tr=s=>(recoveryLabels[s]||labels[s])?.[lang()==='ko'?0:lang()==='vi'?1:-1]||s;
 const text=(el,v)=>{el.textContent=String(v??'');return el};
 const el=(tag,cls='',v='')=>{const x=document.createElement(tag);if(cls)x.className=cls;if(v)text(x,v);return x};
 const btn=(label,fn,cls='subtle-button',id='')=>{const b=el('button',cls,tr(label));b.type='button';b.dataset.mtgLabel=label;if(id)b.id=id;b.onclick=()=>void act(fn);return b};
 const glyphPaths={
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 audio:'<path d="M7 3h3l2 5-3 2c1.3 2.5 2.5 3.7 5 5l2-3 5 2v3c0 2-1 3-3 3C10 20 4 14 4 6c0-2 1-3 3-3z"/>',
 video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3"/>',
 meet:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18M8 2v4m8-4v4"/>',
 mic:'<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M6 11v2a6 6 0 0 0 12 0v-2m-6 8v3m-4 0h8"/>',
 micOff:'<path d="M9 9V6a3 3 0 0 1 6 0v8M6 11v2a6 6 0 0 0 10 4m-4 2v3m-4 0h8M3 3l18 18"/>',
 videoOff:'<path d="M3 7v10a2 2 0 0 0 2 2h11V9m2 1 3-3v10l-3-2M3 3l18 18"/>',
 share:'<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M12 20v-9m-4 4 4-4 4 4M8 21h8"/>',
 people:'<circle cx="9" cy="7" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 4a3 3 0 0 1 0 6m1 4a5 5 0 0 1 4 5"/>',
 shield:'<path d="m12 3 8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z"/><path d="m8 12 3 3 5-6"/>',
 gear:'<circle cx="12" cy="12" r="3"/><path d="m10 3-1 3-3 1-3 3 2 2-1 3 2 4 3-1 3 3 3-3 3 1 3-4-1-3 2-2-3-3-3-1-1-3z"/>',
 layout:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 4v16m0-8h11"/>',
 plus:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 7v10m-5-5h10"/>',
 more:'<circle cx="5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="19" cy="12" r="1.3" fill="currentColor"/>',
 end:'<path d="M4 16v-5c0-4 16-4 16 0v5h-5v-4H9v4z" fill="currentColor" stroke="none"/>',
 min:'<path d="M5 18h14"/>',restore:'<rect x="5" y="5" width="14" height="14" rx="2"/>',
 close:'<path d="m6 6 12 12M18 6 6 18"/>',chevron:'<path d="m7 10 5 5 5-5"/>',
 pin:'<path d="m16 3 5 5-4 2-2 5-3 1-1-3-5-2 4-4 2-4 4 0zM10 15l-7 7"/>',
 speaker:'<path d="M3 9h4l5-4v14l-5-4H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
 record:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4" fill="currentColor"/>',
 copy:'<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V4H4v12h4"/>'
 };
 function glyph(kind){const span=el('span','mtg-glyph');span.innerHTML='<svg class="mtg-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+glyphPaths[kind]+'</svg>';return span}
 function decorate(b,kind,withText=true){b.dataset.mtgIcon=kind;b.dataset.mtgText=String(withText);paintButton(b);return b}
 function paintButton(b){const l=tr(b.dataset.mtgLabel||'');b.setAttribute('aria-label',l);b.title=l;if(b.dataset.mtgIcon){b.replaceChildren(glyph(b.dataset.mtgIcon));if(b.dataset.mtgText==='true')b.append(el('span','mtg-button-label',l))}else text(b,l)}
 function iconBtn(label,kind,id,fn){return decorate(btn(label,fn,'icon-button',id),kind,false)}
 function toolBtn(label,kind,id,fn,cls='mtg-tool'){return decorate(btn(label,fn,cls,id),kind,true)}
 let detailEpoch=0,pendingAction=null;
 let list=[],selected=null,detail=null,panel,ring,center,mediaGrid,mediaAudio,roomSDK=null,sdkPromise=null,connectionId=null,connectionGeneration=0,connecting=false,desiredConnection=false,localSeq=0,view='gallery',busy=false,mutating=false,minimized=false,pollTimer,signature='',listSignature='',ringSignature='',lastError='',mediaStatus='',notificationSeen=new Set(),deviceChoices={},previousFocus=null,centerPreviousFocus=null,centerInertSnapshot=null,side=null,pinned=null,hideOwn=false,previousShare=false,roomCardSignature='';

 const attached=new Map();
 // One independent Web Audio output, no microphone, third-party sound asset, or audio permission bypass.
 // Actual time-bounded loop is scheduled by the audio clock, not background-tab timers.
 let callAudio=null,callAudioOwner='',soundPrefs={enabled:true,volume:65,reminders:true},soundKey='',soundActive=null,soundPending=false,soundStatus='idle',soundDemoUntil=0,lastMeetingList=0;
 const soundSuppressed=new Map();
 function loadSoundPrefs(){
  if(!person||callAudioOwner===person.id)return;
  stopCallSound();callAudioOwner=person.id;soundSuppressed.clear();soundDemoUntil=0;try{for(const key of Object.keys(localStorage))if(key.startsWith('dice.mtg.quiet.'+person.id+'.')&&Number(localStorage.getItem(key))<=Date.now())localStorage.removeItem(key)}catch{}readSoundPrefs();
 }
 function readSoundPrefs(){
  soundPrefs={enabled:true,volume:65,reminders:true};
  try{const p=JSON.parse(localStorage.getItem('dice.mtg.sounds.'+person.id)||'{}');if(typeof p.enabled==='boolean')soundPrefs.enabled=p.enabled;if(typeof p.reminders==='boolean')soundPrefs.reminders=p.reminders;if(Number.isFinite(p.volume))soundPrefs.volume=Math.max(0,Math.min(100,p.volume))}catch{}
  const on=$m('mtg-sound-enabled'),volume=$m('mtg-sound-volume'),rem=$m('mtg-reminders-enabled');if(on)on.checked=soundPrefs.enabled;if(volume)volume.value=String(soundPrefs.volume);if(rem)rem.checked=soundPrefs.reminders;
  updateSoundUI()
 }
 function saveSoundPrefs(){if(person)try{localStorage.setItem('dice.mtg.sounds.'+person.id,JSON.stringify(soundPrefs))}catch{}}
 function updateSoundUI(){
  if(ring)ring.dataset.sound=soundStatus;
  if(panel)panel.dataset.sound=soundStatus;
  const on=$m('mtg-sound-enabled'),volume=$m('mtg-sound-volume'),test=$m('mtg-sound-test'),statusEl=$m('mtg-sound-state'),hint=$m('mtg-ring-sound-hint'),enable=$m('mtg-ring-enable-sound'),silence=$m('mtg-ring-silence');
  if($m('mtg-sound-volume-value'))text($m('mtg-sound-volume-value'),soundPrefs.volume+'%');
  if(test){const label=soundDemoUntil>Date.now()?'Stop sound test':'Test ringtone';if(test.dataset.mtgLabel!==label){test.dataset.mtgLabel=label;paintButton(test)}}
  const label=!soundPrefs.enabled||!soundPrefs.volume?'Call sound muted':soundStatus==='playing'?'Call sound playing':soundStatus==='other-tab'?'Call sound other tab':callAudio?.state==='running'?'Call sound ready':'Call sound blocked';
  if(statusEl)text(statusEl,tr(label));if(hint){hint.hidden=label==='Call sound ready';text(hint,tr(label))}
  if(enable)enable.hidden=!soundPrefs.enabled||!soundPrefs.volume||callAudio?.state==='running';
  if(silence)silence.hidden=soundStatus!=='playing';
 }
 function setSoundStatus(v){if(soundStatus!==v){soundStatus=v;updateSoundUI()}}
 function stopCallSound(){
  soundKey='';const old=soundActive;soundActive=null;
  if(old){try{old.source.stop()}catch{}try{old.source.disconnect();old.gain.disconnect()}catch{}old.release?.()}
  setSoundStatus('idle')
 }
 function prepareCallAudio(){
  if(!window.isSecureContext)return;
  const C=window.AudioContext||window.webkitAudioContext;if(!C)return;
  try{
   if(!callAudio||callAudio.state==='closed'){callAudio=new C();callAudio.addEventListener('statechange',()=>syncCallSound())}
   if(callAudio.state!=='running')void callAudio.resume().then(syncCallSound).catch(()=>updateSoundUI());
   else syncCallSound()
  }catch{setSoundStatus('blocked')}
 }
 const sharedQuietKey=id=>'dice.mtg.quiet.'+person?.id+'.'+id;
 function isQuiet(id){if(soundSuppressed.has(id))return true;try{const k=sharedQuietKey(id),until=Number(localStorage.getItem(k));if(until>Date.now())return true;if(until)localStorage.removeItem(k)}catch{}return false}
 function suppressSound(id,shared=false){if(id){soundSuppressed.set(id,Date.now()+60000);if(shared)try{localStorage.setItem(sharedQuietKey(id),String(Date.now()+60000))}catch{}if(soundActive?.id===id)stopCallSound();syncCallSound()}}

 function callRows(){
  const latest=new Map(list.map(m=>[m.id,m]));
  if(detail&&latest.has(detail.id)&&Number(detail.version)>=Number(latest.get(detail.id).version))latest.set(detail.id,detail);
  return [...latest.values()].filter(m=>m.kind==='call'&&m.state==='ringing'&&Date.parse(m.ring_expires_at)>Date.now())
 }
 function desiredSound(){
  if(!person||!token||!navigator.onLine)return null;
  const now=Date.now();for(const [id,until] of soundSuppressed)if(until<=now)soundSuppressed.delete(id);
  if(soundDemoUntil>now)return {id:'demo',key:'demo',kind:'incoming',until:soundDemoUntil,volume:Math.max(15,soundPrefs.volume),demo:true};
  if(!soundPrefs.enabled||soundPrefs.volume===0||now-lastMeetingList>16000)return null;
  const rows=callRows().filter(m=>!isQuiet(m.id));
  const incoming=rows.find(m=>m.my_state==='invited'),outgoing=rows.find(m=>m.my_role==='host'&&m.my_state==='admitted');
  const m=incoming||outgoing;if(!m)return null;
  const occupied=!!(roomSDK||connecting||desiredConnection&&detail?.state==='active');
  const kind=incoming?(occupied?'waiting':'incoming'):'outgoing';
  return {id:m.id,key:m.id+':'+kind,kind,until:Date.parse(m.ring_expires_at),volume:soundPrefs.volume}
 }
 function toneBuffer(ctx,kind){
  const sampleRate=24000,duration=kind==='outgoing'?4:kind==='waiting'?5:3.2;
  const b=ctx.createBuffer(1,Math.round(duration*sampleRate),sampleRate),a=b.getChannelData(0);
  const bursts=kind==='outgoing'?[[0,0.9,440,480],[1.15,0.9,440,480]]:kind==='waiting'?[[0,.16,620,0]]:[[0,.20,784,1046],[.25,.20,659,880],[.5,.35,784,1046],[1.04,.20,784,1046],[1.29,.20,659,880],[1.54,.35,784,1046]];
  for(const [start,len,f1,f2] of bursts){
   const n=Math.round(len*sampleRate),offset=Math.round(start*sampleRate);
   for(let i=0;i<n;i++){const t=i/sampleRate,envelope=Math.min(1,t/.018,(len-t)/.035);a[offset+i]=Math.max(0,envelope)*(.55*Math.sin(2*Math.PI*f1*t)+(f2 ? .22*Math.sin(2*Math.PI*f2*t):0))}
  }return b
 }
 function startCallSound(want,release){
  const fresh=desiredSound();
  if(!fresh||fresh.key!==want.key||callAudio?.state!=='running'||soundKey!==want.key){release?.();return}
  try{
   const ctx=callAudio,source=ctx.createBufferSource(),gain=ctx.createGain();
   source.buffer=toneBuffer(ctx,want.kind);source.loop=true;gain.gain.value=Math.min(.24,fresh.volume/100*.24)*(want.kind==='waiting' ? .32 : 1);source.connect(gain);gain.connect(ctx.destination);
   const sound={id:want.id,key:want.key,source,gain,release};soundActive=sound;
   source.addEventListener('ended',()=>{if(soundActive===sound){stopCallSound();syncCallSound()}},{once:true});
   source.start();source.stop(ctx.currentTime+Math.max(.01,(fresh.until-Date.now())/1000));setSoundStatus('playing')
  }catch{release?.();stopCallSound();setSoundStatus('blocked')}
 }
 function syncCallSound(){
  if(!person||!token){stopCallSound();return}loadSoundPrefs();
  const want=desiredSound();
  if(!want){stopCallSound();updateSoundUI();return}
  if(callAudio?.state!=='running'){stopCallSound();setSoundStatus('blocked');return}
  if(soundActive?.key===want.key){soundActive.gain.gain.value=Math.min(.24,want.volume/100*.24)*(want.kind==='waiting' ? .32 : 1);return}
  if(soundActive||soundKey!==want.key)stopCallSound();soundKey=want.key;
  if(soundPending)return;
  if(want.demo||!navigator.locks){startCallSound(want,null);return}
  soundPending=true;
  void navigator.locks.request('dice.meeting.sound.'+person.id,{mode:'exclusive',ifAvailable:true},async lock=>{
   if(!lock){if(soundKey===want.key)setSoundStatus('other-tab');return}
   if(soundKey!==want.key||!desiredSound()||callAudio?.state!=='running')return;
   await new Promise(resolve=>startCallSound(want,resolve))
  }).catch(()=>{setSoundStatus('blocked')}).finally(()=>{soundPending=false})
 }
 function finishSoundTest(){soundDemoUntil=0;stopCallSound();syncCallSound()}
 let reminderSignature='';
 function reminderKey(m){return 'dice.mtg.reminder.'+person.id+'.'+m.id+'.'+Date.parse(m.starts_at)}
 function dismissedReminder(m){try{return Number(localStorage.getItem(reminderKey(m)))>Date.now()}catch{return false}}
 function dismissReminder(m){try{localStorage.setItem(reminderKey(m),String(Date.now()+86400000))}catch{}reminderSignature='';renderReminder()}
 function renderReminder(){
  const box=$m('mtg-reminder');if(!box)return;
  const now=Date.now(),m=person&&token&&navigator.onLine&&soundPrefs.reminders&&now-lastMeetingList<16000&&!roomSDK&&!connecting&&!callRows().length?list.filter(x=>x.state==='scheduled'&&['invited','admitted'].includes(x.my_state)&&Date.parse(x.starts_at)>=now-60000&&Date.parse(x.starts_at)<=now+300000&&!dismissedReminder(x)).sort((a,b)=>Date.parse(a.starts_at)-Date.parse(b.starts_at))[0]:null;
  const signature=m?m.id+'|'+m.starts_at+'|'+m.title+'|'+lang():'';
  if(signature===reminderSignature){box.hidden=!m;return}
  reminderSignature=signature;box.replaceChildren();box.hidden=!m;if(!m)return;
  const copy=el('div','mtg-incoming-copy');copy.append(el('strong','',tr('Meeting starting soon')),el('p','',meetingName(m)),el('p','note',isoTime(m.starts_at)+' · '+tr('Starting within 5 minutes')));
  const actions=el('div','mtg-reminder-actions');actions.append(btn('Open meeting details',async()=>{if(await chooseMeeting(m.id))dismissReminder(m)},'primary','mtg-reminder-open'),btn('Dismiss reminder',async()=>dismissReminder(m),'subtle-button','mtg-reminder-dismiss'));
  box.dataset.meetingId=m.id;box.append(glyph('meet'),copy,actions)
 }

 let chatRows=[],chatSeen=new Set(),chatRates=new Map(),chatSentAt=0,chatMeeting=null,editingSchedule=null,expandingMeeting=null,speakerTest=null;
 const dataTopic='dice.meeting.chat.v1',emojiSet=['👍','👏','❤️','🎉','😂'];
 function resetChat(id=null){chatMeeting=id;chatRows=[];chatSeen.clear();chatRates.clear();chatSentAt=0;renderMeetingChat();const b=$m('mtg-reaction-bubble');if(b)b.hidden=true}
 function renderMeetingChat(){const box=$m('mtg-chat-log');if(!box)return;box.replaceChildren();for(const m of chatRows){const line=el('div','mtg-chat-line');line.append(el('strong','',m.name),el('div','',m.text));box.append(line)}box.scrollTop=box.scrollHeight}
 function chatReceive(bytes,participant,topic){
  if(!roomSDK||!mine()||detail?.state!=='active'||topic!==dataTopic||!participant||!roomSDK.remoteParticipants.has(participant.identity)||bytes.byteLength>2048)return;
  try{const v=JSON.parse(new TextDecoder().decode(bytes));if(v.v!==1||!validMeetingId.test(v.id)||!['text','reaction'].includes(v.kind)||typeof v.text!=='string'||!v.text.trim()||v.text.length>500||v.kind==='reaction'&&!emojiSet.includes(v.text))return;
   const now=Date.now(),last=chatRates.get(participant.identity)||0;if(now-last<400)return;chatRates.set(participant.identity,now);appendChat(v,participant.name||participant.identity)
  }catch{}
 }
 function appendChat(v,name){
  if(chatMeeting!==selected)resetChat(selected);if(chatSeen.has(v.id))return;chatSeen.add(v.id);while(chatSeen.size>500)chatSeen.delete(chatSeen.values().next().value);
  chatRows.push({name:String(name).slice(0,100),text:v.text});if(chatRows.length>100)chatRows.shift();renderMeetingChat();
  if(v.kind==='reaction'){const banner=$m('mtg-reaction-bubble');if(banner){text(banner,name+' '+v.text);banner.hidden=false;const message=v.id;banner.dataset.msg=message;setTimeout(()=>{if(banner.dataset.msg===message)banner.hidden=true},2400)}}
 }
 async function sendChat(value,kind='text'){
  const body=String(value||'').trim();if(!roomSDK||!mine()||detail?.state!=='active'||!detail.capabilities?.ephemeral_chat||!body||body.length>500||Date.now()-chatSentAt<450)return false;
  if(kind==='reaction'&&!emojiSet.includes(body))return false;const v={v:1,id:crypto.randomUUID(),kind,text:body},r=roomSDK,id=selected;chatSentAt=Date.now();
  await r.localParticipant.publishData(new TextEncoder().encode(JSON.stringify(v)),{reliable:true,topic:dataTopic});if(roomSDK===r&&selected===id){appendChat(v,person?.name||tr('You'));return true}return false
 }
 function attendanceView(d,area){
  const rows=d.attendance||[];if(!rows.length){area.append(el('p','note',tr('No attendance records')));return}
  for(const row of rows){const name=d.members.find(x=>x.user_id===row.user_id)?.name||row.user_id;area.append(el('div','mtg-attendance-row',name+' · '+tr('Observed duration')+': '+Math.round(Number(row.observed_seconds||0)/60)+' min · '+isoTime(row.first_observed)))}
  if(!manager())return;
  area.append(btn('Export attendance',async()=>{
   const field=v=>'"'+String(v??'').replace(/^[=+@-]/,"'$&").replace(/"/g,'""')+'"';
   const csv=[['Participant','First observed','Last observed','Sessions','Observed seconds'],...rows.map(r=>[d.members.find(x=>x.user_id===r.user_id)?.name||r.user_id,r.first_observed,r.last_observed,r.sessions,r.observed_seconds])].map(r=>r.map(field).join(',')).join('\r\n');
   const url=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'})),a=el('a');a.href=url;a.download='dice-attendance-'+d.id+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
  },'subtle-button','mtg-attendance-export'))
 }

 let historyDialog,deviceDialog,historyNames=new Map(),historySignature='';
 let archiveDialog,archiveUrl=null,archiveBusy=false,archiveAbort=null;
 let boardDialog,boardTrack=null,shareTransition=false,boardStroke=null,boardColor='#254c93',boardWidth=4,boardErase=false;
 function sharePublication(){return [...(roomSDK?.localParticipant?.trackPublications?.values()||[])].find(x=>x.source==='screen_share')}
 function resetBoard(){boardStroke=null;const c=$m('mtg-board-canvas');if(c){const g=c.getContext('2d');g.fillStyle='#ffffff';g.fillRect(0,0,c.width,c.height)}}
 function disposeBoard(){if(boardTrack){boardTrack.stop();boardTrack=null}if(boardDialog?.open)boardDialog.close();resetBoard()}
 async function changeShare(fn){if(shareTransition)throw Error('Another meeting operation is pending');shareTransition=true;try{await fn()}finally{shareTransition=false;renderMedia()}}
 async function stopShare(){
  const p=roomSDK?.localParticipant,pub=sharePublication();if(!p)return;
  if(pub?.track)await p.unpublishTrack(pub.track,true);
  for(const audio of [...p.trackPublications.values()].filter(x=>x.source==='screen_share_audio'))if(audio.track)await p.unpublishTrack(audio.track,true);
  disposeBoard();if(detail?.share_owner_id===person?.id)await action('share_release')
 }
 async function pauseShare(){
  const pub=sharePublication();if(!pub?.track||detail?.share_owner_id!==person?.id)return;
  await changeShare(async()=>{if(pub.isMuted)await pub.track.unmute();else await pub.track.mute()})
 }
 async function startWhiteboard(){
  if(!roomSDK||!mine()||detail?.state!=='active')return;
  if(boardTrack&&sharePublication()){if(!boardDialog.open)boardDialog.showModal();return}
  if(sharePublication())throw Error(tr('Stop sharing'));
  await changeShare(async()=>{
   const r=roomSDK,id=selected,canvas=$m('mtg-board-canvas');resetBoard();await action('share_claim');
   try{
    if(roomSDK!==r||selected!==id||detail?.share_owner_id!==person?.id)throw Error('Meeting changed');
    const stream=canvas.captureStream(12),track=stream.getVideoTracks()[0];if(!track)throw Error('Canvas capture unavailable');
    boardTrack=track;
    await r.localParticipant.publishTrack(track,{source:'screen_share',simulcast:false,videoEncoding:{maxBitrate:900000,maxFramerate:12}});
    if(roomSDK!==r||selected!==id||detail?.share_owner_id!==person?.id){await r.localParticipant.unpublishTrack(track,true).catch(()=>{});throw Error('Meeting changed')}
    boardDialog.showModal()
   }catch(e){disposeBoard();if(roomSDK===r&&selected===id&&detail?.share_owner_id===person?.id)await action('share_release').catch(()=>{});throw e}
  })
 }
 function refreshShareMenu(){
  const pub=sharePublication(),mineShare=detail?.share_owner_id===person?.id,b=$m('mtg-share-options');
  if(!b)return;
  b.disabled=!roomSDK||connecting||shareTransition||(!mineShare&&(!!detail?.share_owner_id||detail?.sharing==='hosts'&&!manager()));
  const pause=$m('mtg-pause-share');pause.hidden=!pub?.track||!mineShare;
  pause.dataset.mtgLabel=pub?.isMuted?'Resume sharing':'Pause sharing';paintButton(pause);
  const board=$m('mtg-whiteboard');board.hidden=!!pub&&!boardTrack;board.dataset.mtgLabel=boardTrack?'Open whiteboard':'Whiteboard';paintButton(board)
 }

 function clearArchivePreview(){archiveAbort?.abort();archiveAbort=null;const area=$m('mtg-archive-preview');if(area){for(const m of area.querySelectorAll('audio,video')){m.pause();m.removeAttribute('src');m.load()}area.replaceChildren()}if(archiveUrl){URL.revokeObjectURL(archiveUrl);archiveUrl=null}}
 async function getRecordingFile(meeting,rec,{preview=false}={}){
  if(archiveBusy||!person||!token||!rec.downloadable)return;
  const bytes=Number(rec.bytes),ext=rec.format==='opus'?'opus':'mp4',filename='dice-recording-'+rec.id+'.'+ext,limit=64*1024*1024;
  if(!Number.isSafeInteger(bytes)||bytes<=0||!validMeetingId.test(meeting)||!validMeetingId.test(rec.id))throw Error(tr('Recording download failed'));
  if(preview&&bytes>limit)throw Error(tr('Use download for large recordings'));
  archiveBusy=true;let writer=null,abort=null;
  try{
   let handle=null;
   if(!preview&&typeof window.showSaveFilePicker==='function'){
    try{handle=await window.showSaveFilePicker({suggestedName:filename})}catch(e){if(e.name==='AbortError')return;throw e}
   }else if(bytes>limit)throw Error(tr('Use download for large recordings'));
   abort=new AbortController();if(preview){clearArchivePreview();archiveAbort=abort;archiveDialog.showModal()}
   const r=await fetch('/api/meetings/'+meeting+'/recordings/'+rec.id+'/file',{headers:{Authorization:'Bearer '+token},signal:abort.signal});
   if(!r.ok||Number(r.headers.get('Content-Length'))!==bytes||!r.body)throw Error(tr('Recording download failed'));
   if(handle){writer=await handle.createWritable();await r.body.pipeTo(writer);writer=null;notify(tr('Saved recording'));return}
   const blob=await r.blob();if(blob.size!==bytes)throw Error(tr('Recording download failed'));
   if(preview){
    if(!archiveDialog.open||abort.signal.aborted)return;
    const player=el(rec.format==='opus'?'audio':'video');player.controls=true;player.preload='metadata';player.playsInline=true;
    const mime=rec.format==='opus'?'audio/ogg; codecs="opus"':'video/mp4; codecs="hvc1"';if(!player.canPlayType(mime)){$m('mtg-archive-preview').append(el('p','note',tr('Playback unsupported')));return}
    archiveUrl=URL.createObjectURL(blob);player.src=archiveUrl;player.onerror=()=>{if(archiveDialog.open)$m('mtg-archive-preview').append(el('p','note',tr('Playback unsupported')))};$m('mtg-archive-preview').append(player)
   }else{const url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000)}
  }catch(e){if(writer)await writer.abort().catch(()=>{});if(archiveDialog?.open)$m('mtg-archive-preview').append(el('p','note',tr('Recording download failed')));if(e.name!=='AbortError')throw e}
  finally{archiveBusy=false;if(archiveAbort===abort)archiveAbort=null}
 }
 function renderArchives(d){
  const box=$m('mtg-archive-list');if(!box)return;box.replaceChildren();
  const rows=(d?.recordings||[]).filter(r=>r.state==='ready'&&r.downloadable);
  box.hidden=!rows.length;
  if(rows.length)box.append(el('strong','',tr('Recording files')));
  for(const r of rows){const item=el('div','mtg-archive-item');item.append(el('span','note',tr(r.kind==='audio'?'Audio only':r.kind==='detail'?'Detailed screen':'Standard video')+' · '+(Number(r.bytes)/1e6).toFixed(1)+' MB'));const buttons=el('div','mtg-archive-actions');buttons.append(btn('Preview recording',()=>getRecordingFile(d.id,r,{preview:true}),'subtle-button'),btn('Download recording',()=>getRecordingFile(d.id,r),'subtle-button'));item.append(buttons);box.append(item)}
 }

 let previewDialog,expandDialog,previewNext=null,previewStreams=new Map(),previewSerial=0,previewAudio=null,previewFrame=0,deviceOwner=null,selectSerial=0,retryCount=0,retryAt=0,hideMuted=false,shareWidth=78,layoutOrder=[];
 const validMeetingId=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 function readMeetingId(value){const x=String(value||'').trim();if(validMeetingId.test(x))return x.toLowerCase();try{const u=new URL(x,location.origin);if(u.origin===location.origin&&u.pathname==='/'&&validMeetingId.test(u.searchParams.get('meeting')||''))return u.searchParams.get('meeting').toLowerCase()}catch{}return null}
 function loadDeviceChoices(){if(!person||deviceOwner===person.id)return;deviceOwner=person.id;deviceChoices={};try{const v=JSON.parse(localStorage.getItem('dice.mtg.devices.'+person.id)||'{}');for(const k of ['audioinput','videoinput','audiooutput'])if(typeof v[k]==='string'&&v[k].length<=256)deviceChoices[k]=v[k]}catch{}}
 function storeDeviceChoices(){if(person)try{localStorage.setItem('dice.mtg.devices.'+person.id,JSON.stringify(deviceChoices))}catch{}}
 function stopPreview(){
  previewSerial++;if(speakerTest){void speakerTest.close().catch(()=>{});speakerTest=null}for(const stream of previewStreams.values())for(const t of stream.getTracks())t.stop();previewStreams.clear();
  stopPreviewAudio();
  const video=$m('mtg-preview-video');if(video){video.srcObject=null;video.hidden=true}if($m('mtg-preview-meter'))$m('mtg-preview-meter').value=0;
  for(const [id,key] of [['mtg-preview-camera','Test camera'],['mtg-preview-mic','Test microphone']]){const b=$m(id);if(b){b.dataset.mtgLabel=key;paintButton(b);b.setAttribute('aria-pressed','false')}}
 }
 function stopPreviewAudio(){
  if(previewFrame)cancelAnimationFrame(previewFrame);
  previewFrame=0;
  const audio=previewAudio;
  previewAudio=null;
  if(audio)void audio.close().catch(()=>{});
  const meter=$m('mtg-preview-meter');
  if(meter)meter.value=0;
 }
 async function testPreview(kind){
  const b=$m(kind==='video'?'mtg-preview-camera':'mtg-preview-mic');
  if(previewStreams.has(kind)){
   previewStreams.get(kind).getTracks().forEach(t=>t.stop());previewStreams.delete(kind);
   if(kind==='video'){$m('mtg-preview-video').srcObject=null;$m('mtg-preview-video').hidden=true}
   else stopPreviewAudio();
   b.dataset.mtgLabel=kind==='video'?'Test camera':'Test microphone';paintButton(b);b.setAttribute('aria-pressed','false');return
  }
  const seq=previewSerial;loadDeviceChoices();const id=deviceChoices[kind==='video'?'videoinput':'audioinput'],constraint=id?{deviceId:{exact:id}}:true;b.disabled=true;
  try{
   const stream=await navigator.mediaDevices.getUserMedia(kind==='video'?{video:constraint,audio:false}:{video:false,audio:constraint});
   if(seq!==previewSerial||!previewDialog.open){stream.getTracks().forEach(t=>t.stop());return}
   previewStreams.set(kind,stream);
   if(kind==='video'){const v=$m('mtg-preview-video');v.srcObject=stream;v.hidden=false;await v.play().catch(()=>{})}
   else{const C=window.AudioContext||window.webkitAudioContext;if(C){previewAudio=new C();const analyzer=previewAudio.createAnalyser();analyzer.fftSize=256;previewAudio.createMediaStreamSource(stream).connect(analyzer);await previewAudio.resume();const data=new Uint8Array(analyzer.fftSize);const tick=()=>{if(seq!==previewSerial||!previewStreams.has('audio'))return;analyzer.getByteTimeDomainData(data);const rms=Math.sqrt(data.reduce((v,x)=>v+((x-128)/128)**2,0)/data.length);$m('mtg-preview-meter').value=Math.min(100,rms*300);previewFrame=requestAnimationFrame(tick)};tick()}}
   if(seq===previewSerial&&previewDialog.open){b.dataset.mtgLabel=kind==='video'?'Stop camera test':'Stop microphone test';paintButton(b);b.setAttribute('aria-pressed','true');text($m('mtg-preview-error'),'')}
  }catch{
   if(seq===previewSerial&&previewDialog.open){
    text($m('mtg-preview-error'),tr('Device test failed'));
    previewStreams.get(kind)?.getTracks().forEach(track=>track.stop());
    previewStreams.delete(kind);
    if(kind==='audio')stopPreviewAudio();
   }
  }
  finally{b.disabled=false}
 }
 async function openPrejoin(next=null,hint=''){
  if(previewDialog.open)return;stopPreview();previewNext=next;loadDeviceChoices();text($m('mtg-preview-error'),'');text($m('mtg-preview-hint'),tr(hint||'Local test only'));$m('mtg-preview-join').hidden=!next;previewDialog.showModal();
  try{await devices($m('mtg-preview-devices'))}catch(e){text($m('mtg-preview-error'),tr(e.message))}updateNetwork()
 }
 async function testSpeaker(){
  const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error(tr('Device test failed'));
  const ctx=new Audio();speakerTest=ctx;
  try{if(deviceChoices.audiooutput&&typeof ctx.setSinkId==='function')await ctx.setSinkId(deviceChoices.audiooutput);if(speakerTest!==ctx||!previewDialog?.open)return;await ctx.resume();if(speakerTest!==ctx||!previewDialog.open)return;const o=ctx.createOscillator(),gain=ctx.createGain();o.frequency.value=440;gain.gain.value=0.025;o.connect(gain);gain.connect(ctx.destination);o.start();o.stop(ctx.currentTime+0.8);await Promise.race([new Promise(r=>o.onended=r),new Promise(r=>setTimeout(r,1500))]);if(previewDialog?.open&&speakerTest===ctx)text($m('mtg-preview-error'),tr('Test tone finished'))}
  finally{if(ctx.state!=='closed')await ctx.close().catch(()=>{});if(speakerTest===ctx)speakerTest=null}
 }
 function updateNetwork(){const q=roomSDK?.localParticipant?.connectionQuality||'unknown';if($m('mtg-preview-network'))text($m('mtg-preview-network'),tr('Network')+': '+tr(navigator.onLine?'Online':'Offline')+(roomSDK?' · '+tr('Connection quality')+': '+q:''))}

 function status(s){mediaStatus=s;if($m('mtg-media-status'))text($m('mtg-media-status'),tr(s))}
 let refreshError=false;
 function paintMeetingError(target){
  if(!target)return;target.replaceChildren();
  if(lastError)target.append(el('span','',lastError));
  if(lastError&&refreshError){
   const retry=btn('Retry',async()=>{retry.disabled=true;try{await refresh(false)}finally{if(retry.isConnected)retry.disabled=false}},'subtle-button mtg-read-retry');
   target.append(retry)
  }
 }
 function error(e,readOnly=false){
  lastError=tr(e?.message||String(e));refreshError=readOnly&&![401,403,404].includes(e?.status);
  paintMeetingError($m('mtg-error'));paintMeetingError($m('mtg-center-error'));
  if(panel?.hidden&&center?.hidden)notify(lastError)
 }
 async function act(fn){try{await fn()}catch(e){error(e)}}
 async function meetingApi(path,method='GET',data){try{return await api(path,method,data,{signal:AbortSignal.timeout(15000)})}catch(e){if(e.name==='TimeoutError'||e.name==='AbortError')throw Error('Meeting connection timed out');throw e}}
 function mediaAddress(grant){
  // Only the explicitly configured LAN endpoint matching this exact page origin
  // can replace the canonical Tailnet URL. Never accept a query-supplied URL.
  const target=new URL(grant.url);
  if(grant.lanUrl){const local=new URL(grant.lanUrl);if(local.protocol==='wss:'&&local.origin===grant.lanUrl&&local.origin.replace(/^wss:/,'https:')===location.origin)return local.origin}
  return target.origin
 }

 function isoTime(x){return x?new Date(x).toLocaleString(lang(),{dateStyle:'short',timeStyle:'short'}):''}
 function localDatetime(ms){const d=new Date(ms);return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,16)}
 function currentChat(){return rooms.find(x=>x.id===room)}
 function meetingName(m){if(!m)return tr('Meetings');return m.kind==='call'?(rooms.find(x=>x.id===m.room_id)?.name||m.title):m.title}
 function elapsed(m){const d=Math.max(0,Math.floor((Date.now()-new Date(m?.started_at||Date.now()).getTime())/1000));return [Math.floor(d/3600),Math.floor(d/60)%60,d%60].map(n=>String(n).padStart(2,'0')).join(':').replace(/^00:/,'')}
 function updateClock(){if($m('mtg-clock'))text($m('mtg-clock'),detail?.state==='active'&&detail.started_at?elapsed(detail):'')}
 function hidePopover(id){const e=$m(id);if(e)e.hidden=true;if(id==='mtg-call-menu')$m('mtg-call-menu-toggle')?.setAttribute('aria-expanded','false');if(id==='mtg-layout-menu')$m('mtg-layout')?.setAttribute('aria-expanded','false')}
 function togglePopover(id,anchor){const e=$m(id),open=e.hidden;hidePopover('mtg-call-menu');hidePopover('mtg-layout-menu');hidePopover('mtg-share-menu');if(!open)return;e.hidden=false;const b=anchor.getBoundingClientRect();e.style.left=Math.max(4,Math.min(b.right-e.offsetWidth,innerWidth-e.offsetWidth-4))+'px';e.style.top=Math.min(b.bottom+5,innerHeight-e.offsetHeight-4)+'px';anchor.setAttribute('aria-expanded','true');e.querySelector('button')?.focus({preventScroll:true})}
 function syncChatEntry(){const r=currentChat(),b=$m('mtg-call-menu-toggle');if(!b)return;b.hidden=!r||!['direct','group'].includes(r.kind);const label=r?.kind==='group'?'Video call':'Call';if(b.dataset.mtgLabel!==label){b.dataset.mtgLabel=label;b.dataset.mtgIcon=r?.kind==='group'?'video':'audio';paintButton(b)}b.setAttribute('aria-haspopup',r?.kind==='group'?'false':'menu');hidePopover('mtg-call-menu');renderRoomCard()}
 function renderRoomCard(){const el=$m('mtg-room-card');if(!el)return;const m=list.find(x=>x.room_id===room&&['ringing','active'].includes(x.state)&&!['removed','denied','declined','missed'].includes(x.my_state));const sig=JSON.stringify([m?.id,m?.state,m?.my_state,lang(),room]);if(sig===roomCardSignature)return;roomCardSignature=sig;el.replaceChildren();el.hidden=!m;if(!m)return;const copy=document.createElement('div');copy.className='mtg-room-copy';copy.append(textNode('strong','',meetingName(m)),textNode('span','note',tr(m.state)+' · '+(m.kind==='call'?tr('Call'):tr('Meetings'))));el.append(glyph(m.mode==='audio'?'audio':'video'),copy,btn(m.state==='ringing'&&m.my_state==='invited'?'Accept':'Join',async()=>{if(!await chooseMeeting(m.id))return;if(m.state==='ringing'&&m.my_state==='invited')await action('accept',{},true);else if(detail?.state==='active'&&detail.my_state!=='admitted')await openPrejoin(()=>action('join',{},true));else if(detail?.state==='active')await connect()},'subtle-button'))}

 function detailSignature(d){if(!d)return '';return JSON.stringify({...d,attendance:(d.attendance||[]).map(({user_id,sessions,connected})=>({user_id,sessions,connected}))})}
 function live(){return detail&&['ringing','active','scheduled'].includes(detail.state)}
 function mine(){return detail?.my_state==='admitted'}
 function manager(){return ['host','cohost'].includes(detail?.my_role)}
 function endMedia(){disposeBoard();if(archiveDialog?.open)archiveDialog.close();desiredConnection=false;retryCount=0;retryAt=0;stopPreview();resetChat();localSeq++;connecting=false;connectionId=null;connectionGeneration=0;const r=roomSDK;roomSDK=null;if(r){for(const v of attached.values())try{v.track.detach(v.element)}catch{}attached.clear();void r.disconnect().catch(()=>{});}mediaGrid?.replaceChildren();mediaAudio?.replaceChildren();status('Media disconnected');pinned=null;previousShare=false;layoutOrder=[];hideMuted=false;shareWidth=78;updateNetwork()}
 async function sdk(){
  if(window.LivekitClient)return window.LivekitClient;
  if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{const s=document.createElement('script'),timeout=setTimeout(()=>{s.remove();reject(Error('Meeting connection timed out'))},10000);s.src='/ui/v018/livekit-client.umd.js';s.onload=()=>{clearTimeout(timeout);window.LivekitClient?resolve(window.LivekitClient):reject(Error('Meeting SDK unavailable'))};s.onerror=()=>{clearTimeout(timeout);s.remove();reject(Error('Meeting SDK unavailable'))};document.head.append(s)}).catch(e=>{sdkPromise=null;throw e});
  return sdkPromise
 }
 function renderMedia(){
  if(!roomSDK||!mediaGrid)return;
  const participants=[roomSDK.localParticipant,...roomSDK.remoteParticipants.values()],desired=new Map(),allTiles=new Map([...mediaGrid.children].map(x=>[x.dataset.identity,x]));
  const active=roomSDK.activeSpeakers?.[0]?.identity;
  let shareIdentity=null;
  function tileFor(p,id,isShare=false){
   let tile=allTiles.get(id);
   if(!tile){tile=el('article','mtg-tile');tile.dataset.identity=id;tile.append(el('div','mtg-visual'),el('div','mtg-tile-name'),iconBtn('Pin video','pin','',async()=>{pinned=pinned===id?null:id;renderMedia()}));tile.lastElementChild.classList.add('mtg-tile-pin');
    const grip=el('button','mtg-tile-grip','⋮⋮');grip.type='button';grip.draggable=true;grip.title=tr('Move participant');grip.setAttribute('aria-label',tr('Move participant'));grip.ondragstart=e=>{e.dataTransfer.setData('application/x-dice-meeting-tile',id);e.dataTransfer.effectAllowed='move'};
    grip.onkeydown=e=>{if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();const i=layoutOrder.indexOf(id),j=i+(e.key==='ArrowLeft'?-1:1);if(j>=0&&j<layoutOrder.length){[layoutOrder[i],layoutOrder[j]]=[layoutOrder[j],layoutOrder[i]];renderMedia();grip.focus()}}};
    tile.append(grip);tile.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-dice-meeting-tile')){e.preventDefault();e.dataTransfer.dropEffect='move'}};
    tile.ondrop=e=>{const from=e.dataTransfer.getData('application/x-dice-meeting-tile');if(!from||!layoutOrder.includes(from)||from===id)return;e.preventDefault();const at=layoutOrder.indexOf(id);layoutOrder=layoutOrder.filter(x=>x!==from);layoutOrder.splice(at,0,from);renderMedia()};
    tile.ondblclick=()=>{pinned=pinned===id?null:id;renderMedia()};mediaGrid.append(tile)}
   allTiles.delete(id);tile.classList.toggle('speaking',!isShare&&p.isSpeaking===true);
   tile.classList.toggle('local',p.isLocal&&!isShare);tile.classList.toggle('shared',isShare);
   const label=tile.querySelector('.mtg-tile-name');label.replaceChildren();
   if(!isShare&&!p.isMicrophoneEnabled){const g=glyph('micOff');g.classList.add('muted-icon');label.append(g)}
   label.append(el('span','',(p.name||p.identity)+(p.isLocal?' · '+tr('You'):'')+(isShare?' · '+tr('Screen sharing'):'')));
   const pin=tile.querySelector('.mtg-tile-pin');pin.dataset.mtgLabel=pinned===id?'Unpin':'Pin video';pin.setAttribute('aria-pressed',String(pinned===id));paintButton(pin);
   return tile
  }
  function videoIn(tile,p,video,isShare){
   const visual=tile.querySelector('.mtg-visual');visual.classList.toggle('screen',isShare);
   if(video){desired.set(tile.dataset.identity+'|'+video.trackSid,{track:video.track,container:visual,kind:'video',local:p.isLocal});visual.querySelector('.mtg-placeholder')?.remove()}
   else if(!visual.querySelector('.mtg-placeholder')){
    let avatar;if(p.isLocal&&person)avatar=makeAvatar(person.id,person.name,'avatar mtg-placeholder');else{const matches=(detail?.members||[]).filter(x=>x.name===p.name);avatar=matches.length===1?makeAvatar(matches[0].user_id,p.name,'avatar mtg-placeholder'):el('span','mtg-placeholder',initials(p.name||'?'))}
    visual.append(avatar)
   }
   tile.dataset.hasVideo=video?'true':'false'
  }
  for(const p of participants){
   const allPubs=[...p.trackPublications.values()],pubs=allPubs.filter(x=>x.track&&!x.isMuted);
   const cam=pubs.find(x=>x.source==='camera'),share=allPubs.find(x=>x.source==='screen_share'&&(x.track||x.isMuted));
   if(!(p.isLocal&&hideOwn)&&(!hideMuted||p.isLocal||p.isMicrophoneEnabled||cam||share)){const tile=tileFor(p,p.identity);videoIn(tile,p,cam,false)}
   if(share){shareIdentity=p.identity+'|screen';const tile=tileFor(p,shareIdentity,true);videoIn(tile,p,share.isMuted||!share.track?null:share,true);if(share.isMuted){const visual=tile.querySelector('.mtg-visual');visual.querySelector('.mtg-placeholder')?.remove();visual.append(el('span','mtg-placeholder mtg-share-paused-label',tr('Sharing paused')))}tile.classList.toggle('share-paused',!!share.isMuted)}
   for(const pub of pubs)if(pub.kind==='audio'&&!p.isLocal)desired.set(p.identity+'|'+pub.trackSid,{track:pub.track,container:mediaAudio,kind:'audio',local:false})
  }
  for(const [key,old] of attached){const want=desired.get(key);if(!want||want.track!==old.track||want.container!==old.container){try{old.track.detach(old.element)}catch{}old.element.remove();attached.delete(key)}}
  for(const [key,want] of desired){if(attached.has(key))continue;const node=document.createElement(want.kind);node.autoplay=true;node.playsInline=true;node.muted=want.local;want.container.append(node);want.track.attach(node);attached.set(key,{track:want.track,element:node,container:want.container})}
  for(const tile of allTiles.values())tile.remove();
  const present=[...mediaGrid.children].map(t=>t.dataset.identity);
  layoutOrder=layoutOrder.filter(id=>present.includes(id));for(const id of present)if(!layoutOrder.includes(id))layoutOrder.push(id);
  if(present.join('|')!==layoutOrder.join('|'))for(const id of layoutOrder){const t=[...mediaGrid.children].find(x=>x.dataset.identity===id);if(t)mediaGrid.append(t)}
  const identities=[...mediaGrid.children].map(t=>t.dataset.identity);mediaGrid.style.setProperty('--mtg-share-width',shareWidth+'%');
  if(pinned&&!identities.includes(pinned))pinned=null;
  if(!!shareIdentity!==previousShare){if(shareIdentity)view='side';else if(view==='side')view='gallery';previousShare=!!shareIdentity}
  const n=identities.length,cols=n===1?1:n<=4?2:n<=9?3:4;
  const focus=pinned||shareIdentity||(active&&identities.includes(active)?active:null)||identities.find(id=>id!==roomSDK.localParticipant.identity)||identities[0];
  const effective=pinned&&view==='gallery'?'speaker':view;
  mediaGrid.style.setProperty('--mtg-cols',String(cols));mediaGrid.style.setProperty('--mtg-rows',String(Math.ceil(n/cols)||1));mediaGrid.style.setProperty('--mtg-other-count',String(Math.max(1,n-1)));mediaGrid.dataset.layout=effective;
  for(const tile of mediaGrid.children){tile.classList.toggle('featured',tile.dataset.identity===focus);tile.classList.toggle('pinned',tile.dataset.identity===pinned)}
  updateControls()
 }
 function updateControls(){
  const p=roomSDK?.localParticipant;
  for(const [id,on,k,off] of [['mtg-mic',p?.isMicrophoneEnabled,'mic','micOff'],['mtg-camera',p?.isCameraEnabled,'video','videoOff'],['mtg-share',!!sharePublication(),'share','share']]){
   const b=$m(id);if(b){b.disabled=!p||connecting||(id==='mtg-share'&&detail?.sharing==='hosts'&&!manager())||(id==='mtg-share'&&!!detail?.share_owner_id&&detail.share_owner_id!==person?.id);b.setAttribute('aria-pressed',String(!!on));b.classList.toggle('off',!on&&id!=='mtg-share');const kind=on?k:off;if(b.dataset.mtgIcon!==kind){b.dataset.mtgIcon=kind;paintButton(b)}if(id==='mtg-share'){const l=on?'Stop sharing':'Share screen';if(b.dataset.mtgLabel!==l){b.dataset.mtgLabel=l;paintButton(b)}}}
  }
  refreshShareMenu();
  if($m('mtg-media-status'))text($m('mtg-media-status'),tr(mediaStatus));
  if($m('mtg-connect'))$m('mtg-connect').hidden=!!p||connecting;
  if($m('mtg-private-default'))$m('mtg-private-default').hidden=!!p;
  if($m('mtg-play-audio'))$m('mtg-play-audio').hidden=!roomSDK||roomSDK.canPlaybackAudio!==false;
  if($m('mtg-intro'))$m('mtg-intro').hidden=!!p&&detail?.state==='active';
  if($m('mtg-layout-menu'))for(const b of $m('mtg-layout-menu').querySelectorAll('[data-layout-value]'))b.setAttribute('aria-pressed',String(b.dataset.layoutValue===view));
  if($m('mtg-hide-own'))$m('mtg-hide-own').checked=hideOwn;if($m('mtg-hide-muted'))$m('mtg-hide-muted').checked=hideMuted;if($m('mtg-share-width'))$m('mtg-share-width').value=String(shareWidth);
  updateClock()
 }

 async function connect(){
  if(!selected||!mine()||detail.state!=='active'||connecting)return;
  if(!window.isSecureContext)throw Error(tr('Media access needs HTTPS or loopback'));
  if(roomSDK&&connectionId===selected&&connectionGeneration===detail.generation)return;
  desiredConnection=true;connecting=true;status('Connecting…');updateControls();
  const mySeq=++localSeq,id=selected;
  if(roomSDK){const prior=roomSDK;roomSDK=null;for(const x of attached.values())try{x.track.detach(x.element)}catch{}attached.clear();mediaGrid.replaceChildren();mediaAudio.replaceChildren();await prior.disconnect().catch(()=>{})}
  let r;
  try{
   const kit=await sdk(),grant=await meetingApi('/api/meetings/'+id+'/token','POST',{});
   if(mySeq!==localSeq||id!==selected)return;
   r=new kit.Room({adaptiveStream:true,dynacast:true,stopLocalTrackOnUnpublish:true,disconnectOnPageLeave:true,videoCaptureDefaults:{resolution:kit.VideoPresets.h720.resolution},audioCaptureDefaults:{echoCancellation:true,noiseSuppression:true,autoGainControl:true},publishDefaults:{simulcast:true,videoCodec:'vp8',screenShareEncoding:{maxBitrate:2500000,maxFramerate:15}}});
   roomSDK=r;connectionId=id;connectionGeneration=grant.generation;
   const E=kit.RoomEvent;
   for(const name of ['TrackSubscribed','TrackUnsubscribed','LocalTrackPublished','LocalTrackUnpublished','ParticipantConnected','ParticipantDisconnected','TrackMuted','TrackUnmuted','ActiveSpeakersChanged','ParticipantNameChanged'])if(E[name])r.on(E[name],()=>{if(roomSDK===r)renderMedia()});
   r.on(E.LocalTrackUnpublished,pub=>{if(roomSDK===r&&pub.source==='screen_share'&&detail?.share_owner_id===person?.id&&!mutating&&!shareTransition)void act(async()=>{disposeBoard();await action('share_release')})});
   if(E.AudioPlaybackStatusChanged)r.on(E.AudioPlaybackStatusChanged,()=>{if(roomSDK===r)updateControls()});
   if(E.ConnectionQualityChanged)r.on(E.ConnectionQualityChanged,()=>{if(roomSDK===r)updateNetwork()});
   if(E.DataReceived)r.on(E.DataReceived,(bytes,p,kind,topic)=>{if(roomSDK===r)chatReceive(bytes,p,topic)});
   r.on(E.Reconnecting,()=>{if(roomSDK===r)status('Reconnecting…')});
   r.on(E.Reconnected,()=>{if(roomSDK===r){status('Connected');renderMedia()}});
   r.on(E.Disconnected,()=>{if(roomSDK===r){status('Media disconnected');disposeBoard();roomSDK=null;connectionGeneration=0;for(const a of attached.values())try{a.track.detach(a.element)}catch{}attached.clear();mediaGrid.replaceChildren();mediaAudio.replaceChildren();updateControls()}});
   await r.connect(mediaAddress(grant),grant.token,{websocketTimeout:10000,peerConnectionTimeout:12000,maxRetries:0});
   if(mySeq!==localSeq||roomSDK!==r){await r.disconnect();return}
   await r.startAudio().catch(()=>{});retryCount=0;retryAt=0;status('Connected');renderMedia();updateNetwork();loadDeviceChoices();if(deviceChoices.audiooutput)await r.switchActiveDevice('audiooutput',deviceChoices.audiooutput).catch(()=>{});
  }catch(e){if(r){await r.disconnect().catch(()=>{});if(roomSDK===r)roomSDK=null}if(mySeq===localSeq){retryCount++;retryAt=Date.now()+Math.min(30000,2000*2**Math.min(retryCount,4));if([401,403,404,409].includes(e.status)||retryCount>=5){desiredConnection=false;connectionId=null}status('Media disconnected');throw e}}
  finally{if(mySeq===localSeq){connecting=false;updateControls()}}
 }
 async function toggle(kind){
  const p=roomSDK?.localParticipant;if(!p)return;
  if(kind==='mic')await p.setMicrophoneEnabled(!p.isMicrophoneEnabled,deviceChoices.audioinput?{deviceId:deviceChoices.audioinput}:undefined);
  if(kind==='camera')await p.setCameraEnabled(!p.isCameraEnabled,deviceChoices.videoinput?{deviceId:deviceChoices.videoinput}:undefined);
  if(kind==='share')await changeShare(async()=>{if(sharePublication()){await stopShare()}else{await action('share_claim');try{await p.setScreenShareEnabled(true,{audio:false})}catch(e){await action('share_release').catch(()=>{});throw e}}});
  renderMedia()
 }
 async function devices(area=$m('mtg-devices')){
  if(!navigator.mediaDevices?.enumerateDevices)throw Error(tr('Media access needs HTTPS or loopback'));
  area.replaceChildren();
  loadDeviceChoices();const all=await navigator.mediaDevices.enumerateDevices();
  for(const kind of ['audioinput','videoinput','audiooutput']){
   const label=el('label','mtg-device-label',tr(kind==='audioinput'?'Microphone':kind==='videoinput'?'Camera':'Speaker output'));label.dataset.deviceKind=kind;const s=el('select');
   const def=el('option','',tr('Default'));def.value='';s.append(def);
   for(const [i,d] of all.filter(x=>x.kind===kind&&x.deviceId).entries()){const o=el('option','',d.label||tr('Default')+' '+(i+1));o.value=d.deviceId;s.append(o)}
   s.value=deviceChoices[kind]||'';s.onchange=()=>void act(async()=>{const chosen=s.value;if(roomSDK)await roomSDK.switchActiveDevice(kind,chosen||'default');deviceChoices[kind]=chosen;storeDeviceChoices();if(previewDialog?.open)stopPreview()});
   label.append(s);area.append(label)
  }
 }
 async function fetchDetail(id){
  if(!id||mutating)return;const epoch=detailEpoch,actor=person?.id,data=await meetingApi('/api/meetings/'+id);
  if(selected!==id||actor!==person?.id||mutating||epoch!==detailEpoch||Number(data.meeting.version)<Number(detail?.version??0))return;const old=detail;detail=data.meeting;if(old?.share_owner_id===person?.id&&detail.share_owner_id!==person?.id){disposeBoard();const pub=sharePublication();if(pub?.track)void roomSDK?.localParticipant.unpublishTrack(pub.track,true).catch(()=>{})}
  if(!old&&detail.mode==='audio')view='speaker';const sig=detailSignature(detail);if(sig!==signature){signature=sig;renderDetail()}
  if(!live()||detail.my_state==='removed'||detail.my_state==='denied'||detail.my_state==='left'){if(roomSDK||connecting||connectionId||desiredConnection){endMedia();hideSession()}}
  else if(detail.state==='active'&&mine()&&desiredConnection&&!connecting&&Date.now()>=retryAt&&(!roomSDK||connectionGeneration!==detail.generation)){void connect().catch(error)}
  if(old?.state==='ringing'&&detail.state==='active'&&detail.kind==='call'&&mine()&&desiredConnection&&!roomSDK&&!connecting&&Date.now()>=retryAt)void connect().catch(error)
 }
 async function chooseMeeting(id){
  if(mutating){if(selected===id)return false;throw Error('Another meeting operation is pending')}
  if((connectionId||desiredConnection)&&selected!==id&&live())throw Error('Leave the current meeting first');
  const seq=++selectSerial,epoch=detailEpoch,actor=person?.id,data=await meetingApi('/api/meetings/'+id);if(seq!==selectSerial||person?.id!==actor||mutating||epoch!==detailEpoch)return false;
  if(selected!==id){resetChat(id);layoutOrder=[];hideMuted=false;shareWidth=78;retryCount=0;retryAt=0;pinned=null;hideOwn=false;view=data.meeting.mode==='audio'?'speaker':'gallery';previousShare=false}
  detailEpoch++;selected=id;detail=data.meeting;signature=detailSignature(detail);lastError='';openPanel();renderDetail();return true
 }
 async function action(name,data={},joinAfter=false){
  if(!selected)return;
  if(mutating){if(pendingAction===name&&['accept','join','decline','end','cancel','leave'].includes(name))return;throw Error('Another meeting operation is pending')}
  if(name==='accept'&&detail?.state==='active'&&mine())return;
  mutating=true;pendingAction=name;detailEpoch++;lastError='';
  const actionId=selected,actor=person?.id,quiet=['accept','decline','end','cancel','leave'].includes(name);if(quiet)suppressSound(actionId);
  let joining=false,response=null;
  renderDetail();renderRing();
  try{
   response=await meetingApi('/api/meetings/'+actionId,'POST',{action:name,...data});
   if(person?.id!==actor||selected!==actionId)return;
   detail=response.meeting;signature=detailSignature(detail);
   list=list.map(m=>m.id===detail.id?detail:m);syncCallSound();
   if(response.cleanup_pending)status('Reconnecting…');
   if(['leave','end','cancel','decline'].includes(name)){endMedia();hideSession()}
   if(joinAfter&&detail.state==='active'&&mine()){desiredConnection=true;retryCount=0;retryAt=0;joining=true}
  }catch(e){if(quiet){soundSuppressed.delete(actionId);syncCallSound()}void refresh(false);throw e}
  finally{
   mutating=false;pendingAction=null;detailEpoch++;
   if(person?.id===actor&&selected===actionId){renderDetail();renderRing()}
  }
  // The database action is complete. Media negotiation is independent and
  // must not hold the action guard or keep the old ringing controls visible.
  const mediaWork=joining?connect().catch(error):null;
  void refresh(false);if(response?.warning)notify(tr(response.warning));if(mediaWork)await mediaWork
 }
 async function create(mode,scheduled=false,roomId=null,forceMeeting=false){
  const r=roomId?rooms.find(x=>x.id===roomId):currentChat();if(!r)throw Error(tr('Choose a chat first'));
  if(connectionId||connecting||desiredConnection&&live())throw Error('Leave the current meeting first');
  const title=scheduled?($m('mtg-title').value.trim()||r.name):r.name;
  const starts=scheduled?new Date($m('mtg-start-time').value).toISOString():null;
  const data={operation_id:crypto.randomUUID(),room_id:r.id,title,kind:scheduled||forceMeeting||r.kind!=='direct'?'meeting':'call',mode,...(starts?{starts_at:starts}:{}),lobby:scheduled&&$m('mtg-lobby').checked};
  const response=await meetingApi('/api/meetings','POST',data);detailEpoch++;
  selected=response.meeting.id;resetChat(selected);layoutOrder=[];hideMuted=false;shareWidth=78;retryCount=0;retryAt=0;detail=response.meeting;signature=detailSignature(detail);lastError='';pinned=null;hideOwn=false;view=mode==='audio'?'speaker':'gallery';previousShare=false;openPanel();renderDetail();
  // Starting a meeting does not activate microphone or camera. Joining is explicit.
  list=[detail,...list.filter(m=>m.id!==detail.id)];
  if(!scheduled){desiredConnection=true;lastMeetingList=Date.now();syncCallSound();if(detail.state==='active')await connect().catch(error)}
  $m('mtg-schedule-form').hidden=true;await refresh(false)
 }
 function openPanel(){previousFocus=document.activeElement;panel.hidden=false;minimized=false;panel.classList.remove('minimized');toggleSide(null);renderList();renderDetail()}
 function minimize(){hidePopover('mtg-share-menu');minimized=!minimized;panel.classList.toggle('minimized',minimized);const b=$m('mtg-minimize');b.setAttribute('aria-expanded',String(!minimized));b.dataset.mtgLabel=minimized?'Restore':'Minimize';b.dataset.mtgIcon=minimized?'restore':'min';paintButton(b);hidePopover('mtg-layout-menu')}
 function hideSession(){hidePopover('mtg-share-menu');if(previewDialog?.open){previewNext=null;previewDialog.close()}panel.hidden=true;minimized=false;panel.classList.remove('minimized');toggleSide(null);hidePopover('mtg-layout-menu');if(center?.hidden)previousFocus?.focus({preventScroll:true})}
 function closePanel(){if(roomSDK||connecting||detail?.state==='ringing'){if(!minimized)minimize();return}desiredConnection=false;retryCount=0;retryAt=0;hideSession()}
 function positionCenter(){if(!center)return;const rail=document.querySelector('.rail'),b=rail.getBoundingClientRect();center.style.left=(innerWidth>680&&b.width&&b.right<innerWidth-200?b.right+6:0)+'px'}
 function fillRoomPicker(){const s=$m('mtg-room-picker'),wanted=s.value||room;s.replaceChildren();for(const r of rooms.filter(r=>['direct','group'].includes(r.kind))){const o=el('option','',r.name);o.value=r.id;s.append(o)}if([...s.options].some(x=>x.value===wanted))s.value=wanted;else if([...s.options].some(x=>x.value===room))s.value=room;const disabled=!s.options.length;$m('mtg-start-new').disabled=disabled;$m('mtg-schedule-new').disabled=disabled}
 function setCenterCoveredAppInert(active){
  const app=$m('app');
  if(active){
   if(!centerInertSnapshot)centerInertSnapshot=[...app.children].filter(el=>!el.classList.contains('rail')).map(el=>[el,el.inert]);
   for(const [el] of centerInertSnapshot)if(el.isConnected)el.inert=true;
   return
  }
  if(!centerInertSnapshot)return;
  for(const [el,wasInert] of centerInertSnapshot)if(el.isConnected)el.inert=wasInert;
  centerInertSnapshot=null
 }
 function openCenter(){
  const wasHidden=center.hidden;
  if(wasHidden){centerPreviousFocus=document.activeElement;previousFocus=centerPreviousFocus;setCenterCoveredAppInert(true)}
  center.hidden=false;positionCenter();if(roomSDK&&!minimized)minimize();for(const b of document.querySelectorAll('.rail-menu button[aria-current]'))b.removeAttribute('aria-current');$m('mtg-open').setAttribute('aria-current','page');fillRoomPicker();listSignature='';renderList();text($m('mtg-center-error'),'');if(wasHidden)$m('mtg-history-open')?.focus({preventScroll:true})
 }
 function hideCenter(restoreFocus=false){
  if(!center||center.hidden)return;
  if(historyDialog?.open)historyDialog.close();if(deviceDialog?.open)deviceDialog.close();center.hidden=true;setCenterCoveredAppInert(false);$m('mtg-open').removeAttribute('aria-current');($m('nav-'+$m('app').dataset.nav)??$m('nav-messages')).setAttribute('aria-current','page');
  const target=centerPreviousFocus;centerPreviousFocus=null;if(restoreFocus&&target?.isConnected&&!target.inert)target.focus({preventScroll:true})
 }
 function toggleSide(which){side=which===side?null:which;const aside=$m('mtg-side');if(!aside)return;aside.hidden=!side;for(const [k,id] of [['participants','mtg-participants'],['security','mtg-security'],['devices','mtg-devices'],['recording','mtg-recording'],['chat','mtg-chat']])$m(id).hidden=side!==k;for(const [k,id] of [['participants','mtg-participants-toggle'],['security','mtg-security-toggle'],['devices','mtg-devices-toggle'],['recording','mtg-record-toggle'],['chat','mtg-chat-toggle']])$m(id)?.setAttribute('aria-pressed',String(side===k));if(side){text($m('mtg-side-title'),tr(({participants:'Participants',security:'Security',devices:'Devices',recording:'Recording',chat:'Meeting chat'})[side]));if(side==='devices')void act(devices)}}
 function renderList(){
  if(!center||center.hidden)return;
  if(historyDialog?.open)renderHistory();
  const area=$m('mtg-list'),sig=JSON.stringify(list)+'|'+lang()+'|'+selected;
  if(listSignature===sig)return;listSignature=sig;const focused=document.activeElement?.closest('.mtg-list-item')?.dataset.meetingId,scroll=area.scrollTop;area.replaceChildren();
  const terminalStates=['ended','cancelled','declined','missed'];
  for(const [key,group] of [['Ongoing',list.filter(m=>['ringing','active'].includes(m.state))],['Upcoming',list.filter(m=>m.state==='scheduled')],['History',list.filter(m=>terminalStates.includes(m.state))]]){
   if(!group.length&&key!=='History')continue;
   const section=el('section','mtg-list-section');section.append(el('h3','mtg-section',tr(key)));
   if(!group.length)section.append(el('p','mtg-empty',tr('No meetings')));
   for(const m of group){const b=el('button','mtg-list-item');b.type='button';b.dataset.meetingId=m.id;b.classList.toggle('current',selected===m.id);b.setAttribute('aria-pressed',String(selected===m.id));b.dataset.state=m.state;const sym=el('span','mtg-list-symbol '+(m.state==='active'?'ongoing':''));sym.append(glyph(m.mode==='audio'?'audio':'video'));const copy=el('span','mtg-list-copy');copy.append(el('strong','',meetingName(m)),el('span','note',tr(m.state)+' · '+isoTime(m.starts_at||m.created_at)));b.append(sym,copy);if(m.state==='active')b.append(el('span','mtg-join-tag',tr('Join')));b.onclick=()=>void act(()=>chooseMeeting(m.id));section.append(b)}area.append(section)
  }
  area.scrollTop=scroll;if(focused)[...area.querySelectorAll('.mtg-list-item')].find(b=>b.dataset.meetingId===focused)?.focus({preventScroll:true})
 }

 function recentHistory(){return list.filter(m=>['ended','cancelled','declined','missed'].includes(m.state))}
 function organizerName(id){return id===person?.id?person.name:historyNames.get(id)||people.find(x=>x.id===id)?.name||id}
 function renderHistory(){
  if(!historyDialog?.open)return;
  const source=recentHistory(),organizer=$m('mtg-history-organizer'),query=$m('mtg-history-query'),out=$m('mtg-history-results');
  const hosts=[...new Set(source.map(m=>m.host_id))].map(id=>[id,organizerName(id)]).sort((a,b)=>a[1].localeCompare(b[1],lang()));
  const optionSig=JSON.stringify([hosts,lang()]);
  if(organizer.dataset.sig!==optionSig){const prev=organizer.value;organizer.replaceChildren();const all=el('option','',tr('All organizers'));all.value='';organizer.append(all);for(const [id,name] of hosts){const o=el('option','',name);o.value=id;organizer.append(o)}organizer.value=hosts.some(x=>x[0]===prev)?prev:'';organizer.dataset.sig=optionSig}
  const q=query.value.trim().normalize('NFKC').toLocaleLowerCase(),h=organizer.value;
  const sig=JSON.stringify([source,hosts,q,h,lang()]);
  if(sig===historySignature)return;historySignature=sig;out.replaceChildren();
  const rows=source.filter(m=>(!h||m.host_id===h)&&(!q||[meetingName(m),m.title,m.id,organizerName(m.host_id)].some(v=>String(v||'').normalize('NFKC').toLocaleLowerCase().includes(q))));
  if(!rows.length){out.append(el('p','mtg-empty',tr('No matching meetings')));return}
  for(const m of rows){
   const row=el('button','mtg-list-item');row.type='button';row.dataset.historyId=m.id;row.dataset.organizerId=m.host_id;
   const symbol=el('span','mtg-list-symbol');symbol.append(glyph(m.mode==='audio'?'audio':'video'));
   const copy=el('span','mtg-list-copy');copy.append(el('strong','',meetingName(m)),el('span','note',organizerName(m.host_id)+' · '+tr(m.state)+' · '+isoTime(m.started_at||m.created_at)));
   row.append(symbol,copy);row.onclick=()=>void act(async()=>{historyDialog.close();await chooseMeeting(m.id)});out.append(row)
  }
 }
 async function openExpand(d){
  if(!d.capabilities?.expand_call||d.kind!=='call'||d.my_role!=='host')return;
  expandingMeeting=d.id;const list=await api('/api/people');if(detail?.id!==d.id||detail.state!=='active')return;
  const eligible=(list.people||[]).filter(x=>x.id!==person.id&&!d.members.some(m=>m.user_id===x.id)),select=$m('mtg-expand-user');select.replaceChildren();
  for(const x of eligible){const o=el('option','',x.name);o.value=x.id;select.append(o)}
  $m('mtg-expand-title').value=tr('Group meeting');$m('mtg-expand-submit').disabled=!eligible.length;text($m('mtg-expand-error'),'');expandDialog.showModal()
 }
 async function openScheduleEdit(d){
  const dialog=$m('mtg-edit-dialog');editingSchedule={id:d.id,version:d.version};$m('mtg-edit-title').value=d.title;$m('mtg-edit-time').value=localDatetime(Date.parse(d.starts_at));$m('mtg-edit-lobby').checked=!!d.lobby;text($m('mtg-edit-error'),'');dialog.showModal()
 }
 function createHomeDialog(id,title){
  const d=el('dialog','mtg-home-dialog');d.id=id;d.setAttribute('aria-labelledby',id+'-title');
  const head=el('header','mtg-dialog-header'),h=el('h2','',tr(title));h.id=id+'-title';h.dataset.mtgDialogTitle=title;
  head.append(h,iconBtn('Close','close','',async()=>d.close()));d.append(head);
  d.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();d.close()}});document.body.append(d);return d
 }
 async function openHistory(){
  if(!historyDialog.open){$m('mtg-history-query').value='';$m('mtg-history-organizer').value='';historySignature='';historyDialog.showModal()}
  renderHistory();$m('mtg-history-query').focus();
  try{const data=await api('/api/people');historyNames=new Map((data.people||[]).map(x=>[x.id,x.name]));if(historyDialog.open)renderHistory()}catch{}
 }
 let settingsRequest=0;
 async function settingsTab(which){
  const area=$m('mtg-home-devices'),panel=$m('mtg-settings-content');
  const request=++settingsRequest;
  for(const tab of $m('mtg-settings-nav').querySelectorAll('[role="tab"]')){
   const selected=tab.dataset.tab===which;
   tab.setAttribute('aria-selected',String(selected));
   tab.tabIndex=selected?0:-1;
   if(selected)panel.setAttribute('aria-labelledby',tab.id);
  }
  $m('mtg-settings-heading').textContent=tr(({general:'General',audio:'Audio',video:'Video'})[which]);
  $m('mtg-settings-general').hidden=which!=='general';area.hidden=which==='general';
  area.replaceChildren();area.removeAttribute('aria-busy');
  if(which==='general')return;
  area.setAttribute('aria-busy','true');
  const next=el('div');
  const isCurrent=()=>request===settingsRequest&&deviceDialog.open;
  try{
   await devices(next);
   if(!isCurrent())return;
   for(const label of next.querySelectorAll('label'))label.hidden=which==='audio'?label.dataset.deviceKind==='videoinput':label.dataset.deviceKind!=='videoinput';
   area.replaceChildren(...next.children);
  }catch(e){
   if(isCurrent()){
    const message=el('p','note',tr(e.message));message.setAttribute('role','alert');area.replaceChildren(message);
   }
  }finally{if(isCurrent())area.removeAttribute('aria-busy')}
 }
 function handleMeetingSettingsTabKey(event){
  if(event.altKey||event.ctrlKey||event.metaKey||event.isComposing||!['ArrowUp','ArrowDown','Home','End'].includes(event.key))return;
  const tabs=[...event.currentTarget.querySelectorAll('[role="tab"]')],index=tabs.indexOf(event.target);
  if(index<0)return;
  const next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowUp'?-1:1)+tabs.length)%tabs.length;
  event.preventDefault();
  const tab=tabs[next];
  void settingsTab(tab.dataset.tab);
  tab.focus({preventScroll:true});
 }
 async function openHomeSettings(which='audio'){
  if(!person||!token)return;
  const opening=!deviceDialog.open;
  if(opening)deviceDialog.showModal();
  const pending=settingsTab(which);
  if(opening)$m('mtg-settings-tab-'+which).focus({preventScroll:true});
  await pending;
 }
 function renderRing(){
  const m=callRows().find(x=>x.my_state==='invited');syncCallSound();
  renderReminder();
  const occupied=!!(mutating||roomSDK||connecting||desiredConnection&&live());const sig=(m?.id||'')+'|'+lang()+'|'+occupied;
  if(sig===ringSignature)return;ringSignature=sig;ring.replaceChildren();ring.hidden=!m;
  if(!m)return;
  const box=el('div','mtg-incoming-copy'),name=meetingName(m);box.append(el('strong','',name),el('p','note',tr(m.mode==='audio'?'Audio call':'Video call')+' · '+tr(occupied?'Already in a meeting':'Incoming call')));ring.append(makeAvatar(m.host_id,name,'avatar mtg-incoming-avatar'),box,
   toolBtn('Decline','end','mtg-decline-incoming',async()=>{suppressSound(m.id);try{const r=await api('/api/meetings/'+m.id,'POST',{action:'decline'});list=list.map(x=>x.id===m.id?r.meeting:x);renderRing();await refresh(false)}catch(e){soundSuppressed.delete(m.id);syncCallSound();throw e}},'mtg-ring-decline'),
   toolBtn('Accept',m.mode==='audio'?'audio':'video','mtg-accept-incoming',async()=>{if(roomSDK||connecting||desiredConnection&&live())throw Error(tr('Already in a meeting'));if(await chooseMeeting(m.id))await action('accept',{},true)},'mtg-ring-accept'));$m('mtg-accept-incoming').disabled=occupied;$m('mtg-decline-incoming').disabled=mutating;
  const soundNote=el('div','mtg-ring-sound');soundNote.append(el('span','note'));soundNote.firstElementChild.id='mtg-ring-sound-hint';soundNote.append(btn('Enable call sound',async()=>{prepareCallAudio();syncCallSound()},'subtle-button','mtg-ring-enable-sound'),btn('Silence ringtone',async()=>suppressSound(m.id,true),'subtle-button','mtg-ring-silence'));box.append(soundNote);updateSoundUI();
  if(!notificationSeen.has(m.id)){notificationSeen.add(m.id);
   if('Notification' in window&&Notification.permission==='granted'&&document.hidden){
    const k='dice.mtg.notified.'+person.id+'.'+m.id;try{if(!localStorage.getItem(k)){localStorage.setItem(k,String(Date.now()));const n=new Notification(tr('Incoming call'),{body:meetingName(m),tag:m.id});n.onclick=()=>{window.focus();n.close()};setTimeout(()=>{try{localStorage.removeItem(k)}catch{}},90000)}}catch{}
   }
  }
 }
 function renderDetail(){
  if(!panel)return;
  const d=detail;const header=$m('mtg-detail-title');text(header,d?meetingName(d):tr('Meetings'));text($m('mtg-heading'),d?meetingName(d):tr('Meeting details'));
  text($m('mtg-state'),d?tr(d.state):'');
  const actions=$m('mtg-actions'),exits=$m('mtg-exit-actions'),members=$m('mtg-participants'),security=$m('mtg-security'),records=$m('mtg-recording');for(const el of [actions,exits,members,security,records])el.replaceChildren();paintMeetingError($m('mtg-error'));
  if(!d){renderArchives(null);panel.dataset.surface='details';$m('mtg-stage').hidden=true;$m('mtg-toolbar').hidden=true;return}
  const active=d.state==='active',inMeeting=active&&mine(),ringing=d.state==='ringing';
  panel.dataset.surface=inMeeting||ringing?'meeting':'details';$m('mtg-stage').hidden=!inMeeting;
  $m('mtg-toolbar').hidden=!inMeeting&&!ringing;
  $m('mtg-media-tools').hidden=!inMeeting;
  $m('mtg-layout').hidden=!inMeeting;$m('mtg-copy-id').hidden=!active;
  $m('mtg-security-toggle').hidden=!manager()||!inMeeting;
  $m('mtg-record-toggle').hidden=!d.recording_available||!inMeeting;
  $m('mtg-close').hidden=inMeeting||ringing;
  $m('mtg-intro-avatar').replaceChildren(makeAvatar(d.kind==='call'?(d.members.find(p=>p.user_id!==person?.id)?.user_id||d.host_id):d.room_id,meetingName(d),'avatar mtg-intro-picture'));
  text($m('mtg-intro-state'),ringing?(d.my_role==='host'?tr('Calling…'):tr('Incoming call')):active&&d.my_state==='pending'?tr('Waiting for approval'):tr(d.state));
  $m('mtg-intro').hidden=!!roomSDK&&inMeeting;
  const add=(label,fn,cls='subtle-button',id='')=>{const b=btn(label,fn,cls,id);b.disabled=mutating;actions.append(b)};
  const exit=(label,id,fn,kind='end')=>{const b=toolBtn(label,kind,id,fn,'mtg-tool mtg-hangup');b.disabled=mutating;exits.append(b)};
  if(ringing){if(d.my_role==='host')exit('Cancel call','mtg-cancel',()=>action('cancel'));else if(d.my_state==='invited'){add('Accept',()=>action('accept',{},true),'primary','mtg-accept');add('Decline',()=>action('decline'))}}
  if(d.state==='scheduled'&&d.my_role==='host'){add('Start',()=>openPrejoin(()=>action('start',{},true)),'primary','mtg-start');if(d.capabilities?.schedule_edit)add('Edit schedule',()=>openScheduleEdit(d),'subtle-button','mtg-edit-schedule');add('Cancel',()=>action('cancel'))}
  if(active){
   if(['invited','left'].includes(d.my_state)){add('Join',()=>openPrejoin(()=>action('join',{},true)),'primary','mtg-join')}
   if(d.my_state==='pending')add('Cancel waiting',()=>action('decline'),'subtle-button','mtg-cancel-waiting');
   if(mine()){
    add('Connect media',()=>{retryCount=0;retryAt=0;return connect()},'primary','mtg-connect');
    if(d.kind==='call')exit('End call','mtg-end',()=>action('end'));
    else if(d.my_role==='host'){exits.append(btn('Leave',()=>action('leave'),'mtg-leave-button','mtg-leave'));exit('End meeting','mtg-end',()=>action('end'))}
    else exit('Leave','mtg-leave',()=>action('leave'))
   }
   if(manager()&&mine()){
    const l=el('label','mtg-policy-row');l.append(el('span','',tr('Lobby')));const c=el('input');c.type='checkbox';c.checked=d.lobby;c.onchange=()=>void act(()=>action('policy',{lobby:c.checked}));l.append(c);security.append(l);
    const sh=el('label','mtg-policy-row');sh.append(el('span','',tr('Sharing')));const sel=el('select');for(const [v,k] of [['all','Everyone'],['hosts','Hosts only']]){const o=el('option','',tr(k));o.value=v;sel.append(o)}sel.value=d.sharing;sel.setAttribute('aria-label',tr('Sharing'));sel.onchange=()=>void act(()=>action('policy',{sharing:sel.value}));sh.append(sel);security.append(sh)
   }
  }
  const num=el('span','mtg-count',String(d.members.length));$m('mtg-participants-toggle').querySelector('.mtg-count')?.remove();$m('mtg-participants-toggle').append(num);
  for(const m of d.members){const row=el('div','mtg-member');row.append(makeAvatar(m.user_id,m.name,'avatar mtg-member-avatar'));const who=el('div','mtg-member-who');who.append(el('strong','',m.name+(m.user_id===person?.id?' · '+tr('You'):'')),el('span','note',tr(m.role)+' · '+tr(m.state)));row.append(who);
   if(active&&manager()&&mine()&&m.user_id!==person.id&&m.role!=='host'&&['pending','admitted'].includes(m.state)){
    if(m.state==='pending'){row.append(btn('Approve',()=>action('approve',{user_id:m.user_id}),'primary'),btn('Deny',()=>action('deny',{user_id:m.user_id}),'subtle-button'))}
    else{const menu=el('details','mtg-member-menu'),summary=el('summary');summary.setAttribute('aria-label',tr('More'));summary.title=tr('More');summary.append(glyph('more'));const tools=el('div','mtg-member-tools');const x=(k,name)=>tools.append(btn(k,async()=>{menu.open=false;await action(name,{user_id:m.user_id})},'mtg-menu-item'));x('Mute','mute');x('Remove','remove');if(d.my_role==='host'){x('Make host','transfer');if(m.role==='member')x('Make co-host','cohost')}menu.append(summary,tools);row.append(menu)}
   }members.append(row)
  }
  if(active&&mine()&&d.recording_available){
    if(d.recording_state==='recording')records.append(el('p','mtg-rec-alert',tr('Recording is active')));
    if(d.recording_state==='consent'){
     if(!d.my_consent){records.append(btn('Consent',()=>action('record_consent',{consent:true}),'primary'),btn('Do not consent',()=>action('record_consent',{consent:false})))}
     if(d.my_role==='host')records.append(btn('Start recording',()=>action('record_start'),'primary'))
    }
    if(['consent','starting','recording'].includes(d.recording_state))records.append(btn('Stop recording',()=>action('record_stop')));
    if(!['consent','starting','recording','stopping'].includes(d.recording_state)&&d.my_role==='host'){
     const quality=el('select');quality.id='mtg-record-quality';for(const [v,k] of [['audio','Audio only'],['video','Standard video'],['detail','Detailed screen']]){const o=el('option','',tr(k));o.value=v;quality.append(o)}records.append(quality,btn('Request recording',()=>action('record_request',{kind:quality.value})))
    }
  }
  for(const rec of d.recordings||[])records.append(el('div','note',tr(rec.state)+' · '+rec.kind+' · '+(rec.bytes?Math.round(Number(rec.bytes)/1024/1024)+' MB':'')+' '+isoTime(rec.created_at)));
  renderArchives(d);
  if(!inMeeting&&side)toggleSide(null);
  $m('mtg-chat-toggle').hidden=!inMeeting||!d.capabilities?.ephemeral_chat;
  const a=$m('mtg-attendance');a.replaceChildren();if(!active&&!ringing)attendanceView(d,a);a.hidden=active||ringing||!d.attendance?.length;
  if(inMeeting&&d.kind==='meeting'&&manager()&&d.capabilities?.mute_all){const row=el('div','mtg-mute-all');row.append(btn('Mute all participants',async()=>{if(window.confirm(tr('Mute all except yourself')))await action('mute_all')},'subtle-button','mtg-mute-all'));members.prepend(row)}
  if(inMeeting&&d.kind==='call'&&d.my_role==='host'&&d.capabilities?.expand_call)members.append(btn('Add participants',()=>openExpand(d),'primary','mtg-expand'));
  if(inMeeting&&d.capabilities?.room_invite&&d.invite_candidates?.length){const sel=el('select','mtg-invite-select');sel.id='mtg-invite-user';sel.setAttribute('aria-label',tr('Invite'));for(const x of d.invite_candidates){const o=el('option','',x.name);o.value=x.user_id;sel.append(o)}members.append(sel,btn('Invite',()=>action('invite',{user_id:sel.value}),'primary','mtg-invite'))}
  renderList();updateControls();updateNetwork()
 }

 async function refresh(poll=true){
  if(person)loadDeviceChoices();
  if(busy||!person||!token){if(poll)pollTimer=setTimeout(()=>void refresh(),2000);return}
  const actor=person?.id,sessionToken=token;
  const sameSession=()=>actor===person?.id&&sessionToken===token;
  let listLoaded=false;
  busy=true;
  try{
   const epoch=detailEpoch,data=await meetingApi('/api/meetings');
   if(!sameSession())return;
   list=data.meetings.map(m=>m.id===selected&&detail&&(mutating||epoch!==detailEpoch||Number(m.version)<Number(detail.version))?detail:m);
   listLoaded=true;lastMeetingList=Date.now();renderList();renderRing();renderRoomCard();
   if(selected)await fetchDetail(selected);
   if(!sameSession())return;
   if(refreshError){lastError='';refreshError=false;paintMeetingError($m('mtg-error'));paintMeetingError($m('mtg-center-error'))}
   syncCallSound()
  }catch(e){
   if(!sameSession())return;
   lastMeetingList=0;stopCallSound();
   // A denied refresh must not leave previously accessible meeting details in view.
   if([401,403,404].includes(e?.status)&&!mutating){
    if(!listLoaded)list=[];else if(selected)list=list.filter(m=>m.id!==selected);
    detailEpoch++;selectSerial++;selected=null;detail=null;signature='';endMedia();hideSession();
    listSignature='';ringSignature='';roomCardSignature='';renderList();renderRing();renderRoomCard()
   }
   if(selected||(center&&!center.hidden))error(e,true)
  }
  finally{busy=false;if(poll)pollTimer=setTimeout(()=>void refresh(),document.hidden?10000:live()?4000:10000)}
 }
 function init(){
  if($m('mtg-panel'))return;
  const tools=document.querySelector('.room-tools'),nav=$m('nav-messages')?.parentElement;
  if(!tools||!nav)return;
  const call=iconBtn('Call','audio','mtg-call-menu-toggle',async()=>{if(currentChat()?.kind==='group')await openPrejoin(()=>create('video'));else togglePopover('mtg-call-menu',call)});call.setAttribute('aria-expanded','false');call.setAttribute('aria-controls','mtg-call-menu');
  $m('search-toggle').after(call);const callMenu=el('div','mtg-popover');callMenu.id='mtg-call-menu';callMenu.hidden=true;callMenu.setAttribute('role','menu');callMenu.append(toolBtn('Voice call','audio','mtg-audio-call',async()=>{hidePopover('mtg-call-menu');await create('audio')},'mtg-menu-item'),toolBtn('Video call','video','mtg-video-call',async()=>{hidePopover('mtg-call-menu');await create('video')},'mtg-menu-item'));document.body.append(callMenu);
  const n=toolBtn('Meetings','video','mtg-open',async()=>{openCenter();await refresh(false)},'mtg-nav-item');nav.append(n);
  const roomCard=el('div','mtg-room-card');roomCard.id='mtg-room-card';roomCard.hidden=true;$m('timeline').before(roomCard);
  center=el('section','mtg-center');center.id='mtg-center';center.hidden=true;center.setAttribute('aria-label',tr('Meetings'));center.innerHTML='<div class="mtg-center-left"><header><h2 id="mtg-center-heading"></h2><div id="mtg-center-tools"></div></header><div id="mtg-new-actions" class="mtg-home-tiles"></div><label class="mtg-room-pick"><span id="mtg-choose-chat"></span><select id="mtg-room-picker"></select></label><form id="mtg-join-form" hidden><label id="mtg-join-label" for="mtg-join-id"></label><input id="mtg-join-id" autocomplete="off" maxlength="512" required><div id="mtg-join-buttons"></div></form><form id="mtg-schedule-form" hidden><label id="mtg-title-label" for="mtg-title"></label><input id="mtg-title" maxlength="100"><label id="mtg-time-label" for="mtg-start-time"></label><input id="mtg-start-time" type="datetime-local" required><label class="mtg-check"><input id="mtg-lobby" type="checkbox"><span id="mtg-lobby-label"></span></label><div id="mtg-schedule-buttons"></div></form><p id="mtg-center-error" role="alert"></p></div><div class="mtg-center-right" id="mtg-list"></div>';
  document.body.append(center);
  for(const id of ['logout','mobile-exit'])$m(id)?.addEventListener('click',()=>hideCenter(),{capture:true});
  window.addEventListener('pagehide',e=>{if(!e.persisted)setCenterCoveredAppInert(false)});window.addEventListener('pageshow',e=>{if(e.persisted&&center&&!center.hidden)setCenterCoveredAppInert(true)});
  historyDialog=createHomeDialog('mtg-history-dialog','Search meeting history');
  const filters=el('div','mtg-history-filters'),query=el('input'),organizer=el('select'),ql=el('label','mtg-device-label'),ol=el('label','mtg-device-label');
  query.type='search';query.id='mtg-history-query';query.maxLength=120;query.placeholder=tr('Search meetings');query.setAttribute('aria-label',tr('Search meetings'));
  organizer.id='mtg-history-organizer';organizer.setAttribute('aria-label',tr('Organizer'));
  ql.append(el('span','',''),query);ql.firstElementChild.id='mtg-history-query-label';ol.append(el('span','',''),organizer);ol.firstElementChild.id='mtg-history-organizer-label';
  filters.append(ql,ol);const results=el('div','mtg-history-results');results.id='mtg-history-results';historyDialog.append(filters,results);query.oninput=renderHistory;organizer.onchange=renderHistory;
  boardDialog=createHomeDialog('mtg-board-dialog','Whiteboard');
  const boardBody=el('div','mtg-board-body'),boardTools=el('div','mtg-board-tools'),canvas=el('canvas','mtg-board-canvas');canvas.id='mtg-board-canvas';canvas.width=1280;canvas.height=720;
  const notice=el('p','note',tr('Presenter board only'));notice.id='mtg-board-notice';
  const color=el('input');color.type='color';color.value=boardColor;color.setAttribute('aria-label',tr('Board color'));color.oninput=()=>{boardColor=color.value};
  const width=el('input');width.type='range';width.min='2';width.max='20';width.value=String(boardWidth);width.setAttribute('aria-label',tr('Board width'));width.oninput=()=>{boardWidth=Number(width.value)};
  const pen=btn('Pen',async()=>{boardErase=false;pen.setAttribute('aria-pressed','true');erase.setAttribute('aria-pressed','false')}),erase=btn('Eraser',async()=>{boardErase=true;pen.setAttribute('aria-pressed','false');erase.setAttribute('aria-pressed','true')});pen.setAttribute('aria-pressed','true');erase.setAttribute('aria-pressed','false');
  boardTools.append(pen,erase,color,width,btn('Clear board',async()=>resetBoard()),btn('Stop sharing',()=>changeShare(stopShare),'primary','mtg-board-stop'));boardBody.append(notice,boardTools,canvas);boardDialog.append(boardBody);resetBoard();
  const point=e=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.x)*canvas.width/b.width,(e.clientY-b.y)*canvas.height/b.height]};
  canvas.onpointerdown=e=>{if(!boardTrack||e.button!==0)return;e.preventDefault();boardStroke=point(e);canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(!boardStroke||!canvas.hasPointerCapture(e.pointerId)||!boardTrack)return;const next=point(e),g=canvas.getContext('2d');g.strokeStyle=boardErase?'#ffffff':boardColor;g.lineWidth=boardErase?Math.max(18,boardWidth*3):boardWidth;g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(...boardStroke);g.lineTo(...next);g.stroke();boardStroke=next};
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>{boardStroke=null};boardDialog.addEventListener('close',()=>{boardStroke=null});
  archiveDialog=createHomeDialog('mtg-archive-dialog','Preview recording');const archiveArea=el('div','mtg-preview-body');archiveArea.id='mtg-archive-preview';archiveDialog.append(archiveArea);archiveDialog.addEventListener('close',clearArchivePreview);
  previewDialog=createHomeDialog('mtg-preview-dialog','Preview');
  const previewBody=el('div','mtg-preview-body');previewBody.innerHTML='<p id="mtg-preview-hint" class="note"></p><video id="mtg-preview-video" muted playsinline hidden></video><div id="mtg-preview-devices"></div><div id="mtg-preview-tests"></div><meter id="mtg-preview-meter" min="0" max="100" value="0"></meter><p id="mtg-preview-network" class="note"></p><p id="mtg-preview-error" role="alert"></p><div id="mtg-preview-actions"></div>';previewDialog.append(previewBody);
  $m('mtg-preview-tests').append(btn('Test camera',()=>testPreview('video'),'subtle-button','mtg-preview-camera'),btn('Test microphone',()=>testPreview('audio'),'subtle-button','mtg-preview-mic'),btn('Test speaker',testSpeaker,'subtle-button','mtg-preview-speaker'));
  $m('mtg-preview-actions').append(btn('Cancel',async()=>{previewNext=null;previewDialog.close()}),btn('Join',async()=>{const next=previewNext;previewNext=null;stopPreview();previewDialog.close();if(next)await next()},'primary','mtg-preview-join'));
  previewDialog.addEventListener('close',()=>{previewNext=null;stopPreview()});
  expandDialog=createHomeDialog('mtg-expand-dialog','Add participants');const xf=el('form','mtg-preview-body');xf.innerHTML='<p id="mtg-expand-notice" class="note"></p><label class="mtg-device-label"><span id="mtg-expand-user-label"></span><select id="mtg-expand-user" required></select></label><label class="mtg-device-label"><span id="mtg-expand-title-label"></span><input id="mtg-expand-title" maxlength="100" required></label><p id="mtg-expand-error" role="alert"></p><div id="mtg-expand-actions"></div>';expandDialog.append(xf);
  const xb=el('button','primary',tr('Create group meeting'));xb.type='submit';xb.id='mtg-expand-submit';xb.dataset.mtgLabel='Create group meeting';$m('mtg-expand-actions').append(btn('Cancel',async()=>expandDialog.close()),xb);
  xf.onsubmit=e=>{e.preventDefault();void(async()=>{try{if(selected!==expandingMeeting)throw Error('Meeting changed; reload first');await action('expand',{user_id:$m('mtg-expand-user').value,title:$m('mtg-expand-title').value});expandDialog.close();await refreshRooms()}catch(e){text($m('mtg-expand-error'),tr(e.message))}})()};
  const edit=createHomeDialog('mtg-edit-dialog','Edit schedule'),ef=el('form','mtg-preview-body');ef.innerHTML='<label class="mtg-device-label"><span id="mtg-edit-title-label"></span><input id="mtg-edit-title" maxlength="100" required></label><label class="mtg-device-label"><span id="mtg-edit-time-label"></span><input type="datetime-local" id="mtg-edit-time" required></label><label class="mtg-policy-row"><span id="mtg-edit-lobby-label"></span><input type="checkbox" id="mtg-edit-lobby"></label><p id="mtg-edit-error" role="alert"></p><div id="mtg-edit-actions"></div>';edit.append(ef);
  const save=el('button','primary',tr('Save'));save.type='submit';save.dataset.mtgLabel='Save';$m('mtg-edit-actions').append(btn('Cancel',async()=>edit.close()),save);
  ef.onsubmit=e=>{e.preventDefault();void(async()=>{try{if(!editingSchedule||selected!==editingSchedule.id)throw Error('Meeting changed; reload first');await action('reschedule',{title:$m('mtg-edit-title').value,starts_at:new Date($m('mtg-edit-time').value).toISOString(),lobby:$m('mtg-edit-lobby').checked,version:editingSchedule.version});edit.close()}catch(e){text($m('mtg-edit-error'),tr(e.message))}})()};
  deviceDialog=createHomeDialog('mtg-home-settings','Settings');
  const settingsBody=el('div','mtg-settings-body'),settingsNav=el('nav','mtg-settings-nav'),settingsContent=el('div','mtg-settings-content');
  settingsNav.id='mtg-settings-nav';settingsNav.setAttribute('role','tablist');settingsNav.setAttribute('aria-orientation','vertical');
  settingsNav.setAttribute('aria-labelledby','mtg-home-settings-title');
  settingsNav.addEventListener('keydown',handleMeetingSettingsTabKey);
  settingsContent.id='mtg-settings-content';settingsContent.setAttribute('role','tabpanel');
  settingsContent.setAttribute('aria-labelledby','mtg-settings-tab-general');settingsContent.tabIndex=0;
  for(const [k,label] of [['general','General'],['audio','Audio'],['video','Video']]){
   const selected=k==='general',b=btn(label,()=>settingsTab(k),'mtg-settings-tab','mtg-settings-tab-'+k);
   b.dataset.tab=k;b.setAttribute('role','tab');b.setAttribute('aria-controls','mtg-settings-content');
   b.setAttribute('aria-selected',String(selected));b.tabIndex=selected?0:-1;settingsNav.append(b);
  }
  const heading=el('h3');heading.id='mtg-settings-heading';const area=el('div','mtg-home-devices');area.id='mtg-home-devices';
  const general=el('div','mtg-settings-general');general.id='mtg-settings-general';general.append(el('p','note',tr('Join with camera and microphone off')),btn('Enable notifications',async()=>{if('Notification'in window)await Notification.requestPermission()},'subtle-button','mtg-notifications'));
  const soundSettings=el('div','mtg-sound-settings'),enabledRow=el('label','mtg-policy-row'),enabledText=el('span','',tr('Call sounds')),enabled=el('input');enabledText.id='mtg-sound-enabled-label';enabled.type='checkbox';enabled.id='mtg-sound-enabled';enabled.onchange=()=>{soundPrefs.enabled=enabled.checked;saveSoundPrefs();if(enabled.checked)prepareCallAudio();syncCallSound()};enabledRow.append(enabledText,enabled);
  const volumeRow=el('label','mtg-sound-volume-row'),volumeText=el('span','',tr('Ring volume')),volume=el('input'),volumeValue=el('span','note');volumeText.id='mtg-sound-volume-label';volume.type='range';volume.min='0';volume.max='100';volume.step='5';volume.id='mtg-sound-volume';volumeValue.id='mtg-sound-volume-value';volume.oninput=()=>{soundPrefs.volume=Number(volume.value);saveSoundPrefs();syncCallSound();updateSoundUI()};volumeRow.append(volumeText,volume,volumeValue);
  const soundState=el('p','note');soundState.id='mtg-sound-state';soundState.setAttribute('role','status');soundSettings.append(enabledRow,volumeRow,btn('Test ringtone',async()=>{if(soundDemoUntil>Date.now()){finishSoundTest();return}stopCallSound();soundDemoUntil=Date.now()+3200;prepareCallAudio();syncCallSound();updateSoundUI()},'subtle-button','mtg-sound-test'),soundState);const remRow=el('label','mtg-policy-row'),remText=el('span','',tr('Meeting reminders')),rem=el('input');remText.id='mtg-reminders-label';rem.type='checkbox';rem.id='mtg-reminders-enabled';rem.checked=soundPrefs.reminders;rem.onchange=()=>{soundPrefs.reminders=rem.checked;saveSoundPrefs();renderReminder()};remRow.append(remText,rem);soundSettings.append(remRow);general.append(soundSettings);deviceDialog.addEventListener('close',()=>{if(soundDemoUntil>Date.now())finishSoundTest()});

  settingsContent.append(heading,area,general,btn('Preview',async()=>{deviceDialog.close();await openPrejoin()},'subtle-button','mtg-device-preview'));settingsBody.append(settingsNav,settingsContent);deviceDialog.append(settingsBody);
  $m('mtg-center-tools').append(iconBtn('Search meeting history','search','mtg-history-open',openHistory),iconBtn('Settings','gear','mtg-settings-open',()=>openHomeSettings()),iconBtn('Back to chat','close','mtg-center-close',async()=>hideCenter(true)));
  const newBtn=toolBtn('New meeting','video','mtg-start-new',()=>openPrejoin(()=>create('video',false,$m('mtg-room-picker').value,true)),'mtg-home-tile blue'),joinBtn=toolBtn('Join','plus','mtg-join-new',async()=>{$m('mtg-schedule-form').hidden=true;$m('mtg-join-form').hidden=false;$m('mtg-join-id').focus()},'mtg-home-tile blue'),scheduleBtn=toolBtn('Schedule','meet','mtg-schedule-new',async()=>{const r=rooms.find(x=>x.id===$m('mtg-room-picker').value);if(!r)throw Error(tr('Choose a chat first'));$m('mtg-join-form').hidden=true;$m('mtg-title').value=r.name;$m('mtg-start-time').value=localDatetime(Date.now()+3600000);$m('mtg-schedule-form').hidden=false;$m('mtg-title').focus()},'mtg-home-tile orange');$m('mtg-new-actions').append(newBtn,joinBtn,scheduleBtn,toolBtn('Share screen','share','mtg-share-new',()=>openPrejoin(()=>create('video',false,$m('mtg-room-picker').value,true),'Share after joining'),'mtg-home-tile orange'));
  function submitButton(label){const b=el('button','primary',tr(label));b.dataset.mtgLabel=label;b.type='submit';return b}
  $m('mtg-join-buttons').append(submitButton('Join'),btn('Cancel',async()=>{$m('mtg-join-form').hidden=true}));
  $m('mtg-join-form').onsubmit=e=>{e.preventDefault();void act(async()=>{const id=readMeetingId($m('mtg-join-id').value);if(!id)throw Error(tr('Meeting access is unavailable'));await chooseMeeting(id);$m('mtg-join-form').hidden=true})};
  $m('mtg-schedule-buttons').append(submitButton('Schedule'),btn('Cancel',async()=>{$m('mtg-schedule-form').hidden=true}));$m('mtg-schedule-form').onsubmit=e=>{e.preventDefault();void act(()=>create('video',true,$m('mtg-room-picker').value,true))};
  panel=el('section','mtg-panel');panel.id='mtg-panel';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label',tr('Meeting details'));
  panel.innerHTML='<header class="mtg-header"><div class="mtg-head-info"><span id="mtg-heading"></span><span id="mtg-state" class="note"></span><span id="mtg-clock"></span><span id="mtg-media-status" role="status"></span></div><div id="mtg-header-buttons"></div></header><div class="mtg-body"><main class="mtg-main"><div id="mtg-intro"><div id="mtg-intro-avatar"></div><h2 id="mtg-detail-title"></h2><p id="mtg-intro-state"></p><p class="note" id="mtg-private-default"></p><div id="mtg-actions"></div><div id="mtg-attendance" hidden></div><div id="mtg-archive-list" hidden></div></div><p id="mtg-error" role="alert"></p><section id="mtg-stage" hidden><div class="mtg-grid" id="mtg-grid"></div><div id="mtg-audio"></div><div id="mtg-reaction-bubble" hidden></div></section></main><aside id="mtg-side" class="mtg-side" hidden><header><strong id="mtg-side-title"></strong><span id="mtg-side-close"></span></header><div id="mtg-participants" hidden></div><div id="mtg-security" hidden></div><div id="mtg-devices" hidden></div><div id="mtg-recording" hidden></div><div id="mtg-chat" hidden><p id="mtg-chat-notice" class="note"></p><div id="mtg-chat-log" role="log" aria-live="polite"></div><div id="mtg-chat-reactions"></div><form id="mtg-chat-form"><input id="mtg-chat-input" maxlength="500" autocomplete="off"><button id="mtg-chat-send" type="submit"></button></form></div></aside></div><footer class="mtg-controls" id="mtg-toolbar" hidden><div id="mtg-media-tools"></div><div id="mtg-exit-actions"></div></footer>';
  document.body.append(panel);$m('mtg-chat-send').dataset.mtgLabel='Send';$m('mtg-chat-input').setAttribute('aria-label',tr('Meeting chat'));
  for(const emoji of emojiSet){const b=el('button','mtg-chat-emoji',emoji);b.type='button';b.title=tr('Reaction');b.onclick=()=>void act(()=>sendChat(emoji,'reaction'));$m('mtg-chat-reactions').append(b)}
  $m('mtg-chat-form').onsubmit=e=>{e.preventDefault();const input=$m('mtg-chat-input'),value=input.value;void act(async()=>{if(await sendChat(value)&&input.value===value)input.value=''})};
  mediaGrid=$m('mtg-grid');mediaAudio=$m('mtg-audio');const reminder=el('div','mtg-incoming mtg-reminder');reminder.id='mtg-reminder';reminder.hidden=true;reminder.setAttribute('role','status');document.body.append(reminder);ring=el('div','mtg-incoming');ring.id='mtg-incoming';ring.hidden=true;ring.setAttribute('role','status');document.body.append(ring);
  const layout=toolBtn('Layout','layout','mtg-layout',async()=>togglePopover('mtg-layout-menu',layout),'mtg-layout-button');layout.setAttribute('aria-expanded','false');layout.setAttribute('aria-controls','mtg-layout-menu');
  $m('mtg-header-buttons').append(iconBtn('Copy meeting link','copy','mtg-copy-id',async()=>{if(detail){const u=new URL('/',location.origin);u.searchParams.set('meeting',detail.id);await navigator.clipboard.writeText(u.href);notify(tr('Copied'))}}),layout,iconBtn('Minimize','min','mtg-minimize',async()=>minimize()),iconBtn('Close','close','mtg-close',async()=>closePanel()));
  const lm=el('div','mtg-popover mtg-layout-menu');lm.id='mtg-layout-menu';lm.hidden=true;const layouts=el('div','mtg-layout-options');
  for(const [value,label] of [['gallery','Gallery'],['thumbnail','Thumbnail'],['side','Side by side'],['speaker','Speaker']]){const b=btn(label,async()=>{view=value;pinned=null;hidePopover('mtg-layout-menu');renderMedia()},'mtg-layout-option');b.dataset.layoutValue=value;b.append();layouts.append(b)}lm.append(layouts);const own=el('label','mtg-policy-row');own.append(el('span','',tr('Hide my view')));const c=el('input');c.id='mtg-hide-own';c.type='checkbox';c.onchange=()=>{hideOwn=c.checked;renderMedia()};own.append(c);lm.append(own);
  const hm=el('label','mtg-policy-row');hm.append(el('span','',tr('Hide muted non-video participants')));const hc=el('input');hc.id='mtg-hide-muted';hc.type='checkbox';hc.onchange=()=>{hideMuted=hc.checked;renderMedia()};hm.append(hc);lm.append(hm);
  const ratio=el('label','mtg-policy-row');ratio.append(el('span','',tr('Shared screen width')));const range=el('input');range.id='mtg-share-width';range.type='range';range.min='55';range.max='85';range.value='78';range.oninput=()=>{shareWidth=Number(range.value);renderMedia()};ratio.append(range);lm.append(ratio);lm.append(btn('Reset video order',async()=>{layoutOrder=[roomSDK.localParticipant,...roomSDK.remoteParticipants.values()].flatMap(p=>[p.identity,p.identity+'|screen']);renderMedia()},'mtg-menu-item','mtg-reset-order'));document.body.append(lm);
  $m('mtg-side-close').append(iconBtn('Close','close','',async()=>toggleSide(null)));
  $m('mtg-media-tools').append(toolBtn('Microphone','micOff','mtg-mic',()=>toggle('mic')),toolBtn('Camera','videoOff','mtg-camera',()=>toggle('camera')),toolBtn('Share screen','share','mtg-share',()=>toggle('share')),toolBtn('Participants','people','mtg-participants-toggle',async()=>toggleSide('participants')),toolBtn('Meeting chat','more','mtg-chat-toggle',async()=>toggleSide('chat')),toolBtn('Security','shield','mtg-security-toggle',async()=>toggleSide('security')),toolBtn('Devices','gear','mtg-devices-toggle',async()=>toggleSide('devices')),toolBtn('Recording','record','mtg-record-toggle',async()=>toggleSide('recording')),toolBtn('Play audio','speaker','mtg-play-audio',async()=>{await roomSDK?.startAudio()}));
  const shareOptions=iconBtn('Share options','chevron','mtg-share-options',async()=>{refreshShareMenu();togglePopover('mtg-share-menu',shareOptions)});shareOptions.setAttribute('aria-expanded','false');shareOptions.setAttribute('aria-controls','mtg-share-menu');$m('mtg-share').after(shareOptions);
  const sm=el('div','mtg-popover');sm.id='mtg-share-menu';sm.hidden=true;sm.append(btn('Pause sharing',async()=>{hidePopover(sm.id);shareOptions.setAttribute('aria-expanded','false');await pauseShare()},'mtg-menu-item','mtg-pause-share'),btn('Whiteboard',async()=>{hidePopover(sm.id);shareOptions.setAttribute('aria-expanded','false');await startWhiteboard()},'mtg-menu-item','mtg-whiteboard'));document.body.append(sm);
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mtg-share-menu,#mtg-share-options')){hidePopover(sm.id);shareOptions.setAttribute('aria-expanded','false')}});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!sm.hidden){hidePopover(sm.id);shareOptions.setAttribute('aria-expanded','false')}});
  const newMenu=$m('create-menu');if(newMenu){newMenu.append(toolBtn('New meeting','video','mtg-create-menu-new',async()=>{closeNavigationPopovers();openCenter();await refresh(false)},'mtg-menu-item'),toolBtn('Join meeting','plus','mtg-create-menu-join',async()=>{closeNavigationPopovers();openCenter();$m('mtg-join-new').click();await refresh(false)},'mtg-menu-item'))}
  function relabel(){for(const b of document.querySelectorAll('[data-mtg-label]'))paintButton(b);for(const h of document.querySelectorAll('[data-mtg-dialog-title]'))text(h,tr(h.dataset.mtgDialogTitle));text($m('mtg-history-query-label'),tr('Search meetings'));text($m('mtg-history-organizer-label'),tr('Organizer'));$m('mtg-history-query').placeholder=tr('Search meetings');$m('mtg-history-query').setAttribute('aria-label',tr('Search meetings'));$m('mtg-history-organizer').setAttribute('aria-label',tr('Organizer'));historySignature='';if(historyDialog.open)renderHistory();if(deviceDialog.open)void act(()=>settingsTab($m('mtg-settings-nav').querySelector('[aria-selected=true]')?.dataset.tab||'audio'));for(const [id,k] of [['mtg-center-heading','Meetings'],['mtg-choose-chat','Choose chat'],['mtg-join-label','Meeting ID or link'],['mtg-title-label','Title'],['mtg-time-label','Start time'],['mtg-lobby-label','Lobby'],['mtg-private-default','Join with camera and microphone off']])text($m(id),tr(k));own.firstElementChild.textContent=tr('Hide my view');listSignature='';ringSignature='';roomCardSignature='';renderRing();renderRoomCard();renderList();renderDetail();if(roomSDK)renderMedia()}
  function relabelExtra(){text($m('mtg-sound-enabled-label'),tr('Call sounds'));text($m('mtg-reminders-label'),tr('Meeting reminders'));text($m('mtg-sound-volume-label'),tr('Ring volume'));updateSoundUI();text($m('mtg-board-notice'),tr('Presenter board only'));for(const [id,key] of [['mtg-chat-notice','Live chat only'],['mtg-edit-title-label','Title'],['mtg-edit-time-label','Start time'],['mtg-edit-lobby-label','Lobby'],['mtg-expand-notice','New group notice'],['mtg-expand-user-label','Invitees'],['mtg-expand-title-label','Title']])text($m(id),tr(key));hm.firstElementChild.textContent=tr('Hide muted non-video participants');ratio.firstElementChild.textContent=tr('Shared screen width');$m('mtg-chat-input').setAttribute('aria-label',tr('Meeting chat'));updateNetwork()}
  relabel();relabelExtra();document.addEventListener('dice-language-change',()=>{relabel();relabelExtra()});
  window.addEventListener('online',()=>{updateNetwork();retryAt=0;void refresh(false)});window.addEventListener('offline',()=>{lastMeetingList=0;stopCallSound();updateNetwork()});
  // Trusted interaction unlocks audio, including the first real sign-in click.
  for(const event of ['pointerup','keydown','click'])document.addEventListener(event,e=>{if(e.isTrusted&&callAudio?.state!=='running'&&(person&&token||e.target.closest?.('#login')))prepareCallAudio()},{capture:true,passive:true});
  if(navigator.userActivation?.hasBeenActive)prepareCallAudio();
  window.addEventListener('storage',e=>{if(!person)return;if(e.key==='dice.mtg.sounds.'+person.id){readSoundPrefs();syncCallSound()}else if(e.key?.startsWith('dice.mtg.quiet.'+person.id+'.'))syncCallSound();else if(e.key?.startsWith('dice.mtg.reminder.'+person.id+'.'))renderReminder()});
  window.addEventListener('pagehide',()=>{soundDemoUntil=0;stopCallSound();if(callAudio&&callAudio.state!=='closed')void callAudio.close().catch(()=>{});callAudio=null});
  setInterval(()=>{if(!person||!token){stopCallSound();renderReminder();return}syncCallSound();if(ring&&!ring.hidden&&!callRows().some(x=>x.my_state==='invited'))renderRing();renderReminder()},500);

  window.addEventListener('pagehide',stopPreview);
  let pendingLink=readMeetingId(new URL(location.href).searchParams.get('meeting'));
  const handleLink=()=>{if(!pendingLink||!person||!token)return;const id=pendingLink;pendingLink=null;const u=new URL(location.href);u.searchParams.delete('meeting');history.replaceState(null,'',u.href);void act(()=>chooseMeeting(id))};setInterval(handleLink,750);handleLink();
  // Read-only navigation to an authorized native meeting; never join or start media.
  document.addEventListener('dice-open-meeting-settings',()=>{if(person&&token)void act(()=>openHomeSettings('general'))});
  document.addEventListener('dice-open-related-meeting',e=>{const id=readMeetingId(e.detail?.id);if(id&&person&&token)void act(()=>chooseMeeting(id))});
  document.addEventListener('dice-room-changed',()=>{syncChatEntry();if(!center.hidden)fillRoomPicker()});
  document.addEventListener('dice-navigation-change',()=>{if(!center.hidden)hideCenter()});
  document.addEventListener('dice-updates-revision',()=>void refresh(false));
  document.addEventListener('dice-contact-call',e=>void act(async()=>{if(!person||!e.detail?.user_id)return;const r=await api('/api/rooms','POST',{kind:'direct',members:[e.detail.user_id]});await refreshRooms();choose(r.room);await create(e.detail.mode)}));
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh(false)});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mtg-call-menu,#mtg-call-menu-toggle'))hidePopover('mtg-call-menu');if(!e.target.closest('#mtg-layout-menu,#mtg-layout'))hidePopover('mtg-layout-menu')});
  document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$m('mtg-call-menu').hidden){hidePopover('mtg-call-menu');call.focus();e.preventDefault()}else if(!lm.hidden){hidePopover('mtg-layout-menu');layout.focus();e.preventDefault()}else if(!panel.hidden&&!minimized){if(panel.dataset.surface==='details')closePanel();else minimize();e.preventDefault()}else if(!center.hidden){hideCenter(true);e.preventDefault()}else if(!panel.hidden){if(panel.dataset.surface==='details')closePanel();e.preventDefault()}}});
  window.addEventListener('resize',()=>{positionCenter();hidePopover('mtg-layout-menu');hidePopover('mtg-call-menu')});
  new ResizeObserver(positionCenter).observe(document.querySelector('.rail'));window.addEventListener('pagehide',endMedia);setInterval(updateClock,1000);syncChatEntry();void refresh()
 }

 appInfo.then(info=>{if(info?.meetings===true){document.documentElement.dataset.meetings='true';init()}}).catch(()=>{});
})();
