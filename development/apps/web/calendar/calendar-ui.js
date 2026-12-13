import {addDays as dadd,startOfWeek,isoWeekNumber,monthGridRange,daySlots,moveTimed,moveAllDay,compactTimedSlots} from './time-grid.js';
// Provisional native module. Host provides the existing authenticated API client,
// locale and theme. No login, storage, independent session or global namespace.
const messages={
 en:{calendar:'Calendar',today:'Today',day:'Day',week:'Week',month:'Month',agenda:'Agenda',previous:'Previous',next:'Next',create:'Create event',title:'Title',allDay:'All day',start:'Start',end:'End (exclusive)',startTime:'Start time',endTime:'End time',save:'Save',cancel:'Cancel',delete:'Cancel event',busy:'Busy',empty:'No events',loading:'Loading…',error:'Unable to load calendar',invalid:'Check the dates, times and permissions.',close:'Close',location:'Location',description:'Description',choose:'Calendar',private:'Private',edit:'Edit',noCalendar:'No calendars. Create a personal calendar first.',newCalendar:'New calendar',name:'Calendar name'},
 ko:{calendar:'캘린더',today:'오늘',day:'일',week:'주',month:'월',agenda:'일정 목록',previous:'이전',next:'다음',create:'일정 만들기',title:'제목',allDay:'종일',start:'시작',end:'종료일(미포함)',startTime:'시작 시간',endTime:'종료 시간',save:'저장',cancel:'취소',delete:'일정 취소',busy:'바쁨',empty:'일정 없음',loading:'불러오는 중…',error:'캘린더를 불러올 수 없습니다.',invalid:'날짜, 시간 및 권한을 확인하세요.',close:'닫기',location:'위치',description:'설명',choose:'캘린더',private:'비공개',edit:'수정',noCalendar:'캘린더 없음. 개인 캘린더를 먼저 생성하세요.',newCalendar:'캘린더 추가',name:'캘린더 이름'},
 vi:{calendar:'Lịch',today:'Hôm nay',day:'Ngày',week:'Tuần',month:'Tháng',agenda:'Lịch trình',previous:'Trước',next:'Sau',create:'Tạo sự kiện',title:'Tiêu đề',allDay:'Cả ngày',start:'Bắt đầu',end:'Ngày kết thúc (không gồm)',startTime:'Giờ bắt đầu',endTime:'Giờ kết thúc',save:'Lưu',cancel:'Hủy',delete:'Hủy sự kiện',busy:'Bận',empty:'Không có sự kiện',loading:'Đang tải…',error:'Không thể tải lịch.',invalid:'Kiểm tra ngày, giờ và quyền.',close:'Đóng',location:'Địa điểm',description:'Mô tả',choose:'Lịch',private:'Riêng tư',edit:'Sửa',noCalendar:'Chưa có lịch. Tạo lịch cá nhân trước.',newCalendar:'Lịch mới',name:'Tên lịch'}
};
const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el};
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
// Minute inputs cannot represent seconds or distinguish two instants in a DST fold.
// Preserve each unchanged endpoint independently, using the editor's opening zone.
export function resolveTimedEdit(original,viewerZone,start,end){
 const endpoint=(fields,instant)=>{
  const [date,clock]=fields;
  if(instant&&date===dayIn(instant,viewerZone)&&clock===timeIn(instant,viewerZone))return instant;
  return fromLocal(date,clock,viewerZone)
 };
 const startsAt=start?endpoint(start,original?.startsAt):original?.startsAt;
 const endsAt=endpoint(end,original?.endsAt);
 if(!(Date.parse(endsAt)>Date.parse(startsAt)))throw Error('Invalid time range');
 return {allDay:false,zone:original?.zone??viewerZone,startsAt,endsAt}
}
export function mountCalendar(root,{api,locale='en',zone='Asia/Bangkok',now=()=>new Date(),loadTaskMilestones=null,onOpenTask=null,loadLinkedRecords=null,onOpenLinkedRecord=null,loadProjects=null,manageRelatedRecords=false,viewOptions={},onOpenSettings=null,actorId=null,loadDirectory=null,buildReferenceLink=null,initialReference=null,onOpenEditorWindow=null,editorOnly=false,onEditorSaved=null,onEditorClosed=null}){
 const t=messages[locale]??messages.en;root.classList.add('dice-calendar-module');if(onOpenSettings)root.classList.add('dc-reference-shell');root.replaceChildren();const phone=document.documentElement.dataset.diceMobile==='true';let anchor=dayIn(now(),zone),mode=phone?'three':'week',calendars=[],events=[],generation=0,disposed=false,options=normalizeCalendarOptions(viewOptions);
 const host=!!onOpenSettings,ux=(en,ko,vi)=>locale==='ko'?ko:locale==='vi'?vi:en;
 let panelMode='calendar',panelGeneration=0,taskItems=[],showTasks=true,showInvitations=true,scrollToWork=true,initializing=null;
 let slotTrack=null,pendingGridDraw=false;
 let allDayRange='';
 const hhmm=m=>String(Math.floor((m%1440)/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
 function applyStyle(){root.dataset.eventStyle=options.eventStyle;root.dataset.dimPast=String(options.dimPast)}applyStyle();
 const header=node('header',undefined,'dc-header'),section=node('h2',t.calendar),create=node('button',t.create,'dc-primary');create.type='button';create.disabled=true;header.append(section);if(onOpenSettings){const gear=node('button','⚙','dc-settings-button');gear.type='button';gear.setAttribute('aria-label',locale==='ko'?'설정':locale==='vi'?'Cài đặt':'Settings');gear.onclick=onOpenSettings;header.append(gear)}else header.append(create);
 const layout=node('div',undefined,'dc-layout'),sidebar=node('aside',undefined,'dc-sidebar'),main=node('section',undefined,'dc-main'),bar=node('div',undefined,'dc-toolbar'),label=node('strong'),status=node('div',undefined,'dc-status'),grid=node('div',undefined,'dc-grid');status.setAttribute('role','status');
 const btn=(label,fn,cls='')=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
 const prev=btn('‹',()=>move(-1),'dc-date-arrow');prev.setAttribute('aria-label',t.previous);const next=btn('›',()=>move(1),'dc-date-arrow');next.setAttribute('aria-label',t.next);
 const modes=node('div',undefined,'dc-modes'),modeButtons={};for(const m of (phone?['day','three','week','month','agenda']:['day','week','month','agenda'])){const b=btn(m==='three'?ux('3 days','\uc0bc\uc77c','3 ng\u00e0y'):t[m],()=>{mode=m;scrollToWork=true;void refresh()});modeButtons[m]=b;modes.append(b)}
 const todayButton=btn(t.today,()=>{anchor=dayIn(now(),zone);scrollToWork=true;void refresh()},'dc-today');bar.append(todayButton,prev,next,label,modes);main.append(bar,status,grid);layout.append(sidebar,main);root.append(header,layout);
 if(editorOnly)root.classList.add('dc-editor-only');
 const secondary=node('section',undefined,'dc-secondary');secondary.hidden=true;root.append(secondary);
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

 function dates(){
  if(mode==='day')return [anchor,dadd(anchor,1)];
  if(mode==='three')return [anchor,dadd(anchor,3)];
  if(mode==='week'){const start=startOfWeek(anchor,options.weekStart);return [start,dadd(start,7)]}
  if(mode==='month')return monthGridRange(anchor,options.weekStart);
  return [anchor,dadd(anchor,30)];
 }
 function move(n){if(mode==='month'){const x=new Date(anchor.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);anchor=x.toISOString().slice(0,10)}else anchor=dadd(anchor,n*(mode==='day'?1:mode==='three'?3:mode==='week'?7:30));void refresh()}
 const manageText=locale==='ko'?{search:'일정 검색',duplicate:'일정 복제',move:'캘린더 이동',scope:'복제본은 비공개이며 참석자·예약·프로젝트 연결은 복사하지 않습니다.',resize:'일정 길이 변경',rule:'반복 규칙 변경',tasks:'업무 기한'}:locale==='vi'?{search:'Tìm sự kiện',duplicate:'Nhân bản sự kiện',move:'Chuyển lịch',scope:'Bản sao riêng tư, không sao chép khách mời hoặc đặt chỗ.',resize:'Đổi thời lượng',rule:'Sửa quy tắc lặp',tasks:'Hạn công việc'}:{search:'Search events',duplicate:'Duplicate event',move:'Move to calendar',scope:'Private copy. Guests, bookings and explicit project links are not copied.',resize:'Change duration',rule:'Edit repeat rule',tasks:'Task deadlines'};
 function searchEvents(){
  const {d,form,err}=dialog(manageText.search),input=field(form,manageText.search,'search'),out=node('section');input.required=true;input.maxLength=200;
  form.append(btn(manageText.search,async()=>{try{const [start,end]=dates(),q=scoped(new URLSearchParams({query:input.value,startDate:start,endDateExclusive:end,zone}));for(const id of chosen)q.append('calendarId',id);if(host&&showInvitations)q.set('invitationMode',chosen.size?'include':'only');out.replaceChildren();if(!chosen.size&&calendars.length&&!(host&&showInvitations)){out.append(node('p',t.empty));return}const r=await api('GET','/calendar/search?'+q);if(!d.open)return;for(const e of r.events)out.append(btn(e.title,()=>{d.close();if(e.occurrenceKey)openOccurrence(e);else void openEvent(e.id)}));if(!r.events.length)out.append(node('p',t.empty))}catch{err.textContent=t.invalid}}),out,err,btn(t.close,()=>d.close()))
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
 function resizeEvent(e,proposed=null){
  const {d,form,err}=dialog(manageText.resize),x=e.time,viewerZone=zone;sourceDialog(d,e);if(e.occurrenceKey){d.dataset.occurrenceKey=e.occurrenceKey;d.dataset.seriesRevision=String(e.seriesRevision);d.dataset.exceptionRevision=String(e.exceptionRevision)}form.append(node('p',e.title));const end=field(form,t.end,'date',proposed?.day??(x.allDay?x.endDateExclusive:dayIn(x.endsAt,zone))),et=x.allDay?null:field(form,t.endTime,'time',proposed?.clock??timeIn(x.endsAt,zone));
  footer(form,d,err,()=>{const time=x.allDay?{...x,endDateExclusive:end.value}:resolveTimedEdit(x,viewerZone,null,[end.value,et.value]);return e.occurrenceKey?occurrenceCommand(e,'moved',time):api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch:{time}})})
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
 function drawSidebar(){
  const focusedDate=document.activeElement?.matches('.dc-mini-day')&&sidebar.contains(document.activeElement)
   ? document.activeElement.getAttribute('aria-label') : null;
  sidebar.replaceChildren();if(onOpenSettings){const mini=node('div',undefined,'dc-mini-month'),top=node('div',undefined,'dc-mini-top'),month=anchor.slice(0,7),first=month+'-01',start=startOfWeek(first,options.weekStart);const shift=n=>{const x=new Date(first+'T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);anchor=x.toISOString().slice(0,10);void refresh()};top.append(btn('‹',()=>shift(-1)),node('strong',new Intl.DateTimeFormat(locale,{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(first+'T12:00:00Z'))),btn('›',()=>shift(1)));mini.append(top);const days=node('div',undefined,'dc-mini-grid');for(let i=0;i<7;i++)days.append(node('span',new Intl.DateTimeFormat(locale,{weekday:'narrow',timeZone:'UTC'}).format(new Date(Date.UTC(2026,10,1+(options.weekStart+i)%7,12)))));for(let i=0;i<42;i++){const date=dadd(start,i),b=btn(String(Number(date.slice(8))),()=>{anchor=date;scrollToWork=true;void refresh()},'dc-mini-day');b.setAttribute('aria-label',date);b.dataset.outside=String(!date.startsWith(month));b.dataset.today=String(date===dayIn(now(),zone));b.setAttribute('aria-pressed',String(date===anchor));days.append(b)}mini.append(days);sidebar.append(mini)}sidebar.append(node('h3',ux('My calendars','내 캘린더','Lịch của tôi')));if(typeof loadProjects==='function'){const p=selectField(sidebar,pc.project,[['all',pc.all],['unassigned',pc.none],...projects.map(p=>[p.id,projectLabel(p)])]);p.value=projectScope;p.onchange=()=>{projectScope=p.value;grid.replaceChildren();void refresh()}}for(const cal of calendars){const l=node('label',undefined,'dc-check'),cb=node('input');cb.type='checkbox';cb.checked=!excluded.has(cal.id);cb.onchange=()=>{if(cb.checked)excluded.delete(cal.id);else excluded.add(cal.id);void refresh()};l.append(cb,node('span',cal.name==='My Calendar'&&cal.ownerId===actorId?ux('My Calendar','내 캘린더','Lịch của tôi'):cal.name));const row=node('div',undefined,'dc-calendar-row');row.append(l);if(cal.permission==='manage'){const share=btn('⋯',()=>void calendarGrants(cal),'dc-calendar-menu');share.setAttribute('aria-label',settings.grants+' · '+cal.name);share.title=settings.grants;row.append(share)}sidebar.append(row)}if(host&&typeof loadTaskMilestones==='function'){const l=node('label',undefined,'dc-check'),cb=node('input');cb.type='checkbox';cb.checked=showTasks;cb.onchange=()=>{showTasks=cb.checked;void refresh()};l.append(cb,node('span',manageText.tasks));sidebar.append(l)}if(host){const l=node('label',undefined,'dc-check'),cb=node('input');cb.type='checkbox';cb.checked=showInvitations;cb.onchange=()=>{showInvitations=cb.checked;void refresh()};l.append(cb,node('span',ux('Invitations','초대 일정','Lời mời')));sidebar.append(l)}sidebar.append(btn('+ '+t.newCalendar,()=>openCalendarForm(),'dc-add-calendar'));
  if(focusedDate)sidebar.querySelector('.dc-mini-day[aria-label="'+focusedDate+'"]')?.focus({preventScroll:true});
 }
 function openAvailability(){
  const copy=locale==='ko'?{title:'선택 캘린더 가용시간',hint:'선택한 캘린더의 바쁜 시간만 표시합니다. 개인 전체 일정을 보장하지 않습니다.',unknown:'확인 불가',none:'등록된 바쁜 일정 없음'}:locale==='vi'?{title:'Thời gian bận theo lịch',hint:'Chỉ hiển thị thời gian bận của lịch đã chọn. Không đảm bảo lịch cá nhân đầy đủ.',unknown:'Không xác định',none:'Không có thời gian bận đã ghi'}:{title:'Calendar availability',hint:'Busy times in selected calendars only; not complete personal availability.',unknown:'Unknown',none:'No recorded busy time'};
  const {d,form,err}=dialog(copy.title),out=node('section',t.loading);form.append(node('p',copy.hint),out,err,btn(t.close,()=>d.close()));
  const [start,end]=dates(),q=new URLSearchParams({startDate:start,endDateExclusive:end,zone});for(const id of chosen)q.append('calendarId',id);
  if(!chosen.size){out.textContent=t.noCalendar;return}
  api('GET','/calendar/availability?'+q).then(r=>{if(!d.open)return;out.replaceChildren();for(const cal of r.calendars){const h=node('h4',calendars.find(c=>c.id===cal.calendarId)?.name??copy.unknown);out.append(h);if(cal.state!=='known'){out.append(node('p',copy.unknown));continue}if(!cal.busy.length)out.append(node('p',copy.none));for(const x of cal.busy)out.append(node('p',x.allDay?x.startDate+' – '+x.endDateExclusive+' · '+t.allDay:dayIn(x.startsAt,zone)+' '+timeIn(x.startsAt,zone)+' – '+dayIn(x.endsAt,zone)+' '+timeIn(x.endsAt,zone)))}}).catch(()=>{if(d.open)out.textContent=t.error})
 }
 bar.append(btn(locale==='ko'?'가용시간':locale==='vi'?'Thời gian bận':'Availability',openAvailability));
 let drag=null,resizeDrag=null;const laneLimit=()=>['week','three'].includes(mode)?(grid.clientWidth<1000?2:4):8;let lastLaneLimit=laneLimit();
 const moveLabel=locale==='ko'?'일정 이동 확인':locale==='vi'?'Xác nhận đổi lịch':'Confirm event move';
 // Lane redraws reuse the event objects. Keep each control tied to its exact
 // occurrence, even when several occurrences share an ID.
 const desktopEvents=host&&!phone?new WeakMap():null;
 function eventButton(e){const title=e.kind==='busy'?t.busy:e.title,time=e.time.allDay?t.allDay:timeIn(e.time.startsAt,zone);const b=btn(time+' · '+title,()=>{if(e.kind!=='busy'){if(e.occurrenceKey)openOccurrence(e);else void openEvent(e.id)}},'dc-event');b.disabled=e.kind==='busy';if(e.id)b.dataset.eventId=e.id;desktopEvents?.set(b,e);if(e.myResponse)b.dataset.myResponse=e.myResponse;b.dataset.past=String(e.time.allDay?e.time.endDateExclusive<=dayIn(now(),zone):Date.parse(e.time.endsAt)<+now());return b}
 function confirmMove(e,day,minute){
  try{const time=e.time.allDay?moveAllDay(e,day):moveTimed(e,day,minute,zone,fromLocal),{d,form,err}=dialog(moveLabel);form.append(node('p',e.title),node('p',time.allDay?time.startDate+' – '+time.endDateExclusive:dayIn(time.startsAt,zone)+' '+timeIn(time.startsAt,zone)+' – '+dayIn(time.endsAt,zone)+' '+timeIn(time.endsAt,zone)));
   footer(form,d,err,()=>e.occurrenceKey?occurrenceCommand(e,'moved',time):api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch:{time}}))
  }catch{status.textContent=t.invalid}
 }
 // A separate handle avoids nested interactive buttons. It is limited to
 // editable, unambiguous single-day blocks. The reviewed duration editor is
 // also the keyboard path. No local visual change is treated as a DB write.
 function resizeHandle(track,b,item,e,d){
  if(item.ambiguous||e.kind==='busy'||!(e.canEdit||e.canEditOccurrence)||dayIn(e.time.startsAt,zone)!==d||dayIn(e.time.endsAt,zone)!==d||item.end-item.start<15)return;
  const handle=btn('',()=>{},'dc-resize-handle'),caption=manageText.resize+' / '+e.title;
  handle.setAttribute('aria-label',manageText.resize+' / '+timeIn(e.time.startsAt,zone));handle.setAttribute('aria-description',e.title);handle.title=caption;handle.dataset.eventId=e.id;
  desktopEvents?.set(handle,e);
  handle.style.top=item.end/1440*100+'%';handle.style.left=item.lane/item.lanes*100+'%';handle.style.width=100/item.lanes+'%';
  const preview=node('div',undefined,'dc-resize-preview');preview.hidden=true;preview.setAttribute('aria-hidden','true');preview.style.left=handle.style.left;preview.style.width=handle.style.width;
  track.append(preview,handle);
  let suppressClick=false;
  const clear=()=>{resizeDrag=null;preview.hidden=true;delete b.dataset.resizing;delete handle.dataset.dragging};
  const snapped=ev=>{const r=track.getBoundingClientRect();return Math.min(1440,Math.max(Math.ceil((item.start+15)/15)*15,Math.round((ev.clientY-r.top)/r.height*96)*15))};
  handle.onpointerdown=ev=>{if(ev.button!==0||resizeDrag||drag)return;ev.preventDefault();ev.stopPropagation();handle.focus();suppressClick=false;resizeDrag={seq:generation,id:ev.pointerId,handle,startY:ev.clientY,minute:item.end};handle.setPointerCapture(ev.pointerId)};
  handle.onpointermove=ev=>{const r=resizeDrag;if(!r||r.handle!==handle||r.id!==ev.pointerId||r.seq!==generation||Math.abs(ev.clientY-r.startY)<4&&!r.moved)return;ev.stopPropagation();r.moved=true;r.minute=snapped(ev);preview.hidden=false;preview.style.top=item.start/1440*100+'%';preview.style.height=(r.minute-item.start)/1440*100+'%';preview.textContent=hhmm(item.start)+' - '+(r.minute===1440?'24:00':hhmm(r.minute));b.dataset.resizing='true';handle.dataset.dragging='true'};
  handle.onpointerup=ev=>{const r=resizeDrag;if(!r||r.handle!==handle||r.id!==ev.pointerId)return;ev.stopPropagation();const valid=r.seq===generation&&!disposed;clear();if(!valid)return;suppressClick=true;if(!r.moved){resizeEvent(e);return}
   if(r.minute===item.end)return;
   try{const day=r.minute===1440?dadd(d,1):d,clock=r.minute===1440?'00:00':hhmm(r.minute);const endsAt=fromLocal(day,clock,zone);if(Date.parse(endsAt)<=Date.parse(e.time.startsAt))throw Error('Invalid duration');resizeEvent(e,{day,clock})}catch{status.textContent=t.invalid}
  };
  handle.onpointercancel=()=>{suppressClick=true;clear()};handle.onlostpointercapture=()=>{if(resizeDrag?.handle===handle)clear()};
  handle.onkeydown=ev=>{if(ev.key==='Escape'&&resizeDrag?.handle===handle){ev.preventDefault();suppressClick=true;clear()}};
  handle.onclick=ev=>{ev.stopPropagation();if(suppressClick&&ev.detail!==0){suppressClick=false;return}if(!resizeDrag)resizeEvent(e)};
 }
 function drawAllDayToggle(range){
  const wasExpanded=allDayRange===range&&grid.dataset.allDayExpanded==='true';
  allDayRange=range;
  delete grid.dataset.allDayExpanded;
  const lists=[...grid.querySelectorAll('.dc-day-head .dc-all-day')];
  if(!lists.some(list=>list.scrollHeight>list.clientHeight))return;
  const height=Math.max(...lists.map(list=>list.scrollHeight));
  grid.style.setProperty('--dc-all-day-content-height',height+'px');
  const toggle=btn(t.allDay,()=>setExpanded(toggle.getAttribute('aria-expanded')==='false'),'dc-all-day-toggle');
  function setExpanded(expanded){
   grid.dataset.allDayExpanded=String(expanded);
   toggle.setAttribute('aria-expanded',String(expanded));
   toggle.setAttribute('aria-label',expanded
    ? ux('Collapse all-day events','종일 일정 접기','Thu gọn sự kiện cả ngày')
    : ux('Expand all-day events','종일 일정 펼치기','Mở rộng sự kiện cả ngày'));
  }
  toggle.setAttribute('aria-controls',lists.map(list=>{list.id='dc-all-day-'+crypto.randomUUID();return list.id}).join(' '));
  setExpanded(wasExpanded);
  grid.querySelector('.dc-axis-all').replaceWith(toggle);
 }
 function draw(){
  if(host&&!phone&&panelMode!=='calendar')return;
  // The grid owns pointer capture for an empty-slot gesture. Keep that track
  // mounted until pointerup or cancellation, then paint the latest data.
  if(slotTrack&&grid.contains(slotTrack)){pendingGridDraw=true;return}
  slotTrack=null;pendingGridDraw=false;
  const [start,end]=dates(),timeGrid=['day','three','week'].includes(mode);
  const monthLayout=host&&!phone&&mode==='month';
  label.textContent=mode==='month'?anchor.slice(0,7):start+(mode==='day'?'':' – '+dadd(end,-1));
  if(options.weekNumbers)label.textContent+=' · W'+isoWeekNumber(anchor);
  for(const [m,b] of Object.entries(modeButtons))b.setAttribute('aria-pressed',String(mode===m));
  const focused=grid.contains(document.activeElement)?document.activeElement:null;
  const focusedDate=focused?.matches('h4[role=button]')?focused.closest('.dc-day')?.dataset.date:null;
  const focusedTrack=focused?.matches('.dc-create-slot.dc-time-track')?focused.dataset.date:null;
  const focusedAllDayToggle=focused?.matches('.dc-all-day-toggle');
  // A desktop lane change replaces even the buttons outside dense groups.
  const focusedEvent=desktopEvents?.get(focused);
  const focusedEventDay=focusedEvent&&focused.closest('.dc-day')?.dataset.date;
  const previousScroll=grid.scrollTop,previousLeft=grid.scrollLeft,previousMode=grid.dataset.mode;grid.replaceChildren();
  Object.assign(grid.dataset,{mode,anchor,weekStart:options.weekStart,zone});
  grid.lang=locale;
  drag=null;resizeDrag=null;lastLaneLimit=laneLimit();
  if(host&&timeGrid){const axis=node('section',undefined,'dc-time-axis'),head=node('div',undefined,'dc-day-head'),offsetDate=new Date(anchor+'T12:00:00Z'),offset=new Intl.DateTimeFormat('en',{timeZone:zone,timeZoneName:'shortOffset'}).formatToParts(phone?now():offsetDate).find(x=>x.type==='timeZoneName')?.value??zone;head.append(node('span',offset,'dc-zone'),node('span',t.allDay,'dc-axis-all'));if(options.secondaryZone){const b=node('span',new Intl.DateTimeFormat(locale,{timeZone:options.secondaryZone,timeZoneName:'shortOffset'}).formatToParts(offsetDate).find(x=>x.type==='timeZoneName')?.value??options.secondaryZone,'dc-secondary-zone');b.title=options.secondaryZone+' · '+anchor;head.append(b)}axis.append(head);const track=node('div',undefined,'dc-time-track');for(let h=0;h<24;h++){const tick=node('span',hhmm(h*60),'dc-hour');tick.style.top=h/24*100+'%';track.append(tick)}axis.append(track);grid.append(axis)}

  const dateLocale=ux('en-US','ko-KR','vi-VN');
  const shortDate=new Intl.DateTimeFormat(dateLocale,{weekday:'short',month:'numeric',day:'numeric',timeZone:'UTC'});
  const dateValue=d=>new Date(d+'T12:00:00Z');
  let nextMonthWeek=start,monthDate,monthDay;
  if(monthLayout){
   monthDate=new Intl.DateTimeFormat(dateLocale,{month:locale==='ko'?'long':'numeric',day:'numeric',timeZone:'UTC'});
   monthDay=new Intl.NumberFormat(dateLocale);
   const weekday=new Intl.DateTimeFormat(dateLocale,{weekday:'short',timeZone:'UTC'});
   for(let i=0;i<7;i++)grid.append(node('span',weekday.format(dateValue(dadd(start,i))),'dc-month-weekday'));
  }
  for(let d=start;d<end;d=dadd(d,1)){
   if(monthLayout&&options.weekNumbers&&d===nextMonthWeek){
    // Thursday belongs to the ISO week represented by either supported row start.
    const week=isoWeekNumber(dadd(d,4-options.weekStart));
    const gutter=node('span',String(week),'dc-month-week');
    gutter.setAttribute('role','note');
    gutter.setAttribute('aria-label',ux('Week '+week,week+'주', 'Tuần '+week));
    grid.append(gutter);
    nextMonthWeek=dadd(d,7);
   }
   const cell=node('section',undefined,'dc-day');
   cell.dataset.date=d;
   cell.dataset.today=String(d===dayIn(now(),zone));
   const date=dateValue(d),dateLabel=shortDate.format(date);
   const dayOfMonth=date.getUTCDate();
   const heading=node('h4',monthLayout?(d===start||dayOfMonth===1?monthDate.format(date):monthDay.format(dayOfMonth)):dateLabel);
   if(monthLayout)heading.setAttribute('aria-label',dateLabel);
   const dayHead=host&&timeGrid?node('div',undefined,'dc-day-head'):cell;dayHead.append(heading);if(host&&timeGrid)cell.append(dayHead);if(host){heading.tabIndex=0;heading.setAttribute('role','button');const selectDay=()=>{anchor=d;mode='day';scrollToWork=true;void refresh()};heading.onclick=selectDay;heading.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();selectDay()}}}
   const slots=daySlots(events,d,zone),daily=[...slots.allDay,...slots.timed.map(x=>x.event)];
   if(timeGrid){
    const all=node('div',undefined,'dc-all-day');for(const e of slots.allDay){const b=eventButton(e);if(e.kind!=='busy'&&(e.canEdit||e.canEditOccurrence)&&e.time.startDate===d){b.draggable=true;b.ondragstart=ev=>{drag={event:e,seq:generation};ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain','DICE calendar move')};b.ondragend=()=>{drag=null}}all.append(b)}
    all.ondragover=ev=>{if(drag?.seq===generation&&drag.event.time.allDay)ev.preventDefault()};all.ondrop=ev=>{if(drag?.seq!==generation||!drag.event.time.allDay)return;ev.preventDefault();const e=drag.event;drag=null;confirmMove(e,d,0)};if(host){all.classList.add('dc-create-slot');all.onclick=ev=>{if(!ev.target.closest('button')&&canCreate())openEditor(null,{day:d,allDay:true})};if(showTasks)for(const item of taskItems.filter(x=>dayIn(x.dueAt,zone)===d)){const b=btn('✓ '+timeIn(item.dueAt,zone)+' '+item.title,()=>onOpenTask?.(item.taskId,item.taskRevision),'dc-task-milestone');b.title=manageText.tasks+' · '+item.milestoneKind+' · '+item.title;all.append(b)}if(canCreate()){const add=btn('+',()=>openEditor(null,{day:d,allDay:true}),'dc-all-day-add');add.setAttribute('aria-label',ux('Create all-day event on ','종일 일정 만들기 ','Tạo sự kiện cả ngày ')+d);add.title=t.create;dayHead.append(add)}}dayHead.append(all);
    const track=node('div',undefined,'dc-time-track');track.dataset.date=d;if(host&&options.workingHours.enabled){for(const [a,b] of [[0,options.workingHours.start],[options.workingHours.end,1440]])if(b>a){const shade=node('div',undefined,'dc-nonworking');shade.style.top=a/1440*100+'%';shade.style.height=(b-a)/1440*100+'%';track.append(shade)}}
    if(!host)for(let h=0;h<24;h++){const tick=node('span',hhmm(h*60),'dc-hour');tick.style.top=h/24*100+'%';track.append(tick)}
    for(const item of (host?compactTimedSlots(slots.timed,lastLaneLimit):slots.timed)){
     if(item.overflow){
      const caption=ux('Overlapping events','겹치는 일정','Sự kiện trùng giờ'),interval=hhmm(item.start)+'–'+(item.end===1440?'24:00':hhmm(item.end)),summary=caption+' ('+item.items.length+')',b=btn(summary,()=>{
       const {d,form}=dialog(summary+' · '+interval);d.classList.add('dc-dense-dialog');
       for(const row of item.items){const event=row.event,button=eventButton(event);if(event.kind!=='busy'){button.addEventListener('click',()=>d.close(),{capture:true,once:true})}form.append(button)}
       form.append(btn(t.close,()=>d.close()))
      },'dc-timed dc-overflow-events');b.dataset.startMinute=String(item.start);b.dataset.endMinute=String(item.end);b.title=summary+' · '+interval;b.setAttribute('aria-label',b.title);b.append(node('small',interval,'dc-overflow-time'));b.style.top=item.start/1440*100+'%';b.style.height=Math.max(30,item.end-item.start)/1440*100+'%';b.style.left='0';b.style.width='100%';track.append(b);
      if(desktopEvents){
       const retained=focusedEventDay===d&&item.items.some(row=>row.event===focusedEvent);
       desktopEvents.set(b,retained?focusedEvent:item.items.find(row=>row.event.kind!=='busy')?.event);
      }
      continue
     }
     const e=item.event,b=eventButton(e);b.classList.add('dc-timed');b.style.top=item.start/1440*100+'%';b.style.height=(item.end-item.start)/1440*100+'%';b.style.left=item.lane/item.lanes*100+'%';b.style.width=100/item.lanes+'%';b.title=b.textContent;
     if(!item.ambiguous&&e.kind!=='busy'&&(e.canEdit||e.canEditOccurrence)&&dayIn(e.time.startsAt,zone)===d){
      b.draggable=true;b.ondragstart=ev=>{drag={event:e,seq:generation};ev.dataTransfer.effectAllowed='move';ev.dataTransfer.setData('text/plain','DICE calendar move')};b.ondragend=()=>{drag=null}
     }track.append(b);if(host)resizeHandle(track,b,item,e,d)
    }
    track.ondragover=ev=>{if(drag?.seq===generation&&!drag.event.time.allDay){ev.preventDefault();ev.dataTransfer.dropEffect='move'}};
    track.ondrop=ev=>{if(!drag||drag.seq!==generation||drag.event.time.allDay)return;ev.preventDefault();const e=drag.event;drag=null;const box=track.getBoundingClientRect(),minute=Math.max(0,Math.min(1425,Math.round((ev.clientY-box.top)/box.height*96)*15));confirmMove(e,d,minute)};
    if(host){track.classList.add('dc-create-slot');track.tabIndex=0;track.setAttribute('aria-label',ux('Create event on ','일정 만들기 ','Tạo sự kiện ngày ')+d);const minuteAt=y=>Math.max(0,Math.min(1425,Math.floor((y-track.getBoundingClientRect().top)/track.getBoundingClientRect().height*96)*15));let down=null;
     const preview=node('div',undefined,'dc-drag-preview');preview.hidden=true;preview.setAttribute('aria-hidden','true');track.append(preview);
     const clearPreview=()=>{
      down=null;preview.hidden=true;
      if(slotTrack===track){slotTrack=null;if(pendingGridDraw)draw()}
     };
     track.onpointerdown=ev=>{if(ev.button!==0||ev.target.closest('button')||!canCreate()||slotTrack&&grid.contains(slotTrack))return;down={minute:minuteAt(ev.clientY),y:ev.clientY,pointerId:ev.pointerId};if(!phone||ev.pointerType!=='touch')track.setPointerCapture(ev.pointerId);if(!phone)slotTrack=track};
     track.onpointermove=ev=>{if(phone&&ev.pointerType==='touch'&&down&&Math.abs(ev.clientY-down.y)>8){clearPreview();return}if(!down||down.pointerId!==ev.pointerId||Math.abs(ev.clientY-down.y)<=8)return;const minute=minuteAt(ev.clientY),first=Math.min(minute,down.minute),last=Math.min(1440,Math.max(minute,down.minute)+15);preview.hidden=false;preview.style.top=first/1440*100+'%';preview.style.height=(last-first)/1440*100+'%';preview.textContent=hhmm(first)+' - '+(last===1440?'24:00':hhmm(last))};
     track.onpointerup=ev=>{if(!down||down.pointerId!==ev.pointerId)return;const start=down,m=minuteAt(ev.clientY);clearPreview();if(phone&&ev.pointerType==='touch'&&Math.abs(ev.clientY-start.y)>8||panelMode!=='calendar'||!canCreate())return;const duration=Math.abs(ev.clientY-start.y)>8?Math.max(15,Math.abs(m-start.minute)+15):options.duration;openEditor(null,{day:d,minute:Math.min(m,start.minute),duration})};track.onpointercancel=clearPreview;track.onlostpointercapture=clearPreview;track.onkeydown=ev=>{if(ev.target===track&&(ev.key==='Enter'||ev.key===' ')&&canCreate()){ev.preventDefault();openEditor(null,{day:d,minute:540})}};
     if(d===dayIn(now(),zone)){const [h,m]=timeIn(now(),zone).split(':').map(Number),line=node('div',undefined,'dc-current-time');line.style.top=(h*60+m)/1440*100+'%';track.append(line)}}
    cell.append(track)
   }else{
    const entries=daily.map(e=>()=>eventButton(e));
    if(host&&showTasks)for(const item of taskItems.filter(x=>dayIn(x.dueAt,zone)===d))entries.push(()=>btn('✓ '+item.title,()=>onOpenTask?.(item.taskId,item.taskRevision),'dc-task-milestone'));
    const compact=host&&mode==='month',limit=compact?3:entries.length;
    for(const make of entries.slice(0,limit))cell.append(make());
    if(compact&&entries.length>limit){
     const n=entries.length-limit,text=ux('+'+n+' more','+'+n+'개 더 보기','+'+n+' mục nữa'),more=btn(text,()=>{
      const {d:popup,form}=dialog(d+' · '+ux('Events and tasks','일정 및 업무','Sự kiện và công việc'));popup.classList.add('dc-dense-dialog','dc-month-detail');
      for(const make of entries){const control=make();control.addEventListener('click',()=>popup.close(),{capture:true,once:true});form.append(control)}
      form.append(btn(t.close,()=>popup.close()))
     },'dc-month-more');
     more.setAttribute('aria-label',text+' · '+d);cell.append(more)
    }
    if(compact)cell.onclick=ev=>{if(!ev.target.closest('button,h4')&&canCreate())openEditor(null,{day:d,allDay:true})}
   }

   if(mode==='agenda'&&!daily.length&&!(host&&showTasks&&taskItems.some(x=>dayIn(x.dueAt,zone)===d)))continue;grid.append(cell)
  }
  if(host&&timeGrid)drawAllDayToggle(start+'/'+end);
  else{allDayRange='';delete grid.dataset.allDayExpanded}
  if(!grid.children.length)grid.append(node('p',t.empty));if(host&&timeGrid){grid.scrollTop=scrollToWork?Math.max(0,(options.workingHours.enabled?options.workingHours.start/60:0)*48-8):previousScroll;scrollToWork=false;grid.scrollLeft=previousMode===mode?previousLeft:0}else if(previousMode!==mode||scrollToWork){grid.scrollTop=0;grid.scrollLeft=0;scrollToWork=false}
  if(focusedDate)grid.querySelector('.dc-day[data-date="'+focusedDate+'"] h4[role=button]')?.focus({preventScroll:true});
  if(focusedTrack&&!phone)grid.querySelector('.dc-day .dc-time-track[data-date="'+focusedTrack+'"]')?.focus({preventScroll:true});
  if(focusedEventDay){
   const day=grid.querySelector('.dc-day[data-date="'+focusedEventDay+'"]');
   const selector=focused.matches('.dc-resize-handle')?'.dc-resize-handle':'.dc-event';
   const controls=day?.querySelectorAll(selector+', .dc-overflow-events')??[];
   for(const button of controls)if(desktopEvents.get(button)===focusedEvent){
    button.focus({preventScroll:true});
    break;
   }
  }
  if(focusedAllDayToggle)grid.querySelector('.dc-all-day-toggle')?.focus({preventScroll:true});
 }
 const gridResize=host&&typeof ResizeObserver==='function'?new ResizeObserver(()=>{if(!disposed&&grid.dataset.mode===mode&&['week','three'].includes(mode)&&laneLimit()!==lastLaneLimit&&!root.querySelector('dialog[open]')&&!drag&&!resizeDrag&&!grid.querySelector('.dc-drag-preview:not([hidden])'))draw()}):null;gridResize?.observe(grid);
 const canCreate=()=>calendars.some(c=>['edit','manage'].includes(c.permission));
 async function refresh(){const seq=++generation;for(const d of root.querySelectorAll('dialog.dc-dense-dialog[open]'))d.close();status.textContent=t.loading;try{const [start,end]=dates();const [result,catalog]=await Promise.all([api('GET','/calendars'),typeof loadProjects==='function'?loadProjects():Promise.resolve({projects:[]})]);if(disposed||seq!==generation)return;projects=catalog.projects??[];if(projectScope!=='all'&&projectScope!=='unassigned'&&!projects.some(p=>p.id===projectScope)){projectScope='all';events=[];grid.replaceChildren()}calendars=result.calendars;if(host&&actorId&&!calendars.some(c=>c.ownerId===actorId&&c.kind==='personal')){initializing??=api('POST','/calendars/ensure-personal',{}).finally(()=>{initializing=null});const c=await initializing;if(disposed||seq!==generation)return;if(!calendars.some(x=>x.id===c.id))calendars.push(c)}chosen.clear();for(const c of calendars)if(!excluded.has(c.id))chosen.add(c.id);drawSidebar();
   const q=scoped(new URLSearchParams({startDate:start,endDateExclusive:end,zone}));for(const id of chosen)q.append('calendarId',id);
   // Empty selection in the API means all; only fetch when visible calendars exist.
   if(host&&showInvitations)q.set('invitationMode',chosen.size?'include':'only');
   const response=chosen.size||calendars.length===0||host&&showInvitations?await api('GET','/calendar/events?'+q):{events:[]};
   if(disposed||seq!==generation)return;events=response.events;taskItems=[];if(host&&showTasks&&typeof loadTaskMilestones==='function'){try{const r=await loadTaskMilestones(milestoneScope({startDate:start,endDateExclusive:end,zone}));if(disposed||seq!==generation)return;taskItems=r.milestones??[]}catch{if(disposed||seq!==generation)return;status.textContent=ux('Task deadlines unavailable','업무 기한을 불러올 수 없습니다.','Không thể tải hạn công việc.')}}if(status.textContent===t.loading)status.textContent=host?'':events.length?'':t.empty;create.disabled=!canCreate();if(!calendars.length)status.textContent=t.noCalendar;draw();
   if(host)for(const d of root.querySelectorAll('dialog[open][data-event-source]')){try{if(d.dataset.referenceId)await api('GET','/calendar/references/'+d.dataset.referenceId);const e=await api('GET','/calendar/events/'+d.dataset.eventSource+(d.dataset.occurrenceKey?'/occurrences/'+d.dataset.occurrenceKey+'/details':''));if(seq!==generation||disposed)return;if(d.open&&(d.dataset.occurrenceKey?String(e.eventRevision)!==d.dataset.eventRevision||String(e.seriesRevision)!==d.dataset.seriesRevision||String(e.exceptionRevision)!==d.dataset.exceptionRevision:String(e.revision)!==d.dataset.eventRevision||JSON.stringify(e.attendees??[])!==d.dataset.attendeeSnapshot))d.close()}catch{if(seq===generation&&!disposed&&d.open)d.close()}}
  }catch{if(seq===generation&&!disposed){status.textContent=t.error;grid.replaceChildren();for(const d of root.querySelectorAll('dialog[open][data-event-source]'))d.close()}}}
 function dialog(title){const d=node('dialog',undefined,'dc-dialog');const form=node('form'),h=node('h3',title),err=node('p',undefined,'dc-error');err.setAttribute('role','alert');h.id='dc-title-'+crypto.randomUUID();d.setAttribute('aria-labelledby',h.id);form.append(h);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,form,err}}
 function field(form,label,type,value=''){const l=node('label',undefined,'dc-field'),input=node(type==='textarea'?'textarea':'input');if(type!=='textarea')input.type=type;if(type==='checkbox')input.checked=!!value;else input.value=value;l.append(node('span',label),input);form.append(l);return input}
 function footer(form,d,err,action,{allowDismiss=()=>true}={}){const actions=node('div',undefined,'dc-dialog-actions'),save=node('button',t.save,'dc-primary'),cancel=btn(t.cancel,()=>{if(!busy&&allowDismiss())d.close()});let busy=false;save.type='submit';actions.append(cancel,save);form.append(err,actions);d.addEventListener('cancel',e=>{if(busy||!allowDismiss())e.preventDefault()});form.onsubmit=async e=>{e.preventDefault();if(busy)return;busy=true;save.disabled=cancel.disabled=true;err.textContent='';try{await action();if(editorOnly&&d.classList.contains('dc-event-editor'))onEditorSaved?.();if(d.open)d.close();if(!editorOnly)void refresh()}catch{if(d.open)err.textContent=t.invalid}finally{busy=false;save.disabled=cancel.disabled=false}};return actions}
 function openCalendarForm(){const {d,form,err}=dialog(t.newCalendar),name=field(form,t.name,'text');name.required=true;name.maxLength=200;const p=typeof loadProjects==='function'?selectField(form,pc.project,[['',pc.none],...projects.filter(p=>!p.archived_at).map(p=>[p.id,projectLabel(p)])]):null;if(p&&projects.some(x=>x.id===projectScope&&!x.archived_at))p.value=projectScope;footer(form,d,err,()=>api('POST','/calendars',{name:name.value,zone,...(p?.value?{kind:'project',projectId:p.value}:{})}))}
 const repeats=locale==='ko'?{setup:'반복 설정',freq:'반복 단위',daily:'매일',weekly:'매주',monthly:'매월',yearly:'매년',interval:'간격',endMode:'종료 조건',count:'횟수',until:'종료일',occ:'반복 일정',skip:'이 회차 취소',move:'이 회차 이동',restore:'원래 회차 복원',exceptions:'예외 일정',series:'전체 반복 일정 취소'}:locale==='vi'?{setup:'Cài đặt lặp lại',freq:'Tần suất',daily:'Hàng ngày',weekly:'Hàng tuần',monthly:'Hàng tháng',yearly:'Hàng năm',interval:'Khoảng cách',endMode:'Kết thúc',count:'Số lần',until:'Ngày kết thúc',occ:'Sự kiện lặp lại',skip:'Hủy lần này',move:'Đổi giờ lần này',restore:'Khôi phục lần này',exceptions:'Ngoại lệ',series:'Hủy cả chuỗi'}:{setup:'Set recurrence',freq:'Repeat frequency',daily:'Daily',weekly:'Weekly',monthly:'Monthly',yearly:'Yearly',interval:'Interval',endMode:'End condition',count:'Repeat count',until:'Until date',occ:'Recurring event',skip:'Cancel this occurrence',move:'Move this occurrence',restore:'Restore occurrence',exceptions:'Exceptions',series:'Cancel entire series'};
 function selectField(form,label,choices){const l=node('label',undefined,'dc-field'),s=node('select');s.setAttribute('aria-label',label);for(const [key,value] of choices){const o=node('option',value);o.value=key;s.append(o)}l.append(node('span',label),s);form.append(l);return s}
 function openRecurrence(e,series=null){
  const {d,form,err}=dialog(series?manageText.rule:repeats.setup),frequency=selectField(form,repeats.freq,[...['daily','weekly','monthly','yearly'].map(k=>[k,repeats[k]]),['monthly_ordinal',ux('Monthly by weekday','매월 같은 순번 요일','Hàng tháng theo thứ')]]),interval=field(form,repeats.interval,'number','1'),ending=selectField(form,repeats.endMode,[['count',repeats.count],['until',repeats.until],['forever',ux('Never ends','종료 없음','Không kết thúc')]]),count=field(form,repeats.count,'number','4'),until=field(form,repeats.until,'date',dadd(e.time.allDay?e.time.startDate:dayIn(e.time.startsAt,e.time.zone),30));
  interval.min='1';interval.max='52';interval.required=true;count.min='1';count.max='1000';if(series){frequency.value=series.rule.monthlyMode==='ordinal_weekday'?'monthly_ordinal':series.rule.frequency;interval.value=series.rule.interval;ending.value=series.rule.forever?'forever':series.rule.count==null?'until':'count';if(series.rule.count!=null)count.value=series.rule.count;if(series.rule.until)until.value=series.rule.until}
  const toggle=()=>{count.disabled=ending.value!=='count';until.disabled=ending.value!=='until';count.parentNode.hidden=count.disabled;until.parentNode.hidden=until.disabled};ending.onchange=toggle;toggle();
  footer(form,d,err,()=>api(series?'PATCH':'POST','/calendar/events/'+e.id+'/recurrence',{...(series?{expectedEventRevision:e.revision,expectedSeriesRevision:series.revision}:{expectedRevision:e.revision}),rule:{frequency:frequency.value==='monthly_ordinal'?'monthly':frequency.value,...(frequency.value==='monthly_ordinal'?{monthlyMode:'ordinal_weekday'}:{}),interval:Number(interval.value),...(frequency.value==='weekly'&&series?.rule.frequency==='weekly'?{weekdays:series.rule.weekdays}:{}),...(ending.value==='forever'?{forever:true}:ending.value==='count'?{count:Number(count.value)}:{until:until.value})}}))
 }
 function occurrenceCommand(e,state,time){return api('POST','/calendar/events/'+e.id+'/occurrences/'+e.occurrenceKey,{state,expectedEventRevision:e.revision,expectedSeriesRevision:e.seriesRevision,expectedRevision:e.exceptionRevision,...(time?{time}:{})})}
 function moveOccurrence(e){
  const {d,form,err}=dialog(repeats.move),x=e.time,z=x.zone,start=field(form,t.start,'date',x.allDay?x.startDate:dayIn(x.startsAt,z)),end=field(form,t.end,'date',x.allDay?x.endDateExclusive:dayIn(x.endsAt,z));
  const st=x.allDay?null:field(form,t.startTime,'time',timeIn(x.startsAt,z)),et=x.allDay?null:field(form,t.endTime,'time',timeIn(x.endsAt,z));
  footer(form,d,err,()=>occurrenceCommand(e,'moved',x.allDay?{allDay:true,zone:z,startDate:start.value,endDateExclusive:end.value}:resolveTimedEdit(x,z,[start.value,st.value],[end.value,et.value])))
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
 const referenceCopy={share:ux('Create event reference','일정 참조 링크 만들기','Tạo liên kết tham chiếu lịch'),hint:ux('This link grants no access. Only signed-in users with existing event permission can open it until expiry or source change.','이 링크로 접근권한이 추가되지 않습니다. 기존 일정 열람 권한이 있는 로그인 사용자만 만료 또는 원본 변경 전까지 열 수 있습니다.','Liên kết không cấp quyền mới. Chỉ người đã đăng nhập và có quyền xem mới mở được trước khi hết hạn hoặc nguồn đổi.'),hours:ux('Valid hours','유효 시간','Số giờ hiệu lực'),create:ux('Create link','링크 생성','Tạo liên kết'),link:ux('Event reference link','일정 참조 링크','Liên kết tham chiếu'),copy:ux('Copy link','링크 복사','Sao chép liên kết'),revoke:ux('Revoke link','링크 회수','Thu hồi liên kết'),revoked:ux('Link revoked','링크 회수됨','Đã thu hồi liên kết')};
 function openReferenceForm(e){
  const {d,form,err}=dialog(referenceCopy.share);sourceDialog(d,e);if(e.occurrenceKey){d.dataset.occurrenceKey=e.occurrenceKey;d.dataset.seriesRevision=String(e.seriesRevision);d.dataset.exceptionRevision=String(e.exceptionRevision)}
  form.append(node('p',referenceCopy.hint));const hours=selectField(form,referenceCopy.hours,[1,8,24,72,168].map(n=>[String(n),String(n)]));hours.value='24';
  const out=node('section');let op=crypto.randomUUID(),created=null;
  const make=btn(referenceCopy.create,async()=>{if(make.disabled)return;make.disabled=true;hours.disabled=true;
   try{
    const r=await api('POST','/calendar/events/'+e.id+'/references',{confirm:true,hours:Number(hours.value),expectedRevision:e.revision,...(e.occurrenceKey?{occurrenceKey:e.occurrenceKey,expectedSeriesRevision:e.seriesRevision,expectedExceptionRevision:e.exceptionRevision}:{})},{idempotencyKey:op});
    if(!d.open||disposed)return;created=r;
    const url=new URL(buildReferenceLink(r.id),location.origin);if(url.origin!==location.origin||!['https:','http:'].includes(url.protocol))throw Error('Invalid host link');
    const fieldInput=field(out,referenceCopy.link,'text',url.href);fieldInput.readOnly=true;fieldInput.select();
    out.append(node('p',r.expiresAt),btn(referenceCopy.copy,async()=>{try{await navigator.clipboard.writeText(fieldInput.value)}catch{fieldInput.focus();fieldInput.select()}}));
    const revokeOp=crypto.randomUUID(),revoke=btn(referenceCopy.revoke,async()=>{if(revoke.disabled)return;revoke.disabled=true;try{await api('POST','/calendar/references/'+r.id+'/revoke',{confirm:true},{idempotencyKey:revokeOp});out.replaceChildren(node('p',referenceCopy.revoked))}catch{err.textContent=t.invalid;revoke.disabled=false}});out.append(revoke);err.textContent=''
   }catch{if(d.open){err.textContent=t.invalid;make.disabled=false;if(!created)hours.disabled=false}}
  });
  hours.onchange=()=>{op=crypto.randomUUID()};form.append(make,out,err,btn(t.close,()=>d.close()))
 }
 function openOccurrence(e){
  const {d,form,err}=dialog(repeats.occ);sourceDialog(d,e);d.dataset.occurrenceKey=e.occurrenceKey;d.dataset.seriesRevision=String(e.seriesRevision);d.dataset.exceptionRevision=String(e.exceptionRevision);form.append(node('strong',e.title),node('p',e.time.allDay?e.time.startDate:dayIn(e.time.startsAt,zone)+' '+timeIn(e.time.startsAt,zone)),node('p',e.description||''));
  const actions=node('div',undefined,'dc-dialog-actions');actions.append(btn(t.close,()=>d.close()),btn(occurrenceText.settings,()=>{d.close();void openOccurrenceSettings(e)}));
  if(typeof buildReferenceLink==='function')actions.append(btn(referenceCopy.share,()=>{d.close();openReferenceForm(e)}));
  if(e.canEditOccurrence){
   if(host)actions.append(btn(ux('Split this and following events','이 회차부터 분할','Tách lần này và các lần sau'),()=>{
    d.close();const x=dialog(ux('Split this and following events','이 회차부터 분할','Tách lần này và các lần sau'));
    x.form.append(node('p',e.occurrenceKey),node('p',ux('Keep prior history. Create a new series for this and following occurrences; current guests receive new pending invitations. Existing future history or linked records block this operation.','이전 이력을 유지하고 현재 회차부터 새 반복 일정을 생성합니다. 참석 응답은 미확정으로 시작합니다. 이후 회차 이력이나 연결 자료가 있으면 분할되지 않습니다.','Giữ lịch sử trước đó, tạo chuỗi mới từ lần này. Khách được mời lại; lịch sử tương lai hoặc liên kết sẽ chặn thao tác.')));
    const confirm=field(x.form,ux('I confirm the split and new invitations','분할 및 재초대를 확인합니다','Xác nhận tách và mời lại'),'checkbox',false);
    const key=crypto.randomUUID(),save=btn(ux('Confirm split','분할 확정','Xác nhận tách'),async()=>{if(!confirm.checked||save.disabled)return;save.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/recurrence/split',{confirm:true,confirmNewInvitations:true,occurrenceKey:e.occurrenceKey,expectedEventRevision:e.revision,expectedSeriesRevision:e.seriesRevision},{idempotencyKey:key});x.d.close();void refresh()}catch{x.err.textContent=t.invalid;save.disabled=false}});
    save.disabled=true;confirm.onchange=()=>{save.disabled=!confirm.checked};x.form.append(x.err,btn(t.cancel,()=>x.d.close()),save)
   }));
   if(host)actions.append(btn(ux('Edit entire series','전체 반복 일정 편집','Sửa toàn bộ chuỗi'),async()=>{try{
    const [current,series]=await Promise.all([api('GET','/calendar/events/'+e.id),api('GET','/calendar/events/'+e.id+'/recurrence')]);
    if(!d.open||disposed)return;if(!current.canManageRecurrence||current.revision!==e.revision||series.revision!==e.seriesRevision)throw Error('Changed');
    d.close();openEditor(current,null,series)
   }catch{err.textContent=t.invalid}}));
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
   for(const r of res.bookings.filter(x=>!x.released&&(x.occurrenceKey??null)===(e.occurrenceKey??null))){const row=node('div',undefined,'dc-dialog-actions'),label=node('span',catalog.resources.find(c=>c.id===r.resourceId)?.name??extras.resources),release=btn(extras.release,async()=>{release.disabled=true;try{await api('POST','/calendar/bookings/'+r.id+'/release',{expectedRevision:r.revision});await load();void refresh()}catch{err.textContent=t.invalid;release.disabled=false}});const check=btn(locale==='ko'?'체크인':locale==='vi'?'Check-in':'Check in',async()=>{check.disabled=true;try{await api('POST','/calendar/bookings/'+r.id+'/check-in',{expectedRevision:r.revision});check.textContent='✓'}catch{err.textContent=t.invalid;check.disabled=false}});const challenge=btn(locale==='ko'?'체크인 코드':locale==='vi'?'Mã check-in':'Check-in code',async()=>{challenge.disabled=true;try{
    const q=await api('POST','/calendar/bookings/'+r.id+'/check-in-challenge',{expectedRevision:r.revision,confirm:true});if(!d.open)return;
    const code=node('input');code.readOnly=true;code.value=q.challengeId;code.setAttribute('aria-label',locale==='ko'?'만료형 체크인 코드':locale==='vi'?'Mã check-in hết hạn':'Expiring check-in code');const expire=node('p',new Date(q.expiresAt).toLocaleString(locale));
    const redeem=btn(locale==='ko'?'코드로 체크인':locale==='vi'?'Check-in bằng mã':'Confirm code check-in',async()=>{redeem.disabled=true;try{await api('POST','/calendar/bookings/'+r.id+'/check-in',{expectedRevision:r.revision,challengeId:q.challengeId});await load();void refresh()}catch{err.textContent=t.invalid;redeem.disabled=false}});row.append(code,expire,redeem)
   }catch{err.textContent=t.invalid;challenge.disabled=false}});row.append(label,check,challenge,release);panel.append(row)}
   if(!catalog.resources.length){panel.append(node('p',t.empty));return}
   if(!e.occurrenceKey){try{const req=await api('GET','/calendar/events/'+e.id+'/resource-requests');if(!d.open)return;for(const item of req.requests.filter(x=>x.state==='pending')){const row=node('div',undefined,'dc-dialog-actions');row.append(node('span',(catalog.resources.find(c=>c.id===item.resourceId)?.name??extras.resources)+' · '+occurrenceText.pending),btn(occurrenceText.cancel,async()=>{try{await api('POST','/calendar/resource-requests/'+item.id,{state:'cancelled',expectedRevision:item.revision});await load()}catch{err.textContent=t.invalid}}));panel.append(row)}}catch{/* compatible pre-migration host */}}
   const eligible=catalog.resources.filter(r=>!e.occurrenceKey||!r.approvalRequired);
   if(!eligible.length){panel.append(node('p',t.empty));return}
   const choices=selectField(panel,extras.resources,eligible.map(r=>[r.id,r.name]));
   const availability=node('p');availability.setAttribute('role','status');
   const reserve=btn(extras.reserve,async()=>{
    const selected=eligible.find(r=>r.id===choices.value);
    if(!selected||reserve.disabled)return;
    reserve.disabled=choices.disabled=true;err.textContent='';
    try{
     if(e.occurrenceKey)await api('POST',occurrencePath(e)+'/booking',{resourceId:selected.id,...occurrenceVersions(e)});
     else if(selected.approvalRequired)await api('POST','/calendar/events/'+e.id+'/resource-requests',{resourceId:selected.id,expectedEventRevision:e.revision,expectedResourceRevision:selected.revision});
     else await api('POST','/calendar/events/'+e.id+'/bookings',{resourceId:selected.id,expectedEventRevision:e.revision});
     await load();void refresh()
    }catch{err.textContent=t.invalid;choices.disabled=false;void updateAvailability()}
   },'dc-primary');
   let request=0;
   async function updateAvailability(){
    const selected=eligible.find(r=>r.id===choices.value),seq=++request;
    reserve.textContent=selected?.approvalRequired?occurrenceText.request:extras.reserve;
    reserve.disabled=!selected;
    if(!host||phone||!selected)return;
    reserve.disabled=true;availability.textContent=t.loading;
    const q=new URLSearchParams({startsAt:e.time.startsAt,endsAt:e.time.endsAt});
    const current=()=>d.open&&panel.contains(choices)&&seq===request;
    try{
     const {busy}=await api('GET','/calendar/resources/'+selected.id+'/busy?'+q);
     if(!current())return;
     availability.textContent=busy.length?t.busy:ux('No recorded reservation in this interval','이 시간에 등록된 예약 없음','Không có đặt chỗ đã ghi trong khung giờ này');
     reserve.disabled=busy.length>0&&!selected.approvalRequired
    }catch(error){
     if(!current())return;
     const unavailable=[401,403,404].includes(error?.status);
     availability.textContent=unavailable?ux('Resource unavailable','자원을 사용할 수 없습니다.','Không thể sử dụng tài nguyên'):ux('Availability unknown','가용시간 확인 불가','Chưa rõ thời gian rảnh');
     reserve.disabled=unavailable
    }
   }
   choices.onchange=()=>void updateAvailability();
   if(host&&!phone)panel.append(availability);
   panel.append(reserve);void updateAvailability()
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
 async function openEvent(id){try{const e=await api('GET','/calendar/events/'+id);if(disposed)return;if(host)openEventDetail(e);else openEditor(e)}catch{status.textContent=t.error}}
 function sourceDialog(d,e){d.dataset.eventSource=e.id;d.dataset.eventRevision=String(e.revision);d.dataset.attendeeSnapshot=JSON.stringify(e.attendees??[])}
 function openEventDetail(e){
  const {d,form,err}=dialog(e.title);sourceDialog(d,e);d.classList.add('dc-event-detail');
  const x=e.time,when=x.allDay?x.startDate+' - '+dadd(x.endDateExclusive,-1)+' · '+t.allDay:dayIn(x.startsAt,zone)+' '+timeIn(x.startsAt,zone)+' - '+dayIn(x.endsAt,zone)+' '+timeIn(x.endsAt,zone);
  form.append(node('p',when,'dc-detail-time'),node('p',ux('Organizer','주최자','Người tổ chức')+': '+e.organizerId));
  const calendarName=calendars.find(c=>c.id===e.calendarId)?.name;
  if(calendarName)form.append(node('p',t.choose+': '+calendarName));
  if(e.location)form.append(node('p',t.location+': '+e.location));
  if(e.description)form.append(node('p',e.description,'dc-detail-description'));
  if(e.state!=='confirmed')form.append(node('p',t.delete));
  const guestList=node('section',undefined,'dc-detail-guests');guestList.append(node('h4',ux('Attendees','참석자','Người tham dự')));
  for(const a of e.attendees??[])guestList.append(node('p',a.userId+' · '+a.role+' · '+a.response));
  if(!e.attendees?.length)guestList.append(node('p',ux('No attendees','참석자 없음','Không có người tham dự')));
  form.append(guestList);
  const me=(e.attendees??[]).find(a=>a.userId===actorId);
  if(me&&e.state==='confirmed'){const row=node('div',undefined,'dc-rsvp');for(const [response,caption] of [['yes',ux('Accept','참석','Tham dự')],['maybe',ux('Tentative','미정','Có thể')],['no',ux('Decline','불참','Từ chối')]]){const b=btn(caption,async()=>{b.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/rsvp',{expectedRevision:me.revision,response});d.close();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});b.setAttribute('aria-pressed',String(me.response===response));row.append(b)}form.append(row)}
  const actions=node('div',undefined,'dc-dialog-actions');actions.append(btn(t.close,()=>d.close()));
  if(e.state==='confirmed'&&typeof buildReferenceLink==='function')actions.append(btn(referenceCopy.share,()=>{d.close();openReferenceForm(e)}));
  if(e.canEdit&&e.state==='confirmed')actions.append(btn(t.edit,async()=>{try{const current=await api('GET','/calendar/events/'+e.id);if(!d.open||!current.canEdit)return;d.close();openEditor(current)}catch{err.textContent=t.error}} ,'dc-primary'));
  if(e.state==='confirmed'&&!e.time.allDay)actions.append(btn(extras.reminder,()=>{d.close();void openReminder(e)}));
  if(typeof loadProjects==='function')actions.append(btn(pc.relation,()=>{d.close();void projectRelations(e)}));
  if(typeof loadLinkedRecords==='function')actions.append(btn(settings.links,()=>{d.close();void linkedRecords(e)}));
  if(me||e.canTransferOrganizer)actions.append(btn(settings.transfer,()=>{d.close();void organizerTransfer(e)}));
  form.append(err,actions)
 }
 // Source-observed initial repeat selector. Keep the server's finite
 // horizon and explicit ending policy; never silently create an endless series.
 function initialRepeatFields(form,start,before){
  const box=node('section',undefined,'dc-initial-repeat'),l=ux('Repeat','반복','Lặp lại'),none=ux('Does not repeat','반복하지 않음','Không lặp lại');
  const preset=selectField(box,l,[['none',none],['daily',repeats.daily],['weekly',repeats.weekly],['monthly_ordinal',ux('Monthly by weekday','매월 같은 순번 요일','Hàng tháng theo thứ')],['monthly',repeats.monthly],['yearly',repeats.yearly],['weekdays',ux('Every weekday (Mon-Fri)','매주 평일 (월-금)','Mỗi ngày trong tuần (T2-T6)')],['custom',ux('Custom','사용자 정의','Tùy chỉnh')]]),details=node('div',undefined,'dc-repeat-options');
  const frequency=selectField(details,repeats.freq,[...['daily','weekly','monthly','yearly'].map(k=>[k,repeats[k]]),['monthly_ordinal',ux('Monthly by weekday','매월 같은 순번 요일','Hàng tháng theo thứ')]]),interval=field(details,repeats.interval,'number','1'),ending=selectField(details,repeats.endMode,[['count',repeats.count],['until',repeats.until],['forever',ux('Never ends','종료 없음','Không kết thúc')]]),count=field(details,repeats.count,'number',''),until=field(details,repeats.until,'date','');
  interval.min='1';interval.max='52';interval.step='1';count.min='1';count.max='1000';count.step='1';
  const note=node('p',ux('Select count, end date or no end. Missing dates or ordinal weekdays are skipped. Personal reminders on new recurring events are not supported.','횟수·종료일·종료 없음 중 선택하세요. 없는 날짜·순번 요일은 건너뛰며 신규 반복 일정의 개인 알림은 미지원입니다.','Chọn số lần, ngày kết thúc hoặc không kết thúc. Bỏ qua ngày không tồn tại. Chưa hỗ trợ nhắc cá nhân cho chuỗi mới.'),'dc-repeat-note');
  details.append(note);box.append(details);form.insertBefore(box,before);
  const dateLabel=()=>{const d=new Date(start.value+'T12:00:00Z');if(!Number.isFinite(+d))return;
   const opts=Object.fromEntries([...preset.options].map(o=>[o.value,o])),wd=new Intl.DateTimeFormat(locale,{weekday:'long',timeZone:'UTC'}).format(d),md=new Intl.DateTimeFormat(locale,{month:'short',day:'numeric',timeZone:'UTC'}).format(d);
   opts.weekly.textContent=repeats.weekly+' / '+wd;opts.monthly_ordinal.textContent=repeats.monthly+' / '+Math.ceil(d.getUTCDate()/7)+' '+wd;opts.monthly.textContent=repeats.monthly+' / '+d.getUTCDate();opts.yearly.textContent=repeats.yearly+' / '+md;
   until.min=start.value;
   const weekend=[0,6].includes(d.getUTCDay());preset.setCustomValidity(preset.value==='weekdays'&&weekend?ux('Start a weekday series on a weekday.','평일 반복은 평일에 시작해야 합니다.','Bắt đầu chuỗi ngày làm việc vào ngày làm việc.'):'')
  };
  function sync(){const active=preset.value!=='none',custom=preset.value==='custom';details.hidden=!active;
   for(const [n,visible] of [[frequency,active&&custom],[interval,active&&custom],[ending,active],[count,active&&ending.value==='count'],[until,active&&ending.value==='until']]){n.disabled=!visible;n.required=visible;n.parentNode.hidden=!visible}
   dateLabel()
  }
  preset.onchange=sync;ending.onchange=sync;start.addEventListener('change',dateLabel);sync();
  return {preset,rule:()=>{if(preset.value==='none')return null;const kind=preset.value==='custom'?frequency.value:preset.value;return {frequency:kind==='weekdays'?'weekly':kind==='monthly_ordinal'?'monthly':kind,...(kind==='monthly_ordinal'?{monthlyMode:'ordinal_weekday'}:{}),interval:preset.value==='custom'?Number(interval.value):1,...(kind==='weekdays'?{weekdays:[1,2,3,4,5]}:{}),...(ending.value==='forever'?{forever:true}:ending.value==='count'?{count:Number(count.value)}:{until:until.value})}}}
 }
 function openEditor(e,slot=null,series=null){const edit=!!e,editable=!e||e.canEdit;if(!edit&&!canCreate()){openCalendarForm();return}const {d,form,err}=dialog(series?ux('Edit entire series','전체 반복 일정 편집','Sửa toàn bộ chuỗi'):edit?t.edit:t.create);if(edit)sourceDialog(d,e);if(editorOnly)d.addEventListener('close',()=>onEditorClosed?.(),{once:true});let availabilityPanel=null;if(host){d.classList.add('dc-event-editor');
    const titleBar=node('header',undefined,'dc-editor-titlebar'),heading=form.querySelector('h3'),expand=btn(ux('Expand editor','편집창 확대','Mở rộng trình sửa'),()=>{const enlarged=d.dataset.expanded==='true';d.dataset.expanded=String(!enlarged);expand.textContent=enlarged?ux('Expand editor','편집창 확대','Mở rộng trình sửa'):ux('Restore editor','편집창 원래 크기','Khôi phục trình sửa');expand.setAttribute('aria-pressed',String(!enlarged))},'dc-editor-expand');
    expand.setAttribute('aria-pressed','false');titleBar.append(heading,expand);form.prepend(titleBar);availabilityPanel=node('aside',undefined,'dc-editor-availability');availabilityPanel.id='dc-availability-'+crypto.randomUUID();availabilityPanel.setAttribute('aria-label',ux('Availability','가용시간','Thời gian rảnh'));d.append(availabilityPanel);
    const toggle=btn(ux('Availability','가용시간','Thời gian rảnh'),()=>{const hidden=!availabilityPanel.hidden;availabilityPanel.hidden=hidden;d.dataset.availability=hidden?'hidden':'visible';toggle.setAttribute('aria-expanded',String(!hidden))},'dc-availability-toggle');toggle.setAttribute('aria-expanded','true');toggle.setAttribute('aria-controls',availabilityPanel.id);titleBar.append(toggle)}const fields=host?node('div',undefined,'dc-editor-body'):form;if(host)form.append(fields);const title=field(fields,t.title,'text',e?.title??'');title.required=true;title.maxLength=300;if(host){title.parentNode.classList.add('dc-event-title');title.placeholder=t.title}
   const calendarSelect=node('select');if(phone)calendarSelect.setAttribute('aria-label',t.choose);for(const c of calendars.filter(c=>['edit','manage'].includes(c.permission)||c.id===e?.calendarId)){const o=node('option',c.name);o.value=c.id;calendarSelect.append(o)}if(e?.calendarId)calendarSelect.value=e.calendarId;else if(host){const own=calendars.find(c=>c.ownerId===actorId&&c.kind==='personal');if(own)calendarSelect.value=own.id}const cl=node('label',undefined,'dc-field');cl.append(node('span',t.choose),calendarSelect);fields.append(cl);calendarSelect.disabled=edit;
   const x=e?.time,viewerZone=zone,baseDay=slot?.day??anchor,baseMinute=slot?.minute??540,span=slot?.duration??options.duration,finish=baseMinute+span,all=field(fields,t.allDay,'checkbox',x?.allDay??slot?.allDay??false),start=field(fields,t.start,'date',x?.allDay?x.startDate:x?dayIn(x.startsAt,zone):baseDay),end=field(fields,host?ux('End date','종료일','Ngày kết thúc'):t.end,'date',x?.allDay?(host?dadd(x.endDateExclusive,-1):x.endDateExclusive):x?dayIn(x.endsAt,zone):dadd(baseDay,slot?.allDay&&!host?1:Math.floor(finish/1440))),st=field(fields,t.startTime,'time',x&&!x.allDay?timeIn(x.startsAt,zone):hhmm(baseMinute)),et=field(fields,t.endTime,'time',x&&!x.allDay?timeIn(x.endsAt,zone):hhmm(finish)),location=field(fields,t.location,'text',e?.location??''),description=field(fields,t.description,'textarea',e?.description??''),privacy=field(fields,t.private,'checkbox',e?.visibility==='private');
   if(editorOnly){const from=node('div',undefined,'dc-event-when'),until=node('div',undefined,'dc-event-when');fields.insertBefore(from,start.parentNode);fields.insertBefore(until,end.parentNode);from.append(start.parentNode,st.parentNode);until.append(end.parentNode,et.parentNode)}
   let attendees=[];const invited=new Map((e?.attendees??slot?.attendees??[]).map(a=>[a.userId,a.role]));let guestChanged=false,refreshAttendeeAvailability=()=>{};
   if(host){
    description.parentNode.classList.add('dc-description');description.setAttribute('aria-label',t.description);
    const attendeeBox=node('section',undefined,'dc-attendees'),label=node('h4',ux('Attendees','참석자','Người tham dự'));attendeeBox.append(label);fields.insertBefore(attendeeBox,all.parentNode);fields.insertBefore(cl,privacy.parentNode);
    const manage=!edit||e.canManageAttendees===true||series&&e.canManageSeriesAttendees===true;
    if(manage&&loadDirectory){
     const search=node('input'),out=node('div',undefined,'dc-attendee-results'),selected=node('div',undefined,'dc-attendee-selected');search.type='search';search.placeholder=ux('Search coworkers','직원 검색','Tìm đồng nghiệp');search.setAttribute('aria-label',search.placeholder);attendeeBox.append(search,selected,out);
     const render=()=>{selected.replaceChildren();for(const [id,role] of invited){
      const p=attendees.find(x=>x.id===id),line=node('div',undefined,'dc-guest-line'),name=p?.name??id,original=e?.attendees?.find(a=>a.userId===id);line.append(node('span',name+(original?' · '+original.response:'')));
      const roleSelect=node('select');roleSelect.setAttribute('aria-label',ux('Role for ','참석 유형 ','Vai trò ')+name);for(const [value,text] of [['required',ux('Required','필수','Bắt buộc')],['optional',ux('Optional','선택','Tùy chọn')]]){const o=node('option',text);o.value=value;roleSelect.append(o)}roleSelect.value=role;roleSelect.disabled=id===e?.organizerId;roleSelect.onchange=()=>{invited.set(id,roleSelect.value);guestChanged=true};line.append(roleSelect);const remove=btn('×',()=>{invited.delete(id);guestChanged=true;render();refreshAttendeeAvailability()},'dc-attendee-chip');remove.disabled=id===e?.organizerId;remove.setAttribute('aria-label',ux('Remove ','제외 ','Xóa ')+name);line.append(remove);selected.append(line)
     }out.replaceChildren();const q=search.value.trim().toLowerCase();if(q)for(const p of attendees.filter(x=>!invited.has(x.id)&&x.name.toLowerCase().includes(q)).slice(0,8))out.append(btn(p.name,()=>{if(invited.size>=50)return;invited.set(p.id,'required');guestChanged=true;search.value='';render();refreshAttendeeAvailability()}))};
     search.oninput=render;render();loadDirectory().then(r=>{if(!d.open)return;attendees=(r.people??[]).filter(x=>x.id!==actorId&&x.id!==e?.organizerId&&typeof x.name==='string');render();refreshAttendeeAvailability()}).catch(()=>{if(d.open)out.textContent=t.error})
    }else{for(const a of e?.attendees??[])attendeeBox.append(node('p',a.userId+' · '+a.role+' · '+a.response));if(!e?.attendees?.length)attendeeBox.append(node('p',ux('No attendees','참석자 없음','Không có người tham dự')))}
   }
   const initialRepeat=!edit&&host?initialRepeatFields(fields,start,location.parentNode):null;
   const toggle=()=>{st.disabled=et.disabled=all.checked||!editable;st.parentNode.hidden=et.parentNode.hidden=all.checked};all.onchange=()=>{if(all.checked&&end.value<start.value||all.checked&&!host&&end.value===start.value)end.value=dadd(start.value,host?0:1);toggle()};toggle();if(host&&!edit){const adjust=()=>{if(!start.value||!st.value)return;const [h,m]=st.value.split(':').map(Number),n=h*60+m+span;end.value=all.checked?start.value:dadd(start.value,Math.floor(n/1440));et.value=hhmm(n)};start.addEventListener('change',adjust);st.addEventListener('change',adjust)}
   if(host&&availabilityPanel){
    let serial=0;
    const drawAvailability=async()=>{
     const seq=++serial,p=availabilityPanel,byGuest=invited.size>0;
     p.replaceChildren(node('h3',ux('Availability','가용시간','Thời gian rảnh')),node('p',byGuest?ux('Only calendars you are authorized to view are checked. Unrecorded calendars and outside schedules are unknown; no row proves a person is free.','열람 권한이 있는 캘린더만 확인합니다. 미공유 캘린더 및 외부 일정은 알 수 없으며, 개인의 전체 가용시간을 확정하지 않습니다.','Chỉ kiểm tra lịch được phép xem. Lịch chưa chia sẻ và bên ngoài không xác định; không khẳng định người tham dự rảnh.'):ux('Selected calendars only; not all attendee schedules.','선택한 캘린더의 기록만 표시합니다. 참석자 전체 일정은 아닙니다.','Chỉ lịch đã chọn, không phải lịch của mọi người.')));
     const day=start.value;if(!day)return;
     // Guests are never an authorization shortcut. Group only the visible
     // calendars already returned by the native calendar ACL.
     const rows=byGuest?[...invited].map(([id])=>({id,name:attendees.find(a=>a.id===id)?.name??id,calendars:calendars.filter(c=>c.ownerId===id).map(c=>c.id)})):[...new Set([calendarSelect.value,...chosen])].filter(Boolean).map(id=>({name:calendars.find(c=>c.id===id)?.name??'—',calendars:[id]}));
     const ids=[...new Set(rows.flatMap(r=>r.calendars))].slice(0,20),q=new URLSearchParams({startDate:day,endDateExclusive:dadd(day,1),zone});
     for(const id of ids)q.append('calendarId',id);
     try{
      const result=ids.length?await api('GET','/calendar/availability?'+q):{calendars:[]};
      if(!d.open||seq!==serial)return;
      const lower=options.workingHours.enabled?options.workingHours.start:0,upper=options.workingHours.enabled?options.workingHours.end:1440,span=upper-lower;
      const clock=m=>m===1440?'24:00':hhmm(m),ticks=node('div',undefined,'dc-editor-hours');for(let i=0;i<=4;i++)ticks.append(node('span',clock(Math.round((lower+span*i/4)/15)*15)));p.append(ticks);
      for(const row of rows){
       const visible=result.calendars.filter(c=>row.calendars.includes(c.calendarId)&&c.state==='known'),line=node('div',undefined,'dc-editor-day'),track=node('div',undefined,'dc-availability-track'),name=node('strong',row.name);
       if(byGuest){line.dataset.attendeeId=row.id;name.append(node('small',visible.length?ux('Partial coverage','일부 일정 확인','Phạm vi một phần'):ux('Unknown','확인 불가','Không xác định')))}
       line.append(name,track);
       if(!visible.length){track.textContent=ux('Unknown','확인 불가','Không xác định');track.dataset.coverage='unknown'}
       else{
        track.dataset.coverage=byGuest?'partial':'selected-calendar';
        for(const c of visible)for(const b of c.busy){const slots=daySlots([{kind:'busy',time:b}],day,zone);const ranges=slots.allDay.length?[[0,1440]]:slots.timed.map(x=>[x.start,x.end]);for(let [a,z] of ranges){a=Math.max(lower,a);z=Math.min(upper,z);if(z<=a)continue;const busy=node('span',undefined,'dc-availability-busy');busy.style.left=(a-lower)/span*100+'%';busy.style.width=(z-a)/span*100+'%';busy.title=clock(a)+' - '+clock(z)+' · '+t.busy;track.append(busy)}}
       }
       p.append(line)
      }
     }catch{if(d.open&&seq===serial)p.append(node('p',t.error))}
    };
    refreshAttendeeAvailability=()=>void drawAvailability();start.addEventListener('change',drawAvailability);calendarSelect.addEventListener('change',drawAvailability);void drawAvailability()
   }
   if(!editable){for(const i of form.querySelectorAll('input,select,textarea'))i.disabled=true;const roActions=host?node('div',undefined,'dc-dialog-actions'):form;if(e){if(typeof loadProjects==='function')roActions.append(btn(pc.relation,()=>{d.close();void projectRelations(e)}));roActions.append(btn(settings.transfer,()=>{d.close();void organizerTransfer(e)}));if(typeof loadLinkedRecords==='function')roActions.append(btn(settings.links,()=>{d.close();void linkedRecords(e)}))}if(e&&!e.time.allDay&&e.state==='confirmed')roActions.append(btn(extras.reminder,()=>{d.close();void openReminder(e)}));roActions.append(btn(t.close,()=>d.close()));if(host)form.append(roActions);return}
   const seriesConfirm=series?field(fields,ux('Apply guest changes to the entire series, including past occurrences','과거 회차를 포함한 전체 반복 일정에 참석자 변경 적용','Áp dụng thay đổi người tham dự cho cả chuỗi, kể cả lần đã qua'),'checkbox',false):null;
   if(series){fields.append(node('p',ux('Series anchor time is unchanged. Use repeat rules or individual occurrence actions to change dates.','반복 기준 시간은 유지합니다. 날짜 변경은 반복 규칙 또는 회차별 변경을 이용하세요.','Giữ nguyên thời điểm gốc. Đổi ngày bằng quy tắc lặp hoặc từng lần.')));for(const input of [all,start,end,st,et])input.disabled=true}
   const reminder=!edit&&host?selectField(fields,ux('Personal reminder','개인 알림','Nhắc cá nhân'),[['none',ux('None','없음','Không')],...[0,5,10,15,30,60,120,1440].map(n=>[String(n),String(n)+' min'])]):null;
   if(reminder){reminder.value=options.defaultReminder??'none';const show=()=>{const disabled=all.checked||initialRepeat?.preset.value!=='none'&&!!initialRepeat;reminder.disabled=disabled;reminder.parentNode.hidden=disabled};all.addEventListener('change',show);initialRepeat?.preset.addEventListener('change',show);show()}
   const editorFingerprint=()=>JSON.stringify({fields:[...form.querySelectorAll('input:not([type=search]),select,textarea')].map(n=>[n.type,n.type==='checkbox'?n.checked:n.value]),guests:[...invited].sort()});
   const initialEditorFingerprint=phone?editorFingerprint():null;
   const allowEditorDismiss=()=>!phone||editorFingerprint()===initialEditorFingerprint||confirm(ux('Discard unsaved changes?','저장하지 않은 변경사항을 취소할까요?','Bỏ các thay đổi chưa lưu?'));
   let creationOp=crypto.randomUUID(),lastCreationPayload=null;
   const actions=footer(form,d,err,()=>{const sourceZone=x?.zone??viewerZone,time=series?e.time:all.checked?{allDay:true,zone:sourceZone,startDate:start.value,endDateExclusive:host?dadd(end.value,1):end.value}:resolveTimedEdit(x,viewerZone,[start.value,st.value],[end.value,et.value]);const patch={title:title.value,location:location.value,description:description.value,time,visibility:privacy.checked?'private':'default',...(host&&(!edit&&invited.size||edit&&(e.canManageAttendees||series&&e.canManageSeriesAttendees)&&guestChanged)?{attendees:[...invited].map(([userId,role])=>({userId,role}))}:{}),...(!edit&&reminder&&!reminder.disabled&&reminder.value!=='none'?{reminderMinutes:Number(reminder.value)}:{})};if(!edit&&initialRepeat){const repeatRule=initialRepeat.rule();if(repeatRule)patch.repeatRule=repeatRule}if(!edit){const serialized=JSON.stringify([calendarSelect.value,patch]);if(lastCreationPayload!==serialized){creationOp=crypto.randomUUID();lastCreationPayload=serialized}}return edit?api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch,...(series?{scope:'series',expectedSeriesRevision:series.revision,confirmSeriesGuests:seriesConfirm.checked}:{})}):api('POST','/calendars/'+calendarSelect.value+'/events',patch,{idempotencyKey:creationOp})},{allowDismiss:allowEditorDismiss});
   if(edit&&series)return
   if(edit){if(typeof loadProjects==='function')actions.prepend(btn(pc.relation,()=>{d.close();void projectRelations(e)}));actions.prepend(btn(settings.transfer,()=>{d.close();void organizerTransfer(e)}));if(typeof loadLinkedRecords==='function')actions.prepend(btn(settings.links,()=>{d.close();void linkedRecords(e)}));if(e.state==='confirmed'){actions.prepend(btn(manageText.resize,()=>{d.close();resizeEvent(e)}),btn(manageText.duplicate,()=>{d.close();lifecycle(e,'duplicate')}));if(e.canManageRecurrence)actions.prepend(btn(manageText.move,()=>{d.close();lifecycle(e,'move')}))}if(!e.time.allDay&&e.state==='confirmed'){actions.prepend(btn(extras.reminder,()=>{d.close();void openReminder(e)}));if(e.canManageRecurrence===true)actions.prepend(btn(extras.resources,()=>{d.close();void openResources(e)}))}if(e.canManageRecurrence===true)actions.prepend(btn(repeats.setup,()=>{d.close();openRecurrence(e)}));const cancelEvent=btn(t.delete,async()=>{cancelEvent.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/cancel',{expectedRevision:e.revision});d.close();void refresh()}catch{err.textContent=t.invalid;cancelEvent.disabled=false}});actions.prepend(cancelEvent)}
 }
 if(host){
  const gear=header.querySelector('.dc-settings-button');const tabs=node('nav',undefined,'dc-section-tabs'),tabButtons={};header.replaceChildren(tabs,create,gear);
  if(onOpenEditorWindow&&!editorOnly){const pop=btn(ux('Create in new window','새 창에서 일정 작성','Tạo lịch trong cửa sổ mới'),()=>{if(!canCreate())return;if(!onOpenEditorWindow())status.textContent=ux('Allow pop-ups to open the editor.','일정 작성 팝업을 허용하세요.','Cho phép cửa sổ bật lên.')},'dc-new-window');pop.setAttribute('aria-label',pop.textContent);header.insertBefore(pop,gear)}for(const [id,name] of [['calendar',t.calendar],['rooms',ux('Rooms','회의실','Phòng họp')],['scheduler',ux('Scheduler','일정 조율','Điều phối lịch')]]){const b=btn(name,()=>void selectPanel(id));b.setAttribute('aria-pressed',String(id==='calendar'));tabs.append(b);tabButtons[id]=b}
  const search=Array.from(bar.querySelectorAll('button')).find(b=>b.textContent===manageText.search);if(search){search.textContent='⌕';search.title=manageText.search;search.setAttribute('aria-label',manageText.search);header.insertBefore(search,gear)}
  const more=node('details',undefined,'dc-more'),summary=node('summary','⋯'),menu=node('div',undefined,'dc-more-menu');summary.setAttribute('aria-label',ux('More calendar actions','캘린더 추가 기능','Thao tác lịch khác'));more.append(summary,menu);for(const b of [...bar.children].filter(x=>x.tagName==='BUTTON'&&x!==todayButton&&x!==prev&&x!==next)){b.addEventListener('click',()=>{more.open=false});menu.append(b)}const agenda=modeButtons.agenda;if(agenda){agenda.addEventListener('click',()=>{more.open=false});menu.append(agenda)}header.insertBefore(more,gear);
  async function openBookingOffers(){
   const tr=(en,ko,vi)=>ux(en,ko,vi),{d,form,err}=dialog(tr('One-to-one booking offers','일대일 예약 가능 시간','Đề xuất đặt lịch một-một')),out=node('section',t.loading);
   form.append(node('p',tr('Offer hours to a named coworker, not public availability. A proposal becomes an event only after the owner reviews and accepts it.','지정한 직원에게만 제안 가능 시간을 공유합니다. 본인의 검토·수락 후 실제 일정이 생성됩니다.','Chỉ chia sẻ giờ đề xuất với đồng nghiệp đã chọn. Chỉ tạo sự kiện khi chủ lịch xác nhận.')),out,err,btn(t.close,()=>d.close()));
   const clock=v=>v===1440?'24:00':hhmm(v),mins=v=>{const [h,m]=v.split(':').map(Number);return h*60+m};
   let seq=0;
   async function load(){
    const current=++seq;
    try{
     const [packet,people]=await Promise.all([api('GET','/calendar/booking-offers'),loadDirectory?loadDirectory():Promise.resolve({people:[]})]);if(!d.open||current!==seq)return;
     const names=new Map((people.people??[]).map(p=>[p.id,p.name]));out.replaceChildren();
     const own=calendars.filter(c=>c.ownerId===actorId&&c.kind==='personal'&&c.permission==='manage');
     if(own.length&&names.size){
      const box=node('section',undefined,'dc-booking-offer-form');box.append(node('h4',tr('Offer hours to a coworker','직원 예약 시간 제안','Đề xuất giờ cho đồng nghiệp')));
      const cal=selectField(box,t.choose,own.map(c=>[c.id,c.name])),recipient=selectField(box,tr('Recipient','대상 직원','Người nhận'),[...names].filter(([id])=>id!==actorId)),days=node('div');
      box.append(node('p',tr('Weekdays (one window for selected days)','요일 (선택 요일 공통 시간)','Ngày trong tuần (một khung giờ chung)')));
      const checks=[];for(let day=1;day<=7;day++){const x=field(days,String(day),'checkbox',day<=5);checks.push(x)}box.append(days);
      const start=field(box,tr('Window start','예약 시작','Bắt đầu'),'time','09:00'),end=field(box,tr('Window end','예약 종료','Kết thúc'),'time','17:00'),valid=field(box,tr('Valid through','유효 종료일','Có hiệu lực đến'),'date',dadd(dayIn(now(),own[0].zone),30)),duration=selectField(box,tr('Duration (minutes)','예약 길이 (분)','Thời lượng (phút)'),[15,30,45,60,90,120].map(n=>[String(n),String(n)])),enabled=field(box,tr('Active offer','활성 제안','Đề xuất hoạt động'),'checkbox',true);
      let old=null,unsupported=false;const sync=()=>{old=packet.offers.find(x=>x.calendarId===cal.value&&x.recipientId===recipient.value);const w=old?.windows??[];unsupported=w.length>0&&w.some(x=>x.start!==w[0].start||x.end!==w[0].end);if(old){checks.forEach((x,i)=>x.checked=w.some(y=>y.weekday===i+1));if(w.length){start.value=clock(w[0].start);end.value=clock(w[0].end)}duration.value=String(old.duration);valid.value=old.validUntil;enabled.checked=old.active}else{checks.forEach((x,i)=>x.checked=i<5);start.value='09:00';end.value='17:00';valid.value=dadd(dayIn(now(),own.find(x=>x.id===cal.value)?.zone??zone),30);duration.value='30';enabled.checked=true}save.disabled=unsupported;err.textContent=unsupported?tr('Existing multiple windows need the advanced API.','기존 복수 시간대는 별도 API 편집이 필요합니다.','Khung giờ phức tạp cần API nâng cao.'):''};
      const save=btn(t.save,async()=>{save.disabled=true;try{await api('POST','/calendar/booking-offers',{calendarId:cal.value,recipientId:recipient.value,windows:checks.flatMap((x,i)=>x.checked?[{weekday:i+1,start:mins(start.value),end:mins(end.value)}]:[]),duration:Number(duration.value),validUntil:valid.value,active:enabled.checked,expectedRevision:old?.revision??0,confirm:true});await load()}catch{err.textContent=t.invalid;save.disabled=unsupported}});box.append(save);cal.onchange=recipient.onchange=sync;out.append(box);sync()
     }
     out.append(node('h4',tr('Offers received','받은 예약 제안','Đề xuất đã nhận')));
     for(const o of packet.offers.filter(x=>x.recipientId===actorId&&x.active)){
      const box=node('section',undefined,'dc-booking-offer-form');box.append(node('strong',(names.get(o.ownerId)??o.ownerId)+' · '+o.zone+' · '+o.duration+' min'));
      for(const w of o.windows)box.append(node('p',String(w.weekday)+' · '+clock(w.start)+' – '+clock(w.end)));
      const day=field(box,tr('Proposed date','제안 날짜','Ngày đề xuất'),'date',dayIn(now(),o.zone)),time=field(box,tr('Proposed time','제안 시간','Giờ đề xuất'),'time','09:00');
      day.max=o.validUntil;
      const send=btn(tr('Submit booking proposal','예약 요청','Gửi đề xuất đặt lịch'),async()=>{send.disabled=true;try{const startsAt=fromLocal(day.value,time.value,o.zone),endsAt=new Date(Date.parse(startsAt)+o.duration*60000).toISOString();await api('POST','/calendar/booking-offers/'+o.id+'/proposals',{startsAt,endsAt,expectedOfferRevision:o.revision,confirm:true});await load()}catch{err.textContent=t.invalid;send.disabled=false}});box.append(send);out.append(box)
     }
     out.append(node('h4',tr('Booking proposals','예약 요청','Đề xuất đặt lịch')));
     for(const p of packet.proposals){const o=packet.offers.find(x=>x.id===p.offerId);if(!o)continue;const row=node('section',undefined,'dc-booking-offer-form');row.append(node('p',(names.get(p.requesterId)??p.requesterId)+' · '+dayIn(p.startsAt,o.zone)+' '+timeIn(p.startsAt,o.zone)+' · '+p.state));
      if(p.state==='pending'){
       if(o.ownerId===actorId){const title=field(row,t.title,'text'),confirm=field(row,tr('I reviewed the time and partial availability','시간 및 제한된 가용시간을 확인했습니다','Đã xem thời gian và phạm vi lịch'),'checkbox',false);
        const accept=btn(tr('Accept and create event','수락 및 일정 생성','Chấp nhận và tạo sự kiện'),async()=>{accept.disabled=true;try{await api('POST','/calendar/booking-proposals/'+p.id+'/accept',{expectedRevision:p.revision,title:title.value,confirm:true,acknowledgePartialAvailability:true});await load();void refresh()}catch{err.textContent=t.invalid;accept.disabled=!confirm.checked}});accept.disabled=true;confirm.onchange=()=>accept.disabled=!confirm.checked;row.append(accept)}
       const state=o.ownerId===actorId?'rejected':'cancelled';row.append(btn(state==='rejected'?tr('Reject','거절','Từ chối'):t.cancel,async()=>{try{await api('POST','/calendar/booking-proposals/'+p.id+'/resolve',{expectedRevision:p.revision,state,confirm:true});await load()}catch{err.textContent=t.invalid}}))
      }out.append(row)
     }
    }catch{if(d.open&&current===seq)out.textContent=t.error}
   }await load()
  }
  async function selectPanel(id){
   panelMode=id;const seq=++panelGeneration;for(const [k,b] of Object.entries(tabButtons))b.setAttribute('aria-pressed',String(id===k));layout.hidden=id!=='calendar';secondary.hidden=id==='calendar';if(id==='calendar'){void refresh();return}
   secondary.replaceChildren();const title=node('h3',id==='rooms'?ux('Room availability','회의실 예약 현황','Lịch phòng họp'):ux('Calendar availability','일정 조율','Điều phối lịch')),date=node('input');date.type='date';date.value=anchor;date.setAttribute('aria-label',ux('Date','날짜','Ngày'));const controls=node('div',undefined,'dc-secondary-controls'),body=node('div',t.loading,'dc-secondary-body');controls.append(title,btn(t.today,()=>{date.value=dayIn(now(),zone);void load()}),date);if(id==='scheduler')controls.append(btn(ux('Booking offers','예약 시간 제안','Đề xuất đặt lịch'),()=>void openBookingOffers()));secondary.append(controls,body);
   const people=new Map(),selectedPeople=new Set(),roomChoices=new Map();let roomSelect=null,proposed=null;
   if(id==='scheduler'){
    const pick=node('section',undefined,'dc-scheduler-pick'),selected=node('div',undefined,'dc-scheduler-people'),search=node('input');search.type='search';search.placeholder=ux('Find attendees','참석자 찾기','Tìm người tham dự');search.setAttribute('aria-label',search.placeholder);search.disabled=!loadDirectory;const results=node('div',undefined,'dc-attendee-results');
    const render=()=>{selected.replaceChildren();results.replaceChildren();for(const person of selectedPeople){const b=btn((people.get(person)??person)+' ×',()=>{selectedPeople.delete(person);render();void load()});b.setAttribute('aria-label',ux('Remove ','제외 ','Xóa ')+(people.get(person)??person));selected.append(b)}const needle=search.value.trim().toLowerCase();if(needle)for(const [person,name] of [...people].filter(([p,n])=>!selectedPeople.has(p)&&n.toLowerCase().includes(needle)).slice(0,8))results.append(btn(name,()=>{if(selectedPeople.size>=20)return;selectedPeople.add(person);search.value='';render();void load()}))};
    search.oninput=render;pick.append(search,selected,results);
    roomSelect=node('select');roomSelect.setAttribute('aria-label',ux('Compare meeting room','회의실 비교','So sánh phòng họp'));const noRoom=node('option',ux('No room selected','회의실 미선택','Chưa chọn phòng'));noRoom.value='';roomSelect.append(noRoom);roomSelect.onchange=()=>void load();pick.append(roomSelect);
    const duration=node('select');duration.setAttribute('aria-label',ux('Proposed duration','제안 일정 길이','Thời lượng đề xuất'));for(const m of [15,30,45,60,90,120]){const o=node('option',m+' min');o.value=String(m);duration.append(o)}duration.value=String([15,30,45,60,90,120].includes(options.duration)?options.duration:30);
    const slot=node('input');slot.type='time';slot.step='900';slot.value='09:00';slot.setAttribute('aria-label',ux('Proposed start time','제안 시작 시간','Giờ bắt đầu đề xuất'));
    const createProposed=btn(ux('Review event draft','일정 초안 검토','Xem bản nháp sự kiện'),()=>{if(!canCreate()||!date.value||!slot.value)return;const [h,m]=slot.value.split(':').map(Number);if(!Number.isFinite(h)||!Number.isFinite(m))return;openEditor(null,{day:date.value,minute:h*60+m,duration:Number(duration.value),attendees:[...selectedPeople].map(userId=>({userId,role:'required'}))})},'dc-primary');
    proposed={slot,duration,createProposed};pick.append(slot,duration,createProposed,node('p',ux('Compare recorded busy intervals, then review a draft. Room selection does not reserve it; reserve after saving.','기록된 예약 시간만 비교한 후 초안을 검토합니다. 회의실 선택으로 예약되지 않으며 일정 저장 후 별도로 예약합니다.','So sánh khoảng bận đã ghi, rồi xem bản nháp. Chọn phòng chưa đặt chỗ; đặt sau khi lưu.')));secondary.insertBefore(pick,body);
    if(loadDirectory)loadDirectory().then(r=>{if(disposed||seq!==panelGeneration)return;for(const p of r.people??[])if(p.id!==actorId&&typeof p.name==='string')people.set(p.id,p.name);render()}).catch(()=>{if(seq===panelGeneration)search.disabled=true});
    api('GET','/calendar/resources').then(r=>{if(disposed||seq!==panelGeneration)return;for(const x of r.resources.filter(x=>x.kind==='room').slice(0,50)){roomChoices.set(x.id,x);const o=node('option',x.name+' · '+x.capacity);o.value=x.id;roomSelect.append(o)}}).catch(()=>{if(seq===panelGeneration)roomSelect.disabled=true})
   }
   let request=0;
   async function load(){
    const req=++request,startDate=date.value,validDate=Number.isFinite(Date.parse(startDate+'T00:00:00Z'));
    if(proposed)proposed.createProposed.disabled=!validDate||!canCreate();
    if(!validDate){body.textContent=ux('Choose a date','날짜를 선택하세요.','Chọn ngày');return}
    body.textContent=t.loading;
    const alive=()=>!disposed&&seq===panelGeneration&&req===request;
    const endDateExclusive=dadd(startDate,1);
    const roomRow=async x=>{try{const q=new URLSearchParams({startsAt:fromLocal(startDate,'00:00',zone),endsAt:fromLocal(endDateExclusive,'00:00',zone)});const r=await api('GET','/calendar/resources/'+x.id+'/busy?'+q);return {name:x.name+' · '+x.capacity,busy:r.busy.map(b=>({...b,allDay:false})),known:true,room:true}}catch{return {name:x.name,busy:[],known:false,room:true}}};
    try{
     let rows=[];
     if(id==='rooms'){const r=await api('GET','/calendar/resources');if(!alive())return;rows=await Promise.all(r.resources.filter(x=>x.kind==='room').slice(0,50).map(roomRow))}
     else{
      // Refresh ACL before each comparison, including directory picks.
      const r=await api('GET','/calendars');if(!alive())return;
      const visible=r.calendars,scopes=selectedPeople.size?[...selectedPeople].map(person=>({name:people.get(person)??person,ids:visible.filter(c=>c.ownerId===person).map(c=>c.id),person:true})):visible.filter(c=>chosen.has(c.id)).map(c=>({name:c.name,ids:[c.id]}));
      const ids=[...new Set(scopes.flatMap(x=>x.ids))].slice(0,20),q=new URLSearchParams({startDate,endDateExclusive,zone});for(const x of ids)q.append('calendarId',x);
      const result=ids.length?await api('GET','/calendar/availability?'+q):{calendars:[]};if(!alive())return;
      rows=scopes.map(x=>{const data=result.calendars.filter(c=>x.ids.includes(c.calendarId)&&c.state==='known');return {name:x.name,busy:data.flatMap(c=>c.busy),known:data.length>0,person:x.person}});
      const room=roomChoices.get(roomSelect?.value);if(room)rows.push(await roomRow(room))
     }
     if(!alive())return;body.replaceChildren();
     const hint=node('p',id==='rooms'?ux('Only authorized rooms and recorded reservations are shown.','권한이 있는 회의실과 기록된 예약만 표시됩니다.','Chỉ hiển thị phòng và đặt chỗ được phép.'):ux('Selected calendars only; this is not complete attendee availability.','선택한 캘린더만 확인합니다. 참석자 전체의 가용시간은 아닙니다.','Chỉ lịch đã chọn; không phải toàn bộ lịch người tham dự.'));body.append(hint);
     if(!rows.length){body.append(node('p',id==='rooms'?ux('No authorized meeting rooms','이용 가능한 회의실 없음','Không có phòng họp được phép'):ux('Select calendars in Calendar first','캘린더에서 표시할 일정을 선택하세요.','Chọn lịch trước.')));return}
     const lower=options.workingHours.enabled?options.workingHours.start:0,upper=options.workingHours.enabled?options.workingHours.end:1440,span=upper-lower,clock=m=>m===1440?'24:00':hhmm(m),table=node('div',undefined,'dc-availability-table'),times=node('div',undefined,'dc-availability-row'),ticks=node('div',undefined,'dc-availability-ticks');
     for(let i=0;i<=6;i++)ticks.append(node('span',clock(Math.round((lower+span*i/6)/15)*15)));times.append(node('span',t.choose),ticks);table.append(times);
     for(const row of rows){
      const line=node('div',undefined,'dc-availability-row'),track=node('div',undefined,'dc-availability-track'),name=node('strong',row.name);
      if(row.person){name.append(node('small',row.known?ux('Partial coverage','일부 일정 확인','Phạm vi một phần'):ux('Unknown','확인 불가','Không xác định')));line.dataset.coverage=row.known?'partial':'unknown'}
      line.append(name,track);
      if(!row.known)track.textContent=ux('Unknown','확인 불가','Không xác định');
      else for(const item of row.busy){const slots=daySlots([{kind:'busy',time:item}],startDate,zone),ranges=slots.allDay.length?[[0,1440]]:slots.timed.map(x=>[x.start,x.end]);for(let [a,b] of ranges){a=Math.max(lower,a);b=Math.min(upper,b);if(b<=a)continue;const busy=node('div',undefined,'dc-availability-busy');busy.style.left=(a-lower)/span*100+'%';busy.style.width=(b-a)/span*100+'%';busy.title=clock(a)+' - '+clock(b)+' · '+t.busy;track.append(busy)}}
      if(proposed){track.title=ux('Select a proposed time (not a confirmed free slot)','제안 시간 선택 (가용 확정 아님)','Chọn giờ đề xuất (chưa xác nhận rảnh)');track.onclick=ev=>{const b=track.getBoundingClientRect(),m=Math.max(lower,Math.min(1425,Math.round((lower+(ev.clientX-b.left)/b.width*span)/15)*15));proposed.slot.value=hhmm(m)}}
      table.append(line)
     }
     body.append(table)
    }catch{if(alive())body.textContent=t.error}
   }
   date.onchange=()=>void load();await load()

  }
 }
 create.addEventListener('click',()=>openEditor(null));void (async()=>{try{const p=await api('GET','/calendar/view-preferences');if(!disposed&&p.zone){zone=p.zone;mode=p.defaultView;anchor=dayIn(now(),zone);if(p.options){options=normalizeCalendarOptions({...options,...p.options});applyStyle()}}}catch{}if(!disposed){
  await refresh();
  if(editorOnly&&!disposed){if(canCreate())openEditor(null);else status.textContent=t.error;return}
  if(initialReference&&!disposed){
   try{const r=await api('GET','/calendar/references/'+encodeURIComponent(initialReference));if(disposed)return;if(r.event.occurrenceKey)openOccurrence(r.event);else openEventDetail(r.event);
    const d=root.querySelector('dialog[open][data-event-source]');if(d)d.dataset.referenceId=r.id
   }catch{if(!disposed)status.textContent=t.error}
  }
 }})();return {refresh,revalidate:refresh,applyPreferences(p){if(p.zone){zone=p.zone;anchor=dayIn(now(),zone)}if(p.defaultView)mode=p.defaultView;options=normalizeCalendarOptions({...options,...p,...p.options});scrollToWork=true;applyStyle();void refresh()},dispose(){disposed=true;generation++;gridResize?.disconnect();root.replaceChildren();root.classList.remove('dice-calendar-module','dc-reference-shell','dc-editor-only');panelGeneration++;delete root.dataset.eventStyle;delete root.dataset.dimPast}}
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

// Host mounts this section inside its existing settings workspace. No new
// settings shell, local identity or second persistence mechanism.
export async function mountCalendarSettings(root,{api,locale='en',initialOptions={},onSaved=()=>{},isActive=()=>root.isConnected}={}){
 const text=(en,ko,vi)=>locale==='ko'?ko:locale==='vi'?vi:en;
 const h=(tag,v)=>node(tag,v,tag==='h3'?'ds-heading':undefined);
 const old=await api('GET','/calendar/view-preferences');if(!isActive())return;
 const o=normalizeCalendarOptions({...initialOptions,...old.options});
 root.replaceChildren(h('h2',text('Calendar','캘린더','Lịch')));
 const row=(caption,x)=>{const l=node('label',undefined,'ds-row');l.append(node('span',caption,'ds-label'),x);x.setAttribute('aria-label',caption);root.append(l);return x};
 const select=(caption,rows,value)=>{const x=node('select');for(const [v,label] of rows){const opt=node('option',label);opt.value=String(v);x.append(opt)}x.value=String(value);return row(caption,x)};
 const input=(caption,type,value)=>{const x=node('input');x.type=type;if(type==='checkbox')x.checked=!!value;else x.value=value;return row(caption,x)};
 const label=(en,ko,vi)=>text(en,ko,vi),minutes=n=>n+' '+text('min','분','phút'),clock=n=>String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
 root.append(h('h3',label('Display','표시','Hiển thị')));
 const z=input(label('Time zone','시간대','Múi giờ'),'text',old.zone??'Asia/Bangkok');
 const v=select(label('Default view','기본 보기','Chế độ mặc định'),[['day',label('Day','일','Ngày')],['week',label('Week','주','Tuần')],['month',label('Month','월','Tháng')],['agenda',label('Agenda','일정 목록','Lịch trình')]],old.defaultView);
 const wk=select(label('Start week on','주 시작 요일','Bắt đầu tuần'),[[1,label('Monday','월요일','Thứ Hai')],[0,label('Sunday','일요일','Chủ nhật')]],o.weekStart);
 const color=select(label('Event color','일정 색상','Màu sự kiện'),[['block',label('Classic (colored block)','클래식 (색상 블록)','Cổ điển (khối màu)')],['text',label('Modern (colored text)','모던 (색상 텍스트)','Hiện đại (chữ màu)')]],o.eventStyle);
 const dim=input(label('Reduce brightness of past events','지난 일정 흐리게 표시','Giảm độ sáng sự kiện đã qua'),'checkbox',o.dimPast);
 const wn=input(label('Show week numbers','주 번호 표시','Hiện số tuần'),'checkbox',o.weekNumbers);
 const secondary=input(label('Additional time zone','보조 시간대','Múi giờ bổ sung'),'text',o.secondaryZone??'');
 root.append(h('h3',label('Working hours','근무 시간','Giờ làm việc')));
 const enabled=input(label('Enable working hours','근무 시간 사용','Bật giờ làm việc'),'checkbox',o.workingHours.enabled);
 const times=Array.from({length:97},(_,i)=>[i*15,clock(i*15)]);
 const start=select(label('Working hours start','근무 시작','Bắt đầu làm việc'),times.slice(0,-1),o.workingHours.start),end=select(label('Working hours end','근무 종료','Kết thúc làm việc'),times.slice(1),o.workingHours.end);
 const toggle=()=>{start.disabled=end.disabled=!enabled.checked};enabled.onchange=toggle;toggle();
 root.append(h('h3',label('Events','일정','Sự kiện')));
 const duration=select(label('Default event duration','기본 일정 길이','Thời lượng mặc định'),[15,30,45,60,90,120].map(n=>[n,minutes(n)]),o.duration);
 const reminder=select(label('Default event alert','기본 일정 알림','Nhắc sự kiện mặc định'),[['none',label('None','없음','Không')],...[0,5,10,15,30,60,120,1440].map(n=>[n,minutes(n)])],o.defaultReminder??'none');
 root.append(node('p',label('These preferences are stored in your DICE account. The alert is a personal in-app reminder for new timed events only; no OS or external delivery. Week numbers use ISO 8601. The second zone displays the selected date, not a second complete timeline.','계정에 저장됩니다. 기본 알림은 신규 시간 지정 일정의 개인 앱 내 알림입니다. OS·외부 발송은 지원하지 않습니다. 주 번호는 ISO 8601이며 보조 시간대는 선택 날짜 기준입니다.','Lưu theo tài khoản. Nhắc chỉ áp dụng cho sự kiện mới có giờ, không gửi ngoài ứng dụng. Số tuần theo ISO 8601; múi giờ phụ theo ngày đã chọn.'),'ds-note'));
 const msg=node('p',undefined,'ds-result');msg.setAttribute('role','status');
 const save=node('button',label('Save','저장','Lưu'),'ds-button');save.type='button';save.onclick=async()=>{save.disabled=true;msg.textContent='';try{
  const options={weekStart:Number(wk.value),duration:Number(duration.value),eventStyle:color.value,dimPast:dim.checked,weekNumbers:wn.checked,secondaryZone:secondary.value.trim()||null,workingHours:{enabled:enabled.checked,start:Number(start.value),end:Number(end.value)},defaultReminder:reminder.value==='none'?null:Number(reminder.value)};
  const p=await api('PATCH','/calendar/view-preferences',{zone:z.value.trim(),defaultView:v.value,expectedRevision:old.revision,options});old.revision=p.revision;if(isActive()){msg.textContent=label('Saved','저장됨','Đã lưu');onSaved(p)}
 }catch{if(isActive())msg.textContent=label('Unable to save. Check values or reload settings.','저장 실패. 값을 확인하거나 새로 불러오세요.','Không thể lưu. Kiểm tra hoặc tải lại.')}finally{save.disabled=false}};
 root.append(msg,save,h('h3',label('Not available','미지원','Chưa hỗ trợ')),node('p',label('All-day default alerts; alternate calendars; first-week rule changes; decline/feed notifications; third-party meeting and calendar accounts, CalDAV, email synchronization.','종일 기본 알림, 대체 달력, 첫 주 규칙 변경, 불참·피드 알림, 외부 회의·캘린더 계정, CalDAV 및 이메일 동기화.','Nhắc cả ngày, lịch thay thế, quy tắc tuần đầu, thông báo từ chối/feed, tài khoản bên thứ ba, CalDAV và đồng bộ email.'),'ds-note'));
 return {dispose(){root.replaceChildren()}}
}
export function normalizeCalendarOptions(raw={}){
 const w=raw.workingHours??{},valid=Number.isInteger(w.start)&&Number.isInteger(w.end)&&w.start>=0&&w.end<=1440&&w.start<w.end&&w.start%15===0&&w.end%15===0;
 let secondaryZone=null;try{if(raw.secondaryZone)secondaryZone=new Intl.DateTimeFormat('en',{timeZone:raw.secondaryZone}).resolvedOptions().timeZone}catch{}
 return {weekStart:raw.weekStart===0?0:1,duration:[15,30,45,60,90,120].includes(raw.duration)?raw.duration:60,eventStyle:raw.eventStyle==='text'?'text':'block',dimPast:raw.dimPast===true,weekNumbers:raw.weekNumbers===true,workingHours:{enabled:w.enabled!==false,start:valid?w.start:480,end:valid?w.end:1080},secondaryZone,defaultReminder:[0,5,10,15,30,60,120,1440].includes(raw.defaultReminder)?raw.defaultReminder:null}
}
