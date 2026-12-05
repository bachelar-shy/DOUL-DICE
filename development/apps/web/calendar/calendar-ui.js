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
export function mountCalendar(root,{api,locale='en',zone='Asia/Bangkok',now=()=>new Date()}){
 const t=messages[locale]??messages.en;root.classList.add('dice-calendar-module');root.replaceChildren();let anchor=dayIn(now(),zone),mode='week',calendars=[],events=[],generation=0,disposed=false;
 const header=node('header',undefined,'dc-header'),section=node('h2',t.calendar),create=node('button',t.create,'dc-primary');create.type='button';header.append(section,create);
 const layout=node('div',undefined,'dc-layout'),sidebar=node('aside',undefined,'dc-sidebar'),main=node('section',undefined,'dc-main'),bar=node('div',undefined,'dc-toolbar'),label=node('strong'),status=node('div',undefined,'dc-status'),grid=node('div',undefined,'dc-grid');status.setAttribute('role','status');
 const btn=(label,fn,cls='')=>{const b=node('button',label,cls);b.type='button';b.addEventListener('click',fn);return b};
 const prev=btn('‹',()=>move(-1));prev.setAttribute('aria-label',t.previous);const next=btn('›',()=>move(1));next.setAttribute('aria-label',t.next);
 const modes=node('div',undefined,'dc-modes'),modeButtons={};for(const m of ['day','week','month','agenda']){const b=btn(t[m],()=>{mode=m;void refresh()});modeButtons[m]=b;modes.append(b)}
 bar.append(btn(t.today,()=>{anchor=dayIn(now(),zone);void refresh()}),prev,next,label,modes);main.append(bar,status,grid);layout.append(sidebar,main);root.append(header,layout);
 const chosen=new Set(),excluded=new Set();
 function dates(){if(mode==='day')return [anchor,dadd(anchor,1)];if(mode==='week'){const w=new Date(anchor+'T12:00:00Z').getUTCDay(),start=dadd(anchor,-((w+6)%7));return [start,dadd(start,7)]}if(mode==='month'){const start=anchor.slice(0,7)+'-01',w=new Date(start+'T12:00:00Z').getUTCDay(),first=dadd(start,-((w+6)%7));return [first,dadd(first,42)]}return [anchor,dadd(anchor,30)]}
 function move(n){if(mode==='month'){const x=new Date(anchor.slice(0,7)+'-01T12:00:00Z');x.setUTCMonth(x.getUTCMonth()+n);anchor=x.toISOString().slice(0,10)}else anchor=dadd(anchor,n*(mode==='day'?1:mode==='week'?7:30));void refresh()}
 function drawSidebar(){sidebar.replaceChildren(node('h3',t.choose));for(const cal of calendars){const l=node('label',undefined,'dc-check'),cb=node('input');cb.type='checkbox';cb.checked=!excluded.has(cal.id);cb.onchange=()=>{if(cb.checked)excluded.delete(cal.id);else excluded.add(cal.id);void refresh()};l.append(cb,node('span',cal.name));sidebar.append(l)}sidebar.append(btn('+ '+t.newCalendar,()=>openCalendarForm()))}
 function draw(){
  const [start,end]=dates();label.textContent=mode==='month'?anchor.slice(0,7):start+(mode==='day'?'':' – '+dadd(end,-1));for(const [m,b] of Object.entries(modeButtons))b.setAttribute('aria-pressed',String(mode===m));
  grid.replaceChildren();grid.dataset.mode=mode;
  for(let d=start;d<end;d=dadd(d,1)){
   const cell=node('section',undefined,'dc-day');cell.dataset.date=d;const heading=node('h4',new Intl.DateTimeFormat(locale==='vi'?'vi-VN':locale==='ko'?'ko-KR':'en-US',{weekday:'short',month:'numeric',day:'numeric',timeZone:'UTC'}).format(new Date(d+'T12:00:00Z')));cell.append(heading);
   const daily=events.filter(e=>{const x=e.time;if(x.allDay)return x.startDate<=d&&x.endDateExclusive>d;const endDay=dayIn(new Date(+new Date(x.endsAt)-1),zone);return dayIn(x.startsAt,zone)<=d&&endDay>=d});
   for(const e of daily){const title=e.kind==='busy'?t.busy:e.title;const time=e.time.allDay?t.allDay:timeIn(e.time.startsAt,zone);const b=btn(time+' · '+title,()=>{if(e.kind!=='busy'){if(e.occurrenceKey)openOccurrence(e);else void openEvent(e.id)}},'dc-event');b.disabled=e.kind==='busy';if(e.id)b.dataset.eventId=e.id;cell.append(b)}
   if(mode==='agenda'&&!daily.length)continue;grid.append(cell)
  }
  if(!grid.children.length)grid.append(node('p',t.empty));
 }
 async function refresh(){const seq=++generation;status.textContent=t.loading;try{const [start,end]=dates();const result=await api('GET','/calendars');if(disposed||seq!==generation)return;calendars=result.calendars;chosen.clear();for(const c of calendars)if(!excluded.has(c.id))chosen.add(c.id);drawSidebar();
   const q=new URLSearchParams({startDate:start,endDateExclusive:end,zone});for(const id of chosen)q.append('calendarId',id);
   // Empty selection in the API means all; only fetch when visible calendars exist.
   const response=chosen.size||calendars.length===0?await api('GET','/calendar/events?'+q):{events:[]};
   if(disposed||seq!==generation)return;events=response.events;status.textContent=events.length?'':t.empty;create.disabled=!calendars.some(c=>['edit','manage'].includes(c.permission));if(!calendars.length)status.textContent=t.noCalendar;draw()
  }catch{if(seq===generation&&!disposed){status.textContent=t.error;grid.replaceChildren()}}}
 function dialog(title){const d=node('dialog',undefined,'dc-dialog');const form=node('form'),h=node('h3',title),err=node('p',undefined,'dc-error');err.setAttribute('role','alert');form.append(h);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();return {d,form,err}}
 function field(form,label,type,value=''){const l=node('label',undefined,'dc-field'),input=node('input');input.type=type;if(type==='checkbox')input.checked=!!value;else input.value=value;l.append(node('span',label),input);form.append(l);return input}
 function footer(form,d,err,action){const actions=node('div',undefined,'dc-dialog-actions'),save=node('button',t.save,'dc-primary');save.type='submit';actions.append(btn(t.cancel,()=>d.close()),save);form.append(err,actions);form.onsubmit=async e=>{e.preventDefault();save.disabled=true;err.textContent='';try{await action();d.close();void refresh()}catch{err.textContent=t.invalid;save.disabled=false}};return actions}
 function openCalendarForm(){const {d,form,err}=dialog(t.newCalendar),name=field(form,t.name,'text');name.required=true;name.maxLength=200;footer(form,d,err,()=>api('POST','/calendars',{name:name.value,zone}))}
 function openOccurrence(e){
  const labels=locale==='ko'?{occ:'반복 일정',skip:'이 회차 취소'}:locale==='vi'?{occ:'Sự kiện lặp lại',skip:'Hủy lần này'}:{occ:'Recurring event',skip:'Cancel this occurrence'};
  const {d,form,err}=dialog(labels.occ);form.append(node('strong',e.title),node('p',e.time.allDay?e.time.startDate:dayIn(e.time.startsAt,zone)+' '+timeIn(e.time.startsAt,zone)),node('p',e.description||''));
  const actions=node('div',undefined,'dc-dialog-actions');actions.append(btn(t.close,()=>d.close()));
  if(e.canEditOccurrence){const b=btn(labels.skip,async()=>{b.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/occurrences/'+e.occurrenceKey,{state:'cancelled',expectedEventRevision:e.revision,expectedSeriesRevision:e.seriesRevision,expectedRevision:e.exceptionRevision});d.close();void refresh()}catch{err.textContent=t.invalid;b.disabled=false}});actions.append(b)}
  form.append(err,actions)
 }
 async function openEvent(id){try{const e=await api('GET','/calendar/events/'+id);if(disposed)return;openEditor(e)}catch{status.textContent=t.error}}
 function openEditor(e){const edit=!!e,editable=!e||e.canEdit;const {d,form,err}=dialog(edit?t.edit:t.create);const title=field(form,t.title,'text',e?.title??'');title.required=true;title.maxLength=300;
   const calendarSelect=node('select');for(const c of calendars.filter(c=>['edit','manage'].includes(c.permission)||c.id===e?.calendarId)){const o=node('option',c.name);o.value=c.id;calendarSelect.append(o)}if(e?.calendarId)calendarSelect.value=e.calendarId;const cl=node('label',undefined,'dc-field');cl.append(node('span',t.choose),calendarSelect);form.append(cl);calendarSelect.disabled=edit;
   const x=e?.time,all=field(form,t.allDay,'checkbox',x?.allDay??false),start=field(form,t.start,'date',x?.allDay?x.startDate:x?dayIn(x.startsAt,zone):anchor),end=field(form,t.end,'date',x?.allDay?x.endDateExclusive:x?dayIn(x.endsAt,zone):anchor),st=field(form,t.startTime,'time',x&&!x.allDay?timeIn(x.startsAt,zone):'09:00'),et=field(form,t.endTime,'time',x&&!x.allDay?timeIn(x.endsAt,zone):'10:00'),location=field(form,t.location,'text',e?.location??''),description=field(form,t.description,'text',e?.description??''),privacy=field(form,t.private,'checkbox',e?.visibility==='private');
   const toggle=()=>{st.disabled=et.disabled=all.checked||!editable;st.parentNode.hidden=et.parentNode.hidden=all.checked};all.onchange=()=>{if(all.checked&&end.value<=start.value)end.value=dadd(start.value,1);toggle()};toggle();
   if(!editable){for(const i of form.querySelectorAll('input,select'))i.disabled=true;form.append(btn(t.close,()=>d.close()));return}
   const actions=footer(form,d,err,()=>{const time=all.checked?{allDay:true,zone,startDate:start.value,endDateExclusive:end.value}:{allDay:false,zone,startsAt:fromLocal(start.value,st.value,zone),endsAt:fromLocal(end.value,et.value,zone)};const patch={title:title.value,location:location.value,description:description.value,time,visibility:privacy.checked?'private':'default'};return edit?api('PATCH','/calendar/events/'+e.id,{expectedRevision:e.revision,patch}):api('POST','/calendars/'+calendarSelect.value+'/events',patch)});
   if(edit){const cancelEvent=btn(t.delete,async()=>{cancelEvent.disabled=true;try{await api('POST','/calendar/events/'+e.id+'/cancel',{expectedRevision:e.revision});d.close();void refresh()}catch{err.textContent=t.invalid;cancelEvent.disabled=false}});actions.prepend(cancelEvent)}
 }
 create.addEventListener('click',()=>openEditor(null));void refresh();return {refresh,dispose(){disposed=true;generation++;root.replaceChildren();root.classList.remove('dice-calendar-module')}}
}
