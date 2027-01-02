import {createMasterUI} from './master-data-ui.js';
import {createReaWorkflows,reaLabels} from './rea-workflows.js';
import {createManagementUI,managementLabels,drawUtilization} from './management-ui.js';
import {drawMonthlyUtilization} from './utilization-ui.js';
import {phaseEdges,shellLabels,globalViews,managementAreas,areaForView,viewLabel,displayAmount} from './monograph-shell.js';
// Host provides authenticated API, current actor ID and local business date.
// No inline HTML injection, invented auth, or automatic source/financial actions.
const dictionary={
 en:{title:'Projects',project:'Project',plan:'Plan',deliverables:'Deliverables',issues:'Issues',people:'People and time',refresh:'Refresh',loading:'Loading',empty:'No records',unavailable:'Unavailable or changed. Refresh and review.',archived:'Archived — read only',more:'More',phase:'Phase',name:'Name',addPhase:'Add phase',register:'Register',workDate:'Work date',minutes:'Minutes',note:'Note',actual:'Actual',allocation:'Allocation',person:'Person',addWork:'Add work record',submit:'Submit',approve:'Approve',return:'Return',edit:'Edit',save:'Save',cancel:'Cancel',reason:'Reason',code:'Code',discipline:'Discipline',addDeliverable:'Register deliverable',revision:'Revision',current:'Current review',source:'Source evidence',file:'Verified attachment evidence',linkAttachment:'Link existing attachment',attach:'Link to revision',noEligibleAttachment:'No eligible attachment in your active project-linked messages.',noRelease:'Internal records only; external release unavailable.',myTime:'Your draft and submitted time',managerTime:'Plans and submitted time visible to you',addIssue:'Raise issue',severity:'Severity',description:'Description',due:'Due date',issueType:'Type',state:'State',owner:'Owner',date:'Date',workPackage:'Work package',milestone:'Milestone',finish:'Forecast finish',baseline:'Operational reference',noProject:'No accessible project',partial:'Showing loaded records only',newRevision:'Register revision',review:'Review history',issue:'Issue',risk:'Risk',rfi:'RFI',nonconformity:'Nonconformity',low:'Low',normal:'Normal',high:'High',critical:'Critical',planned:'Planned',active:'Active',on_hold:'On hold',complete:'Complete',draft:'Draft',submitted:'Submitted',approved:'Approved',returned:'Returned',void:'Void',cancelled:'Cancelled',pending:'Pending',pass:'Passed',rework:'Rework',reject:'Rejected',not_registered:'Not registered',open:'Open',in_progress:'In progress',resolved:'Resolved',verified:'Verified',unverified:'Unverified',confirm:'Confirm action'},
 ko:{title:'프로젝트',project:'프로젝트',plan:'수행계획',deliverables:'성과품',issues:'이슈·품질',people:'인력·공수',refresh:'새로고침',loading:'조회 중',empty:'등록된 항목 없음',unavailable:'접근할 수 없거나 변경되었습니다. 다시 확인하세요.',archived:'보관 프로젝트 — 읽기 전용',more:'더 보기',phase:'수행 단계',name:'이름',addPhase:'단계 등록',register:'등록',workDate:'작업일',minutes:'분',note:'내용',actual:'실제 공수',allocation:'계획 배치',person:'담당자',addWork:'공수 등록',submit:'제출',approve:'승인',return:'반려',edit:'수정',save:'저장',cancel:'취소',reason:'사유',code:'문서번호',discipline:'분야',addDeliverable:'성과품 등록',revision:'Revision',current:'현재 검토',source:'원본 근거',file:'검증된 첨부파일 근거',linkAttachment:'기존 첨부 연결',attach:'버전에 연결',noEligibleAttachment:'내가 보낸 활성 프로젝트 연결 메시지에 연결 가능한 첨부파일이 없습니다.',noRelease:'내부 기록입니다. 대외 출도는 지원하지 않습니다.',myTime:'내 계획·공수',managerTime:'계획 및 검토 가능한 제출 공수',addIssue:'이슈 등록',severity:'중요도',description:'설명',due:'기한',issueType:'유형',state:'상태',owner:'담당자',date:'날짜',workPackage:'수행 항목',milestone:'마일스톤',finish:'예상 완료일',baseline:'내부 기준계획',noProject:'접근 가능한 프로젝트 없음',partial:'조회된 항목만 표시',newRevision:'Revision 등록',review:'검토 이력',issue:'이슈',risk:'위험',rfi:'RFI',nonconformity:'부적합',low:'낮음',normal:'보통',high:'높음',critical:'매우 높음',planned:'계획',active:'진행',on_hold:'보류',complete:'완료',draft:'작성 중',submitted:'제출',approved:'승인',returned:'반려',void:'무효',cancelled:'취소',pending:'검토 대기',pass:'통과',rework:'재작업',reject:'반려',not_registered:'미등록',open:'등록',in_progress:'조치 중',resolved:'해결',verified:'검증 완료',unverified:'미검증',confirm:'처리 확인'},
 vi:{title:'Dự án',project:'Dự án',plan:'Kế hoạch',deliverables:'Hồ sơ',issues:'Vấn đề và chất lượng',people:'Nhân lực và giờ công',refresh:'Làm mới',loading:'Đang tải',empty:'Chưa có dữ liệu',unavailable:'Không thể truy cập hoặc đã thay đổi. Kiểm tra lại.',archived:'Lưu trữ — chỉ đọc',more:'Xem thêm',phase:'Giai đoạn',name:'Tên',addPhase:'Thêm giai đoạn',register:'Đăng ký',workDate:'Ngày làm việc',minutes:'Phút',note:'Nội dung',actual:'Giờ thực tế',allocation:'Phân bổ kế hoạch',person:'Nhân viên',addWork:'Thêm giờ công',submit:'Gửi duyệt',approve:'Duyệt',return:'Trả lại',edit:'Sửa',save:'Lưu',cancel:'Hủy',reason:'Lý do',code:'Mã hồ sơ',discipline:'Bộ môn',addDeliverable:'Thêm hồ sơ',revision:'Phiên bản',current:'Xét duyệt hiện tại',source:'Nguồn',file:'Tệp đính kèm đã xác minh',linkAttachment:'Liên kết tệp đính kèm hiện có',attach:'Liên kết vào phiên bản',noEligibleAttachment:'Không có tệp đủ điều kiện trong tin nhắn dự án đang hoạt động do bạn gửi.',noRelease:'Chỉ dùng nội bộ; chưa cho phép phát hành.',myTime:'Kế hoạch và giờ công của tôi',managerTime:'Kế hoạch và giờ công đã gửi trong phạm vi quyền',addIssue:'Thêm vấn đề',severity:'Mức độ',description:'Mô tả',due:'Hạn',issueType:'Loại',state:'Trạng thái',owner:'Phụ trách',date:'Ngày',workPackage:'Gói công việc',milestone:'Mốc',finish:'Dự kiến hoàn thành',baseline:'Kế hoạch tham chiếu nội bộ',noProject:'Không có dự án được phép',partial:'Chỉ hiển thị dữ liệu đã tải',newRevision:'Thêm phiên bản',review:'Lịch sử xem xét',issue:'Vấn đề',risk:'Rủi ro',rfi:'RFI',nonconformity:'Không phù hợp',low:'Thấp',normal:'Bình thường',high:'Cao',critical:'Nghiêm trọng',planned:'Kế hoạch',active:'Đang làm',on_hold:'Tạm dừng',complete:'Hoàn thành',draft:'Nháp',submitted:'Đã gửi',approved:'Đã duyệt',returned:'Trả lại',void:'Hủy bỏ',cancelled:'Đã hủy',pending:'Chờ duyệt',pass:'Đạt',rework:'Làm lại',reject:'Từ chối',not_registered:'Chưa đăng ký',open:'Mở',in_progress:'Đang xử lý',resolved:'Đã xử lý',verified:'Đã kiểm tra',unverified:'Chưa xác minh',confirm:'Xác nhận thao tác'}
};
const extra={
 en:{profile:'Profile',projectType:'Project type',location:'Location',scope:'Service scope',editProfile:'Edit profile',start:'Forecast start',addNode:'Add plan item',templates:'QA checklists',template:'Checklist template',addTemplate:'Create checklist',editTemplate:'Edit checklist',item:'Check item',required:'Required',optional:'Optional',addItem:'Add check item',remove:'Remove',recordReview:'Record internal review',result:'Result',na:'Not applicable',fail:'Fail',selectTemplate:'Select checklist',noTemplate:'No matching checklist',chooseResult:'Choose result',version:'Version',editPlan:'Edit plan item',none:'None'},
 ko:{profile:'프로필',projectType:'프로젝트 유형',location:'위치',scope:'수행 범위',editProfile:'프로필 수정',start:'예상 착수일',addNode:'수행 항목 등록',templates:'QA 체크리스트',template:'체크리스트 양식',addTemplate:'체크리스트 등록',editTemplate:'체크리스트 수정',item:'검토 항목',required:'필수',optional:'선택',addItem:'검토 항목 추가',remove:'제거',recordReview:'내부 검토 기록',result:'결과',na:'해당 없음',fail:'실패',selectTemplate:'체크리스트 선택',noTemplate:'해당 분야 체크리스트 없음',chooseResult:'결과 선택',version:'버전',editPlan:'수행 항목 수정',none:'없음'},
 vi:{profile:'Hồ sơ dự án',projectType:'Loại dự án',location:'Địa điểm',scope:'Phạm vi dịch vụ',editProfile:'Sửa hồ sơ',start:'Dự kiến bắt đầu',addNode:'Thêm mục kế hoạch',templates:'Danh sách kiểm tra QA',template:'Mẫu kiểm tra',addTemplate:'Tạo mẫu kiểm tra',editTemplate:'Sửa mẫu kiểm tra',item:'Mục kiểm tra',required:'Bắt buộc',optional:'Tùy chọn',addItem:'Thêm mục kiểm tra',remove:'Xóa',recordReview:'Ghi nhận xem xét nội bộ',result:'Kết quả',na:'Không áp dụng',fail:'Không đạt',selectTemplate:'Chọn mẫu kiểm tra',noTemplate:'Không có mẫu phù hợp',chooseResult:'Chọn kết quả',version:'Phiên bản',editPlan:'Sửa mục kế hoạch',none:'Không có'}
};
const planningLabels={
 en:{dashboard:'Dashboard',reference:'Reference plan',weekly:'Weekly staffing',parent:'Parent item',predecessors:'Predecessors',relationHelp:'Select up to 20 predecessors. Relationships do not automatically move dates.',referenceVersion:'Reference version',confirmReference:'Confirm reference',referenceNotice:'Operational reference only, not a contractual baseline. Variance = forecast minus reference in calendar days.',referenceFinish:'Reference finish',variance:'Variance (days)',newSinceReference:'Added since reference',noReference:'No confirmed reference',pastForecast:'Milestones past forecast',undated:'Undated milestones',pastDue:'Issues past due, not verified',unavailableFinance:'Contract and finance: unavailable',unavailableRelease:'External release: unavailable',nativeNotIncluded:'Other source modules are not included in these counts.',weekLegend:'Minutes: planned / approved actual / submitted actual. Dash means no recorded value.',availabilityUnknown:'Availability not recorded; no utilization or spare capacity inferred.',previousWeek:'Previous 7 days',nextWeek:'Next 7 days',manageWork:'Manage work records',asOf:'As of',phasesCount:'Phases',nodesCount:'Plan items',recordedCounts:'Recorded states',reactivate:'Reactivate'},
 ko:{dashboard:'대시보드',reference:'기준계획',weekly:'주간 인력 배치',parent:'상위 항목',predecessors:'선행 항목',relationHelp:'선행 항목은 최대 20개입니다. 관계 변경으로 일정이 자동 이동하지 않습니다.',referenceVersion:'기준계획 버전',confirmReference:'기준계획 확정',referenceNotice:'내부 수행 기준이며 계약상 승인 일정이 아닙니다. 차이는 예상 완료일과 기준 완료일의 달력 일수입니다.',referenceFinish:'기준 완료일',variance:'차이(일)',newSinceReference:'기준계획 이후 추가',noReference:'확정된 기준계획 없음',pastForecast:'예상일 경과 마일스톤',undated:'일정 미정 마일스톤',pastDue:'기한 경과 미검증 이슈',unavailableFinance:'계약·재무: 미연계',unavailableRelease:'대외 발행: 미연계',nativeNotIncluded:'다른 원본 모듈의 데이터는 이 집계에 포함되지 않습니다.',weekLegend:'분 단위: 계획 배치 / 승인 실제 공수 / 제출 공수. 대시는 기록 없음을 뜻합니다.',availabilityUnknown:'가용시간 미등록. 가동률이나 잔여 배치 가능 시간을 추정하지 않습니다.',previousWeek:'이전 7일',nextWeek:'다음 7일',manageWork:'공수·배치 편집',asOf:'기준일',phasesCount:'수행 단계',nodesCount:'수행 항목',recordedCounts:'등록 상태',reactivate:'재활성화'},
 vi:{dashboard:'Tổng quan',reference:'Kế hoạch tham chiếu',weekly:'Phân bổ nhân lực tuần',parent:'Mục cấp trên',predecessors:'Mục tiền nhiệm',relationHelp:'Chọn tối đa 20 mục tiền nhiệm. Liên kết không tự động thay đổi ngày.',referenceVersion:'Phiên bản tham chiếu',confirmReference:'Xác nhận tham chiếu',referenceNotice:'Tham chiếu nội bộ, không phải kế hoạch hợp đồng. Chênh lệch tính theo ngày lịch.',referenceFinish:'Ngày tham chiếu',variance:'Chênh lệch (ngày)',newSinceReference:'Thêm sau tham chiếu',noReference:'Chưa xác nhận tham chiếu',pastForecast:'Mốc quá ngày dự kiến',undated:'Mốc chưa có ngày',pastDue:'Vấn đề quá hạn chưa xác minh',unavailableFinance:'Hợp đồng và tài chính: chưa có',unavailableRelease:'Phát hành bên ngoài: chưa có',nativeNotIncluded:'Không bao gồm dữ liệu từ các mô-đun nguồn khác.',weekLegend:'Phút: kế hoạch / thực tế đã duyệt / thực tế đã gửi. Dấu gạch là chưa có dữ liệu.',availabilityUnknown:'Chưa có thời gian khả dụng; không suy đoán công suất còn lại.',previousWeek:'7 ngày trước',nextWeek:'7 ngày sau',manageWork:'Quản lý giờ công',asOf:'Ngày tham chiếu',phasesCount:'Giai đoạn',nodesCount:'Mục kế hoạch',recordedCounts:'Trạng thái đã ghi',reactivate:'Kích hoạt lại'}
};
const extension={
 en:{sources:'Linked records',tasks:'Tasks',rooms:'Chat rooms',messages:'Messages',calendar:'Calendar',mail:'Mail',meetings:'Meetings',nativeNotice:'Live authorized source lists; not copied or shared by this screen.',independentReview:'Independent review',assignReviewer:'Assign reviewer',reviewer:'Reviewer',noReviewer:'No assigned reviewer',cancelAssignment:'Cancel assignment',reviewAssigned:'Record assigned review',availableMinutes:'Available minutes',availabilityEdit:'Set own availability',availabilityRule:'Project-specific self-declared minutes; no company-wide capacity or leave is inferred.',excessMinutes:'Plan excess',financeDrafts:'Contract drafts',financeNotice:'Unverified draft terms only. No contract approval, invoice or payment action.',receivable:'Incoming',payable:'Outgoing',counterparty:'Counterparty',contractCode:'Contract code',amountMinor:'Amount (minor units)',currency:'Currency',amountScale:'Decimal places',taxBasis:'Tax basis',net:'Net',gross:'Gross',sourceHash:'Declared source SHA-256',clause:'Clause locator',effectiveDate:'Effective date',termsNote:'Terms note',addDraft:'Add contract draft',editDraft:'Edit contract draft',sourceVersion:'Source version'},
 ko:{sources:'연결 기록',tasks:'업무',rooms:'채팅방',messages:'메시지',calendar:'캘린더',mail:'메일',meetings:'회의',nativeNotice:'현재 원본 접근권한이 있는 기록만 조회하며 복사하거나 공유하지 않습니다.',independentReview:'독립 검토',assignReviewer:'검토자 지정',reviewer:'검토자',noReviewer:'지정 검토자 없음',cancelAssignment:'지정 취소',reviewAssigned:'지정 검토 수행',availableMinutes:'가용시간(분)',availabilityEdit:'본인 가용시간 설정',availabilityRule:'본인이 등록한 프로젝트별 가용시간입니다. 전사 가동률이나 휴가를 추정하지 않습니다.',excessMinutes:'배치 초과(분)',financeDrafts:'계약 초안',financeNotice:'미검증 계약 초안입니다. 계약 승인·청구·지급은 지원하지 않습니다.',receivable:'발주처 청구',payable:'협력업체 지급',counterparty:'계약 상대방',contractCode:'계약번호',amountMinor:'최소 통화단위 금액',currency:'통화',amountScale:'소수 자릿수',taxBasis:'세금 기준',net:'세전',gross:'세금 포함',sourceHash:'신고 원본 SHA-256',clause:'조항 위치',effectiveDate:'효력일',termsNote:'계약 조건',addDraft:'계약 초안 등록',editDraft:'계약 초안 수정',sourceVersion:'원본 버전'},
 vi:{sources:'Hồ sơ liên kết',tasks:'Công việc',rooms:'Phòng chat',messages:'Tin nhắn',calendar:'Lịch',mail:'Thư',meetings:'Cuộc họp',nativeNotice:'Chỉ đọc nguồn được phép hiện tại, không sao chép hay chia sẻ.',independentReview:'Xem xét độc lập',assignReviewer:'Chỉ định người xem xét',reviewer:'Người xem xét',noReviewer:'Chưa chỉ định',cancelAssignment:'Hủy chỉ định',reviewAssigned:'Ghi nhận xem xét được giao',availableMinutes:'Phút khả dụng',availabilityEdit:'Đặt thời gian khả dụng của tôi',availabilityRule:'Thời gian tự khai báo cho dự án; không suy đoán công suất toàn công ty hoặc nghỉ phép.',excessMinutes:'Vượt kế hoạch (phút)',financeDrafts:'Dự thảo hợp đồng',financeNotice:'Chỉ là dự thảo chưa xác minh, không phê duyệt hợp đồng, xuất hóa đơn hay thanh toán.',receivable:'Phải thu',payable:'Phải trả',counterparty:'Đối tác',contractCode:'Mã hợp đồng',amountMinor:'Số tiền (đơn vị nhỏ nhất)',currency:'Tiền tệ',amountScale:'Số chữ số thập phân',taxBasis:'Cơ sở thuế',net:'Chưa thuế',gross:'Gồm thuế',sourceHash:'SHA-256 khai báo',clause:'Vị trí điều khoản',effectiveDate:'Ngày hiệu lực',termsNote:'Điều kiện',addDraft:'Thêm dự thảo',editDraft:'Sửa dự thảo',sourceVersion:'Phiên bản nguồn'}
};
const packetLabels={
 en:{packets:'Issue candidates',preparePacket:'Prepare candidate',packetDetails:'Candidate details',referencesCurrent:'References current',referencesStale:'References no longer current',correspondence:'Correspondence reports',reportedEvent:'Reported event',reported_sent:'Reported sent',reported_received:'Reported received',reported_accepted:'Reported accepted',reported_rejected:'Reported rejected',recordReport:'Record source-linked report',reportNotice:'Report only. Mail evidence is linked; dispatch, receipt and contractual acceptance are not independently verified.',sourceMessage:'Source mail',manifestHash:'Manifest hash',selectDeliverables:'Select current internally reviewed deliverables'},
 ko:{packets:'발행 후보',preparePacket:'후보 패키지 구성',packetDetails:'후보 상세',referencesCurrent:'현재 참조 유효',referencesStale:'참조 변경됨',correspondence:'대외 문서 보고 이력',reportedEvent:'보고 유형',reported_sent:'발행 보고',reported_received:'수신 보고',reported_accepted:'수락 보고',reported_rejected:'반려 보고',recordReport:'원본 연결 보고 등록',reportNotice:'보고 기록입니다. 메일 원본을 연결하되 실제 발행·수신·계약상 승인을 독립적으로 확인한 것은 아닙니다.',sourceMessage:'원본 메일',manifestHash:'패키지 해시',selectDeliverables:'현재 내부 검토된 성과품 선택'},
 vi:{packets:'Bộ hồ sơ dự kiến phát hành',preparePacket:'Tạo bộ hồ sơ dự kiến',packetDetails:'Chi tiết bộ hồ sơ',referencesCurrent:'Tham chiếu còn hiệu lực',referencesStale:'Tham chiếu đã thay đổi',correspondence:'Báo cáo trao đổi',reportedEvent:'Sự kiện báo cáo',reported_sent:'Báo cáo đã gửi',reported_received:'Báo cáo đã nhận',reported_accepted:'Báo cáo đã chấp nhận',reported_rejected:'Báo cáo từ chối',recordReport:'Ghi báo cáo có nguồn',reportNotice:'Chỉ là báo cáo liên kết thư; chưa xác minh độc lập việc gửi, nhận hoặc chấp thuận hợp đồng.',sourceMessage:'Thư nguồn',manifestHash:'Mã băm bộ hồ sơ',selectDeliverables:'Chọn hồ sơ đã xem xét nội bộ hiện tại'}
};
const v8Labels={
 en:{financeLedger:'Reported finance ledger',ledgerNotice:'Reported amounts only. No verified certification, accounting posting, invoice issuance or payment approval.',backContracts:'Back to contracts',addFinanceReport:'Add reported record',referenceCode:'Reference code',recordKind:'Record type',evidenceLocator:'Evidence locator',periodStart:'Period start',periodEnd:'Period end (exclusive)',parentRecord:'Related record',secondRecord:'Second related record',totalReported:'Reported totals',claim:'Claim',certification:'Certification report',invoice:'Invoice report',credit:'Credit report',cash:'Receipt/payment report',finance_allocation:'Settlement allocation',allocation_reversal:'Allocation reversal',advance:'Advance report',advance_recovery:'Advance recovery',retention_hold:'Retention held',retention_release:'Retention released',deduction:'Other deduction',claimed:'Claimed',certified:'Reported certified',uncertified:'Uncertified',advance_reported:'Advance reported',advance_unrecovered:'Advance remaining',retention_balance:'Retention balance',deductions:'Deductions',net_due:'Reported net due',invoice_reported:'Invoices reported',credit_reported:'Credits reported',net_invoiced:'Net invoiced',cash_reported:'Cash reported',total_reported_cash:'Cash including advances',allocated:'Allocated',invoice_outstanding:'Outstanding invoice',unallocated_cash:'Unallocated cash',unbilled_due:'Unbilled due',contract_remaining:'Contract balance',workforce:'Cross-project workload',workforceNotice:'Self-declared capacity and leave; active project allocations only. Not HR approval or utilization.',ownWorkforce:'My workload',grantedWorkforce:'Granted workforce scope',capacityMinutes:'Capacity (minutes)',leaveMinutes:'Leave (minutes)',plannedMinutes:'Allocated (minutes)',workforceEdit:'Edit own capacity and leave',ownAllocations:'My project allocations',openNative:'Open original record'},
 ko:{financeLedger:'재무 보고 원장',ledgerNotice:'보고된 금액만 표시합니다. 실제 기성 인증·회계 전표·세금계산서 발행·지급 승인은 지원하지 않습니다.',backContracts:'계약 목록',addFinanceReport:'재무 기록 등록',referenceCode:'참조번호',recordKind:'기록 유형',evidenceLocator:'근거 위치',periodStart:'기간 시작',periodEnd:'기간 종료(미포함)',parentRecord:'관련 기록',secondRecord:'두 번째 관련 기록',totalReported:'보고 금액 집계',claim:'기성 청구',certification:'기성 인정 보고',invoice:'청구서 보고',credit:'차감전표 보고',cash:'입금·지급 보고',finance_allocation:'정산 배분',allocation_reversal:'정산 취소',advance:'선급금 보고',advance_recovery:'선급금 회수',retention_hold:'유보금 설정',retention_release:'유보금 해제',deduction:'기타 공제',claimed:'청구액',certified:'인정 보고액',uncertified:'미인정액',advance_reported:'선급금',advance_unrecovered:'선급금 잔액',retention_balance:'유보금 잔액',deductions:'공제액',net_due:'보고 정산대상액',invoice_reported:'청구서 보고액',credit_reported:'차감전표',net_invoiced:'순청구액',cash_reported:'입출금 보고액',total_reported_cash:'선급금 포함 입출금',allocated:'정산 배분액',invoice_outstanding:'미결제 청구액',unallocated_cash:'미배분 입출금',unbilled_due:'미청구액',contract_remaining:'계약 잔액',workforce:'복수 프로젝트 인력 배치',workforceNotice:'본인 신고 가용시간·휴가와 활성 프로젝트 배치만 집계합니다. 인사 승인이나 가동률이 아닙니다.',ownWorkforce:'내 배치 현황',grantedWorkforce:'별도 권한 인력 현황',capacityMinutes:'기준시간(분)',leaveMinutes:'휴가(분)',plannedMinutes:'배치시간(분)',workforceEdit:'내 기준시간·휴가 수정',ownAllocations:'내 프로젝트별 배치',openNative:'원본 기록 열기'},
 vi:{financeLedger:'Sổ báo cáo tài chính',ledgerNotice:'Chỉ là số liệu báo cáo. Không xác nhận nghiệm thu, ghi sổ kế toán, phát hành hóa đơn hoặc duyệt thanh toán.',backContracts:'Danh sách hợp đồng',addFinanceReport:'Thêm báo cáo',referenceCode:'Mã tham chiếu',recordKind:'Loại bản ghi',evidenceLocator:'Vị trí bằng chứng',periodStart:'Bắt đầu kỳ',periodEnd:'Kết thúc kỳ (không gồm)',parentRecord:'Bản ghi liên quan',secondRecord:'Bản ghi liên quan thứ hai',totalReported:'Tổng số đã báo cáo',claim:'Đề nghị thanh toán',certification:'Báo cáo xác nhận',invoice:'Báo cáo hóa đơn',credit:'Báo cáo giảm trừ',cash:'Báo cáo thu chi',finance_allocation:'Phân bổ thanh toán',allocation_reversal:'Đảo phân bổ',advance:'Báo cáo tạm ứng',advance_recovery:'Thu hồi tạm ứng',retention_hold:'Giữ lại',retention_release:'Giải tỏa giữ lại',deduction:'Khấu trừ khác',claimed:'Đã đề nghị',certified:'Đã báo cáo xác nhận',uncertified:'Chưa xác nhận',advance_reported:'Tạm ứng',advance_unrecovered:'Tạm ứng còn lại',retention_balance:'Số dư giữ lại',deductions:'Khấu trừ',net_due:'Số phải trả theo báo cáo',invoice_reported:'Hóa đơn báo cáo',credit_reported:'Giảm trừ báo cáo',net_invoiced:'Hóa đơn ròng',cash_reported:'Thu chi báo cáo',total_reported_cash:'Thu chi gồm tạm ứng',allocated:'Đã phân bổ',invoice_outstanding:'Hóa đơn chưa thanh toán',unallocated_cash:'Thu chi chưa phân bổ',unbilled_due:'Chưa lập hóa đơn',contract_remaining:'Số dư hợp đồng',workforce:'Phân bổ nhiều dự án',workforceNotice:'Thời gian và nghỉ phép tự khai báo, chỉ gồm dự án hoạt động. Không phải duyệt nhân sự hay tỷ lệ sử dụng.',ownWorkforce:'Phân bổ của tôi',grantedWorkforce:'Nhân sự được cấp quyền',capacityMinutes:'Năng lực (phút)',leaveMinutes:'Nghỉ (phút)',plannedMinutes:'Phân bổ (phút)',workforceEdit:'Sửa thời gian và nghỉ của tôi',ownAllocations:'Phân bổ theo dự án của tôi',openNative:'Mở bản ghi gốc'}
};
const meetingV8Labels={
 en:{meetingLinks:'Meeting links',meetingLinkNotice:'Only meetings you host and can currently access. Linking does not share the original meeting.',linkMeeting:'Link meeting',unlinkMeeting:'Unlink meeting',refreshMeeting:'Refresh meeting link',linkCurrent:'Current',linkStale:'Needs refresh',notLinked:'Not linked'},
 ko:{meetingLinks:'회의 연결 관리',meetingLinkNotice:'현재 접근 가능한 본인 주최 회의만 연결합니다. 연결은 원본 회의 공유 권한을 부여하지 않습니다.',linkMeeting:'회의 연결',unlinkMeeting:'회의 연결 해제',refreshMeeting:'회의 연결 갱신',linkCurrent:'유효',linkStale:'갱신 필요',notLinked:'미연결'},
 vi:{meetingLinks:'Liên kết cuộc họp',meetingLinkNotice:'Chỉ các cuộc họp do bạn chủ trì và hiện có quyền truy cập. Liên kết không chia sẻ cuộc họp gốc.',linkMeeting:'Liên kết cuộc họp',unlinkMeeting:'Hủy liên kết',refreshMeeting:'Làm mới liên kết',linkCurrent:'Hiện tại',linkStale:'Cần làm mới',notLinked:'Chưa liên kết'}
};
const guidedLabels={
 en:{portfolio:'My projects',all:'All projects',activeOnly:'Active',archiveOnly:'Archived',searchProjects:'Find project',noProjects:'No accessible projects. Use Add project to register or request access.',selectProject:'Select a project to see its work and plan.',setup:'Set up project',setupReady:'Start here — configure your project',setupHelp:'Choose a template, edit its stages and select the deliverables you actually need. Dates are optional. Nothing is approved or issued automatically.',setupMember:'The project manager has not configured the plan yet. You can still use native Tasks.',setupTemplate:'Project template',initialSetup:'Initial project setup',profileFields:'1. Project information',planFields:'2. Stages and deliverables',confirmFields:'3. Review and create',include:'Include',planItems:'Create work package and target milestone',qaDraft:'Create editable initial QA checklists',selectedPhases:'Selected stages',selectedDocs:'Selected deliverables',setupDone:'Initial setup saved',templateNote:'Suggested starting template, not a contractual or regulatory deliverable list. Review and remove items that do not apply.',noPhaseDate:'Dates not specified',overview:'Overview',projectWork:'Project tasks',createTask:'New project task',viewTasks:'Open Tasks',workHelp:'Tasks are read directly from the existing Tasks module. No separate entry or status update is required.',sourcePartial:'Showing up to 20 authorized records. Open Linked records for further pages.',dueDate:'Due date',taskStatus:'Status',notScheduled:'Not scheduled',setupType:'Choose the service scope',projectMember:'Member',projectManager:'Manager',moreTools:'Additional management',recentTasks:'Recent project tasks',workAreas:'Work areas',forecastTimeline:'Forecast timeline',noDates:'Enter stage dates to see a forecast timeline.',setupError:'Unable to apply setup. Check the selected stages, dates and current project state.',setupRequired:'Select at least one stage.',setupSave:'Create selected items',managerOnly:'Project manager can configure the project.',notApplicable:'Not selected',pendingSetup:'Setup required',readySetup:'Configured',actualData:'Authorized records only',unlinked:'No linked tasks yet',openTaskHelp:'Create tasks here or attach the project when creating a task in Tasks.',statusDone:'Completed',statusOpen:'Open'},
 ko:{portfolio:'내 프로젝트',all:'전체 프로젝트',activeOnly:'진행 중',archiveOnly:'보관',searchProjects:'프로젝트 검색',noProjects:'참여 중인 프로젝트가 없습니다. 프로젝트 추가에서 등록 또는 등록 요청을 할 수 있습니다.',selectProject:'프로젝트를 선택해 업무와 수행계획을 확인하세요.',setup:'프로젝트 초기 설정',setupReady:'먼저 프로젝트 수행 체계를 설정하세요',setupHelp:'템플릿을 선택한 뒤 실제 수행 단계와 성과품을 수정·선택하세요. 일정은 미확정이면 비워 두세요. 자동 승인이나 발행은 이루어지지 않습니다.',setupMember:'아직 프로젝트 책임자가 수행계획을 설정하지 않았습니다. 기존 업무 메뉴는 사용할 수 있습니다.',setupTemplate:'프로젝트 템플릿',initialSetup:'프로젝트 초기 설정',profileFields:'1. 기본정보',planFields:'2. 수행 단계 및 성과품',confirmFields:'3. 검토 및 등록',include:'포함',planItems:'업무 패키지 및 완료 목표 생성',qaDraft:'수정 가능한 초기 QA 체크리스트 생성',selectedPhases:'선택 단계',selectedDocs:'선택 성과품',setupDone:'초기 설정을 저장했습니다.',templateNote:'제안용 기본 양식입니다. 계약 및 인허가 기준이 확정된 성과품 목록이 아니므로 해당 없는 항목은 제외하세요.',noPhaseDate:'일정 미지정',overview:'개요',projectWork:'프로젝트 업무',createTask:'프로젝트 업무 등록',viewTasks:'업무 화면 열기',workHelp:'기존 업무 모듈의 데이터를 직접 조회합니다. 별도로 입력하거나 상태를 변경할 필요가 없습니다.',sourcePartial:'접근 가능한 기록을 최대 20개 표시합니다. 연결 기록에서 추가 내역을 확인하세요.',dueDate:'기한',taskStatus:'상태',notScheduled:'미정',setupType:'수행 유형 선택',projectMember:'구성원',projectManager:'책임자',moreTools:'추가 관리',recentTasks:'최근 프로젝트 업무',workAreas:'업무 바로가기',forecastTimeline:'예상 일정',noDates:'수행 단계의 일정을 입력하면 예상 일정표가 표시됩니다.',setupError:'초기 설정을 적용할 수 없습니다. 선택 항목·날짜·현재 프로젝트 상태를 확인하세요.',setupRequired:'수행 단계를 하나 이상 선택하세요.',setupSave:'선택 항목 등록',managerOnly:'프로젝트 책임자가 수행 체계를 설정할 수 있습니다.',notApplicable:'제외',pendingSetup:'설정 필요',readySetup:'설정됨',actualData:'접근 가능한 기록만 표시',unlinked:'연결된 업무가 없습니다.',openTaskHelp:'이곳에서 업무를 등록하거나 업무 메뉴에서 프로젝트를 지정하세요.',statusDone:'완료',statusOpen:'미완료'},
 vi:{portfolio:'Dự án của tôi',all:'Tất cả dự án',activeOnly:'Đang thực hiện',archiveOnly:'Lưu trữ',searchProjects:'Tìm dự án',noProjects:'Chưa có dự án được phép truy cập. Thêm dự án để đăng ký hoặc gửi yêu cầu.',selectProject:'Chọn dự án để xem công việc và kế hoạch.',setup:'Thiết lập dự án',setupReady:'Bắt đầu bằng thiết lập dự án',setupHelp:'Chọn mẫu, chỉnh sửa giai đoạn và chọn hồ sơ thực sự cần thiết. Ngày có thể để trống. Không tự động phê duyệt hoặc phát hành.',setupMember:'Quản lý dự án chưa thiết lập kế hoạch. Bạn vẫn có thể dùng Công việc.',setupTemplate:'Mẫu dự án',initialSetup:'Thiết lập ban đầu',profileFields:'1. Thông tin dự án',planFields:'2. Giai đoạn và hồ sơ',confirmFields:'3. Kiểm tra và tạo',include:'Bao gồm',planItems:'Tạo gói công việc và mốc hoàn thành',qaDraft:'Tạo danh mục QA ban đầu có thể chỉnh sửa',selectedPhases:'Giai đoạn đã chọn',selectedDocs:'Hồ sơ đã chọn',setupDone:'Đã lưu thiết lập.',templateNote:'Mẫu đề xuất, không phải danh mục theo hợp đồng hay pháp luật. Bỏ các mục không áp dụng.',noPhaseDate:'Chưa xác định ngày',overview:'Tổng quan',projectWork:'Công việc dự án',createTask:'Thêm công việc dự án',viewTasks:'Mở Công việc',workHelp:'Đọc trực tiếp dữ liệu Công việc hiện có. Không cần nhập hoặc cập nhật trạng thái lần nữa.',sourcePartial:'Hiển thị tối đa 20 hồ sơ được phép. Mở Hồ sơ liên kết để xem thêm.',dueDate:'Hạn',taskStatus:'Trạng thái',notScheduled:'Chưa có lịch',setupType:'Chọn phạm vi dịch vụ',projectMember:'Thành viên',projectManager:'Quản lý',moreTools:'Quản lý bổ sung',recentTasks:'Công việc gần đây',workAreas:'Lối tắt công việc',forecastTimeline:'Tiến độ dự kiến',noDates:'Nhập ngày giai đoạn để xem lịch dự kiến.',setupError:'Không thể áp dụng thiết lập. Kiểm tra mục chọn, ngày và trạng thái dự án.',setupRequired:'Chọn ít nhất một giai đoạn.',setupSave:'Tạo mục đã chọn',managerOnly:'Quản lý dự án có thể thiết lập.',notApplicable:'Không chọn',pendingSetup:'Cần thiết lập',readySetup:'Đã thiết lập',actualData:'Chỉ hồ sơ được phép',unlinked:'Chưa có công việc liên kết.',openTaskHelp:'Tạo công việc tại đây hoặc chọn dự án trong Công việc.',statusDone:'Hoàn thành',statusOpen:'Chưa hoàn thành'}
};
const wizardLabels={
 en:{back:'Back',next:'Next',step:'Step',reviewSetup:'Review selected records',phaseDateInvalid:'Finish date must not precede start date.',basicInfoHelp:'Only information known now is needed. You can edit it later.',phaseDetails:'Edit stage details',selectedWork:'Work package and milestone',moreTools:'More'},
 ko:{back:'이전',next:'다음',step:'단계',reviewSetup:'등록할 항목 확인',phaseDateInvalid:'완료일은 착수일보다 빠를 수 없습니다.',basicInfoHelp:'현재 확인된 정보만 입력하세요. 등록 후 수정할 수 있습니다.',phaseDetails:'단계 세부정보 수정',selectedWork:'업무 패키지 및 완료 목표',moreTools:'더 보기'},
 vi:{back:'Quay lại',next:'Tiếp theo',step:'Bước',reviewSetup:'Kiểm tra mục sẽ tạo',phaseDateInvalid:'Ngày kết thúc không được trước ngày bắt đầu.',basicInfoHelp:'Chỉ nhập thông tin đã biết. Có thể sửa sau.',phaseDetails:'Sửa chi tiết giai đoạn',selectedWork:'Gói công việc và mốc',moreTools:'Thêm'}
};
const reportParents={claim:[],certification:['claim'],invoice:['certification'],credit:['invoice'],cash:[],allocation:['invoice','cash'],allocation_reversal:['allocation'],advance:[],advance_recovery:['certification','advance'],retention_hold:['certification'],retention_release:['certification','retention_hold'],deduction:['certification']};
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b};
const option=(id,label)=>{const o=el('option',label);o.value=id;return o};
const input=(type,value='',max)=>{const x=el('input');x.type=type;x.value=value;if(max)x.maxLength=max;return x};
const select=items=>{const x=el('select');for(const [id,label] of items)x.append(option(id,label));return x};
const toneMap={completed:'completed',progress:'progress',planned:'planned',warning:'warning',danger:'danger',complete:'completed',pass:'completed',approved:'completed',verified:'completed',resolved:'completed',active:'progress',in_progress:'progress',open:'progress',linkCurrent:'completed',draft:'planned',not_registered:'planned',notLinked:'planned',on_hold:'warning',pending:'warning',submitted:'warning',rework:'warning',high:'warning',linkStale:'warning',reject:'danger',rejected:'danger',returned:'danger',critical:'danger',cancelled:'danger',void:'danger'};
const badge=(label,key)=>{const s=el('span',label);s.className='st-badge';s.dataset.tone=toneMap[key]??'planned';return s};
const kpiGrid=(parent,items,cols=4)=>{const g=el('div');g.className='st-kpi-grid';if(cols!==4)g.dataset.cols=String(cols);for(const [label,value,sub,tone] of items){const c=el('div');c.className='st-kpi-card';if(tone)c.dataset.tone=tone;c.append(el('small',label),el('strong',value));if(sub)c.append(el('span',sub));g.append(c)}parent.append(g);return g};
const filterPills=(parent,items,current,onPick)=>{const bar=el('div');bar.className='st-filter-bar';for(const [key,label] of items){const b=button(label,()=>onPick(key));b.className='st-pill';b.setAttribute('aria-pressed',String(key===current));bar.append(b)}parent.append(bar);return bar};
const newOpId=()=>{if(typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function')return crypto.randomUUID();const b=new Uint8Array(16);crypto.getRandomValues(b);b[6]=(b[6]&0x0f)|0x40;b[8]=(b[8]&0x3f)|0x80;const h=[...b].map(x=>x.toString(16).padStart(2,'0')).join('');return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`};
const nextDate=(date,days)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
export function mountExecutionWorkspace(root,{api,actorId,localDate,locale='en',enableFinanceDrafts=false,enableCorrespondence=false,enableFinanceReports=false,enableWorkforce=false,enableMeetingLinks=false,enableManagement=false,enableMaster=false,enableIntake=false,openNativeSource=null,onAddProject=null,addProjectLabel='Add project',guidedWorkspace=false,onCreateTask=null,onViewTasks=null,initialProject=null,initialState=null}={}){
 if(typeof api!=='function'||typeof actorId!=='string'||!actorId||typeof localDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(localDate))throw TypeError('Authenticated host and local date required');
 const t={...(dictionary[locale]||dictionary.en),...(extra[locale]||extra.en),...(planningLabels[locale]||planningLabels.en),...(extension[locale]||extension.en),...(packetLabels[locale]||packetLabels.en),...(v8Labels[locale]||v8Labels.en),...(meetingV8Labels[locale]||meetingV8Labels.en),...(guidedLabels[locale]||guidedLabels.en),...(wizardLabels[locale]||wizardLabels.en)};let disposed=false,generation=0,project=null,tab=guidedWorkspace?'portfolio':'plan',day=localDate,projects=[],dialog=null,selectedLedger=null,workforceScope='own',masterAdmin=false,requestedProject=initialProject,directoryLoaded=false,ready=false,accessRevoked=false,lastValidSnapshot=null,pendingPostRender=null,pendingState=initialState&&initialState.actorId===actorId?initialState:null;
 const txt=v=>t[v]??v??'—',allWord=locale==='ko'?'전체':locale==='vi'?'Tất cả':'All',path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/'+s;
 root.classList.add('dice-execution');const top=el('header'),heading=el('h2',t.title),chooser=select([]),nav=el('nav'),notice=el('p'),panel=el('section');
 chooser.setAttribute('aria-label',t.project);notice.setAttribute('role','status');panel.setAttribute('aria-label',t.title);
 const mText=managementLabels(locale),reaText=reaLabels(locale),reaState={},reaButtons={},shellText=shellLabels(locale),monograph=guidedWorkspace&&enableManagement,reaTabs=monograph?globalViews:['portfolio','timesheet','reservations','review'];
 const primary=el('div'),operations=el('div');primary.className='mono-area-rail';primary.setAttribute('role','navigation');primary.setAttribute('aria-label',shellText.projects);operations.className='rea-operations-nav';
 const sidebar=el('aside'),list=el('div'),search=input('search','',150),scope=select([['active',t.activeOnly],['all',t.all],['archived',t.archiveOnly]]),main=el('div'),add=typeof onAddProject==='function'?button('+ '+addProjectLabel,()=>void newProject()):null;
 if(add){add.className='execution-add-project';add.setAttribute('aria-label',addProjectLabel);if(enableIntake)add.disabled=true}
 if(guidedWorkspace){
  root.classList.add('execution-guided');sidebar.className='execution-sidebar';main.className='execution-main';list.className='execution-project-list';search.setAttribute('aria-label',t.searchProjects);search.placeholder=t.searchProjects;scope.setAttribute('aria-label',t.all);
  const sideHead=el('div');sideHead.className='execution-side-head';sideHead.append(el('h2',reaText.projectList));if(add){add.textContent=reaText.newProject;add.classList.add('mono-new-project')}
  if(!monograph){for(const key of reaTabs){const b=button(reaText[key],()=>switchTab(key));b.dataset.reaView=key;reaButtons[key]=b;operations.append(b)}}
  sidebar.append(sideHead,operations,nav,search,scope,list);top.append(heading,chooser,button(t.refresh,()=>{void loadProjects()}));if(add)top.append(add);main.append(top,notice,panel);root.replaceChildren(...(monograph?[primary,sidebar,main]:[sidebar,main]));if(monograph)root.classList.add('execution-monograph');
  search.addEventListener('input',drawProjects);scope.addEventListener('change',drawProjects);
 }else{top.append(heading,chooser);if(add)top.append(add);top.append(button(t.refresh,()=>{void loadProjects()}));root.replaceChildren(top,nav,notice,panel)}
 const tabs=monograph?['dashboard','management','profile','deliverables','profit','financials','plan','work','people','parties','issues','weekly','reference','packets',...(enableWorkforce?['workforce']:[]),'sources',...(enableMeetingLinks?['meetingLinks']:[]),...(enableFinanceDrafts?['financeDrafts']:[])]:['dashboard',...(guidedWorkspace?['work']:[]),'plan','deliverables','issues','people','weekly','profile',...(enableManagement?['management','parties']:[]),'reference','packets',...(enableWorkforce===true?['workforce']:[]),'sources',...(enableMeetingLinks===true?['meetingLinks']:[]),...(enableFinanceDrafts===true?['financeDrafts']:[])];
 const switchTab=k=>{if(tab!==k){selectedLedger=null;tab=k;void render()}};
 function openGlobal(k,sub){selectedLedger=null;delete reaState.portfolioReturn;delete reaState.portfolioSelection;if(k==='reservations')reaState.staffDetailId=null;if(k==='portfolio')reaState.portfolioView=sub??'gantt';tab=k;void render()}
 function backToPortfolio(){
  const prior=reaState.portfolioReturn;
  if(!prior){openGlobal('portfolio','gantt');return}
  delete reaState.portfolioReturn;
  selectedLedger=null;reaState.portfolioView=prior.view;reaState.portfolioSelection=prior;
  tab='portfolio';void render(prior)
 }
 function openArea(area){
  // The Projects rail starts a fresh search. Explicit Back restores the filtered view.
  if(area.id==='projects'){
   reaState.timelineQuery='';
   if(!reaTabs.includes(tab)&&reaState.portfolioReturn?.view==='gantt'){backToPortfolio();return}
  }
  openGlobal(...area.views[0])
 }
 function drawAreas(){
  if(!monograph)return;const canManage=projects.some(p=>p.role==='manager'&&!p.archived_at),areas=managementAreas({canManage,finance:enableManagement,workforce:enableWorkforce,masterAdmin,intake:enableIntake}),current=areaForView(tab),global=reaTabs.includes(tab);primary.replaceChildren();operations.replaceChildren();
  for(const area of areas){const b=button(shellText[area.id],()=>openArea(area));b.prepend(areaIcon(area.id));b.dataset.monoArea=area.id;b.setAttribute('aria-pressed',String(area.id===current));primary.append(b)}
  const a=areas.find(x=>x.id===current);const title=sidebar.querySelector('.execution-side-head h2');if(title)title.textContent=global?shellText[current]:project?.name??shellText.projects;if(!a)return;
  if(!global){const back=button(shellText.backProjects,backToPortfolio);back.dataset.reaView='portfolio';operations.append(back);return}
  for(const [k,sub] of a.views){const b=button(shellText[viewLabel(k,sub)],()=>openGlobal(k,sub));if(k!=='portfolio'||sub==='gantt')b.dataset.reaView=k;if(sub)b.dataset.portfolioView=sub;b.setAttribute('aria-pressed',String(k===tab&&(k!=='portfolio'||(reaState.portfolioView??'gantt')===sub)));operations.append(b)}
 }
 function areaIcon(key){
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  const shapes={home:'M3 11 12 3l9 8v10h-6v-6H9v6H3z',projects:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',staff:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M22 21v-2a4 4 0 0 0-3-4',time:'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2',money:'M5 3h14v18H5z M8 7h8 M8 11h8 M8 15h4',analytics:'M3 3v18h18 M7 17v-6 M12 17V6 M17 17v-9',contacts:'M5 3h15v18H5z M2 8h3 M2 16h3 M12 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M8 18v-2a4 4 0 0 1 8 0v2'};
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',width:'21',height:'21',fill:'none',stroke:'currentColor','stroke-width':'1.6','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
  p.setAttribute('d',shapes[key]??shapes.projects);svg.append(p);return svg
 }
 const navButtons={},secondary=el('details'),secondaryItems=el('div');secondary.className='execution-more-menu';secondary.append(el('summary',t.moreTools),secondaryItems);secondaryItems.className='execution-more-items';
 for(const k of tabs){const secondaryTab=guidedWorkspace&&['reference','packets','weekly','workforce','sources','meetingLinks','financeDrafts'].includes(k),b=button(monograph&&k==='management'?mText.budgetTitle:k==='profit'?mText.profitTitle:k==='financials'?mText.financialsTitle:k==='management'||k==='parties'?mText[k]:k==='work'?reaText.milestonesTasks:k==='profile'&&guidedWorkspace?reaText.details:k==='dashboard'&&guidedWorkspace?t.overview:t[k],()=>{switchTab(k);if(secondaryTab)secondary.open=false});navButtons[k]=b;(secondaryTab?secondaryItems:nav).append(b)}if(monograph){const label=el('div',shellText.projectTracking);label.className='mono-nav-group';nav.insertBefore(label,navButtons.plan)}if(guidedWorkspace)nav.append(secondary)

 function chooseProject(id,destination='dashboard'){
  const fromPortfolio=monograph&&tab==='portfolio'&&reaState.portfolioReturn;
  if(fromPortfolio){fromPortfolio.rootTop=root.scrollTop;fromPortfolio.mainTop=main.scrollTop}
  selectedLedger=null;workforceScope='own';project=projects.find(x=>x.id===id)??null;
  if(project)chooser.value=project.id;if(guidedWorkspace)tab=destination;drawProjects();
  const rendering=render();
  if(fromPortfolio)operations.querySelector('[data-rea-view="portfolio"]')?.focus();
  return rendering
 }
 async function useTemplate(id,key){const pending=chooseProject(id,'dashboard'),g=generation;await pending;if(disposed||g!==generation||project?.id!==id||tab!=='dashboard'||!manager())return;try{const setup=await api('GET',path(project,'setup?locale='+encodeURIComponent(locale)));if(!disposed&&g===generation&&project?.id===id&&setup.can_apply&&setup.templates.some(x=>x.key===key))setupEditor(setup,key);else if(!disposed&&g===generation)notice.textContent=t.unavailable}catch{if(!disposed&&g===generation)notice.textContent=t.unavailable}}
 const titleCode=el('span');titleCode.className='mono-header-code';titleCode.hidden=true;if(monograph)top.insertBefore(titleCode,heading);
 function drawProjects(){
  if(!guidedWorkspace)return;list.replaceChildren();const globalList=monograph?reaTabs.includes(tab):['portfolio','timesheet','review'].includes(tab);search.hidden=scope.hidden=list.hidden=globalList;if(add)add.hidden=monograph?tab!=='portfolio'||!['gantt',undefined].includes(reaState.portfolioView):tab==='timesheet'||tab==='review';if(globalList){const staffDetail=monograph&&tab==='reservations'&&project&&project.role==='manager'&&!project.archived_at&&reaState.staffDetailId===project.id;titleCode.hidden=!staffDetail;if(staffDetail)titleCode.textContent=project.code;heading.textContent=staffDetail?project.name:monograph&&tab==='reservations'?reaText.reservations:monograph?shellText[viewLabel(tab,reaState.portfolioView)]:reaText[tab];return}if(monograph){titleCode.hidden=!project;titleCode.textContent=project?.code??''}const q=search.value.trim().toLocaleLowerCase(),matches=projects.filter(x=>(scope.value==='all'||(scope.value==='active'?!x.archived_at:!!x.archived_at))&&(!q||(x.code+' '+x.name).toLocaleLowerCase().includes(q)));
  for(const p of matches){const b=button('',()=>chooseProject(p.id));b.className='execution-project-row';b.dataset.projectId=p.id;b.setAttribute('aria-label',p.code+' · '+p.name);b.setAttribute('aria-pressed',String(p.id===project?.id&&(!reaTabs.includes(tab)||tab==='reservations')));b.append(el('strong',p.name),el('small',p.code+' · '+(p.archived_at?t.archiveOnly:p.role==='manager'?t.projectManager:t.projectMember)));list.append(b)}
  if(!matches.length)list.append(el('p',projects.length?t.empty:t.noProjects));if(monograph){search.hidden=scope.hidden=list.hidden=true}
  heading.textContent=reaTabs.includes(tab)?reaText[tab]:project?.name??t.title;
 }
 function closeDialog(){if(dialog){dialog.close();dialog.remove();dialog=null}}
 const createText=({en:{title:'New project',step1:'Step 1 of 2',step2:'Step 2 of 2',choose:'Choose how to create your project',manual:'Manually create project',manualHelp:'Enter project details and configure the phases.',template:'Use a template',templateHelp:'Select an existing setup template.',contract:'Review a contract',contractHelp:'Preview a PDF or pasted text and choose which fields to apply.',name:'Project name',code:'Project code',color:'Project color',category:'Project category',client:'Client',contact:'Client contact',start:'Start date',billable:'Billable',yes:'Billable',no:'Non-billable',none:'Unspecified',members:'Project members',search:'Search employees',templateLabel:'Project template',next:'Next',back:'Back',create:'Create',cancel:'Cancel',finance:'Fees and contract import require a separate project finance grant after registration.',discard:'Discard the unsaved project registration?',failure:'Unable to create project. Review required fields, duplicate code and permission.',admin:'Manage registration requests',loading:'Loading registration options'},
 ko:{title:'신규 프로젝트',step1:'1 / 2 단계',step2:'2 / 2 단계',choose:'프로젝트 생성 방식 선택',manual:'수동 생성',manualHelp:'프로젝트 정보를 입력하고 수행 단계를 구성합니다.',template:'템플릿 사용',templateHelp:'기존 설정 템플릿을 선택합니다.',contract:'계약서 검토',contractHelp:'PDF나 붙여넣은 계약서에서 반영할 항목을 검토합니다.',name:'프로젝트명',code:'프로젝트 번호',color:'프로젝트 색상',category:'프로젝트 분류',client:'발주처',contact:'발주처 담당자',start:'착수일',billable:'청구 가능 여부',yes:'청구 가능',no:'비청구',none:'미지정',members:'프로젝트 구성원',search:'직원 검색',templateLabel:'프로젝트 템플릿',next:'다음',back:'이전',create:'생성',cancel:'취소',finance:'용역비와 계약서 가져오기에는 별도의 재무 권한이 필요합니다.',discard:'저장하지 않은 등록 정보를 취소하시겠습니까?',failure:'등록하지 못했습니다. 필수 항목, 중복 코드 및 권한을 확인하세요.',admin:'등록 요청 관리',loading:'등록 정보 조회 중'},
 vi:{title:'Dự án mới',step1:'Bước 1 / 2',step2:'Bước 2 / 2',choose:'Chọn cách tạo dự án',manual:'Tạo thủ công',manualHelp:'Nhập thông tin và thiết lập giai đoạn.',template:'Dùng mẫu',templateHelp:'Chọn mẫu thiết lập.',contract:'Xem xét hợp đồng',contractHelp:'Xem trước PDF hoặc văn bản và chọn các trường cần áp dụng.',name:'Tên dự án',code:'Mã dự án',color:'Màu dự án',category:'Phân loại dự án',client:'Khách hàng',contact:'Liên hệ khách hàng',start:'Ngày bắt đầu',billable:'Có thể tính phí',yes:'Có',no:'Không',none:'Chưa xác định',members:'Thành viên dự án',search:'Tìm nhân viên',templateLabel:'Mẫu dự án',next:'Tiếp theo',back:'Quay lại',create:'Tạo',cancel:'Hủy',finance:'Cần quyền tài chính riêng để nhập phí và hợp đồng.',discard:'Hủy thông tin đăng ký chưa lưu?',failure:'Không tạo được dự án. Kiểm tra trường bắt buộc, mã trùng và quyền.',admin:'Quản lý yêu cầu đăng ký',loading:'Đang tải lựa chọn'}})[locale]??null;
 const registrationLabels=({
  en:{duplicate:'This project code is already in use.',apply:'Extract the contract, select the fields and apply them after review, or choose manual entry.',saved:'Project saved. Retry opening settings.',retry:'Open settings',pending:'Save status unknown. Retry with the same details to recover the project.'},
  ko:{duplicate:'이미 사용 중인 프로젝트 번호입니다.',apply:'계약서에서 정보를 추출하고 검토한 항목을 선택해 적용하거나 수동 생성을 선택하세요.',saved:'등록되었습니다. 초기 설정을 다시 열어 주세요.',retry:'설정 열기',pending:'저장 결과를 확인하지 못했습니다. 같은 내용으로 다시 시도하면 등록 결과를 확인합니다.'},
  vi:{duplicate:'Mã dự án đã tồn tại.',apply:'Trích xuất, chọn và áp dụng các mục đã xem hoặc chọn tạo thủ công.',saved:'Đã lưu dự án. Hãy mở lại thiết lập.',retry:'Mở thiết lập',pending:'Chưa xác nhận được kết quả. Thử lại với cùng thông tin để lấy dự án.'}
 })[locale];
 let openingIntake=false;
 async function newProject(){
  if(!enableIntake||!masterAdmin||!createText){onAddProject?.();return}if(openingIntake||dialog)return;openingIntake=true;const trigger=document.activeElement,g=generation,l=createText;notice.textContent=l.loading;try{
   const [options,registry]=await Promise.all([api('GET','/api/admin/projects/intake?locale='+encodeURIComponent(locale)),api('GET','/api/admin/projects')]);if(disposed||g!==generation)return;notice.textContent='';
   if(registry.scope!=='organization'){onAddProject?.();return}
   const d=el('dialog'),f=el('form'),head=el('header'),body=el('div'),foot=el('footer'),status=el('p'),stepLabel=el('small');d.className='mono-intake-dialog';d.setAttribute('aria-label',l.title);head.append(el('h2',l.title),stepLabel);body.className='mono-intake-body';foot.className='mono-intake-footer';status.setAttribute('role','alert');
   let step=1,method='manual',busy=false,dirty=false,op=crypto.randomUUID(),lastPayload='',fields=null;
   const draft={name:'',code:'',color:'',project_type:'',client_id:'',contact_id:'',start_date:'',billable:'',preferred_template:'',members:new Set()};
   const restoreFocus=()=>{if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};
   const cancel=button(l.cancel,()=>{if(!busy&&(!dirty||window.confirm(l.discard))){closeDialog();restoreFocus()}}),back=button(l.back,()=>{capture();step=1;draw()}),submit=el('button',l.next);submit.type='submit';submit.className='mono-new-project';
   const dismiss=button('×',()=>cancel.click());
   dismiss.className='mono-intake-dismiss';
   dismiss.setAttribute('aria-label',({en:'Close',ko:'닫기',vi:'Đóng'})[locale]);
   head.append(dismiss);
   // Keep the original DOM and FileList only in this dialog. Never persist contract text locally.
   let contractPanel=null,reviewed=false,summary=null;
   function summarize(){
    if(!fields||!summary)return;
    const entries=Object.values(fields).filter(x=>x.value.trim()).map(x=>[x.getAttribute('aria-label'),x.selectedOptions?.[0]?.textContent??x.value.trim()]);
    if(draft.members.size)entries.push([l.members,registry.accounts.filter(a=>draft.members.has(a.id)).map(a=>a.name).join(', ')]);
    summary.replaceChildren(...entries.flatMap(([k,v])=>[el('dt',k),el('dd',v)]));
   }
   body.addEventListener('input',summarize);
   body.addEventListener('change',summarize);
   const admin=el('a',l.admin);admin.href='/admin?page=taskprojects';admin.target='_blank';admin.rel='noopener noreferrer';foot.append(status,admin,cancel,back,submit);f.append(head,body,foot);d.append(f);dialog=d;root.append(d);
   function capture(){if(!fields)return;for(const [k,node] of Object.entries(fields))draft[k]=node.value}
   function draw(){fields=null;body.replaceChildren();d.dataset.step=String(step);stepLabel.textContent=step===1?l.step1:l.step2;back.hidden=step===1;submit.textContent=step===1?l.next:l.create;status.textContent='';
    if(step===1){body.append(el('h3',l.choose));for(const [v,title,help] of [['contract_review',l.contract,l.contractHelp],['template',l.template,l.templateHelp],['manual',l.manual,l.manualHelp]]){const card=el('label'),i=input('radio');i.name='creation_method';i.value=v;i.checked=method===v;i.addEventListener('change',()=>{method=v;dirty=true});const text=el('span');text.append(el('strong',title),el('small',help));card.className='mono-create-choice';card.append(i,text);body.append(card)}return}
    const grid=el('div');grid.className='mono-intake-grid';body.append(grid);fields={};
    const set=(k,label,node,required=false)=>fields[k]=field(grid,label,node,required),opts=(k,label,rows,required=false)=>{const node=select(rows);node.value=draft[k];if(node.selectedIndex<0)node.selectedIndex=0;return set(k,label,node,required)},none=['',l.none];
    if(method==='template'){
     const picker=opts('preferred_template',l.templateLabel,[none,...options.templates.map(x=>[x.key,x.name])],true);
     const preview=el('p');preview.className='mono-phase-preview';preview.setAttribute('aria-live','polite');
     const show=()=>{preview.textContent=options.templates.find(t=>t.key===picker.value)?.phaseNames?.join(' → ')||''};
     picker.addEventListener('change',show);show();grid.append(preview);
    }
    set('name',l.name,input('text',draft.name,150),true).parentElement.classList.add('mono-project-name');set('code',l.code,input('text',draft.code,80),true);
    opts('color',l.color,[none,...['#2563EB','#16A34A','#7C3AED','#EA580C','#64748B'].map(c=>[c,c])]);set('project_type',l.category,input('text',draft.project_type,100));
    const client=opts('client_id',l.client,[none,...options.clients.map(x=>[x.id,x.code+' / '+x.name])]),contact=opts('contact_id',l.contact,[none]);
    function contacts(){const old=contact.value||draft.contact_id;contact.replaceChildren(option('',l.none),...options.contacts.filter(x=>x.party_id===client.value).map(x=>option(x.id,x.name)));contact.value=[...contact.options].some(x=>x.value===old)?old:'';contact.disabled=!client.value}
    client.onchange=contacts;contacts();const date=set('start_date',l.start,input('date',draft.start_date));date.min='1900-01-01';date.max='9999-12-31';opts('billable',l.billable,[none,['true',l.yes],['false',l.no]]);
    if(method==='contract_review' && contractPanel)body.prepend(contractPanel);
    if(method==='contract_review' && !contractPanel){
     const cl=({en:{title:'Extract registration fields from contract',file:'Contract PDF (up to 2 MB)',text:'Or paste labelled contract text',name:'Source name',preview:'Extract fields',apply:'Apply reviewed fields',note:'Only explicitly labelled name, code and ISO start date. No automatic fees or project creation. Review all values before registering.',none:'No unambiguous labelled fields found.',ambiguous:'Conflicting fields:',failure:'Extraction failed. Check text or PDF; OCR is not supported.'},ko:{title:'계약서에서 등록 정보 추출',file:'계약서 PDF (2MB 이하)',text:'또는 라벨이 있는 계약서 텍스트',name:'원본 문서명',preview:'등록 정보 추출',apply:'검토한 정보 적용',note:'명시된 사업명·코드·ISO 착수일만 추출합니다. 용역비와 프로젝트는 자동 확정하지 않습니다.',none:'확실한 등록 정보를 찾지 못했습니다.',ambiguous:'충돌하는 항목:',failure:'추출 실패. PDF 또는 텍스트를 확인하세요. OCR은 지원하지 않습니다.'},vi:{title:'Trích xuất thông tin đăng ký từ hợp đồng',file:'PDF hợp đồng (tối đa 2 MB)',text:'Hoặc dán văn bản có nhãn',name:'Tên tài liệu',preview:'Trích xuất',apply:'Áp dụng dữ liệu đã xem',note:'Chỉ tên, mã và ngày ISO được ghi rõ. Không tự tạo dự án hay phí.',none:'Không tìm thấy dữ liệu rõ ràng.',ambiguous:'Trường xung đột:',failure:'Trích xuất thất bại. Không hỗ trợ OCR.'}})[locale]??{title:'Extract registration fields from contract',file:'Contract PDF (up to 2 MB)',text:'Or paste labelled contract text',name:'Source name',preview:'Extract fields',apply:'Apply reviewed fields',note:'Only explicitly labelled fields; review before creation.',none:'No unambiguous fields.',ambiguous:'Conflicting fields:',failure:'Extraction failed.'};
     const extract=el('details');extract.className='mono-intake-contract-preview';extract.open=true;extract.append(el('summary',cl.title),el('p',cl.note));
     const file=field(extract,cl.file,input('file'));file.accept='application/pdf,.pdf';
     const source=field(extract,cl.name,input('text','',240)),text=field(extract,cl.text,el('textarea'));text.rows=3;text.maxLength=26000;file.onchange=()=>{if(file.files[0])source.value=file.files[0].name;invalidate()};
     const review=el('div'),err=el('p');err.setAttribute('role','status');
     let applied=new Map();
     function invalidate(){
      for(const [key,value] of applied)if(fields[key]?.value===value)fields[key].value='';
      applied.clear();reviewed=false;review.replaceChildren();err.textContent='';status.textContent='';summarize()
     }
     const preview=button(cl.preview,async()=>{
      if(busy||preview.disabled||dialog!==d)return;invalidate();preview.disabled=true;submit.disabled=true;back.disabled=true;file.disabled=source.disabled=text.disabled=true;err.textContent=l.loading;
      try{
       let raw;const pdf=file.files[0];
       if(pdf){if(pdf.size>2*1024*1024)throw Error(cl.failure);const bytes=new Uint8Array(await pdf.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));raw={format:'pdf',name:source.value||pdf.name,base64:btoa(binary)}}
       else raw={format:'text',name:source.value,text:text.value};
       const r=await api('POST','/api/admin/projects/intake/preview',raw);
       if(dialog!==d||!d.open||step!==2||!extract.isConnected)return;
       err.textContent=r.candidates.length?'':cl.none;review.append(el('p',r.source_name+' / SHA-256 '+r.source_sha256));if(r.ambiguous.length)review.append(el('p',cl.ambiguous+' '+r.ambiguous.join(', ')));
       const choices=[];for(const c of r.candidates){if(!['name','code','start_date'].includes(c.field))continue;const label=el('label'),check=input('checkbox');check.checked=false;label.append(check,el('span',c.evidence+' (L'+c.source_line+')'));review.append(label);choices.push({check,c})}
       const apply=button(cl.apply,()=>{if(dialog!==d||!extract.isConnected||busy)return;
        for(const [key,value] of applied)if(fields[key]?.value===value)fields[key].value='';
        applied.clear();
        for(const {check,c} of choices)if(check.checked&&fields[c.field]){fields[c.field].value=c.value;applied.set(c.field,c.value)}
        reviewed=applied.size>0;dirty=true;capture();summarize();status.textContent=''
       });
       apply.disabled=true;
       for(const {check} of choices)check.onchange=()=>{reviewed=false;apply.disabled=!choices.some(x=>x.check.checked)};
       review.append(apply)
      }catch{if(d.open&&extract.isConnected)err.textContent=cl.failure}finally{if(d.open&&extract.isConnected){preview.disabled=false;submit.disabled=false;back.disabled=false;file.disabled=source.disabled=text.disabled=false}}
     });
     for(const control of [source,text])control.addEventListener('input',invalidate);
     extract.append(preview,err,review);contractPanel=extract;body.prepend(extract)
    }
    const members=el('section'),q=input('search','',150),list=el('div');members.className='mono-intake-members';members.append(el('h3',l.members),q,list);q.placeholder=l.search;q.setAttribute('aria-label',l.search);list.className='mono-member-list';body.append(members,el('p',l.finance));
    function drawMembers(){const term=q.value.trim().toLocaleLowerCase();list.replaceChildren();for(const a of registry.accounts.filter(a=>a.enabled&&a.id!==actorId&&(!term||a.name.toLocaleLowerCase().includes(term)))){const label=el('label'),i=input('checkbox');i.checked=draft.members.has(a.id);i.onchange=()=>{i.checked?draft.members.add(a.id):draft.members.delete(a.id);dirty=true};label.append(i,el('span',a.name));list.append(label)}}
    q.oninput=drawMembers;drawMembers();
    summary=el('dl');summary.className='execution-profile';summary.style.overflowWrap='anywhere';
    body.append(el('h3',t.reviewSetup),summary);summarize()
   }
   f.addEventListener('input',()=>{dirty=true});d.addEventListener('cancel',e=>{e.preventDefault();cancel.click()});
   f.onsubmit=async e=>{e.preventDefault();if(busy||submit.disabled||disposed||generation!==g||dialog!==d)return;if(step===1){step=2;draw();return}capture();const payload={code:draft.code.trim(),name:draft.name.trim(),members:[...draft.members].sort(),creation_method:method,preferred_template:method==='template'?draft.preferred_template:null,project_type:draft.project_type.trim()||null,color:draft.color||null,start_date:draft.start_date||null,billable:draft.billable===''?null:draft.billable==='true',client_id:draft.client_id||null,contact_id:draft.contact_id||null};
    if(!payload.name||!payload.code){status.textContent=l.failure;return}
    if(method==='contract_review'&&!reviewed){status.textContent=registrationLabels.apply;return}
    if(registry.projects?.some(x=>x.code===payload.code)){status.textContent=registrationLabels.duplicate;fields.code.focus();return}
    body.inert=true;const encoded=JSON.stringify(payload);if(encoded!==lastPayload){op=crypto.randomUUID();lastPayload=encoded}payload.operation_id=op;busy=true;submit.disabled=cancel.disabled=back.disabled=true;status.textContent=l.loading;
    try{const r=await api('POST','/api/admin/projects/intake',payload);if(!r?.project_id)throw Error(l.failure);if(!disposed&&g===generation&&dialog===d){dirty=false;closeDialog();requestedProject={id:r.project_id,start:method,registered:true,preferred:payload.preferred_template};await loadProjects()}}
    catch(error){if(!disposed&&dialog===d)status.textContent=error.status===409?registrationLabels.duplicate:error.status&&error.status<500?l.failure:registrationLabels.pending}finally{body.inert=false;busy=false;submit.disabled=cancel.disabled=back.disabled=false}
   };draw();d.showModal()
  }catch{if(!disposed&&g===generation)notice.textContent=l.failure}finally{openingIntake=false}
 }
 function masterUI(g,request=api){return createMasterUI({locale,api:request,localDate,isValid:()=>!disposed&&g===generation,refresh:()=>void render(),openDialog:d=>{closeDialog();dialog=d;root.append(d);d.showModal()},closeDialog,section,table,openProject:chooseProject,addPhase:()=>{if(manager())addPhase()},editPhase:ph=>{if(manager())editPhase({...ph,revision:Number(ph.phase_revision)})}})}
 const writable=()=>project&&!project.archived_at,manager=()=>writable()&&project.role==='manager';
 function field(form,label,node,required=false){const l=el('label');node.setAttribute('aria-label',label);node.required=required;l.append(el('span',label),node);form.append(l);return node}
 function formDialog(title,build,submit){
  const trigger=document.activeElement;
  const restoreFocus=()=>{if(trigger&&trigger.isConnected&&typeof trigger.focus==='function')trigger.focus({preventScroll:true})};
  const dismiss=()=>{closeDialog();restoreFocus()};
  closeDialog();const d=el('dialog'),form=el('form'),status=el('p');status.setAttribute('role','alert');dialog=d;form.append(el('h3',title));
  const fields=build(form),save=el('button',t.save);save.type='submit';const actions=el('div');actions.className='execution-actions';actions.append(button(t.cancel,dismiss),save);form.append(status,actions);d.append(form);root.append(d);d.showModal();
  const p=project,g=generation;let operation=crypto.randomUUID();form.addEventListener('input',()=>{if(!save.disabled)operation=crypto.randomUUID()});form.addEventListener('submit',async e=>{
   // A cancelled finance save may finish while a replacement editor is open.
   const current=()=>!disposed&&g===generation&&project?.id===p.id&&(!financeTabs.includes(tab)||dialog===d&&d.open);
   e.preventDefault();if(save.disabled||!current())return;save.disabled=true;status.textContent=t.loading;
   try{await submit(fields,p,operation);if(current()){closeDialog();await render()}}
   catch(e){if(dialog===d){status.textContent=t.unavailable;save.disabled=false}}
  });d.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
 }
 function table(container,headers,rows){const wrap=el('div');wrap.className='execution-table-wrap';const tb=el('table'),head=el('thead'),tr=el('tr');tb.setAttribute('role','table');head.setAttribute('role','rowgroup');tr.setAttribute('role','row');for(const h of headers){const th=el('th',h);th.scope='col';th.setAttribute('role','columnheader');tr.append(th)}head.append(tr);tb.append(head);const body=el('tbody');body.setAttribute('role','rowgroup');for(const row of rows){const tr=el('tr');tr.setAttribute('role','row');for(const [index,value] of row.entries()){const td=el('td');td.setAttribute('role','cell');td.dataset.label=headers[index];const content=el('div');content.className='execution-cell';if(value instanceof Node)content.append(value);else content.textContent=value==null?'—':String(value);td.append(content);tr.append(td)}body.append(tr)}tb.append(body);wrap.append(tb);container.append(wrap)}
 function section(parent,title){const box=el('section');const header=el('div');header.className='execution-section-header';header.append(el('h3',title));box.append(header);parent.append(box);return {box,header}}
 async function listSection(parent,title,suffix,headers,row,decorate=null){
  const {box,header}=section(parent,title);const content=el('div'),foot=el('div');box.append(content,foot);const p=project,g=generation;let records=[],cursor=null,busy=false;
  const valid=()=>!disposed&&g===generation&&project.id===p.id;
  async function load(first){
   if(busy)return;busy=true;foot.textContent=t.loading;
   try{
    const url=path(p,suffix)+(suffix.includes('?')?'&':'?')+'limit=20'+(!first&&cursor?'&after='+encodeURIComponent(cursor):'');
    const response=await api('GET',url);if(!valid())return;
    records=first?response.items:[...records,...response.items];cursor=response.next_cursor;content.replaceChildren();
    if(records.length)table(content,headers,records.map(row));else content.append(el('p',t.empty));
    foot.replaceChildren();if(cursor){foot.append(el('small',t.partial),button(t.more,()=>void load(false)))}
   }catch(e){if(valid()){content.replaceChildren(el('p',t.unavailable));foot.replaceChildren()}}
   finally{busy=false}
  }
  if(decorate)decorate(header);await load(true);return records
 }
 const stateOptions=()=>['planned','active','on_hold','complete'].map(k=>[k,t[k]]);
 function selected(items,value){const x=select(items);x.value=value;return x}
 function area(value,max){const x=el('textarea');x.value=value??'';x.maxLength=max;x.rows=3;return x}
 async function allOptions(suffix,request=api){
  const p=project,g=generation,items=[];let cursor=null;
  do{const r=await request('GET',path(p,suffix)+(suffix.includes('?')?'&':'?')+'limit=50'+(cursor?'&after='+encodeURIComponent(cursor):''));if(disposed||g!==generation||project?.id!==p.id)return null;items.push(...r.items);cursor=r.next_cursor;if(items.length>200||cursor&&items.length>=200)throw Error('Selection bound')}while(cursor);
  return items
 }
 function profileEdit(x){const v=x.profile;formDialog(t.editProfile,f=>({type:field(f,t.projectType,input('text',v?.project_type??'',100)),location:field(f,t.location,input('text',v?.location_label??'',200)),scope:field(f,t.scope,area(v?.service_scope,2000)),note:field(f,t.note,area(v?.note,1000)),reason:field(f,t.reason,input('text','',500),true)}),(a,p,key)=>api('PATCH',path(p,'profile'),{expected_revision:v?.revision??0,project_type:a.type.value.trim()||null,location_label:a.location.value.trim()||null,service_scope:a.scope.value.trim()||null,note:a.note.value.trim()||null,reason:a.reason.value},{idempotencyKey:key}))}
 const intakeText=({en:{title:'Project registration details',edit:'Edit registration details',color:'Project color',start:'Start date',billable:'Billable',yes:'Billable',no:'Non-billable',unknown:'Unspecified',method:'Creation method',manual:'Manual',template:'Template',contract_review:'Contract review',existing:'Existing project',note:'Contract import and fee entry require explicit project finance access.'},ko:{title:'프로젝트 등록 정보',edit:'등록 정보 수정',color:'프로젝트 색상',start:'착수일',billable:'청구 가능 여부',yes:'청구 가능',no:'비청구',unknown:'미지정',method:'생성 방법',manual:'수동',template:'템플릿',contract_review:'계약서 검토',existing:'기존 프로젝트',note:'계약서 가져오기와 용역비 입력에는 별도의 재무 권한이 필요합니다.'},vi:{title:'Thông tin đăng ký dự án',edit:'Sửa thông tin đăng ký',color:'Màu dự án',start:'Ngày bắt đầu',billable:'Có thể tính phí',yes:'Có tính phí',no:'Không tính phí',unknown:'Chưa xác định',method:'Cách tạo',manual:'Thủ công',template:'Mẫu',contract_review:'Xem hợp đồng',existing:'Dự án hiện có',note:'Nhập hợp đồng và phí cần quyền tài chính riêng.'}})[locale]??{title:'Project registration details',edit:'Edit registration details',color:'Project color',start:'Start date',billable:'Billable',yes:'Billable',no:'Non-billable',unknown:'Unspecified',method:'Creation method',manual:'Manual',template:'Template',contract_review:'Contract review',existing:'Existing project',note:'Contract import and fee entry require explicit project finance access.'};
 async function intakeDetails(p,g){
  const x=await api('GET',path(p,'intake'));if(disposed||g!==generation)return;const v=x.intake,l=intakeText,s=section(panel,l.title),values=el('dl');values.className='execution-profile';
  for(const [key,value] of [[l.color,v?.color],[l.start,v?.start_date],[l.billable,v?.billable==null?l.unknown:v.billable?l.yes:l.no],[l.method,l[v?.creation_method]??l.unknown]])values.append(el('dt',key),el('dd',value??l.unknown));s.box.append(values,el('p',l.note));
  if(x.can_write&&manager())s.header.append(button(l.edit,()=>formDialog(l.edit,f=>({color:field(f,l.color,input('text',v?.color??'',7)),start:field(f,l.start,input('date',v?.start_date??'')),billable:field(f,l.billable,select([['',l.unknown],['true',l.yes],['false',l.no]],v?.billable==null?'':String(v.billable))),reason:field(f,t.reason,input('text','',500),true)}),(a,p,key)=>api('PATCH',path(p,'intake'),{expected_revision:v?.revision??0,color:a.color.value.trim()||null,start_date:a.start.value||null,billable:a.billable.value===''?null:a.billable.value==='true',reason:a.reason.value},{idempotencyKey:key}))))
 }
 async function profile(){
  const p=project,g=generation,x=await api('GET',path(p,'profile'));if(disposed||g!==generation)return;
  const {box,header}=section(panel,t.profile);if(manager())header.append(button(t.editProfile,()=>profileEdit(x)));
  const pl=({en:{basic:'Basic information',summary:'Project scope & notes',status:'Status'},ko:{basic:'기본 계약 및 개요',summary:'수행 범위 및 메모',status:'상태'},vi:{basic:'Thông tin cơ bản',summary:'Phạm vi và ghi chú',status:'Trạng thái'}})[locale]??{basic:'Basic information',summary:'Project scope & notes',status:'Status'};
  const grid=el('div');grid.className='st-profile-grid';
  const left=el('div'),right=el('div');left.className='st-profile-card';right.className='st-profile-card';
  left.append(el('h4',pl.basic));right.append(el('h4',pl.summary));
  const basicDl=el('dl');basicDl.className='execution-profile';
  for(const [key,value] of [[t.code,x.code],[t.name,x.name],[t.projectType,x.profile?.project_type],[t.location,x.profile?.location_label],[pl.status,p.archived_at?badge(t.archived,'planned'):badge(t.active,'progress')],[t.version,x.profile?.revision]]){
   basicDl.append(el('dt',key));const dd=el('dd');if(value instanceof Node)dd.append(value);else dd.textContent=value??'—';basicDl.append(dd);
  }
  const summaryDl=el('dl');summaryDl.className='execution-profile';
  for(const [key,value] of [[t.scope,x.profile?.service_scope],[t.note,x.profile?.note]])summaryDl.append(el('dt',key),el('dd',value??'—'));
  left.append(basicDl);right.append(summaryDl);grid.append(left,right);box.append(grid);
  if(enableIntake)await intakeDetails(p,g)
 }
 function setupEditor(state,preferredTemplate=null){
  if(!manager()||!state?.can_apply)return;closeDialog();const profile=state.profile,p=project,g=generation,d=el('dialog'),form=el('form'),head=el('div'),progress=el('div'),body=el('div'),foot=el('div'),status=el('p');
  dialog=d;d.className='execution-setup-dialog';d.setAttribute('aria-label',t.initialSetup);form.className='execution-setup-wizard';head.className='execution-wizard-head';head.append(el('h3',t.initialSetup),button(t.cancel,()=>{if(!busy)closeDialog()}));progress.className='execution-wizard-progress';body.className='execution-wizard-body';foot.className='execution-wizard-foot';status.setAttribute('role','alert');status.className='execution-wizard-error';
  const steps=[el('section'),el('section'),el('section')];steps.forEach((x,i)=>{x.setAttribute('aria-label',[t.profileFields,t.planFields,t.confirmFields][i]);body.append(x)});
  const marks=[t.profileFields,t.planFields,t.confirmFields].map(label=>{const e=el('span',label);progress.append(e);return e});
  const back=button(t.back,()=>setStep(step-1)),next=button(t.next,()=>{if(validateStep(step))setStep(step+1)}),save=el('button',t.setupSave);save.type='submit';save.className='execution-wizard-primary';next.className='execution-wizard-primary';
  foot.append(status,back,next,save);form.append(head,progress,body,foot);d.append(form);root.append(d);
  let step=0,busy=false,op=crypto.randomUUID();const rows=[];
  const base=steps[0];base.append(el('p',t.basicInfoHelp),el('p',t.templateNote));const tpl=field(base,t.setupTemplate,select(state.templates.map(x=>[x.key,x.name])),true);
  const prior=state.templates.find(x=>x.name===profile?.project_type);if(preferredTemplate&&state.templates.some(x=>x.key===preferredTemplate))tpl.value=preferredTemplate;else if(prior)tpl.value=prior.key;
  const location=field(base,t.location,input('text',profile?.location_label??'',200)),scopeField=field(base,t.scope,area(profile?.service_scope,2000)),note=field(base,t.note,area(profile?.note,1000));
  const holder=el('div'),summary=el('p'),review=el('div');holder.className='execution-setup-rows';summary.className='execution-setup-summary';steps[1].append(el('p',t.setupHelp),holder,summary);steps[2].append(el('h3',t.reviewSetup),el('p',t.templateNote),review);
  const check=(label,checked)=>{const l=el('label'),x=input('checkbox');x.checked=checked;x.setAttribute('aria-label',label);l.className='execution-inline-check';l.append(x,el('span',label));return {l,x}};
  const qa=check(t.qaDraft,false);steps[2].append(qa.l);
  function counts(){const included=rows.filter(x=>x.use.checked);summary.textContent=t.selectedPhases+': '+included.length+' · '+t.selectedDocs+': '+included.reduce((n,x)=>n+x.docs.filter(d=>d.use.checked).length,0);return included}
  function draw(){
   rows.splice(0);holder.replaceChildren();const model=state.templates.find(x=>x.key===tpl.value);
   for(const [idx,p] of model.phases.entries()){
    const group=el('fieldset'),legend=el('legend'),enabled=check(t.include+' · '+p.name,true);legend.append(enabled.l);group.append(legend);
    const details=el('details'),disclosure=el('summary',t.phaseDetails+' · '+p.deliverables.length+' '+t.deliverables);details.append(disclosure);details.open=idx===0;group.append(details);
    const label=field(details,t.name+' '+(idx+1),input('text',p.name,200),true),dates=el('div');dates.className='execution-setup-dates';details.append(dates);
    const start=field(dates,t.start+' '+(idx+1),input('date')),finish=field(dates,t.finish+' '+(idx+1),input('date')),make=check(t.planItems,true);details.append(make.l);
    const docs=el('div');docs.className='execution-setup-docs';const items=[];details.append(el('h4',t.deliverables),docs);
    for(const x of p.deliverables){const row=el('div'),selected=check(x.code+' · '+x.discipline_label,true),title=input('text',x.title,240);title.required=true;title.setAttribute('aria-label',x.code+' '+t.name);row.className='execution-setup-doc';row.append(selected.l,title);docs.append(row);items.push({key:x.key,use:selected.x,title});selected.x.onchange=()=>{title.disabled=!selected.x.checked;counts()}}
    const update=()=>{for(const x of [label,start,finish,make.x,...items.flatMap(d=>[d.use,d.title])])x.disabled=!enabled.x.checked;for(const x of items)x.title.disabled=!enabled.x.checked||!x.use.checked;details.hidden=!enabled.x.checked;group.classList.toggle('execution-setup-excluded',!enabled.x.checked);counts()};enabled.x.onchange=update;
    rows.push({key:p.key,use:enabled.x,name:label,start,finish,plan:make.x,docs:items,details});holder.append(group);
   }counts()
  }
  tpl.onchange=draw;draw();
  function validateStep(i){
   status.textContent='';
   if(i===0)return [...steps[0].querySelectorAll('input,select,textarea')].every(x=>x.reportValidity());
   const chosen=counts();if(!chosen.length){status.textContent=t.setupRequired;return false}
   for(const x of chosen){if(x.start.value&&x.finish.value&&x.start.value>x.finish.value){x.details.open=true;status.textContent=t.phaseDateInvalid;x.finish.focus();return false}
    for(const input of [x.name,...x.docs.filter(d=>d.use.checked).map(d=>d.title)])if(!input.value.trim()||!input.checkValidity()){x.details.open=true;input.reportValidity();status.textContent=t.setupError;return false}
   }return true
  }
  function setStep(i){
   step=Math.max(0,Math.min(2,i));steps.forEach((x,j)=>x.hidden=j!==step);marks.forEach((x,j)=>{x.classList.toggle('current',j===step);x.classList.toggle('done',j<step);x.setAttribute('aria-current',j===step?'step':'false')});back.hidden=step===0;next.hidden=step===2;save.hidden=step!==2;status.textContent='';body.scrollTop=0;
   if(step===2){review.replaceChildren(el('p',tpl.options[tpl.selectedIndex].textContent),el('p',location.value||'—'),el('p',scopeField.value||'—'));const selected=counts();table(review,[t.phase,t.start,t.finish,t.deliverables],selected.map(x=>[x.name.value,x.start.value||t.notScheduled,x.finish.value||t.notScheduled,x.docs.filter(d=>d.use.checked).map(d=>d.title.value).join(' / ')||'—']));review.append(el('p',summary.textContent))}
  }
  form.addEventListener('input',()=>{if(!busy)op=crypto.randomUUID()});form.noValidate=true;
  form.onsubmit=async e=>{e.preventDefault();if(busy||step!==2||disposed||g!==generation||project?.id!==p.id)return;if(!validateStep(2)){setStep(1);return}busy=true;save.disabled=back.disabled=true;status.textContent=t.loading;
   const payload={template:tpl.value,locale,expected_profile_revision:profile?.revision??0,location:location.value.trim()||null,scope:scopeField.value.trim()||null,note:note.value.trim()||null,phases:rows.filter(x=>x.use.checked).map(x=>({key:x.key,name:x.name.value,start:x.start.value||null,finish:x.finish.value||null,plan_items:x.plan.checked,deliverables:x.docs.filter(d=>d.use.checked).map(d=>({key:d.key,title:d.title.value}))})),qa:qa.x.checked};
   try{await api('POST',path(p,'setup'),payload,{idempotencyKey:op});if(!disposed&&g===generation&&dialog===d){closeDialog();await render()}}
   catch{if(dialog===d)status.textContent=t.setupError}finally{busy=false;save.disabled=back.disabled=false}
  };d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});setStep(0);d.showModal()
 }
 function timeline(parent,phases,order=[],nodes=[]){
  const owner=project,version=generation;
  const arranged=[...phases].sort((a,b)=>{const ai=order.indexOf(a.id),bi=order.indexOf(b.id);return (ai<0?999:ai)-(bi<0?999:bi)||(a.forecast_start??'9999').localeCompare(b.forecast_start??'9999')||a.name.localeCompare(b.name)});
  const labels=({en:{fit:'Fit schedule',today:'Today',prev:'Previous period',next:'Next period',scale:'Timeline range',four:'4 weeks',twelve:'12 weeks',year:'26 weeks',milestones:'Milestones',outside:'Outside visible period',range:'Visible dates'},ko:{fit:'전체 일정',today:'오늘',prev:'이전 기간',next:'다음 기간',scale:'타임라인 범위',four:'4주',twelve:'12주',year:'26주',milestones:'마일스톤',outside:'표시 기간 밖',range:'표시 기간'},vi:{fit:'Toàn bộ lịch',today:'Hôm nay',prev:'Kỳ trước',next:'Kỳ tiếp',scale:'Phạm vi lịch',four:'4 tuần',twelve:'12 tuần',year:'26 tuần',milestones:'Mốc',outside:'Ngoài khoảng hiển thị',range:'Ngày hiển thị'}})[locale];
  const valid=arranged.filter(x=>x.forecast_start&&x.forecast_finish&&Date.parse(x.forecast_finish)>=Date.parse(x.forecast_start));
  const milestones=nodes.filter(n=>n.kind==='milestone'&&n.forecast_finish&&Number.isFinite(Date.parse(n.forecast_finish)));
  const DAY=86400000,day=d=>new Date(d).toISOString().slice(0,10),today=Date.parse(localDate);
  const dates=[...valid.flatMap(p=>[Date.parse(p.forecast_start),Date.parse(p.forecast_finish)+DAY]),...milestones.flatMap(n=>[Date.parse(n.forecast_finish),Date.parse(n.forecast_finish)+DAY])];
  const bounds=dates.length?[Math.min(...dates),Math.max(...dates)]:[today,today+28*DAY];
  const box=el('div'),toolbar=el('div'),canvas=el('div'),rangeText=el('span');
  box.className='execution-timeline mono-detail-timeline';toolbar.className='mono-detail-timeline-tools';canvas.className='mono-detail-timeline-canvas';rangeText.setAttribute('role','status');
  const scale=selected([['fit',labels.fit],['4',labels.four],['12',labels.twelve],['26',labels.year]],'fit');scale.setAttribute('aria-label',labels.scale);
  let min=bounds[0],max=Math.max(bounds[0]+DAY,bounds[1]);
  const setWindow=(center,span)=>{min=Math.floor((center-span/2)/DAY)*DAY;max=min+span};
  const fit=()=>{scale.value='fit';min=bounds[0];max=Math.max(min+DAY,bounds[1]);draw()};
  const goToday=()=>{if(scale.value==='fit')scale.value='12';setWindow(today,Number(scale.value)*7*DAY);draw()};
  const move=delta=>{if(scale.value==='fit')scale.value='12';const span=Number(scale.value)*7*DAY;setWindow((min+max)/2+delta*span,span);draw()};
  const prev=button('‹',()=>move(-1)),next=button('›',()=>move(1));prev.setAttribute('aria-label',labels.prev);next.setAttribute('aria-label',labels.next);
  scale.onchange=()=>{if(scale.value==='fit')fit();else{setWindow((min+max)/2,Number(scale.value)*7*DAY);draw()}};
  toolbar.append(button(labels.today,goToday),prev,scale,next,button(labels.fit,fit),rangeText);box.append(toolbar,canvas);parent.append(box);
  function draw(){
   canvas.replaceChildren();const span=max-min,percent=d=>(d-min)/span*100;
   rangeText.textContent=labels.range+': '+day(min)+' – '+day(max-DAY);box.dataset.start=day(min);box.dataset.finish=day(max-DAY);
   const interval=span<=42*DAY?7:span<=182*DAY?14:Math.max(28,Math.ceil(span/DAY/12/7)*7);
   const ticks=[];for(let d=min;d<max;d+=interval*DAY)ticks.push(d);
   const axis=el('div'),axisName=el('div',t.phasesCount+' ('+arranged.length+')'),axisTrack=el('div');axis.className='mono-detail-axis';axisTrack.className='mono-detail-axis-track';
   for(const d of ticks){const label=el('span',day(d).slice(5));label.style.left=percent(d)+'%';axisTrack.append(label)}if(today>=min&&today<max){const mark=el('span',localDate.slice(5));mark.className='mono-detail-date-today';mark.style.left=percent(today)+'%';mark.title=labels.today+' '+localDate;axisTrack.append(mark)}axis.append(axisName,axisTrack);canvas.append(axis);
   function trackLines(track){if(today>min){const past=el('span');past.className='mono-detail-past';past.style.width=Math.min(100,Math.max(0,percent(today)))+'%';track.append(past)}for(const d of ticks){const line=el('i');line.className='mono-detail-gridline';line.style.left=percent(d)+'%';track.append(line)}
    if(today>=min&&today<max){const marker=el('i');marker.className='mono-detail-today';marker.style.left=percent(today)+'%';marker.title=labels.today+' '+localDate;track.append(marker)}
   }
   for(const p of arranged){
    const row=el('div'),name=el('div'),track=el('div');row.className='execution-timeline-row';row.dataset.phaseId=p.id;
    name.append(el('strong',p.name),el('small',[p.forecast_start,p.forecast_finish].filter(Boolean).join(' – ')||t.noPhaseDate),el('small',txt(p.state)));
    track.className='execution-timeline-track';trackLines(track);
    if(p.forecast_start&&p.forecast_finish&&Date.parse(p.forecast_finish)>=Date.parse(p.forecast_start)){
     const a=Date.parse(p.forecast_start),b=Date.parse(p.forecast_finish)+DAY,left=Math.max(min,a),right=Math.min(max,b);
     if(right>left){const bar=el('span');bar.className='execution-timeline-bar';bar.style.left=percent(left)+'%';bar.style.width=(right-left)/span*100+'%';bar.dataset.state=p.state;bar.setAttribute('tabindex','0');bar.setAttribute('aria-label',p.name+' / '+p.forecast_start+' – '+p.forecast_finish+' / '+txt(p.state));bar.title=bar.getAttribute('aria-label');track.append(bar);
      phaseEdges({bar,track,phase:p,min,max,locale,status:rangeText,canEdit:()=>!disposed&&version===generation&&owner===project&&manager(),review:draft=>{if(bar.isConnected)editPhase(draft,p)}})
     }
     else track.append(el('small',labels.outside))
    }else track.append(el('small',t.notScheduled));
    row.append(name,track);canvas.append(row)
   }
   if(!arranged.length)canvas.append(el('p',t.noDates));
   if(milestones.length){const row=el('div'),track=el('div');row.className='execution-timeline-row mono-detail-milestones';track.className='execution-timeline-track';trackLines(track);
    row.append(el('strong',labels.milestones),track);for(const n of milestones){const d=Date.parse(n.forecast_finish);if(d<min||d>=max)continue;const mark=el('span','◆');mark.className='mono-detail-milestone';mark.style.left=percent(d)+'%';mark.tabIndex=0;mark.title=n.name+' / '+n.forecast_finish+' / '+txt(n.state);mark.setAttribute('aria-label',mark.title);track.append(mark)}canvas.append(row)
   }
  }draw()
 }
 async function projectTasks(target=panel,compact=false){
  const p=project,g=generation,box=section(target,compact?t.recentTasks:t.projectWork);if(writable()&&typeof onCreateTask==='function')box.header.append(button(t.createTask,()=>onCreateTask(p.id)));if(typeof onViewTasks==='function')box.header.append(button(t.viewTasks,()=>onViewTasks(p.id)));
  box.box.append(el('p',t.workHelp));const r=await api('GET','/api/projects/'+encodeURIComponent(p.id)+'/overview?limit=20');if(disposed||g!==generation||r.project?.id!==p.id)return null;
  const data=r.sections.tasks;if(!data?.available){box.box.append(el('p',t.unavailable));return null}
  const items=[...data.items].sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||String(a.due??'9999').localeCompare(String(b.due??'9999')));
  const fmtDue=d=>d?new Intl.DateTimeFormat(locale,{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Bangkok'}).format(new Date(d)):t.notScheduled;
  if(items.length){
   const filterHost=el('div'),tableHost=el('div');box.box.append(filterHost,tableHost);
   let taskFilter='all';
   const fl=({en:{all:'All',open:'Open',done:'Completed'},ko:{all:'전체',open:'진행/미완료',done:'완료'},vi:{all:'Tất cả',open:'Chưa xong',done:'Hoàn thành'}})[locale]??{all:'All',open:'Open',done:'Completed'};
   const openCount=items.filter(x=>x.status!=='done').length,doneCount=items.length-openCount;
   const drawTasks=()=>{
    filterHost.replaceChildren();tableHost.replaceChildren();
    filterPills(filterHost,[['all',fl.all+' ('+items.length+')'],['open',fl.open+' ('+openCount+')'],['done',fl.done+' ('+doneCount+')']],taskFilter,k=>{taskFilter=k;drawTasks()});
    const visible=items.filter(x=>taskFilter==='all'||(taskFilter==='done'?x.status==='done':x.status!=='done')).slice(0,compact?5:20);
    if(visible.length)table(tableHost,[t.name,t.taskStatus,t.dueDate],visible.map(x=>[x.title,badge(x.status==='done'?t.statusDone:t.statusOpen,x.status==='done'?'completed':'progress'),fmtDue(x.due)]));
    else tableHost.append(el('p',t.empty));
   };
   drawTasks();
  }else box.box.append(el('p',t.unlinked),el('p',t.openTaskHelp));
  if(data.next_cursor||data.limited||compact&&items.length>5)box.box.append(button(t.sources,()=>switchTab('sources')),el('small',t.sourcePartial));
  return items;
 }
 async function work(){
  const p=project,g=generation,data=await api('GET',path(p,'baselines/preview'));if(disposed||g!==generation)return;
  const milestones=data.snapshot.nodes.filter(n=>n.kind==='milestone');
  const pastCount=milestones.filter(n=>n.state!=='complete'&&n.forecast_finish&&n.forecast_finish<localDate).length;
  const completeCount=milestones.filter(n=>n.state==='complete').length;
  const wl=({en:{all:'All',milestones:'Milestones',tasks:'Tasks',attention:'Past forecast',msCount:'Milestones',msDone:'Completed milestones',msLate:'Past forecast'},ko:{all:'전체',milestones:'마일스톤',tasks:'업무',attention:'기한 경과',msCount:'전체 마일스톤',msDone:'완료 마일스톤',msLate:'예상일 경과'},vi:{all:'Tất cả',milestones:'Mốc',tasks:'Công việc',attention:'Quá hạn dự kiến',msCount:'Tổng số mốc',msDone:'Mốc hoàn thành',msLate:'Mốc quá hạn'}})[locale]??{all:'All',milestones:'Milestones',tasks:'Tasks',attention:'Past forecast',msCount:'Milestones',msDone:'Completed milestones',msLate:'Past forecast'};
  const kpiHost=el('div'),filterHost=el('div'),msHost=el('div'),taskHost=el('div');
  panel.append(kpiHost,filterHost,msHost,taskHost);
  let mode='all';
  const drawMode=()=>{
   filterHost.replaceChildren();
   filterPills(filterHost,[['all',wl.all],['milestones',wl.milestones+' ('+milestones.length+')'],['tasks',wl.tasks],['attention',wl.attention+' ('+pastCount+')']],mode,k=>{mode=k;drawMode()});
   msHost.hidden=mode==='tasks';taskHost.hidden=mode==='milestones';
   msHost.replaceChildren();
   const group=section(msHost,reaText.milestones);group.header.append(button(t.plan,()=>switchTab('plan')));
   const shown=mode==='attention'?milestones.filter(n=>n.state!=='complete'&&n.forecast_finish&&n.forecast_finish<localDate):milestones;
   if(shown.length)table(group.box,[t.name,t.finish,t.state],shown.map(x=>[x.name,x.forecast_finish??t.notScheduled,badge(txt(x.state),x.state)]));else group.box.append(el('p',reaText.noMilestone));
  };
  drawMode();
  const tasks=await projectTasks(taskHost);if(disposed||g!==generation)return;
  const openTasks=Array.isArray(tasks)?tasks.filter(x=>x.status!=='done').length:null;
  kpiGrid(kpiHost,[[wl.msCount,String(milestones.length)],[wl.msDone,String(completeCount),null,'completed'],[wl.msLate,String(pastCount),null,pastCount?'danger':'planned'],[wl.tasks,openTasks===null?'—':String(openTasks)+' / '+String(tasks.length),null,'progress']]);
 }
 function addPhase(){formDialog(t.addPhase,f=>({name:field(f,t.name,input('text','',200),true),state:field(f,t.state,selected(stateOptions(),'planned')),start:field(f,t.start,input('date')),finish:field(f,t.finish,input('date'))}),(v,p,key)=>api('POST',path(p,'phases'),{name:v.name.value,state:v.state.value,forecast_start:v.start.value||null,forecast_finish:v.finish.value||null},{idempotencyKey:key}))}
 function editPhase(x,original=null){
  const owner=project,version=generation,prior=original??x;
  const labels=({
   en:['Preview linked dates','Shift linked phases and milestones when saving','The finish change moves milestones on that date and linked successor phases with their milestones. Completed or paused items stay fixed.','No linked dates to move.','Check access, dates and current revisions, then preview again.'],
   ko:['연결 일정 미리보기','저장할 때 연결 단계와 마일스톤도 이동','완료일에 맞춘 마일스톤과 연결된 후속 단계 및 해당 마일스톤을 같은 일수만큼 이동합니다. 완료·보류 항목은 유지합니다.','이동할 연결 일정이 없습니다.','권한과 날짜, 최신 변경 사항을 확인하고 다시 미리보세요.'],
   vi:['Xem trước lịch liên kết','Dời các giai đoạn và mốc liên kết khi lưu','Dời mốc trùng ngày kết thúc và các giai đoạn kế tiếp đã liên kết cùng các mốc theo số ngày thay đổi. Giữ nguyên mục đã hoàn thành hoặc tạm dừng.','Không có lịch liên kết cần dời.','Kiểm tra quyền, ngày và phiên bản rồi xem trước lại.']
  })[['ko','vi'].includes(locale)?locale:'en'];
  const body=v=>({expected_revision:x.revision,name:v.name.value,state:v.state.value,forecast_start:v.start.value||null,forecast_finish:v.finish.value||null});
  formDialog(t.editPlan,f=>{
   if(original)f.append(el('p',original.forecast_start+' – '+original.forecast_finish+' → '+x.forecast_start+' – '+x.forecast_finish));
   const v={name:field(f,t.name,input('text',x.name,200),true),state:field(f,t.state,selected(stateOptions(),x.state)),start:field(f,t.start,input('date',x.forecast_start??'')),finish:field(f,t.finish,input('date',x.forecast_finish??'')),reason:field(f,t.reason,input('text','',500),true)};
   const area=el('section'),result=el('div'),confirm=el('div');
   result.setAttribute('aria-live','polite');area.dataset.linkedSchedule='true';
   v.linked=field(confirm,labels[1],input('checkbox'));confirm.hidden=true;
   let sequence=0;
   const clear=()=>{
    sequence++;v.hash=null;v.linked.checked=false;confirm.hidden=true;result.replaceChildren();
    area.hidden=!prior.forecast_finish||!v.finish.value||v.finish.value===prior.forecast_finish||prior.state==='complete';
    review.disabled=false
   };
   const review=button(labels[0],async()=>{
    clear();if(area.hidden||!manager())return;
    const seq=sequence;result.textContent=t.loading;review.disabled=true;
    const valid=()=>f.isConnected&&!disposed&&version===generation&&owner===project&&seq===sequence&&manager();
    try{
     const data=await api('POST',path(owner,'phases/'+x.id+'/preview-shift'),body(v),{idempotencyKey:crypto.randomUUID()});
     if(!valid())return;
     result.replaceChildren();
     if(!data.items.length){result.textContent=labels[3];return}
     const dates=(a,b)=>a?a+' – '+b:b;
     table(result,[t.name,t.start+' / '+t.finish],data.items.map(i=>[(i.kind==='phase'?t.phase:t.milestone)+' · '+i.name,dates(i.from_start,i.from_finish)+' → '+dates(i.start,i.finish)]));
     v.hash=data.hash;confirm.hidden=false
    }catch{if(valid())result.textContent=labels[4]}
    finally{if(valid())review.disabled=false}
   });
   for(const field of [v.start,v.finish,v.state,v.name])field.addEventListener('input',clear);
   area.append(el('p',labels[2]),review,result,confirm);f.append(area);clear();return v
  },(v,p,key)=>{
   if(!manager()||v.linked.checked&&!v.hash)throw Error('Unavailable');
   return api('PATCH',path(p,'phases/'+x.id),{...body(v),reason:v.reason.value,...(v.linked.checked?{schedule_hash:v.hash}:{})},{idempotencyKey:key})
  })
 }
 function phaseLabel(phases,id){return phases.find(p=>p.id===id)?.name??id}
 function nodeLabel(n,phases){return n.name+' / '+phaseLabel(phases,n.phase_id)}
 function orderedNodes(phases,nodes){
  const children=new Map(),ids=new Set(nodes.map(n=>n.id)),out=[],seen=new Set();
  for(const n of nodes){if(n.parent_id&&!ids.has(n.parent_id))throw Error('Missing parent');const key=n.parent_id??'phase:'+n.phase_id;if(!children.has(key))children.set(key,[]);children.get(key).push(n)}
  const sorted=xs=>[...xs].sort((a,b)=>a.name.localeCompare(b.name)||a.id.localeCompare(b.id));
  for(const phase of sorted(phases)){const stack=sorted(children.get('phase:'+phase.id)??[]).reverse().map(n=>({n,depth:0}));while(stack.length){const item=stack.pop();if(seen.has(item.n.id))throw Error('Repeated plan node');seen.add(item.n.id);out.push(item);for(const n of sorted(children.get(item.n.id)??[]).reverse())stack.push({n,depth:item.depth+1})}}
  if(out.length!==nodes.length)throw Error('Incomplete hierarchy');return out
 }
 function relationFields(f,snapshot,x,phaseControl){
  const {phases,nodes}=snapshot,other=nodes.filter(n=>n.id!==x?.id).sort((a,b)=>nodeLabel(a,phases).localeCompare(nodeLabel(b,phases))||a.id.localeCompare(b.id));
  const parent=field(f,t.parent,select([]));
  const updateParents=()=>{const phase=x?.phase_id??phaseControl.value;parent.replaceChildren(option('',t.none??'-'),...other.filter(n=>n.phase_id===phase&&n.kind==='work_package').map(n=>option(n.id,nodeLabel(n,phases))));parent.value=x?.parent_id??'';if(x?.parent_id&&!parent.value)throw Error('Missing parent')};
  updateParents();phaseControl?.addEventListener('change',updateParents);
  const predecessors=field(f,t.predecessors,select(other.map(n=>[n.id,nodeLabel(n,phases)])));predecessors.multiple=true;predecessors.size=Math.min(6,Math.max(2,other.length));
  const wanted=new Set(x?.predecessor_ids??[]);for(const o of predecessors.options)o.selected=wanted.has(o.value);if(predecessors.selectedOptions.length!==wanted.size)throw Error('Missing predecessor');
  f.append(el('p',t.relationHelp));return {parent,predecessors}
 }
 function addNode(snapshot){
  if(!snapshot.phases.length){notice.textContent=t.empty;return}
  formDialog(t.addNode,f=>{const phase=field(f,t.phase,select(snapshot.phases.map(x=>[x.id,x.name])),true),kind=field(f,t.issueType,select([['work_package',t.workPackage],['milestone',t.milestone]])),name=field(f,t.name,input('text','',200),true),start=field(f,t.start,input('date')),finish=field(f,t.finish,input('date'));kind.addEventListener('change',()=>{start.disabled=kind.value==='milestone';if(start.disabled)start.value=''});return {phase,kind,name,start,finish,...relationFields(f,snapshot,null,phase)}},(v,p,key)=>api('POST',path(p,'plan-nodes'),{phase_id:v.phase.value,kind:v.kind.value,name:v.name.value,forecast_start:v.kind.value==='milestone'?null:v.start.value||null,forecast_finish:v.finish.value||null,parent_id:v.parent.value||null,predecessor_ids:[...v.predecessors.selectedOptions].map(o=>o.value)},{idempotencyKey:key}))
 }
 function editNode(x,snapshot){formDialog(t.editPlan,f=>{const start=field(f,t.start,input('date',x.forecast_start??''));start.disabled=x.kind==='milestone';return {name:field(f,t.name,input('text',x.name,200),true),state:field(f,t.state,selected(stateOptions(),x.state)),start,finish:field(f,t.finish,input('date',x.forecast_finish??'')),...relationFields(f,snapshot,x,null),reason:field(f,t.reason,input('text','',500),true)}},(v,p,key)=>api('PATCH',path(p,'plan-nodes/'+x.id),{expected_revision:x.revision,name:v.name.value,state:v.state.value,parent_id:v.parent.value||null,predecessor_ids:[...v.predecessors.selectedOptions].map(o=>o.value),forecast_start:v.start.value||null,forecast_finish:v.finish.value||null,reason:v.reason.value},{idempotencyKey:key}))}
 async function plan(){
  const p=project,g=generation,{snapshot}=await api('GET',path(p,'baselines/preview'));if(disposed||g!==generation||project.id!==p.id)return;
  if(guidedWorkspace){const [setup,order]=await Promise.all([api('GET',path(p,'setup?locale='+encodeURIComponent(locale))).catch(()=>null),api('GET',path(p,'phases/order')).catch(()=>null)]);if(disposed||g!==generation)return;const view=section(panel,t.forecastTimeline);timeline(view.box,snapshot.phases,order?.phase_ids??setup?.receipt?.result?.phase_order??[],snapshot.nodes);if(manager()&&setup?.can_apply)view.header.append(button(t.setup,()=>void setupEditor(setup)))}
  const phase=section(panel,t.phase);if(manager())phase.header.append(button(t.addPhase,addPhase));
  if(snapshot.phases.length){
   let phaseFilter='all';const pFilter=el('div'),pTable=el('div');phase.box.append(pFilter,pTable);
   const countOf=s=>snapshot.phases.filter(x=>x.state===s).length;
   const drawPhases=()=>{
    pFilter.replaceChildren();pTable.replaceChildren();
    filterPills(pFilter,[['all',allWord+' ('+snapshot.phases.length+')'],['complete',t.complete+' ('+countOf('complete')+')'],['active',t.active+' ('+countOf('active')+')'],['planned',t.planned+' ('+countOf('planned')+')'],['on_hold',t.on_hold+' ('+countOf('on_hold')+')']],phaseFilter,k=>{phaseFilter=k;drawPhases()});
    const list=phaseFilter==='all'?snapshot.phases:snapshot.phases.filter(x=>x.state===phaseFilter);
    if(list.length)table(pTable,[t.name,t.state,t.start,t.finish,t.edit],list.map(x=>[x.name,badge(txt(x.state),x.state),x.forecast_start,x.forecast_finish,manager()?button(t.edit,()=>editPhase(x)):null]));
    else pTable.append(el('p',t.empty));
   };
   drawPhases();
  }else phase.box.append(el('p',t.empty));
  const planSection=section(panel,t.plan);if(manager())planSection.header.append(button(t.addNode,()=>addNode(snapshot)));
  const nodesById=new Map(snapshot.nodes.map(n=>[n.id,n]));
  if(snapshot.nodes.length)table(planSection.box,[t.name,t.issueType,t.state,t.finish,t.parent,t.predecessors,t.edit],orderedNodes(snapshot.phases,snapshot.nodes).map(({n,depth})=>[('↳ '.repeat(Math.min(depth,4)))+n.name,n.kind==='milestone'?t.milestone:t.workPackage,badge(txt(n.state),n.state),n.forecast_finish,n.parent_id?nodesById.get(n.parent_id)?.name:null,(n.predecessor_ids??[]).map(id=>nodesById.get(id)?.name??id).join(', ')||null,manager()?button(t.edit,()=>editNode(n,snapshot)):null]));else planSection.box.append(el('p',t.empty))
 }
 async function confirmReference(){
  const p=project,g=generation;try{const data=await api('GET',path(p,'baselines/preview'));if(disposed||g!==generation)return;
   const names=new Map(data.snapshot.nodes.map(n=>[n.id,n.name]));
   formDialog(t.confirmReference,f=>{f.append(el('p',t.referenceNotice),el('p',t.referenceVersion+' '+(data.latest_version+1)));table(f,[t.name,t.state,t.start,t.finish,t.parent,t.predecessors],[...data.snapshot.phases.map(x=>[x.name,txt(x.state),x.forecast_start,x.forecast_finish,null,null]),...data.snapshot.nodes.map(x=>[x.name,txt(x.state),x.forecast_start,x.forecast_finish,names.get(x.parent_id)??null,x.predecessor_ids.map(id=>names.get(id)??id).join(', ')||null])]);return {reason:field(f,t.reason,input('text','',500),true)}},(v,p,key)=>api('POST',path(p,'baselines'),{expected_latest_version:data.latest_version,expected_snapshot_hash:data.snapshot_hash,reason:v.reason.value},{idempotencyKey:key}))
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function reference(){
  const p=project,g=generation;panel.append(el('p',t.referenceNotice));const {box,header}=section(panel,t.reference);if(manager())header.append(button(t.confirmReference,()=>void confirmReference()));const tools=el('div'),content=el('div'),choose=select([]);choose.setAttribute('aria-label',t.referenceVersion);tools.className='execution-actions';tools.append(choose);box.append(tools,content);let versions=[],cursor=null,seq=0;
  const valid=()=>!disposed&&g===generation&&project?.id===p.id;
  async function draw(){const id=++seq;content.replaceChildren(el('p',t.loading));if(!choose.value){content.replaceChildren(el('p',t.noReference));return}try{const result=await api('GET',path(p,'baselines/'+encodeURIComponent(choose.value)+'/variance'));if(!valid()||id!==seq)return;content.replaceChildren();table(content,[t.name,t.referenceFinish,t.finish,t.variance,t.state],[...result.phases,...result.nodes].map(x=>[x.name,x.baseline_finish,x.forecast_finish,x.finish_variance_days===null?'—':(x.finish_variance_days>0?'+':'')+x.finish_variance_days,x.status==='added_after_baseline'?t.newSinceReference:'—']))}catch(e){if(valid()&&id===seq)content.replaceChildren(el('p',t.unavailable))}}
  const more=button(t.more,()=>void load(false));more.hidden=true;tools.append(more);choose.addEventListener('change',()=>void draw());
  async function load(first){more.disabled=true;try{const r=await api('GET',path(p,'baselines?limit=50'+(!first&&cursor?'&before='+encodeURIComponent(cursor):'')));if(!valid())return;const prior=choose.value;versions=first?r.items:[...versions,...r.items];cursor=r.next_cursor;choose.replaceChildren(...versions.map(x=>option(String(x.version),t.version+' '+x.version+' / '+x.reason)));choose.value=versions.some(x=>String(x.version)===prior)?prior:String(versions[0]?.version??'');choose.disabled=!versions.length;more.hidden=!cursor;await draw()}catch(e){if(valid())content.replaceChildren(el('p',t.unavailable))}finally{more.disabled=false}}
  await load(true)
 }
 async function dashboard(){
  const p=project,g=generation,data=await api('GET',path(p,'dashboard?asOf='+encodeURIComponent(localDate)));if(disposed||g!==generation)return;
  if(guidedWorkspace){
   const [setup,planData,profileData]=await Promise.all([api('GET',path(p,'setup?locale='+encodeURIComponent(locale))).catch(()=>null),api('GET',path(p,'baselines/preview')),api('GET',path(p,'profile'))]);if(disposed||g!==generation)return;
   const overviewLayout=monograph?el('div'):panel,overviewPrimary=monograph?el('div'):panel,overviewAside=monograph?el('aside'):null;
   if(monograph){overviewLayout.className='mono-overview-layout';overviewPrimary.className='mono-overview-primary';overviewAside.className='mono-overview-aside';overviewLayout.append(overviewPrimary,overviewAside);panel.append(overviewLayout)}
   const schedules=section(overviewPrimary,t.forecastTimeline);schedules.header.append(button(t.plan,()=>switchTab('plan')));const order=await api('GET',path(p,'phases/order')).catch(()=>null);if(disposed||g!==generation)return;timeline(schedules.box,planData.snapshot.phases,order?.phase_ids??setup?.receipt?.result?.phase_order??[],planData.snapshot.nodes);
   if(monograph){
    const summary=el('div');summary.className='mono-overview-summary';const labels=({en:{phase:'Phase status',completed:'Completed phases / recorded phases',review:'Milestone review',issues:'Issue review',notes:'Recorded counts, not weighted project completion.'},ko:{phase:'단계 상태',completed:'완료 단계 / 등록 단계',review:'마일스톤 검토',issues:'이슈 검토',notes:'등록 건수이며 가중 공정률이 아닙니다.'},vi:{phase:'Trạng thái giai đoạn',completed:'Giai đoạn hoàn tất / đã ghi',review:'Kiểm tra mốc',issues:'Kiểm tra vấn đề',notes:'Số bản ghi, không phải tiến độ có trọng số.'}})[locale];
    const phase=el('section'),states=['planned','active','on_hold','complete'],total=states.reduce((n,k)=>n+Number(data.phases[k]??0),0),complete=Number(data.phases.complete??0);
    phase.append(el('h3',labels.phase),el('strong',complete+' / '+total),el('small',labels.completed));const meter=el('div');meter.className='mono-overview-meter';meter.setAttribute('aria-label',labels.completed+' '+complete+' / '+total);
    for(const k of states){const count=Number(data.phases[k]??0);if(count&&total){const item=el('span');item.dataset.state=k;item.style.width=count/total*100+'%';item.title=txt(k)+': '+count;meter.append(item)}}
    phase.append(meter,el('small',states.map(k=>txt(k)+': '+(data.phases[k]??0)).join(' · ')));
    const milestone=el('section');milestone.append(el('h3',labels.review),el('strong',String(data.milestones.past_forecast??0)),el('small',t.pastForecast),el('p',t.undated+': '+(data.milestones.undated??0)),button(t.plan,()=>switchTab('plan')));
    const issues=el('section');issues.append(el('h3',labels.issues),el('strong',String(data.issues_past_due??0)),el('small',t.pastDue),button(t.issues,()=>switchTab('issues')));
    summary.append(phase,milestone,issues);overviewPrimary.append(summary,el('small',labels.notes));
    const copy=({en:{client:'Client details',staff:'Project staffing',budget:'Project budget',unknown:'Not available',notSet:'Not registered',planned:'Saved team plan',scheduled:'Recorded allocations',members:'Visible team members',used:'Approved time value',approvedRatio:'Approved time value / project budget',finance:'Budget records'},ko:{client:'발주처 정보',staff:'프로젝트 인력 배치',budget:'프로젝트 예산',unknown:'조회 불가',notSet:'미등록',planned:'저장된 팀 계획',scheduled:'등록된 배치',members:'조회 가능한 팀원',used:'승인 공수 환산액',approvedRatio:'승인 공수 환산액 / 프로젝트 예산',finance:'예산 기록'},vi:{client:'Thông tin khách hàng',staff:'Nhân lực dự án',budget:'Ngân sách dự án',unknown:'Không có quyền hoặc dữ liệu',notSet:'Chưa đăng ký',planned:'Kế hoạch nhóm đã lưu',scheduled:'Giờ đã bố trí',members:'Thành viên được phép xem',used:'Giá trị giờ đã duyệt',approvedRatio:'Giá trị giờ đã duyệt / ngân sách dự án',finance:'Hồ sơ ngân sách'}})[locale];
    // The dashboard has independent data and editors. A denial affects only the budget.
    let revoked=false,budgetCard;
    watchFinance(g,p,{clearBudget:()=>{
     revoked=true;
     if(budgetCard)budgetCard.replaceChildren(budgetCard.firstElementChild,el('strong',copy.unknown))
    }});
    const [parties,staff,financeSummary,roster]=await Promise.all([enableMaster?api('GET',path(p,'master-data/parties')).catch(()=>null):null,enableMaster?api('GET',path(p,'master-data/staffing-plan')).catch(()=>null):null,enableManagement?api('GET',path(p,'management/summary')).catch(()=>null):null,api('GET',path(p,'people')).catch(()=>null)]);
    if(disposed||g!==generation)return;
    const card=(heading,action,link)=>{const c=el('section');c.className='mono-overview-card';const h=el('header');h.append(el('h3',heading));if(action)h.append(button(link,action));c.append(h);overviewAside.append(c);return c};
    const facts=(c,items)=>{const dl=el('dl');for(const [k,v,fieldClass] of items){const label=el('dt',k),value=el('dd',v??copy.unknown);if(fieldClass){label.className=fieldClass+'-label';value.className=fieldClass+'-value'}dl.append(label,value)}c.append(dl)};
    const clients=card(copy.client,()=>switchTab('parties'),t.more);clients.dataset.overviewCard='client';
    const names=parties?.items?.filter(x=>x.active&&x.party_active&&x.party_role==='client'&&x.is_client).map(x=>x.display_name)??null;
    clients.append(el('strong',names===null?copy.unknown:names.length?names.join(', '):copy.notSet));facts(clients,[[t.location,profileData.profile?.location_label??copy.notSet,'mono-overview-location'],[t.projectType,profileData.profile?.project_type??copy.notSet]]);
    const staffCard=card(copy.staff,()=>switchTab('people'),t.more);staffCard.dataset.overviewCard='staffing';
    const items=staff?.items,validPlans=items?.filter(x=>!x.stale),known=Array.isArray(items)&&items.length>0&&validPlans.length===items.length,mins=key=>known?validPlans.flatMap(x=>x.people).reduce((n,v)=>n+Number(v[key]),0):null;
    const hours=n=>Number.isFinite(n)?(n/60).toFixed(2)+' h':copy.unknown;
    facts(staffCard,[[copy.members,Array.isArray(roster?.items)?String(roster.items.length):copy.unknown],[copy.planned,hours(mins('planned_minutes'))],[copy.scheduled,hours(mins('scheduled_minutes'))]]);
    const finance=revoked?null:financeSummary;
    budgetCard=card(copy.budget,()=>switchTab('management'),t.more);budgetCard.dataset.overviewCard='budget';
    const amount=k=>displayAmount(finance?.totals?.[k],finance?.basis?.scale,finance?.basis?.currency)??copy.unknown;
    budgetCard.append(el('strong',amount('budget_minor')));facts(budgetCard,[[copy.used,amount('logged_value_minor')],[copy.finance,finance?.coverage?String(finance.coverage.budgeted)+' / '+String(finance.coverage.phases):copy.unknown]]);
    const b=finance?.totals?.budget_minor,u=finance?.totals?.logged_value_minor,coverage=finance?.coverage;
    if(coverage?.matching_currency&&coverage.phases>0&&coverage.budgeted===coverage.phases&&b!=null&&u!=null&&BigInt(b)>0n){
     const pct=Number(BigInt(u)*100n/BigInt(b)),ring=el('span',pct+'%');ring.className='mono-fee-ring';ring.style.setProperty('--fee-fill',Math.min(100,Math.max(0,pct))+'%');ring.dataset.known='true';ring.setAttribute('aria-label',copy.approvedRatio+' '+pct+'%');budgetCard.append(el('small',copy.approvedRatio),ring)
    }
   }
   const intro=el('div');intro.className='execution-overview-intro';intro.append(el('p',p.code+' · '+(profileData.profile?.project_type??t.projectType)+' · '+(p.role==='manager'?t.projectManager:t.projectMember)));
   if(profileData.profile?.service_scope)intro.append(el('p',profileData.profile.service_scope));const actions=el('div');actions.className='execution-actions';if(manager())actions.append(button(t.editProfile,()=>profileEdit(profileData)));intro.append(actions);overviewPrimary.append(intro);
   if(monograph&&manager()){
    const guide=el('div');guide.className='mono-project-flow';
    const l=({ko:['Details','Budget','Staffing','Timesheet','Financials'],vi:['Details','Budget','Staffing','Timesheet','Financials'],en:['Details','Budget','Staffing','Timesheet','Financials']})[locale]??['Details','Budget','Staffing','Timesheet','Financials'];
    const labels=[reaText.details,mText.budgetTitle,shellText.reservations,reaText.timesheet,mText.financialsTitle];
    const steps=[()=>switchTab('profile'),()=>switchTab('management'),()=>openGlobal('reservations'),()=>openGlobal('timesheet'),()=>switchTab('financials')];
    for(const [i,action] of steps.entries()){const b=button('',action);b.append(el('span',String(i+1)),el('strong',labels[i]??l[i]));guide.append(b)}overviewPrimary.append(guide)
   }
   if(!planData.snapshot.phases.length){const start=el('div');start.className='execution-start-card';start.append(el('h3',t.setupReady),el('p',manager()?t.setupHelp:t.setupMember));if(manager()&&setup?.can_apply)start.append(button(t.setup,()=>void setupEditor(setup)));else if(manager()&&!setup)start.append(el('p',t.unavailable));overviewPrimary.append(start)}
   await projectTasks(overviewPrimary,true);if(disposed||g!==generation)return;
  }
  panel.append(el('p',t.asOf+' '+data.as_of),el('p',t.nativeNotIncluded));
  const planning=section(panel,t.recordedCounts);planning.header.append(button(t.plan,()=>switchTab('plan')),button(t.reference,()=>switchTab('reference')));const states=['planned','active','on_hold','complete'];table(planning.box,[t.state,t.phasesCount,t.nodesCount],states.map(k=>[txt(k),data.phases[k],data.plan_nodes[k]]));
  const exceptions=section(panel,t.milestone);table(exceptions.box,[t.name,t.recordedCounts],[[t.pastForecast,data.milestones.past_forecast],[t.undated,data.milestones.undated],[t.referenceVersion,data.latest_baseline_version??t.noReference]]);
  const docs=section(panel,t.deliverables);docs.header.append(button(t.deliverables,()=>switchTab('deliverables')));table(docs.box,[t.current,t.recordedCounts],Object.entries(data.deliverables).map(([k,n])=>[txt(k),n]));
  const problems=section(panel,t.issues);problems.header.append(button(t.issues,()=>switchTab('issues')));table(problems.box,[t.state,t.recordedCounts],[...Object.entries(data.issues).map(([k,n])=>[txt(k),n]),[t.pastDue,data.issues_past_due]]);
  panel.append(el('p',t.unavailableFinance),el('p',t.unavailableRelease))
 }
 async function weekly(){
  const p=project,g=generation,bar=el('div'),d=input('date',day);bar.className='execution-actions';d.setAttribute('aria-label',t.workDate);d.addEventListener('change',()=>{if(d.value){day=d.value;void render()}});
  bar.append(button(t.previousWeek,()=>{day=nextDate(day,-7);void render()}),d,button(t.nextWeek,()=>{day=nextDate(day,7);void render()}),button(t.manageWork,()=>switchTab('people')));panel.append(bar,el('p',t.weekLegend));
  const result=await api('GET',path(p,'weekly-staffing?startDate='+encodeURIComponent(day)));if(disposed||g!==generation)return;
  panel.append(el('p',result.availability_status==='not_recorded'?t.availabilityUnknown:t.availabilityRule));
  const display=n=>n===null?'—':String(n),days=Array.from({length:7},(_,i)=>nextDate(result.start_date,i));
  if(!result.items.length){panel.append(el('p',t.empty));return}table(panel,[t.person,...days],result.items.map(x=>[x.name,...x.days.map(v=>[v.planned_minutes,v.approved_minutes,v.submitted_minutes].map(display).join(' / '))]));
  if(result.items.some(x=>x.days.some(v=>Object.hasOwn(v,'availability_revision')))){
   const capacity=section(panel,t.availableMinutes);
   table(capacity.box,[t.person,...days],result.items.map(x=>[x.name,...x.days.map(v=>{
    const cell=el('div');cell.append(el('span',display(v.available_minutes)));if(v.project_plan_excess_minutes>0)cell.append(el('p',t.excessMinutes+': '+v.project_plan_excess_minutes));if(writable()&&x.person_id===actorId)cell.append(button(t.edit,()=>editAvailability(v)));return cell
   })]));
  }

 }
 function editAvailability(x){formDialog(t.availabilityEdit,f=>{const minutes=field(f,t.availableMinutes,input('number',x.available_minutes??''));minutes.min='0';minutes.max='1440';minutes.step='1';return {minutes}},(v,p,key)=>api('POST',path(p,'availability'),{work_date:x.date,expected_revision:x.availability_revision,available_minutes:v.minutes.value===''?null:Number(v.minutes.value)},{idempotencyKey:key}))}
 function changeMeetingLink(x,active){
  const title=active?(x.active?t.refreshMeeting:t.linkMeeting):t.unlinkMeeting;
  formDialog(title,f=>{f.append(el('p',x.title),el('p',t.meetingLinkNotice));return {reason:field(f,t.reason,input('text','',500),true)}},(a,p,key)=>api('PATCH',path(p,'meeting-links/'+x.meeting_id),{expected_revision:x.revision,active,source_version:x.source_version,reason:a.reason.value},{idempotencyKey:key}))
 }
 async function meetingLinks(){
  panel.append(el('p',t.meetingLinkNotice));
  await listSection(panel,t.meetingLinks,'meeting-links/candidates',[t.name,t.sourceVersion,t.state,t.edit],x=>{const actions=el('div');actions.className='execution-actions';if(writable()){if(!x.current)actions.append(button(x.active?t.refreshMeeting:t.linkMeeting,()=>changeMeetingLink(x,true)));if(x.active)actions.append(button(t.unlinkMeeting,()=>changeMeetingLink(x,false)))}return [x.title,x.source_version,x.current?t.linkCurrent:x.active?t.linkStale:t.notLinked,actions]})
 }
 async function sources(){
  const p=project,g=generation;panel.append(el('p',t.nativeNotice));const endpoint='/api/projects/'+encodeURIComponent(p.id)+'/overview';
  const first=await api('GET',endpoint+'?limit=20');if(disposed||g!==generation)return;
  if(first.contract_version!==1||first.project?.id!==p.id)throw Error('Source contract mismatch');
  for(const key of ['tasks','rooms','messages','calendar','mail','meetings']){
   const {box}=section(panel,t[key]),content=el('div'),footer=el('div');box.append(content,footer);
   let sectionData=first.sections[key],items=[];
   function draw(data){content.replaceChildren();footer.replaceChildren();if(!data?.available){content.append(el('p',t.unavailable));return}items=data.items;if(items.length)table(content,[t.name,t.sourceVersion,...(typeof openNativeSource==='function'?[t.openNative]:[])],items.map(x=>[x.title??x.object_id,x.source_version??x.source_revision??x.revision,...(typeof openNativeSource==='function'?[button(t.openNative,async()=>{try{await openNativeSource({project_id:p.id,section:key,module:x.module,object_id:x.object_id,relation_id:x.relation_id??null,revision:x.revision,source_version:x.source_version??x.source_revision??x.revision})}catch(e){if(g===generation)notice.textContent=t.unavailable}})]:[])]));else content.append(el('p',t.empty));
    if(data.limited||data.next_cursor)footer.append(el('small',t.partial));if(data.next_cursor){const more=button(t.more,async()=>{more.disabled=true;content.replaceChildren(el('p',t.loading));try{const r=await api('GET',endpoint+'?limit=20&'+key+'_after='+encodeURIComponent(data.next_cursor));if(disposed||g!==generation)return;if(r.contract_version!==1||r.project?.id!==p.id)throw Error('Source contract mismatch');draw(r.sections[key])}catch(e){if(g===generation){content.replaceChildren(el('p',t.unavailable));footer.replaceChildren()}}});footer.append(more)}
   }draw(sectionData)
  }
 }
 function financeReportEditor(contract,version,records){
  formDialog(t.addFinanceReport,f=>{
   f.append(el('p',t.ledgerNotice));
   const kind=field(f,t.recordKind,select(Object.keys(reportParents).map(k=>[k,k==='allocation'?t.finance_allocation:t[k]])),true);
   const ref=field(f,t.referenceCode,input('text','',120),true),date=field(f,t.date,input('date',localDate),true),due=field(f,t.due,input('date')),start=field(f,t.periodStart,input('date')),end=field(f,t.periodEnd,input('date')),amount=field(f,t.amountMinor,input('text','',30),true);
   const parent=field(f,t.parentRecord,select([])),second=field(f,t.secondRecord,select([]));
   const hash=field(f,t.sourceHash,input('text','',64),true),locator=field(f,t.evidenceLocator,input('text','',240),true);
   function refresh(){
    const expected=reportParents[kind.value];
    for(const [i,node] of [parent,second].entries()){node.replaceChildren(option('',t.none),...records.filter(r=>r.event_kind===expected[i]).map(r=>option(r.id,r.reference_code+' / '+r.amount_minor)));node.disabled=!expected[i];node.required=!!expected[i];node.parentElement.hidden=!expected[i]}
    for(const node of [start,end]){node.disabled=kind.value!=='claim';node.parentElement.hidden=node.disabled}
   }
   kind.addEventListener('change',refresh);refresh();return {kind,ref,date,due,start,end,amount,parent,second,hash,locator}
  },(v,p,key)=>api('POST',path(p,'contract-drafts/'+contract+'/reports'),{contract_revision:version,event_kind:v.kind.value,reference_code:v.ref.value,event_date:v.date.value,due_date:v.due.value||null,period_start:v.start.disabled?null:v.start.value||null,period_end_exclusive:v.end.disabled?null:v.end.value||null,amount_minor:v.amount.value,parent_id:v.parent.disabled?null:v.parent.value||null,second_parent_id:v.second.disabled?null:v.second.value||null,evidence_sha256:v.hash.value,evidence_locator:v.locator.value},{idempotencyKey:key}))
 }
 async function financeLedger(id,request){
  const p=project,g=generation,suffix='contract-drafts/'+id+'/reports';
  panel.append(button(t.backContracts,()=>{selectedLedger=null;void render()}),el('p',t.ledgerNotice));
  const first=await request('GET',path(p,suffix+'?limit=50'));if(disposed||g!==generation)return;
  const summary=section(panel,t.totalReported),v=first.summary;
  summary.box.append(el('p',[txt(v.direction),v.currency??'—',t.amountScale+': '+(v.amount_scale??'—'),txt(v.tax_basis),t.version+': '+v.contract_revision].join(' / ')));
  table(summary.box,[t.name,t.amountMinor],Object.entries(v.amounts).map(([k,n])=>[txt(k),n]));
  const records=section(panel,t.financeLedger),content=el('div'),footer=el('div');records.box.append(content,footer);
  if(first.can_write)records.header.append(button(t.addFinanceReport,async()=>{try{const all=await allOptions(suffix,request);if(!all||disposed||g!==generation)return;financeReportEditor(id,v.contract_revision,all)}catch(e){if(g===generation)notice.textContent=t.unavailable}}));
  function draw(r){content.replaceChildren();footer.replaceChildren();if(r.items.length)table(content,[t.recordKind,t.referenceCode,t.date,t.due,t.amountMinor,t.version,t.evidenceLocator],r.items.map(x=>[x.event_kind==='allocation'?t.finance_allocation:txt(x.event_kind),x.reference_code,x.event_date,x.due_date,x.amount_minor,x.contract_revision,x.evidence_locator]));else content.append(el('p',t.empty));
   if(r.next_cursor)footer.append(button(t.more,async()=>{content.replaceChildren(el('p',t.loading));footer.replaceChildren();try{const next=await request('GET',path(p,suffix+'?limit=50&after='+encodeURIComponent(r.next_cursor)));if(g===generation&&!disposed)draw(next)}catch(e){if(g===generation)panel.replaceChildren(el('p',t.unavailable))}}))
  }draw(first)
 }
 function workforceEditor(x){
  formDialog(t.workforceEdit,f=>{f.append(el('p',x.date),el('p',t.workforceNotice));const cap=field(f,t.capacityMinutes,input('number',x.capacity_minutes??'')),leave=field(f,t.leaveMinutes,input('number',x.leave_minutes??''));for(const n of [cap,leave]){n.min='0';n.max='1440';n.step='1'}return {cap,leave}},(a,p,key)=>api('POST',path(p,'workforce'),{work_date:x.date,expected_revision:x.revision,capacity_minutes:a.cap.value===''?null:Number(a.cap.value),leave_minutes:a.leave.value===''?null:Number(a.leave.value)},{idempotencyKey:key}))
 }
 async function workforce(){
  const p=project,g=generation,bar=el('div'),d=input('date',day),scope=select([['own',t.ownWorkforce],['granted',t.grantedWorkforce]]);bar.className='execution-actions';d.setAttribute('aria-label',t.workDate);scope.setAttribute('aria-label',t.workforce);scope.value=workforceScope;scope.addEventListener('change',()=>{workforceScope=scope.value;void render()});d.addEventListener('change',()=>{if(d.value){day=d.value;void render()}});
  bar.append(button(t.previousWeek,()=>{day=nextDate(day,-7);void render()}),d,button(t.nextWeek,()=>{day=nextDate(day,7);void render()}),scope);panel.append(bar,el('p',t.workforceNotice));const result=await api('GET',path(p,'workforce?startDate='+encodeURIComponent(day)+'&scope='+encodeURIComponent(workforceScope)));if(disposed||g!==generation)return;
  if(enableManagement)drawUtilization(panel,result.items,locale,table);
  const rows=[];for(const person of result.items)for(const x of person.days){const detail=el('div');if(x.own_allocations)for(const a of x.own_allocations)detail.append(el('p',a.code+' / '+a.name+': '+a.minutes));rows.push([person.name,x.date,x.capacity_minutes,x.leave_minutes,x.available_minutes,x.planned_minutes,x.excess_minutes,detail,writable()&&person.person_id===actorId?button(t.edit,()=>workforceEditor(x)):null])}
  if(rows.length)table(panel,[t.person,t.workDate,t.capacityMinutes,t.leaveMinutes,t.availableMinutes,t.plannedMinutes,t.excessMinutes,t.ownAllocations,t.edit],rows);else panel.append(el('p',t.empty))
 }
 function financeEditor(x=null){
  const v=x?.version;formDialog(x?t.editDraft:t.addDraft,f=>({
   direction:x?null:field(f,t.issueType,select([['receivable',t.receivable],['payable',t.payable]])),
   counterparty:x?null:field(f,t.counterparty,input('text','',240),true),code:x?null:field(f,t.contractCode,input('text','',120),true),
   amount:field(f,t.amountMinor,input('text',v?.amount_minor??'',30)),currency:field(f,t.currency,input('text',v?.currency??'',3)),scale:field(f,t.amountScale,input('number',v?.amount_scale??'')),
   tax:field(f,t.taxBasis,selected([['',t.none],['net',t.net],['gross',t.gross]],v?.tax_basis??'')),hash:field(f,t.sourceHash,input('text',v?.source_sha256??'',64)),clause:field(f,t.clause,input('text',v?.clause_locator??'',240)),
   date:field(f,t.effectiveDate,input('date',v?.effective_date??'')),note:field(f,t.termsNote,area(v?.terms_note,2000)),reason:field(f,t.reason,input('text','',500),true)
  }),(a,p,key)=>{const nullable=y=>y.trim()||null,version={expected_revision:v?.revision??0,amount_minor:nullable(a.amount.value),currency:nullable(a.currency.value),amount_scale:a.scale.value===''?null:Number(a.scale.value),tax_basis:a.tax.value||null,source_sha256:nullable(a.hash.value),clause_locator:nullable(a.clause.value),effective_date:a.date.value||null,terms_note:nullable(a.note.value),reason:a.reason.value};return api(x?'PATCH':'POST',path(p,'contract-drafts'+(x?'/'+x.id:'')),x?version:{direction:a.direction.value,counterparty_label:a.counterparty.value,contract_code:a.code.value,version},{idempotencyKey:key})})
 }
 async function financeDrafts(request){
  if(selectedLedger?.project===project.id&&enableFinanceReports===true)return financeLedger(selectedLedger.id,request);
  const p=project,g=generation,first=await request('GET',path(p,'contract-drafts?limit=20'));if(disposed||g!==generation)return;panel.append(el('p',t.financeNotice));
  const {box,header}=section(panel,t.financeDrafts);if(first.can_write)header.append(button(t.addDraft,()=>financeEditor()));const content=el('div'),footer=el('div');box.append(content,footer);let items=[];
  function draw(data){content.replaceChildren();footer.replaceChildren();items=data.items;if(items.length)table(content,[t.issueType,t.contractCode,t.counterparty,t.amountMinor,t.currency,t.amountScale,t.taxBasis,t.version,t.edit],items.map(x=>[txt(x.direction),x.contract_code,x.counterparty_label,x.version.amount_minor,x.version.currency,x.version.amount_scale,txt(x.version.tax_basis),x.version.revision,(()=>{const actions=el('div');actions.className='execution-actions';if(data.can_write)actions.append(button(t.edit,()=>financeEditor(x)));if(enableFinanceReports===true)actions.append(button(t.financeLedger,()=>{selectedLedger={project:p.id,id:x.id};void render()}));return actions})()]));else content.append(el('p',t.empty));
   if(data.next_cursor){const more=button(t.more,async()=>{more.disabled=true;content.replaceChildren(el('p',t.loading));try{const r=await request('GET',path(p,'contract-drafts?limit=20&after='+encodeURIComponent(data.next_cursor)));if(disposed||g!==generation)return;draw(r)}catch(e){if(g===generation){panel.replaceChildren(el('p',t.unavailable))}}});footer.append(el('small',t.partial),more)}
  }draw(first)
 }
 async function preparePacket(){
  const p=project,g=generation;try{const docs=await allOptions('deliverables');if(!docs||g!==generation)return;
   const candidates=docs.filter(x=>x.current_revision&&x.current_review?.outcome==='pass');if(!candidates.length){notice.textContent=t.empty;return}
   formDialog(t.preparePacket,f=>{const name=field(f,t.name,input('text','',240),true),items=field(f,t.selectDeliverables,select(candidates.map(x=>[x.id,x.code+' / '+x.title+' / '+x.current_revision.revision_label])),true);items.multiple=true;items.size=Math.min(8,Math.max(2,candidates.length));f.append(el('p',t.noRelease));return {name,items}},(v,p,key)=>api('POST',path(p,'review-packets'),{name:v.name.value,items:[...v.items.selectedOptions].map(o=>{const d=candidates.find(x=>x.id===o.value);return {deliverable_id:d.id,revision_id:d.current_revision.id,review_id:d.current_review.id}})},{idempotencyKey:key}))
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function recordReport(packet){
  const p=project,g=generation;try{
   const r=await api('GET','/api/projects/'+encodeURIComponent(p.id)+'/overview?limit=50');if(disposed||g!==generation)return;
   const m=r.sections?.mail;if(r.contract_version!==1||r.project?.id!==p.id||!m?.available||m.limited||m.next_cursor)throw Error('Mail selection unavailable');
   if(!m.items.length){notice.textContent=t.empty;return}
   formDialog(t.recordReport,f=>{f.append(el('p',t.reportNotice));return {source:field(f,t.sourceMessage,select(m.items.map(x=>[x.object_id,x.title??x.object_id])),true),kind:field(f,t.reportedEvent,select(['reported_sent','reported_received','reported_accepted','reported_rejected'].map(k=>[k,t[k]])),true),date:field(f,t.date,input('date',localDate),true)}},(v,p,key)=>{const mail=m.items.find(x=>x.object_id===v.source.value);return api('POST',path(p,'review-packets/'+packet.id+'/correspondence'),{event_kind:v.kind.value,event_date:v.date.value,message_id:mail.object_id,source_version:mail.source_version,relation_id:mail.relation_id,relation_revision:mail.relation_revision,manifest_hash:packet.manifest_hash},{idempotencyKey:key})})
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function packetDetails(item){
  const p=project,g=generation;try{const packet=await api('GET',path(p,'review-packets/'+item.id));if(disposed||g!==generation)return;
   closeDialog();const dlg=el('dialog');dialog=dlg;dlg.append(el('h3',packet.packet_name),el('p',t.noRelease),el('p',packet.references_current?t.referencesCurrent:t.referencesStale),el('p',t.manifestHash+': '+packet.manifest_hash));
   table(dlg,[t.code,t.name,t.revision],packet.manifest.items.map(x=>[x.code,x.title,x.revision_label]));
   const reports=el('div');if(enableCorrespondence===true){reports.append(el('h3',t.correspondence),el('p',t.reportNotice));dlg.append(reports)}
   dlg.append(button(t.cancel,closeDialog));root.append(dlg);dlg.showModal();
   if(enableCorrespondence===true){try{const r=await api('GET',path(p,'review-packets/'+packet.id+'/correspondence'));if(disposed||g!==generation||dialog!==dlg)return;if(r.items.length)table(reports,[t.reportedEvent,t.date,t.sourceVersion],r.items.map(x=>[txt(x.event_kind),x.event_date,x.source_version]));else reports.append(el('p',t.empty));if(manager())reports.append(button(t.recordReport,()=>void recordReport(packet)))}catch(e){if(dialog===dlg)reports.append(el('p',t.unavailable))}}
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function packets(){panel.append(el('p',t.noRelease));await listSection(panel,t.packets,'review-packets',[t.name,t.date,t.packetDetails],x=>[x.packet_name,x.created_at,button(t.packetDetails,()=>void packetDetails(x))],h=>{if(manager())h.append(button(t.preparePacket,()=>void preparePacket()))})}
 async function addDeliverable(){try{const phases=await allOptions('phases');if(!phases)return;formDialog(t.addDeliverable,f=>({phase:field(f,t.phase,select([['',t.none??'—'],...phases.map(x=>[x.id,x.name])])),code:field(f,t.code,input('text','',80),true),title:field(f,t.name,input('text','',240),true),discipline:field(f,t.discipline,input('text','',80),true)}),(v,p,key)=>api('POST',path(p,'deliverables'),{phase_id:v.phase.value||null,code:v.code.value,title:v.title.value,discipline:v.discipline.value},{idempotencyKey:key}))}catch{notice.textContent=t.unavailable}}

 function addRevision(d){formDialog(t.newRevision,f=>({label:field(f,t.revision,input('text','',80),true),note:field(f,t.note,input('text','',500),true)}),(v,p,key)=>api('POST',path(p,'deliverables/'+d.id+'/revisions'),{expected_revision_no:d.current_revision?.revision_no??0,revision_label:v.label.value,declared_sha256:null,note:v.note.value},{idempotencyKey:key}))}
 async function openEvidence(d){
  if(!d.current_revision)return;closeDialog();const dlg=el('dialog');dialog=dlg;dlg.append(el('h3',t.file),el('p',t.noRelease));const content=el('div',t.loading),eligible=el('div');dlg.append(content,eligible);if(manager())dlg.append(button(t.linkAttachment??'Link existing attachment',async()=>{
   eligible.replaceChildren(el('p',t.loading));try{const r=await api('GET',path(project,'revisions/'+d.current_revision.id+'/file-refs/eligible?limit=50'));if(dialog!==dlg||disposed||g!==generation)return;eligible.replaceChildren();
    if(!r.items.length)eligible.append(el('p',t.noEligibleAttachment??t.empty));
    for(const item of r.items){const add=button((t.attach??'Link to revision')+' · '+item.filename,async()=>{add.disabled=true;try{await api('POST',path(project,'revisions/'+d.current_revision.id+'/file-refs'),{messenger_link_id:item.link_id,link_revision:item.link_revision,source_revision:item.source_revision,part:item.part},{idempotencyKey:crypto.randomUUID()});if(dialog===dlg)openEvidence(d)}catch{if(dialog===dlg){add.disabled=false;eligible.append(el('p',t.unavailable))}}});eligible.append(add)}
    if(r.limited)eligible.append(el('p',t.partial));if(r.next_cursor)eligible.append(button(t.more,()=>void showMore(r.next_cursor)));
   }catch{if(dialog===dlg)eligible.replaceChildren(el('p',t.unavailable))}
  }));dlg.append(button(t.cancel,closeDialog));root.append(dlg);dlg.showModal();const p=project,g=generation;
  async function showMore(after){try{const r=await api('GET',path(project,'revisions/'+d.current_revision.id+'/file-refs/eligible?limit=50&after='+encodeURIComponent(after)));if(dialog!==dlg||disposed||g!==generation)return;for(const item of r.items){const add=button((t.attach??'Link to revision')+' · '+item.filename,async()=>{add.disabled=true;try{await api('POST',path(project,'revisions/'+d.current_revision.id+'/file-refs'),{messenger_link_id:item.link_id,link_revision:item.link_revision,source_revision:item.source_revision,part:item.part},{idempotencyKey:crypto.randomUUID()});if(dialog===dlg)openEvidence(d)}catch{if(dialog===dlg){add.disabled=false;eligible.append(el('p',t.unavailable))}}});eligible.append(add)}if(r.limited)eligible.append(el('p',t.partial));if(r.next_cursor)eligible.append(button(t.more,()=>void showMore(r.next_cursor)))}catch{if(dialog===dlg)eligible.append(el('p',t.unavailable))}}
  try{const r=await api('GET',path(p,'revisions/'+d.current_revision.id+'/file-refs'));if(dialog!==dlg||disposed||g!==generation)return;content.replaceChildren();if(!r.items.length)content.append(el('p',t.empty));else table(content,[t.name,'SHA-256'],r.items.map(x=>[x.filename,x.sha256]))}
  catch(e){if(dialog===dlg)content.textContent=t.unavailable}
 }
 function templateEditor(x=null){
  formDialog(x?t.editTemplate:t.addTemplate,f=>{
   const title=field(f,t.name,input('text',x?.title??'',200),true),discipline=field(f,t.discipline,input('text',x?.discipline??'',80),true),holder=el('div'),rows=[];
   const add=(item={code:'',label:'',required:true})=>{if(rows.length>=50)return;const group=el('fieldset');group.append(el('legend',t.item));const code=field(group,t.code,input('text',item.code,80),true),label=field(group,t.item,input('text',item.label,240),true),req=field(group,t.required,input('checkbox'));req.checked=item.required;const row={group,code,label,req};rows.push(row);group.append(button(t.remove,()=>{if(rows.length===1)return;rows.splice(rows.indexOf(row),1);group.remove();f.dispatchEvent(new Event('input'))}));holder.append(group)};
   f.append(holder);for(const i of x?.items??[{code:'',label:'',required:true}])add(i);f.append(button(t.addItem,()=>{add();f.dispatchEvent(new Event('input'))}));
   return {title,discipline,rows,reason:field(f,t.reason,input('text','',500),true)}
  },(v,p,key)=>api(x?'PATCH':'POST',path(p,'qa-templates'+(x?'/'+x.template_id:'')),{expected_revision:x?.revision??0,title:v.title.value,discipline:v.discipline.value,items:v.rows.map(r=>({code:r.code.value,label:r.label.value,required:r.req.checked})),reason:v.reason.value},{idempotencyKey:key}))
 }
 function peerPath(d){return 'deliverables/'+d.id+'/revisions/'+d.current_revision.id+'/peer-review'}
 async function managePeer(d){
  const p=project,g=generation;try{const info=await api('GET',path(p,peerPath(d)));if(disposed||g!==generation)return;
   if(info.can_record){await recordReview(d,info.assignment);return}
   if(!manager()){closeDialog();const dlg=el('dialog');dialog=dlg;dlg.append(el('h3',t.independentReview),el('p',info.assignment?.reviewer_id??t.noReviewer),el('p',t.noRelease),button(t.cancel,closeDialog));root.append(dlg);dlg.showModal();return}
   const [roster,all]=await Promise.all([api('GET',path(p,'people')),allOptions('qa-templates')]);if(!all||g!==generation)return;
   const eligible=roster.items.filter(x=>x.id!==actorId&&x.id!==d.current_revision.registered_by),templates=all.filter(x=>x.discipline.toLowerCase()===d.discipline.toLowerCase());
   formDialog(t.assignReviewer,f=>{const who=field(f,t.reviewer,select([['',t.noReviewer],...eligible.map(x=>[x.id,x.name])])),template=field(f,t.template,select([['',t.none],...templates.map(x=>[x.id,x.title+' / '+t.version+' '+x.revision])])),why=field(f,t.reason,input('text','',500),true);who.value=info.assignment?.reviewer_id??'';template.value=info.assignment?.template_version_id??'';return {who,template,why}},(v,p,key)=>api('PATCH',path(p,peerPath(d)),{expected_assignment_version:info.assignment?.assignment_version??0,reviewer_id:v.who.value||null,template_version_id:v.who.value?v.template.value:null,reason:v.why.value},{idempotencyKey:key}))
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function recordReview(d,assignment=null){
  const p=project,g=generation;try{const all=await allOptions('qa-templates');if(!all||g!==generation)return;const templates=all.filter(x=>x.discipline.toLowerCase()===d.discipline.toLowerCase()&&(!assignment||x.id===assignment.template_version_id));if(!templates.length){notice.textContent=t.noTemplate;return}
   formDialog(assignment?t.reviewAssigned:t.recordReview,f=>{const chosen=field(f,t.template,select(templates.map(x=>[x.id,x.title+' · '+t.version+' '+x.revision])),true),holder=el('div'),rows=[];f.append(holder);const draw=()=>{rows.splice(0);holder.replaceChildren();const x=templates.find(y=>y.id===chosen.value);for(const i of x.items){const group=el('fieldset');group.append(el('legend',i.code+' · '+i.label));const result=field(group,t.result,select([['',t.chooseResult],['pass',t.pass],['fail',t.fail],...(!i.required?[['not_applicable',t.na]]:[])]),true),note=field(group,t.note,input('text','',500));rows.push({code:i.code,result,note});holder.append(group)}};chosen.addEventListener('change',draw);draw();return {chosen,rows,outcome:field(f,t.current,select(['pass','rework','reject'].map(k=>[k,t[k]])),true),note:field(f,t.note,input('text','',500),true)}},(v,p,key)=>api('POST',path(p,'deliverables/'+d.id+'/revisions/'+d.current_revision.id+'/reviews'),{expected_decision_no:d.current_review?.decision_no??0,outcome:v.outcome.value,checklist:v.rows.map(r=>({code:r.code,result:r.result.value,note:r.note.value})),note:v.note.value,template_version_id:v.chosen.value,...(assignment?{assignment_version:assignment.assignment_version}:{})},{idempotencyKey:key}))
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function deliverables(){
  const p=project,g=generation;panel.append(el('p',t.noRelease));
  const kpiHost=el('div'),sec=section(panel,t.deliverables);if(manager())sec.header.append(button(t.addDeliverable,addDeliverable));
  panel.insertBefore(kpiHost,sec.box);
  const filterHost=el('div'),content=el('div'),footer=el('div');sec.box.append(filterHost,content,footer);
  let loaded=[],cursor=null,docFilter='all';
  const dl=({en:{total:'Total deliverables',passed:'Passed',pending:'Pending / Not registered',attention:'Rework / Rejected'},ko:{total:'전체 성과품',passed:'검토 통과',pending:'검토 대기·미등록',attention:'재작업·반려'},vi:{total:'Tổng hồ sơ',passed:'Đạt',pending:'Chờ / Chưa đăng ký',attention:'Làm lại / Từ chối'}})[locale]??{total:'Total deliverables',passed:'Passed',pending:'Pending / Not registered',attention:'Rework / Rejected'};
  const rowOf=x=>{const actions=el('div');actions.className='execution-actions';if(x.current_revision)actions.append(button(t.source,()=>void openEvidence(x)),button(t.independentReview,()=>void managePeer(x)));if(manager()){actions.append(button(t.newRevision,()=>addRevision(x)));if(x.current_revision)actions.append(button(t.recordReview,()=>void recordReview(x)))}return [x.code,x.title,x.discipline,x.current_revision?.revision_label,badge(txt(x.review_state),x.review_state),actions]};
  const drawDocs=()=>{
   kpiHost.replaceChildren();filterHost.replaceChildren();content.replaceChildren();footer.replaceChildren();
   const passN=loaded.filter(x=>x.review_state==='pass').length;
   const pendN=loaded.filter(x=>['pending','not_registered'].includes(x.review_state)).length;
   const attnN=loaded.filter(x=>['rework','reject'].includes(x.review_state)).length;
   kpiGrid(kpiHost,[[dl.total,String(loaded.length)],[dl.passed,String(passN),null,'completed'],[dl.pending,String(pendN),null,'warning'],[dl.attention,String(attnN),null,attnN?'danger':'planned']]);
   filterPills(filterHost,[['all',allWord+' ('+loaded.length+')'],['pass',t.pass+' ('+passN+')'],['pending',t.pending+' ('+pendN+')'],['attention',dl.attention+' ('+attnN+')']],docFilter,k=>{docFilter=k;drawDocs()});
   const shown=loaded.filter(x=>docFilter==='all'||(docFilter==='pass'&&x.review_state==='pass')||(docFilter==='pending'&&['pending','not_registered'].includes(x.review_state))||(docFilter==='attention'&&['rework','reject'].includes(x.review_state)));
   if(shown.length)table(content,[t.code,t.name,t.discipline,t.revision,t.current,t.source],shown.map(rowOf));else content.append(el('p',t.empty));
   if(cursor){const more=button(t.more,async()=>{more.disabled=true;try{const r=await api('GET',path(p,'deliverables?limit=50&after='+encodeURIComponent(cursor)));if(disposed||g!==generation)return;loaded=[...loaded,...r.items];cursor=r.next_cursor;drawDocs()}catch{if(g===generation)content.replaceChildren(el('p',t.unavailable))}});footer.append(el('small',t.partial),more)}
  };
  try{const first=await api('GET',path(p,'deliverables?limit=50'));if(disposed||g!==generation)return;loaded=first.items;cursor=first.next_cursor;drawDocs()}catch{if(g===generation)content.append(el('p',t.unavailable));return}
  if(disposed||g!==generation)return;
  await listSection(panel,t.templates,'qa-templates',[t.name,t.discipline,t.version,t.edit],x=>[x.title,x.discipline,x.revision,manager()?button(t.editTemplate,()=>templateEditor(x)):null],h=>{if(manager())h.append(button(t.addTemplate,()=>templateEditor()))})
 }
 function addIssue(){formDialog(t.addIssue,f=>({name:field(f,t.name,input('text','',240),true),description:field(f,t.description,input('text','',2000)),kind:field(f,t.issueType,select(['issue','risk','rfi','nonconformity'].map(k=>[k,t[k]]))),severity:field(f,t.severity,select(['normal','low','high','critical'].map(k=>[k,t[k]]))),due:field(f,t.due,input('date'))}),(v,p,key)=>api('POST',path(p,'issues'),{title:v.name.value,description:v.description.value,kind:v.kind.value,severity:v.severity.value,owner_id:actorId,due_date:v.due.value||null,deliverable_revision_id:null,node_id:null,reason:v.name.value},{idempotencyKey:key}))}
 async function issues(){
  const p=project,g=generation;
  const il=({
   en:{detail:'Detail',close:'Close',total:'Total issues',active:'Open / In progress',high:'High / Critical',done:'Resolved / Verified',history:'Review & change history',update:'Update issue',resolution:'Resolution note',noDesc:'No description recorded.',raisedBy:'Raised by',noHistory:'No history recorded.',readOnly:'Read-only for your role or project state.',saved:'Issue updated.'},
   ko:{detail:'상세',close:'닫기',total:'전체 이슈',active:'미해결',high:'높음·매우 높음',done:'해결·검증',history:'검토·변경 이력',update:'이슈 상태·메모 갱신',resolution:'조치·해결 메모',noDesc:'등록된 상세 설명이 없습니다.',raisedBy:'등록자',noHistory:'변경 이력이 없습니다.',readOnly:'현재 권한 또는 프로젝트 상태에서 수정할 수 없습니다.',saved:'이슈를 갱신했습니다.'},
   vi:{detail:'Chi tiết',close:'Đóng',total:'Tổng vấn đề',active:'Đang mở',high:'Cao / Nghiêm trọng',done:'Đã xử lý / Xác minh',history:'Lịch sử xem xét',update:'Cập nhật vấn đề',resolution:'Ghi chú xử lý',noDesc:'Chưa có mô tả chi tiết.',raisedBy:'Người tạo',noHistory:'Chưa có lịch sử.',readOnly:'Chỉ đọc theo quyền hoặc trạng thái dự án.',saved:'Đã cập nhật vấn đề.'}
  })[locale]??{detail:'Detail',close:'Close',total:'Total issues',active:'Open / In progress',high:'High / Critical',done:'Resolved / Verified',history:'Review & change history',update:'Update issue',resolution:'Resolution note',noDesc:'No description recorded.',raisedBy:'Raised by',noHistory:'No history recorded.',readOnly:'Read-only for your role or project state.',saved:'Issue updated.'};
  const kpiHost=el('div'),detailHost=el('div'),sec=section(panel,t.issues);
  if(writable())sec.header.append(button(t.addIssue,addIssue));
  panel.insertBefore(kpiHost,sec.box);panel.insertBefore(detailHost,sec.box);
  const filterHost=el('div'),content=el('div'),footer=el('div');sec.box.append(filterHost,content,footer);
  let loaded=[],cursor=null,issueFilter='all',selectedIssue=null,roster=[];
  const [first,peopleRes]=await Promise.all([api('GET',path(p,'issues?limit=50')).catch(()=>null),api('GET',path(p,'people')).catch(()=>null)]);
  if(disposed||g!==generation)return;
  if(!first){content.append(el('p',t.unavailable));return}
  loaded=first.items;cursor=first.next_cursor;roster=peopleRes?.items??[];
  const memberName=id=>roster.find(r=>r.id===id)?.name??id??'—';

  async function renderDetail(issue){
   selectedIssue=issue;detailHost.replaceChildren();if(!issue)return;
   const box=el('section');box.className='st-issue-detail';box.dataset.issueDetail=issue.id;
   const head=el('div'),titleWrap=el('div');head.className='st-issue-detail-head';
   titleWrap.append(badge(txt(issue.kind),issue.kind),el('h3',issue.title));
   head.append(titleWrap,button(il.close,()=>{selectedIssue=null;detailHost.replaceChildren()}));
   const meta=el('div');meta.className='st-issue-meta';
   for(const [k,v] of [[t.state,badge(txt(issue.state),issue.state)],[t.severity,badge(txt(issue.severity),issue.severity)],[t.owner,memberName(issue.owner_id)],[t.due,issue.due_date??'—'],[il.raisedBy,memberName(issue.raised_by)],[t.version,'v'+issue.revision]]){
    const cell=el('div');cell.append(el('small',k));const val=el('strong');if(v instanceof Node)val.append(v);else val.textContent=v;cell.append(val);meta.append(cell);
   }
   const desc=el('div',issue.description?.trim()?issue.description:il.noDesc);desc.className='st-issue-desc';
   const split=el('div');split.className='st-issue-grid';
   const histWrap=el('div'),formWrap=el('div');
   histWrap.append(el('h4',il.history));
   const histList=el('ul');histList.className='st-issue-history';histList.append(el('li',t.loading));histWrap.append(histList);

   const isMgr=manager();
   const canMemberEdit=writable()&&!isMgr&&(actorId===issue.owner_id||actorId===issue.raised_by)&&!['verified','cancelled'].includes(issue.state);
   const transitions={open:['open','in_progress','resolved','cancelled'],in_progress:['open','in_progress','resolved','cancelled'],resolved:['resolved','in_progress','verified','cancelled'],verified:['in_progress'],cancelled:['open']};
   const allowedStates=(transitions[issue.state]??[]).filter(s=>isMgr||!['verified','cancelled'].includes(s));
   if((isMgr||canMemberEdit)&&allowedStates.length){
    const form=el('form');form.className='st-issue-form';
    const row1=el('div');row1.className='st-issue-form-row';
    const stSel=field(row1,t.state,selected(allowedStates.map(s=>[s,txt(s)]),issue.state));
    const sevSel=field(row1,t.severity,selected(['low','normal','high','critical'].map(s=>[s,txt(s)]),issue.severity));
    sevSel.disabled=!isMgr;
    const row2=el('div');row2.className='st-issue-form-row';
    const ownerOpts=[['',t.none],...roster.map(r=>[r.id,r.name])];
    if(issue.owner_id&&!ownerOpts.some(([id])=>id===issue.owner_id))ownerOpts.push([issue.owner_id,memberName(issue.owner_id)]);
    const ownSel=field(row2,t.owner,selected(ownerOpts,issue.owner_id??''));ownSel.disabled=!isMgr;
    const dueIn=field(row2,t.due,input('date',issue.due_date??''));dueIn.disabled=!isMgr;
    const resNote=field(form,il.resolution,area(issue.resolution_note??'',1000));
    const why=field(form,t.reason,input('text','',500),true);
    const err=el('p');err.setAttribute('role','alert');
    const save=el('button',t.save);save.type='submit';save.className='st-btn-primary';
    const syncRes=()=>{const need=['resolved','verified'].includes(stSel.value);resNote.required=need;resNote.parentElement.hidden=!need&&!issue.resolution_note};
    stSel.addEventListener('change',syncRes);syncRes();
    let op=newOpId();form.addEventListener('input',()=>{op=newOpId();err.textContent=''});
    form.addEventListener('submit',async e=>{
     e.preventDefault();if(save.disabled||disposed||g!==generation)return;
     const needRes=['resolved','verified'].includes(stSel.value);
     if(needRes&&!resNote.value.trim()){err.textContent=il.resolution;return}
     save.disabled=true;err.textContent=t.loading;
     try{
      const updated=await api('PATCH',path(p,'issues/'+issue.id),{expected_revision:issue.revision,title:issue.title,description:issue.description??'',severity:isMgr?sevSel.value:issue.severity,owner_id:isMgr?(ownSel.value||null):issue.owner_id,due_date:isMgr?(dueIn.value||null):issue.due_date,state:stSel.value,resolution_note:needRes?resNote.value.trim():null,reason:why.value.trim()},{idempotencyKey:op});
      if(disposed||g!==generation)return;
      loaded=loaded.map(x=>x.id===updated.id?updated:x);
      drawIssues();await renderDetail(updated);notice.textContent=il.saved;
     }catch{if(!disposed&&g===generation){err.textContent=t.unavailable;save.disabled=false}}
    });
    form.prepend(el('h4',il.update),row1,row2);form.append(err,save);formWrap.append(form);
   }else formWrap.append(el('p',il.readOnly));

   split.append(histWrap,formWrap);box.append(head,meta,desc,split);detailHost.append(box);
   try{
    const h=await api('GET',path(p,'issues/'+issue.id+'/history?limit=20'));
    if(disposed||g!==generation||selectedIssue?.id!==issue.id)return;
    histList.replaceChildren();
    if(!h.items?.length){histList.append(el('li',il.noHistory));return}
    for(const v of h.items){
     const li=el('li'),topRow=el('div');topRow.className='st-issue-history-head';
     topRow.append(el('strong','v'+v.revision+' · '+memberName(v.actor_id)),badge(txt(v.state),v.state),el('small',v.recorded_at?new Date(v.recorded_at).toLocaleString(locale):''));
     li.append(topRow,el('span',v.reason));
     if(v.resolution_note)li.append(el('small',il.resolution+': '+v.resolution_note));
     histList.append(li);
    }
   }catch{if(!disposed&&g===generation&&selectedIssue?.id===issue.id)histList.replaceChildren(el('li',t.unavailable))}
  }

  const drawIssues=()=>{
   kpiHost.replaceChildren();filterHost.replaceChildren();content.replaceChildren();footer.replaceChildren();
   const openN=loaded.filter(x=>['open','in_progress'].includes(x.state)).length;
   const highN=loaded.filter(x=>['high','critical'].includes(x.severity)&&!['resolved','verified','cancelled'].includes(x.state)).length;
   const doneN=loaded.filter(x=>['resolved','verified'].includes(x.state)).length;
   kpiGrid(kpiHost,[[il.total,String(loaded.length)],[il.active,String(openN),null,'progress'],[il.high,String(highN),null,highN?'danger':'planned'],[il.done,String(doneN),null,'completed']]);
   filterPills(filterHost,[['all',allWord+' ('+loaded.length+')'],['open',il.active+' ('+openN+')'],['high',il.high+' ('+highN+')'],['done',il.done+' ('+doneN+')']],issueFilter,k=>{issueFilter=k;drawIssues()});
   const shown=loaded.filter(x=>issueFilter==='all'||(issueFilter==='open'&&['open','in_progress'].includes(x.state))||(issueFilter==='high'&&['high','critical'].includes(x.severity)&&!['resolved','verified','cancelled'].includes(x.state))||(issueFilter==='done'&&['resolved','verified'].includes(x.state)));
   if(shown.length)table(content,[t.name,t.issueType,t.severity,t.owner,t.due,t.state,il.detail],shown.map(x=>{const titleBtn=button(x.title,()=>void renderDetail(x));titleBtn.className='rea-link';return [titleBtn,txt(x.kind),badge(txt(x.severity),x.severity),memberName(x.owner_id),x.due_date,badge(txt(x.state),x.state),button(il.detail,()=>void renderDetail(x))]}));
   else content.append(el('p',t.empty));
   if(cursor){const more=button(t.more,async()=>{more.disabled=true;try{const r=await api('GET',path(p,'issues?limit=50&after='+encodeURIComponent(cursor)));if(disposed||g!==generation)return;loaded=[...loaded,...r.items];cursor=r.next_cursor;drawIssues()}catch{if(g===generation)content.replaceChildren(el('p',t.unavailable))}});footer.append(el('small',t.partial),more)}
  };
  drawIssues();
 }
 function workAction(x,state){formDialog(t.confirm,f=>({reason:field(f,t.reason,input('text','',500),true),minutes:['draft','planned'].includes(state)?field(f,t.minutes,input('number',x.minutes),true):null,note:['draft','planned'].includes(state)?field(f,t.note,input('text',x.note,500)):null}),(v,p,key)=>api('PATCH',path(p,'work-records/'+x.id),{expected_revision:x.revision,minutes:v.minutes?Number(v.minutes.value):x.minutes,note:v.note?v.note.value:x.note,state,reason:v.reason.value},{idempotencyKey:key}))}
 function createWork(phases,roster){
  formDialog(t.addWork,f=>{
   const kind=field(f,t.issueType,select(manager()?[['actual',t.actual],['allocation',t.allocation]]:[['actual',t.actual]]));
   const person=field(f,t.person,select([[actorId,roster.find(x=>x.id===actorId)?.name??actorId]]));
   kind.addEventListener('change',()=>{person.replaceChildren(...(kind.value==='allocation'?roster.map(x=>option(x.id,x.name)):[option(actorId,roster.find(x=>x.id===actorId)?.name??actorId)]))});
   const minutes=field(f,t.minutes,input('number'),true);minutes.min='1';minutes.max='1440';minutes.step='1';
   return {kind,person,phase:field(f,t.phase,select(phases.map(x=>[x.id,x.name])),true),date:field(f,t.workDate,input('date',day),true),minutes,note:field(f,t.note,input('text','',500))}
  },(v,p,key)=>api('POST',path(p,'work-records'),{phase_id:v.phase.value,person_id:v.person.value,work_date:v.date.value,kind:v.kind.value,minutes:Number(v.minutes.value),note:v.note.value,reason:v.kind.value==='allocation'?t.allocation:t.actual},{idempotencyKey:key}))
 }
 async function people(){
  const p=project,g=generation,bar=el('div');bar.className='execution-actions';const d=input('date',day);d.setAttribute('aria-label',t.workDate);d.addEventListener('change',()=>{if(d.value){day=d.value;void render()}});bar.append(el('span',project.role==='manager'?t.managerTime:t.myTime),d);panel.append(bar);
  const phases=[],roster=[];
  try{const f=await api('GET',path(p,'phases?limit=50'));phases.push(...f.items);if(project.role==='manager'){const r=await api('GET',path(p,'people'));roster.push(...r.items)}}
  catch(e){if(g===generation)panel.append(el('p',t.unavailable));return}
  if(disposed||g!==generation||project.id!==p.id)return;
  const phaseNames=new Map(phases.map(x=>[x.id,x.name])),personNames=new Map(roster.map(x=>[x.id,x.name]));
  const kpiHost=el('div'),sec=section(panel,t.people);if(writable()&&phases.length)sec.header.append(button(t.addWork,()=>createWork(phases,roster)));
  panel.insertBefore(kpiHost,sec.box);
  const filterHost=el('div'),content=el('div'),footer=el('div');sec.box.append(filterHost,content,footer);
  const queryPath='work-records?startDate='+encodeURIComponent(day)+'&endDateExclusive='+encodeURIComponent(nextDate(day,7));
  let loaded=[],cursor=null,workFilter='all';
  const fmtH=m=>(m/60).toFixed(1)+' h';
  const pl=({en:{members:'Team / Records',planned:'Planned allocation',approved:'Approved actual',submitted:'Pending approval'},ko:{members:'인원 · 기록',planned:'계획 배치',approved:'승인 실적',submitted:'승인 대기'},vi:{members:'Nhân sự · Bản ghi',planned:'Phân bổ kế hoạch',approved:'Thực tế đã duyệt',submitted:'Chờ duyệt'}})[locale]??{members:'Team / Records',planned:'Planned allocation',approved:'Approved actual',submitted:'Pending approval'};
  const rowOf=x=>{
   const actions=el('div');actions.className='execution-actions';actions.append(el('span',x.note));
   if(x.kind==='actual'&&x.activity){
    const labels=({ko:['청구 가능','비청구','휴가 제외','간접 공수','미분류'],vi:['Tính phí','Không tính phí','Loại giờ nghỉ','Giờ chung','Chưa phân loại']})[locale]??['Billable','Non-billable','Leave excluded','Overhead','Unclassified'];
    const flag=x.work_category==='overhead'?x.exclude_leave:x.activity_billable;
    actions.append(el('span',x.activity+' · '+labels[flag==null?4:(x.work_category==='overhead'?2:0)+(flag?0:1)]))
   }
   if(manager()&&x.kind==='allocation'){if(x.state==='planned')actions.append(button(t.edit,()=>workAction(x,'planned')),button(t.cancel,()=>workAction(x,'cancelled')));else if(x.state==='cancelled')actions.append(button(t.reactivate,()=>workAction(x,'planned')))}if(writable()&&x.kind==='actual'){
    if(x.person_id===actorId&&['draft','returned'].includes(x.state)){actions.append(button(t.edit,()=>workAction(x,'draft')),button(t.submit,()=>workAction(x,'submitted')))}
    if(manager()&&x.person_id!==actorId&&x.state==='submitted')actions.append(button(t.approve,()=>workAction(x,'approved')),button(t.return,()=>workAction(x,'returned')));
    if(manager()&&x.person_id!==actorId&&x.state==='approved')actions.append(button(t.return,()=>workAction(x,'returned')))
   }
   return [x.work_date,personNames.get(x.person_id)??x.person_id,phaseNames.get(x.phase_id)??x.phase_id,txt(x.kind),x.minutes,badge(txt(x.state),x.state),actions]
  };
  const drawWork=()=>{
   kpiHost.replaceChildren();filterHost.replaceChildren();content.replaceChildren();footer.replaceChildren();
   const planMin=loaded.filter(x=>x.kind==='allocation'&&x.state==='planned').reduce((n,x)=>n+Number(x.minutes||0),0);
   const apprMin=loaded.filter(x=>x.kind==='actual'&&x.state==='approved').reduce((n,x)=>n+Number(x.minutes||0),0);
   const subN=loaded.filter(x=>x.kind==='actual'&&x.state==='submitted').length;
   kpiGrid(kpiHost,[[pl.members,(roster.length?roster.length+' / ':'')+loaded.length],[pl.planned,fmtH(planMin),null,'planned'],[pl.approved,fmtH(apprMin),null,'completed'],[pl.submitted,String(subN),null,subN?'warning':'planned']]);
   filterPills(filterHost,[['all',allWord+' ('+loaded.length+')'],['allocation',t.allocation],['actual',t.actual],['submitted',t.submitted+' ('+subN+')'],['approved',t.approved]],workFilter,k=>{workFilter=k;drawWork()});
   const shown=loaded.filter(x=>workFilter==='all'||(workFilter==='allocation'&&x.kind==='allocation')||(workFilter==='actual'&&x.kind==='actual')||(workFilter==='submitted'&&x.state==='submitted')||(workFilter==='approved'&&x.state==='approved'));
   if(shown.length)table(content,[t.workDate,t.person,t.phase,t.issueType,t.minutes,t.state,t.note],shown.map(rowOf));else content.append(el('p',t.empty));
   if(cursor){const more=button(t.more,async()=>{more.disabled=true;try{const r=await api('GET',path(p,queryPath+'&limit=50&after='+encodeURIComponent(cursor)));if(disposed||g!==generation)return;loaded=[...loaded,...r.items];cursor=r.next_cursor;drawWork()}catch{if(g===generation)content.replaceChildren(el('p',t.unavailable))}});footer.append(el('small',t.partial),more)}
  };
  try{const first=await api('GET',path(p,queryPath+'&limit=50'));if(disposed||g!==generation)return;loaded=first.items;cursor=first.next_cursor;drawWork()}catch{if(g===generation)content.append(el('p',t.unavailable))}
 }
 const financeTabs=['management','financials','profit','financeDrafts'];
 let unwatchFinance=()=>{};
 function watchFinance(g,p,{reader=false,recheck=false,clearBudget}={}){
  const endpoint=path(p,enableManagement?'management/finance-access':'contract-drafts?limit=1');
  const deniedNotice=tab==='financeDrafts'?t.unavailable:mText.financeNote;
  let pending=null,queued=false,stopped=false,canWrite=reader?false:undefined;
  const active=()=>!stopped&&!disposed&&generation===g&&p===project;
  const accessDenied=error=>error?.status===401||error?.status===403;
  function revoke(error){
   if(!active())return;
   unwatchFinance();
   if(clearBudget){clearBudget();return}
   generation++;closeDialog();selectedLedger=null;
   panel.replaceChildren(el('p',accessDenied(error)?deniedNotice:t.unavailable),button(t.refresh,()=>void render()))
  }
  function downgrade(){
   // render synchronously retires this generation, including inline forms and downloads.
   // Keep the ledger selection, and never restore writes from a stale data response.
   void render(null,{reader:true,recheck:queued})
  }
  async function check(){
   do{
    queued=false;
    try{
     const access=await api('GET',endpoint);
     if(!active())return;
     if(typeof access?.can_write!=='boolean')throw Error();
     if(!clearBudget&&!access.can_write&&canWrite!==false){downgrade();return}
    }catch(error){revoke(error);return}
   }while(queued&&active()&&!document.hidden)
  }
  function verify(){
   if(!active()||document.hidden)return;
   // Keep one trailing check for focus/visibility changes. Timer ticks can wait.
   if(pending){queued=true;return}
   pending=check().finally(()=>{pending=null})
  }
  const timer=setInterval(()=>{if(!pending)verify()},30000);
  window.addEventListener('focus',verify);document.addEventListener('visibilitychange',verify);
  unwatchFinance=()=>{
   stopped=true;clearInterval(timer);window.removeEventListener('focus',verify);
   document.removeEventListener('visibilitychange',verify);unwatchFinance=()=>{}
  };
  if(recheck)verify();
  return async function financeRequest(method,url,...args){
   if(!active())throw Error('Inactive finance view');
   // Phase ordering has independent project-manager authority.
   if(method!=='GET'||url===path(p,'phases/order'))return api(method,url,...args);
   let data;
   try{data=await api(method,url,...args)}
   catch(error){
    // Copy previews require write permission even though the request is a GET.
    if(error?.status===403&&url.startsWith(path(p,'master-data/team-copy/')))verify();
    else if(accessDenied(error))revoke(error);
    throw error
   }
   // Exports and monthly CSVs must wait for the entire outstanding access check.
   while(active()&&pending)await pending;
   if(!active())throw Error('Inactive finance view');
   if(data?.can_write===false&&canWrite===true){downgrade();throw Error('Finance permission changed')}
   if(typeof data?.can_write==='boolean')canWrite??=data.can_write;
   if(canWrite===false&&(data?.can_write||data?.can_save))return {...data,can_write:false,can_save:false};
   return data
  }
 }
 async function render(portfolioReturn=null,financeState){
  unwatchFinance();
  const g=++generation;
  lastFocus=null;
  if(pendingPostRender&&pendingPostRender.generation!==g)pendingPostRender=null;
  closeDialog();panel.replaceChildren();for(const k of tabs)navButtons[k].setAttribute('aria-pressed',String(tab===k));
  if(guidedWorkspace){const global=reaTabs.includes(tab),canManage=projects.some(p=>p.role==='manager'&&!p.archived_at);drawAreas();for(const [k,b] of Object.entries(reaButtons)){b.setAttribute('aria-pressed',String(tab===k));b.hidden=['reservations','review'].includes(k)&&!canManage}nav.hidden=global;chooser.hidden=global;heading.textContent=global?(monograph?shellText[viewLabel(tab,reaState.portfolioView)]:reaText[tab]):project?.name??t.title;drawProjects();
   if(global){notice.textContent='';if(enableMaster&&masterAdmin&&['firmClients','firmConsultants','firmRoles'].includes(tab)){const ui=masterUI(g);try{if(tab==='firmRoles')await ui.roles(panel);else await ui.directory(panel,tab==='firmClients'?'client':'consultant');finishRender(g)}catch{if(!disposed&&g===generation)panel.replaceChildren(el('p',t.unavailable))}return}if(tab==='firmUtilization'){const anchor=projects.find(x=>!x.archived_at);if(!enableWorkforce||!enableIntake||!anchor){panel.append(el('p',t.unavailable));finishRender(g);return}try{await drawMonthlyUtilization(panel,{api,path:path(anchor,'utilization'),locale,localDate,state:reaState,table,isValid:()=>!disposed&&g===generation});finishRender(g)}catch{if(!disposed&&g===generation)panel.replaceChildren(el('p',t.unavailable))}return}if(tab==='staffPeople'){if(project?.archived_at)project=projects.find(x=>!x.archived_at)??project;if(!project){panel.append(el('p',shellText.projectRequired));finishRender(g);return}panel.append(el('p',shellText.notFirm));try{await workforce();finishRender(g)}catch{if(!disposed&&g===generation){panel.replaceChildren(el('p',t.unavailable));if(workforceScope!=='own')panel.append(button(t.ownWorkforce,()=>{workforceScope='own';void render()}))}}return}if(['reservations','review'].includes(tab)&&!canManage){panel.append(el('p',reaText.managerOnly));finishRender(g);return}
    const views=createReaWorkflows({api,actorId,locale,localDate,enableManagement,shellNavigation:monograph,state:reaState,openProject:chooseProject,openTemplate:useTemplate,enableMaster,enableIntake,openDetail:switchTab,getProjects:()=>projects,getProject:()=>project,refresh:()=>void render(),openDialog:d=>{closeDialog();dialog=d;root.append(d);d.showModal()},closeDialog,isValid:()=>!disposed&&g===generation});
    const currentViewButton=()=>operations.querySelector('[aria-pressed="true"]');
    try{
     if(portfolioReturn){
      await views.portfolio(panel,portfolioReturn,()=>{
       main.scrollTop=portfolioReturn.mainTop;root.scrollTop=portfolioReturn.rootTop;
       return currentViewButton()
      })
     }else await views[tab](panel);
     finishRender(g)
    }catch{
     if(!disposed&&g===generation){
      panel.replaceChildren(el('p',t.unavailable));
      if(portfolioReturn){
       delete reaState.portfolioSelection;
       if(document.activeElement===document.body)currentViewButton()?.focus()
      }
     }
    }return}
  }
  notice.textContent=project?.archived_at?t.archived:'';if(!project){panel.append(el('p',guidedWorkspace?t.noProjects:t.noProject));finishRender(g);return}
  const request=financeTabs.includes(tab)?watchFinance(g,project,financeState):api;
  const managementUI=enableManagement?createManagementUI({locale,localDate,api:request,path,project,formDialog,field,input,select,area,section,table,panel,isValid:()=>!disposed&&g===generation,refresh:()=>void render(),manager,root,openDialog:d=>{closeDialog();dialog=d;root.append(d);d.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});d.showModal()},closeDialog}):null;
  try{await ({dashboard,work,profile,plan,reference,deliverables,packets,issues,people,weekly,workforce,sources,meetingLinks,financeDrafts:()=>financeDrafts(request),management:async()=>{let configured=false;if(enableMaster){try{configured=await masterUI(g,request).feePlan(panel,project)}catch{if(!disposed&&g===generation)panel.append(el('p',t.unavailable))}}if(!disposed&&g===generation)await managementUI?.financial(monograph?'budget':'all',{readOnlyBudget:configured})},profit:()=>managementUI?.financial('profit'),financials:()=>managementUI?.financial('financials'),parties:async()=>{if(enableMaster){try{await masterUI(g).linked(panel,project)}catch{if(!disposed&&g===generation)panel.append(el('p',t.unavailable))}}if(!disposed&&g===generation)await managementUI?.parties()}}[tab])();finishRender(g)}catch(e){if(!disposed&&g===generation){panel.replaceChildren(el('p',t.unavailable));if(tab==='workforce'&&workforceScope!=='own')panel.append(button(t.ownWorkforce,()=>{workforceScope='own';void render()}));if(tab==='financeDrafts'&&selectedLedger)panel.append(button(t.backContracts,()=>{selectedLedger=null;void render()}))}}
 }
 function retryRegistrationSetup(request){
  if(!request?.registered||disposed)return;
  const retry=button(registrationLabels.retry,()=>{
   if(disposed||retry.disabled)return;
   retry.disabled=true;requestedProject=request;void loadProjects()
  });
  notice.replaceChildren(el('span',registrationLabels.saved+' '),retry)
 }
 const validIsoDate=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
 const validIsoMonth=v=>typeof v==='string'&&/^\d{4}-\d{2}$/.test(v);
 const nonNeg=v=>Number.isFinite(v)&&v>=0?v:0;
 const isInside=(container,node)=>{if(!container||!node)return false;if(typeof container.contains==='function')return container.contains(node);for(let cur=node;cur;cur=cur.parentElement??cur.parent)if(cur===container)return true;return false};
 const cloneReturn=r=>r&&typeof r==='object'?{view:['gantt','milestones','tasks','templates','archive'].includes(r.view)?r.view:'gantt',id:typeof r.id==='string'?r.id:null,key:typeof r.key==='string'?r.key:null,top:nonNeg(r.top),left:nonNeg(r.left),rootTop:nonNeg(r.rootTop),mainTop:nonNeg(r.mainTop)}:null;
 let lastFocus=null;
 const focusDescriptor=node=>{
  if(!isInside(root,node))return null;
  if(node.dataset?.projectId)return {kind:'project',id:node.dataset.projectId};
  if((node.tagName??node.tag??'').toLowerCase()==='input'&&node.type==='search')return {kind:'search',sidebar:node===search};
  if(node.dataset?.reaView)return {kind:'reaView',view:node.dataset.reaView,portfolioView:node.dataset.portfolioView??null};
  return null;
 };
 const onFocusIn=e=>{if(isInside(root,e?.target))lastFocus=focusDescriptor(e.target)};
 root.addEventListener?.('focusin',onFocusIn);
 function finishRender(g){
  if(disposed||g!==generation||!directoryLoaded)return;
  ready=true;
  lastValidSnapshot=null;
  const post=pendingPostRender&&pendingPostRender.generation===g?pendingPostRender:null;
  pendingPostRender=null;
  if(!post)return;
  if(post.scroll){
   root.scrollTop=post.scroll.rootTop;
   sidebar.scrollTop=post.scroll.sidebarTop;
   main.scrollTop=post.scroll.mainTop;
   list.scrollTop=post.scroll.listTop;
   const inner=panel.querySelector?.('.mono-gantt-wrap, .rea-grid-wrap')??null;
   if(inner){inner.scrollTop=post.scroll.panelTop;inner.scrollLeft=post.scroll.panelLeft}
  }
  if(post.focus&&typeof document!=='undefined'){
   const active=document.activeElement;
   if(!active||active===document.body||active.id==='nav-projects'){
    let focusTarget=null;
    if(post.focus.kind==='project'&&post.focus.id){
     focusTarget=[...(panel.querySelectorAll?.('[data-project-id]')??[])].find(x=>x.dataset?.projectId===post.focus.id)
      ??[...(list.querySelectorAll?.('[data-project-id]')??[])].find(x=>x.dataset?.projectId===post.focus.id)
      ??null;
    }else if(post.focus.kind==='search'){
     focusTarget=post.focus.sidebar?search:(panel.querySelector?.('input[type="search"]')??null);
    }else if(post.focus.kind==='reaView'&&post.focus.view){
     focusTarget=[...(operations.querySelectorAll?.('[data-rea-view]')??[])].find(x=>x.dataset?.reaView===post.focus.view&&(!post.focus.portfolioView||x.dataset?.portfolioView===post.focus.portfolioView))??null;
    }
    if(!focusTarget)focusTarget=operations.querySelector?.('[aria-pressed="true"]')??null;
    if(focusTarget&&focusTarget.isConnected&&typeof focusTarget.focus==='function')focusTarget.focus({preventScroll:true});
   }
  }
 }
 function snapshotState(){
  if(disposed||accessRevoked)return null;
  if(!ready)return lastValidSnapshot;
  const inner=panel.querySelector?.('.mono-gantt-wrap, .rea-grid-wrap')??null;
  const active=typeof document!=='undefined'?document.activeElement:null;
  const focus=isInside(root,active)?focusDescriptor(active):lastFocus;
  const cloneStringMap=obj=>{
   if(!obj||typeof obj!=='object')return {};
   const out={};
   for(const [k,v] of Object.entries(obj))if(Array.isArray(v))out[k]=v.filter(x=>typeof x==='string');
   return out;
  };
  return {
   actorId,
   tab,
   projectId:project?.id??null,
   day,
   search:guidedWorkspace?search.value:'',
   scope:guidedWorkspace?scope.value:'active',
   rea:{
    portfolioView:reaState.portfolioView??'gantt',
    timelineQuery:typeof reaState.timelineQuery==='string'?reaState.timelineQuery:'',
    timelineFilter:reaState.timelineFilter??'active',
    timelineStart:reaState.timelineStart??null,
    timelineScale:reaState.timelineScale??null,
    fitMonths:Number.isInteger(reaState.fitMonths)&&reaState.fitMonths>=0?reaState.fitMonths:0,
    week:reaState.week??null,
    timeWeek:reaState.timeWeek??null,
    month:reaState.month??null,
    reviewState:reaState.reviewState??'submitted',
    staffDetailId:typeof reaState.staffDetailId==='string'?reaState.staffDetailId:null,
    staffQuery:typeof reaState.staffQuery==='string'?reaState.staffQuery:'',
    staffFilter:reaState.staffFilter??'all',
    staffExpanded:cloneStringMap(reaState.staffExpanded),
    timeAdded:cloneStringMap(reaState.timeAdded),
    timeActivityExpanded:Array.isArray(reaState.timeActivityExpanded)?reaState.timeActivityExpanded.filter(x=>typeof x==='string'):[],
    utilMonth:reaState.utilMonth??null,
    utilCount:Number.isInteger(reaState.utilCount)?reaState.utilCount:null,
    utilPreset:reaState.utilPreset??null,
    utilScope:reaState.utilScope??null,
    portfolioReturn:cloneReturn(reaState.portfolioReturn),
    portfolioSelection:cloneReturn(reaState.portfolioSelection)
   },
   scroll:{
    rootTop:nonNeg(root.scrollTop),
    sidebarTop:nonNeg(sidebar.scrollTop),
    mainTop:nonNeg(main.scrollTop),
    listTop:nonNeg(list.scrollTop),
    panelTop:nonNeg(inner?.scrollTop),
    panelLeft:nonNeg(inner?.scrollLeft)
   },
   focus
  };
 }
 function applyRestoredState(restore){
  if(!restore||restore.actorId!==actorId)return {scroll:null,focus:null};
  const projectIds=new Set(projects.map(x=>x.id));
  const activeIds=new Set(projects.filter(x=>!x.archived_at).map(x=>x.id));
  const managedActiveIds=new Set(projects.filter(x=>x.role==='manager'&&!x.archived_at).map(x=>x.id));
  const canManage=managedActiveIds.size>0;
  if(validIsoDate(restore.day))day=restore.day;
  if(guidedWorkspace){
   if(typeof restore.search==='string')search.value=restore.search;
   if(['active','all','archived'].includes(restore.scope))scope.value=restore.scope;
  }
  const rs=restore.rea&&typeof restore.rea==='object'?restore.rea:{};
  if(['gantt','milestones','tasks','templates','archive'].includes(rs.portfolioView))reaState.portfolioView=rs.portfolioView;
  if(typeof rs.timelineQuery==='string')reaState.timelineQuery=rs.timelineQuery;
  if(['active','all','managed','attention'].includes(rs.timelineFilter))reaState.timelineFilter=rs.timelineFilter;
  if(validIsoDate(rs.timelineStart))reaState.timelineStart=rs.timelineStart;
  if(['day','week','month'].includes(rs.timelineScale))reaState.timelineScale=rs.timelineScale;
  if(Number.isInteger(rs.fitMonths)&&rs.fitMonths>=0)reaState.fitMonths=rs.fitMonths;
  if(validIsoDate(rs.week))reaState.week=rs.week;
  if(validIsoDate(rs.timeWeek))reaState.timeWeek=rs.timeWeek;
  if(validIsoDate(rs.month))reaState.month=rs.month;
  if(['submitted','approved','returned','all'].includes(rs.reviewState))reaState.reviewState=rs.reviewState;
  if(typeof rs.staffQuery==='string')reaState.staffQuery=rs.staffQuery;
  if(['all','active','empty'].includes(rs.staffFilter))reaState.staffFilter=rs.staffFilter;
  if(validIsoMonth(rs.utilMonth))reaState.utilMonth=rs.utilMonth;
  if(Number.isInteger(rs.utilCount)&&rs.utilCount>=1&&rs.utilCount<=12)reaState.utilCount=rs.utilCount;
  if(['custom','3','6','12'].includes(rs.utilPreset))reaState.utilPreset=rs.utilPreset;
  if(['own','granted','organization'].includes(rs.utilScope))reaState.utilScope=rs.utilScope;
  reaState.staffDetailId=typeof rs.staffDetailId==='string'&&managedActiveIds.has(rs.staffDetailId)?rs.staffDetailId:null;
  const expanded={};
  if(rs.staffExpanded&&typeof rs.staffExpanded==='object'){
   for(const [id,phases] of Object.entries(rs.staffExpanded))if(managedActiveIds.has(id)&&Array.isArray(phases))expanded[id]=phases.filter(x=>typeof x==='string');
  }
  reaState.staffExpanded=expanded;
  const added={};
  if(rs.timeAdded&&typeof rs.timeAdded==='object'){
   for(const [wk,entries] of Object.entries(rs.timeAdded)){
    if(!validIsoDate(wk)||!Array.isArray(entries))continue;
    const kept=entries.filter(x=>typeof x==='string'&&activeIds.has(x.split('/')[0]));
    if(kept.length)added[wk]=kept;
   }
  }
  reaState.timeAdded=added;
  if(Array.isArray(rs.timeActivityExpanded))reaState.timeActivityExpanded=rs.timeActivityExpanded.filter(x=>typeof x==='string'&&activeIds.has(x.split('/')[0]));
  const ret=cloneReturn(rs.portfolioReturn);
  if(ret?.id&&projectIds.has(ret.id))reaState.portfolioReturn=ret;else delete reaState.portfolioReturn;
  const sel=cloneReturn(rs.portfolioSelection);
  if(sel?.id&&projectIds.has(sel.id))reaState.portfolioSelection=sel;else delete reaState.portfolioSelection;
  const restoredTab=typeof restore.tab==='string'?restore.tab:null;
  const restoredProject=typeof restore.projectId==='string'?projects.find(x=>x.id===restore.projectId)??null:null;
  let routeValid=false;
  if(guidedWorkspace&&restoredTab&&reaTabs.includes(restoredTab)){
   const allowed=
    (['reservations','review'].includes(restoredTab)?canManage:true)&&
    (restoredTab==='firmRoles'?enableMaster&&masterAdmin:true)&&
    (restoredTab==='firmUtilization'?enableWorkforce&&enableIntake&&activeIds.size>0:true)&&
    (restoredTab==='staffPeople'?enableWorkforce:true);
   if(allowed){
    tab=restoredTab;
    project=restoredTab==='reservations'&&reaState.staffDetailId?(projects.find(x=>x.id===reaState.staffDetailId)??null):(restoredProject??projects.find(x=>!x.archived_at)??projects[0]??null);
    routeValid=restoredTab!=='reservations'||!rs.staffDetailId||reaState.staffDetailId===rs.staffDetailId;
    if(restoredTab==='reservations'&&rs.staffDetailId&&!reaState.staffDetailId){reaState.staffQuery='';reaState.staffFilter='all'}
   }else{
    tab='portfolio';reaState.portfolioView='gantt';reaState.staffDetailId=null;reaState.staffQuery='';reaState.staffFilter='all';
    project=restoredProject??projects.find(x=>!x.archived_at)??projects[0]??null;
   }
  }else if(restoredTab&&tabs.includes(restoredTab)){
   if(restoredProject){
    project=restoredProject;tab=restoredTab;routeValid=true;
   }else{
    project=projects.find(x=>!x.archived_at)??projects[0]??null;
    tab=guidedWorkspace?'portfolio':'plan';
    if(guidedWorkspace){reaState.portfolioView='gantt';reaState.timelineQuery='';reaState.timelineFilter='active';search.value='';scope.value='active'}
    reaState.staffDetailId=null;
    delete reaState.portfolioReturn;delete reaState.portfolioSelection;
   }
  }else{
   project=restoredProject??projects.find(x=>!x.archived_at)??projects[0]??null;
   tab=guidedWorkspace?'portfolio':'plan';
  }
  return {
   scroll:routeValid&&restore.scroll&&typeof restore.scroll==='object'?{rootTop:nonNeg(restore.scroll.rootTop),sidebarTop:nonNeg(restore.scroll.sidebarTop),mainTop:nonNeg(restore.scroll.mainTop),listTop:nonNeg(restore.scroll.listTop),panelTop:nonNeg(restore.scroll.panelTop),panelLeft:nonNeg(restore.scroll.panelLeft)}:null,
   focus:routeValid&&restore.focus&&typeof restore.focus==='object'?restore.focus:null
  };
 }
 async function loadProjects(){
  unwatchFinance();
  if(ready&&!accessRevoked&&!disposed)lastValidSnapshot=snapshotState();
  ready=false;pendingPostRender=null;
  const g=++generation;closeDialog();panel.replaceChildren(el('p',t.loading));
  try{const [r,registration]=await Promise.all([api('GET','/api/projects'),enableMaster?api('GET','/api/projects/registration').catch(()=>null):Promise.resolve(null)]);if(disposed||g!==generation)return;accessRevoked=false;directoryLoaded=true;masterAdmin=enableMaster&&registration?.can_create===true;if(add)add.disabled=false;projects=r.projects;const request=requestedProject;requestedProject=null;const restore=request?null:pendingState;pendingState=null;let restored={scroll:null,focus:null};const target=request?projects.find(x=>x.id===request.id):null,prior=project?.id;if(restore){restored=applyRestoredState(restore)}else{project=target??projects.find(x=>x.id===prior)??projects.find(x=>!x.archived_at)??projects[0]??null;if(target&&guidedWorkspace)tab=request.registered||request.start==='template'||request.start==='manual'&&enableIntake?'dashboard':request.start==='contract_review'&&enableIntake?'management':'plan'}chooser.replaceChildren(...projects.map(x=>option(x.id,x.code+' · '+x.name)));chooser.disabled=!project;if(project)chooser.value=project.id;drawProjects();
   if(restored.scroll||restored.focus)pendingPostRender={...restored,generation:generation+1};
   const rendering=render(),current=generation;await rendering;
   if(disposed||current!==generation)return;
   if(request&&!target){notice.textContent=t.unavailable;retryRegistrationSetup(request);return}
   if(target&&(request.registered||request.start==='template')&&manager()&&project?.id===target.id&&tab==='dashboard'&&!dialog){
    try{
     const [setup,intake]=await Promise.all([api('GET',path(target,'setup?locale='+encodeURIComponent(locale))),enableIntake?api('GET',path(target,'intake')):Promise.resolve(null)]);
     if(disposed||current!==generation||project?.id!==target.id||dialog||!setup.can_apply)return;
     const preferred=intake?.intake?.preferred_template??request.preferred??null;
     if(request.start==='template'&&(!preferred||!setup.templates.some(x=>x.key===preferred)))throw Error(t.unavailable);
     setupEditor(setup,preferred)
    }catch{if(!disposed&&current===generation){notice.textContent=t.unavailable;retryRegistrationSetup(request)}}
   }
  }
  catch(e){if(!disposed&&g===generation){directoryLoaded=false;ready=false;pendingPostRender=null;if(e?.status===401||e?.status===403){accessRevoked=true;pendingState=null;lastValidSnapshot=null}project=null;projects=[];chooser.replaceChildren();chooser.disabled=true;panel.replaceChildren(el('p',t.unavailable));retryRegistrationSetup(requestedProject)}}
 }
 chooser.addEventListener('change',()=>{
  const prior=reaState.portfolioReturn;
  if(prior&&prior.id!==chooser.value){prior.id=chooser.value;prior.key=null}
  void chooseProject(chooser.value)
 });
 void loadProjects();return {snapshotState,isAccessRevoked:()=>accessRevoked,dispose(){root.removeEventListener?.('focusin',onFocusIn);unwatchFinance();disposed=true;generation++;closeDialog();root.replaceChildren();root.classList.remove('dice-execution','execution-guided','execution-monograph')}}
}
