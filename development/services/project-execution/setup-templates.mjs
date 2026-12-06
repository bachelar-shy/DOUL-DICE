// Provisional operational starting points, not DOUL-approved deliverable standards.
// No statutory, contract, deadline, fee, approval or staffing facts are implied.
const L=(en,ko,vi)=>({en,ko,vi});
const discipline={
 GEN:L('General','공통','Chung'),ARC:L('Architecture','건축','Kiến trúc'),STR:L('Structure','구조','Kết cấu'),
 MEP:L('MEP','기계·전기','Cơ điện'),FIRE:L('Fire protection','소방','PCCC'),CIV:L('Civil','토목','Hạ tầng'),
 CM:L('Supervision','감리','Giám sát'),PER:L('Permitting','인허가','Pháp lý')
};
const doc=(key,d,en,ko,vi)=>({key,discipline:d,title:L(en,ko,vi)});
const phase=(key,name,docs)=>({key,name,docs});
const design=[
 phase('brief',L('Requirements and design basis','요구조건 및 설계기준','Yêu cầu và cơ sở thiết kế'),[
  doc('BRF','GEN','Design basis and requirements register','설계기준 및 요구조건 정리','Cơ sở thiết kế và danh mục yêu cầu')]),
 phase('concept',L('Concept design','계획설계','Thiết kế ý tưởng'),[
  doc('CON','ARC','Concept drawings','계획설계 도면','Bản vẽ ý tưởng')]),
 phase('basic',L('Basic design','기본설계','Thiết kế cơ sở'),[
  doc('BA','ARC','Architectural drawings','건축 기본설계 도면','Bản vẽ kiến trúc cơ sở'),
  doc('BS','STR','Structural drawings','구조 기본설계 도면','Bản vẽ kết cấu cơ sở'),
  doc('BM','MEP','MEP drawings','MEP 기본설계 도면','Bản vẽ cơ điện cơ sở'),
  doc('BF','FIRE','Fire protection drawings','소방 기본설계 도면','Bản vẽ PCCC cơ sở'),
  doc('BC','CIV','Civil drawings','토목 기본설계 도면','Bản vẽ hạ tầng cơ sở')]),
 phase('detail',L('Detailed design','상세설계','Thiết kế chi tiết'),[
  doc('DA','ARC','Architectural detailed drawings','건축 상세설계 도면','Bản vẽ kiến trúc chi tiết'),
  doc('DS','STR','Structural detailed drawings','구조 상세설계 도면','Bản vẽ kết cấu chi tiết'),
  doc('DM','MEP','MEP detailed drawings','MEP 상세설계 도면','Bản vẽ cơ điện chi tiết'),
  doc('DF','FIRE','Fire protection detailed drawings','소방 상세설계 도면','Bản vẽ PCCC chi tiết'),
  doc('DC','CIV','Civil detailed drawings','토목 상세설계 도면','Bản vẽ hạ tầng chi tiết')]),
 phase('handover',L('Design delivery','설계 납품','Bàn giao thiết kế'),[
  doc('DEL','GEN','Delivery register','납품 목록','Danh mục bàn giao')])
];
const supervision=[
 phase('mobilize',L('Mobilization and review','착수 및 공사계획 검토','Khởi động và rà soát kế hoạch'),[doc('CM0','CM','Supervision plan','감리 수행계획','Kế hoạch giám sát')]),
 phase('construction',L('Construction supervision','공사 감리','Giám sát thi công'),[doc('CM1','CM','Inspection and issue register','검측·이슈 관리대장','Sổ kiểm tra và vấn đề'),doc('CM2','CM','Periodic supervision report','정기 감리보고서','Báo cáo giám sát định kỳ')]),
 phase('completion',L('Completion and handover','준공 및 인계','Hoàn thành và bàn giao'),[doc('CM3','CM','Completion document register','준공서류 목록','Danh mục hồ sơ hoàn công')])
];
const permitting=[
 phase('permit-basis',L('Permit requirements','인허가 요건 확인','Xác định yêu cầu pháp lý'),[doc('PER1','PER','Permit requirements register','인허가 요건 검토표','Danh mục yêu cầu pháp lý')]),
 phase('permit-submission',L('Application and coordination','신청 및 협의','Nộp hồ sơ và phối hợp'),[doc('PER2','PER','Application document register','신청서류 목록','Danh mục hồ sơ nộp')]),
 phase('permit-result',L('Result and conditions','결과 및 조건 확인','Kết quả và điều kiện'),[doc('PER3','PER','Decision and conditions register','처리 결과 및 조건 정리','Danh mục kết quả và điều kiện')])
];
const catalog=[
 {key:'design',name:L('Design','설계','Thiết kế'),phases:design},
 {key:'supervision',name:L('Supervision / CM','감리 / CM','Giám sát / CM'),phases:supervision},
 {key:'permitting',name:L('Permitting','인허가','Pháp lý'),phases:permitting},
 {key:'combined',name:L('Design + supervision','설계 + 감리','Thiết kế + giám sát'),phases:[...design,...supervision]}
];
const QA=[
 ['INDEX',L('Correct document identification and revision','문서 식별 및 리비전 확인','Định danh và phiên bản hồ sơ')],
 ['SCOPE',L('Check applicable scope and requirements','적용 범위 및 요구조건 확인','Kiểm tra phạm vi và yêu cầu')],
 ['COORD',L('Review applicable interfaces and outstanding issues','관련 분야 정합성 및 미해결 사항 확인','Kiểm tra phối hợp và vấn đề tồn đọng')]
];
export function setupTemplates(locale='en'){
 if(!['en','ko','vi'].includes(locale))throw Object.assign(Error('Invalid locale'),{status:400});
 return catalog.map(c=>({key:c.key,name:c.name[locale],version:1,
  phases:c.phases.map(p=>({key:p.key,name:p.name[locale],deliverables:p.docs.map(d=>({key:d.key,code:d.key,title:d.title[locale],discipline:d.discipline,discipline_label:discipline[d.discipline][locale]}))})),
  qa_title:L('Initial internal review checklist','초기 내부검토 체크리스트','Danh mục kiểm tra nội bộ ban đầu')[locale],
  qa_items:QA.map(([code,label])=>({code,label:label[locale],required:true})),
  work_label:L('Prepare and coordinate','작성 및 협의','Lập hồ sơ và phối hợp')[locale],
  milestone_label:L('Target completion','완료 목표','Mục tiêu hoàn thành')[locale]}))
}
