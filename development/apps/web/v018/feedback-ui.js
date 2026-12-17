/* DICE Feedback Center: shared authenticated PC widget; no external uploads. */
(()=>{
 'use strict';
 const prefix='/api/phase2/v1/feedback';
 const strings={
  'Feedback Center':['오류·개선 제보','Trung tâm góp ý'],
  'Automation access':['자동화 권한','Quyền tự động hóa'],
  'All automation':['자동화 전체','Toàn bộ tính năng tự động hóa'],
  'No automation configured.':['설정된 자동화가 없습니다.','Chưa thiết lập tự động hóa.'],
  'Changes apply on the next request. Turning automation off preserves individual settings.':['변경 사항은 다음 요청부터 적용됩니다. 전체를 꺼도 개별 설정은 유지됩니다.','Thay đổi áp dụng từ yêu cầu tiếp theo. Khi tắt toàn bộ, các thiết lập riêng vẫn được giữ.'],
  'Turning access back on does not renew image access or extend expiry.':['다시 켜도 이미지 열람 권한이 갱신되거나 만료 시각이 연장되지 않습니다.','Bật lại không cấp mới quyền xem ảnh hay kéo dài thời hạn.'],
  'Service account':['서비스 계정','Tài khoản dịch vụ'],
  'Function':['기능','Chức năng'],
  'Read reports':['제보 조회','Đọc góp ý'],
  'Update progress':['진행 상태 변경','Cập nhật tiến độ'],
  'View evidence images':['증빙 이미지 열람','Xem ảnh minh chứng'],
  'Link release evidence':['배포 증빙 연결','Liên kết minh chứng triển khai'],
  'Complete reports':['제보 완료 처리','Hoàn tất góp ý'],
  'Effective access':['실제 권한','Quyền thực tế'],
  'Expires':['만료 시각','Hết hạn'],
  'Last used':['마지막 사용','Lần dùng gần nhất'],
  'Last recorded change':['마지막 변경 기록','Thay đổi gần nhất được ghi nhận'],
  'Unknown':['알 수 없음','Không rõ'],
  'Manual setting':['수동 설정','Thiết lập thủ công'],
  'On':['켜짐','Bật'],'Off':['꺼짐','Tắt'],
  'Enabled':['활성','Đã bật'],'Disabled':['비활성','Đã tắt'],
  'Send feedback':['제보하기','Gửi góp ý'],
  'My reports':['내 제보','Góp ý của tôi'],
  'Completed':['완료된 제보','Góp ý đã hoàn thành'],
  'Completed on':['완료일','Ngày hoàn thành'],
  'Completed from (UTC+7)':['완료 시작일 (UTC+7)','Hoàn thành từ ngày (UTC+7)'],
  'Completed through (UTC+7)':['완료 종료일 (UTC+7)','Hoàn thành đến ngày (UTC+7)'],
  'Completion start date must be on or before the end date.':['완료 시작일은 종료일보다 늦을 수 없습니다.','Ngày bắt đầu phải trước hoặc trùng ngày kết thúc.'],
  'Management':['제보 관리','Quản lý góp ý'],
  'Report an issue or suggest an improvement.':['오류 또는 개선사항을 알려주세요.','Báo lỗi hoặc đề xuất cải tiến.'],
  'Type':['유형','Loại'],'Description':['상세 내용','Nội dung'],
  'Describe what happened, where, and what you expected.':['발생 상황, 위치, 기대하는 결과를 적어주세요.','Mô tả tình huống, vị trí và kết quả mong muốn.'],
  'Images':['이미지','Hình ảnh'],'Choose images':['이미지 선택','Chọn hình ảnh'],
  'Drop images here or paste with Ctrl+V.':['이미지를 끌어다 놓거나 Ctrl+V로 붙여넣으세요.','Kéo thả hoặc dán ảnh bằng Ctrl+V.'],
  'PNG, JPEG, WebP · up to 5 images · 10 MB each':['PNG, JPEG, WebP · 최대 5장 · 장당 10MB','PNG, JPEG, WebP · tối đa 5 ảnh · 10 MB/ảnh'],
  'Remove':['삭제','Xóa'],'Close':['닫기','Đóng'],'Cancel':['취소','Hủy'],
  'Include environment information':['사용 환경 정보 포함','Kèm thông tin môi trường'],
  'Only the information listed here is sent. No chat content, credentials or automatic screenshots.':['아래 정보만 전송합니다. 대화 내용, 인증 정보, 자동 화면 캡처는 포함하지 않습니다.','Chỉ gửi thông tin liệt kê bên dưới. Không gửi nội dung trò chuyện, thông tin xác thực hay tự động chụp màn hình.'],
  'Module':['메뉴','Phân hệ'],'Feature':['기능','Tính năng'],'Version':['버전','Phiên bản'],
  'Browser':['브라우저','Trình duyệt'],'OS':['운영체제','Hệ điều hành'],'Viewport':['화면 크기','Kích thước màn hình'],
  'Language':['언어','Ngôn ngữ'],'Theme':['테마','Giao diện'],
  'Submitting…':['등록 중…','Đang gửi…'],'Loading…':['불러오는 중…','Đang tải…'],
  'Retry':['다시 시도','Thử lại'],'Refresh':['새로고침','Làm mới'],
  'Report submitted':['접수 완료','Đã tiếp nhận góp ý'],'View submitted report':['내 제보에서 확인','Xem góp ý vừa gửi'],'New report':['새 제보 작성','Tạo góp ý mới'],'Your report was received by the server.':['서버에 정상 접수되었습니다.','Máy chủ đã tiếp nhận góp ý.'],'Fixed':['수정됨','Đã sửa'],'Not yet':['미완료','Chưa hoàn thành'],'Change / commit (public when moving to verification)':['수정 내용·커밋 (검증 단계 전환 시 공개)','Nội dung sửa / commit (công khai khi chuyển xác minh)'],'Public verification result':['공개 검증 결과','Kết quả xác minh công khai'],'Production verification result':['운영 재확인 결과 (공개)','Kết quả kiểm tra vận hành (công khai)'],'Record deployment before resolving.':['처리 완료 전에 운영 반영 및 재확인 결과를 기록하세요.','Ghi nhận triển khai và kiểm tra vận hành trước khi hoàn thành.'],'Fit image':['화면에 맞춤','Vừa màn hình'],'Actual size':['원래 크기','Kích thước thực'],'Zoom in':['확대','Phóng to'],'Zoom out':['축소','Thu nhỏ'],'No reports yet.':['아직 등록한 제보가 없습니다.','Chưa có góp ý.'],
  'No matching reports.':['조건에 맞는 제보가 없습니다.','Không có góp ý phù hợp.'],
  'No matches in the pages checked. Load more to continue.':['확인한 페이지에 조건에 맞는 제보가 없습니다. 계속하려면 더 보기를 누르세요.','Không có góp ý phù hợp trong các trang đã kiểm tra. Chọn Xem thêm để tiếp tục.'],
  'Request failed. Try again.':['요청에 실패했습니다. 다시 시도하세요.','Yêu cầu thất bại. Vui lòng thử lại.'],
  'Permission unavailable.':['접근 권한이 없습니다.','Không có quyền truy cập.'],
  'Record changed. Refresh and retry.':['다른 사용자가 수정했습니다. 새로고침 후 다시 시도하세요.','Bản ghi đã thay đổi. Làm mới rồi thử lại.'],
  'Submission response was not confirmed. Retry the same report to avoid duplicates.':['등록 응답을 확인하지 못했습니다. 중복 등록 방지를 위해 같은 제보를 다시 시도하세요.','Chưa xác nhận được kết quả gửi. Hãy thử lại cùng góp ý để tránh trùng lặp.'],
  'Please enter at least 10 characters.':['10자 이상 입력하세요.','Nhập ít nhất 10 ký tự.'],
  'Choose up to five PNG, JPEG or WebP images, each no larger than 10 MB.':['PNG, JPEG, WebP 이미지 최대 5장, 각 10MB 이하만 가능합니다.','Chọn tối đa 5 ảnh PNG, JPEG hoặc WebP, mỗi ảnh không quá 10 MB.'],
  'Image is invalid or exceeds safe limits.':['이미지가 손상되었거나 허용 범위를 초과합니다.','Ảnh không hợp lệ hoặc vượt giới hạn an toàn.'],
  'Bug':['오류','Lỗi'],'Improvement':['개선사항','Cải tiến'],'Feature request':['기능 추가','Yêu cầu tính năng'],'Other':['기타','Khác'],
  'Received':['신규 접수','Đã tiếp nhận'],'Triage':['검토 중','Đang phân loại'],'Planned':['개발 예정','Đã lên kế hoạch'],'In progress':['수정 중','Đang xử lý'],'Verification':['수정됨 · 검증 중','Đã sửa · Đang kiểm tra'],'Resolved':['처리 완료','Đã xử lý'],'Deferred':['보류','Tạm hoãn'],'Duplicate':['중복','Trùng lặp'],'Reopened':['재검토','Mở lại'],
  'Messenger':['메신저','Tin nhắn'],'Contacts':['연락처','Danh bạ'],'Tasks':['업무','Công việc'],'Calendar':['캘린더','Lịch'],'Mail':['메일','Email'],'Meetings':['회의','Cuộc họp'],'Projects':['프로젝트','Dự án'],'Settings':['설정','Cài đặt'],'Admin':['관리자','Quản trị'],'Workspace':['워크스페이스','Không gian làm việc'],
  'Status':['상태','Trạng thái'],'Created':['등록일','Ngày tạo'],'Verified':['검증 완료','Đã xác minh'],'Deployed':['배포 완료','Đã triển khai'],
  'Comments':['의견','Bình luận'],'Add clarification':['추가 설명','Bổ sung thông tin'],'Reopen':['재검토 요청','Yêu cầu mở lại'],'Reason':['사유','Lý do'],'Acknowledge':['확인','Xác nhận'],'Completion notice':['처리 결과 알림','Thông báo hoàn thành'],
  'Load more':['더 보기','Xem thêm'],'Back':['뒤로','Quay lại'],'Download':['다운로드','Tải xuống'],'Preview':['미리보기','Xem trước'],
  'Search':['검색','Tìm kiếm'],'All':['전체','Tất cả'],'Severity':['심각도','Mức độ'],'Priority':['우선순위','Ưu tiên'],'Assignee':['담당자','Người phụ trách'],'Unassigned':['미지정','Chưa phân công'],'Reporter':['제보자','Người gửi'],'Report number':['제보 번호','Mã góp ý'],'Details':['상세','Chi tiết'],'Save':['저장','Lưu'],
  'Low':['낮음','Thấp'],'Medium':['보통','Trung bình'],'High':['높음','Cao'],'Critical':['긴급','Nghiêm trọng'],
  'Select report':['제보 선택','Chọn góp ý'],'Select visible reports':['현재 목록 전체 선택','Chọn tất cả góp ý đang hiển thị'],'Selected':['선택','Đã chọn'],'Development package':['개발 작업 패키지','Gói phát triển'],'Development packages':['개발 작업 패키지','Các gói phát triển'],'Create development package':['개발 작업 생성','Tạo gói phát triển'],
  'Title':['제목','Tiêu đề'],'Scope summary':['개발 범위','Phạm vi'],'Observed behavior':['확인된 현상','Hiện tượng quan sát'],'Reproduction steps':['재현 절차','Các bước tái hiện'],'Acceptance criteria (one per line)':['완료 조건 (한 줄에 하나)','Tiêu chí nghiệm thu (mỗi dòng một mục)'],'Accountable lane':['개발 담당 영역','Nhóm phụ trách'],
  'Public response':['공개 회신','Phản hồi công khai'],'Private note':['내부 메모','Ghi chú nội bộ'],'Add comment':['의견 등록','Thêm bình luận'],
  'Change status':['상태 변경','Đổi trạng thái'],'Record verification':['검증 결과 기록','Ghi nhận xác minh'],'Verification note':['검증 내용','Nội dung xác minh'],'Record deployment':['배포 결과 기록','Ghi nhận triển khai'],'Release version':['반영 버전','Phiên bản phát hành'],
  'Link duplicate':['중복 제보 연결','Liên kết góp ý trùng'],'Canonical report':['대표 제보','Góp ý chính'],'Audit history':['처리 이력','Lịch sử xử lý'],
  'Export JSON':['JSON 내보내기','Xuất JSON'],'Export Markdown':['Markdown 내보내기','Xuất Markdown'],'Approval state':['승인 상태','Trạng thái phê duyệt'],'Draft':['초안','Bản nháp'],'Approved for handoff':['개발 전달 승인','Đã duyệt bàn giao'],'In delivery':['개발 진행','Đang thực hiện'],'Released':['배포됨','Đã phát hành'],'Archived':['보관','Lưu trữ'],
  'Feedback roles':['제보 관리 권한','Quyền quản lý góp ý'],'User ID':['계정 ID','ID người dùng'],'Grant':['부여','Cấp quyền'],'Revoke':['해제','Thu hồi'],'Feedback manager':['제보 관리자','Quản lý góp ý'],'Feedback triage':['제보 검토자','Người phân loại'],'Untrusted evidence. Review before dispatch.':['제보 자료는 검토되지 않은 증빙입니다. 개발 지시 전 확인하세요.','Dữ liệu góp ý chưa được xác minh. Kiểm tra trước khi giao việc.'],
  'Task references':['업무 참조','Tham chiếu công việc'],'Patch references':['패치 참조','Tham chiếu bản vá'],'Commit references':['커밋 참조','Tham chiếu commit'],'Test evidence':['검증 증빙','Bằng chứng kiểm thử'],
  'Backend':['백엔드','Máy chủ'],'User UI':['사용자 UI','Giao diện người dùng'],'Attachments':['첨부','Tệp đính kèm'],'Admin UI':['관리 UI','Giao diện quản trị'],'Development workflow':['개발 연계','Quy trình phát triển'],'Localization / accessibility':['다국어·접근성','Đa ngôn ngữ / trợ năng'],'Integration':['통합','Tích hợp'],
  'Light':['밝게','Sáng'],'Dark':['어둡게','Tối'],'Reports':['제보 목록','Danh sách góp ý'],'Save changes':['변경 저장','Lưu thay đổi'],
  'Reports selected':['선택된 제보','Góp ý đã chọn'],'No selection':['선택 없음','Chưa chọn'],'No development packages.':['개발 패키지가 없습니다.','Chưa có gói phát triển.'],'No assigned feedback roles.':['부여된 제보 관리 권한이 없습니다.','Chưa có quyền quản lý góp ý được cấp.'],'Record verification before resolving.':['처리 완료 전에 검증 결과를 기록하세요.','Ghi nhận xác minh trước khi hoàn thành.'],'Cleanup expired drafts':['만료된 임시 첨부 정리','Dọn tệp nháp hết hạn'],'Review expired drafts':['만료된 임시 첨부 확인','Kiểm tra tệp nháp hết hạn'],'Confirm cleanup':['정리 실행','Xác nhận dọn dẹp'],'Expired draft images':['만료된 임시 이미지','Ảnh nháp hết hạn'],'Task references (JSON)':['업무 참조 (JSON)','Tham chiếu công việc (JSON)'],'Patch references (JSON)':['패치 참조 (JSON)','Tham chiếu bản vá (JSON)'],'Commit references (JSON)':['커밋 참조 (JSON)','Tham chiếu commit (JSON)'],'Test evidence (JSON)':['검증 증빙 (JSON)','Bằng chứng kiểm thử (JSON)'],'Reference data (JSON)':['참조 정보 (JSON)','Dữ liệu tham chiếu (JSON)'],'Invalid JSON reference list.':['JSON 참조 목록이 올바르지 않습니다.','Danh sách tham chiếu JSON không hợp lệ.'],'Operation completed.':['처리 완료','Đã xử lý.'],'No automatic agent execution.':['자동 에이전트 실행 없음','Không tự động chạy tác nhân.'], 'Environment details':['환경 정보 상세','Chi tiết môi trường'],'Choose module':['관련 메뉴 선택','Chọn phân hệ liên quan'],'Add reference':['참조 추가','Thêm tham chiếu'],'No references.':['등록된 참조 없음','Chưa có tham chiếu.'],'Reference ID':['참조 ID','ID tham chiếu'],'Label':['이름','Nhãn'],'Reference':['참조 경로','Tham chiếu'],'SHA-256':['SHA-256','SHA-256'],'Repository':['저장소','Kho mã'],'Result':['결과','Kết quả'],'Test name':['검증 항목','Tên kiểm thử'],'Commit SHA':['커밋 SHA','Commit SHA'],'Account role changed.':['권한이 변경되었습니다.','Quyền đã thay đổi.'],'Required':['필수','Bắt buộc'],'Image added':['이미지 추가됨','Đã thêm ảnh']
 };
 const categories={bug:'Bug',improvement:'Improvement',feature:'Feature request',other:'Other'};
 const statuses={received:'Received',triage:'Triage',planned:'Planned',in_progress:'In progress',verification:'Verification',resolved:'Resolved',deferred:'Deferred',duplicate:'Duplicate',reopened:'Reopened'};
 const modules={messenger:'Messenger',contacts:'Contacts',tasks:'Tasks',calendar:'Calendar',mail:'Mail',meetings:'Meetings',projects:'Projects',settings:'Settings',admin:'Admin',shell:'Workspace',other:'Other'};
 const severities={low:'Low',medium:'Medium',high:'High',critical:'Critical'};
 const transitions={received:['triage','planned','in_progress','deferred'],triage:['planned','in_progress','verification','deferred'],planned:['triage','in_progress','deferred'],in_progress:['triage','planned','verification','deferred'],verification:['in_progress','resolved','reopened','deferred'],resolved:['reopened'],deferred:['triage','planned','reopened'],duplicate:['triage','reopened'],reopened:['triage','planned','in_progress','verification','deferred']};
 const approval={draft:'Draft',approved_for_handoff:'Approved for handoff',in_delivery:'In delivery',verified:'Verified',released:'Released',archived:'Archived'};
 const lanes={A_backend:'Backend',B_user_ui:'User UI',C_attachments:'Attachments',D_admin_ui:'Admin UI',E_dev_package:'Development workflow',F_i18n_a11y:'Localization / accessibility',G_integration:'Integration',other:'Other'};
 let host=null,cap=null,actor=null,dialog=null,button=null,activeTab='compose',draft=null,ownGeneration=0,ownUrls=new Set(),sessionIdentity=null;
 let badgeGeneration=0,pendingNotices=0;
 const lang=()=>{try{const l=host?.getLanguage?.()??(typeof uiLanguage==='function'?uiLanguage():document.documentElement.lang);return ['ko','vi'].includes(l)?l:'en'}catch{return 'en'}};
 const tr=k=>String(lang()==='ko'?strings[k]?.[0]??k:lang()==='vi'?strings[k]?.[1]??k:k);
 const el=(tag,text=null,cls=null)=>{const n=document.createElement(tag);if(text!==null)n.textContent=String(text);if(cls)n.className=cls;return n};
 function statusBadge(status){
  const known=Object.hasOwn(statuses,status);
  const badge=el('span',tr(known?statuses[status]:'Unknown'),'fb-status fb-report-status');
  if(known)badge.dataset.status=status;
  return badge
 }
 function btn(label,action,cls='fb-button'){const b=el('button',tr(label),cls);b.type='button';b.addEventListener('click',action);return b}
 function select(values,selected,label,includeAll=false){const s=el('select');s.setAttribute('aria-label',tr(label));if(includeAll)s.append(new Option(tr('All'),''));for(const [k,v] of Object.entries(values))s.append(new Option(tr(v),k));s.value=selected??'';return s}
 function field(label,input){const l=el('label',null,'fb-field');l.append(el('span',tr(label)),input);return l}
 function input(type='text',value='',max=200){const i=el('input');i.type=type;i.value=value??'';i.maxLength=max;return i}
 function area(value='',max=8000,rows=4){const a=el('textarea');a.value=value??'';a.maxLength=max;a.rows=rows;return a}
 const errorText=e=>tr(e?.message==='Record deployment before resolving'?'Record deployment before resolving.':e?.message==='Record verification before resolving'?'Record verification before resolving.':e?.status===403?'Permission unavailable.':e?.status===409?'Record changed. Refresh and retry.':e?.status===413||e?.status===415?'Image is invalid or exceeds safe limits.':'Request failed. Try again.');
 function cleanUrls(set){for(const u of set)URL.revokeObjectURL(u);set.clear()}
 function authenticated(){const t=host?.getToken?.();return typeof t==='string'&&!!t&&host?.getActor?.()===actor?t:null}
 async function request(path,{method='GET',body,key,raw=false}={}){
  const t=authenticated();if(!t)throw Object.assign(Error('Login required'),{status:401});
  const generationActor=actor;
  const headers={Authorization:'Bearer '+t};
  if(method!=='GET'){headers['Content-Type']='application/json';headers['Idempotency-Key']=key??crypto.randomUUID()}
  const r=await fetch(prefix+path,{method,headers,body:method==='GET'?undefined:JSON.stringify(body??{}),cache:'no-store',signal:AbortSignal.timeout(method==='GET'?15000:30000)});
  if(actor!==generationActor||authenticated()!==t)throw Object.assign(Error('Session changed'),{status:401});
  if(!r.ok){const data=await r.json().catch(()=>({}));throw Object.assign(Error(data.error??'Request failed'),{status:r.status,code:data.code})}
  if(raw)return r;const data=await r.json();if(actor!==generationActor||authenticated()!==t)throw Object.assign(Error('Session changed'),{status:401});return data
 }
 const reportPageLimit=4;
 // Keep the server's sort order and opaque cursors when a filter is only available in the UI.
 async function matchingReportPage(fetchPage,continuation,matches,alive){
  let {cursor=null,checkpoint=null,span=1,distance=0}=continuation??{};
  const seen=new Set();
  for(let checked=1;checked<=reportPageLimit&&alive();checked++){
   seen.add(cursor);
   const page=await fetchPage(cursor);if(!alive())return;
   const items=page.items.filter(matches);
   const next=page.next_cursor;
   if(!next)return {...page,items,continuation:null};
   if(seen.has(next)||next===checkpoint)throw Error('Report cursor did not advance');
   // An exponentially spaced checkpoint detects cycles across loads without retaining earlier cursors.
   if(++distance===span){checkpoint=next;span*=2;distance=0}
   cursor=next;
   if(items.length||checked===reportPageLimit)return {...page,items,continuation:{cursor,checkpoint,span,distance}}
  }
 }
 function drawIcon(){const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');p.setAttribute('d','M20 11.5a8 8 0 0 1-8 8H5l1.8-3A8 8 0 1 1 20 11.5ZM12 8v4m0 3h.01');svg.append(p);return svg}
 function context(){
  const ua=navigator.userAgent||'',b=ua.match(/(?:Edg|Chrome|Firefox)\/(\d+)/),safari=ua.match(/Version\/(\d+).*Safari/);
  let mod=host?.getModule?.()??'shell';if(!Object.hasOwn(modules,mod))mod='shell';
  const browser=b?(b[0].split('/')[0]==='Edg'?'Edge':b[0].split('/')[0])+' '+b[1]:safari?'Safari '+safari[1]:'Other';
  const os=/Windows/.test(ua)?'Windows':/Macintosh|Mac OS X/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'Other';
  const ver=host?.info?.version;
  return {module:mod,...(typeof ver==='string'&&/^[0-9A-Za-z._+-]{1,40}$/.test(ver)?{app_version:ver}:{}),browser_family:browser,os_family:os,viewport:Math.round(innerWidth)+'x'+Math.round(innerHeight),locale:lang(),theme:document.documentElement.dataset.theme==='dark'?'dark':'light'}
 }
 function emptyDraft(){return {category:'bug',description:'',images:[],context:null,include:true,omitted:new Set(),environmentOpen:false,busy:false,attempt:null,error:'',receipt:null}}
 function releaseDraft(){if(draft)for(const x of draft.images)if(x.url)URL.revokeObjectURL(x.url);draft=emptyDraft()}
 // Sensitive text and images remain in the current tab only; warn before abandoning an unconfirmed draft.
 window.addEventListener('beforeunload',e=>{if(authenticated()&&draft&&!draft.receipt&&(draft.description.trim()||draft.images.length||draft.attempt)){e.preventDefault();e.returnValue=''}});
 function base64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(reader.error);reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(file)})}
 function attach(files){
  if(!draft||draft.busy||draft.attempt||draft.receipt)return;
  let rejected=false;
  for(const f of files){
   if(draft.images.length>=5||!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size<1||f.size>10485760){rejected=true;continue}
   const name=(f.name||'image.'+(f.type==='image/jpeg'?'jpg':f.type.split('/')[1])).slice(0,180);
   draft.images.push({file:f,name,url:URL.createObjectURL(f),key:crypto.randomUUID(),staged:null})
  }
  draft.error=rejected?'Choose up to five PNG, JPEG or WebP images, each no larger than 10 MB.':'';
  renderComposer()
 }
 async function removeImage(i){
  if(draft.busy||draft.attempt)return;
  const x=draft.images[i];if(!x)return;
  if(x.staged){draft.busy=true;renderComposer();try{await request('/attachments/'+x.staged+'/delete',{method:'POST',body:{},key:x.deleteKey??=crypto.randomUUID()})}catch(e){draft.error=errorText(e);draft.busy=false;renderComposer();return}draft.busy=false}
  URL.revokeObjectURL(x.url);draft.images.splice(i,1);renderComposer()
 }
 function showDialog(tab='compose'){
  if(!authenticated())return;
  if(!dialog){
   dialog=el('dialog',null,'fb-dialog');dialog.id='dice-feedback-dialog';dialog.setAttribute('aria-labelledby','fb-dialog-title');
   dialog.addEventListener('cancel',e=>{if(draft.busy){e.preventDefault()}});
   dialog.addEventListener('close',()=>{ownGeneration++;cleanUrls(ownUrls);updateButton();if(button?.isConnected&&!button.hidden)button.focus({preventScroll:true})});
   dialog.addEventListener('paste',e=>{if(activeTab!=='compose'||!dialog.open||draft.busy||draft.attempt||draft.receipt)return;const images=[...(e.clipboardData?.items??[])].filter(x=>x.kind==='file'&&x.type.startsWith('image/')).map(x=>x.getAsFile()).filter(Boolean);if(images.length){e.preventDefault();e.stopPropagation();attach(images)}});
   document.body.append(dialog)
  }
  if(!draft.context)draft.context=context();
  activeTab=tab;renderDialog();if(!dialog.open)dialog.showModal()
 }
 function renderDialog(detailId=null){
  if(!dialog)return;
  ownGeneration++;cleanUrls(ownUrls);dialog.replaceChildren();
  const head=el('header',null,'fb-header');const title=el('h2',tr('Feedback Center'));title.id='fb-dialog-title';
  const close=btn('Close',()=>{if(!draft.busy)dialog.close()},'fb-icon-close');close.textContent='×';close.setAttribute('aria-label',tr('Close'));close.disabled=draft.busy;
  head.append(title,close);const tabs=el('div',null,'fb-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label',tr('Feedback Center'));
  for(const [id,label] of [['compose','Send feedback'],['mine','My reports'],['completed','Completed']]){
   const b=btn(label,()=>{if(draft.busy)return;activeTab=id;renderDialog()});b.setAttribute('aria-pressed',String(activeTab===id));b.disabled=draft.busy;tabs.append(b)
  }
  if(cap?.is_triage){const b=btn('Management',()=>{if(draft.busy)return;dialog.close();if(host?.openAdmin)host.openAdmin();else window.open('/admin?page=feedback','_blank','noopener')});tabs.append(b)}
  dialog.append(head,tabs);const content=el('div',null,'fb-dialog-body');content.id='fb-dialog-body';dialog.append(content);
  if(activeTab==='compose')renderComposer();else renderOwnView(content,detailId)
 }
 function contextDisplay(parent,c){
  const labels={module:'Module',feature:'Feature',app_version:'Version',browser_family:'Browser',os_family:'OS',viewport:'Viewport',locale:'Language',theme:'Theme'};
  const dl=el('dl',null,'fb-context-list');for(const [k,v] of Object.entries(c||{})){
   if(!Object.hasOwn(labels,k))continue;
   const text=k==='module'?tr(modules[v]??'Other'):k==='theme'?tr(v==='dark'?'Dark':'Light'):v;
   dl.append(el('dt',tr(labels[k])),el('dd',text))
  }parent.append(dl)
 }
 function renderComposer(){
  if(!dialog||activeTab!=='compose')return;
  const body=dialog.querySelector('#fb-dialog-body');if(!body)return;
  const restoreFocus=body.contains(document.activeElement)?document.activeElement.id:null;
  body.replaceChildren();
  if(draft.receipt){
   const receipt=draft.receipt,box=el('section',null,'fb-receipt');box.id='fb-receipt';box.setAttribute('role','status');box.tabIndex=-1;
   box.append(el('h3',tr('Report submitted')),el('strong',receipt.fb_number,'fb-receipt-number'),el('p',tr('Your report was received by the server.'),'fb-muted'));
   const actions=el('div',null,'fb-actions'),view=btn('View submitted report',()=>{activeTab='mine';renderDialog(receipt.id)},'fb-button fb-primary');view.id='fb-view-submitted';
   const next=btn('New report',()=>{releaseDraft();draft.context=context();renderComposer();document.getElementById('fb-description')?.focus()});next.id='fb-new-report';actions.append(view,next);box.append(actions);body.append(box);box.focus({preventScroll:true});return
  }
  body.append(el('p',tr('Report an issue or suggest an improvement.'),'fb-muted'));
  const form=el('form',null,'fb-compose');form.id='fb-compose';
  const category=select(categories,draft.category,'Type');category.id='fb-category';category.onchange=()=>{draft.category=category.value;draft.error=''};
  const text=area(draft.description,8000,5);text.id='fb-description';text.minLength=10;text.required=true;text.placeholder=tr('Describe what happened, where, and what you expected.');text.oninput=()=>{draft.description=text.value;draft.error=''};
  const drop=el('div',null,'fb-drop');drop.id='fb-drop';const file=el('input');file.type='file';file.accept='image/png,image/jpeg,image/webp';file.multiple=true;file.hidden=true;file.id='fb-file';
  file.onchange=()=>attach([...file.files]);const choose=btn('Choose images',()=>file.click());
  drop.append(choose,el('span',tr('Drop images here or paste with Ctrl+V.'),'fb-muted'),file);
  drop.addEventListener('dragover',e=>{e.preventDefault();drop.classList.add('fb-drag')});drop.addEventListener('dragleave',()=>drop.classList.remove('fb-drag'));
  drop.addEventListener('drop',e=>{e.preventDefault();drop.classList.remove('fb-drag');attach([...e.dataTransfer.files])});
  const previews=el('div',null,'fb-previews');for(const [i,x] of draft.images.entries()){
   const card=el('div',null,'fb-preview'),img=el('img');img.src=x.url;img.alt=x.name;
   const name=el('span',x.name);name.title=x.name;
   const remove=btn('Remove',()=>void removeImage(i));remove.setAttribute('aria-label',tr('Remove')+' '+x.name);remove.disabled=draft.busy||!!draft.attempt;
   card.append(img,name,remove);previews.append(card)
  }
  const moduleSelect=select(modules,draft.context.module,'Module');moduleSelect.id='fb-module';moduleSelect.onchange=()=>{draft.context.module=moduleSelect.value};
  const contextBox=el('div',null,'fb-context'),toggle=el('input');toggle.type='checkbox';toggle.checked=draft.include;toggle.id='fb-include-context';toggle.onchange=()=>{draft.include=toggle.checked;renderComposer()};
  const lab=el('label',null,'fb-check');lab.append(toggle,el('span',tr('Include environment information')));
  contextBox.append(lab,el('p',tr('Only the information listed here is sent. No chat content, credentials or automatic screenshots.'),'fb-muted'));
  if(draft.include){
   const details=el('details',null,'fb-env-details');details.open=draft.environmentOpen;
   details.append(el('summary',tr('Environment details')));
   const labels={feature:'Feature',app_version:'Version',browser_family:'Browser',os_family:'OS',viewport:'Viewport',locale:'Language',theme:'Theme'};
   for(const [k,v] of Object.entries(draft.context)){
    if(!Object.hasOwn(labels,k))continue;
    const box=el('input');box.type='checkbox';box.checked=!draft.omitted.has(k);box.disabled=draft.busy||!!draft.attempt;
    box.onchange=()=>{if(box.checked)draft.omitted.delete(k);else draft.omitted.add(k)};
    const label=el('label',null,'fb-check');label.append(box,el('span',tr(labels[k])+' · '+(k==='theme'?tr(v==='dark'?'Dark':'Light'):v)));details.append(label)
   }
   details.ontoggle=()=>{draft.environmentOpen=details.open};contextBox.append(details)
  }
  const status=el('p',draft.error?tr(draft.error):'','fb-message');status.setAttribute('role',draft.error?'alert':'status');status.id='fb-compose-status';if(draft.error)status.classList.add('fb-error');
  const footer=el('footer',null,'fb-actions');const cancel=btn('Cancel',()=>dialog.close());cancel.disabled=draft.busy;
  const submit=el('button',tr(draft.busy?'Submitting…':draft.attempt?'Retry':'Send feedback'),'fb-button fb-primary');submit.type='submit';submit.id='fb-submit';submit.disabled=draft.busy;
  const locked=draft.busy||!!draft.attempt;for(const x of [category,moduleSelect,text,file,choose,toggle])x.disabled=locked;
  const row=el('div',null,'fb-grid2');row.append(field('Type',category),field('Module',moduleSelect));
  form.append(status,row,field('Description',text),el('div',tr('Images')+' ('+draft.images.length+'/5)','fb-label'),drop,el('p',tr('PNG, JPEG, WebP · up to 5 images · 10 MB each'),'fb-muted'),previews,contextBox,footer);footer.append(cancel,submit);
  form.onsubmit=e=>{e.preventDefault();void submitReport()};body.append(form);
  if(restoreFocus)document.getElementById(restoreFocus)?.focus({preventScroll:true});
  for(const b of dialog.querySelectorAll('.fb-tabs button,.fb-icon-close'))b.disabled=draft.busy
 }
 async function submitReport(){
  if(draft.busy||draft.receipt)return;
  if(!draft.attempt&&draft.description.trim().length<10){draft.error='Please enter at least 10 characters.';renderComposer();return}
  const activeDraft=draft;draft.busy=true;draft.error='';renderComposer();
  try{
   if(!draft.attempt){
    for(const image of activeDraft.images)if(!image.staged){const data=await base64(image.file);if(activeDraft!==draft)return;const r=await request('/attachments',{method:'POST',key:image.key,body:{filename:image.name,content_type:image.file.type,data_base64:data}});if(activeDraft!==draft)return;if(!/^[0-9a-f-]{36}$/i.test(r?.attachment?.id??''))throw Error('Unconfirmed attachment');image.staged=r.attachment.id}
    draft.attempt={key:crypto.randomUUID(),body:{category:draft.category,description:draft.description.normalize("NFC").trim(),context:draft.include?Object.fromEntries(Object.entries(draft.context).filter(([k])=>k==='module'||!draft.omitted.has(k))):{module:draft.context.module},attachment_ids:draft.images.map(x=>x.staged)}}
   }
   const attempt=activeDraft.attempt;
   const r=await request('/reports',{method:'POST',key:attempt.key,body:attempt.body});
   if(activeDraft!==draft)return;
   const confirmed=r?.report;
   if(!confirmed||!/^[0-9a-f-]{36}$/i.test(confirmed.id??'')||!/^FB-\d{8}-\d{4,}$/.test(confirmed.fb_number??'')||confirmed.reporter_id!==actor||confirmed.category!==attempt.body.category||confirmed.description!==attempt.body.description||!Array.isArray(confirmed.attachments)||JSON.stringify(confirmed.attachments.map(x=>x.id).sort())!==JSON.stringify([...attempt.body.attachment_ids].sort()))throw Error('Unconfirmed report receipt');
   // The exact confirmed server response is the only place that clears the draft.
   releaseDraft();draft.context=context();draft.receipt={id:confirmed.id,fb_number:confirmed.fb_number};
   renderDialog();void refreshBadge()
  }catch(e){
   if(activeDraft!==draft)return;
   // HTTP client errors confirm rejection; network/5xx outcomes are retried
   // with the identical report key and frozen payload.
   if(draft.attempt){const knownRejection=!draft.attempt.uncertain&&[400,413,415,422].includes(e.status)&&['INVALID_INPUT','INVALID_IMAGE','INVALID_CONTENT_TYPE','LIMIT_EXCEEDED'].includes(e.code);if(knownRejection)draft.attempt=null;else draft.attempt.uncertain=true}
   draft.error=draft.attempt?'Submission response was not confirmed. Retry the same report to avoid duplicates.':errorText(e);
   draft.busy=false;renderComposer();dialog.querySelector('#fb-compose-status')?.scrollIntoView({block:'nearest'})
  }
 }
 async function authenticatedImage(att,container,urls,alive=()=>true){
  const tile=el('div',null,'fb-image-tile'),img=el('img');img.alt=att.original_filename;const name=el('span',att.original_filename);
  const download=btn('Download',async()=>{try{await downloadFile('/attachments/'+att.id+'/content?download=1',att.original_filename)}catch(e){tile.append(el('small',errorText(e),'fb-error'))}});
  const preview=btn('Preview',()=>{},'fb-button');preview.disabled=true;tile.append(img,name,preview,download);container.append(tile);
  try{const r=await request('/attachments/'+att.id+'/content',{raw:true});const blob=await r.blob();if(!alive()||!tile.isConnected)return;const url=URL.createObjectURL(blob);urls.add(url);img.src=url;preview.disabled=false;preview.onclick=()=>{if(alive())openFeedbackImage(url,att.original_filename,preview)};img.onclick=preview.onclick}catch(e){tile.append(el('small',errorText(e),'fb-error'))}
 }
 function openFeedbackImage(url,name,trigger){
  const full=el('dialog',null,'fb-image-dialog'),pic=el('img'),stage=el('div',null,'fb-image-stage'),tools=el('div',null,'fb-inline');pic.alt=name;
  const close=btn('Close',()=>full.close()),minus=btn('Zoom out',()=>step(-1)),plus=btn('Zoom in',()=>step(1)),actual=btn('Actual size',()=>setZoom(1)),fit=btn('Fit image',()=>setZoom(null)),value=el('output','—');value.setAttribute('aria-live','polite');value.id='fb-image-scale';
  const levels=[.1,.25,.5,.75,1,1.25,1.5,2,3,4];let scale=null,shown=0;
  function setZoom(next){scale=next;if(!pic.naturalWidth)return;const f=Math.min(1,Math.max(1,stage.clientWidth-20)/pic.naturalWidth,Math.max(1,stage.clientHeight-20)/pic.naturalHeight);shown=scale??f;pic.style.width=Math.max(1,Math.round(pic.naturalWidth*shown))+'px';pic.style.height='auto';value.textContent=Math.round(shown*100)+'%';minus.disabled=shown<=.10001;plus.disabled=shown>=3.9999}
  function step(direction){if(!pic.naturalWidth)return;const next=direction>0?levels.find(x=>x>shown+.0001):[...levels].reverse().find(x=>x<shown-.0001);if(next!==undefined)setZoom(next)}
  tools.append(minus,value,plus,actual,fit,close);for(const control of [minus,plus,actual,fit])control.disabled=true;
  stage.append(pic);full.setAttribute('aria-label',name);full.append(tools,stage);document.body.append(full);
  const ro=new ResizeObserver(()=>{if(scale===null)setZoom(null)});ro.observe(stage);
  pic.onload=()=>{for(const control of [minus,plus,actual,fit])control.disabled=false;setZoom(null)};pic.onerror=()=>{stage.replaceChildren(el('p',tr('Request failed. Try again.'),'fb-error'))};
  full.addEventListener('close',()=>{ro.disconnect();full.remove();if(trigger.isConnected)trigger.focus()},{once:true});full.showModal();pic.src=url
 }
 async function downloadFile(path,filename){const r=await request(path,{raw:true});const blob=await r.blob(),u=URL.createObjectURL(blob),a=el('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000)}
 function milestones(r){
  const row=el('div',null,'fb-milestones');
  const fixed=r.status==='verification'||r.status==='resolved'||!!r.verified_at;
  for(const [label,done,value] of [['Fixed',fixed,null],['Verified',!!r.verified_at,null],['Deployed',!!r.deployed_at&&!!r.deployed_version,r.deployed_version]]){
   const item=el('span',tr(label)+(done?(value?' · '+value:''):' · '+tr('Not yet')),'fb-milestone');item.dataset.done=String(done);row.append(item)
  }return row
 }
 function reportContent(r,parent,urls,alive){
  const top=el('div',null,'fb-report-top');top.append(el('strong',r.fb_number),statusBadge(r.status));
  parent.append(top,milestones(r),el('p',r.description,'fb-description-text'));
  const summary=el('dl',null,'fb-context-list');for(const [label,value] of [['Type',tr(categories[r.category]??r.category)],['Created',r.created_at_vn],['Verified',r.verified_at_vn],['Deployed',r.deployed_at_vn],['Completed on',r.resolved_at_vn],['Release version',r.deployed_version]])if(value)summary.append(el('dt',tr(label)),el('dd',value));
  parent.append(summary);contextDisplay(parent,r.context);
  if(r.attachments?.length){parent.append(el('h3',tr('Images')));const gallery=el('div',null,'fb-previews');parent.append(gallery);for(const a of r.attachments)void authenticatedImage(a,gallery,urls,alive)}
  parent.append(el('h3',tr('Comments')));
  for(const c of r.comments??[]){const note=el('div',null,'fb-comment');note.append(el('small',c.author_id+' · '+(c.created_at_vn??c.created_at??'')+(c.visibility==='private'?' · '+tr('Private note'):''),'fb-muted'),el('p',c.body,'fb-description-text'));parent.append(note)}
 }
 function updateOwnNotice(){
  const notice=dialog?.querySelector('.fb-own-notice');if(!notice)return;
  notice.hidden=!pendingNotices;notice.textContent=pendingNotices?tr('Completion notice')+' · '+pendingNotices:''
 }
 function renderOwnView(scroller,detailId){
  const completed=activeTab==='completed';
  const list=el('div'),detail=el('div'),toolbar=el('div',null,'fb-own-toolbar');
  const notice=el('p',null,'fb-own-notice fb-status');notice.setAttribute('role','status');
  const heading=el('h3',tr(completed?'Completed':'My reports'));heading.tabIndex=-1;
  const rows=el('div'),shown=new Set(),empty=el('p',tr('No matching reports.'),'fb-muted');
  const feedback=el('p',null,'fb-message');feedback.setAttribute('role','status');
  let continuation=null,fetching=false,useUnfilteredCursor=false,origin=null,scrollTop=0;
  const alive=()=>dialog?.open&&scroller.isConnected;
  const inView=row=>(row.status==='resolved')===completed;
  const back=btn('Back',()=>{
   ++ownGeneration;cleanUrls(ownUrls);
   toolbar.hidden=detail.hidden=true;detail.replaceChildren();list.hidden=false;
   (origin?.isConnected?origin:heading).focus({preventScroll:true});
   scroller.scrollTop=scrollTop;
   if(!origin)void load()
  });
  const more=btn('Load more',()=>void load());
  const retry=btn('Retry',()=>void load());
  empty.hidden=more.hidden=retry.hidden=toolbar.hidden=detail.hidden=true;
  toolbar.append(back);list.append(heading,rows,empty,feedback,retry,more);
  scroller.before(notice,toolbar);scroller.append(list,detail);updateOwnNotice();
  function renderRow(button,row){
   button.replaceChildren(el('strong',row.fb_number),el('span',row.description.slice(0,100)),statusBadge(row.status),milestones(row))
  }
  function drawDetail(id,trigger=null){
   origin=trigger;scrollTop=scroller.scrollTop;
   list.hidden=true;detail.hidden=toolbar.hidden=false;
   scroller.scrollTop=0;back.focus({preventScroll:true});
   void ownDetail(id,detail,report=>{
    if(!trigger?.isConnected)return;
    if(inView(report)){renderRow(trigger,report);return}
    useUnfilteredCursor=completed;
    trigger.remove();empty.hidden=!!rows.childElementCount||!more.hidden
   })
  }
  async function load(){
   if(fetching)return;fetching=true;more.disabled=true;retry.hidden=true;
   const noticeGeneration=++badgeGeneration;
   feedback.classList.remove('fb-error');feedback.textContent=tr('Loading…');
   const fetchPage=next=>{
    const query=new URLSearchParams({limit:'25'});
    // After an owner reopens a report, the original cursor may no longer be resolved.
    if(completed&&!useUnfilteredCursor)query.set('status','resolved');
    if(next)query.set('cursor',next);
    return request('/my/reports?'+query.toString())
   };
   try{
    const page=await matchingReportPage(fetchPage,continuation,row=>inView(row)&&!shown.has(row.id),alive);if(!page)return;
    for(const row of page.items){
     const b=btn('',()=>drawDetail(row.id,b),'fb-report-row');
     renderRow(b,row);rows.append(b);shown.add(row.id)
    }
    confirmBadge(noticeGeneration,page.pending_notices);
    continuation=page.continuation;more.hidden=!continuation;empty.hidden=!!rows.childElementCount||!!continuation;
    feedback.textContent=continuation&&!page.items.length?tr('No matches in the pages checked. Load more to continue.'):''
   }catch(e){if(alive()){feedback.classList.add('fb-error');feedback.textContent=errorText(e);retry.hidden=false}}
   finally{fetching=false;more.disabled=false}
  }
  if(detailId)drawDetail(detailId);else queueMicrotask(()=>{if(alive())void load()})
 }
 async function ownDetail(id,parent,onReport){
  const g=++ownGeneration;const alive=()=>dialog?.open&&parent.isConnected&&g===ownGeneration;
  cleanUrls(ownUrls);parent.replaceChildren(el('p',tr('Loading…'),'fb-muted'));
  try{const {report:r}=await request('/reports/'+id);if(!alive())return;if(r?.id!==id||r.reporter_id!==actor)throw Object.assign(Error('Permission unavailable'),{status:403});onReport(r);parent.replaceChildren();reportContent(r,parent,ownUrls,alive);
   const err=el('p',null,'fb-error');err.setAttribute('role','alert');
   const reply=area('',4000,3);reply.required=true;
   const add=btn('Add clarification',async()=>{if(!reply.value.trim())return;add.disabled=true;try{await request('/reports/'+id+'/clarifications',{method:'POST',body:{body:reply.value}});if(alive())await ownDetail(id,parent,onReport)}catch(e){err.textContent=errorText(e);add.disabled=false}});
   add.classList.add('fb-own-clarification-submit');
   parent.append(field('Add clarification',reply),add);
   let reopen;
   if(r.status==='resolved'){
    const reason=area('',2000,2);
    reopen=btn('Reopen',async()=>{
     if(reason.value.trim().length<5)return;
     reopen.disabled=true;
     try{
      const {report}=await request('/reports/'+id+'/reopen',{method:'POST',body:{expected_revision:r.revision,reason:reason.value}});
      if(report?.id===id&&report.reporter_id===actor&&report.status==='reopened')onReport(report);
      void refreshBadge();if(alive())await ownDetail(id,parent,onReport)
     }catch(e){err.textContent=errorText(e);reopen.disabled=false}
    });
    parent.append(field('Reason',reason),reopen)
   }
   parent.append(err);
   if(r.completion_notice_pending===true){
    const key=crypto.randomUUID();
    async function ackNotice(){
     if(!alive()||acknowledge.disabled||reopen?.disabled)return;
     acknowledge.disabled=true;
     if(reopen)reopen.disabled=true;
     err.textContent='';
     try{
      const result=await request('/reports/'+id+'/notices/ack',{method:'POST',key});
      if(result?.acknowledged!==true||result.report?.id!==id||result.report.completion_notice_pending!==false)throw Error('Unconfirmed acknowledgement');
      if(alive()){
       // Acknowledging advances the revision used by Reopen.
       if(result.report.revision===r.revision+1)r.revision=result.report.revision;
       acknowledge.remove();
      }
      void refreshBadge()
     }catch(e){if(alive()){err.textContent=errorText(e);acknowledge.disabled=false}}
     finally{if(alive()&&reopen)reopen.disabled=false}
    }
    const acknowledge=btn('Acknowledge',ackNotice);
    parent.insertBefore(acknowledge,err);
    void ackNotice()
   }
  }catch(e){if(alive()){const error=el('p',errorText(e),'fb-error');error.setAttribute('role','alert');parent.replaceChildren(error,btn('Retry',()=>void ownDetail(id,parent,onReport)))}}
 }
 function setBadge(n){
  pendingNotices=n;updateOwnNotice();
  const badge=button.querySelector('.fb-badge');badge.hidden=n===0;badge.textContent=n?String(Math.min(n,99)):'';
  button.setAttribute('aria-label',tr('Feedback Center')+(n?' · '+tr('Completion notice')+' '+n:''))
 }
 function confirmBadge(g,n){if(g===badgeGeneration&&Number.isSafeInteger(n)&&n>=0)setBadge(n)}
 async function refreshBadge(){
  if(!authenticated()||!button)return;
  const g=++badgeGeneration;
  try{
   const r=await request('/my/reports?limit=1');confirmBadge(g,r.pending_notices)
  }catch{}
 }
 function updateButton(){
  if(!button)return;const hasSession=!!authenticated();const hidden=!hasSession||document.querySelector('dialog[open]')!==null||document.documentElement.dataset.diceMobile==='true';if(button.hidden!==hidden)button.hidden=hidden;
  // Keep the floating button above the actual composer rather than over Send,
  // attachments or call controls. Other workspaces use the common lower corner.
  const module=host?.getModule?.();
  const composer=(!module||['messenger','shell'].includes(module))?document.querySelector('.chat>.composer'):null;
  const rect=composer?.getBoundingClientRect();const bottom=rect&&rect.height>0&&rect.top<innerHeight?Math.max(18,innerHeight-rect.top+10):18;
  button.style.setProperty('--fb-bottom',Math.min(bottom,Math.round(innerHeight*.45))+'px');
  button.title=tr('Feedback Center');button.querySelector('.fb-fab-label').textContent=tr('Feedback Center')
 }
 async function boot(options){
  if(!options?.info?.enabled||document.documentElement.dataset.diceMobile==='true')return null;
  const next=options.getActor?.();if(!next||!options.getToken?.())return null;
  if(actor!==next||sessionIdentity!==options.getToken?.()){releaseDraft();cleanUrls(ownUrls);dialog?.remove();dialog=null;cap=null;ownGeneration++;badgeGeneration++;if(button)setBadge(0)}
  host=options;actor=next;sessionIdentity=options.getToken?.();
  try{cap=await request('/capabilities')}catch{return null}
  if(!cap?.enabled||!authenticated())return null;
  if(options.widget===false)return cap;
  if(!button){
   button=el('button',null,'fb-fab');button.type='button';button.id='dice-feedback-button';button.setAttribute('aria-label',tr('Feedback Center'));button.append(drawIcon(),el('span',tr('Feedback Center'),'fb-fab-label'),el('span','','fb-badge'));button.querySelector('.fb-badge').hidden=true;button.onclick=()=>showDialog('compose');document.body.append(button);
   const observer=new MutationObserver(()=>updateButton());observer.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open','hidden','data-nav','class','data-theme','lang'],childList:false});
   window.addEventListener('resize',updateButton);document.addEventListener('dice-navigation-change',updateButton);
   document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refreshBadge()});
   setInterval(()=>{if(document.visibilityState==='visible'&&authenticated())void refreshBadge()},60000);
   const c=document.querySelector('.chat>.composer');if(c)new ResizeObserver(updateButton).observe(c)
  }
  draft??=emptyDraft();updateButton();void refreshBadge();return cap
 }
 window.diceFeedbackBoot=boot;
 window.diceFeedback=Object.freeze({request,tr,el,btn,field,select,input,area,errorText,contextDisplay,reportContent,statusBadge,matchingReportPage,cleanUrls,downloadFile,categories,statuses,modules,severities,transitions,approval,lanes,getCapabilities:()=>cap,refreshBadge,showDialog});
})();
