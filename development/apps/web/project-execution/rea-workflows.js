// Reconciled from R11 Milient guided evidence, independent implementation.
// Existing authorized DICE project and work-record APIs are the only data source.
const labels={
 en:{portfolio:'Project portfolio',timesheet:'My timesheet',reservations:'Resource planner',review:'Hours review',own:'My projects',managed:'Managed projects',attention:'Needs attention',overdueMilestones:'Overdue milestones',overdueIssues:'Overdue issues',rework:'Review exceptions',unavailable:'Unavailable / incomplete',noData:'No recorded values',noPlan:'No stages configured',open:'Open project',all:'All',project:'Project',person:'Person',phase:'Activity / phase',date:'Date',duration:'Hours (H:MM)',description:'Description (optional)',status:'Status',total:'Total',week:'Week of',prev:'Previous',next:'Next',today:'Current period',save:'Save draft',submit:'Submit hours',edit:'Edit',add:'Add hours',close:'Close',cancel:'Cancel',planned:'Reserved',available:'Available',excess:'Overbooked',unknown:'Unknown',ownOnly:'Only your own hours are shown. Empty cells mean no record, not verified zero work.',draft:'Draft',submitted:'Submitted',approved:'Approved',returned:'Returned',void:'Voided',reserve:'Reserve hours',reserveHelp:'Project-specific reservations and self-declared availability, not organization-wide capacity. Unknown capacity is not zero. Select a week to add a dated reservation.',durationInvalid:'Enter H:MM, between 0:01 and 24:00.',failed:'Unable to complete. Refresh and review current access and values.',limit:'Result exceeds the display bound; no partial total is shown.',readOnly:'Read only',reviewHelp:'Internal work record review only; no invoice, billable-hour or HR approval. Your own records cannot be approved here.',approve:'Approve selected hours',return:'Return selected hours',note:'Review reason',confirm:'Confirm',selected:'Selected',result:'Review results',success:'Succeeded',errors:'Failed',noSelection:'Select records first',noRecords:'No records for this period',portfolioHelp:'Attention indicators use recorded operational facts, not contractual completion or financial status.',capacity:'Declared capacity',period:'Period',pick:'Select project',details:'Detailed records',noProjects:'No active accessible projects',entrySaved:'Draft saved',recorded:'Recorded',noReview:'No reviewable records',managerOnly:'Only a project manager can reserve for its members',loading:'Loading…',notRated:'No assessment'},
 ko:{portfolio:'전체 프로젝트 현황',timesheet:'내 공수표',reservations:'인력 배치',review:'공수 검토',own:'내 프로젝트',managed:'담당 프로젝트',attention:'확인 필요',overdueMilestones:'기한 경과 마일스톤',overdueIssues:'기한 경과 이슈',rework:'재검토 필요',unavailable:'조회 불가 / 불완전',noData:'등록된 값 없음',noPlan:'수행 단계 미설정',open:'프로젝트 열기',all:'전체',project:'프로젝트',person:'직원',phase:'업무 단계',date:'일자',duration:'공수 (시:분)',description:'업무 설명 (선택)',status:'상태',total:'합계',week:'주차 시작일',prev:'이전',next:'다음',today:'현재 기간',save:'임시 저장',submit:'공수 제출',edit:'수정',add:'공수 추가',close:'닫기',cancel:'취소',planned:'배치',available:'가용',excess:'초과',unknown:'미확인',ownOnly:'본인의 공수만 표시합니다. 빈 칸은 미등록이며 실제 공수 0을 의미하지 않습니다.',draft:'작성 중',submitted:'제출',approved:'승인',returned:'보완 요청',void:'취소',reserve:'인력 배치 등록',reserveHelp:'선택한 프로젝트의 배치와 자기 신고 가용시간 기준입니다. 주차를 선택해 날짜별 배치를 등록하세요. 미확인 가용시간을 0으로 간주하지 않습니다.',durationInvalid:'시:분 형식으로 0:01~24:00을 입력하세요.',failed:'처리하지 못했습니다. 현재 권한과 입력값을 확인하세요.',limit:'표시 한도를 초과하여 일부 자료의 합계를 표시하지 않습니다.',readOnly:'조회 전용',reviewHelp:'내부 공수 기록의 검토입니다. 청구·빌러블 공수·인사 승인이 아닙니다. 본인의 기록은 승인할 수 없습니다.',approve:'선택 공수 승인',return:'선택 공수 보완 요청',note:'검토 사유',confirm:'확인',selected:'선택',result:'검토 결과',success:'성공',errors:'실패',noSelection:'먼저 검토 대상을 선택하세요.',noRecords:'해당 기간 기록 없음',portfolioHelp:'등록된 운영 기록 기준의 확인 필요 사항입니다. 계약 진행률이나 재무 상태를 의미하지 않습니다.',capacity:'신고 가용시간',period:'기간',pick:'프로젝트 선택',details:'상세 기록',noProjects:'참여 중인 프로젝트 없음',entrySaved:'임시 저장 완료',recorded:'등록됨',noReview:'검토할 기록 없음',managerOnly:'프로젝트 책임자만 구성원을 배치할 수 있습니다.',loading:'조회 중…',notRated:'판단 자료 없음'},
 vi:{portfolio:'Tổng quan dự án',timesheet:'Bảng giờ của tôi',reservations:'Kế hoạch nhân lực',review:'Duyệt giờ',own:'Dự án của tôi',managed:'Dự án quản lý',attention:'Cần chú ý',overdueMilestones:'Mốc quá hạn',overdueIssues:'Vấn đề quá hạn',rework:'Cần xem lại',unavailable:'Không có dữ liệu đầy đủ',noData:'Chưa có giá trị ghi nhận',noPlan:'Chưa thiết lập giai đoạn',open:'Mở dự án',all:'Tất cả',project:'Dự án',person:'Nhân viên',phase:'Hoạt động / giai đoạn',date:'Ngày',duration:'Giờ (H:MM)',description:'Mô tả (tùy chọn)',status:'Trạng thái',total:'Tổng',week:'Tuần từ',prev:'Trước',next:'Sau',today:'Kỳ hiện tại',save:'Lưu nháp',submit:'Gửi giờ',edit:'Sửa',add:'Thêm giờ',close:'Đóng',cancel:'Hủy',planned:'Đã phân bổ',available:'Khả dụng',excess:'Quá tải',unknown:'Chưa rõ',ownOnly:'Chỉ hiển thị giờ của bạn. Ô trống là chưa ghi nhận, không phải giờ bằng 0 đã xác nhận.',draft:'Nháp',submitted:'Đã gửi',approved:'Đã duyệt',returned:'Trả lại',void:'Đã hủy',reserve:'Phân bổ giờ',reserveHelp:'Chỉ phân bổ và khả dụng tự khai báo của dự án. Chọn tuần để thêm theo ngày. Không coi giờ chưa rõ là 0.',durationInvalid:'Nhập H:MM, từ 0:01 đến 24:00.',failed:'Không thể xử lý. Kiểm tra quyền và giá trị hiện tại.',limit:'Vượt giới hạn hiển thị; không hiển thị tổng một phần.',readOnly:'Chỉ đọc',reviewHelp:'Chỉ duyệt bản ghi giờ nội bộ, không phê duyệt hóa đơn, giờ tính phí hay nhân sự. Không duyệt giờ của chính mình.',approve:'Duyệt giờ đã chọn',return:'Trả lại mục đã chọn',note:'Lý do xem xét',confirm:'Xác nhận',selected:'Đã chọn',result:'Kết quả',success:'Thành công',errors:'Thất bại',noSelection:'Chọn bản ghi trước',noRecords:'Chưa có bản ghi trong kỳ',portfolioHelp:'Chỉ báo từ bản ghi vận hành, không phải tiến độ hợp đồng hay tài chính.',capacity:'Khả dụng khai báo',period:'Kỳ',pick:'Chọn dự án',details:'Bản ghi chi tiết',noProjects:'Không có dự án đang tham gia',entrySaved:'Đã lưu nháp',recorded:'Đã ghi nhận',noReview:'Không có bản ghi để duyệt',managerOnly:'Chỉ quản lý dự án được phân bổ thành viên.',loading:'Đang tải…',notRated:'Chưa có đánh giá'}
};
const el=(tag,content,cls)=>{const x=document.createElement(tag);if(content!=null)x.textContent=String(content);if(cls)x.className=cls;return x};
const btn=(text,fn,cls)=>{const x=el('button',text,cls);x.type='button';x.onclick=fn;return x};
const field=(parent,label,node,required=false)=>{const x=el('label');x.append(el('span',label),node);node.setAttribute('aria-label',label);node.required=required;parent.append(x);return node};
const input=(type,value='')=>{const x=el('input');x.type=type;x.value=value;return x};
const select=(entries,value)=>{const x=el('select');for(const [id,name] of entries){const o=el('option',name);o.value=id;x.append(o)}if(value!=null)x.value=value;return x};
const addDays=(date,n)=>{const d=new Date(date+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
const monday=date=>addDays(date,-((new Date(date+'T00:00:00Z').getUTCDay()+6)%7));
export const hoursText=n=>n==null?'—':Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
export function parseHours(s){const m=/^(\d{1,2}):([0-5]\d)$/.exec(s.trim());if(!m)return null;const n=Number(m[1])*60+Number(m[2]);return n>=1&&n<=1440?n:null}
export function monthPeriod(date,offset=0){const d=new Date(date.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+offset);const start=d.toISOString().slice(0,10);d.setUTCMonth(d.getUTCMonth()+1);const end=d.toISOString().slice(0,10);return {start,end,days:Array.from({length:(Date.parse(end)-Date.parse(start))/86400000},(_,i)=>addDays(start,i))}}
const sumKnown=values=>values.some(v=>v!=null)?values.reduce((n,v)=>n+(v??0),0):null;
const path=(p,s)=>'/api/projects/'+encodeURIComponent(p.id)+'/execution/'+s;
function grid(parent,headers,rows,cls=''){
 const wrap=el('div',null,'rea-grid-wrap '+cls),tb=el('table',null,'rea-grid'),head=el('thead'),hr=el('tr');for(const h of headers){const th=el('th');th.scope='col';th.append(h instanceof Node?h:document.createTextNode(h));hr.append(th)}head.append(hr);tb.append(head);
 const body=el('tbody');for(const row of rows){const tr=el('tr');row.forEach((v,i)=>{const td=el(i?'td':'th');if(!i)td.scope='row';td.append(v instanceof Node?v:document.createTextNode(v??'—'));tr.append(td)});body.append(tr)}tb.append(body);wrap.append(tb);parent.append(wrap);return wrap
}
export const reaLabels=locale=>labels[locale]??labels.en;
export function createReaWorkflows({api,actorId,locale,localDate,openProject,openDetail,getProjects,getProject,refresh,openDialog,closeDialog,isValid,state}){
 const t=reaLabels(locale);state.month??=monthPeriod(localDate).start;state.week??=monday(localDate);state.reviewState??='submitted';state.portfolioScope??='all';state.portfolioFilter??='all';state.reviewResult??='';
 const active=()=>getProjects().filter(p=>!p.archived_at);
 const authorized=()=>active().filter(p=>p.role==='manager');
 async function pages(p,suffix,max=2000){
  let cursor=null,items=[];do{const r=await api('GET',path(p,suffix)+(suffix.includes('?')?'&':'?')+'limit=50'+(cursor?'&after='+encodeURIComponent(cursor):''));
   items.push(...r.items);cursor=r.next_cursor;if(items.length>max||cursor&&items.length>=max)throw Error(t.limit);
  }while(cursor);return items
 }
 async function mapProjects(list,fn){const out=[];for(let i=0;i<list.length;i+=4){out.push(...await Promise.all(list.slice(i,i+4).map(async p=>{try{return {p,value:await fn(p)}}catch{return {p,value:null}}})))}return out}
 function toolbar(parent,title,kind='month'){
  const bar=el('div',null,'rea-toolbar'),current=kind==='week'?state.week:state.month;
  const caption=el('strong',kind==='week'?t.week+' '+current:new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(current+'T00:00:00Z')));
  const change=n=>{if(kind==='week')state.week=addDays(state.week,n*7);else state.month=monthPeriod(state.month,n).start;refresh()};
  const spacer=el('span',null,'rea-toolbar-spacer');const prev=btn('‹',()=>change(-1)),next=btn('›',()=>change(1));prev.setAttribute('aria-label',t.prev);next.setAttribute('aria-label',t.next);bar.append(spacer,prev,caption,next,btn(t.today,()=>{if(kind==='week')state.week=monday(localDate);else state.month=monthPeriod(localDate).start;refresh()}));parent.append(bar);return bar
 }
 function dialog(title,build,saveLabel,action,after=refresh){
  const d=el('dialog',null,'rea-record-dialog'),form=el('form'),header=el('header'),body=el('div',null,'rea-record-body'),footer=el('div',null,'rea-record-footer'),err=el('p',null,'rea-error');err.setAttribute('role','alert');
  const cancel=btn(t.cancel,()=>{if(!busy)closeDialog()}),save=el('button',saveLabel,'rea-primary');save.type='submit';header.append(el('h3',title));footer.append(err,cancel,save);form.append(header,body,footer);d.append(form);let busy=false,op=crypto.randomUUID();const values=build(body);form.addEventListener('input',()=>{if(!busy)op=crypto.randomUUID()});
  form.onsubmit=async e=>{e.preventDefault();if(busy||!d.open)return;busy=true;save.disabled=cancel.disabled=true;err.textContent=t.loading;try{await action(values,op);if(d.open){closeDialog();after()}}catch(e){if(d.open)err.textContent=e.message===t.durationInvalid?t.durationInvalid:t.failed}finally{busy=false;save.disabled=cancel.disabled=false}};
  d.addEventListener('cancel',e=>{e.preventDefault();if(!busy)closeDialog()});openDialog(d);return d
 }
 function durationField(body,value=null){const x=input('text',value==null?'':hoursText(value));x.placeholder='2:30';x.pattern='[0-9]{1,2}:[0-5][0-9]';return field(body,t.duration,x,true)}
 const minutes=x=>{const n=parseHours(x.value);if(n===null)throw Error(t.durationInvalid);return n};
 const patch=(p,r,state,reason,op,changes={})=>api('PATCH',path(p,'work-records/'+r.id),{expected_revision:r.revision,minutes:changes.minutes??r.minutes,note:changes.note??r.note,state,reason},{idempotencyKey:op});
 function editRecord(p,phaseList,date,record=null,person=null,weekDays=null){
  const allocation=person!==null,editable=record===null||allocation&&record.state==='planned'||!allocation&&['draft','returned'].includes(record.state);
  if(!editable)return;const title=allocation?t.reserve:record?t.edit:t.add;
  dialog(title,body=>{
   body.append(el('strong',p.code+' · '+p.name));if(person)body.append(el('p',person.name));
   const dateField=weekDays?field(body,t.date,select(weekDays.map(d=>[d,d]),date),true):null;if(!dateField)body.append(el('p',date));
   const phaseField=record?null:field(body,t.phase,select(phaseList.map(x=>[x.id,x.name])),true);if(record)body.append(el('p',phaseList.find(x=>x.id===record.phase_id)?.name??t.unknown));
   const h=durationField(body,record?.minutes),note=field(body,t.description,el('textarea'));note.value=record?.note??'';note.maxLength=500;note.rows=2;return {dateField,phaseField,h,note}
  },allocation?t.reserve:t.save,async(v,op)=>{
   const n=minutes(v.h),note=v.note.value;
   if(record)await patch(p,record,allocation?'planned':'draft',allocation?t.reserve:t.edit,op,{minutes:n,note});
   else await api('POST',path(p,'work-records'),{phase_id:v.phaseField.value,person_id:person?.person_id??actorId,work_date:v.dateField?.value??date,kind:allocation?'allocation':'actual',minutes:n,note,reason:allocation?t.reserve:t.add},{idempotencyKey:op})
  })
 }
 async function timesheet(parent){
  const period=monthPeriod(state.month);toolbar(parent,t.timesheet);parent.append(el('p',t.ownOnly,'rea-help'));
  const ps=active(),loading=el('p',t.loading);parent.append(loading);if(!ps.length){loading.textContent=t.noProjects;return}
  const data=await mapProjects(ps,async p=>{const [work,phases]=await Promise.all([pages(p,'work-records?startDate='+period.start+'&endDateExclusive='+period.end),pages(p,'phases',200)]);return {work,phases}});if(!isValid())return;loading.remove();
  const dayHeaders=period.days.map(d=>{const x=el('div');x.append(el('span',new Intl.DateTimeFormat(locale,{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'))),el('strong',d.slice(-2)));if([0,6].includes(new Date(d+'T00:00:00Z').getUTCDay()))x.className='rea-weekend';return x});
  const rows=[],known=data.every(x=>x.value!==null);const ownRecords=x=>x.value?.work.filter(r=>r.person_id===actorId&&r.kind==='actual'&&r.state!=='void')??[];
  for(const x of data){
   const own=ownRecords(x),name=btn(x.p.code+' · '+x.p.name,()=>openProject(x.p.id),'rea-link');
   if(x.value===null){rows.push([name,...period.days.map(()=>t.unknown),t.unavailable]);continue}
   if(!x.value.phases.length&&!own.length){rows.push([name,...period.days.map(()=> '—'),t.noPlan]);continue}
   const cells=period.days.map(d=>{const records=own.filter(r=>r.work_date===d),sum=sumKnown(records.map(r=>r.minutes)),b=btn(sum==null?'+':hoursText(sum),()=>void openCell(x.p,d,records,x.value.phases),'rea-hour-cell');b.setAttribute('aria-label',x.p.code+' '+d+' '+t.add);if(records.length)b.dataset.state=records.every(r=>r.state==='approved')?'approved':records.some(r=>r.state==='returned')?'returned':records.some(r=>r.state==='draft')?'draft':'submitted';if(records.length)b.setAttribute('aria-description',hoursText(sum)+' · '+t[b.dataset.state]);return b});
   rows.push([name,...cells,hoursText(sumKnown(own.map(r=>r.minutes)))])
  }
  rows.push([t.total,...period.days.map(d=>known?hoursText(sumKnown(data.flatMap(x=>ownRecords(x).filter(r=>r.work_date===d).map(r=>r.minutes)))):'—'),known?hoursText(sumKnown(data.flatMap(x=>ownRecords(x).map(r=>r.minutes)))):'—']);
  grid(parent,[t.project,...dayHeaders,t.total],rows,'rea-timesheet');const legend=el('div',null,'rea-hours-legend');for(const key of ['draft','submitted','approved','returned']){const item=el('span',t[key]);item.dataset.state=key;legend.append(item)}parent.append(legend);
  function openCell(p,date,records,phases){
   if(!isValid()||document.querySelector('.rea-record-dialog[open]'))return;
   if(!phases.length){const d=el('dialog',null,'rea-record-dialog');d.append(el('h3',t.noPlan),btn(t.open,()=>{closeDialog();openProject(p.id)}),btn(t.close,closeDialog));openDialog(d);return}
   if(!records.length){editRecord(p,phases,date);return}
   const d=el('dialog',null,'rea-record-dialog'),body=el('div',null,'rea-record-body');d.append(el('h3',p.code+' · '+date),body);
   for(const r of records){const row=el('div',null,'rea-entry');row.append(el('strong',hoursText(r.minutes)+' · '+t[r.state]),el('p',phases.find(x=>x.id===r.phase_id)?.name??t.unknown));if(r.note)row.append(el('p',r.note));
    if(['draft','returned'].includes(r.state)){row.append(btn(t.edit,()=>{closeDialog();editRecord(p,phases,date,r)}),btn(t.submit,()=>{closeDialog();dialog(t.submit,b=>{b.append(el('p',p.code+' · '+date+' · '+hoursText(r.minutes)));return {}},t.submit,(_,op)=>patch(p,r,'submitted',t.submit,op))}))}body.append(row)}
   const foot=el('div',null,'rea-record-footer');foot.append(btn(t.add,()=>{closeDialog();editRecord(p,phases,date)}),btn(t.close,closeDialog));d.append(foot);d.addEventListener('cancel',e=>{e.preventDefault();closeDialog()});openDialog(d)
  }
 }
 async function reservations(parent){
  const p=getProject(),bar=toolbar(parent,t.reservations,'week');parent.append(el('p',t.reserveHelp,'rea-help'));const ps=authorized();if(!p||p.role!=='manager'||p.archived_at){parent.append(el('p',t.managerOnly));const s=select(ps.map(x=>[x.id,x.code+' · '+x.name]));if(ps.length)parent.append(s,btn(t.open,()=>openProject(s.value,'reservations')));return}
  const picker=select(ps.map(x=>[x.id,x.code+' · '+x.name]),p.id);picker.setAttribute('aria-label',t.pick);picker.onchange=()=>openProject(picker.value,'reservations');bar.append(picker,btn(t.details,()=>openDetail('people')));
  const weeks=Array.from({length:4},(_,i)=>addDays(state.week,i*7));let values,phases;
  try{[values,phases]=await Promise.all([Promise.all(weeks.map(d=>api('GET',path(p,'weekly-staffing?startDate='+d)))),pages(p,'phases',200)])}catch{if(isValid())parent.append(el('p',t.failed));return}if(!isValid())return;
  const roster=values[0].items;if(!roster.length){parent.append(el('p',t.noRecords));return}
  const rows=roster.map(person=>[person.name,...values.map((v,i)=>{
   const days=v.items.find(x=>x.person_id===person.person_id)?.days??[],planned=sumKnown(days.map(x=>x.planned_minutes)),known=days.filter(x=>x.available_minutes!=null).length,capacity=known===7?sumKnown(days.map(x=>x.available_minutes)):null,over=days.some(x=>x.project_plan_excess_minutes>0);
   const b=btn('',()=>editRecord(p,phases,weeks[i],null,person,Array.from({length:7},(_,j)=>addDays(weeks[i],j))),'rea-reservation-cell');b.disabled=!phases.length;b.setAttribute('aria-label',person.name+' '+weeks[i]+' '+t.reserve);b.append(el('strong',t.planned+' '+hoursText(planned)),el('small',t.capacity+' '+(capacity==null?t.unknown+' ('+known+'/7)':hoursText(capacity))));
   if(capacity!=null&&planned!=null){const track=el('div',null,'rea-capacity-track'),fill=el('span');fill.style.width=(capacity===0?100:Math.min(100,planned/capacity*100))+'%';track.append(fill);b.append(track)}if(over){b.dataset.excess='true';b.append(el('small',t.excess))}return b
  })]);
  grid(parent,[t.person,...weeks.map(d=>t.week+' '+d)],rows,'rea-reservations');if(!phases.length)parent.append(el('p',t.noPlan));
 }
 async function review(parent){
  const period=monthPeriod(state.month),bar=toolbar(parent,t.review);parent.append(el('p',t.reviewHelp,'rea-help'));
  const filter=select([['submitted',t.submitted],['approved',t.approved],['returned',t.returned],['all',t.all]],state.reviewState);filter.setAttribute('aria-label',t.status);filter.onchange=()=>{state.reviewState=filter.value;refresh()};bar.append(filter);
  if(state.reviewResult){parent.append(el('p',state.reviewResult,'rea-result'));state.reviewResult=''}
  const ps=authorized();if(!ps.length){parent.append(el('p',t.noReview));return}
  const data=await mapProjects(ps,async p=>{const [work,phases,roster]=await Promise.all([pages(p,'work-records?startDate='+period.start+'&endDateExclusive='+period.end),pages(p,'phases',200),api('GET',path(p,'people'))]);return {work,phases,roster:roster.items}});
  if(!isValid())return;const records=data.flatMap(x=>x.value?x.value.work.filter(r=>r.kind==='actual'&&r.person_id!==actorId&&['submitted','approved','returned'].includes(r.state)&&(state.reviewState==='all'||r.state===state.reviewState)).map(r=>({p:x.p,r,person:x.value.roster.find(y=>y.id===r.person_id)?.name??t.unknown,phase:x.value.phases.find(y=>y.id===r.phase_id)?.name??t.unknown})):[]).sort((a,b)=>b.r.work_date.localeCompare(a.r.work_date));
  if(data.some(x=>x.value===null))parent.append(el('p',t.unavailable,'rea-error'));const selected=new Set(),counter=el('span',t.selected+' 0'),approve=btn(t.approve,()=>confirmReview('approved'),'rea-primary'),sendBack=btn(t.return,()=>confirmReview('returned'));approve.disabled=sendBack.disabled=true;
  const update=()=>{counter.textContent=t.selected+' '+selected.size;approve.disabled=!selected.size||[...selected].some(x=>x.r.state!=='submitted');sendBack.disabled=!selected.size||[...selected].some(x=>!['submitted','approved'].includes(x.r.state))};
  const actions=el('div',null,'rea-toolbar');actions.append(counter,approve,sendBack);parent.append(actions);
  if(!records.length){parent.append(el('p',t.noReview));return}
  grid(parent,[t.selected,t.date,t.person,t.project,t.phase,t.description,t.duration,t.status],records.map(x=>{const c=input('checkbox');c.setAttribute('aria-label',x.p.code+' '+x.person+' '+x.r.work_date+' '+hoursText(x.r.minutes));c.disabled=x.r.state==='returned';c.onchange=()=>{c.checked?selected.add(x):selected.delete(x);update()};return [c,x.r.work_date,x.person,x.p.code+' · '+x.p.name,x.phase,x.r.note,hoursText(x.r.minutes),t[x.r.state]]}),'rea-review');
  function confirmReview(decision){const chosen=[...selected];if(!chosen.length)return;const title=decision==='approved'?t.approve:t.return;dialog(title,b=>{b.append(el('p',t.selected+' '+chosen.length));const reason=field(b,t.note,el('textarea'),true);reason.maxLength=500;reason.rows=3;return {reason}},t.confirm,async(v)=>{
   let success=0,failed=0;for(const x of chosen){try{await patch(x.p,x.r,decision,v.reason.value,crypto.randomUUID());success++}catch{failed++}}state.reviewResult=t.result+' · '+t.success+' '+success+' / '+t.errors+' '+failed;
  })}
 }
 async function portfolio(parent){
  const bar=el('div',null,'rea-toolbar'),filter=select([['all',t.own],['managed',t.managed]],state.portfolioScope);filter.setAttribute('aria-label',t.portfolio);filter.onchange=()=>{state.portfolioScope=filter.value;state.portfolioFilter='all';refresh()};bar.append(el('span',null,'rea-toolbar-spacer'),filter);parent.append(bar,el('p',t.portfolioHelp,'rea-help'));
  const ps=state.portfolioScope==='managed'?authorized():active();if(!ps.length){parent.append(el('p',t.noProjects));return}
  const loading=el('p',t.loading);parent.append(loading);const rows=await mapProjects(ps,p=>api('GET',path(p,'dashboard?asOf='+localDate)));if(!isValid())return;loading.remove();
  const good=rows.filter(x=>x.value!==null),missing=rows.length-good.length,attention=good.filter(x=>x.value.milestones.past_forecast>0||x.value.issues_past_due>0||x.value.deliverables.rework>0||x.value.deliverables.reject>0);
  const noPlan=good.filter(x=>Object.values(x.value.phases).every(n=>n===0)),cards=el('div',null,'rea-attention-cards');for(const [key,label,value] of [['attention',t.attention,attention.length],['setup',t.noPlan,noPlan.length],['missing',t.unavailable,missing]]){const c=btn('',()=>{state.portfolioFilter=state.portfolioFilter===key?'all':key;refresh()},'rea-attention-card');c.setAttribute('aria-label',label+' '+value);c.setAttribute('aria-pressed',String(state.portfolioFilter===key));if(key==='attention'&&value>0)c.dataset.attention='true';c.append(el('span',label),el('strong',value));cards.append(c)}parent.append(cards);
  const shown=rows.filter(x=>state.portfolioFilter==='all'||state.portfolioFilter==='attention'&&attention.includes(x)||state.portfolioFilter==='setup'&&noPlan.includes(x)||state.portfolioFilter==='missing'&&x.value===null);if(state.portfolioFilter!=='all')parent.append(btn(t.all,()=>{state.portfolioFilter='all';refresh()}));if(!shown.length){parent.append(el('p',t.noRecords));return}
  grid(parent,[t.project,t.overdueMilestones,t.overdueIssues,t.rework,t.status],shown.map(x=>{const d=x.value,needs=attention.includes(x);return [btn(x.p.code+' · '+x.p.name,()=>openProject(x.p.id),'rea-link'),d?.milestones.past_forecast??'—',d?.issues_past_due??'—',d?d.deliverables.rework+d.deliverables.reject:'—',!d?t.unavailable:noPlan.includes(x)?t.noPlan:needs?t.attention:t.notRated]}),'rea-portfolio')
 }
 return {labels:t,portfolio,timesheet,reservations,review}
}
