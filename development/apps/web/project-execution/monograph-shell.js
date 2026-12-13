// Source contract: MONOGRAPH_AUTHENTICATED_REA_20261206, NAV-01/02.
// This navigation projects existing DICE authority; no new data owners or grants.
const labels={
 en:{home:'Home',projects:'Projects',staff:'Staff',time:'Time',money:'Money',analytics:'Analytics',contacts:'Contacts',firmHome:'Dashboard',portfolio:'Projects',milestones:'Milestones',firmDeliverables:'Deliverables',tasks:'Project tasks',templates:'Project templates',builtInTemplates:'DICE built-in setup templates (not a custom template library).',templateProject:'Empty managed project',useTemplate:'Use template',templateUnavailable:'No empty managed project is available. Register an authorized project before applying a template.',templateVersion:'Template version',documentCount:'Deliverables',archive:'Archive',reservations:'Projects',staffPeople:'People',firmRoles:'Roles & rates',timesheet:'Timesheet',review:'Team review',firmMoney:'Financial overview',firmAnalytics:'Project estimates',firmUtilization:'Utilization',firmClients:'Clients',firmConsultants:'Consultants',backProjects:'Back to projects',projectTracking:'Project tracking',scope:'Only accessible project records; not a complete firm-wide report.',missing:'Not available or not authorized',unknown:'Unknown',empty:'No accessible records',coverage:'Projects with accessible records',project:'Project',code:'Code',name:'Name',state:'Status',deliverable:'Deliverable',discipline:'Discipline',revision:'Revision',source:'Source',open:'Open project',search:'Search records',active:'Active',archived:'Archived',phases:'Phases',milestoneLate:'Milestones past forecast',issuesLate:'Issues past due',deliverableReview:'Deliverables needing rework or rejected',contract:'Contract',direction:'Direction',currency:'Currency',invoiced:'Reported net invoiced',allocated:'Reported allocated cash',budget:'Declared budget',logged:'Approved-time value',cost:'Estimated labor cost',expense:'Reported expenses',profit:'Estimated contribution',contact:'Contact',email:'Email',phone:'Phone',role:'Role',noFinance:'Project finance grant required. No accounting or certified progress totals.',partyScope:'Existing project-scoped records. A firm contact master and deduplication are not implemented.',partyScopeLinked:'Linked organization contacts and existing records in your projects. Legacy records are not merged automatically.',financeScope:'Reported internal records, not invoice issuance or accounting postings. No cross-currency total.',estimateScope:'Current declared rates and approved project hours; not actual firm profit.',projectRequired:'Select an accessible project to use existing workforce access.',notFirm:'Not a complete organization-wide directory or workforce report.'},
 ko:{home:'홈',projects:'프로젝트',staff:'인력',time:'공수',money:'재무',analytics:'분석',contacts:'거래처',firmHome:'대시보드',portfolio:'프로젝트',milestones:'마일스톤',firmDeliverables:'성과품',tasks:'프로젝트 업무',templates:'프로젝트 템플릿',builtInTemplates:'DICE 기본 설정 템플릿입니다. 사용자 정의 템플릿 원장은 아직 없습니다.',templateProject:'설정 가능한 빈 프로젝트',useTemplate:'템플릿 사용',templateUnavailable:'설정 가능한 빈 담당 프로젝트가 없습니다. 먼저 권한 있는 프로젝트를 등록하세요.',templateVersion:'템플릿 버전',documentCount:'성과품',archive:'보관',reservations:'프로젝트별 배치',staffPeople:'직원별 배치',firmRoles:'직급·단가',timesheet:'공수표',review:'팀 공수 검토',firmMoney:'재무 현황',firmAnalytics:'프로젝트 추정치',firmUtilization:'공수 활용률',firmClients:'발주처',firmConsultants:'협력사',backProjects:'프로젝트 목록',projectTracking:'프로젝트 추적',scope:'접근권한이 있는 프로젝트의 기록만 표시합니다. 전사 확정 집계가 아닙니다.',missing:'접근 불가 또는 조회 실패',unknown:'미확인',empty:'접근 가능한 기록 없음',coverage:'조회 가능한 프로젝트',project:'프로젝트',code:'번호',name:'명칭',state:'상태',deliverable:'성과품',discipline:'분야',revision:'리비전',source:'근거',open:'프로젝트 열기',search:'기록 검색',active:'활성',archived:'보관',phases:'수행 단계',milestoneLate:'예상일 경과 마일스톤',issuesLate:'기한 경과 이슈',deliverableReview:'재작업·반려 성과품',contract:'계약',direction:'수취·지급',currency:'통화',invoiced:'보고 순청구액',allocated:'보고 수금 배정액',budget:'선언 예산',logged:'승인 공수 환산액',cost:'추정 인건비',expense:'보고 비용',profit:'추정 공헌이익',contact:'담당자',email:'이메일',phone:'전화',role:'유형',noFinance:'프로젝트별 재무 권한이 필요합니다. 회계 또는 기성 확정 집계가 아닙니다.',partyScope:'기존 프로젝트별 거래처 기록입니다. 전사 통합 원장과 중복 정리는 미구현입니다.',partyScopeLinked:'접근 가능한 프로젝트에 연결된 전사 거래처 및 기존 기록입니다. 기존 기록은 자동 병합하지 않습니다.',financeScope:'내부 보고 기록이며 청구 발행 또는 회계 전기가 아닙니다. 통화별 금액을 합산하지 않습니다.',estimateScope:'현재 선언 단가와 승인 공수에 따른 추정치이며 실제 전사 수익이 아닙니다.',projectRequired:'기존 인력 조회 권한을 사용하려면 접근 가능한 프로젝트를 선택하세요.',notFirm:'전사 인력·거래처의 전체 원장이 아닙니다.'},
 vi:{home:'Trang chủ',projects:'Dự án',staff:'Nhân lực',time:'Giờ công',money:'Tài chính',analytics:'Phân tích',contacts:'Đối tác',firmHome:'Tổng quan',portfolio:'Dự án',milestones:'Mốc',firmDeliverables:'Hồ sơ',tasks:'Công việc dự án',templates:'Mẫu dự án',builtInTemplates:'Mẫu thiết lập có sẵn của DICE; chưa có thư viện mẫu tùy chỉnh.',templateProject:'Dự án quản lý còn trống',useTemplate:'Dùng mẫu',templateUnavailable:'Không có dự án quản lý còn trống. Đăng ký dự án trước khi áp dụng mẫu.',templateVersion:'Phiên bản mẫu',documentCount:'Hồ sơ',archive:'Lưu trữ',reservations:'Theo dự án',staffPeople:'Theo nhân viên',firmRoles:'Vai trò & đơn giá',timesheet:'Bảng giờ',review:'Duyệt giờ nhóm',firmMoney:'Tổng quan tài chính',firmAnalytics:'Ước tính dự án',firmUtilization:'Tỷ lệ sử dụng giờ công',firmClients:'Khách hàng',firmConsultants:'Tư vấn',backProjects:'Danh sách dự án',projectTracking:'Theo dõi dự án',scope:'Chỉ hiển thị dữ liệu dự án được phép; không phải báo cáo toàn công ty.',missing:'Không truy cập được hoặc chưa cấp quyền',unknown:'Chưa rõ',empty:'Không có dữ liệu được phép',coverage:'Dự án có dữ liệu được phép',project:'Dự án',code:'Mã',name:'Tên',state:'Trạng thái',deliverable:'Hồ sơ',discipline:'Bộ môn',revision:'Phiên bản',source:'Nguồn',open:'Mở dự án',search:'Tìm dữ liệu',active:'Hoạt động',archived:'Lưu trữ',phases:'Giai đoạn',milestoneLate:'Mốc quá ngày dự kiến',issuesLate:'Vấn đề quá hạn',deliverableReview:'Hồ sơ làm lại hoặc bị từ chối',contract:'Hợp đồng',direction:'Thu / chi',currency:'Tiền tệ',invoiced:'Hóa đơn ròng báo cáo',allocated:'Tiền phân bổ báo cáo',budget:'Ngân sách khai báo',logged:'Giá trị giờ đã duyệt',cost:'Chi phí nhân công ước tính',expense:'Chi phí báo cáo',profit:'Lãi đóng góp ước tính',contact:'Liên hệ',email:'Email',phone:'Điện thoại',role:'Loại',noFinance:'Cần quyền tài chính theo dự án; không phải số liệu kế toán hoặc nghiệm thu.',partyScope:'Danh bạ theo dự án; chưa có danh bạ chung và gộp trùng.',partyScopeLinked:'Đối tác chung đã liên kết và hồ sơ dự án được phép xem. Không tự động gộp hồ sơ cũ.',financeScope:'Dữ liệu nội bộ, không phát hành hóa đơn hay ghi sổ. Không cộng các loại tiền.',estimateScope:'Ước tính theo đơn giá hiện tại và giờ đã duyệt, không phải lợi nhuận thực tế.',projectRequired:'Chọn dự án được phép để dùng quyền nhân lực hiện có.',notFirm:'Không phải danh bạ hoặc nhân lực toàn công ty.'}
};
export const shellLabels=locale=>labels[locale]??labels.en;
export const globalViews=Object.freeze(['firmHome','portfolio','firmDeliverables','staffPeople','reservations','timesheet','review','firmMoney','firmAnalytics','firmUtilization','firmClients','firmConsultants','firmRoles']);
export function managementAreas({canManage=false,finance=false,workforce=false,masterAdmin=false,intake=false}={}){
 const areas=[{id:'home',views:[['firmHome']]},{id:'projects',views:[['portfolio','gantt'],['portfolio','milestones'],['firmDeliverables'],['portfolio','tasks'],['portfolio','templates'],['portfolio','archive']]},{id:'staff',views:[...(workforce?[['staffPeople']]:[]),...(canManage?[['reservations']]:[]),...(masterAdmin?[['firmRoles']]:[])]},{id:'time',views:[['timesheet'],...(canManage?[['review']]:[])]},...(finance?[{id:'money',views:[['firmMoney']]},{id:'analytics',views:[['firmAnalytics'],...(workforce&&intake?[['firmUtilization']]:[])]},{id:'contacts',views:[['firmClients'],['firmConsultants']]}]:[])];
 return areas.filter(x=>x.views.length);
}
export const areaForView=tab=>({firmHome:'home',portfolio:'projects',firmDeliverables:'projects',staffPeople:'staff',firmRoles:'staff',reservations:'staff',timesheet:'time',review:'time',firmMoney:'money',firmAnalytics:'analytics',firmUtilization:'analytics',firmClients:'contacts',firmConsultants:'contacts'})[tab]??'projects';
export const viewLabel=(tab,sub)=>tab==='portfolio'?({gantt:'portfolio',milestones:'milestones',tasks:'tasks',templates:'templates',archive:'archive'}[sub]??'portfolio'):tab;
export function authorizedProjectRows(projects,includeArchived=false){
 return projects.filter(p=>includeArchived||!p.archived_at);
}
// Format exact decimal-string minor-unit amounts; never add differing bases.
export function displayAmount(amount,scale,currency){
 if(amount==null||!/^[-]?\d+$/.test(String(amount))||!Number.isInteger(scale)||scale<0||scale>6||!/^[A-Z]{3}$/.test(currency??''))return null;
 const s=String(amount),negative=s.startsWith('-'),v=s.replace(/^-/,'').padStart(scale+1,'0'),whole=(scale?v.slice(0,-scale):v).replace(/\B(?=(\d{3})+(?!\d))/g,',');
 return (negative?'-':'')+whole+(scale?'.'+v.slice(-scale):'')+' '+currency;
}

