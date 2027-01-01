import {shellLabels,authorizedProjectRows,displayAmount} from './monograph-shell.js';
// Reconciled from R11 Milient guided evidence, independent implementation.
// Existing authorized DICE project and work-record APIs are the only data source.
const labels={
 en:{portfolio:'Project portfolio',timesheet:'My timesheet',reservations:'Resource planner',review:'Hours review',own:'My projects',managed:'Managed projects',attention:'Needs attention',overdueMilestones:'Overdue milestones',overdueIssues:'Overdue issues',rework:'Review exceptions',unavailable:'Unavailable / incomplete',noData:'No recorded values',noPlan:'No stages configured',open:'Open project',all:'All',project:'Project',person:'Person',phase:'Activity / phase',date:'Date',duration:'Hours (H:MM)',description:'Description (optional)',status:'Status',total:'Total',week:'Week of',prev:'Previous',next:'Next',today:'Current period',save:'Save draft',submit:'Submit hours',edit:'Edit',add:'Add hours',close:'Close',cancel:'Cancel',planned:'Reserved',available:'Available',excess:'Overbooked',unknown:'Unknown',ownOnly:'Only your own hours are shown. Empty cells mean no record, not verified zero work.',draft:'Draft',submitted:'Submitted',approved:'Approved',returned:'Returned',void:'Voided',reserve:'Reserve hours',reserveHelp:'Project-specific reservations and self-declared availability, not organization-wide capacity. Unknown capacity is not zero. Select a week to add a dated reservation.',durationInvalid:'Enter H:MM, between 0:01 and 24:00.',failed:'Unable to complete. Refresh and review current access and values.',limit:'Result exceeds the display bound; no partial total is shown.',readOnly:'Read only',reviewHelp:'Internal work record review only; no invoice, billable-hour or HR approval. Your own records cannot be approved here.',approve:'Approve selected hours',return:'Return selected hours',note:'Review reason',confirm:'Confirm',selected:'Selected',result:'Review results',success:'Succeeded',errors:'Failed',noSelection:'Select records first',noRecords:'No records for this period',portfolioHelp:'Attention indicators use recorded operational facts, not contractual completion or financial status.',capacity:'Declared capacity',period:'Period',pick:'Select project',details:'Detailed records',noProjects:'No active accessible projects',entrySaved:'Draft saved',recorded:'Recorded',noReview:'No reviewable records',managerOnly:'Only a project manager can reserve for its members',loading:'Loading…',notRated:'No assessment'},
 ko:{portfolio:'전체 프로젝트 현황',timesheet:'내 공수표',reservations:'인력 배치',review:'공수 검토',own:'내 프로젝트',managed:'담당 프로젝트',attention:'확인 필요',overdueMilestones:'기한 경과 마일스톤',overdueIssues:'기한 경과 이슈',rework:'재검토 필요',unavailable:'조회 불가 / 불완전',noData:'등록된 값 없음',noPlan:'수행 단계 미설정',open:'프로젝트 열기',all:'전체',project:'프로젝트',person:'직원',phase:'업무 단계',date:'일자',duration:'공수 (시:분)',description:'업무 설명 (선택)',status:'상태',total:'합계',week:'주차 시작일',prev:'이전',next:'다음',today:'현재 기간',save:'임시 저장',submit:'공수 제출',edit:'수정',add:'공수 추가',close:'닫기',cancel:'취소',planned:'배치',available:'가용',excess:'초과',unknown:'미확인',ownOnly:'본인의 공수만 표시합니다. 빈 칸은 미등록이며 실제 공수 0을 의미하지 않습니다.',draft:'작성 중',submitted:'제출',approved:'승인',returned:'보완 요청',void:'취소',reserve:'인력 배치 등록',reserveHelp:'선택한 프로젝트의 배치와 자기 신고 가용시간 기준입니다. 주차를 선택해 날짜별 배치를 등록하세요. 미확인 가용시간을 0으로 간주하지 않습니다.',durationInvalid:'시:분 형식으로 0:01~24:00을 입력하세요.',failed:'처리하지 못했습니다. 현재 권한과 입력값을 확인하세요.',limit:'표시 한도를 초과하여 일부 자료의 합계를 표시하지 않습니다.',readOnly:'조회 전용',reviewHelp:'내부 공수 기록의 검토입니다. 청구·빌러블 공수·인사 승인이 아닙니다. 본인의 기록은 승인할 수 없습니다.',approve:'선택 공수 승인',return:'선택 공수 보완 요청',note:'검토 사유',confirm:'확인',selected:'선택',result:'검토 결과',success:'성공',errors:'실패',noSelection:'먼저 검토 대상을 선택하세요.',noRecords:'해당 기간 기록 없음',portfolioHelp:'등록된 운영 기록 기준의 확인 필요 사항입니다. 계약 진행률이나 재무 상태를 의미하지 않습니다.',capacity:'신고 가용시간',period:'기간',pick:'프로젝트 선택',details:'상세 기록',noProjects:'참여 중인 프로젝트 없음',entrySaved:'임시 저장 완료',recorded:'등록됨',noReview:'검토할 기록 없음',managerOnly:'프로젝트 책임자만 구성원을 배치할 수 있습니다.',loading:'조회 중…',notRated:'판단 자료 없음'},
 vi:{portfolio:'Tổng quan dự án',timesheet:'Bảng giờ của tôi',reservations:'Kế hoạch nhân lực',review:'Duyệt giờ',own:'Dự án của tôi',managed:'Dự án quản lý',attention:'Cần chú ý',overdueMilestones:'Mốc quá hạn',overdueIssues:'Vấn đề quá hạn',rework:'Cần xem lại',unavailable:'Không có dữ liệu đầy đủ',noData:'Chưa có giá trị ghi nhận',noPlan:'Chưa thiết lập giai đoạn',open:'Mở dự án',all:'Tất cả',project:'Dự án',person:'Nhân viên',phase:'Hoạt động / giai đoạn',date:'Ngày',duration:'Giờ (H:MM)',description:'Mô tả (tùy chọn)',status:'Trạng thái',total:'Tổng',week:'Tuần từ',prev:'Trước',next:'Sau',today:'Kỳ hiện tại',save:'Lưu nháp',submit:'Gửi giờ',edit:'Sửa',add:'Thêm giờ',close:'Đóng',cancel:'Hủy',planned:'Đã phân bổ',available:'Khả dụng',excess:'Quá tải',unknown:'Chưa rõ',ownOnly:'Chỉ hiển thị giờ của bạn. Ô trống là chưa ghi nhận, không phải giờ bằng 0 đã xác nhận.',draft:'Nháp',submitted:'Đã gửi',approved:'Đã duyệt',returned:'Trả lại',void:'Đã hủy',reserve:'Phân bổ giờ',reserveHelp:'Chỉ phân bổ và khả dụng tự khai báo của dự án. Chọn tuần để thêm theo ngày. Không coi giờ chưa rõ là 0.',durationInvalid:'Nhập H:MM, từ 0:01 đến 24:00.',failed:'Không thể xử lý. Kiểm tra quyền và giá trị hiện tại.',limit:'Vượt giới hạn hiển thị; không hiển thị tổng một phần.',readOnly:'Chỉ đọc',reviewHelp:'Chỉ duyệt bản ghi giờ nội bộ, không phê duyệt hóa đơn, giờ tính phí hay nhân sự. Không duyệt giờ của chính mình.',approve:'Duyệt giờ đã chọn',return:'Trả lại mục đã chọn',note:'Lý do xem xét',confirm:'Xác nhận',selected:'Đã chọn',result:'Kết quả',success:'Thành công',errors:'Thất bại',noSelection:'Chọn bản ghi trước',noRecords:'Chưa có bản ghi trong kỳ',portfolioHelp:'Chỉ báo từ bản ghi vận hành, không phải tiến độ hợp đồng hay tài chính.',capacity:'Khả dụng khai báo',period:'Kỳ',pick:'Chọn dự án',details:'Bản ghi chi tiết',noProjects:'Không có dự án đang tham gia',entrySaved:'Đã lưu nháp',recorded:'Đã ghi nhận',noReview:'Không có bản ghi để duyệt',managerOnly:'Chỉ quản lý dự án được phân bổ thành viên.',loading:'Đang tải…',notRated:'Chưa có đánh giá'}
};
const monoLabels={"en":{"portfolio":"Projects","timesheet":"Timesheet","reservations":"Staffing projects","review":"Hours review","projectList":"Projects","newProject":"New project","sort":"Sort by","az":"Alphabetical (A\u2013Z)","za":"Alphabetical (Z\u2013A)","codeOrder":"Project number","search":"Search projects","active":"Active","archived":"Archive","allProjects":"All projects","today":"Today","fit":"Fit schedule","scale":"Time scale","days":"Days","weeks":"Weeks","months":"Months","milestones":"Milestones","tasks":"Tasks","templates":"Templates","phaseLabel":"Phase","allocated":"Allocated hours","logged":"Logged hours","searchPhase":"Search for project and add phase","submitWeek":"Submit week","submitConfirm":"Submit all draft or returned hours for this week?","submitResult":"Week submission","draftPrivate":"Draft hours are private until submitted. Each entry is submitted separately; partial failure is reported.","noPhaseRows":"No allocated phases or logged hours. Select a project and phase above.","phaseNotAvailable":"Phase unavailable for new time","noSchedule":"No dated phase","financeUnavailable":"Money Gantt is unavailable without authorized fee and rate data.","noDated":"No dated phases in the selected range","unknownCoverage":"Some authorized records could not be retrieved.","team":"Assigned team","addAllocation":"Assign hours","expand":"Expand phase","collapse":"Collapse phase","weekOf":"Week of","attentionOnly":"Needs attention","phaseHelp":"Expand a phase to view its team and allocate hours.","noTemplate":"Templates are applied within project setup. No firm-wide template master is configured.","phaseView":"Open phase plan","noTask":"No accessible tasks","noMilestone":"No milestones","entries":"Entries","hoursDecimal":"Hours (H:MM or decimal)","budget":"Budget / phases","details":"Details","milestonesTasks":"Milestones & tasks"},"ko":{"portfolio":"\ud504\ub85c\uc81d\ud2b8","timesheet":"\uacf5\uc218\ud45c","reservations":"\ud504\ub85c\uc81d\ud2b8 \uc778\ub825 \ubc30\uce58","review":"\uacf5\uc218 \uac80\ud1a0","projectList":"\ud504\ub85c\uc81d\ud2b8","newProject":"\uc2e0\uaddc \ud504\ub85c\uc81d\ud2b8","sort":"\uc815\ub82c","az":"\uc774\ub984 \uc624\ub984\ucc28\uc21c","za":"\uc774\ub984 \ub0b4\ub9bc\ucc28\uc21c","codeOrder":"\ud504\ub85c\uc81d\ud2b8 \ubc88\ud638","search":"\ud504\ub85c\uc81d\ud2b8 \uac80\uc0c9","active":"\uc9c4\ud589 \uc911","archived":"\ubcf4\uad00","allProjects":"\uc804\uccb4 \ud504\ub85c\uc81d\ud2b8","today":"\uc624\ub298","fit":"\uc804\uccb4 \uc77c\uc815 \ub9de\ucda4","scale":"\uc2dc\uac04 \ub2e8\uc704","days":"\uc77c","weeks":"\uc8fc","months":"\uc6d4","milestones":"\ub9c8\uc77c\uc2a4\ud1a4","tasks":"\uc5c5\ubb34","templates":"\ud15c\ud50c\ub9bf","phaseLabel":"\uc218\ud589 \ub2e8\uacc4","allocated":"\ubc30\uce58 \uacf5\uc218","logged":"\uae30\ub85d \uacf5\uc218","searchPhase":"\ud504\ub85c\uc81d\ud2b8 \ubc0f \uc218\ud589 \ub2e8\uacc4 \ucd94\uac00","submitWeek":"\uc8fc\uac04 \uacf5\uc218 \uc81c\ucd9c","submitConfirm":"\uc774\ubc88 \uc8fc\uc758 \uc791\uc131 \uc911 \ubc0f \ubcf4\uc644 \uc694\uccad \uacf5\uc218\ub97c \ubaa8\ub450 \uc81c\ucd9c\ud560\uae4c\uc694?","submitResult":"\uc8fc\uac04 \uc81c\ucd9c \uacb0\uacfc","draftPrivate":"\uc81c\ucd9c \uc804 \uae30\ub85d\uc740 \ubcf8\uc778\ub9cc \uc870\ud68c\ud569\ub2c8\ub2e4. \uae30\ub85d\ubcc4\ub85c \uc81c\ucd9c\ud558\uba70 \uc77c\ubd80 \uc2e4\ud328 \uc2dc \uacb0\uacfc\ub97c \ud45c\uc2dc\ud569\ub2c8\ub2e4.","noPhaseRows":"\ubc30\uce58\ub41c \ub2e8\uacc4 \ub610\ub294 \uae30\ub85d \uacf5\uc218\uac00 \uc5c6\uc2b5\ub2c8\ub2e4. \uc704\uc5d0\uc11c \ud504\ub85c\uc81d\ud2b8\uc640 \uc218\ud589 \ub2e8\uacc4\ub97c \uc120\ud0dd\ud558\uc138\uc694.","phaseNotAvailable":"\uc2e0\uaddc \uacf5\uc218 \ub4f1\ub85d \ubd88\uac00 \ub2e8\uacc4","noSchedule":"\uc77c\uc815 \ubbf8\uc9c0\uc815","financeUnavailable":"\uad8c\ud55c\uc774 \ud655\uc778\ub41c \uc6a9\uc5ed\ube44\u00b7\ub2e8\uac00 \uc815\ubcf4\uac00 \uc5c6\uc5b4 \ube44\uc6a9 \uac04\ud2b8\ub294 \ud45c\uc2dc\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","noDated":"\uc120\ud0dd \uae30\uac04\uc5d0 \ud45c\uc2dc\ud560 \uc77c\uc815\uc774 \uc5c6\uc2b5\ub2c8\ub2e4.","unknownCoverage":"\uc77c\ubd80 \uae30\ub85d\uc744 \uc870\ud68c\ud560 \uc218 \uc5c6\uc2b5\ub2c8\ub2e4.","team":"\ubc30\uce58 \uc778\uc6d0","addAllocation":"\uacf5\uc218 \ubc30\uce58","expand":"\ub2e8\uacc4 \ud3bc\uce58\uae30","collapse":"\ub2e8\uacc4 \uc811\uae30","weekOf":"\uc8fc\ucc28","attentionOnly":"\ud655\uc778 \ud544\uc694","phaseHelp":"\uc218\ud589 \ub2e8\uacc4\ub97c \ud3bc\uccd0 \uad6c\uc131\uc6d0\uacfc \uc8fc\ucc28\ubcc4 \ubc30\uce58\ub97c \ud655\uc778\ud569\ub2c8\ub2e4.","noTemplate":"\ud15c\ud50c\ub9bf\uc740 \uac1c\ubcc4 \ud504\ub85c\uc81d\ud2b8 \ucd08\uae30 \uc124\uc815\uc5d0\uc11c \uc801\uc6a9\ud569\ub2c8\ub2e4. \uc804\uc0ac \ud15c\ud50c\ub9bf \uc6d0\uc7a5\uc740 \uc544\uc9c1 \uc81c\uacf5\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","phaseView":"\uc218\ud589\uacc4\ud68d \uc5f4\uae30","noTask":"\uc5f0\uacb0\ub41c \uc5c5\ubb34 \uc5c6\uc74c","noMilestone":"\ub9c8\uc77c\uc2a4\ud1a4 \uc5c6\uc74c","entries":"\uae30\ub85d","hoursDecimal":"\uacf5\uc218 (\uc2dc:\ubd84 \ub610\ub294 \uc18c\uc218)","budget":"\uc608\uc0b0 / \uc218\ud589 \ub2e8\uacc4","details":"\uc0c1\uc138\uc815\ubcf4","milestonesTasks":"\ub9c8\uc77c\uc2a4\ud1a4\u00b7\uc5c5\ubb34"},"vi":{"portfolio":"D\u1ef1 \u00e1n","timesheet":"B\u1ea3ng gi\u1edd","reservations":"Nh\u00e2n l\u1ef1c d\u1ef1 \u00e1n","review":"Duy\u1ec7t gi\u1edd","projectList":"D\u1ef1 \u00e1n","newProject":"D\u1ef1 \u00e1n m\u1edbi","sort":"S\u1eafp x\u1ebfp","az":"T\u00ean A\u2013Z","za":"T\u00ean Z\u2013A","codeOrder":"M\u00e3 d\u1ef1 \u00e1n","search":"T\u00ecm d\u1ef1 \u00e1n","active":"\u0110ang th\u1ef1c hi\u1ec7n","archived":"L\u01b0u tr\u1eef","allProjects":"T\u1ea5t c\u1ea3 d\u1ef1 \u00e1n","today":"H\u00f4m nay","fit":"To\u00e0n b\u1ed9 ti\u1ebfn \u0111\u1ed9","scale":"\u0110\u01a1n v\u1ecb th\u1eddi gian","days":"Ng\u00e0y","weeks":"Tu\u1ea7n","months":"Th\u00e1ng","milestones":"M\u1ed1c","tasks":"C\u00f4ng vi\u1ec7c","templates":"M\u1eabu","phaseLabel":"Giai \u0111o\u1ea1n","allocated":"Gi\u1edd ph\u00e2n b\u1ed5","logged":"Gi\u1edd ghi nh\u1eadn","searchPhase":"T\u00ecm d\u1ef1 \u00e1n v\u00e0 th\u00eam giai \u0111o\u1ea1n","submitWeek":"G\u1eedi gi\u1edd tu\u1ea7n","submitConfirm":"G\u1eedi t\u1ea5t c\u1ea3 gi\u1edd nh\u00e1p ho\u1eb7c tr\u1ea3 l\u1ea1i c\u1ee7a tu\u1ea7n n\u00e0y?","submitResult":"K\u1ebft qu\u1ea3 g\u1eedi tu\u1ea7n","draftPrivate":"B\u1ea3n nh\u00e1p l\u00e0 ri\u00eang t\u01b0 \u0111\u1ebfn khi g\u1eedi. G\u1eedi t\u1eebng m\u1ee5c; l\u1ed7i m\u1ed9t ph\u1ea7n \u0111\u01b0\u1ee3c b\u00e1o.","noPhaseRows":"Ch\u01b0a c\u00f3 giai \u0111o\u1ea1n \u0111\u01b0\u1ee3c ph\u00e2n b\u1ed5 ho\u1eb7c gi\u1edd ghi nh\u1eadn. Ch\u1ecdn d\u1ef1 \u00e1n v\u00e0 giai \u0111o\u1ea1n \u1edf tr\u00ean.","phaseNotAvailable":"Kh\u00f4ng th\u1ec3 ghi gi\u1edd m\u1edbi cho giai \u0111o\u1ea1n","noSchedule":"Ch\u01b0a c\u00f3 l\u1ecbch","financeUnavailable":"Ch\u01b0a c\u00f3 d\u1eef li\u1ec7u ph\u00ed v\u00e0 \u0111\u01a1n gi\u00e1 \u0111\u01b0\u1ee3c ph\u00e9p cho bi\u1ec3u \u0111\u1ed3 ti\u1ec1n.","noDated":"Kh\u00f4ng c\u00f3 giai \u0111o\u1ea1n c\u00f3 ng\u00e0y trong k\u1ef3","unknownCoverage":"Kh\u00f4ng th\u1ec3 t\u1ea3i m\u1ed9t s\u1ed1 b\u1ea3n ghi.","team":"Nh\u00f3m \u0111\u01b0\u1ee3c ph\u00e2n b\u1ed5","addAllocation":"Ph\u00e2n b\u1ed5 gi\u1edd","expand":"M\u1edf giai \u0111o\u1ea1n","collapse":"Thu giai \u0111o\u1ea1n","weekOf":"Tu\u1ea7n","attentionOnly":"C\u1ea7n ch\u00fa \u00fd","phaseHelp":"M\u1edf giai \u0111o\u1ea1n \u0111\u1ec3 xem th\u00e0nh vi\u00ean v\u00e0 ph\u00e2n b\u1ed5 theo tu\u1ea7n.","noTemplate":"\u00c1p d\u1ee5ng m\u1eabu khi thi\u1ebft l\u1eadp t\u1eebng d\u1ef1 \u00e1n. Ch\u01b0a c\u00f3 danh m\u1ee5c m\u1eabu to\u00e0n c\u00f4ng ty.","phaseView":"M\u1edf k\u1ebf ho\u1ea1ch giai \u0111o\u1ea1n","noTask":"Kh\u00f4ng c\u00f3 c\u00f4ng vi\u1ec7c","noMilestone":"Kh\u00f4ng c\u00f3 m\u1ed1c","entries":"B\u1ea3n ghi","hoursDecimal":"Gi\u1edd (H:MM ho\u1eb7c th\u1eadp ph\u00e2n)","budget":"Ng\u00e2n s\u00e1ch / giai \u0111o\u1ea1n","details":"Chi ti\u1ebft","milestonesTasks":"M\u1ed1c v\u00e0 c\u00f4ng vi\u1ec7c"}};
const el=(tag,content,cls)=>{const x=document.createElement(tag);if(content!=null)x.textContent=String(content);if(cls)x.className=cls;return x};
const btn=(text,fn,cls)=>{const x=el('button',text,cls);x.type='button';x.onclick=fn;return x};
const field=(parent,label,node,required=false)=>{const x=el('label');x.append(el('span',label),node);node.setAttribute('aria-label',label);node.required=required;parent.append(x);return node};
const input=(type,value='')=>{const x=el('input');x.type=type;x.value=value;return x};
const select=(entries,value)=>{const x=el('select');for(const [id,name] of entries){const o=el('option',name);o.value=id;x.append(o)}if(value!=null)x.value=value;return x};
const addDays=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const monday=date=>addDays(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
export const hoursText=n=>n==null?'—':Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
export function parseHours(s){const v=s.trim(),m=/^(\d{1,2}):([0-5]\d)$/.exec(v);const n=m?Number(m[1])*60+Number(m[2]):/^\d{1,2}(?:\.\d{1,4})?$/.test(v)?(Number(v)<=24?Math.round(Number(v)*60):null):null;return n!==null&&n>=1&&n<=1440?n:null}
export function monthPeriod(date,offset=0){const d=new Date(date.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+offset);const start=d.toISOString().slice(0,10);d.setUTCMonth(d.getUTCMonth()+1);const end=d.toISOString().slice(0,10);return {start,end,days:Array.from({length:(Date.parse(end)-Date.parse(start))/86400000},(_,i)=>addDays(start,i))}}
// Choose the higher contrast foreground for the project's sRGB color.
function badgeInk(color){
 const [r,g,b]=[1,3,5].map(i=>{
  const c=parseInt(color.slice(i,i+2),16)/255;
  return c<=.04045?c/12.92:((c+.055)/1.055)**2.4
 });
 const luminance=.2126*r+.7152*g+.0722*b;
 return (luminance+.05)/.05>=1.05/(luminance+.05)?'#000000':'#ffffff'
}
const sumKnown=values=>values.some(v=>v!=null)?values.reduce((n,v)=>n+(v??0),0):null;
const path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/'+s;
function grid(parent,headers,rows,cls=''){
 const wrap=el('div',null,'rea-grid-wrap '+cls),tb=el('table',null,'rea-grid'),head=el('thead'),hr=el('tr');for(const h of headers){const th=el('th');th.scope='col';th.append(h instanceof Node?h:document.createTextNode(h));hr.append(th)}head.append(hr);tb.append(head);
 const body=el('tbody');for(const row of rows){const tr=el('tr');row.forEach((v,i)=>{const td=el(i?'td':'th');if(!i)td.scope='row';td.append(v instanceof Node?v:document.createTextNode(v??'—'));tr.append(td)});body.append(tr)}tb.append(body);wrap.append(tb);parent.append(wrap);return wrap
}
export const reaLabels=locale=>({... (labels[locale]??labels.en),...(monoLabels[locale]??monoLabels.en)});
export function createReaWorkflows({api,actorId,locale,localDate,enableManagement=false,shellNavigation=false,openProject,openTemplate,enableMaster=false,enableIntake=false,openDetail,getProjects,getProject,refresh,openDialog,closeDialog,isValid,state}){
 const t=reaLabels(locale);state.month??=monthPeriod(localDate).start;state.week??=monday(localDate);state.timeWeek??=monday(localDate);state.timelineStart??=addDays(monday(localDate),-14);state.timelineScale??=shellNavigation?'day':'week';state.timelineSort??=readSort();
 const sortKey=()=>actorId?'dice.projects.sort.v1.'+encodeURIComponent(actorId):null;
 function readSort(){
  try{const v=actorId&&localStorage.getItem('dice.projects.sort.v1.'+encodeURIComponent(actorId));if(['az','za','code','codeDesc','oldest','newest'].includes(v))return v}catch{}
  return 'az'
 }
 state.timelineFilter??='active';state.timelineQuery??='';state.portfolioView??='gantt';state.timeAdded??={};state.staffExpanded??={};state.reviewState??='submitted';state.portfolioScope??='all';state.portfolioFilter??='all';state.reviewResult??='';
 const active=()=>getProjects().filter(p=>!p.archived_at);
 const authorized=()=>active().filter(p=>p.role==='manager');
 async function pages(p,suffix,max=2000){
  let cursor=null,items=[];do{const r=await api('GET',path(p,suffix)+(suffix.includes('?')?'&':'?')+'limit=50'+(cursor?'&after='+encodeURIComponent(cursor):''));
   items.push(...r.items);cursor=r.next_cursor;if(items.length>max||cursor&&items.length>=max)throw Error(t.limit);
  }while(cursor);if(suffix==='phases'){const order=await api('GET',path(p,'phases/order')).catch(()=>null);if(order){const ranks=new Map(order.phase_ids.map((id,i)=>[id,i]));items.sort((a,b)=>(ranks.get(a.id)??999)-(ranks.get(b.id)??999))}}return items
 }
 async function mapProjects(list,fn){const out=[];for(let i=0;i<list.length;i+=4){if(!isValid())break;out.push(...await Promise.all(list.slice(i,i+4).map(async p=>{try{return {p,value:await fn(p),denied:false}}catch(error){return {p,value:null,denied:error?.status===401||error?.status===403}}})))}return out}
 function toolbar(parent,title,kind='month'){
  const bar=el('div',null,'rea-toolbar'),current=kind==='week'?state.week:state.month;
  const caption=el('strong',kind==='week'?t.week+' '+current:new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(current+'T00:00:00Z')));
  const change=n=>{if(kind==='week')state.week=addDays(state.week,n*7);else state.month=monthPeriod(state.month,n).start;refresh()};
  const spacer=el('span',null,'rea-toolbar-spacer');const prev=btn('‹',()=>change(-1)),next=btn('›',()=>change(1));prev.setAttribute('aria-label',t.prev);next.setAttribute('aria-label',t.next);bar.append(spacer,prev,caption,next,btn(t.today,()=>{if(kind==='week')state.week=monday(localDate);else state.month=monthPeriod(localDate).start;refresh()}));parent.append(bar);return bar
 }
 function dialog(title,build,saveLabel,action,after=refresh){
  const trigger=document.activeElement;
  const restoreFocus=()=>{if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};
  const d=el('dialog',null,'rea-record-dialog'),form=el('form'),header=el('header'),body=el('div',null,'rea-record-body'),footer=el('div',null,'rea-record-footer'),err=el('p',null,'rea-error');err.setAttribute('role','alert');
  const discard=({ko:'저장하지 않은 공수 변경을 취소할까요?',vi:'Bỏ các thay đổi giờ công chưa lưu?'})[locale]??'Discard unsaved time changes?';
  const snapshot=()=>JSON.stringify([...body.querySelectorAll('input,textarea,select')].map(x=>[x.value,x.checked]));
  const dismiss=()=>{if(!busy&&(!values?.h||snapshot()===initial||window.confirm(discard))){closeDialog();restoreFocus()}};
  const cancel=btn(t.cancel,dismiss),save=el('button',saveLabel,'rea-primary');save.type='submit';header.append(el('h3',title));footer.append(err,cancel,save);form.append(header,body,footer);d.append(form);let busy=false,op=crypto.randomUUID();const values=build(body),initial=snapshot();form.addEventListener('input',()=>{if(!busy)op=crypto.randomUUID()});
  form.onsubmit=async e=>{e.preventDefault();if(busy||!d.open)return;busy=true;save.disabled=cancel.disabled=true;err.textContent=t.loading;try{await action(values,op);if(d.open){closeDialog();after()}}catch(e){if(d.open)err.textContent=e.message===t.durationInvalid?t.durationInvalid:t.failed}finally{busy=false;save.disabled=cancel.disabled=false}};
  d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});openDialog(d);return d
 }
 function durationField(body,value=null){const x=input('text',value==null?'':hoursText(value));x.placeholder='2:30 / 2.5';x.setAttribute('inputmode','decimal');return field(body,t.hoursDecimal,x,true)}
 const minutes=x=>{const n=parseHours(x.value);if(n===null)throw Error(t.durationInvalid);return n};
 const activityLabels=({en:{activity:'Activity',category:'Work category',project:'Project work',overhead:'Overhead (non-billable project only)',unknown:'Not classified',help:'Multiple activities can be recorded in a phase and day. Overhead uses an explicitly non-billable project and the same submission/approval process.'},ko:{activity:'업무 활동',category:'공수 분류',project:'프로젝트 공수',overhead:'간접 공수 (비청구 프로젝트만)',unknown:'미분류',help:'한 단계와 일자에 여러 활동을 등록할 수 있습니다. 간접 공수는 명시적 비청구 프로젝트에서 동일한 제출·승인 절차를 따릅니다.'},vi:{activity:'Hoạt động',category:'Loại giờ công',project:'Giờ dự án',overhead:'Chi phí chung (chỉ dự án không tính phí)',unknown:'Chưa phân loại',help:'Có thể ghi nhiều hoạt động trong cùng giai đoạn và ngày. Giờ chung cần dự án không tính phí và cùng quy trình phê duyệt.'}})[locale]??{activity:'Activity',category:'Work category',project:'Project work',overhead:'Overhead (non-billable project only)',unknown:'Not classified',help:'Overhead requires an explicitly non-billable project.'};
 const chargeLabels=({
  ko:['활동별 청구 여부','청구 가능','비청구','휴가 시간 처리','휴가로 기록 · 가동률 계산에서 제외','간접 공수로 포함'],
  vi:['Tính phí hoạt động','Tính phí','Không tính phí','Xử lý giờ nghỉ','Nghỉ phép · loại khỏi tỷ lệ','Tính vào giờ chung'],
  en:['Activity billing','Billable','Non-billable','Leave treatment','Leave · exclude from utilization','Include as overhead']
 })[locale]??['Billing','Billable','Non-billable','Leave','Exclude','Include'];
 const activitySummary=(r,showUnknown=false)=>[r.activity,r.work_category==='overhead'?activityLabels.overhead:null,
  r.activity?(r.work_category==='overhead'?(r.exclude_leave==null?(showUnknown?activityLabels.unknown:null):chargeLabels[r.exclude_leave?4:5]):(r.activity_billable==null?(showUnknown?activityLabels.unknown:null):chargeLabels[r.activity_billable?1:2])):null].filter(Boolean).join(' · ');
 const patch=(p,r,state,reason,op,changes={})=>api('PATCH',path(p,'work-records/'+r.id),{expected_revision:r.revision,minutes:changes.minutes??r.minutes,note:changes.note??r.note,state,reason,...(Object.hasOwn(changes,'activity')?{activity:changes.activity,work_category:changes.work_category,...(Object.hasOwn(changes,'activity_billable')?{activity_billable:changes.activity_billable,exclude_leave:changes.exclude_leave}:{})}:{})},{idempotencyKey:op});
 function editRecord(p,phaseList,date,record=null,person=null,weekDays=null,preferredPhase=null,additional=false,overheadOnly=false,activitySeed=null){
  const allocation=person!==null,editable=record===null||allocation&&record.state==='planned'||!allocation&&['draft','returned'].includes(record.state);
  if(!editable)return;const title=allocation?t.reserve:record?t.edit:t.add;
  dialog(title,body=>{
   body.append(el('strong',p.code+' · '+p.name));if(person)body.append(el('p',person.name));
   const dateField=weekDays?field(body,t.date,select(weekDays.map(d=>[d,d]),date),true):null;if(!dateField)body.append(el('p',date));
   const phaseField=record?null:field(body,t.phase,select(phaseList.map(x=>[x.id,x.name]),preferredPhase),true);if(record)body.append(el('p',phaseList.find(x=>x.id===record.phase_id)?.name??t.unknown));
   const h=durationField(body,record?.minutes),note=field(body,t.description,el('textarea'));note.value=record?.note??'';note.maxLength=500;note.rows=2;
   let activity=null,category=null;if(!allocation){activity=field(body,activityLabels.activity,input('text',record?.activity??activitySeed?.activity??''));activity.maxLength=120;activity.required=additional||overheadOnly;category=field(body,activityLabels.category,select([['',activityLabels.unknown],['project',activityLabels.project],['overhead',activityLabels.overhead]],overheadOnly?'overhead':record?.work_category??activitySeed?.category??''));if(overheadOnly)category.disabled=true;body.append(el('p',activityLabels.help,'rea-help'))}
   let billing=null,leave=null;
   if(activity){
    const make=(n,key)=>{
     const value=(record??activitySeed)?.[key];
     const control=field(body,chargeLabels[n],select([['',activityLabels.unknown],['true',chargeLabels[n+1]],['false',chargeLabels[n+2]]],value==null?'':String(value)));
     control.name=key;return control;
    };
    billing=make(0,'activity_billable');leave=make(3,'exclude_leave');
    function toggle(reset=false){
     const overhead=category.value==='overhead';
     for(const control of [billing,leave]){
      if(reset)control.value='';
      control.disabled=!activity.value.trim()||overhead!==(control===leave);
      control.closest('label').hidden=control.disabled;
     }
    }
    activity.addEventListener('input',()=>toggle(true));
    category.addEventListener('change',()=>toggle(true));
    toggle()
   }
   return {dateField,phaseField,h,note,activity,category,billing,leave}
  },allocation?t.reserve:t.save,async(v,op)=>{
   const n=minutes(v.h),note=v.note.value,metadata=v.activity&&(v.activity.value.trim()||v.category.value||record?.activity!=null||record?.work_category!=null)?{activity:v.activity.value.trim()||null,work_category:v.category.value||null}:{};
   const value=control=>control.disabled||control.value===''?null:control.value==='true';
   if(v.activity&&(v.billing.value||v.leave.value||record?.activity_billable!=null||record?.exclude_leave!=null)){
    metadata.activity_billable=value(v.billing);metadata.exclude_leave=value(v.leave)
   }
   if(record)await patch(p,record,allocation?'planned':'draft',allocation?t.reserve:t.edit,op,{minutes:n,note,...metadata});
   else await api('POST',path(p,'work-records'),{phase_id:v.phaseField.value,person_id:person?.person_id??actorId,work_date:v.dateField?.value??date,kind:allocation?'allocation':'actual',minutes:n,note,reason:allocation?t.reserve:t.add,...metadata,...(additional?{additional_activity:true}:{})},{idempotencyKey:op})
  })
 }
 // MG-D01: weekly project/phase rows derived from planned allocation and actual work.
 async function timesheet(parent){
  const start=state.timeWeek,end=addDays(start,7),days=Array.from({length:7},(_,i)=>addDays(start,i)),bar=el('div',null,'rea-toolbar mono-timesheet-bar'),picker=select([['',t.searchPhase]]),prev=btn('<',()=>{state.timeWeek=addDays(start,-7);refresh()}),next=btn('>',()=>{state.timeWeek=addDays(start,7);refresh()}),weekLabel=el('strong',start+' / '+days[6]),submit=btn(t.submitWeek,()=>submitWeek(),'rea-primary');
  picker.setAttribute('aria-label',t.searchPhase);picker.disabled=true;submit.disabled=true;prev.setAttribute('aria-label',t.prev);next.setAttribute('aria-label',t.next);
  bar.append(picker,el('span',null,'rea-toolbar-spacer'),prev,weekLabel,next,btn(t.today,()=>{state.timeWeek=monday(localDate);refresh()}),submit);parent.append(bar,el('p',t.draftPrivate,'rea-help'));
  if(state.weekResult){parent.append(el('p',state.weekResult,'rea-result'));state.weekResult=''}
  const ps=active(),loading=el('p',t.loading);parent.append(loading);if(!ps.length){loading.textContent=t.noProjects;return}
  const data=await mapProjects(ps,async p=>{const [work,phases,intake]=await Promise.all([pages(p,'work-records?startDate='+start+'&endDateExclusive='+end),pages(p,'phases',200),enableIntake?api('GET',path(p,'intake')).catch(()=>null):null]);return {work:work.filter(x=>x.person_id===actorId),phases,nonbillable:intake?.intake?.billable===false}});
  if(!isValid())return;loading.remove();
  const ownActual=x=>x.value?.work.filter(r=>r.kind==='actual'&&r.state!=='void')??[],planned=x=>x.value?.work.filter(r=>r.kind==='allocation'&&r.state==='planned')??[];
  const eligible=p=>['planned','active'].includes(p.state),added=new Set(state.timeAdded[start]??[]),key=(p,id)=>p.id+'/'+id,choices=new Map(),rows=[];
  for(const x of data)if(x.value)for(const phase of x.value.phases)if(eligible(phase)){const id=key(x.p,phase.id);choices.set(id,{p:x.p,phase});const o=el('option',x.p.code+' / '+x.p.name+' / '+phase.name);o.value=id;picker.append(o)}
  picker.disabled=choices.size===0;picker.onchange=()=>{if(choices.has(picker.value)){added.add(picker.value);state.timeAdded[start]=[...added];refresh()}};
  const oh=({
   en:{add:'Add overhead',title:'Overhead entry',context:'Internal non-billable phase',addRow:'Add row to week',note:'Record administration, training or other indirect work using an authorized non-billable phase. It follows the normal time approval and daily limit; it is not a new commercial project.',none:'No accessible non-billable phase is configured.'},
   ko:{add:'간접 공수 등록',title:'간접 공수 등록',context:'비청구 내부 업무 단계',addRow:'주간 표에 행 추가',note:'관리·교육 등의 간접 업무를 조회 권한이 있는 비청구 단계에 기록합니다. 기존 승인과 일일 공수 제한을 적용하며 새 용역 프로젝트를 생성하지 않습니다.',none:'등록 가능한 비청구 단계가 없습니다.'},
   vi:{add:'Thêm giờ chung',title:'Ghi giờ chung',context:'Giai đoạn nội bộ không tính phí',addRow:'Thêm dòng vào tuần',note:'Ghi giờ quản trị hoặc đào tạo trong giai đoạn không tính phí được cấp quyền. Áp dụng quy trình duyệt và giới hạn ngày hiện hành.',none:'Không có giai đoạn không tính phí được cấp quyền.'}
  })[locale]??{add:'Add overhead',title:'Overhead entry',context:'Internal non-billable phase',addRow:'Add row to week',note:'Record administration, training or other indirect work using an authorized non-billable phase. It follows the normal time approval and daily limit; it is not a new commercial project.',none:'No accessible non-billable phase is configured.'};
  const overheadChoices=[...choices.entries()].filter(([id,v])=>data.some(x=>x.p.id===v.p.id&&x.value?.nonbillable));
  if(enableIntake){const addOH=btn(oh.add,()=>{
    if(!isValid()||!overheadChoices.length||document.querySelector('.rea-record-dialog[open]'))return;
    const dismiss=()=>{closeDialog();if(addOH.isConnected)addOH.focus({preventScroll:true})};
    const d=el('dialog',null,'rea-record-dialog mono-overhead-dialog'),body=el('div',null,'rea-record-body'),foot=el('div',null,'rea-record-footer');
    d.append(el('h3',oh.title),body,foot);body.append(el('p',oh.note,'rea-help'));
    const target=field(body,oh.context,select(overheadChoices.map(([id,v])=>[id,v.p.code+' / '+v.phase.name])),true),day=field(body,t.date,select(days.map(d=>[d,d]),days.includes(localDate)?localDate:days[0]),true);
    foot.append(
     btn(t.cancel,dismiss),
     btn(oh.addRow,()=>{if(!choices.has(target.value))return;added.add(target.value);state.timeAdded[start]=[...added];closeDialog();refresh()}),
     btn(t.add,()=>{const v=choices.get(target.value);if(!v)return;const date=day.value;closeDialog();editRecord(v.p,[v.phase],date,null,null,null,v.phase.id,true,true)},'rea-primary')
    );
    d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});openDialog(d)
   },'rea-overhead-add');addOH.disabled=!overheadChoices.length;addOH.title=overheadChoices.length?oh.note:oh.none;if(!overheadChoices.length)addOH.setAttribute('aria-description',oh.none);bar.insertBefore(addOH,bar.querySelector('.rea-toolbar-spacer'))}

  const dayHeaders=days.map(d=>{const x=el('div');x.append(el('span',new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'))),el('strong',d.slice(5)));if([0,6].includes(new Date(d+'T00:00:00Z').getUTCDay()))x.className='rea-weekend';return x});
  // Avoid reporting a complete week if a work record has no visible phase row.
  const known=data.every(x=>{
   if(!x.value)return false;
   const ids=new Set(x.value.phases.map(phase=>phase.id));
   return [...ownActual(x),...planned(x)].every(r=>ids.has(r.phase_id))
  }),pending=[],activityExpanded=new Set(state.timeActivityExpanded??[]),activityRowIndexes=[];
  for(const x of data){
   if(!x.value){rows.push([x.p.code+' / '+x.p.name,t.unavailable,'-',...days.map(()=> '-'),'-']);continue}
   const actual=ownActual(x),alloc=planned(x);
   for(const phase of x.value.phases){
    const records=actual.filter(r=>r.phase_id===phase.id),reservations=alloc.filter(r=>r.phase_id===phase.id),id=key(x.p,phase.id);
    if(!records.length&&!reservations.length&&!added.has(id))continue;
    const label=el('div',null,'mono-time-phase');label.append(btn(x.p.code+' / '+x.p.name,()=>openProject(x.p.id),'rea-link'),el('strong',phase.name));if(!eligible(phase))label.append(el('small',t.phaseNotAvailable));
    const cells=days.map(d=>{const rs=records.filter(r=>r.work_date===d),sum=sumKnown(rs.map(r=>r.minutes)),b=btn(sum==null?'+':hoursText(sum),()=>openCell(x.p,phase,d,rs),'rea-hour-cell');b.disabled=!eligible(phase)&&!rs.length;b.setAttribute('aria-label',x.p.code+' '+phase.name+' '+d+' '+t.add);
     if(rs.length){b.dataset.state=rs.every(r=>r.state==='approved')?'approved':rs.some(r=>r.state==='returned')?'returned':rs.some(r=>r.state==='draft')?'draft':'submitted';b.setAttribute('aria-description',hoursText(sum)+' / '+t[b.dataset.state])}return b});
    const groups=new Map();for(const r of records){const k=JSON.stringify([r.activity??null,r.work_category??null,r.activity_billable??null,r.exclude_leave??null]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(r)}
    const activityCell=el('div',null,'mono-activity-rollup');activityCell.append(el('span',[...new Set(records.map(r=>activitySummary(r)).filter(Boolean))].join(' / ')||activityLabels.unknown));
    if(groups.size){const opened=activityExpanded.has(id),labelText=locale==='ko'?'활동별 공수':locale==='vi'?'Giờ theo hoạt động':'Activity rows',expand=btn((opened?'▾ ':'▸ ')+labelText+' ('+groups.size+')',()=>{opened?activityExpanded.delete(id):activityExpanded.add(id);state.timeActivityExpanded=[...activityExpanded];refresh()},'mono-activity-expand');expand.setAttribute('aria-expanded',String(opened));activityCell.append(expand)}
    rows.push([label,activityCell,hoursText(sumKnown(reservations.map(r=>r.minutes))),...cells,hoursText(sumKnown(records.map(r=>r.minutes)))]);
    if(activityExpanded.has(id))for(const [group,rs] of groups){
     const [activity,category,activity_billable,exclude_leave]=JSON.parse(group),name=activitySummary(rs[0])||activityLabels.unknown;
     const activityHours=days.map(d=>{const dayRecords=rs.filter(r=>r.work_date===d),n=sumKnown(dayRecords.map(r=>r.minutes));
      const b=btn(n===null?'+':hoursText(n),()=>{if(dayRecords.length===1&&['draft','returned'].includes(dayRecords[0].state))editRecord(x.p,[phase],d,dayRecords[0]);else if(dayRecords.length)openCell(x.p,phase,d,dayRecords);else if(eligible(phase)&&activity)editRecord(x.p,[phase],d,null,null,null,phase.id,true,category==='overhead',{activity,category,activity_billable,exclude_leave})},'rea-hour-cell mono-activity-hour');
      b.disabled=!dayRecords.length&&(!eligible(phase)||!activity);b.setAttribute('aria-label',x.p.code+' '+phase.name+' '+name+' '+d);if(dayRecords.length)b.dataset.state=dayRecords.every(r=>r.state==='approved')?'approved':dayRecords.some(r=>r.state==='returned')?'returned':dayRecords.some(r=>r.state==='draft')?'draft':'submitted';return b});
     activityRowIndexes.push(rows.length);rows.push(['',name,'—',...activityHours,hoursText(sumKnown(rs.map(r=>r.minutes)))])
    }
    for(const r of records)if(['draft','returned'].includes(r.state))pending.push({p:x.p,r})
   }
  }
  if(!known)parent.append(el('p',t.unknownCoverage,'rea-error'));if(!rows.length)parent.append(el('p',t.noPhaseRows,'rea-help'));
  const actual=data.flatMap(ownActual);
  const loggedTotal=records=>known?hoursText(records.length?sumKnown(records.map(r=>r.minutes)):0):'-';
  const allocatedTotal=known?hoursText(sumKnown(data.flatMap(x=>planned(x).map(r=>r.minutes)))):'-';
  const kpis=el('div',null,'st-kpi-grid');
  const approvedMins=actual.filter(r=>r.state==='approved'),pendingMins=actual.filter(r=>['draft','returned'].includes(r.state));
  for(const [label,value,tone] of [[t.allocated,allocatedTotal,'planned'],[t.logged,loggedTotal(actual),'progress'],[t.approved,loggedTotal(approvedMins),'completed'],[t.draft+' / '+t.returned,loggedTotal(pendingMins),pendingMins.length?'warning':'planned']]){
   const card=el('div',null,'st-kpi-card');card.dataset.tone=tone;card.append(el('small',label),el('strong',value));kpis.append(card);
  }
  parent.append(kpis);
  rows.push([t.total,'—',allocatedTotal,...days.map(d=>loggedTotal(actual.filter(r=>r.work_date===d))),loggedTotal(actual)]);
  const timesheetGrid=grid(parent,[t.project+' / '+t.phaseLabel,activityLabels.activity,t.allocated,...dayHeaders,t.logged],rows,'rea-timesheet mono-timesheet');const rendered=timesheetGrid.querySelectorAll('tbody>tr');for(const i of activityRowIndexes)rendered[i]?.classList.add('mono-activity-detail-row');const legend=el('div',null,'rea-hours-legend');for(const k of ['draft','submitted','approved','returned']){const item=el('span',t[k]);item.dataset.state=k;legend.append(item)}parent.append(legend);submit.disabled=!known||!pending.length;
  function openCell(p,phase,date,records){
   if(!isValid()||document.querySelector('.rea-record-dialog[open]'))return;
   if(!records.length){if(eligible(phase))editRecord(p,[phase],date,null,null,null,phase.id);return}
   const trigger=document.activeElement;
   const dismiss=()=>{closeDialog();if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};
   const d=el('dialog',null,'rea-record-dialog'),body=el('div',null,'rea-record-body');d.append(el('h3',p.code+' / '+phase.name+' / '+date),body);
   for(const r of records){const row=el('div',null,'rea-entry');row.append(el('strong',hoursText(r.minutes)+' / '+t[r.state]));if(activitySummary(r,true))row.append(el('p',activitySummary(r,true)));if(r.note)row.append(el('p',r.note));if(['draft','returned'].includes(r.state))row.append(btn(t.edit,()=>{closeDialog();editRecord(p,[phase],date,r)}),btn(t.submit,()=>{closeDialog();dialog(t.submit,b=>{b.append(el('p',p.code+' / '+date+' / '+hoursText(r.minutes)));return {}},t.submit,(_,op)=>patch(p,r,'submitted',t.submit,op))}),btn(locale==='ko'?'기록 취소':locale==='vi'?'Hủy bản ghi':'Void entry',()=>{closeDialog();dialog(locale==='ko'?'기록 취소':locale==='vi'?'Hủy bản ghi':'Void entry',b=>{const reason=field(b,t.note,el('textarea'),true);reason.maxLength=500;return {reason}},t.confirm,(v,op)=>patch(p,r,'void',v.reason.value,op))}));body.append(row)}
   const foot=el('div',null,'rea-record-footer');if(eligible(phase))foot.append(btn(locale==='ko'?'활동 추가':locale==='vi'?'Thêm hoạt động':'Add activity',()=>{closeDialog();editRecord(p,[phase],date,null,null,null,phase.id,true)}));foot.append(btn(t.close,dismiss));d.append(foot);d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});openDialog(d)
  }
  function submitWeek(){if(!pending.length||!known)return;dialog(t.submitWeek,b=>{b.append(el('p',t.submitConfirm),el('p',start+' / '+days[6]),el('p',t.entries+' '+pending.length+' · '+hoursText(pending.reduce((total,x)=>total+x.r.minutes,0))));
   const totals=new Map();
   for(const {p,r} of pending)totals.set(p,(totals.get(p)??0)+r.minutes);
   const summary=el('ul',null,'mono-week-submit-summary');
   for(const [p,n] of totals)summary.append(el('li',p.code+' / '+p.name+' · '+hoursText(n)));
   b.append(summary);return {}},t.submitWeek,async()=>{
   let succeeded=0,failed=0;for(const x of pending){if(!isValid())return;try{await patch(x.p,x.r,'submitted',t.submitWeek,crypto.randomUUID());succeeded++}catch{failed++}}state.weekResult=t.submitResult+' / '+t.success+' '+succeeded+' / '+t.errors+' '+failed
  })}
 }
 // PRJ-G10: source staffing project cards, scoped to authorized managers.
 const staffLabels=({en:{search:'Search staffing projects',all:'All managed projects',active:'With active phases',empty:'No active phases',count:'active phases',back:'All staffing projects',open:'Open staffing',unknown:'Phase count unavailable',none:'No matching staffing projects',scope:'Only projects you manage. Active phases are recorded as active, not inferred from dates.'},ko:{search:'인력 배치 프로젝트 검색',all:'전체 담당 프로젝트',active:'진행 중 단계 있음',empty:'진행 중 단계 없음',count:'진행 중 단계',back:'전체 인력 배치 프로젝트',open:'인력 배치 열기',unknown:'단계 조회 불가',none:'검색 결과 없음',scope:'담당 프로젝트만 표시합니다. 진행 중 단계는 등록된 상태를 기준으로 합니다.'},vi:{search:'Tìm dự án nhân lực',all:'Tất cả dự án quản lý',active:'Có giai đoạn đang hoạt động',empty:'Không có giai đoạn đang hoạt động',count:'giai đoạn đang hoạt động',back:'Tất cả dự án nhân lực',open:'Mở kế hoạch nhân lực',unknown:'Không có số liệu giai đoạn',none:'Không có dự án phù hợp',scope:'Chỉ hiển thị dự án bạn quản lý. Trạng thái giai đoạn dựa trên bản ghi.'}})[locale]??{search:'Search staffing projects',all:'All managed projects',active:'With active phases',empty:'No active phases',count:'active phases',back:'All staffing projects',open:'Open staffing',unknown:'Phase count unavailable',none:'No matching staffing projects',scope:'Only projects you manage. Active phases are recorded as active, not inferred from dates.'};
 async function staffingCards(parent,ps){
  const st=staffLabels,bar=el('div',null,'rea-toolbar mono-staff-project-toolbar'),q=input('search',state.staffQuery??''),f=select([['all',st.all],['active',st.active],['empty',st.empty]],state.staffFilter??'all'),status=el('p',t.loading),cards=el('div',null,'mono-staff-project-grid');
  q.placeholder=st.search;q.setAttribute('aria-label',st.search);f.setAttribute('aria-label',st.all);status.setAttribute('role','status');
  status.className='mono-staff-project-status';bar.append(f,q,status);parent.append(bar,el('p',st.scope,'rea-help mono-staff-project-scope'),cards);
  const entries=await mapProjects(ps,async p=>{const phases=await pages(p,'phases',200),intake=enableIntake?await api('GET',path(p,'intake')).catch(()=>null):null;return {active:phases.filter(x=>x.state==='active').length,total:phases.length,color:intake?.intake?.color}});
  if(!isValid())return;
  function draw(){
   cards.replaceChildren();const term=q.value.trim().toLocaleLowerCase(),filter=f.value;
   const rows=entries.filter(({p,value:v})=>(!term||(p.code+' '+p.name).toLocaleLowerCase().includes(term))&&(filter==='all'||v!==null&&(filter==='active'?v.active>0:v.active===0)));
   status.textContent=rows.length+' / '+entries.length+' '+t.projectList;
   if(entries.some(x=>x.value===null))status.textContent+=' · '+st.unknown;
   if(!rows.length){cards.append(el('p',st.none));return}
   for(const {p,value:v} of rows){
    const card=btn('',()=>{state.staffDetailId=p.id;openProject(p.id,'reservations')},'mono-staff-project-card');
    card.dataset.projectId=p.id;card.setAttribute('aria-label',st.open+' '+p.code+' / '+p.name);
    const top=el('span',null,'mono-staff-project-title'),swatch=el('span',null,'mono-staff-card-swatch'),name=el('strong',p.name),arrow=el('span','›','mono-staff-card-arrow');
    arrow.setAttribute('aria-hidden','true');swatch.setAttribute('aria-hidden','true');
    if(/^#[0-9A-F]{6}$/i.test(v?.color??''))swatch.style.background=v.color;
    top.append(swatch,name);card.append(top,el('small',p.code+' · '+t.active,'mono-staff-card-status'),el('span',v===null?st.unknown:v.active+' '+st.count,'mono-staff-card-count'),arrow);
    cards.append(card)
   }
  }
  q.oninput=()=>{state.staffQuery=q.value;draw()};f.onchange=()=>{state.staffFilter=f.value;draw()};draw();if(state.staffFocusId){const id=state.staffFocusId;state.staffFocusId=null;const card=[...cards.querySelectorAll('.mono-staff-project-card')].find(x=>x.dataset.projectId===id);if(isValid())(card??q).focus({preventScroll:true})}
 }
 // MG-D02: project-specific staffing; phases expand to the team.
 async function reservations(parent){
  const p=getProject(),ps=authorized();
  if(shellNavigation&&(!p||state.staffDetailId!==p.id||!ps.some(x=>x.id===p.id))){state.staffDetailId=null;return staffingCards(parent,ps)}
  if(shellNavigation){const back=btn(staffLabels.back,()=>{state.staffFocusId=p.id;state.staffDetailId=null;refresh()},'rea-link mono-staff-back');parent.append(back)}
  const bar=toolbar(parent,t.reservations,'week');parent.append(el('p',t.phaseHelp+' '+t.reserveHelp,'rea-help'));if(!p||p.role!=='manager'||p.archived_at){parent.append(el('p',t.managerOnly));const s=select(ps.map(x=>[x.id,x.code+' / '+x.name]));if(ps.length)parent.append(s,btn(t.open,()=>openProject(s.value,'reservations')));return}
  const picker=select(ps.map(x=>[x.id,x.code+' / '+x.name]),p.id);picker.setAttribute('aria-label',t.pick);picker.onchange=()=>{if(shellNavigation)state.staffDetailId=picker.value;openProject(picker.value,'reservations')};bar.append(picker,btn(t.details,()=>openDetail('people')));
  const weeks=Array.from({length:4},(_,i)=>addDays(state.week,i*7));let values,phases,records,roster;
  const planText=({en:{planned:'Team plan',scheduled:'Scheduled (all dates)',balance:'Remaining',stale:'Budget changed: review team plan',unknown:'Team plan unavailable',none:'No team plan'},ko:{planned:'팀 계획 공수',scheduled:'전체 예약 공수',balance:'잔여 공수',stale:'예산 변경: 팀 배분 재검토',unknown:'팀 계획 조회 불가',none:'팀 계획 없음'},vi:{planned:'Giờ kế hoạch nhóm',scheduled:'Đã bố trí (mọi ngày)',balance:'Còn lại',stale:'Ngân sách đã đổi: xem lại kế hoạch',unknown:'Không tải được kế hoạch nhóm',none:'Chưa có kế hoạch nhóm'}})[locale]??{planned:'Team plan',scheduled:'Scheduled (all dates)',balance:'Remaining',stale:'Budget changed: review team plan',unknown:'Team plan unavailable',none:'No team plan'};
  const teamPromise=enableMaster?api('GET',path(p,'master-data/staffing-plan')).catch(()=>null):Promise.resolve(null);
  try{[values,phases,records,roster]=await Promise.all([Promise.all(weeks.map(d=>api('GET',path(p,'weekly-staffing?startDate='+d)))),pages(p,'phases',200),pages(p,'work-records?startDate='+weeks[0]+'&endDateExclusive='+addDays(weeks[3],7)),api('GET',path(p,'people'))])}catch{if(isValid())parent.append(el('p',t.failed));return}if(!isValid())return;
  const team=await teamPromise;if(!isValid())return;
  // Do not combine results from stale project, role or week snapshots.
  if(values.some((x,i)=>x.project_id!==p.id||x.scope!=='active_project_members'||x.start_date!==weeks[i])||records.some(r=>r.project_id!==p.id)){
   parent.append(el('p',t.failed));return
  }
  const planByPhase=new Map((team?.items??[]).map(x=>[x.phase_id,x]));
  if(enableMaster)parent.append(el('p',team?planText.planned+' · '+planText.scheduled+' · '+planText.balance:planText.unknown,'rea-help'));
  const activeIds=new Set(roster.items.map(x=>x.id));
  const alloc=records.filter(r=>r.kind==='allocation'&&r.state==='planned'&&activeIds.has(r.person_id)),people=roster.items,expanded=new Set(state.staffExpanded[p.id]??[]);if(!phases.length){parent.append(el('p',t.noPlan));return}
  const rows=[],inWeek=(r,w)=>r.work_date>=w&&r.work_date<addDays(w,7),eligible=(phase,date)=>['planned','active'].includes(phase.state)&&(!phase.forecast_start||date>=phase.forecast_start)&&(!phase.forecast_finish||date<=phase.forecast_finish);
  const concurrent=new Map(),byPersonDay=(id,date)=>JSON.stringify([id,date]);
  for(const r of alloc){
   const key=byPersonDay(r.person_id,r.work_date);
   if(!concurrent.has(key))concurrent.set(key,new Set());
   concurrent.get(key).add(r.phase_id);
  }
  const shared=locale==='ko'?'같은 날 여러 단계에 배치':locale==='vi'?'Nhiều giai đoạn cùng ngày':'Multiple phases on the same day';
  const parallel=(id,d)=>concurrent.get(byPersonDay(id,d))?.size>1;
  const vizCopy=({en:{title:'Staffing timeline',forecast:'Forecast phase interval',reserved:'Recorded reservation',noDates:'No dated forecast',unknown:'No recorded reservation',week:'Week'},ko:{title:'인력 배치 타임라인',forecast:'단계 예상 일정',reserved:'등록된 배치 공수',noDates:'일정 미등록',unknown:'배치 기록 없음',week:'주'},vi:{title:'Tiến độ nhân lực',forecast:'Khoảng thời gian dự kiến',reserved:'Giờ đã bố trí',noDates:'Chưa có ngày dự kiến',unknown:'Chưa ghi nhận bố trí',week:'Tuần'}})[locale]??{title:'Staffing timeline',forecast:'Forecast phase interval',reserved:'Recorded reservation',noDates:'No dated forecast',unknown:'No recorded reservation',week:'Week'};
  const visual=el('section',null,'mono-staff-timeline');visual.setAttribute('aria-label',vizCopy.title);
  const visualHead=el('div',null,'mono-staff-timeline-head'),visualAxis=el('div',null,'mono-staff-axis');visualHead.append(el('strong',vizCopy.title),visualAxis);
  for(const w of weeks)visualAxis.append(el('span',w.slice(5)));
  visual.append(visualHead);
  const moveLabel=locale==='ko'?'배치 날짜 이동':locale==='vi'?'Dời ngày bố trí':'Move allocation date';let draggedAllocation=null,draggedWeekCopy=null;
  const copyCopy=({
   en:{action:'Copy week to next weeks',title:'Copy weekly allocations',notice:'Source week allocations stay unchanged. Only planned allocations are copied; actual timesheets and financial rates are not modified.',sourceWeek:'Source week',weeksCount:'Subsequent weeks',preview:'Preview target allocations',confirm:'Confirm copy',outside:'Outside eligible phase dates',overlap:'Target date already has a planned allocation',conflict:'Unable to copy: check stale source revision, overlapping planned target, eligible phase dates or manager permission.',dragHint:'Drag horizontally to a later week to copy planned hours'},
   ko:{action:'다음 주로 복사',title:'주간 배치 복사',notice:'원본 주차 배치는 변경되지 않습니다. 계획 배치만 복사하며 실제 공수표와 단가는 수정하지 않습니다.',sourceWeek:'원본 주차',weeksCount:'복사할 후속 주 수',preview:'복사 대상 미리보기',confirm:'복사 확정',outside:'단계 예상 일정 범위 밖의 날짜입니다',overlap:'대상 날짜에 이미 계획 배치가 있습니다',conflict:'복사할 수 없습니다. 원본 변경 여부, 대상 중복 배치, 단계 일정 또는 관리자 권한을 확인하세요.',dragHint:'이후 주차로 가로 드래그하여 계획 공수를 복사할 수 있습니다'},
   vi:{action:'Sao chép sang tuần sau',title:'Sao chép phân bổ theo tuần',notice:'Phân bổ tuần nguồn được giữ nguyên. Chỉ sao chép phân bổ dự kiến; không thay đổi bảng giờ thực tế hay đơn giá.',sourceWeek:'Tuần nguồn',weeksCount:'Số tuần kế tiếp',preview:'Xem trước phân bổ đích',confirm:'Xác nhận sao chép',outside:'Ngoài phạm vi ngày hợp lệ của giai đoạn',overlap:'Ngày đích đã có phân bổ dự kiến',conflict:'Không thể sao chép: kiểm tra phiên bản nguồn, trùng phân bổ đích, ngày giai đoạn hoặc quyền quản lý.',dragHint:'Kéo ngang sang tuần sau để sao chép giờ dự kiến'}
  })[locale]??{action:'Copy week to next weeks',title:'Copy weekly allocations',notice:'Source week allocations stay unchanged. Only planned allocations are copied; actual timesheets and financial rates are not modified.',sourceWeek:'Source week',weeksCount:'Subsequent weeks',preview:'Preview target allocations',confirm:'Confirm copy',outside:'Outside eligible phase dates',overlap:'Target date already has a planned allocation',conflict:'Unable to copy: check stale source revision, overlapping planned target, eligible phase dates or manager permission.',dragHint:'Drag horizontally to a later week to copy planned hours'};
  const moveAllocation=(r,phase,target)=>{
   if(!isValid()||!eligible(phase,target)||r.work_date===target)return;
   dialog(moveLabel,b=>{b.append(el('p',phase.name+' / '+r.work_date+' → '+target+' / '+hoursText(r.minutes)));const reason=field(b,t.note,el('textarea'),true);reason.maxLength=500;return {reason}},t.confirm,(v,op)=>api('POST',path(p,'work-records/'+r.id+'/move'),{expected_revision:r.revision,work_date:target,reason:v.reason.value},{idempotencyKey:op}))
  };
  const visualDates=Array.from({length:28},(_,i)=>addDays(weeks[0],i)),rangeStart=Date.parse(weeks[0]),rangeEnd=Date.parse(addDays(weeks[3],7)),fraction=d=>(Date.parse(d)-rangeStart)/(rangeEnd-rangeStart)*100;
  function visualRow(phase,records,label,person=null){
   const row=el('div',null,'mono-staff-timeline-row'),title=el('span',label,'mono-staff-timeline-name'),track=el('div',null,'mono-staff-timeline-track');
   title.title=label;row.dataset.phaseId=phase.id;if(person){row.dataset.personId=person.id;title.classList.add('mono-staff-timeline-person')}
   row.append(title,track);visual.append(row);
   if(person){const targetDate=event=>{const rect=track.getBoundingClientRect();return visualDates[Math.max(0,Math.min(27,Math.floor((event.clientX-rect.x)/rect.width*28)))]};
    track.ondragover=e=>{const r=draggedAllocation;if(r&&r.phase_id===phase.id&&r.person_id===person.id&&eligible(phase,targetDate(e))&&r.work_date!==targetDate(e)){e.preventDefault();track.dataset.dropAllowed='true';e.dataTransfer.dropEffect='move'}};
    track.ondragleave=e=>{if(!track.contains(e.relatedTarget))delete track.dataset.dropAllowed};
    track.ondrop=e=>{const r=draggedAllocation,date=targetDate(e);draggedAllocation=null;delete track.dataset.dropAllowed;if(r&&r.phase_id===phase.id&&r.person_id===person.id&&eligible(phase,date)){e.preventDefault();moveAllocation(r,phase,date)}}
   }
   for(let i=1;i<4;i++){const line=el('i',null,'mono-staff-weekline');line.style.left=i*25+'%';track.append(line)}
   if(phase.forecast_start&&phase.forecast_finish){const start=Math.max(0,fraction(phase.forecast_start)),finish=Math.min(100,fraction(addDays(phase.forecast_finish,1)));if(finish>start){const band=el('span',null,'mono-staff-forecast');band.style.left=start+'%';band.style.width=finish-start+'%';band.title=vizCopy.forecast+' '+phase.forecast_start+' / '+phase.forecast_finish;track.append(band)}}
   const totals=new Map();for(const r of records)totals.set(r.work_date,(totals.get(r.work_date)??0)+r.minutes);
   const titleTotal=[...totals.values()].reduce((n,v)=>n+v,0);if(totals.size){title.title=label+' / '+hoursText(titleTotal);const total=el('small',hoursText(titleTotal),'mono-staff-track-total');title.append(total)}
   // A continuous run is only adjacent days with actual allocation records.
   // Each day remains an independent action; the background carries no new data.
   for(let i=0;i<visualDates.length;){if(!totals.has(visualDates[i])){i++;continue}let j=i+1;while(j<visualDates.length&&totals.has(visualDates[j]))j++;
    const band=el('span',null,'mono-staff-reservation-run');band.style.left=i/28*100+'%';band.style.width=(j-i)/28*100+'%';band.setAttribute('aria-hidden','true');track.append(band);i=j}

   for(const [i,date] of visualDates.entries()){
    const n=totals.get(date);if(n==null)continue;
    const split=person&&parallel(person.id,date);
    const text=label+' / '+date+' / '+hoursText(n)+(split?' / '+shared:''),b=btn('',()=>{if(person){const rs=records.filter(r=>r.work_date===date);openAllocations(phase,person,rs,[])}else{expanded.add(phase.id);state.staffExpanded[p.id]=[...expanded];refresh()}},'mono-staff-day-block');
    if(split)b.dataset.parallel='true';
    b.style.left=(i/28*100)+'%';b.style.width=(100/28)+'%';b.dataset.minutes=String(n);b.dataset.date=date;b.dataset.joinBefore=String(i>0&&totals.has(visualDates[i-1]));b.dataset.joinAfter=String(i<27&&totals.has(visualDates[i+1]));b.textContent=hoursText(n);b.setAttribute('aria-label',text);b.title=text;if(person){const rs=records.filter(r=>r.work_date===date);if(rs.length===1&&rs[0].state==='planned'){b.draggable=true;b.ondragstart=e=>{draggedAllocation=rs[0];e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',rs[0].id)};b.ondragend=()=>{draggedAllocation=null;for(const x of visual.querySelectorAll('[data-drop-allowed]'))delete x.dataset.dropAllowed}}}track.append(b)
   }
   if(!records.length)track.append(el('small',phase.forecast_start&&phase.forecast_finish?vizCopy.unknown:vizCopy.noDates,'mono-staff-no-record'));
  }
  const key=el('div',null,'mono-staff-timeline-legend');key.append(el('span',vizCopy.forecast),el('span',vizCopy.reserved));visual.append(key);parent.append(visual);
  for(const phase of phases){
   const own=alloc.filter(r=>r.phase_id===phase.id),isOpen=expanded.has(phase.id),label=btn((isOpen?'v ':'> ')+phase.name,()=>{isOpen?expanded.delete(phase.id):expanded.add(phase.id);state.staffExpanded[p.id]=[...expanded];refresh()},'rea-link');label.setAttribute('aria-expanded',String(isOpen));label.setAttribute('aria-label',(isOpen?t.collapse:t.expand)+' '+phase.name);
   const phasePlan=planByPhase.get(phase.id),phaseLabel=el('div',null,'mono-staff-plan-label');phaseLabel.append(label);
   const summary=(v)=>{const d=el('div',null,'mono-staff-plan-summary');if(!v){d.append(el('small',planText.none));return d}if(v.stale){d.append(el('small',planText.stale));return d}
    const planned=v.people.reduce((n,x)=>n+x.planned_minutes,0),scheduled=v.people.reduce((n,x)=>n+x.scheduled_minutes,0);
    d.append(el('small',planText.planned+' '+hoursText(planned)),el('small',planText.scheduled+' '+hoursText(scheduled)),el('strong',planText.balance+' '+(scheduled>planned?'-':'')+hoursText(Math.abs(planned-scheduled))));
    if(planned>0){const meter=el('span',null,'mono-staff-meter'),fill=el('span');fill.style.width=Math.min(100,scheduled/planned*100)+'%';meter.append(fill);d.append(meter)}if(scheduled>planned)d.dataset.excess='true';return d};
   if(enableMaster&&team)phaseLabel.append(summary(phasePlan));
   visualRow(phase,own,phase.name);
   rows.push([phaseLabel,...weeks.map(w=>{const n=sumKnown(own.filter(r=>inWeek(r,w)).map(r=>r.minutes));return el('div',n==null?'-':hoursText(n),'mono-phase-allocation')})]);
   if(!isOpen)continue;
   for(const person of people){const personLabel=el('div',null,'mono-staff-plan-label');personLabel.append(el('span',person.name,'mono-staff-person'));const personPlan=phasePlan?.people.find(r=>r.person_id===person.id);
   if(personPlan)personLabel.append(summary({stale:phasePlan.stale,people:[personPlan]}));
   visualRow(phase,own.filter(r=>r.person_id===person.id),person.name,person);
   const rowCells=[];
   rows.push([personLabel,...weeks.map((w,i)=>{
     const rs=own.filter(r=>r.person_id===person.id&&inWeek(r,w)),n=sumKnown(rs.map(r=>r.minutes)),ds=values[i].items.find(x=>x.person_id===person.id)?.days??[],known=ds.filter(d=>d.available_minutes!=null).length,cap=known===7?sumKnown(ds.map(d=>d.available_minutes)):null,allowedDates=Array.from({length:7},(_,j)=>addDays(w,j)).filter(d=>eligible(phase,d));
     const cell=btn('',()=>{if(rs.length)openAllocations(phase,person,rs,allowedDates,w);else if(allowedDates.length)editRecord(p,[phase],allowedDates[0],null,{person_id:person.id,name:person.name},allowedDates,phase.id)},'rea-reservation-cell');
     cell.dataset.phaseId=phase.id;cell.dataset.personId=person.id;cell.dataset.weekStart=w;
     const capacity=t.capacity+' '+(cap==null?t.unknown+' ('+known+'/7)':hoursText(cap));
     const load=n==null||!(cap>0)?null:n/cap*100;
     const conflict=rs.some(r=>parallel(person.id,r.work_date));
     const excess=ds.some(x=>x.project_plan_excess_minutes>0)||load>100;
     cell.setAttribute('aria-label',person.name+' '+phase.name+' '+w+' '+t.reserve);
     cell.setAttribute('aria-description',[n!=null&&t.planned+' '+hoursText(n),capacity,
      load!=null&&Math.round(load)+'%',conflict&&shared,excess&&t.excess].filter(Boolean).join(' · '));
     cell.disabled=!rs.length&&!allowedDates.length;
     cell.append(el('strong',n==null?'+':hoursText(n)),el('small',capacity));
     if(conflict)cell.append(el('small',shared,'mono-staff-conflict'));
     const meter=el('span',null,'mono-staff-meter');meter.dataset.known=String(load!==null);
     if(load!==null){
      const fill=el('span');fill.style.width=Math.min(100,Math.max(0,load))+'%';meter.append(fill);
      meter.setAttribute('aria-label',Math.round(load)+'% '+t.capacity)
     }
     cell.append(meter);
     if(excess){cell.dataset.excess='true';cell.append(el('small',t.excess))}
     if(rs.length&&['planned','active'].includes(phase.state)){
      cell.draggable=true;cell.title=copyCopy.dragHint;
      cell.ondragstart=e=>{draggedWeekCopy={phase,person,sourceWeek:w,sourceIdx:i,records:rs};e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData('text/plain',phase.id+':'+person.id+':'+w)};
      cell.ondragend=()=>{draggedWeekCopy=null;for(const c of rowCells)delete c.dataset.copyTarget};
     }
     cell.ondragover=e=>{const d=draggedWeekCopy;if(d&&d.phase.id===phase.id&&d.person.id===person.id&&i>d.sourceIdx){e.preventDefault();e.dataTransfer.dropEffect='copy';for(let k=0;k<rowCells.length;k++){if(k>d.sourceIdx&&k<=i)rowCells[k].dataset.copyTarget='true';else delete rowCells[k].dataset.copyTarget}}};
     cell.ondragleave=e=>{if(!cell.contains(e.relatedTarget))delete cell.dataset.copyTarget};
     cell.ondrop=e=>{const d=draggedWeekCopy;draggedWeekCopy=null;for(const c of rowCells)delete c.dataset.copyTarget;if(d&&d.phase.id===phase.id&&d.person.id===person.id&&i>d.sourceIdx){e.preventDefault();openCopyWeekDialog(d.phase,d.person,d.sourceWeek,d.records,i-d.sourceIdx)}};
     rowCells.push(cell);return cell
    })])}
  }
  grid(parent,[t.phaseLabel,...weeks.map(w=>t.weekOf+' '+w)],rows,'rea-reservations mono-staffing');
  function openCopyWeekDialog(phase,person,sourceWeek,sourceRecords,initialCount=1,returnFocus=null){
   if(!isValid()||!sourceRecords.length||!['planned','active'].includes(phase.state))return;
   const trigger=returnFocus??document.activeElement;
   const dismissCopy=()=>{closeDialog();if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};
   const ordered=[...sourceRecords].sort((a,b)=>a.work_date.localeCompare(b.work_date)||a.id.localeCompare(b.id));
   const existingDates=new Set(alloc.filter(r=>r.phase_id===phase.id&&r.person_id===person.id).map(r=>r.work_date));
   const d=el('dialog',null,'rea-record-dialog mono-staff-copy-dialog'),form=el('form'),header=el('header'),body=el('div',null,'rea-record-body'),footer=el('div',null,'rea-record-footer'),err=el('p',null,'rea-error');
   err.setAttribute('role','alert');header.append(el('h3',copyCopy.title));
   body.append(el('strong',p.code+' · '+p.name),el('p',person.name+' / '+phase.name),el('p',copyCopy.sourceWeek+': '+sourceWeek),el('p',copyCopy.notice,'rea-help'));
   const count=field(body,copyCopy.weeksCount,select(Array.from({length:12},(_,idx)=>[String(idx+1),String(idx+1)]),String(Math.max(1,Math.min(12,initialCount)))),true);
   const previewHeading=el('strong',copyCopy.preview),previewList=el('ul',null,'mono-staff-copy-preview'),previewStatus=el('p',null,'rea-error');
   previewStatus.setAttribute('role','status');
   body.append(previewHeading,previewList,previewStatus);
   const reason=field(body,t.note,el('textarea'),true);reason.maxLength=500;reason.rows=2;
   const cancel=btn(t.cancel,()=>{if(!busy)dismissCopy()}),submit=el('button',copyCopy.confirm,'rea-primary');submit.type='submit';
   footer.append(err,cancel,submit);form.append(header,body,footer);d.append(form);
   let busy=false,op=crypto.randomUUID(),blocked=false,targetWeeks=[];
   function renderPreview(){
    const n=Number(count.value),sourceMs=Date.parse(sourceWeek+'T00:00:00Z');
    targetWeeks=Array.from({length:n},(_,idx)=>addDays(sourceWeek,(idx+1)*7));
    previewList.replaceChildren();blocked=false;const reasons=new Set();
    for(const tw of targetWeeks){
     for(const r of ordered){
      const offset=Math.round((Date.parse(r.work_date+'T00:00:00Z')-sourceMs)/86400000);
      const targetDate=addDays(tw,offset),issues=[];
      if(!eligible(phase,targetDate)){issues.push(copyCopy.outside);reasons.add(copyCopy.outside);blocked=true}
      if(existingDates.has(targetDate)){issues.push(copyCopy.overlap);reasons.add(copyCopy.overlap);blocked=true}
      const item=el('li',r.work_date+' → '+targetDate+' · '+hoursText(r.minutes)+(issues.length?' ('+issues.join(' / ')+')':''));
      if(issues.length)item.dataset.conflict='true';
      previewList.append(item)
     }
    }
    previewStatus.textContent=[...reasons].join(' · ');
    submit.disabled=busy||blocked;
   }
   count.onchange=()=>{if(!busy){op=crypto.randomUUID();err.textContent='';renderPreview()}};
   reason.addEventListener('input',()=>{if(!busy){op=crypto.randomUUID();err.textContent=''}});
   renderPreview();
   form.onsubmit=async e=>{
    e.preventDefault();if(busy||blocked||!d.open||!isValid())return;
    busy=true;submit.disabled=cancel.disabled=count.disabled=reason.disabled=true;err.textContent=t.loading;
    try{
     await api('POST',path(p,'work-records/copy-week'),{phase_id:phase.id,person_id:person.id,source_week_start:sourceWeek,target_week_starts:targetWeeks,expected_sources:ordered.map(r=>({id:r.id,expected_revision:r.revision})),reason:reason.value},{idempotencyKey:op});
     if(d.open){closeDialog();refresh()}
    }catch{
     if(d.open){err.textContent=copyCopy.conflict;busy=false;cancel.disabled=count.disabled=reason.disabled=false;submit.disabled=blocked}
    }
   };
   d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)dismissCopy()});
   openDialog(d)
  }
  function openAllocations(phase,person,records,dates,sourceWeek=null){const trigger=document.activeElement;const dismiss=()=>{closeDialog();if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};const d=el('dialog',null,'rea-record-dialog'),body=el('div',null,'rea-record-body');d.append(el('h3',person.name+' / '+phase.name),body);for(const r of records){const row=el('div',null,'rea-entry');row.append(el('strong',r.work_date+' / '+hoursText(r.minutes)),btn(t.edit,()=>{closeDialog();editRecord(p,[phase],r.work_date,r,{person_id:person.id,name:person.name})}),btn(moveLabel,()=>{closeDialog();dialog(moveLabel,b=>{const date=field(b,t.date,input('date',r.work_date),true),reason=field(b,t.note,el('textarea'),true);reason.maxLength=500;return {date,reason}},t.confirm,(v,op)=>api('POST',path(p,'work-records/'+r.id+'/move'),{expected_revision:r.revision,work_date:v.date.value,reason:v.reason.value},{idempotencyKey:op}))}));body.append(row)}const f=el('div',null,'rea-record-footer');const weekStart=sourceWeek??(records[0]?monday(records[0].work_date):null);const weekRecords=weekStart?alloc.filter(r=>r.phase_id===phase.id&&r.person_id===person.id&&inWeek(r,weekStart)):[];if(weekStart&&weekRecords.length&&['planned','active'].includes(phase.state))f.append(btn(copyCopy.action,()=>{closeDialog();openCopyWeekDialog(phase,person,weekStart,weekRecords,1,trigger)}));if(dates.length)f.append(btn(t.addAllocation,()=>{closeDialog();editRecord(p,[phase],dates[0],null,{person_id:person.id,name:person.name},dates,phase.id)}));f.append(btn(t.close,dismiss));d.append(f);d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});openDialog(d)}
 }
 async function review(parent){
  const period=monthPeriod(state.month),bar=toolbar(parent,t.review);parent.append(el('p',t.reviewHelp,'rea-help'));
  const filter=select([['submitted',t.submitted],['approved',t.approved],['returned',t.returned],['all',t.all]],state.reviewState);filter.setAttribute('aria-label',t.status);filter.onchange=()=>{state.reviewState=filter.value;refresh()};bar.append(filter);
  if(state.reviewResult){parent.append(el('p',state.reviewResult,'rea-result'));state.reviewResult=''}
  const ps=authorized();if(!ps.length){parent.append(el('p',t.noReview));return}
  const data=await mapProjects(ps,async p=>{const [work,phases,roster]=await Promise.all([pages(p,'work-records?startDate='+period.start+'&endDateExclusive='+period.end),pages(p,'phases',200),api('GET',path(p,'people'))]);return {work,phases,roster:roster.items}});
  if(!isValid())return;const records=data.flatMap(x=>x.value?x.value.work.filter(r=>r.kind==='actual'&&r.person_id!==actorId&&['submitted','approved','returned'].includes(r.state)&&(state.reviewState==='all'||r.state===state.reviewState)).map(r=>({p:x.p,r,person:x.value.roster.find(y=>y.id===r.person_id)?.name??t.unknown,phase:x.value.phases.find(y=>y.id===r.phase_id)?.name??t.unknown})):[]).sort((a,b)=>b.r.work_date.localeCompare(a.r.work_date));
  const allReviewable=data.flatMap(x=>x.value?x.value.work.filter(r=>r.kind==='actual'&&r.person_id!==actorId&&['submitted','approved','returned'].includes(r.state)):[]);
  const reviewKnown=!data.some(x=>x.value===null);
  const revKpis=el('div',null,'st-kpi-grid');
  const revSum=list=>reviewKnown?hoursText(list.length?sumKnown(list.map(r=>r.minutes)):0):'—';
  for(const [label,value,tone] of [[t.submitted,revSum(allReviewable.filter(r=>r.state==='submitted')),'warning'],[t.approved,revSum(allReviewable.filter(r=>r.state==='approved')),'completed'],[t.returned,revSum(allReviewable.filter(r=>r.state==='returned')),allReviewable.some(r=>r.state==='returned')?'danger':'planned'],[t.total,revSum(allReviewable),'progress']]){
   const card=el('div',null,'st-kpi-card');card.dataset.tone=tone;card.append(el('small',label),el('strong',value));revKpis.append(card);
  }
  parent.append(revKpis);
  if(data.some(x=>x.value===null))parent.append(el('p',t.unavailable,'rea-error'));const selected=new Set(),counter=el('span',t.selected+' 0'),approve=btn(t.approve,()=>confirmReview('approved'),'rea-primary'),sendBack=btn(t.return,()=>confirmReview('returned'));approve.disabled=sendBack.disabled=true;
  const update=()=>{counter.textContent=t.selected+' '+selected.size;approve.disabled=!selected.size||[...selected].some(x=>x.r.state!=='submitted');sendBack.disabled=!selected.size||[...selected].some(x=>!['submitted','approved'].includes(x.r.state))};
  const actions=el('div',null,'rea-toolbar');actions.append(counter,approve,sendBack);parent.append(actions);
  if(!records.length){parent.append(el('p',t.noReview));return}
  grid(parent,[t.selected,t.date,t.person,t.project,t.phase,t.description,t.duration,t.status],records.map(x=>{const c=input('checkbox');c.setAttribute('aria-label',x.p.code+' '+x.person+' '+x.r.work_date+' '+hoursText(x.r.minutes));c.disabled=x.r.state==='returned';c.onchange=()=>{c.checked?selected.add(x):selected.delete(x);update()};return [c,x.r.work_date,x.person,x.p.code+' · '+x.p.name,x.phase,[activitySummary(x.r,true),x.r.note].filter(Boolean).join(' · '),hoursText(x.r.minutes),stBadge(t[x.r.state],x.r.state==='approved'?'completed':x.r.state==='returned'?'danger':'warning')]}),'rea-review');
  function confirmReview(decision){const chosen=[...selected];if(!chosen.length)return;const title=decision==='approved'?t.approve:t.return;dialog(title,b=>{b.append(el('p',t.selected+' '+chosen.length));const reason=field(b,t.note,el('textarea'),true);reason.maxLength=500;reason.rows=3;return {reason}},t.confirm,async(v)=>{
   let success=0,failed=0;for(const x of chosen){try{await patch(x.p,x.r,decision,v.reason.value,crypto.randomUUID());success++}catch{failed++}}state.reviewResult=t.result+' · '+t.success+' '+success+' / '+t.errors+' '+failed;
  })}
 }
 // MG-A01: aligned searchable project list and shared calendar axis.
 async function portfolio(parent,returning,restoreOuter){
  const view=state.portfolioView;
  const links=[];
  const remember=(id,key,wrap)=>{
   if(shellNavigation)state.portfolioReturn={view,id,key,top:wrap?.scrollTop??0,left:wrap?.scrollLeft??0};
  };
  const projectButton=(id,destination,key,label,cls,wrap)=>{
   const b=btn(label,()=>{remember(id,key,wrap??b.closest('.rea-grid-wrap'));openProject(id,destination)},cls);
   links.push({id,key,button:b});
   return b
  };
  const selected=()=>{
   const selection=state.portfolioSelection;
   if(selection?.view!==view)return;
   const row=links.find(x=>x.id===selection.id);
   const match=links.find(x=>x.id===selection.id&&x.key===selection.key)??row;
   const marker=row?.button.classList.contains('mono-project-label')?row:match;
   marker?.button.setAttribute('aria-current','true');
   return match?.button
  };
  const restore=(target,fallback,wrap,head)=>{
   if(!returning)return;
   const prior=returning;returning=null;
   if(!target)delete state.portfolioSelection;
   // Loading can finish after the user has already moved focus.
   if(document.activeElement!==document.body)return;
   const navigation=restoreOuter();
   if(wrap){wrap.scrollTop=prior.top;wrap.scrollLeft=prior.left}
   const focus=target??fallback??navigation;
   if(!focus)return;
   if(target&&head){
    const row=target.getBoundingClientRect(),visible=wrap.getBoundingClientRect();
    const top=head.getBoundingClientRect().bottom;
    if(row.top<top||row.bottom>visible.bottom)wrap.scrollTop+=row.top-top-(visible.bottom-top-row.height)/2
   }
   focus.focus({preventScroll:true});
   const rect=focus.getBoundingClientRect(),viewport=wrap?.getBoundingClientRect();
   if(rect.top<0||rect.bottom>window.innerHeight||rect.left<0||rect.right>window.innerWidth||
    (target&&viewport&&(rect.top<viewport.top||rect.bottom>viewport.bottom||rect.left<viewport.left||rect.right>viewport.right))){
    focus.scrollIntoView({block:'nearest',inline:'nearest'})
   }
  };
  const controls=el('div',null,'mono-project-controls'),sub=el('div',null,'mono-project-subnav');
  for(const [k,label] of [['gantt',t.projectList],['milestones',t.milestones],['tasks',t.tasks],['templates',t.templates],['archive',t.archived]]){const b=btn(label,()=>{state.portfolioView=k;refresh()});b.setAttribute('aria-pressed',String(state.portfolioView===k));sub.append(b)}if(!shellNavigation)parent.append(sub);
  if(state.portfolioView==='templates'){
   if(!shellNavigation){parent.append(el('p',t.noTemplate));const ps=authorized(),sel=select(ps.map(p=>[p.id,p.code+' / '+p.name]));if(ps.length)parent.append(sel,btn(t.open,()=>openProject(sel.value,'dashboard')));return}
   parent.append(el('p',sh.builtInTemplates,'rea-help'));const busy=el('p',t.loading);parent.append(busy);
   const data=await mapProjects(active(),p=>api('GET',path(p,'setup?locale='+encodeURIComponent(locale))));if(!isValid())return;busy.remove();
   const visible=data.filter(x=>x.value),catalog=visible[0]?.value.templates??[],eligible=visible.filter(x=>x.value.can_apply&&x.p.role==='manager');
   if(visible.length<data.length)parent.append(el('p',sh.missing,'rea-error'));
   if(!catalog.length){parent.append(el('p',sh.empty));restore();return}
   const selector=select(eligible.map(x=>[x.p.id,x.p.code+' / '+x.p.name]));selector.setAttribute('aria-label',sh.templateProject);
   if(eligible.some(x=>x.p.id===returning?.id))selector.value=returning.id;
   if(eligible.length)parent.append(selector);else parent.append(el('p',sh.templateUnavailable,'rea-help'));
   const cards=el('div',null,'mono-template-catalog');
   for(const x of catalog){const card=el('section',null,'mono-template-card'),head=el('header'),list=el('ol');head.append(el('h3',x.name),el('small',sh.templateVersion+' '+x.version));card.append(head);
    for(const phase of x.phases)list.append(el('li',phase.name+' · '+sh.documentCount+' '+phase.deliverables.length));
    card.append(list);if(eligible.length&&typeof openTemplate==='function')card.append(btn(sh.useTemplate,()=>{remember(selector.value,null);void openTemplate(selector.value,x.key)}));cards.append(card)}
   parent.append(cards);restore(null,eligible.length?selector:null);return
  }
  const orderNames=({ko:['프로젝트 번호 내림차순','등록일 오래된 순','등록일 최신순'],vi:['Mã dự án giảm dần','Cũ nhất trước','Mới nhất trước']})[locale]??['Project number (descending)','Oldest to newest','Newest to oldest'];
  const sorts=[['az',t.az],['za',t.za],['code',t.codeOrder],['codeDesc',orderNames[0]]];
  if(getProjects().some(p=>Number.isFinite(Date.parse(p.created_at))))sorts.push(['oldest',orderNames[1]],['newest',orderNames[2]]);
  if(!sorts.some(([key])=>key===state.timelineSort))state.timelineSort='az';
  const q=input('search',state.timelineQuery),sort=select(sorts,state.timelineSort),filter=select([['active',t.active],['all',t.allProjects],['managed',t.managed],['attention',t.attentionOnly]],state.timelineFilter);
  q.placeholder=t.search;q.setAttribute('aria-label',t.search);sort.setAttribute('aria-label',t.sort);filter.setAttribute('aria-label',t.status);if(shellNavigation&&state.portfolioView==='gantt')controls.append(sort,filter);else controls.append(q,sort,filter);parent.append(controls);
  if(state.portfolioView==='archive')filter.hidden=true;
  const ps=getProjects().filter(p=>state.portfolioView==='archive'?!!p.archived_at:!p.archived_at||state.timelineFilter==='all'),loading=el('p',t.loading),out=el('div',null,'mono-project-output');parent.append(loading,out);
  q.oninput=()=>{state.timelineQuery=q.value;if(!loading.isConnected)filterRows()};sort.onchange=()=>{state.timelineSort=sort.value;try{if(sortKey())localStorage.setItem(sortKey(),sort.value)}catch{}if(!loading.isConnected)filterRows()};filter.onchange=()=>{state.timelineFilter=filter.value;refresh()};
  const feeText=({
   ko:{metric:'승인 공수 환산액 / 예산',missing:'예산 비율 산정 불가',denied:'재무 조회 권한 없음',unavailable:'재무 자료 조회 불가'},
   vi:{metric:'Giá trị giờ đã duyệt / ngân sách',missing:'Không thể tính tỷ lệ ngân sách',denied:'Không có quyền xem tài chính',unavailable:'Dữ liệu tài chính không khả dụng'}
  })[locale]??{metric:'Approved time value / budget',missing:'No usable budget basis',denied:'Financial access restricted',unavailable:'Financial data unavailable'};
  const result=await mapProjects(ps,async p=>{
   const settled=await Promise.allSettled([api('GET',path(p,'baselines/preview')),api('GET',path(p,'dashboard?asOf='+localDate)),state.portfolioView==='tasks'?api('GET','/api/projects/'+encodeURIComponent(p.id)+'/overview?limit=20'):Promise.resolve(null)]);
   if(!isValid())return null;
   const rejected=settled.filter(r=>r.status==='rejected').map(r=>r.reason);
   if(rejected.length)throw rejected.find(e=>e?.status===401||e?.status===403)??rejected[0];
   const [plan,dashboard,work]=settled.map(r=>r.value);
   const [finance,intake]=await Promise.allSettled([
    enableManagement?api('GET',path(p,'management/summary')):null,
    enableIntake?api('GET',path(p,'intake')):null
   ]);
   return {plan:plan.snapshot,dashboard,work,financial:finance.value??null,financeDenied:finance.reason?.status===403,intake:intake.value?.intake??null}
  });
  if(!isValid())return;loading.remove();
  const needs=x=>{const d=x.value?.dashboard;return d&&!!(d.milestones.past_forecast||d.issues_past_due||d.deliverables.rework||d.deliverables.reject)};
  filterRows();
  function filtered(){const term=state.timelineQuery.trim().toLocaleLowerCase();return result.filter(x=>!x.denied&&(!term||(x.p.code+' '+x.p.name).toLocaleLowerCase().includes(term))&&(state.portfolioView==='archive'||state.timelineFilter==='all'||!x.p.archived_at)&&(state.portfolioView==='archive'||state.timelineFilter!=='managed'||x.p.role==='manager')&&(state.portfolioView==='archive'||state.timelineFilter!=='attention'||needs(x))).sort((a,b)=>{
    const mode=state.timelineSort;
    if(mode==='code'||mode==='codeDesc')return (mode==='code'?1:-1)*a.p.code.localeCompare(b.p.code,locale,{numeric:true});
    if(mode==='oldest'||mode==='newest'){
     const x=Date.parse(a.p.created_at),y=Date.parse(b.p.created_at);
     if(!Number.isFinite(x)||!Number.isFinite(y))return Number.isFinite(y)-Number.isFinite(x);
     return (mode==='oldest'?1:-1)*(x-y)
    }
    return mode==='za'?b.p.name.localeCompare(a.p.name):a.p.name.localeCompare(b.p.name)
   })}
  function filterRows(action){
   if(!isValid())return;
   const focusSearch=document.activeElement===q;
   const restoreControl=action&&document.activeElement?.dataset?.timelineAction===action;
   const scrollTop=action?out.querySelector('.mono-gantt-wrap')?.scrollTop:0;
   out.replaceChildren();links.length=0;const rows=filtered();
   // A search miss keeps the time axis. A failed project return still needs
   // the existing access notice and focus fallback.
   const emptySearch=!rows.length&&shellNavigation&&view==='gantt'&&!returning&&q.value.trim()&&result.some(x=>!x.denied&&x.value);
   if(!rows.length&&!emptySearch){if(!q.isConnected){controls.prepend(q);if(focusSearch)q.focus()}out.append(el('p',t.noProjects));restore(null,q);return}
   const listLink=(p,destination,key)=>projectButton(p.id,destination,key,p.code+' / '+p.name,'rea-link');
   if(view==='milestones'){
    const data=rows.flatMap(x=>x.value?x.value.plan.nodes.filter(n=>n.kind==='milestone').map(n=>[listLink(x.p,'plan',n.id),n.name,n.forecast_finish??t.unknown,n.state]):[[x.p.name,t.unavailable,'-','-']]);
    if(!data.length){out.append(el('p',t.noMilestone));restore(null,q);return}
    const wrap=grid(out,[t.project,t.milestones,t.date,t.status],data,'rea-portfolio');restore(selected(),q,wrap);return
   }
   if(view==='tasks'){
    const data=rows.flatMap(x=>x.value?.work?.sections?.tasks?.available?(x.value.work.sections.tasks.items.length?x.value.work.sections.tasks.items.map(n=>[listLink(x.p,'work',n.object_id??n.id??n.relation_id),n.title,n.due??'-',n.status]):[[listLink(x.p,'work',null),t.noTask,'-','-']]):[[x.p.name,t.unavailable,'-','-']]);
    const wrap=grid(out,[t.project,t.tasks,t.date,t.status],data,'rea-portfolio');restore(selected(),q,wrap);return
   }
   const bar=el('div',null,'rea-toolbar'),scale=select([['day',t.days],['week',t.weeks],['month',t.months]],state.timelineScale);scale.setAttribute('aria-label',t.scale);scale.onchange=()=>{state.timelineScale=scale.value;state.fitMonths=0;filterRows('scale')};
   const monthly=state.timelineScale==='month';
   const months=monthly?Math.max(12,state.fitMonths||0):0;
   const stride=Math.max(1,Math.ceil(months/24));
   const count=monthly?Math.ceil(months/stride):state.timelineScale==='day'?42:12;
   const move=dir=>{state.timelineStart=monthly?monthPeriod(state.timelineStart,dir*3*stride).start:addDays(state.timelineStart,dir*(state.timelineScale==='day'?14:28));filterRows(dir<0?'previous':'next')};
   const fit=()=>{
    const dates=rows.flatMap(({value})=>value?[
     ...value.plan.phases.flatMap(p=>[p.forecast_start,p.forecast_finish]),
     ...value.plan.nodes.filter(n=>n.kind==='milestone').map(n=>n.forecast_finish)
    ]:[]).filter(Boolean).sort();
    if(!dates.length)return;
    const first=dates[0],last=dates.at(-1);
    // Week columns start on Monday and their right boundary is exclusive.
    state.timelineStart=first;
    state.timelineScale=last<addDays(monday(first),84)?'week':'month';
    const monthIndex=date=>Number(date.slice(0,4))*12+Number(date.slice(5,7));
    state.fitMonths=state.timelineScale==='month'?monthIndex(last)-monthIndex(first)+1:0;
    filterRows('fit')
   };
   bar.append(el('span',rows.length+' '+t.projectList));
   if(enableManagement)bar.append(el('span',feeText.metric,'mono-fee-key'));
   const today=btn(t.today,()=>{
    state.fitMonths=0;
    state.timelineStart=monthly?monthPeriod(localDate).start:addDays(monday(localDate),-14);
    filterRows('today')
   });
   const actions={today,fit:btn(t.fit,fit),previous:btn('<',()=>move(-1)),scale,next:btn('>',()=>move(1))};
   actions.previous.setAttribute('aria-description',t.prev);
   actions.next.setAttribute('aria-description',t.next);
   for(const [key,control] of Object.entries(actions))control.dataset.timelineAction=key;
   bar.append(el('span',null,'rea-toolbar-spacer'),...Object.values(actions));out.append(bar);
   const first=state.timelineScale==='month'?monthPeriod(state.timelineStart).start:state.timelineScale==='week'?monday(state.timelineStart):state.timelineStart;
   const boundaries=Array.from({length:count+1},(_,i)=>state.timelineScale==='month'?monthPeriod(first,i*stride).start:addDays(first,i*(state.timelineScale==='day'?1:7)));
   const from=Date.parse(boundaries[0]),to=Date.parse(boundaries.at(-1)),span=to-from,position=date=>(Date.parse(date)-from)/span*100;
   const wrap=el('div',null,'mono-gantt-wrap'),chart=el('div',null,'mono-gantt'),head=el('div',null,'mono-gantt-head'),axis=el('div',null,'mono-gantt-axis'),listHeader=el('div',null,'mono-list-header');
   if(shellNavigation&&state.portfolioView==='gantt'){listHeader.append(q,el('strong',t.projectList.toLocaleUpperCase()+' ('+rows.length+')'));if(focusSearch)requestAnimationFrame(()=>{if(isValid()&&q.isConnected&&document.activeElement===document.body)q.focus()})}else listHeader.append(el('strong',t.projectList));
   head.append(listHeader,axis);chart.append(head);wrap.append(chart);out.append(wrap);chart.dataset.scale=state.timelineScale;
   const timelineButton=(id,destination,key,label,cls)=>{
    if(shellNavigation)return projectButton(id,destination,key,label,cls,wrap);
    return btn(label,()=>{
     state.ganttReturn={actorId,view:state.portfolioView,id,top:wrap.scrollTop,left:wrap.scrollLeft};
     openProject(id,destination)
    },cls)
   };
   const monthFormat=new Intl.DateTimeFormat(locale,{month:'short',year:'numeric',timeZone:'UTC'});
   let band=0;while(band<count){let end=band+1;while(end<count&&boundaries[end].slice(0,7)===boundaries[band].slice(0,7))end++;const m=el('span',monthFormat.format(new Date(boundaries[band]+'T00:00:00Z')),'mono-month-band');m.style.left=position(boundaries[band])+'%';m.style.width=(position(boundaries[end])-position(boundaries[band]))+'%';axis.append(m);band=end}
   const weekday=new Intl.DateTimeFormat(locale,{weekday:'narrow',timeZone:'UTC'});
   for(let i=0;i<count;i++){const cell=el('span',state.timelineScale==='month'?(stride===1?boundaries[i].slice(5,7):boundaries[i].slice(0,7)+'–'+addDays(boundaries[i+1],-1).slice(0,7)):state.timelineScale==='day'?weekday.format(new Date(boundaries[i]+'T00:00:00Z'))+' '+Number(boundaries[i].slice(8)):boundaries[i].slice(5)+'–'+addDays(boundaries[i+1],-1).slice(5),'mono-date-band');cell.title=boundaries[i]+' – '+addDays(boundaries[i+1],-1);cell.style.left=position(boundaries[i])+'%';cell.style.width=(position(boundaries[i+1])-position(boundaries[i]))+'%';if(localDate>=boundaries[i]&&localDate<boundaries[i+1])cell.classList.add('mono-current');axis.append(cell)}
   for(const x of rows){
    const row=el('div',null,'mono-gantt-row'),label=timelineButton(x.p.id,undefined,null,'','execution-project-row mono-project-label');label.dataset.projectId=x.p.id;label.setAttribute('aria-label',x.p.code+' / '+x.p.name);label.title=x.p.code+' / '+x.p.name;const name=el('div',null,'mono-code-name');name.append(el('span',x.p.code,'mono-project-code'),el('strong',x.p.name));label.append(name,el('small',(x.p.archived_at?t.archived:t.active)+' / '+(x.p.role==='manager'?t.managed:t.own)+(needs(x)?' / '+t.attention:'')));
    const code=name.firstElementChild,color=x.value?.intake?.color;if(/^#[0-9A-F]{6}$/i.test(color??'')){code.style.background=color;code.style.color=badgeInk(color)}
    const f=x.value?.financial,budget=f?.totals?.budget_minor,used=f?.totals?.logged_value_minor;
    const rate=f?.coverage?.matching_currency&&f.coverage.phases>0&&f.coverage.budgeted===f.coverage.phases&&budget!=null&&BigInt(budget)>0n&&used!=null?Number(BigInt(used)*100n/BigInt(budget)):null;
    const over=rate!==null&&BigInt(used)>BigInt(budget);
    const rateLabel=over&&rate===100?'>100%':rate+'%';
    const ring=el('span',rate==null?'\u2014':rateLabel,'mono-fee-ring');
    ring.style.setProperty('--fee-fill',String(rate==null?0:Math.min(100,Math.max(0,rate)))+'%');
    ring.dataset.known=String(rate!==null);
    if(rate==null){
     const reason=x.value?.financeDenied?feeText.denied:f?feeText.missing:feeText.unavailable;
     if(enableManagement)label.append(el('span',reason,'mono-fee-state'));
     ring.title=enableManagement?feeText.metric+' · '+reason:t.financeUnavailable;
    }else ring.title=feeText.metric+' '+rateLabel;
    label.setAttribute('aria-description',ring.title);
    ring.setAttribute('role','img');ring.setAttribute('aria-label',ring.title);label.append(ring);
    const track=el('div',null,'mono-gantt-track');row.append(label,track);chart.append(row);
    for(let i=0;i<count;i++){const line=el('span',null,'mono-gantt-line');line.style.left=position(boundaries[i])+'%';track.append(line);if(state.timelineScale==='day'&&[0,6].includes(new Date(boundaries[i]+'T00:00:00Z').getUTCDay())){const weekend=el('span',null,'mono-weekend');weekend.style.left=position(boundaries[i])+'%';weekend.style.width=(position(boundaries[i+1])-position(boundaries[i]))+'%';track.prepend(weekend)}}
    if(localDate>boundaries[0]){const past=el('span',null,'mono-past-track');past.style.width=Math.min(100,Math.max(0,position(localDate)))+'%';track.prepend(past)}
    if(localDate>=boundaries[0]&&localDate<boundaries.at(-1)){const today=el('span',null,'mono-today-line');today.style.left=position(localDate)+'%';track.append(today)}
    if(!x.value){track.append(el('span',t.unavailable,'mono-empty-track'));continue}
    const phases=x.value.plan.phases.filter(p=>p.forecast_start&&p.forecast_finish).sort((a,b)=>a.forecast_start.localeCompare(b.forecast_start)),visible=phases.filter(p=>p.forecast_finish>=boundaries[0]&&p.forecast_start<boundaries.at(-1)),lanes=[];
    for(const phase of visible){const end=addDays(phase.forecast_finish,1);let lane=lanes.findIndex(v=>v<=phase.forecast_start);if(lane<0)lane=lanes.length;lanes[lane]=end;const left=Math.max(0,position(phase.forecast_start)),right=Math.min(100,position(end)),b=timelineButton(x.p.id,'plan','phase:'+phase.id,phase.name,'mono-phase-bar');b.style.left=left+'%';b.style.width=Math.max(.35,right-left)+'%';b.style.top=(9+lane*22)+'px';b.dataset.phaseState=phase.state;if(/^#[0-9A-F]{6}$/i.test(color??''))b.style.setProperty('--mono-phase-color',color);b.title=phase.name+' / '+phase.forecast_start+' - '+phase.forecast_finish;b.setAttribute('aria-label',x.p.code+' '+phase.name+' '+t.phaseView);track.append(b);const money=x.value.financial?.phases.find(r=>r.id===phase.id);if(money){
      if(money.fee_used_percent!=null)b.title+=' / Money Gantt '+money.fee_used_percent+'%';
      if(money.approved_minutes!=null)b.title+=' / '+t.approved+' '+hoursText(money.approved_minutes);
     }
     b.setAttribute('aria-description',b.title);
     if(money?.fee_used_percent!=null){const meter=el('span',null,'mono-gantt-money');meter.style.left=left+'%';meter.style.top=(25+lane*22)+'px';meter.style.width=Math.max(.35,right-left)+'%';meter.setAttribute('aria-label','Money Gantt '+money.fee_used_percent+'%');meter.title='Money Gantt '+money.fee_used_percent+'%';const fill=el('span',null,money.fee_used_percent>100?'mono-money-over':'mono-money-fill');fill.style.width=Math.min(100,Math.max(0,money.fee_used_percent))+'%';meter.append(fill);track.append(meter)}}
    row.style.minHeight=Math.max(52,lanes.length*22+23)+'px';
    const marks=x.value.plan.nodes.filter(n=>n.kind==='milestone'&&n.forecast_finish&&n.forecast_finish>=boundaries[0]&&n.forecast_finish<boundaries.at(-1));
    for(const n of marks){const m=timelineButton(x.p.id,'plan','milestone:'+n.id,'*','mono-milestone');m.style.left=position(n.forecast_finish)+'%';m.title=n.name+' / '+n.forecast_finish;m.setAttribute('aria-label',n.name+' '+n.forecast_finish);track.append(m)}
    if(marks.length)continue;
    if(!phases.length)track.append(el('span',t.noSchedule,'mono-empty-track'));else if(!visible.length)track.append(el('span',t.noDated,'mono-empty-track'))
   }
   const filler=el('div',null,'mono-gantt-filler'),blank=el('div'),blankTrack=el('div',null,'mono-gantt-track');filler.append(blank,blankTrack);chart.append(filler);if(localDate>boundaries[0]){const past=el('span',null,'mono-past-track');past.style.width=Math.min(100,Math.max(0,position(localDate)))+'%';blankTrack.append(past)}if(localDate>=boundaries[0]&&localDate<boundaries.at(-1)){const now=el('span',null,'mono-today-line');now.style.left=position(localDate)+'%';blankTrack.append(now)}if(!enableManagement)out.append(el('p',t.financeUnavailable,'rea-help'));if(result.some(x=>!x.value&&!x.denied))out.append(el('p',t.unknownCoverage,'rea-error'))
   if(action)wrap.scrollTop=scrollTop??0;
   if(action==='today'){
    // A compact scrollport can hide the current date even after resetting the range.
    const marker=axis.querySelector('.mono-current')?.getBoundingClientRect();
    const left=listHeader.getBoundingClientRect().right,right=wrap.getBoundingClientRect().left+wrap.clientLeft+wrap.clientWidth;
    if(marker&&right>left&&(marker.left<left||marker.right>right)){
     wrap.scrollLeft+=(marker.left+marker.right-left-right)/2;
    }
   }
   if(restoreControl)actions[action].focus({preventScroll:true});
   restore(selected(),q,wrap,head);
   const prior=state.ganttReturn;delete state.ganttReturn;
   if(prior&&prior.actorId===actorId&&prior.view===state.portfolioView&&!focusSearch){
    const active=[...chart.querySelectorAll('.mono-project-label')].find(b=>b.dataset.projectId===prior.id);
    if(active){
     wrap.scrollTop=prior.top;wrap.scrollLeft=prior.left;
     const bounds=active.getBoundingClientRect(),visible=wrap.getBoundingClientRect();
     if(bounds.top<head.getBoundingClientRect().bottom||bounds.bottom>visible.bottom)wrap.scrollTop+=bounds.top-visible.top-(visible.height-bounds.height)/2;
     active.focus({preventScroll:true})
    }
   }
  }
 }
 const sh=shellLabels(locale);
 const stBadge=(label,tone)=>{const s=el('span',label,'st-badge');s.dataset.tone=tone;return s};
 const projectLink=(p,destination)=>btn(p.code+' / '+p.name,()=>openProject(p.id,destination),'rea-link');
 async function scopedRows(parent,description,load,headers,convert){
  parent.append(el('p',description,'rea-help'));const bar=el('div',null,'st-directory-toolbar'),q=input('search',''),status=el('small',t.loading),out=el('div');q.setAttribute('aria-label',sh.search);q.placeholder=sh.search;bar.append(q,status);parent.append(bar,out);
  const result=await mapProjects(authorizedProjectRows(getProjects()),load);if(!isValid())return;
  const visible=result.filter(x=>x.value!==null),missing=result.length-visible.length;
  status.textContent=sh.coverage+': '+visible.length+'/'+result.length+(missing?' · '+sh.missing+': '+missing:'');
  const rows=visible.flatMap(x=>convert(x.p,x.value));
  const draw=()=>{if(!isValid())return;out.replaceChildren();const term=q.value.trim().toLocaleLowerCase(),filtered=rows.filter(row=>!term||row.some(v=>String(v instanceof Node?v.textContent:v??'').toLocaleLowerCase().includes(term)));if(filtered.length)grid(out,headers,filtered,'mono-scoped-grid');else out.append(el('p',sh.empty))};
  q.oninput=draw;draw()
 }
 async function firmHome(parent){
  parent.append(el('p',sh.scope,'rea-help'));const busy=el('p',t.loading);parent.append(busy);
  const projects=authorizedProjectRows(getProjects()),result=await mapProjects(projects,p=>api('GET',path(p,'dashboard?asOf='+localDate)));if(!isValid())return;busy.remove();
  const available=result.filter(x=>x.value),count=fn=>available.length?available.reduce((n,x)=>n+fn(x.value),0):null,card=el('div',null,'st-kpi-grid mono-management-cards');
  for(const [label,value,tone] of [[sh.coverage,available.length+'/'+projects.length,'completed'],[sh.milestoneLate,count(v=>v.milestones.past_forecast),count(v=>v.milestones.past_forecast)?'danger':'planned'],[sh.issuesLate,count(v=>v.issues_past_due),count(v=>v.issues_past_due)?'warning':'planned'],[sh.deliverableReview,count(v=>v.deliverables.rework+v.deliverables.reject),count(v=>v.deliverables.rework+v.deliverables.reject)?'danger':'planned']]){const b=el('div',null,'st-kpi-card');if(tone)b.dataset.tone=tone;b.append(el('small',label),el('strong',value==null?sh.unknown:String(value)));card.append(b)}parent.append(card);
  if(available.length<projects.length)parent.append(el('p',sh.missing,'rea-error'));
  if(available.length){
   const cards=el('div',null,'st-home-projects');
   for(const {p,value:v} of available.slice(0,6)){
    const tile=btn('',()=>openProject(p.id,'dashboard'),'st-home-project-card');
    const topRow=el('div',null,'st-home-project-top');
    const code=el('span',p.code,'mono-project-code');
    const issuesN=(v.issues_past_due??0),msN=(v.milestones?.past_forecast??0),revN=((v.deliverables?.rework??0)+(v.deliverables?.reject??0));
    topRow.append(code,stBadge(sh.active,'progress'));
    const metrics=el('div',null,'st-home-project-metrics');
    metrics.append(el('span',sh.milestoneLate+': '+msN),el('span',sh.issuesLate+': '+issuesN),el('span',sh.deliverableReview+': '+revN));
    tile.append(topRow,el('strong',p.name),metrics);cards.append(tile);
   }
   parent.append(cards);
  }
  if(result.length)grid(parent,[sh.project,sh.state,sh.milestoneLate,sh.issuesLate,sh.deliverableReview],result.map(({p,value:v})=>[projectLink(p,'dashboard'),v?stBadge(sh.active,'progress'):stBadge(sh.missing,'warning'),v?.milestones?.past_forecast,v?.issues_past_due,v?v.deliverables.rework+v.deliverables.reject:null]),'mono-scoped-grid');else parent.append(el('p',sh.empty))
 }
 async function firmDeliverables(parent){return scopedRows(parent,sh.scope,p=>pages(p,'deliverables',500),[sh.project,sh.code,sh.deliverable,sh.discipline,sh.revision,sh.state],(p,items)=>items.map(r=>[projectLink(p,'deliverables'),r.code,r.title,r.discipline,r.current_revision?.revision_label??null,stBadge(r.review_state,r.review_state==='pass'?'completed':['rework','reject'].includes(r.review_state)?'danger':'warning')]))}
 async function firmParties(parent,role){return scopedRows(parent,enableMaster?sh.partyScopeLinked:sh.partyScope,async p=>{const [legacy,canonical]=await Promise.all([api('GET',path(p,'management/party')),enableMaster?api('GET',path(p,'master-data/parties')):Promise.resolve({items:[]})]);return {legacy,canonical}},[sh.project,sh.name,sh.contact,sh.email,sh.phone,sh.state],(p,x)=>[...x.canonical.items.filter(r=>r.party_role===role&&r.active&&r.party_active).map(r=>[projectLink(p,'parties'),r.code+' / '+r.display_name,r.contact_name,r.email,r.phone,stBadge(sh.active,'progress')]),...x.legacy.items.filter(r=>r.payload.role===role).map(({payload:v})=>[projectLink(p,'parties'),v.name,v.contact,v.email,v.phone,v.active?stBadge(sh.active,'progress'):stBadge(sh.archived,'planned')])])}
 const fmt=(v,b)=>displayAmount(v,b?.scale,b?.currency);
 const dirText=d=>({en:{receivable:'Receivable',payable:'Payable'},ko:{receivable:'수금',payable:'지급'},vi:{receivable:'Phải thu',payable:'Phải trả'}})[locale]?.[d]??d;
 async function firmMoney(parent){return scopedRows(parent,sh.financeScope,p=>api('GET',path(p,'management/summary')),[sh.project,sh.contract,sh.name,sh.direction,sh.invoiced,sh.allocated],(p,x)=>x.contracts.map(r=>[projectLink(p,'financials'),r.contract_code,r.counterparty_label,stBadge(dirText(r.direction),r.direction==='receivable'?'completed':'warning'),displayAmount(r.net_invoiced_minor,r.amount_scale,r.currency),displayAmount(r.allocated_cash_minor,r.amount_scale,r.currency)]))}
 async function firmAnalytics(parent){return scopedRows(parent,sh.estimateScope,p=>api('GET',path(p,'management/summary')),[sh.project,sh.budget,sh.logged,sh.cost,sh.expense,sh.profit],(p,x)=>[[projectLink(p,'profit'),...['budget_minor','logged_value_minor','estimated_labor_cost_minor','reported_expense_minor','estimated_contribution_minor'].map(k=>fmt(x.totals[k],x.basis))]])}
 return {labels:t,portfolio,timesheet,reservations,review,firmHome,firmDeliverables,firmMoney,firmAnalytics,firmClients:parent=>firmParties(parent,'client'),firmConsultants:parent=>firmParties(parent,'consultant')}
}
