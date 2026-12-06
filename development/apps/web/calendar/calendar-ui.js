import {daySlots,moveTimed,moveAllDay} from './time-grid.js';
// Provisional native module. Host provides the existing authenticated API client,
// locale and theme. No login, storage, independent session or global namespace.
const messages={
 en:{calendar:'Calendar',today:'Today',day:'Day',week:'Week',month:'Month',agenda:'Agenda',previous:'Previous',next:'Next',create:'Create event',title:'Title',allDay:'All day',start:'Start',end:'End (exclusive)',startTime:'Start time',endTime:'End time',save:'Save',cancel:'Cancel',delete:'Cancel event',busy:'Busy',empty:'No events',loading:'Loading…',error:'Unable to load calendar',invalid:'Check the dates, times and permissions.',close:'Close',location:'Location',description:'Description',choose:'Calendar',private:'Private',edit:'Edit',noCalendar:'No calendars. Create a personal calendar first.',newCalendar:'New calendar',name:'Calendar name'},
 ko:{calendar:'캘린더',today:'오늘',day:'일',week:'주',month:'월',agenda:'일정 목록',previous:'이전',next:'다음',create:'이벤트 생성',title:'제목',allDay:'종일',start:'시작',end:'종료일(미포함)',startTime:'시작 시간',endTime:'종료 시간',save:'저장',cancel:'취소',delete:'일정 취소',busy:'바쁨',empty:'일정 없음',loading:'불러오는 중…',error:'캘린더를 불러올 수 없습니다.',invalid:'날짜, 시간 및 권한을 확인하세요.',close:'닫기',location:'위치',description:'설명',choose:'캘린더',private:'비공개',edit:'수정',noCalendar:'캘린더 없음. 개인 캘린더를 먼저 생성하세요.',newCalendar:'캘린더 추가',name:'캘린더 이름'},
 vi:{calendar:'Lịch',today:'Hôm nay',day:'Ngày',week:'Tuần',month:'Tháng',agenda:'Lịch trình',previous:'Trước',next:'Sau',create:'Tạo sự kiện',title:'Tiêu đề',allDay:'Cả ngày',start:'Bắt đầu',end:'Ngày kết thúc (không gồm)',startTime:'Giờ bắt đầu',endTime:'Giờ kết thúc',save:'Lưu',cancel:'Hủy',delete:'Hủy sự kiện',busy:'Bận',empty:'Không có sự kiện',loading:'Đang tải…',error:'Không thể tải lịch.',invalid:'Kiểm tra ngày, giờ và quyền.',close:'Đóng',location:'Địa điểm',description:'Mô tả',choose:'Lịch',private:'Riêng tư',edit:'Sửa',noCalendar:'Chưa có lịch. Tạo lịch cá nhân trước.',newCalendar:'Lịch mới',name:'Tên lịch'}
};
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
const dadd=(d,n)=>{const x=new Date(d+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const dayIn=(value,zone)=>new Intl.DateTimeFormat('sv-SE',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
const timeIn=(value,zone)=>new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(value));
function fromLocal(d,t,z){
 const target=d+'T'+t,base=Date.parse(target+':00Z');if(!Number.isFinite(base))throw Error('time');
 const f=new Intl.DateTimeFormat('sv-SE',{timeZone:z,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
 const options=new Set();
 // Evaluate offsets on either side of local time; reject ambiguous/nonexistent DST instants.
 for(const delta of [-36,-12,0,12,36]){const sample=base+delta*3600000,local=f.format(new Date(sample)).replace(' ','T'),offset=Date.parse(local+':00Z')-sample;const candidate=base-offset;if(f.format(new Date(candidate)).replace(' ','T')===target)options.add(candidate)}
 if(options.size!==1)throw Error('ambiguous time');return new Date([...options][0]).toISOString()
}
export function mountCalendar(root,{api,locale='en',zone='Asia/Bangkok',now=()=>new Date(),loadTaskMilestones=null,onOpenTask=null,loadLinkedRecords=null,onOpenLinkedRecord=null,loadProjects=null,manageRelatedRecords=false,viewOptions={},onOpenSettings=null}){
 const t=messages[locale]??messages.en;root.classList.add('dice-calendar-module');root.replaceChildren();let anchor=dayIn(now(),zone),mode='week',calendars=[],events=[],generation=0,disposed=false,options={weekStart:1,duration:60,eventStyle:'block',dimPast:false,...viewOptions};
 function applyStyle(){root.dataset.eventStyle=options.eventStyle;root.dataset.dimPast=String(options.dimPast)}applyStyle();
 const header=node('header',undefined,'dc-header'),section=node('h2',t.calendar),create=node('button',t.create,'dc-primary');create.type='button';header.append(section);if(onOpenSettings){const gear=node('button','⚙','dc-settings-button');gear.type='button';gear.setAttribute('aria-label',locale==='ko'?'설정':locale==='vi'?'Cài đặt':'Settings');gear.onclick=onOpenSettings;header.append(gear)}else header.append(create);
 const layout=node('div',undefined,'dc-layout'),sidebar=node('aside',undefined,'dc-sidebar'),main=node('section',undefined,'dc-main'),bar=node('div',undefined,'dc-toolbar'),label=node('strong'),status=node('div',undefined,'dc-status'),grid=node('div',undefined,'dc-grid');status.setAttribute('role','status');
 const btn=(label,fn,cls='')=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
 const prev=btn('‹',()=>move(-1));prev.setAttribute('aria-label',t.previous);const next=btn('›',()=>move(1));next.setAttribute('aria-label',t.next);
 const modes=node('div',undefined,'dc-modes'),modeButtons={};for(const m of ['day','week','month','agenda']){const b=btn(t[m],()=>{mode=m;void refresh()});modeButtons[m]=b;modes.append(b)}
 bar.append(btn(t.today,()=>{anchor=dayIn(now(),zone);void refresh()}),prev,next,label,modes);main.append(bar,status,grid);layout.append(sidebar,main);root.append(header,layout);
 const chosen=new Set(),excluded=new Set();let projects=[],projectScope='all';
 const pc=locale==='ko'?{project:'프로젝트',all:'전체',none:'연결 가능한 프로젝트 미지정',relation:'프로젝트 연결',link:'연결',unlink:'연결 해제',reason:'사유',inherited:'캘린더에서 상속',archived:'보관'}:locale==='vi'?{project:'Dự án',all:'Tất cả',none:'Chưa gán dự án có thể xem',relation:'Liên kết dự án',link:'Liên kết',unlink:'Bỏ liên kết',reason:'Lý do',inherited:'Kế thừa từ lịch',archived:'Lưu trữ'}:{project:'Project',all:'All projects',none:'No visible project',relation:'Project links',link:'Link',unlink:'Unlink',reason:'Reason',inherited:'Inherited calendar',archived:'Archived'};
 const projectLabel=p=>p.code+' · '+p.name+(p.archived_at?' ('+pc.archived+')':'');
 const scoped=q=>{if(projectScope!=='all')q.set('projectId',projectScope);return q};
 const milestoneScope=q=>projectScope==='all'?q:{...q,projectId:projectScope};
 async function projectRelations(e){
  try{
   const [catalog,result]=await Promise.all([loadProjects(),api('GET','/calendar/events/'+e.id+'/projects')]);if(disposed)return;
   const {d,form,err}=dialog(pc.relation),rows=result.links;
   for(const link of rows.filter(x=>x.active)){const p=catalog.projects.find(x=>x.id===link.project_id);if(p)form.append(node('p',projectLabel(p)+(link.inherited?' · '+pc.inherited:'')))}
   const available=catalog.projects.filter(p=>!p.archived_at&&!rows.some(x=>x.project_id===p.id&&x.inherited));
   if(e.canManageRecurrence&&available.length){
    const selected=selectField(form,pc.project,available.map(p=>[p.id,projectLabel(p)])),reason=field(form,pc.reason,'text');reason.required=true;reason.maxLength=500;
    const action=selectField(form,pc.relation,[['link',pc.link],['unlink',pc.unlink]]);
    footer(form,d,err,()=>{const old=rows.find(x=>x.project_id===selected.value);return api('POST','/calendar/events/'+e.id+'/projects/'+selected.value,{active:action.value==='link',expected_revision:old?.revision??0,source_revision:e.revision,reason:reason.value})})
   }else form.append(btn(t.close,()=>d.close()));
  }catch{status.textContent=t.error}
 }

 function dates(){if(mode==='day')return [anchor,dadd(anchor,1)];if(mode==='week'){const w=new Date(anchor+'T12:00:00Z').getUTCDay(),start=dadd(anchor,-((w-options.weekStart+7)%7));return [start,dadd(start,7)]}if(mode==='month'){const start=anchor.slice(0,7)+'-01',w=new Date(start+'T12:00:00Z').getUTCDay(),first=dadd(start,-((w-options.weekStart+7)%7));return [first,dadd(first,42)]}return [anchor,dadd(anchor,30)]}
 function move(n){if(mode==='month'){const x=new Date(anchor.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);anchor=x.toISOString().slice(0,10)}else anchor=dadd(anchor,n*(mode==='day'?1:mode==='week'?7:30));void refresh()}
 const manageText=locale==='ko'?{search:'일정 검색',duplicate:'일정 복제',move:'캘린더 이동',scope:'복제본은 비공개이며 참석자·예약·프로젝트 연결은 복사하지 않습니다.',resize:'일정 길이 변경',rule:'반복 규칙 변경',tasks:'업무 기한'}:locale==='vi'?{search:'Tìm sự kiện',duplicate:'Nhân bản sự kiện',move:'Chuyển lịch',scope:'Bản sao riêng tư, không sao chép khách mời hoặc đặt chỗ.',resize:'Đổi thời lượng',rule:'Sửa quy tắc lặp',tasks:'Hạn công việc'}:{search:'Search events',duplicate:'Duplicate event',move:'Move to calendar',scope:'Private copy. Guests, bookings and explicit project links are not copied.',resize:'Change duration',rule:'Edit repeat rule',tasks:'Task deadlines'};
 function searchEvents(){
  const {d,form,err}=dialog(manageText.search),input=field(form,manageText.search,'search'),out=node('section');input.required=true;input.maxLength=200;
  form.append(btn(manageText.search,async()=>{try{const [start,end]=dates(),q=scoped(new URLSearchParams({query:input.value,startDate:start,endDateExclusive:end,zone}));for(const id of chosen)q.append('calendarId',id);out.replaceChildren();if(!chosen.size&&calendars.length){out.append(node('p',t.empty));return}const r=await api('GET','/calendar/search?'+q);if(!d.open)return;for(const e of r.events)out.append(btn(e.title,()=>{d.close();if(e.occurrenceKey)openOccurrence(e);else void openEvent(e.id)}));if(!r.events.length)out.append(node('p',t.empty))}catch{err.textContent=t.invalid}}),out,err,btn(t.close,()=>d.close()))
 }
 bar.append(btn(manageText.search,searchEvents));
 const exportCopy=locale==='ko'?['일정 내보내기','선택한 본인 캘린더의 현재 표시 기간을 ICS로 저장합니다. 반복 일정은 개별 일정으로 저장됩니다.','설명 및 장소 포함','내보내기']:locale==='vi'?['Xuất lịch','Lưu khoảng thời gian đang xem của lịch do bạn sở hữu thành ICS. Các lần lặp được lưu riêng.','Bao gồm mô tả và địa điểm','Xuất']:['Export calendar','Download the visible date range of your selected owned calendars as ICS. Repeated occurrences are exported separately.','Include description and location','Export'];
 bar.append(btn(exportCopy[0],()=>{const {d,form,err}=dialog(exportCopy[0]);form.append(node('p',exportCopy[1]));const detail=field(form,exportCopy[2],'checkbox',false);
  const save=btn(exportCopy[3],async()=>{save.disabled=true;try{const [startDate,endDateExclusive]=dates(),calendarIds=calendars.filter(c=>chosen.has(c.id)&&c.permission==='manage').map(c=>c.id);if(!calendarIds.length)throw Error('No calendars');const r=await api('POST','/calendar/export',{startDate,endDateExclusive,zone,calendarIds,includeDetails:detail.checked});if(typeof r.content!=='string'||r.filename!=='dice-calendar.ics'||!r.finiteProjection)throw Error('Invalid export');const u=URL.createObjectURL(new Blob([r.content],{type:'text/calendar;charset=utf-8'}));const a=node('a');a.href=u;a.download=r.filename;root.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),1000);d.close()}catch{err.textContent=t.invalid;save.disabled=false}});form.append(err,btn(t.close,()=>d.close()),save)
 }));

 function lifecycle(e,kind){
  const {d,form,err}=dialog(manageText[kind]),allowed=calendars.filter(c=>c.permission==='manage'&&(kind==='duplicate'||c.id!==e.calendarId));
  if(!allowed.length){form.append(node('p',t.noCalendar),btn(t.close,()=>d.close()));return}
  const target=selectField(form,t.choose,allowed.map(c=>[c.id,c.name]));
  if(kind==='duplicate')form.append(node('p',manageText.scope));
  footer(form,d,err,()=>api('POST','/calendar/events/'+e.id+'/'+(kind==='duplicate'?'duplicate':'move-calendar'),{calendarId:target.value,expectedRevision:e.revision,...(kind==='duplicate'?{confirmScope:true}:{})}))
 }
 function resizeEvent(e){
  const {d,form,err}=dialog(manageText.resize),x=e.time,end=field(form,t.end,'date',x.allDay?x.endDateExclusive:dayIn(x.endsAt,zone)),et=x.allDay?null:field(form,t.endTime,'time',timeIn(x.endsAt,zone));
  footer(form,d,err,()=>{const time=x.allDay?{...x,endDateExclusive:end.value}:{...x,endsAt:fromLocal(end.value,et.value,zone)};return e.occurrenceKey?occurrenceCommand(e,'moved',time):api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch:{time}})})
 }
 // Host-provided, read-only Tasks projection. Absence is not an empty list.
 if(typeof loadTaskMilestones==='function'){
  const loader=loadTaskMilestones,onTask=onOpenTask;
  bar.append(btn(manageText.tasks,async()=>{const {d,form,err}=dialog(manageText.tasks);const out=node('section',t.loading);form.append(out,err,btn(t.close,()=>d.close()));try{const [startDate,endDateExclusive]=dates(),r=await loader(milestoneScope({startDate,endDateExclusive,zone}));if(!d.open)return;out.replaceChildren();for(const item of r.milestones??[]){const line=node('div',undefined,'dc-dialog-actions');line.append(node('span',item.title+' · '+item.milestoneKind+' · '+dayIn(item.dueAt,zone)+' '+timeIn(item.dueAt,zone)));if(typeof onTask==='function')line.append(btn(t.edit,()=>onTask(item.taskId,item.taskRevision)));out.append(line)}if(!out.children.length)out.append(node('p',t.empty))}catch{if(d.open)out.textContent=t.error}}))
 }
 const settings=locale==='ko'?{prefs:'표시 설정',zone:'표시 시간대',view:'기본 보기',grants:'공유 권한',user:'사용자 ID',perm:'권한',transfer:'주최자 변경',accept:'수락',reject:'거절 또는 취소',links:'관련 업무·회의·성과품'}:locale==='vi'?{prefs:'Cài đặt hiển thị',zone:'Múi giờ',view:'Chế độ mặc định',grants:'Quyền chia sẻ',user:'ID người dùng',perm:'Quyền',transfer:'Đổi người tổ chức',accept:'Chấp nhận',reject:'Từ chối hoặc hủy',links:'Công việc, họp và hồ sơ liên quan'}:{prefs:'Display preferences',zone:'Display time zone',view:'Default view',grants:'Sharing permissions',user:'User ID',perm:'Permission',transfer:'Transfer organizer',accept:'Accept transfer',reject:'Decline or cancel transfer',links:'Related work, meetings and deliverables'};
 async function viewPreferences(){try{
  const current=await api('GET','/calendar/view-preferences');if(disposed)return;
  const {d,form,err}=dialog(settings.prefs),z=field(form,settings.zone,'text',current.zone??zone),v=selectField(form,settings.view,['day','week','month','agenda'].map(k=>[k,t[k]]));v.value=current.defaultView;
  footer(form,d,err,async()=>{const p=await api('PATCH','/calendar/view-preferences',{zone:z.value,defaultView:v.value,expectedRevision:current.revision});zone=p.zone;mode=p.defaultView;anchor=dayIn(now(),zone)})
 }catch{status.textContent=t.error}}
 if(!onOpenSettings)bar.append(btn(settings.prefs,()=>void viewPreferences()));
 async function calendarGrants(cal){
  try{const data=await api('GET','/calendars/'+cal.id+'/grants');if(disposed)return;const {d,form,err}=dialog(settings.grants),user=field(form,settings.user,'text'),perm=selectField(form,settings.perm,['none','busy','detail','edit'].map(k=>[k,k]));
   for(const g of data.grants)form.append(btn(g.userId+' · '+g.permission,()=>{user.value=g.userId;perm.value=g.permission}));
   footer(form,d,err,()=>api('PATCH','/calendars/'+cal.id+'/grants/'+encodeURIComponent(user.value),{permission:perm.value,expectedRevision:data.grants.find(g=>g.userId===user.value)?.revision??0}))
  }catch{status.textContent=t.error}
 }
 async function organizerTransfer(e){
  try{const data=await api('GET','/calendar/events/'+e.id+'/organizer-transfers');if(disposed)return;const {d,form,err}=dialog(settings.transfer);
   const pending=data.transfers.find(x=>x.state==='pending');
   if(pending){
    form.append(node('p',pending.fromUserId+' → '+pending.toUserId));
    const resolve=async state=>{try{await api('POST','/calendar/organizer-transfers/'+pending.id,{state,expectedRevision:pending.revision});d.close();void refresh()}catch{err.textContent=t.invalid}};
    if(!e.canTransferOrganizer)form.append(btn(settings.accept,()=>void resolve('accepted')));
    form.append(btn(settings.reject,()=>void resolve('cancelled')),err,btn(t.close,()=>d.close()));return
   }
   if(!e.canTransferOrganizer||!e.attendees?.some(x=>x.response!=='no')){form.append(node('p',t.empty),btn(t.close,()=>d.close()));return}
   const user=selectField(form,settings.user,e.attendees.filter(x=>x.response!=='no').map(x=>[x.userId,x.userId]));footer(form,d,err,()=>api('POST','/calendar/events/'+e.id+'/organizer-transfers',{userId:user.value,expectedRevision:e.revision}))
  }catch{status.textContent=t.error}
 }
 async function linkedRecords(e){
  if(typeof loadLinkedRecords!=='function')return;
  const copy=locale==='ko'?{manage:'관련 원본 연결',kind:'원본 유형',message:'메신저',meeting:'회의',source:'원본 선택',changed:'원본 변경됨',deliverables:'성과품 모듈 연동 대기'}:locale==='vi'?{manage:'Liên kết hồ sơ nguồn',kind:'Loại nguồn',message:'Tin nhắn',meeting:'Cuộc họp',source:'Chọn nguồn',changed:'Nguồn đã thay đổi',deliverables:'Đang chờ mô-đun hồ sơ'}:{manage:'Link related record',kind:'Source type',message:'Messenger',meeting:'Meetings',source:'Select source',changed:'Source changed',deliverables:'Deliverables integration unavailable'};
  const {d,form,err}=dialog(settings.links),out=node('section',t.loading);form.append(out,err,btn(t.close,()=>d.close()));
  async function load(){const r=await loadLinkedRecords({eventId:e.id,eventRevision:e.revision});if(!d.open)return;
   out.replaceChildren();for(const item of r.items??[]){const b=btn(item.module+' · '+item.title+(item.source_changed?' · '+copy.changed:''),()=>{d.close();onOpenLinkedRecord?.(item.native_ref)});b.disabled=typeof onOpenLinkedRecord!=='function';out.append(b)}
   if(!out.children.length)out.append(node('p',r.available===false?t.error:t.empty));
   if(r.deliverables_available===false)out.append(node('p',copy.deliverables))
  }
  try{
   await load();if(!d.open||!manageRelatedRecords||!e.canManageRecurrence||typeof loadProjects!=='function')return;
   const [catalog,related]=await Promise.all([loadProjects(),api('GET','/calendar/events/'+e.id+'/projects')]);if(!d.open)return;
   const eligible=catalog.projects.filter(p=>!p.archived_at&&related.links.some(x=>x.active&&x.project_id===p.id));if(!eligible.length)return;
   form.append(node('h4',copy.manage));
   const project=selectField(form,pc.project,eligible.map(p=>[p.id,projectLabel(p)])),kind=selectField(form,copy.kind,[['messenger',copy.message],['meetings',copy.meeting]]),candidate=selectField(form,copy.source,[]),reason=field(form,pc.reason,'text');
   reason.maxLength=500;
   const action=selectField(form,copy.manage,[['link',pc.link],['unlink',pc.unlink]]);
   let items=[],seq=0,busy=false;
   const save=btn(t.save,async()=>{const r=items.find(x=>x.source_id===candidate.value);if(!r||!reason.value.trim()||busy)return;busy=true;save.disabled=true;try{
    await api('POST','/calendar/events/'+e.id+'/related',{project_id:project.value,kind:kind.value,source_id:r.source_id,source_revision:r.current_revision,event_revision:e.revision,expected_revision:r.link?.revision??0,active:action.value==='link',reason:reason.value.trim()});
    await load();await candidates();reason.value=''
   }catch{err.textContent=t.invalid}finally{busy=false;save.disabled=!candidate.value}});form.append(save);
   async function candidates(){const g=++seq;candidate.replaceChildren();items=[];save.disabled=true;try{
    const r=await api('GET','/calendar/events/'+e.id+'/related/candidates?'+new URLSearchParams({projectId:project.value,kind:kind.value}));if(!d.open||g!==seq)return;items=r.items;
    for(const x of items){const o=node('option',x.title+' · v'+x.current_revision+(x.link?.active?' · '+pc.link:''));o.value=x.source_id;candidate.append(o)}save.disabled=!candidate.value;
   }catch{if(d.open&&g===seq)err.textContent=t.error}}
   project.onchange=kind.onchange=()=>void candidates();await candidates()
  }catch{if(d.open)out.textContent=t.error}
 }
 function drawSidebar(){sidebar.replaceChildren();if(onOpenSettings){sidebar.append(create);const mini=node('div',undefined,'dc-mini-month'),top=node('div',undefined,'dc-mini-top'),month=anchor.slice(0,7),first=month+'-01',w=new Date(first+'T12:00:00Z').getUTCDay(),start=dadd(first,-((w-options.weekStart+7)%7));const shift=n=>{const x=new Date(first+'T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);anchor=x.toISOString().slice(0,10);void refresh()};top.append(btn('‹',()=>shift(-1)),node('strong',new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(first+'T12:00:00Z'))),btn('›',()=>shift(1)));mini.append(top);const days=node('div',undefined,'dc-mini-grid');for(let i=0;i<7;i++)days.append(node('span',new Intl.DateTimeFormat(locale,{weekday:'narrow',timeZone:'UTC'}).format(new Date(Date.UTC(2026,10,1+(options.weekStart+i)%7,12)))));for(let i=0;i<42;i++){const date=dadd(start,i),b=btn(String(Number(date.slice(8))),()=>{anchor=date;void refresh()},'dc-mini-day');b.setAttribute('aria-label',date);b.dataset.outside=String(!date.startsWith(month));b.dataset.today=String(date===dayIn(now(),zone));b.setAttribute('aria-pressed',String(date===anchor));days.append(b)}mini.append(days);sidebar.append(mini)}sidebar.append(node('h3',t.choose));if(typeof loadProjects==='function'){const p=selectField(sidebar,pc.project,[['all',pc.all],['unassigned',pc.none],...projects.map(p=>[p.id,projectLabel(p)])]);p.value=projectScope;p.onchange=()=>{projectScope=p.value;grid.replaceChildren();void refresh()}}for(const cal of calendars){const l=node('label',undefined,'dc-check'),cb=node('input');cb.type='checkbox';cb.checked=!excluded.has(cal.id);cb.onchange=()=>{if(cb.checked)excluded.delete(cal.id);else excluded.add(cal.id);void refresh()};l.append(cb,node('span',cal.name));sidebar.append(l);if(cal.permission==='manage')sidebar.append(btn(settings.grants+' · '+cal.name,()=>void calendarGrants(cal)))}sidebar.append(btn('+ '+t.newCalendar,()=>openCalendarForm()))}
 function openAvailability(){
  const copy=locale==='ko'?{title:'선택 캘린더 가용시간',hint:'선택한 캘린더의 바쁜 시간만 표시합니다. 개인 전체 일정을 보장하지 않습니다.',unknown:'확인 불가',none:'등록된 바쁜 일정 없음'}:locale==='vi'?{title:'Thời gian bận theo lịch',hint:'Chỉ hiển thị thời gian bận của lịch đã chọn. Không đảm bảo lịch cá nhân đầy đủ.',unknown:'Không xác định',none:'Không có thời gian bận đã ghi'}:{title:'Calendar availability',hint:'Busy times in selected calendars only; not complete personal availability.',unknown:'Unknown',none:'No recorded busy time'};
  const {d,form,err}=dialog(copy.title),out=node('section',t.loading);form.append(node('p',copy.hint),out,err,btn(t.close,()=>d.close()));
  const [start,end]=dates(),q=new URLSearchParams({startDate:start,endDateExclusive:end,zone});for(const id of chosen)q.append('calendarId',id);
  if(!chosen.size){out.textContent=t.noCalendar;return}
  api('GET','/calendar/availability?'+q).then(r=>{if(!d.open)return;out.replaceChildren();for(const cal of r.calendars){const h=node('h4',calendars.find(c=>c.id===cal.calendarId)?.name??copy.unknown);out.append(h);if(cal.state!=='known'){out.append(node('p',copy.unknown));continue}if(!cal.busy.length)out.append(node('p',copy.none));for(const x of cal.busy)out.append(node('p',x.allDay?x.startDate+' – '+x.endDateExclusive+' · '+t.allDay:dayIn(x.startsAt,zone)+' '+timeIn(x.startsAt,zone)+' – '+dayIn(x.endsAt,zone)+' '+timeIn(x.endsAt,zone)))}}).catch(()=>{if(d.open)out.textContent=t.error})
 }
 bar.append(btn(locale==='ko'?'가용시간':locale==='vi'?'Thời gian bận':'Availability',openAvailability));
 let drag=null;
 const moveLabel=locale==='ko'?'일정 이동 확인':locale==='vi'?'Xác nhận đổi lịch':'Confirm event move';
 function eventButton(e){const title=e.kind==='busy'?t.busy:e.title,time=e.time.allDay?t.allDay:timeIn(e.time.startsAt,zone);const b=btn(time+' · '+title,()=>{if(e.kind!=='busy'){if(e.occurrenceKey)openOccurrence(e);else void openEvent(e.id)}},'dc-event');b.disabled=e.kind==='busy';if(e.id)b.dataset.eventId=e.id;b.dataset.past=String(e.time.allDay?e.time.endDateExclusive<=dayIn(now(),zone):Date.parse(e.time.endsAt)<+now());return b}
 function confirmMove(e,day,minute){
  try{const time=e.time.allDay?moveAllDay(e,day):moveTimed(e,day,minute,zone,fromLocal),{d,form,err}=dialog(moveLabel);form.append(node('p',e.title),node('p',time.allDay?time.startDate+' – '+time.endDateExclusive:dayIn(time.startsAt,zone)+' '+timeIn(time.startsAt,zone)+' – '+dayIn(time.endsAt,zone)+' '+timeIn(time.endsAt,zone)));
   footer(form,d,err,()=>e.occurrenceKey?occurrenceCommand(e,'moved',time):api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch:{time}}))
  }catch{status.textContent=t.invalid}
 }
 function draw(){
  const [start,end]=dates(),timeGrid=mode==='day'||mode==='week';label.textContent=mode==='month'?anchor.slice(0,7):start+(mode==='day'?'':' – '+dadd(end,-1));for(const [m,b] of Object.entries(modeButtons))b.setAttribute('aria-pressed',String(mode===m));
  grid.replaceChildren();grid.dataset.mode=mode;drag=null;
  for(let d=start;d<end;d=dadd(d,1)){
   const cell=node('section',undefined,'dc-day');cell.dataset.date=d;cell.dataset.today=String(d===dayIn(now(),zone));const heading=node('h4',new Intl.DateTimeFormat(locale==='vi'?'vi-VN':locale==='ko'?'ko-KR':'en-US',{weekday:'short',month:'numeric',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z')));cell.append(heading);
   const slots=daySlots(events,d,zone),daily=[...slots.allDay,...slots.timed.map(x=>x.event)];
   if(timeGrid){
    const all=node('div',undefined,'dc-all-day');for(const e of slots.allDay){const b=eventButton(e);if(e.kind!=='busy'&&(e.canEdit||e.canEditOccurrence)&&e.time.startDate===d){b.draggable=true;b.ondragstart=ev=>{drag={event:e,seq:generation};ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain','DICE calendar move')};b.ondragend=()=>{drag=null}}all.append(b)}
    all.ondragover=ev=>{if(drag?.seq===generation&&drag.event.time.allDay)ev.preventDefault()};all.ondrop=ev=>{if(drag?.seq!==generation||!drag.event.time.allDay)return;ev.preventDefault();const e=drag.event;drag=null;confirmMove(e,d,0)};cell.append(all);
    const track=node('div',undefined,'dc-time-track');track.dataset.date=d;
    for(let h=0;h<24;h++){const tick=node('span',String(h).padStart(2,'0')+':00','dc-hour');tick.style.top=h/24*100+'%';track.append(tick)}
    for(const item of slots.timed){const e=item.event,b=eventButton(e);b.classList.add('dc-timed');b.style.top=item.start/1440*100+'%';b.style.height=(item.end-item.start)/1440*100+'%';b.style.left=item.lane/item.lanes*100+'%';b.style.width=100/item.lanes+'%';b.title=b.textContent;
     if(!item.ambiguous&&e.kind!=='busy'&&(e.canEdit||e.canEditOccurrence)&&dayIn(e.time.startsAt,zone)===d){
      b.draggable=true;b.ondragstart=ev=>{drag={event:e,seq:generation};ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain','DICE calendar move')};b.ondragend=()=>{drag=null}
     }track.append(b)
    }
    track.ondragover=ev=>{if(drag?.seq===generation&&!drag.event.time.allDay){ev.preventDefault();ev.dataTransfer.dropEffect='move'}};
    track.ondrop=ev=>{if(!drag||drag.seq!==generation||drag.event.time.allDay)return;ev.preventDefault();const e=drag.event;drag=null;const box=track.getBoundingClientRect(),minute=Math.max(0,Math.min(1425,Math.round((ev.clientY-box.top)/box.height*96)*15));confirmMove(e,d,minute)};
    cell.append(track)
   }else for(const e of daily)cell.append(eventButton(e));
   if(mode==='agenda'&&!daily.length)continue;grid.append(cell)
  }
  if(!grid.children.length)grid.append(node('p',t.empty));
 }
 async function refresh(){const seq=++generation;status.textContent=t.loading;try{const [start,end]=dates();const [result,catalog]=await Promise.all([api('GET','/calendars'),typeof loadProjects==='function'?loadProjects():Promise.resolve({projects:[]})]);if(disposed||seq!==generation)return;projects=catalog.projects??[];if(projectScope!=='all'&&projectScope!=='unassigned'&&!projects.some(p=>p.id===projectScope)){projectScope='all';events=[];grid.replaceChildren()}calendars=result.calendars;chosen.clear();for(const c of calendars)if(!excluded.has(c.id))chosen.add(c.id);drawSidebar();
   const q=scoped(new URLSearchParams({startDate:start,endDateExclusive:end,zone}));for(const id of chosen)q.append('calendarId',id);
   // Empty selection in the API means all; only fetch when visible calendars exist.
   const response=chosen.size||calendars.length===0?await api('GET','/calendar/events?'+q):{events:[]};
   if(disposed||seq!==generation)return;events=response.events;status.textContent=events.length?'':t.empty;create.disabled=!calendars.some(c=>['edit','manage'].includes(c.permission));if(!calendars.length)status.textContent=t.noCalendar;draw()
  }catch{if(seq===generation&&!disposed){status.textContent=t.error;grid.replaceChildren()}}}
 function dialog(title){const d=node('dialog',undefined,'dc-dialog');const form=node('form'),h=node('h3',title),err=node('p',undefined,'dc-error');err.setAttribute('role','alert');form.append(h);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,form,err}}
 function field(form,label,type,value=''){const l=node('label',undefined,'dc-field'),input=node('input');input.type=type;if(type==='checkbox')input.checked=!!value;else input.value=value;l.append(node('span',label),input);form.append(l);return input}
 function footer(form,d,err,action){const actions=node('div',undefined,'dc-dialog-actions'),save=node('button',t.save,'dc-primary');save.type='submit';actions.append(btn(t.cancel,()=>d.close()),save);form.append(err,actions);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;err.textContent='';try{await action();d.close();void refresh()}catch{err.textContent=t.invalid;save.disabled=false}};return actions}
 function openCalendarForm(){const {d,form,err}=dialog(t.newCalendar),name=field(form,t.name,'text');name.required=true;name.maxLength=200;const p=typeof loadProjects==='function'?selectField(form,pc.project,[['',pc.none],...projects.filter(p=>!p.archived_at).map(p=>[p.id,projectLabel(p)])]):null;if(p&&projects.some(x=>x.id===projectScope&&!x.archived_at))p.value=projectScope;footer(form,d,err,()=>api('POST','/calendars',{name:name.value,zone,...(p?.value?{kind:'project',projectId:p.value}:{})}))}
 const repeats=locale==='ko'?{setup:'반복 설정',freq:'반복 단위',daily:'매일',weekly:'매주',monthly:'매월',yearly:'매년',interval:'간격',endMode:'종료 조건',count:'횟수',until:'종료일',occ:'반복 일정',skip:'이 회차 취소',move:'이 회차 이동',restore:'원래 회차 복원',exceptions:'예외 일정',series:'전체 반복 일정 취소'}:locale==='vi'?{setup:'Cài đặt lặp lại',freq:'Tần suất',daily:'Hàng ngày',weekly:'Hàng tuần',monthly:'Hàng tháng',yearly:'Hàng năm',interval:'Khoảng cách',endMode:'Kết thúc',count:'Số lần',until:'Ngày kết thúc',occ:'Sự kiện lặp lại',skip:'Hủy lần này',move:'Đổi giờ lần này',restore:'Khôi phục lần này',exceptions:'Ngoại lệ',series:'Hủy cả chuỗi'}:{setup:'Set recurrence',freq:'Repeat frequency',daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly',interval:'Interval',endMode:'End condition',count:'Repeat count',until:'Until date',occ:'Recurring event',skip:'Cancel this occurrence',move:'Move this occurrence',restore:'Restore occurrence',exceptions:'Exceptions',series:'Cancel entire series'};
 function selectField(form,label,choices){const l=node('label',undefined,'dc-field'),s=node('select');s.setAttribute('aria-label',label);for(const [key,value] of choices){const o=node('option',value);o.value=key;s.append(o)}l.append(node('span',label),s);form.append(l);return s}
 function openRecurrence(e,series=null){
  const {d,form,err}=dialog(series?manageText.rule:repeats.setup),frequency=selectField(form,repeats.freq,['daily','weekly','monthly','yearly'].map(k=>[k,repeats[k]])),interval=field(form,repeats.interval,'number','1'),ending=selectField(form,repeats.endMode,[['count',repeats.count],['until',repeats.until]]),count=field(form,repeats.count,'number','4'),until=field(form,repeats.until,'date',dadd(e.time.allDay?e.time.startDate:dayIn(e.time.startsAt,e.time.zone),30));
  interval.min='1';interval.max='52';interval.required=true;count.min='1';count.max='1000';if(series){frequency.value=series.rule.frequency;interval.value=series.rule.interval;ending.value=series.rule.count==null?'until':'count';if(series.rule.count!=null)count.value=series.rule.count;if(series.rule.until)until.value=series.rule.until}
  const toggle=()=>{count.disabled=ending.value!=='count';until.disabled=ending.value!=='until';count.parentNode.hidden=count.disabled;until.parentNode.hidden=until.disabled};ending.onchange=toggle;toggle();
  footer(form,d,err,()=>api(series?'PATCH':'POST','/calendar/events/'+e.id+'/recurrence',{...(series?{expectedEventRevision:e.revision,expectedSeriesRevision:series.revision}:{expectedRevision:e.revision}),rule:{frequency:frequency.value,interval:Number(interval.value),...(frequency.value==='weekly'&&series?.rule.frequency==='weekly'?{weekdays:series.rule.weekdays}:{}),...(ending.value==='count'?{count:Number(count.value)}:{until:until.value})}}))
 }
 function occurrenceCommand(e,state,time){return api('POST','/calendar/events/'+e.id+'/occurrences/'+e.occurrenceKey,{state,expectedEventRevision:e.revision,expectedSeriesRevision:e.seriesRevision,expectedRevision:e.exceptionRevision,...(time?{time}:{})})}
 function moveOccurrence(e){
  const {d,form,err}=dialog(repeats.move),x=e.time,z=x.zone,start=field(form,t.start,'date',x.allDay?x.startDate:dayIn(x.startsAt,z)),end=field(form,t.end,'date',x.allDay?x.endDateExclusive:dayIn(x.endsAt,z));
  const st=x.allDay?null:field(form,t.startTime,'time',timeIn(x.startsAt,z)),et=x.allDay?null:field(form,t.endTime,'time',timeIn(x.endsAt,z));
  footer(form,d,err,()=>occurrenceCommand(e,'moved',x.allDay?{allDay:true,zone:z,startDate:start.value,endDateExclusive:end.value}:{allDay:false,zone:z,startsAt:fromLocal(start.value,st.value,z),endsAt:fromLocal(end.value,et.value,z)}))
 }
 async function openExceptions(e){
  try{
   const s=await api('GET','/calendar/events/'+e.id+'/recurrence');if(disposed)return;
   const {d,form,err}=dialog(repeats.exceptions);
   const xs=s.exceptions.filter(x=>x.state!=='original');
   if(!xs.length)form.append(node('p',t.empty));
   for(const x of xs){const row=node('div',undefined,'dc-dialog-actions'),text=node('span',x.occurrenceKey+' · '+(x.state==='moved'?repeats.move:repeats.skip));const b=btn(repeats.restore,async()=>{b.disabled=true;try{await occurrenceCommand({...e,occurrenceKey:x.occurrenceKey,exceptionRevision:x.revision,seriesRevision:s.revision},'original');d.close();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});row.append(text,b);form.append(row)}
   form.append(err,btn(t.close,()=>d.close()))
  }catch{status.textContent=t.error}
 }
 const occurrenceText=locale==='ko'?{settings:'회차별 참석 및 알림',include:'참석 포함',exclude:'이번 회차 제외',yes:'참석',no:'불참',maybe:'미정',stale:'변경된 일정을 확인하고 알림을 다시 설정하세요.',request:'승인 요청',pending:'승인 대기',cancel:'요청 취소'}:locale==='vi'?{settings:'Tham dự và nhắc từng lần',include:'Tham dự',exclude:'Loại khỏi lần này',yes:'Có',no:'Không',maybe:'Có thể',stale:'Xem lại lịch thay đổi và đặt lại nhắc.',request:'Yêu cầu duyệt',pending:'Chờ duyệt',cancel:'Hủy yêu cầu'}:{settings:'Occurrence attendance and reminder',include:'Include',exclude:'Exclude this occurrence',yes:'Accept',no:'Decline',maybe:'Tentative',stale:'Review changed time and set the reminder again.',request:'Request approval',pending:'Pending approval',cancel:'Cancel request'};
 const occurrencePath=e=>'/calendar/events/'+e.id+'/occurrences/'+e.occurrenceKey;
 function occurrenceVersions(e){return {expectedEventRevision:e.revision,expectedSeriesRevision:e.seriesRevision,expectedExceptionRevision:e.exceptionRevision}}
 async function openOccurrenceSettings(e){
  try{const path=occurrencePath(e),current=await api('GET',path+'/details');if(disposed)return;
   const {d,form,err}=dialog(occurrenceText.settings),panel=node('section');form.append(panel,err,btn(t.close,()=>d.close()));
   const versions={expectedEventRevision:current.eventRevision,expectedSeriesRevision:current.seriesRevision,expectedExceptionRevision:current.exceptionRevision};
   async function change(part,data){try{await api('POST',path+'/'+part,{...versions,...data});d.close();void openOccurrenceSettings(e);void refresh()}catch{err.textContent=t.invalid}}
   for(const g of current.attendees){const row=node('div',undefined,'dc-dialog-actions');row.append(node('span',g.userId+' · '+g.response));if(current.canManage)row.append(btn(g.included?occurrenceText.exclude:occurrenceText.include,()=>void change('attendance',{userId:g.userId,included:!g.included,expectedRevision:g.revision})));panel.append(row)}
   if(current.ownAttendance?.included){const row=node('div',undefined,'dc-dialog-actions');for(const value of ['yes','no','maybe'])row.append(btn(occurrenceText[value],()=>void change('attendance',{response:value,expectedRevision:current.ownAttendance.revision})));panel.append(row)}
   if(!current.time.allDay&&(current.canManage||current.ownAttendance?.included&&current.ownAttendance.response!=='no')){
    const r=current.reminder,enabled=field(panel,extras.enabled,'checkbox',r?.enabled??true),minutes=field(panel,extras.minutes,'number',String(r?.minutesBefore??15));minutes.min='0';minutes.max='10080';if(r?.stale)panel.append(node('p',occurrenceText.stale));
    panel.append(btn(t.save,()=>void change('reminder',{expectedRevision:r?.revision??0,enabled:enabled.checked,minutesBefore:Number(minutes.value)})))
   }
  }catch{status.textContent=t.error}
 }
 function openOccurrence(e){
  const {d,form,err}=dialog(repeats.occ);form.append(node('strong',e.title),node('p',e.time.allDay?e.time.startDate:dayIn(e.time.startsAt,zone)+' '+timeIn(e.time.startsAt,zone)),node('p',e.description||''));
  const actions=node('div',undefined,'dc-dialog-actions');actions.append(btn(t.close,()=>d.close()),btn(occurrenceText.settings,()=>{d.close();void openOccurrenceSettings(e)}));
  if(e.canEditOccurrence){
   if(!e.time.allDay)actions.append(btn(extras.resources,()=>{d.close();void openResources(e)}));
   const b=btn(repeats.skip,async()=>{b.disabled=true;try{await occurrenceCommand(e,'cancelled');d.close();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});
   actions.append(btn(manageText.resize,()=>{d.close();resizeEvent(e)}),btn(manageText.rule,async()=>{try{const series=await api('GET','/calendar/events/'+e.id+'/recurrence');if(!d.open)return;d.close();openRecurrence(e,series)}catch{err.textContent=t.invalid}}),btn(repeats.move,()=>{d.close();moveOccurrence(e)}),btn(repeats.exceptions,()=>{d.close();void openExceptions(e)}),b);
   const entire=btn(repeats.series,()=>{d.close();const confirm=dialog(repeats.series);confirm.form.append(node('p',e.title));footer(confirm.form,confirm.d,confirm.err,()=>api('POST','/calendar/events/'+e.id+'/cancel',{expectedRevision:e.revision,scope:'series'}))});
   actions.append(entire)
  }
  form.append(err,actions)
 }
 const extras=locale==='ko'?{resources:'공용자원 예약',reserve:'예약',release:'예약 해제',reminder:'리마인더',enabled:'리마인더 사용',minutes:'시작 전 (분)',due:'일정 알림',ack:'확인'}:locale==='vi'?{resources:'Đặt tài nguyên',reserve:'Đặt',release:'Hủy đặt',reminder:'Nhắc lịch',enabled:'Bật nhắc lịch',minutes:'Phút trước khi bắt đầu',due:'Lịch cần nhắc',ack:'Xác nhận'}:{resources:'Resource booking',reserve:'Reserve',release:'Release booking',reminder:'Reminder',enabled:'Enable reminder',minutes:'Minutes before start',due:'Due reminders',ack:'Acknowledge'};
 async function openResources(e){
  const {d,form,err}=dialog(extras.resources),panel=node('section',t.loading);form.append(panel,err,btn(t.close,()=>d.close()));
  async function load(){try{
   const [catalog,res]=await Promise.all([api('GET','/calendar/resources'),api('GET','/calendar/events/'+e.id+'/bookings')]);if(!d.open)return;panel.replaceChildren();
   for(const r of res.bookings.filter(x=>!x.released&&(x.occurrenceKey??null)===(e.occurrenceKey??null))){const row=node('div',undefined,'dc-dialog-actions'),label=node('span',catalog.resources.find(c=>c.id===r.resourceId)?.name??extras.resources),release=btn(extras.release,async()=>{release.disabled=true;try{await api('POST','/calendar/bookings/'+r.id+'/release',{expectedRevision:r.revision});await load();void refresh()}catch{err.textContent=t.invalid;release.disabled=false}});const check=btn(locale==='ko'?'체크인':locale==='vi'?'Check-in':'Check in',async()=>{check.disabled=true;try{await api('POST','/calendar/bookings/'+r.id+'/check-in',{expectedRevision:r.revision});check.textContent='✓'}catch{err.textContent=t.invalid;check.disabled=false}});row.append(label,check,release);panel.append(row)}
   if(!catalog.resources.length){panel.append(node('p',t.empty));return}
   if(!e.occurrenceKey){try{const req=await api('GET','/calendar/events/'+e.id+'/resource-requests');if(!d.open)return;for(const item of req.requests.filter(x=>x.state==='pending')){const row=node('div',undefined,'dc-dialog-actions');row.append(node('span',(catalog.resources.find(c=>c.id===item.resourceId)?.name??extras.resources)+' · '+occurrenceText.pending),btn(occurrenceText.cancel,async()=>{try{await api('POST','/calendar/resource-requests/'+item.id,{state:'cancelled',expectedRevision:item.revision});await load()}catch{err.textContent=t.invalid}}));panel.append(row)}}catch{/* compatible pre-migration host */}}
   const eligible=catalog.resources.filter(r=>!e.occurrenceKey||!r.approvalRequired);
   if(!eligible.length){panel.append(node('p',t.empty));return}
   const choices=selectField(panel,extras.resources,eligible.map(r=>[r.id,r.name]));
   const reserve=btn(extras.reserve,async()=>{reserve.disabled=true;try{const selected=eligible.find(r=>r.id===choices.value);if(e.occurrenceKey)await api('POST',occurrencePath(e)+'/booking',{resourceId:choices.value,...occurrenceVersions(e)});else if(selected.approvalRequired)await api('POST','/calendar/events/'+e.id+'/resource-requests',{resourceId:choices.value,expectedEventRevision:e.revision,expectedResourceRevision:selected.revision});else await api('POST','/calendar/events/'+e.id+'/bookings',{resourceId:choices.value,expectedEventRevision:e.revision});await load();void refresh()}catch{err.textContent=t.invalid;reserve.disabled=false}},'dc-primary');
   const label=()=>{reserve.textContent=eligible.find(r=>r.id===choices.value)?.approvalRequired?occurrenceText.request:extras.reserve};choices.onchange=label;label();panel.append(reserve)
  }catch{if(d.open)panel.textContent=t.error}}
  await load()
 }
 async function openReminder(e){
  try{const r=await api('GET','/calendar/events/'+e.id+'/reminder');if(disposed)return;
   const {d,form,err}=dialog(extras.reminder),enabled=field(form,extras.enabled,'checkbox',r.reminder?.enabled??true),minutes=field(form,extras.minutes,'number',String(r.reminder?.minutesBefore??15));minutes.min='0';minutes.max='10080';minutes.required=true;
   footer(form,d,err,()=>api('POST','/calendar/events/'+e.id+'/reminder',{expectedRevision:r.reminder?.revision??0,enabled:enabled.checked,minutesBefore:Number(minutes.value)}))
  }catch{status.textContent=t.error}
 }
 async function openDueReminders(){
  const {d,form,err}=dialog(extras.due),panel=node('section',t.loading);form.append(panel,err,btn(t.close,()=>d.close()));
  try{const r=await api('GET','/calendar/reminders/due');try{r.items.push(...(await api('GET','/calendar/occurrence-reminders/due')).items)}catch{}if(!d.open)return;panel.replaceChildren();if(!r.items.length)panel.append(node('p',t.empty));
   for(const x of r.items){const row=node('div',undefined,'dc-dialog-actions'),label=node('span',x.title+' · '+dayIn(x.startsAt,zone)+' '+timeIn(x.startsAt,zone)),b=btn(extras.ack,async()=>{b.disabled=true;try{if(x.occurrenceKey)await api('POST','/calendar/events/'+x.eventId+'/occurrences/'+x.occurrenceKey+'/reminder-ack',{expectedRevision:x.revision});else await api('POST','/calendar/events/'+x.eventId+'/reminder-ack',{eventRevision:x.eventRevision,reminderRevision:x.revision});row.remove();if(!panel.children.length)panel.append(node('p',t.empty))}catch{err.textContent=t.invalid;b.disabled=false}});row.append(label,b);panel.append(row)}
  }catch{if(d.open)panel.textContent=t.error}
 }
 bar.append(btn(locale==='ko'?'일정 알림':locale==='vi'?'Lịch cần nhắc':'Due reminders',()=>void openDueReminders()));
 async function openEvent(id){try{const e=await api('GET','/calendar/events/'+id);if(disposed)return;openEditor(e)}catch{status.textContent=t.error}}
 function openEditor(e){const edit=!!e,editable=!e||e.canEdit;const {d,form,err}=dialog(edit?t.edit:t.create);if(onOpenSettings){d.classList.add('dc-event-editor');const panel=node('aside',undefined,'dc-editor-availability'),name=locale==='ko'?'선택한 캘린더의 가용시간':locale==='vi'?'Thời gian bận theo lịch':'Selected calendar availability';panel.append(node('h3',name),node('p',locale==='ko'?'현재 표시된 캘린더의 기록만 확인합니다. 참석자 전체의 가용시간은 아닙니다.':locale==='vi'?'Chỉ kiểm tra lịch đang hiển thị.':'Only the selected calendars are checked, not every attendee.'),btn(name,openAvailability));d.append(panel);}const title=field(form,t.title,'text',e?.title??'');title.required=true;title.maxLength=300;
   const calendarSelect=node('select');for(const c of calendars.filter(c=>['edit','manage'].includes(c.permission)||c.id===e?.calendarId)){const o=node('option',c.name);o.value=c.id;calendarSelect.append(o)}if(e?.calendarId)calendarSelect.value=e.calendarId;const cl=node('label',undefined,'dc-field');cl.append(node('span',t.choose),calendarSelect);form.append(cl);calendarSelect.disabled=edit;
   const x=e?.time,all=field(form,t.allDay,'checkbox',x?.allDay??false),start=field(form,t.start,'date',x?.allDay?x.startDate:x?dayIn(x.startsAt,zone):anchor),end=field(form,t.end,'date',x?.allDay?x.endDateExclusive:x?dayIn(x.endsAt,zone):anchor),st=field(form,t.startTime,'time',x&&!x.allDay?timeIn(x.startsAt,zone):'09:00'),et=field(form,t.endTime,'time',x&&!x.allDay?timeIn(x.endsAt,zone):String(Math.floor((540+options.duration)/60)).padStart(2,'0')+':'+String((540+options.duration)%60).padStart(2,'0')),location=field(form,t.location,'text',e?.location??''),description=field(form,t.description,'text',e?.description??''),privacy=field(form,t.private,'checkbox',e?.visibility==='private');
   const toggle=()=>{st.disabled=et.disabled=all.checked||!editable;st.parentNode.hidden=et.parentNode.hidden=all.checked};all.onchange=()=>{if(all.checked&&end.value<=start.value)end.value=dadd(start.value,1);toggle()};toggle();
   if(!editable){for(const i of form.querySelectorAll('input,select'))i.disabled=true;if(e){if(typeof loadProjects==='function')form.append(btn(pc.relation,()=>{d.close();void projectRelations(e)}));form.append(btn(settings.transfer,()=>{d.close();void organizerTransfer(e)}));if(typeof loadLinkedRecords==='function')form.append(btn(settings.links,()=>{d.close();void linkedRecords(e)}))}if(e&&!e.time.allDay&&e.state==='confirmed')form.append(btn(extras.reminder,()=>{d.close();void openReminder(e)}));form.append(btn(t.close,()=>d.close()));return}
   const actions=footer(form,d,err,()=>{const time=all.checked?{allDay:true,zone,startDate:start.value,endDateExclusive:end.value}:{allDay:false,zone,startsAt:fromLocal(start.value,st.value,zone),endsAt:fromLocal(end.value,et.value,zone)};const patch={title:title.value,location:location.value,description:description.value,time,visibility:privacy.checked?'private':'default'};return edit?api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch}):api('POST','/calendars/'+calendarSelect.value+'/events',patch)});
   if(edit){if(typeof loadProjects==='function')actions.prepend(btn(pc.relation,()=>{d.close();void projectRelations(e)}));actions.prepend(btn(settings.transfer,()=>{d.close();void organizerTransfer(e)}));if(typeof loadLinkedRecords==='function')actions.prepend(btn(settings.links,()=>{d.close();void linkedRecords(e)}));if(e.state==='confirmed'){actions.prepend(btn(manageText.resize,()=>{d.close();resizeEvent(e)}),btn(manageText.duplicate,()=>{d.close();lifecycle(e,'duplicate')}));if(e.canManageRecurrence)actions.prepend(btn(manageText.move,()=>{d.close();lifecycle(e,'move')}))}if(!e.time.allDay&&e.state==='confirmed'){actions.prepend(btn(extras.reminder,()=>{d.close();void openReminder(e)}));if(e.canManageRecurrence===true)actions.prepend(btn(extras.resources,()=>{d.close();void openResources(e)}))}if(e.canManageRecurrence===true)actions.prepend(btn(repeats.setup,()=>{d.close();openRecurrence(e)}));const cancelEvent=btn(t.delete,async()=>{cancelEvent.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/cancel',{expectedRevision:e.revision});d.close();void refresh()}catch{err.textContent=t.invalid;cancelEvent.disabled=false}});actions.prepend(cancelEvent)}
 }
 create.addEventListener('click',()=>openEditor(null));void (async()=>{try{const p=await api('GET','/calendar/view-preferences');if(!disposed&&p.zone){zone=p.zone;mode=p.defaultView;anchor=dayIn(now(),zone)}}catch{}if(!disposed)void refresh()})();return {refresh,applyPreferences(p){if(p.zone){zone=p.zone;anchor=dayIn(now(),zone)}if(p.defaultView)mode=p.defaultView;options={...options,...p};applyStyle();void refresh()},dispose(){disposed=true;generation++;root.replaceChildren();root.classList.remove('dice-calendar-module');delete root.dataset.eventStyle;delete root.dataset.dimPast}}
}

// Admin host mounts this panel only for an explicitly selected authorized resource.
export function mountResourceApprovalPanel(root,{api,resourceId,locale='en'}){
 const copy=locale==='ko'?{title:'회의실 승인 요청',approve:'승인',reject:'반려',empty:'승인 대기 없음',error:'승인 요청을 확인할 수 없습니다.',refresh:'새로고침'}:locale==='vi'?{title:'Yêu cầu duyệt phòng họp',approve:'Duyệt',reject:'Từ chối',empty:'Không có yêu cầu chờ',error:'Không thể tải yêu cầu.',refresh:'Làm mới'}:{title:'Room approval requests',approve:'Approve',reject:'Reject',empty:'No pending requests',error:'Unable to review requests.',refresh:'Refresh'};
 let disposed=false,generation=0;
 const node=(tag,text)=>{const x=document.createElement(tag);if(text!=null)x.textContent=text;return x},button=(text,fn)=>{const x=node('button',text);x.type='button';x.onclick=fn;return x};
 async function refresh(){const g=++generation;root.replaceChildren(node('h2',copy.title),button(copy.refresh,()=>void refresh()));const list=node('section'),err=node('p');err.setAttribute('role','alert');root.append(list,err);
  try{const data=await api('GET','/calendar/resources/'+encodeURIComponent(resourceId)+'/pending-requests');if(disposed||g!==generation)return;
   if(!data.requests.length)list.append(node('p',copy.empty));
   for(const r of data.requests){const row=node('div');row.append(node('p',r.requesterId+' · '+r.startsAt+' – '+r.endsAt));let locked=false;
    const approve=button(copy.approve,()=>void decide('approved')),reject=button(copy.reject,()=>void decide('rejected'));
    async function decide(state){if(locked)return;locked=true;approve.disabled=reject.disabled=true;try{await api('POST','/calendar/resource-requests/'+r.id,{state,expectedRevision:r.revision});await refresh()}catch{err.textContent=copy.error;locked=false;approve.disabled=reject.disabled=false}}
    row.append(approve,reject);list.append(row)}
  }catch{if(!disposed&&g===generation)err.textContent=copy.error}
 }
 void refresh();return {refresh,dispose(){disposed=true;generation++;root.replaceChildren()}}
}