// Phase-edge gestures prepare a draft; only the existing revision-checked dialog may write.
export function phaseEdges({bar,track,phase,min,max,locale,status,canEdit,review}){
 const DAY=86400000,start=Date.parse(phase.forecast_start),finish=Date.parse(phase.forecast_finish);
 if(!canEdit()||!Number.isInteger(phase.revision)||!(start<=finish&&min<max))return;
 const edges=[...(start>=min?['start']:[]),...(finish+DAY<=max?['finish']:[])];
 if(!edges.length)return;
 const hint=({ko:'양끝 드래그 · ←/→ 시작일 · Shift+←/→ 종료일 · Enter 검토',vi:'Kéo cạnh · ←/→ ngày đầu · Shift+←/→ ngày cuối · Enter xem lại'})[locale]??'Drag ends · ←/→ start · Shift+←/→ finish · Enter review';
 bar.dataset.resize=edges.join(' ');bar.title+=' · '+hint;bar.setAttribute('aria-label',bar.title);bar.setAttribute('aria-keyshortcuts','ArrowLeft ArrowRight Shift+ArrowLeft Shift+ArrowRight Enter');
 const day=n=>new Date(n).toISOString().slice(0,10);
 const edgeAt=x=>{
  const r=bar.getBoundingClientRect(),d=x-r.left,edge=d<r.width/2?'start':'finish';
  return Math.min(d,r.width-d)<=9&&edges.includes(edge)?edge:null
 };
 let drag=null;
 const propose=(edge,delta)=>{
  const a=edge==='start'?Math.max(Date.UTC(1000,0,1),Math.min(finish,start+delta*DAY)):start;
  const b=edge==='finish'?Math.min(Date.UTC(9999,11,31),Math.max(start,finish+delta*DAY)):finish;
  return {a,b,draft:{...phase,forecast_start:day(a),forecast_finish:day(b)}}
 };
 bar.onkeydown=e=>{
  if(drag&&e.key==='Escape'){e.preventDefault();reset();return}
  if(drag||!canEdit()||e.altKey||e.metaKey||e.ctrlKey)return;
  if(e.key==='Enter'){e.preventDefault();review({...phase});return}
  if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
  const edge=e.shiftKey?'finish':'start';if(!edges.includes(edge))return;
  e.preventDefault();const v=propose(edge,e.key==='ArrowLeft'?-1:1);
  if(v.a!==start||v.b!==finish)review(v.draft)
 };
 function reset(){
  const prev=drag;if(!prev)return;drag=null;
  bar.style.left=prev.left;bar.style.width=prev.width;status.textContent=prev.text;bar.style.cursor='';
  if(bar.hasPointerCapture(prev.id))bar.releasePointerCapture(prev.id)
 }
 bar.onpointerdown=e=>{
  if(drag||!e.isPrimary||e.button!==0||!canEdit())return;
  const edge=edgeAt(e.clientX),width=track.clientWidth;if(!edge||!width)return;
  e.preventDefault();bar.focus({preventScroll:true});bar.setPointerCapture(e.pointerId);
  drag={edge,id:e.pointerId,x:e.clientX,width:bar.style.width,left:bar.style.left,ratio:(max-min)/width/DAY,text:status.textContent};
 };
 const result=e=>propose(drag.edge,Math.round((e.clientX-drag.x)*drag.ratio));
 bar.onpointermove=e=>{
  if(!drag){bar.style.cursor=edgeAt(e.clientX)?'ew-resize':'';return}
  if(e.pointerId!==drag.id)return;
  const {a,b,draft}=result(e),left=Math.max(min,a),right=Math.min(max,b+DAY);
  bar.style.left=(left-min)/(max-min)*100+'%';bar.style.width=(right-left)/(max-min)*100+'%';
  status.textContent=phase.name+' · '+draft.forecast_start+' – '+draft.forecast_finish
 };
 bar.onpointercancel=bar.onlostpointercapture=e=>{if(e.pointerId===drag?.id)reset()};
 bar.onpointerup=e=>{
  if(e.pointerId!==drag?.id)return;
  const {a,b,draft}=result(e);reset();
  if((a!==start||b!==finish)&&canEdit())review(draft)
 };
}
