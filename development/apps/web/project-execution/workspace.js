// Host provides authenticated API, current actor ID and local business date.
// No inline HTML injection, invented auth, or automatic source/financial actions.
const dictionary={
 en:{title:'Projects',project:'Project',plan:'Plan',deliverables:'Deliverables',issues:'Issues',people:'People and time',refresh:'Refresh',loading:'Loading',empty:'No records',unavailable:'Unavailable or changed. Refresh and review.',archived:'Archived — read only',more:'More',phase:'Phase',name:'Name',addPhase:'Add phase',register:'Register',workDate:'Work date',minutes:'Minutes',note:'Note',actual:'Actual',allocation:'Allocation',person:'Person',addWork:'Add work record',submit:'Submit',approve:'Approve',return:'Return',edit:'Edit',save:'Save',cancel:'Cancel',reason:'Reason',code:'Code',discipline:'Discipline',addDeliverable:'Register deliverable',revision:'Revision',current:'Current review',source:'Source evidence',file:'Verified attachment evidence',noRelease:'Internal records only; external release unavailable.',myTime:'Your draft and submitted time',managerTime:'Plans and submitted time visible to you',addIssue:'Raise issue',severity:'Severity',description:'Description',due:'Due date',issueType:'Type',state:'State',owner:'Owner',date:'Date',workPackage:'Work package',milestone:'Milestone',finish:'Forecast finish',baseline:'Operational reference',noProject:'No accessible project',partial:'Showing loaded records only',newRevision:'Register revision',review:'Review history',issue:'Issue',risk:'Risk',rfi:'RFI',nonconformity:'Nonconformity',low:'Low',normal:'Normal',high:'High',critical:'Critical',planned:'Planned',active:'Active',on_hold:'On hold',complete:'Complete',draft:'Draft',submitted:'Submitted',approved:'Approved',returned:'Returned',void:'Void',cancelled:'Cancelled',pending:'Pending',pass:'Passed',rework:'Rework',reject:'Rejected',not_registered:'Not registered',open:'Open',in_progress:'In progress',resolved:'Resolved',verified:'Verified',unverified:'Unverified',confirm:'Confirm action'},
 ko:{title:'프로젝트',project:'프로젝트',plan:'수행계획',deliverables:'성과품',issues:'이슈·품질',people:'인력·공수',refresh:'새로고침',loading:'조회 중',empty:'등록된 항목 없음',unavailable:'접근할 수 없거나 변경되었습니다. 다시 확인하세요.',archived:'보관 프로젝트 — 읽기 전용',more:'더 보기',phase:'수행 단계',name:'이름',addPhase:'단계 등록',register:'등록',workDate:'작업일',minutes:'분',note:'내용',actual:'실제 공수',allocation:'계획 배치',person:'담당자',addWork:'공수 등록',submit:'제출',approve:'승인',return:'반려',edit:'수정',save:'저장',cancel:'취소',reason:'사유',code:'문서번호',discipline:'분야',addDeliverable:'성과품 등록',revision:'Revision',current:'현재 검토',source:'원본 근거',file:'검증된 첨부파일 근거',noRelease:'내부 기록입니다. 대외 출도는 지원하지 않습니다.',myTime:'내 계획·공수',managerTime:'계획 및 검토 가능한 제출 공수',addIssue:'이슈 등록',severity:'중요도',description:'설명',due:'기한',issueType:'유형',state:'상태',owner:'담당자',date:'날짜',workPackage:'수행 항목',milestone:'마일스톤',finish:'예상 완료일',baseline:'내부 기준계획',noProject:'접근 가능한 프로젝트 없음',partial:'조회된 항목만 표시',newRevision:'Revision 등록',review:'검토 이력',issue:'이슈',risk:'위험',rfi:'RFI',nonconformity:'부적합',low:'낮음',normal:'보통',high:'높음',critical:'매우 높음',planned:'계획',active:'진행',on_hold:'보류',complete:'완료',draft:'작성 중',submitted:'제출',approved:'승인',returned:'반려',void:'무효',cancelled:'취소',pending:'검토 대기',pass:'통과',rework:'재작업',reject:'반려',not_registered:'미등록',open:'등록',in_progress:'조치 중',resolved:'해결',verified:'검증 완료',unverified:'미검증',confirm:'처리 확인'},
 vi:{title:'Dự án',project:'Dự án',plan:'Kế hoạch',deliverables:'Hồ sơ',issues:'Vấn đề và chất lượng',people:'Nhân lực và giờ công',refresh:'Làm mới',loading:'Đang tải',empty:'Chưa có dữ liệu',unavailable:'Không thể truy cập hoặc đã thay đổi. Kiểm tra lại.',archived:'Lưu trữ — chỉ đọc',more:'Xem thêm',phase:'Giai đoạn',name:'Tên',addPhase:'Thêm giai đoạn',register:'Đăng ký',workDate:'Ngày làm việc',minutes:'Phút',note:'Nội dung',actual:'Giờ thực tế',allocation:'Phân bổ kế hoạch',person:'Nhân viên',addWork:'Thêm giờ công',submit:'Gửi duyệt',approve:'Duyệt',return:'Trả lại',edit:'Sửa',save:'Lưu',cancel:'Hủy',reason:'Lý do',code:'Mã hồ sơ',discipline:'Bộ môn',addDeliverable:'Thêm hồ sơ',revision:'Phiên bản',current:'Xét duyệt hiện tại',source:'Nguồn',file:'Tệp đính kèm đã xác minh',noRelease:'Chỉ dùng nội bộ; chưa cho phép phát hành.',myTime:'Kế hoạch và giờ công của tôi',managerTime:'Kế hoạch và giờ công đã gửi trong phạm vi quyền',addIssue:'Thêm vấn đề',severity:'Mức độ',description:'Mô tả',due:'Hạn',issueType:'Loại',state:'Trạng thái',owner:'Phụ trách',date:'Ngày',workPackage:'Gói công việc',milestone:'Mốc',finish:'Dự kiến hoàn thành',baseline:'Kế hoạch tham chiếu nội bộ',noProject:'Không có dự án được phép',partial:'Chỉ hiển thị dữ liệu đã tải',newRevision:'Thêm phiên bản',review:'Lịch sử xem xét',issue:'Vấn đề',risk:'Rủi ro',rfi:'RFI',nonconformity:'Không phù hợp',low:'Thấp',normal:'Bình thường',high:'Cao',critical:'Nghiêm trọng',planned:'Kế hoạch',active:'Đang làm',on_hold:'Tạm dừng',complete:'Hoàn thành',draft:'Nháp',submitted:'Đã gửi',approved:'Đã duyệt',returned:'Trả lại',void:'Hủy bỏ',cancelled:'Đã hủy',pending:'Chờ duyệt',pass:'Đạt',rework:'Làm lại',reject:'Từ chối',not_registered:'Chưa đăng ký',open:'Mở',in_progress:'Đang xử lý',resolved:'Đã xử lý',verified:'Đã kiểm tra',unverified:'Chưa xác minh',confirm:'Xác nhận thao tác'}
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
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b};
const option=(id,label)=>{const o=el('option',label);o.value=id;return o};
const input=(type,value='',max)=>{const x=el('input');x.type=type;x.value=value;if(max)x.maxLength=max;return x};
const select=items=>{const x=el('select');for(const [id,label] of items)x.append(option(id,label));return x};
const nextDate=(date,days)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
export function mountExecutionWorkspace(root,{api,actorId,localDate,locale='en'}={}){
 if(typeof api!=='function'||typeof actorId!=='string'||!actorId||typeof localDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(localDate))throw TypeError('Authenticated host and local date required');
 const t={...(dictionary[locale]||dictionary.en),...(extra[locale]||extra.en),...(planningLabels[locale]||planningLabels.en)};let disposed=false,generation=0,project=null,tab='plan',day=localDate,projects=[],dialog=null;
 const txt=v=>t[v]??v??'—',path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/'+s;
 root.classList.add('dice-execution');const top=el('header'),heading=el('h2',t.title),chooser=select([]),nav=el('nav'),notice=el('p'),panel=el('section');
 chooser.setAttribute('aria-label',t.project);notice.setAttribute('role','status');panel.setAttribute('aria-label',t.title);
 top.append(heading,chooser,button(t.refresh,()=>{void loadProjects()}));root.replaceChildren(top,nav,notice,panel);
 const tabs=['dashboard','profile','plan','reference','deliverables','issues','people','weekly'];
 const switchTab=k=>{if(tab!==k){tab=k;void render()}};
 const navButtons={};for(const k of tabs){const b=button(t[k],()=>switchTab(k));navButtons[k]=b;nav.append(b)}
 function closeDialog(){if(dialog){dialog.close();dialog.remove();dialog=null}}
 const writable=()=>project&&!project.archived_at,manager=()=>writable()&&project.role==='manager';
 function field(form,label,node,required=false){const l=el('label');node.setAttribute('aria-label',label);node.required=required;l.append(el('span',label),node);form.append(l);return node}
 function formDialog(title,build,submit){
  closeDialog();const d=el('dialog'),form=el('form'),status=el('p');status.setAttribute('role','alert');dialog=d;form.append(el('h3',title));
  const fields=build(form),save=el('button',t.save);save.type='submit';const actions=el('div');actions.className='execution-actions';actions.append(button(t.cancel,closeDialog),save);form.append(status,actions);d.append(form);root.append(d);d.showModal();
  const p=project,g=generation;let operation=crypto.randomUUID();form.addEventListener('input',()=>{if(!save.disabled)operation=crypto.randomUUID()});form.addEventListener('submit',async e=>{
   e.preventDefault();if(save.disabled||disposed||g!==generation||project.id!==p.id)return;save.disabled=true;status.textContent=t.loading;
   try{await submit(fields,p,operation);if(!disposed&&g===generation){closeDialog();await render()}}
   catch(e){if(dialog===d){status.textContent=t.unavailable;save.disabled=false}}
  });d.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});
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
 async function allOptions(suffix){
  const p=project,g=generation,items=[];let cursor=null;
  do{const r=await api('GET',path(p,suffix)+(suffix.includes('?')?'&':'?')+'limit=50'+(cursor?'&after='+encodeURIComponent(cursor):''));if(disposed||g!==generation||project?.id!==p.id)return null;items.push(...r.items);cursor=r.next_cursor;if(items.length>200||cursor&&items.length>=200)throw Error('Selection bound')}while(cursor);
  return items
 }
 function profileEdit(x){const v=x.profile;formDialog(t.editProfile,f=>({type:field(f,t.projectType,input('text',v?.project_type??'',100)),location:field(f,t.location,input('text',v?.location_label??'',200)),scope:field(f,t.scope,area(v?.service_scope,2000)),note:field(f,t.note,area(v?.note,1000)),reason:field(f,t.reason,input('text','',500),true)}),(a,p,key)=>api('PATCH',path(p,'profile'),{expected_revision:v?.revision??0,project_type:a.type.value.trim()||null,location_label:a.location.value.trim()||null,service_scope:a.scope.value.trim()||null,note:a.note.value.trim()||null,reason:a.reason.value},{idempotencyKey:key}))}
 async function profile(){
  const p=project,g=generation,x=await api('GET',path(p,'profile'));if(disposed||g!==generation)return;
  const {box,header}=section(panel,t.profile);if(manager())header.append(button(t.editProfile,()=>profileEdit(x)));
  const values=el('dl');values.className='execution-profile';for(const [key,value] of [[t.code,x.code],[t.name,x.name],[t.projectType,x.profile?.project_type],[t.location,x.profile?.location_label],[t.scope,x.profile?.service_scope],[t.note,x.profile?.note],[t.version,x.profile?.revision]])values.append(el('dt',key),el('dd',value??'—'));box.append(values)
 }
 function addPhase(){formDialog(t.addPhase,f=>({name:field(f,t.name,input('text','',200),true)}),(v,p,key)=>api('POST',path(p,'phases'),{name:v.name.value},{idempotencyKey:key}))}
 function editPhase(x){formDialog(t.editPlan,f=>({name:field(f,t.name,input('text',x.name,200),true),state:field(f,t.state,selected(stateOptions(),x.state)),start:field(f,t.start,input('date',x.forecast_start??'')),finish:field(f,t.finish,input('date',x.forecast_finish??'')),reason:field(f,t.reason,input('text','',500),true)}),(v,p,key)=>api('PATCH',path(p,'phases/'+x.id),{expected_revision:x.revision,name:v.name.value,state:v.state.value,forecast_start:v.start.value||null,forecast_finish:v.finish.value||null,reason:v.reason.value},{idempotencyKey:key}))}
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
  const phase=section(panel,t.phase);if(manager())phase.header.append(button(t.addPhase,addPhase));
  if(snapshot.phases.length)table(phase.box,[t.name,t.state,t.finish,t.edit],snapshot.phases.map(x=>[x.name,txt(x.state),x.forecast_finish,manager()?button(t.edit,()=>editPhase(x)):null]));else phase.box.append(el('p',t.empty));
  const planSection=section(panel,t.plan);if(manager())planSection.header.append(button(t.addNode,()=>addNode(snapshot)));
  const nodesById=new Map(snapshot.nodes.map(n=>[n.id,n]));
  if(snapshot.nodes.length)table(planSection.box,[t.name,t.issueType,t.state,t.finish,t.parent,t.predecessors,t.edit],orderedNodes(snapshot.phases,snapshot.nodes).map(({n,depth})=>[('↳ '.repeat(Math.min(depth,4)))+n.name,n.kind==='milestone'?t.milestone:t.workPackage,txt(n.state),n.forecast_finish,n.parent_id?nodesById.get(n.parent_id)?.name:null,n.predecessor_ids.map(id=>nodesById.get(id)?.name??id).join(', ')||null,manager()?button(t.edit,()=>editNode(n,snapshot)):null]));else planSection.box.append(el('p',t.empty))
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
  panel.append(el('p',t.asOf+' '+data.as_of),el('p',t.nativeNotIncluded));
  const planning=section(panel,t.recordedCounts);planning.header.append(button(t.plan,()=>switchTab('plan')),button(t.reference,()=>switchTab('reference')));const states=['planned','active','on_hold','complete'];table(planning.box,[t.state,t.phasesCount,t.nodesCount],states.map(k=>[txt(k),data.phases[k],data.plan_nodes[k]]));
  const exceptions=section(panel,t.milestone);table(exceptions.box,[t.name,t.recordedCounts],[[t.pastForecast,data.milestones.past_forecast],[t.undated,data.milestones.undated],[t.referenceVersion,data.latest_baseline_version??t.noReference]]);
  const docs=section(panel,t.deliverables);docs.header.append(button(t.deliverables,()=>switchTab('deliverables')));table(docs.box,[t.current,t.recordedCounts],Object.entries(data.deliverables).map(([k,n])=>[txt(k),n]));
  const problems=section(panel,t.issues);problems.header.append(button(t.issues,()=>switchTab('issues')));table(problems.box,[t.state,t.recordedCounts],[...Object.entries(data.issues).map(([k,n])=>[txt(k),n]),[t.pastDue,data.issues_past_due]]);
  panel.append(el('p',t.unavailableFinance),el('p',t.unavailableRelease))
 }
 async function weekly(){
  const p=project,g=generation,bar=el('div'),d=input('date',day);bar.className='execution-actions';d.setAttribute('aria-label',t.workDate);d.addEventListener('change',()=>{if(d.value){day=d.value;void render()}});
  bar.append(button(t.previousWeek,()=>{day=nextDate(day,-7);void render()}),d,button(t.nextWeek,()=>{day=nextDate(day,7);void render()}),button(t.manageWork,()=>switchTab('people')));panel.append(bar,el('p',t.weekLegend),el('p',t.availabilityUnknown));
  const result=await api('GET',path(p,'weekly-staffing?startDate='+encodeURIComponent(day)));if(disposed||g!==generation)return;
  const display=n=>n===null?'—':String(n),days=Array.from({length:7},(_,i)=>nextDate(result.start_date,i));
  if(!result.items.length){panel.append(el('p',t.empty));return}table(panel,[t.person,...days],result.items.map(x=>[x.name,...x.days.map(v=>[v.planned_minutes,v.approved_minutes,v.submitted_minutes].map(display).join(' / '))]))
 }
 function addDeliverable(){formDialog(t.addDeliverable,f=>({code:field(f,t.code,input('text','',80),true),title:field(f,t.name,input('text','',240),true),discipline:field(f,t.discipline,input('text','',80),true)}),(v,p,key)=>api('POST',path(p,'deliverables'),{phase_id:null,code:v.code.value,title:v.title.value,discipline:v.discipline.value},{idempotencyKey:key}))}
 function addRevision(d){formDialog(t.newRevision,f=>({label:field(f,t.revision,input('text','',80),true),note:field(f,t.note,input('text','',500),true)}),(v,p,key)=>api('POST',path(p,'deliverables/'+d.id+'/revisions'),{expected_revision_no:d.current_revision?.revision_no??0,revision_label:v.label.value,declared_sha256:null,note:v.note.value},{idempotencyKey:key}))}
 async function openEvidence(d){
  if(!d.current_revision)return;closeDialog();const dlg=el('dialog');dialog=dlg;dlg.append(el('h3',t.file),el('p',t.noRelease));const content=el('div',t.loading);dlg.append(content,button(t.cancel,closeDialog));root.append(dlg);dlg.showModal();const p=project,g=generation;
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
 async function recordReview(d){
  const p=project,g=generation;try{const all=await allOptions('qa-templates');if(!all||g!==generation)return;const templates=all.filter(x=>x.discipline.toLowerCase()===d.discipline.toLowerCase());if(!templates.length){notice.textContent=t.noTemplate;return}
   formDialog(t.recordReview,f=>{const chosen=field(f,t.template,select(templates.map(x=>[x.id,x.title+' · '+t.version+' '+x.revision])),true),holder=el('div'),rows=[];f.append(holder);const draw=()=>{rows.splice(0);holder.replaceChildren();const x=templates.find(y=>y.id===chosen.value);for(const i of x.items){const group=el('fieldset');group.append(el('legend',i.code+' · '+i.label));const result=field(group,t.result,select([['',t.chooseResult],['pass',t.pass],['fail',t.fail],...(!i.required?[['not_applicable',t.na]]:[])]),true),note=field(group,t.note,input('text','',500));rows.push({code:i.code,result,note});holder.append(group)}};chosen.addEventListener('change',draw);draw();return {chosen,rows,outcome:field(f,t.current,select(['pass','rework','reject'].map(k=>[k,t[k]])),true),note:field(f,t.note,input('text','',500),true)}},(v,p,key)=>api('POST',path(p,'deliverables/'+d.id+'/revisions/'+d.current_revision.id+'/reviews'),{expected_decision_no:d.current_review?.decision_no??0,outcome:v.outcome.value,checklist:v.rows.map(r=>({code:r.code,result:r.result.value,note:r.note.value})),note:v.note.value,template_version_id:v.chosen.value},{idempotencyKey:key}))
  }catch(e){if(g===generation)notice.textContent=t.unavailable}
 }
 async function deliverables(){
  const g=generation;panel.append(el('p',t.noRelease));
  await listSection(panel,t.deliverables,'deliverables',[t.code,t.name,t.discipline,t.revision,t.current,t.source],x=>{const actions=el('div');actions.className='execution-actions';if(x.current_revision)actions.append(button(t.source,()=>void openEvidence(x)));if(manager()){actions.append(button(t.newRevision,()=>addRevision(x)));if(x.current_revision)actions.append(button(t.recordReview,()=>void recordReview(x)))}return [x.code,x.title,x.discipline,x.current_revision?.revision_label,txt(x.review_state),actions]},h=>{if(manager())h.append(button(t.addDeliverable,addDeliverable))});
  if(disposed||g!==generation)return;
  await listSection(panel,t.templates,'qa-templates',[t.name,t.discipline,t.version,t.edit],x=>[x.title,x.discipline,x.revision,manager()?button(t.editTemplate,()=>templateEditor(x)):null],h=>{if(manager())h.append(button(t.addTemplate,()=>templateEditor()))})
 }
 function addIssue(){formDialog(t.addIssue,f=>({name:field(f,t.name,input('text','',240),true),description:field(f,t.description,input('text','',2000)),kind:field(f,t.issueType,select(['issue','risk','rfi','nonconformity'].map(k=>[k,t[k]]))),severity:field(f,t.severity,select(['normal','low','high','critical'].map(k=>[k,t[k]]))),due:field(f,t.due,input('date'))}),(v,p,key)=>api('POST',path(p,'issues'),{title:v.name.value,description:v.description.value,kind:v.kind.value,severity:v.severity.value,owner_id:actorId,due_date:v.due.value||null,deliverable_revision_id:null,node_id:null,reason:v.name.value},{idempotencyKey:key}))}
 async function issues(){await listSection(panel,t.issues,'issues',[t.name,t.issueType,t.severity,t.state,t.due],x=>[x.title,txt(x.kind),txt(x.severity),txt(x.state),x.due_date],h=>{if(writable())h.append(button(t.addIssue,addIssue))})}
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
  await listSection(panel,t.people,'work-records?startDate='+encodeURIComponent(day)+'&endDateExclusive='+encodeURIComponent(nextDate(day,7)),[t.workDate,t.person,t.phase,t.issueType,t.minutes,t.state,t.note],x=>{
   const actions=el('div');actions.className='execution-actions';actions.append(el('span',x.note));if(manager()&&x.kind==='allocation'){if(x.state==='planned')actions.append(button(t.edit,()=>workAction(x,'planned')),button(t.cancel,()=>workAction(x,'cancelled')));else if(x.state==='cancelled')actions.append(button(t.reactivate,()=>workAction(x,'planned')))}if(writable()&&x.kind==='actual'){
    if(x.person_id===actorId&&['draft','returned'].includes(x.state)){actions.append(button(t.edit,()=>workAction(x,'draft')),button(t.submit,()=>workAction(x,'submitted')))}
    if(manager()&&x.person_id!==actorId&&x.state==='submitted')actions.append(button(t.approve,()=>workAction(x,'approved')),button(t.return,()=>workAction(x,'returned')));
    if(manager()&&x.person_id!==actorId&&x.state==='approved')actions.append(button(t.return,()=>workAction(x,'returned')))
   }
   return [x.work_date,personNames.get(x.person_id)??x.person_id,phaseNames.get(x.phase_id)??x.phase_id,txt(x.kind),x.minutes,txt(x.state),actions]
  },h=>{if(writable()&&phases.length)h.append(button(t.addWork,()=>createWork(phases,roster)))})
 }
 async function render(){
  const g=++generation;closeDialog();panel.replaceChildren();for(const k of tabs)navButtons[k].setAttribute('aria-pressed',String(tab===k));
  notice.textContent=project?.archived_at?t.archived:'';if(!project){panel.append(el('p',t.noProject));return}
  try{await ({dashboard,profile,plan,reference,deliverables,issues,people,weekly}[tab])()}catch(e){if(!disposed&&g===generation)panel.replaceChildren(el('p',t.unavailable))}
 }
 async function loadProjects(){
  const g=++generation;closeDialog();panel.replaceChildren(el('p',t.loading));
  try{const r=await api('GET','/api/projects');if(disposed||g!==generation)return;projects=r.projects;const prior=project?.id;project=projects.find(x=>x.id===prior)??projects[0]??null;chooser.replaceChildren(...projects.map(x=>option(x.id,x.code+' · '+x.name)));chooser.disabled=!project;if(project)chooser.value=project.id;await render()}
  catch(e){if(!disposed&&g===generation){project=null;projects=[];chooser.replaceChildren();chooser.disabled=true;panel.replaceChildren(el('p',t.unavailable))}}
 }
 chooser.addEventListener('change',()=>{project=projects.find(x=>x.id===chooser.value)??null;void render()});
 void loadProjects();return {dispose(){disposed=true;generation++;closeDialog();root.replaceChildren();root.classList.remove('dice-execution')}}
}
