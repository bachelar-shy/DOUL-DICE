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
const el=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=String(text);return n};
const button=(label,fn)=>{const b=el('button',label);b.type='button';b.addEventListener('click',fn);return b};
const option=(id,label)=>{const o=el('option',label);o.value=id;return o};
const input=(type,value='',max)=>{const x=el('input');x.type=type;x.value=value;if(max)x.maxLength=max;return x};
const select=items=>{const x=el('select');for(const [id,label] of items)x.append(option(id,label));return x};
const nextDate=(date,days)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+days);return d.toISOString().slice(0,10)};
export function mountExecutionWorkspace(root,{api,actorId,localDate,locale='en'}={}){
 if(typeof api!=='function'||typeof actorId!=='string'||!actorId||typeof localDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(localDate))throw TypeError('Authenticated host and local date required');
 const t={...(dictionary[locale]||dictionary.en),...(extra[locale]||extra.en)};let disposed=false,generation=0,project=null,tab='plan',day=localDate,projects=[],dialog=null;
 const txt=v=>t[v]??v??'—',path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/'+s;
 root.classList.add('dice-execution');const top=el('header'),heading=el('h2',t.title),chooser=select([]),nav=el('nav'),notice=el('p'),panel=el('section');
 chooser.setAttribute('aria-label',t.project);notice.setAttribute('role','status');panel.setAttribute('aria-label',t.title);
 top.append(heading,chooser,button(t.refresh,()=>{void loadProjects()}));root.replaceChildren(top,nav,notice,panel);
 const tabs=['profile','plan','deliverables','issues','people'];
 const navButtons={};for(const k of tabs){const b=button(t[k],()=>{if(tab!==k){tab=k;void render()}});navButtons[k]=b;nav.append(b)}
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
 async function addNode(){
  try{const phases=await allOptions('phases');if(!phases)return;if(!phases.length){notice.textContent=t.empty;return}
  formDialog(t.addNode,f=>{const kind=field(f,t.issueType,select([['work_package',t.workPackage],['milestone',t.milestone]]));const start=field(f,t.start,input('date'));kind.addEventListener('change',()=>{start.disabled=kind.value==='milestone';if(start.disabled)start.value=''});return {phase:field(f,t.phase,select(phases.map(x=>[x.id,x.name])),true),kind,name:field(f,t.name,input('text','',200),true),start,finish:field(f,t.finish,input('date'))}},(v,p,key)=>api('POST',path(p,'plan-nodes'),{phase_id:v.phase.value,kind:v.kind.value,name:v.name.value,forecast_start:v.kind.value==='milestone'?null:v.start.value||null,forecast_finish:v.finish.value||null},{idempotencyKey:key}))
  }catch(e){notice.textContent=t.unavailable}
 }
 function editNode(x){formDialog(t.editPlan,f=>{const start=field(f,t.start,input('date',x.forecast_start??''));start.disabled=x.kind==='milestone';return {name:field(f,t.name,input('text',x.name,200),true),state:field(f,t.state,selected(stateOptions(),x.state)),start,finish:field(f,t.finish,input('date',x.forecast_finish??'')),reason:field(f,t.reason,input('text','',500),true)}},(v,p,key)=>api('PATCH',path(p,'plan-nodes/'+x.id),{expected_revision:x.revision,name:v.name.value,state:v.state.value,parent_id:x.parent_id,predecessor_ids:x.predecessor_ids,forecast_start:v.start.value||null,forecast_finish:v.finish.value||null,reason:v.reason.value},{idempotencyKey:key}))}
 async function plan(){
  await Promise.all([
   listSection(panel,t.phase,'phases',[t.name,t.state,t.finish,t.edit],x=>[x.name,txt(x.state),x.forecast_finish,manager()?button(t.edit,()=>editPhase(x)):null],h=>{if(manager())h.append(button(t.addPhase,addPhase))}),
   listSection(panel,t.plan,'plan-nodes',[t.name,t.issueType,t.state,t.finish,t.edit],x=>[x.name,x.kind==='milestone'?t.milestone:t.workPackage,txt(x.state),x.forecast_finish,manager()?button(t.edit,()=>editNode(x)):null],h=>{if(manager())h.append(button(t.addNode,()=>void addNode()))})
  ])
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
 function workAction(x,state){formDialog(t.confirm,f=>({reason:field(f,t.reason,input('text','',500),true),minutes:state==='draft'?field(f,t.minutes,input('number',x.minutes),true):null,note:state==='draft'?field(f,t.note,input('text',x.note,500)):null}),(v,p,key)=>api('PATCH',path(p,'work-records/'+x.id),{expected_revision:x.revision,minutes:v.minutes?Number(v.minutes.value):x.minutes,note:v.note?v.note.value:x.note,state,reason:v.reason.value},{idempotencyKey:key}))}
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
   const actions=el('div');actions.className='execution-actions';actions.append(el('span',x.note));if(writable()&&x.kind==='actual'){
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
  try{await ({profile,plan,deliverables,issues,people}[tab])()}catch(e){if(!disposed&&g===generation)panel.replaceChildren(el('p',t.unavailable))}
 }
 async function loadProjects(){
  const g=++generation;closeDialog();panel.replaceChildren(el('p',t.loading));
  try{const r=await api('GET','/api/projects');if(disposed||g!==generation)return;projects=r.projects;const prior=project?.id;project=projects.find(x=>x.id===prior)??projects[0]??null;chooser.replaceChildren(...projects.map(x=>option(x.id,x.code+' · '+x.name)));chooser.disabled=!project;if(project)chooser.value=project.id;await render()}
  catch(e){if(!disposed&&g===generation){project=null;projects=[];chooser.replaceChildren();chooser.disabled=true;panel.replaceChildren(el('p',t.unavailable))}}
 }
 chooser.addEventListener('change',()=>{project=projects.find(x=>x.id===chooser.value)??null;void render()});
 void loadProjects();return {dispose(){disposed=true;generation++;closeDialog();root.replaceChildren();root.classList.remove('dice-execution')}}
}
