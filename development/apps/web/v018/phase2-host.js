// Activated only by the authenticated PostgreSQL host capability flag.
// Reuse the existing session and API; never keep a second bearer token.
(()=>{
 let capabilities={},mounted=null,version=0,mailModule=null;
 const root=()=>document.getElementById('phase2-workspace');
 const call=(method,path,data,options={})=>api('/api/phase2/v1'+path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()});
 function style(path){const href='/ui/phase2/'+path;if(document.querySelector('link[href="'+href+'"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.append(l)}
 function localize(){const labels=uiLanguage()==='ko'?['일정','메일']:uiLanguage()==='vi'?['Lịch','Thư']:['Calendar','Mail'];for(const [i,k] of ['calendar','mail'].entries()){const b=document.getElementById('nav-'+k);b.replaceChildren(icon(k),document.createTextNode(labels[i]));b.setAttribute('aria-label',labels[i]);b.title=labels[i]}}
 const loadProjects=()=>api('/api/projects','GET');
 const txt=()=>uiLanguage()==='ko'?{title:'제목',task:'프로젝트 업무 생성',event:'프로젝트 일정 생성',category:'업무 분류',cal:'캘린더',kind:'유형',action:'실행',followup:'후속 확인',actor:'상대방',due:'기한 (베트남 시간)',start:'시작 (베트남 시간)',end:'종료 (베트남 시간)',confirm:'원본과 등록 내용을 확인했습니다. 업무는 비공개로 등록됩니다.',existing:'기존 업무를 확인했습니다.',save:'등록 확정',cancel:'취소',done:'등록 완료',error:'접근할 수 없거나 정보가 변경되었습니다. 다시 확인하세요.'}:uiLanguage()==='vi'?{title:'Tiêu đề',task:'Tạo công việc dự án',event:'Tạo sự kiện dự án',category:'Danh mục',cal:'Lịch',kind:'Loại',action:'Thực hiện',followup:'Theo dõi',actor:'Đối tác',due:'Hạn (giờ Việt Nam)',start:'Bắt đầu (giờ Việt Nam)',end:'Kết thúc (giờ Việt Nam)',confirm:'Đã xác nhận nguồn và nội dung. Mục được tạo ở chế độ riêng tư.',existing:'Đã kiểm tra công việc hiện có.',save:'Xác nhận tạo',cancel:'Hủy',done:'Đã tạo',error:'Không thể truy cập hoặc dữ liệu đã thay đổi.'}:{title:'Title',task:'Create project task',event:'Create project event',category:'Task category',cal:'Calendar',kind:'Type',action:'Action',followup:'Follow-up',actor:'Counterparty',due:'Deadline (Vietnam time)',start:'Start (Vietnam time)',end:'End (Vietnam time)',confirm:'I reviewed the source and entered details. The new item will be private.',existing:'I reviewed existing work.',save:'Confirm creation',cancel:'Cancel',done:'Created',error:'Unavailable or changed. Refresh and review.'};
 async function handoff(ref,kind){
  const seq=version,l=txt(),isTask=kind==='task';
  try{
   const [directory,choices]=await Promise.all([loadProjects(),isTask?api('/api/tasks/catalog','GET'):call('GET','/calendars')]);
   if(seq!==version)return;
   const project=directory.projects.find(x=>x.id===ref.project_id&&!x.archived_at);
   if(!project||project.revision!==ref.project_revision)throw Error('Changed project');
   const options=isTask?choices.categories.filter(x=>x.project_id===ref.project_id):choices.calendars.filter(x=>x.projectId===ref.project_id&&x.permission==='manage'&&x.ownerId===person.id);
   if(!options.length)throw Error('No eligible destination');
   const d=document.createElement('dialog'),f=document.createElement('form'),h=document.createElement('h3');d.className='dm-compose';h.textContent=isTask?l.task:l.event;f.append(h);
   const field=(label,el)=>{const w=document.createElement('label'),s=document.createElement('span');s.textContent=label;el.setAttribute('aria-label',label);w.append(s,el);w.className='dm-field';f.append(w);return el};
   const input=(label,type='text')=>{const x=document.createElement('input');x.type=type;return field(label,x)};
   const select=(label,rows)=>{const x=document.createElement('select');for(const r of rows){const o=document.createElement('option');o.value=r.id;o.textContent=r.name;x.append(o)}return field(label,x)};
   const description=document.createElement('p');description.textContent=project.code+' · '+project.name+' · v'+ref.revision;f.append(description);
   const title=input(l.title);title.required=true;title.maxLength=300;
   const destination=select(isTask?l.category:l.cal,options);
   const type=isTask?select(l.kind,[{id:'action',name:l.action},{id:'followup',name:l.followup}]):null;
   const actor=isTask?input(l.actor):null;if(actor)actor.maxLength=100;
   const start=input(isTask?l.due:l.start,'datetime-local');start.required=true;
   const end=isTask?null:input(l.end,'datetime-local');if(end)end.required=true;
   const confirm=input(l.confirm,'checkbox');confirm.required=true;
   const reviewed=isTask?input(l.existing,'checkbox'):null;if(reviewed)reviewed.required=true;
   const err=document.createElement('p');err.setAttribute('role','alert');
   const cancel=document.createElement('button');cancel.type='button';cancel.textContent=l.cancel;cancel.onclick=()=>d.close();
   const save=document.createElement('button');save.type='submit';save.className='dm-primary';save.textContent=l.save;f.append(err,cancel,save);d.append(f);root().append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
   const op=crypto.randomUUID();let payload=null,busy=false;
   d.addEventListener('cancel',e=>{if(busy)e.preventDefault()});
   f.onsubmit=async e=>{
    e.preventDefault();if(busy)return;
    if(!payload){
     if(type?.value==='followup'&&!actor.value.trim()){err.textContent=l.error;return}
     if(end&&end.value<=start.value){err.textContent=l.error;return}
     payload={confirm:true,source_version:ref.revision,relation_revision:ref.relation_revision,project_revision:ref.project_revision,title:title.value,...(isTask?{category:destination.value,task_type:type.value,actor:actor.value,due:start.value+'+07:00',acknowledgeExisting:true}:{calendar_id:destination.value,time:{allDay:false,zone:'Asia/Bangkok',startsAt:start.value+'+07:00',endsAt:end.value+'+07:00'}})};
     for(const x of f.querySelectorAll('input,select'))x.disabled=true;
    }
    busy=true;save.disabled=true;cancel.disabled=true;
    try{const result=await call('POST','/mail/messages/'+encodeURIComponent(ref.object_id)+'/projects/'+encodeURIComponent(ref.project_id)+(isTask?'/tasks':'/calendar-events'),payload,{idempotencyKey:op});
     d.close();notify(l.done);
     if(isTask){showNavigation('tasks');await loadTaskView();if(taskRows().some(r=>r.id===result.created_task_id)){taskSelected=result.created_task_id;renderTaskView()}}
     else showNavigation('calendar')
    }catch{err.textContent=l.error;save.disabled=false;cancel.disabled=false;busy=false}
   }
  }catch{notify(l.error)}
 }
 async function linkedRecords({eventId}){
  const result=capabilities.calendar_related?await call('GET','/calendar/events/'+encodeURIComponent(eventId)+'/related'):{available:true,items:[]};
  if(capabilities.mail_calendar_handoff)try{
   const r=await call('GET','/mail/calendar-handoffs/'+encodeURIComponent(eventId));
   result.items.push({module:'mail',title:'v'+r.source.revision,native_ref:{module:'mail',messageId:r.source.object_id}})
  }catch(e){if(![403,404,409].includes(e.status))throw e}
  return result
 }
 function openLinkedRecord(ref){
  if(ref?.module==='messenger'){showNavigation('messages');void jumpToMessage(ref.roomId,ref.messageId,{focusTarget:true})}
  else if(ref?.module==='mail'){window.diceOpenMailMessage=ref.messageId;showNavigation('mail')}
  else if(ref?.module==='meetings')void appInfo.then(info=>{if(info.meetings)document.dispatchEvent(new CustomEvent('dice-open-related-meeting',{detail:{id:ref.meetingId}}));else notify(txt().error)})
 }
 async function open(view){
  const seq=++version;mounted?.dispose?.();mounted=null;root().replaceChildren();
  if(!capabilities[view]||!person)return;
  try{
   if(view==='calendar'){style('calendar/calendar.css');const m=await import('/ui/phase2/calendar/calendar-ui.js');if(seq!==version)return;
    mounted=m.mountCalendar(root(),{api:call,locale:uiLanguage(),viewOptions:viewOptions().calendar,actorId:person.id,loadDirectory:()=>api('/api/directory','GET'),onOpenSettings:()=>window.diceOpenSettingsSection?.('calendar'),...(capabilities.project_links?{loadProjects}:{}),...((capabilities.calendar_related||capabilities.mail_calendar_handoff)?{loadLinkedRecords:linkedRecords,onOpenLinkedRecord:openLinkedRecord,manageRelatedRecords:!!capabilities.calendar_related}:{}),...(capabilities.task_milestones?{loadTaskMilestones:q=>call('GET','/calendar/task-milestones?'+new URLSearchParams(q)),onOpenTask:async id=>{showNavigation('tasks');await loadTaskView();if(taskRows().some(r=>r.id===id)){taskSelected=id;renderTaskView()}}}:{})});
   }else if(view==='mail'){style('mail/mail.css');const m=mailModule??=await import('/ui/phase2/mail/mail-ui.js');let targets=[];
    if(capabilities.chat_targets)targets=(await call('GET','/mail/chat-targets')).targets;
    if(seq!==version)return;
    const initialMessageId=window.diceOpenMailMessage??null;window.diceOpenMailMessage=null;mounted=m.mountMail(root(),{api:call,locale:uiLanguage(),viewOptions:viewOptions().mail,onOpenSettings:()=>window.diceOpenSettingsSection?.('mail'),initialMessageId,eligibleChatTargets:targets,...(capabilities.project_links?{loadProjects}:{}),...(capabilities.mail_task_handoff?{onCreateProjectTask:ref=>void handoff(ref,'task')}:{}),...(capabilities.mail_calendar_handoff?{onCreateProjectEvent:ref=>void handoff(ref,'event')}:{}),onShare:capabilities.chat_targets?async message=>{try{const fresh=(await call('GET','/mail/chat-targets')).targets;if(seq===version&&root().isConnected)m.openMailSharePicker(root(),{message,api:call,targets:fresh,locale:uiLanguage()})}catch{notify('Unavailable')}}:null});
   }
  }catch{if(seq===version)root().textContent=t('Unavailable')}
 }
 // Revalidate cards on the same core stream synchronization, not by trusting
 // a cached subject. Limit work to visible cards and open viewers.
 const cardOptions=(item,host)=>({api:call,chatMessageId:item.m.id,locale:uiLanguage(),
  onOpenMail:id=>{window.diceOpenMailMessage=id;showNavigation('mail')},
  onShare:capabilities.chat_targets?async value=>{
   try{
    // Only the authenticated mailbox owner/delegate can obtain the native
    // message and its current share candidates. A shared card is not authority.
    const [message,list]=await Promise.all([call('GET','/mail/messages/'+encodeURIComponent(value.messageId)),call('GET','/mail/chat-targets')]);
    if(!host.isConnected||!typed(item)||item.m.typed_card_kind!=='mail_assistant'||host.querySelector('dialog[open]'))return;
    mailModule.openMailSharePicker(host,{message,api:call,targets:list.targets,locale:uiLanguage()})
   }catch{notify('Unavailable')}
  }:null
 });
 function typed(item){return capabilities.mail&&['mail_share','mail_assistant'].includes(item.m.typed_card_kind)&&!item.m.hidden&&!item.m.recalled}
 function visible(host){const b=host.getBoundingClientRect(),t=document.getElementById('timeline').getBoundingClientRect();return !!host.querySelector('dialog[open]')||b.bottom>=t.top-160&&b.top<=t.bottom+160&&b.width>0&&t.height>0}
 async function refreshCard(item,{force=false}={}){
  const host=item.contents.querySelector('.dice-native-mail-card');
  if(!host||!typed(item))return;
  if(!visible(host)){mailModule?.clearChatMailCard(host,uiLanguage());host.dataset.checked='0';return}
  if(!force&&Date.now()-Number(host.dataset.checked||0)<2000)return;
  if(host.dataset.pending==='1')return;
  host.dataset.pending='1';
  try{
   style('mail/mail.css');const module=mailModule??=await import('/ui/phase2/mail/mail-ui.js');
   if(!host.isConnected||!typed(item))return;
   await module.mountChatMailCard(host,{...cardOptions(item,host),revalidate:true});
   if(host.isConnected&&typed(item)){host.dataset.checked=String(Date.now());item.bubble.classList.add('hidden')}
  }catch{if(host.isConnected)moduleUnavailable(host)}
  finally{delete host.dataset.pending}
 }
 function moduleUnavailable(host){if(mailModule)mailModule.clearChatMailCard(host,uiLanguage());else host.textContent=t('Unavailable');host.dataset.checked='0'}
 window.diceRenderMailCard=item=>{
  const {contents,bubble}=item;
  let host=contents.querySelector('.dice-native-mail-card');
  if(!typed(item)){host?.remove();return}
  if(!host){host=document.createElement('div');host.className='dice-native-mail-card';host.textContent=t('Loading…');contents.append(host)}
  bubble.classList.add('hidden');void refreshCard(item);
 };
 let refreshing=false,scrollFrame=0;
 window.diceRefreshMailCards=async ({offline=false,force=true}={})=>{
  if(!capabilities.mail)return;
  const entries=[...rendered.values()].filter(typed);
  if(offline){for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}return}
  if(refreshing)return;
  refreshing=true;
  try{
   const active=[];
   for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(!host)continue;
    if(visible(host))active.push(item);else if(host.dataset.checked!=='0')moduleUnavailable(host)}
   // No unbounded fan-out: at most four requests in flight.
   for(let i=0;i<Math.min(active.length,48);i+=4)await Promise.all(active.slice(i,i+4).map(item=>refreshCard(item,{force})));
   for(const item of active.slice(48)){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}
  }finally{refreshing=false}
 };
 document.getElementById('timeline').addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;void window.diceRefreshMailCards({force:false})})},{passive:true});

 // Shared settings entry, based on the retained Lark settings-section inventory.
 // Keep existing elements (and their listeners) intact. No second auth or DB.
 const sl=(en,ko,vi)=>({en,ko,vi}[uiLanguage()]??en);
 const settingsNode=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
 const sb=(label,fn)=>{const b=settingsNode('button',label,'ds-button');b.type='button';b.onclick=fn;return b};
 const stateKey=()=>person?'dice.web.module-ui.v1:'+person.id:null;
 function viewOptions(){try{const key=stateKey(),x=key?JSON.parse(localStorage.getItem(key)||'{}'):{};return {calendar:{weekStart:x.calendar?.weekStart===0?0:1,duration:[15,30,45,60,90,120].includes(x.calendar?.duration)?x.calendar.duration:60,dimPast:x.calendar?.dimPast===true,eventStyle:x.calendar?.eventStyle==='text'?'text':'block'},mail:{layout:x.mail?.layout==='list'?'list':'preview',density:x.mail?.density==='compact'?'compact':'comfortable'}}}catch{return {calendar:{weekStart:1,duration:60,dimPast:false,eventStyle:'block'},mail:{layout:'preview',density:'comfortable'}}}}
 function saveLocalOptions(module,value){const key=stateKey();if(!key)throw Error('Login required');const old=viewOptions();localStorage.setItem(key,JSON.stringify({...old,[module]:value}));}
 let settingTab='general',settingsSerial=0,settingsPanels=null,settingsTabs=null,settingsDialog=null,settingsFrame=null;
 const settingNames=()=>({account:sl('Account and security','계정 및 보안','Tài khoản và bảo mật'),general:sl('General','일반','Chung'),privacy:sl('Privacy','개인정보 보호','Quyền riêng tư'),efficiency:sl('Efficiency','효율성','Hiệu suất'),notifications:sl('Notifications','알림','Thông báo'),shortcuts:sl('Shortcuts','단축키','Phím tắt'),calendar:sl('Calendar','캘린더','Lịch'),mail:sl('Email','이메일','Email'),meetings:sl('Video meetings','화상회의','Cuộc họp video'),tasks:sl('Tasks','업무','Công việc'),diagnostics:sl('System diagnostics','시스템 진단','Chẩn đoán hệ thống'),internal:sl('Internal settings','내부 설정','Cài đặt nội bộ')});
 const saved=()=>sl('Saved','저장됨','Đã lưu'),saveText=()=>sl('Save','저장','Lưu'),errText=()=>sl('Unable to save. Reload settings and try again.','저장할 수 없습니다. 설정을 다시 불러오고 시도하세요.','Không thể lưu. Tải lại cài đặt và thử lại.'),unready=()=>sl('Not available in this web beta','현재 웹 베타에서는 사용할 수 없음','Chưa hỗ trợ trong bản beta web');
 function sr(parent,label,control,hint=''){const row=settingsNode('label',undefined,'ds-row'),l=settingsNode('span',label,'ds-label');if(hint)l.append(settingsNode('small',hint));control.setAttribute('aria-label',label);row.append(l,control);parent.append(row);return control}
 function ss(parent,label,choices,value,hint=''){const x=settingsNode('select');for(const [v,l] of choices){const o=settingsNode('option',l);o.value=String(v);x.append(o)}x.value=String(value);return sr(parent,label,x,hint)}
 function si(parent,label,value='',type='text'){const x=settingsNode('input');x.type=type;if(type==='checkbox')x.checked=!!value;else x.value=value;return sr(parent,label,x)}
 function heading(parent,label){parent.append(settingsNode('h3',label,'ds-heading'))}
 function note(parent,label){parent.append(settingsNode('p',label,'ds-note'))}
 function result(parent){const x=settingsNode('p','','ds-result');x.setAttribute('role','status');parent.append(x);return x}
 function pending(parent,labels){const box=settingsNode('section',undefined,'ds-pending');heading(box,unready());note(box,labels);parent.append(box)}
 function activeSetting(seq,p){return settingsDialog?.open&&p.dataset.dsRequest===String(seq)&&p.isConnected}
 function refreshCurrent(module,preferences){if(document.getElementById('app').dataset.nav===module){if(preferences&&typeof mounted?.applyPreferences==='function')mounted.applyPreferences(preferences);else void mounted?.refresh?.()}}
 async function calendarSettings(p,seq){
  p.replaceChildren(settingsNode('h2',settingNames().calendar));if(!capabilities.calendar){note(p,unready());return}
  const old=await call('GET','/calendar/view-preferences');if(!activeSetting(seq,p))return;const local=viewOptions().calendar;
  heading(p,sl('Display','표시','Hiển thị'));
  const z=si(p,sl('Time zone','시간대','Múi giờ'),old.zone??'Asia/Bangkok');z.setAttribute('list','dice-calendar-zones');const zones=settingsNode('datalist');zones.id='dice-calendar-zones';for(const v of ['Asia/Bangkok','Asia/Ho_Chi_Minh','Asia/Seoul','UTC','Asia/Tokyo','America/New_York','Europe/London']){const o=settingsNode('option');o.value=v;zones.append(o)}p.append(zones);
  const v=ss(p,sl('Default view','기본 보기','Chế độ xem mặc định'),[['day',sl('Day','일','Ngày')],['week',sl('Week','주','Tuần')],['month',sl('Month','월','Tháng')],['agenda',sl('Agenda','일정 목록','Lịch trình')]],old.defaultView);
  const wk=ss(p,sl('Start week on','주 시작 요일','Bắt đầu tuần vào'),[[1,sl('Monday','월요일','Thứ Hai')],[0,sl('Sunday','일요일','Chủ nhật')]],local.weekStart);
  const color=ss(p,sl('Event color','일정 색상','Màu sự kiện'),[['block',sl('Classic (colored block)','클래식 (색상 블록)','Cổ điển (khối màu)')],['text',sl('Modern (colored text)','모던 (색상 텍스트)','Hiện đại (chữ màu)')]],local.eventStyle);
  const dim=si(p,sl('Reduce brightness of past events','지난 일정 흐리게 표시','Giảm độ sáng sự kiện đã qua'),local.dimPast,'checkbox');
  heading(p,sl('Events','일정','Sự kiện'));const duration=ss(p,sl('Default event duration','기본 일정 길이','Thời lượng sự kiện mặc định'),[15,30,45,60,90,120].map(x=>[x,x+' '+sl('min','분','phút')]),local.duration);
  note(p,sl('Time zone and default view are account settings; other display and editor preferences are saved on this browser for your account.','시간대와 기본 보기는 계정에 저장됩니다. 나머지 표시 및 편집 기본값은 이 브라우저의 계정별 설정입니다.','Múi giờ và chế độ xem được lưu theo tài khoản; các tùy chọn hiển thị và soạn khác lưu trên trình duyệt theo tài khoản.'));
  const msg=result(p),save=sb(saveText(),async()=>{save.disabled=true;msg.textContent='';const actorKey=stateKey();try{const opts={weekStart:Number(wk.value),duration:Number(duration.value),eventStyle:color.value,dimPast:dim.checked};const updated=await call('PATCH','/calendar/view-preferences',{zone:z.value.trim(),defaultView:v.value,expectedRevision:old.revision});old.revision=updated.revision;if(actorKey!==stateKey())return;saveLocalOptions('calendar',opts);refreshCurrent('calendar',{...updated,...opts});if(activeSetting(seq,p))msg.textContent=saved()}catch{if(activeSetting(seq,p))msg.textContent=errText()}finally{save.disabled=false}});p.append(save);
  pending(p,sl('Default reminders for new events, working hours, secondary/alternate time zones, week numbers, declined-event notification options, third-party calendar/meeting accounts, CalDAV and email-event sync.','새 일정 기본 알림, 근무 시간, 보조 시간대·대체 달력, 주 번호, 불참 일정 알림 옵션, 외부 캘린더·회의 계정, CalDAV 및 이메일 일정 동기화.','Nhắc mặc định, giờ làm việc, múi giờ phụ, số tuần, tùy chọn sự kiện từ chối, tài khoản lịch/họp bên thứ ba, CalDAV và đồng bộ lịch từ email.'));
 }
 async function mailSettings(p,seq){
  p.replaceChildren(settingsNode('h2',settingNames().mail));if(!capabilities.mail){note(p,unready());return}
  const data=await call('GET','/mail/accounts');if(!activeSetting(seq,p))return;const local=viewOptions().mail;
  heading(p,sl('Email account','이메일 계정','Tài khoản email'));const accounts=data.mailboxes??[];
  const choose=ss(p,sl('Email account','이메일 계정','Tài khoản email'),accounts.length?accounts.map(x=>[x.id,x.address]):[['',sl('No connected email account','연결된 이메일 계정 없음','Chưa kết nối tài khoản email')]],accounts[0]?.id??'');choose.disabled=!accounts.length;
  note(p,sl('External account linking and delivery are disabled until provider approval.','외부 계정 연결 및 메일 발송은 공급자 연동 승인 전까지 비활성화됩니다.','Liên kết tài khoản ngoài và gửi thư chưa được bật cho đến khi nhà cung cấp được phê duyệt.'));
  heading(p,sl('Email layout','이메일 레이아웃','Bố cục email'));
  const layout=ss(p,sl('Email view mode','이메일 보기 모드','Chế độ xem email'),[['preview',sl('Preview mode','미리보기 모드','Chế độ xem trước')],['list',sl('List mode','목록 모드','Chế độ danh sách')]],local.layout);
  const density=ss(p,sl('List density','목록 밀도','Mật độ danh sách'),[['comfortable',sl('Comfortable','기본','Thoải mái')],['compact',sl('Compact','간결하게','Gọn')]],local.density);
  note(p,sl('Layout preferences apply to this browser for your account.','레이아웃은 이 브라우저의 계정별 설정입니다.','Bố cục được lưu trên trình duyệt theo tài khoản.'));const msg=result(p);p.append(sb(saveText(),()=>{try{const opts={layout:layout.value,density:density.value};saveLocalOptions('mail',opts);refreshCurrent('mail',opts);msg.textContent=saved()}catch{msg.textContent=errText()}}));
  const accountPanel=settingsNode('section');p.append(accountPanel);let request=0;
  async function loadAccount(){const gen=++request,mb=choose.value;accountPanel.replaceChildren();if(!mb){note(accountPanel,sl('Link an approved mailbox before configuring mailbox-specific settings.','메일함별 설정을 사용하려면 승인된 계정 연결이 필요합니다.','Cần kết nối hộp thư được phê duyệt để dùng cài đặt riêng.'));return}const path='/mail/accounts/'+encodeURIComponent(mb);accountPanel.append(settingsNode('p',sl('Loading…','불러오는 중…','Đang tải…'),'ds-note'));
   try{const [pref,smart]=await Promise.all([call('GET',path+'/notification-preferences'),call('GET',path+'/smart-inbox')]);if(!activeSetting(seq,p)||gen!==request)return;accountPanel.replaceChildren();heading(accountPanel,sl('Notification preferences','알림 환경설정','Tùy chọn thông báo'));
    const enabled=si(accountPanel,sl('New email notification','새 이메일 알림','Thông báo email mới'),pref.newMailEnabled,'checkbox'),scope=ss(accountPanel,sl('Notification scope','알림 범위','Phạm vi thông báo'),[['inbox',sl('Inbox emails only','수신함 이메일만','Chỉ hộp thư đến')],['all',sl('All emails','모든 이메일','Tất cả email')]],pref.scope),banner=si(accountPanel,sl('Banners','배너','Biểu ngữ'),pref.banner,'checkbox'),sound=si(accountPanel,sl('Notification sound','알림음','Âm báo'),pref.sound,'checkbox'),preview=si(accountPanel,sl('Show message preview','내용 미리보기','Xem trước nội dung'),pref.showPreview,'checkbox');
    const status=result(accountPanel),save=sb(saveText(),async()=>{save.disabled=true;try{const r=await call('PATCH',path+'/notification-preferences',{expectedRevision:pref.revision,newMailEnabled:enabled.checked,scope:scope.value,banner:banner.checked,sound:sound.checked,showPreview:preview.checked});pref.revision=r.revision;status.textContent=saved()}catch{status.textContent=errText()}finally{save.disabled=false}});accountPanel.append(save);note(accountPanel,sl('Stored notification policy; delivery and OS notification integrations are not enabled yet.','저장된 알림 정책입니다. 실시간 외부 수신 및 OS 알림 연동은 아직 활성화되지 않았습니다.','Chính sách thông báo được lưu; nhận thư ngoài và thông báo hệ điều hành chưa bật.'));
    heading(accountPanel,sl('Smart inbox','스마트 받은편지함','Hộp thư thông minh'));const smartOn=si(accountPanel,sl('Enable Smart Inbox','스마트 받은편지함 사용','Bật hộp thư thông minh'),smart.enabled,'checkbox'),sm=result(accountPanel),smSave=sb(saveText(),async()=>{smSave.disabled=true;try{const r=await call('PATCH',path+'/smart-inbox',{expectedRevision:smart.revision,enabled:smartOn.checked});smart.revision=r.revision;sm.textContent=saved();refreshCurrent('mail')}catch{sm.textContent=errText()}finally{smSave.disabled=false}});accountPanel.append(smSave);
    heading(accountPanel,sl('Email organization','이메일 관리','Quản lý email'));
    const kinds=[['signature',sl('Email signature','이메일 서명','Chữ ký email')],['template',sl('Email templates','이메일 템플릿','Mẫu email')],['filter',sl('Filters','필터','Bộ lọc')],['label',sl('Labels','라벨','Nhãn')],['contact',sl('Contacts','연락처','Liên hệ')]];
    for(const [kind,label] of kinds){const line=settingsNode('div',undefined,'ds-row');line.append(settingsNode('span',label),sb(sl('Manage','관리','Quản lý'),()=>void personalSettings(accountPanel,path,kind,label,seq,p)));accountPanel.append(line)}
    const folders=settingsNode('div',undefined,'ds-row');folders.append(settingsNode('span',sl('Folders','폴더','Thư mục')),sb(sl('Manage','관리','Quản lý'),()=>void folderSettings(accountPanel,path,seq,p)));accountPanel.append(folders);
    const auto=settingsNode('div',undefined,'ds-row');auto.append(settingsNode('span',sl('Auto-share','자동 공유','Chia sẻ tự động')),sb(sl('Manage','관리','Quản lý'),()=>void autoShareSettings(accountPanel,path,seq,p)));accountPanel.append(auto);
   }catch{if(activeSetting(seq,p)&&gen===request)accountPanel.textContent=errText()}}
  choose.onchange=()=>void loadAccount();await loadAccount();
  pending(p,sl('Link/unlink provider accounts, import/cache, conversation grouping, default text style, display order, external images, auto-reply, automatic Cc/Bcc, undo send, blocked/trusted senders and attachment placement.','외부 계정 연결·해제, 가져오기·캐시, 대화별 묶음, 기본 글꼴, 표시 순서, 외부 이미지, 자동 회신, 자동 참조·숨은 참조, 보내기 취소, 차단·신뢰 발신자 및 첨부 배치.','Liên kết/bỏ liên kết, nhập/bộ nhớ đệm, nhóm hội thoại, kiểu chữ, thứ tự hiển thị, hình ảnh ngoài, trả lời tự động, Cc/Bcc, hoàn tác gửi, chặn/tin cậy người gửi và vị trí tệp.'));
 }
 function managerPanel(parent,label){parent.querySelector('.ds-manager')?.remove();const x=settingsNode('section',undefined,'ds-manager');const h=settingsNode('div',undefined,'ds-manager-head');h.append(settingsNode('h3',label),sb(sl('Close','닫기','Đóng'),()=>x.remove()));x.append(h);parent.append(x);x.scrollIntoView({block:'nearest'});return x}
 async function personalSettings(parent,path,kind,label,seq,p){const out=managerPanel(parent,label),url=path+'/personal/'+kind;const nameLabel=sl('Name','이름','Tên');let entries=[];
  async function load(){try{const r=await call('GET',url);if(!activeSetting(seq,p)||!out.isConnected)return;entries=r.entries??[];out.querySelectorAll('.ds-managed-content').forEach(x=>x.remove());const body=settingsNode('div',undefined,'ds-managed-content');out.append(body);for(const e of entries){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.value.name),sb(sl('Edit','편집','Sửa'),()=>void edit(e,body)),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('PATCH',url+'/'+e.id,{active:false,expectedRevision:e.revision});await load();refreshCurrent('mail')}catch{row.append(settingsNode('small',errText()))}}));body.append(row)}body.append(sb(sl('Add','추가','Thêm'),()=>void edit(null,body)))}catch{out.append(settingsNode('p',errText()))}}
  async function edit(e,body){body.querySelector('.ds-edit')?.remove();const form=settingsNode('section',undefined,'ds-edit');body.append(form);const value=e?.value??{},name=si(form,nameLabel,value.name??'');let get=()=>({name:name.value});if(kind==='label'){const color=ss(form,sl('Color','색상','Màu'),['gray','blue','green','yellow','red','purple'].map(x=>[x,x]),value.color??'gray');get=()=>({name:name.value,color:color.value})}if(kind==='contact'){const address=si(form,sl('Email address','이메일 주소','Địa chỉ email'),value.address??'','email');get=()=>({name:name.value,address:address.value})}if(kind==='template'||kind==='signature'){const subject=kind==='template'?si(form,sl('Subject','제목','Chủ đề'),value.subject??''):null,bodyText=sr(form,sl('Body','본문','Nội dung'),settingsNode('textarea'));bodyText.value=value.bodyText??'';get=()=>({name:name.value,bodyText:bodyText.value,...(subject?{subject:subject.value}:{})})}if(kind==='filter'){try{const r=await call('GET',path+'/personal/label');if(!form.isConnected)return;const labels=ss(form,sl('Label','라벨','Nhãn'),r.entries.map(x=>[x.id,x.value.name]),value.labelId??r.entries[0]?.id??''),field=ss(form,sl('Match field','조건 필드','Trường đối sánh'),[['subject',sl('Subject','제목','Chủ đề')],['sender',sl('Sender','발신자','Người gửi')]],value.field??'subject'),match=si(form,sl('Match value','일치 조건','Giá trị'),value.match??'');get=()=>({name:name.value,labelId:labels.value,field:field.value,match:match.value})}catch{note(form,errText());return}}
   const msg=result(form),save=sb(saveText(),async()=>{save.disabled=true;try{await call(e?'PATCH':'POST',url+(e?'/'+e.id:''),{expectedRevision:e?.revision??0,active:true,value:get()});await load();refreshCurrent('mail')}catch{msg.textContent=errText();save.disabled=false}});form.append(save)}await load()}
 async function folderSettings(parent,path,seq,p){const out=managerPanel(parent,sl('Folders','폴더','Thư mục')),url=path+'/folders';async function load(){try{const r=await call('GET',url);if(!activeSetting(seq,p)||!out.isConnected)return;out.querySelector('.ds-managed-content')?.remove();const body=settingsNode('div',undefined,'ds-managed-content');out.append(body);const rows=r.folders??[];const edit=e=>{body.querySelector('.ds-edit')?.remove();const form=settingsNode('section',undefined,'ds-edit');body.append(form);const name=si(form,sl('Name','이름','Tên'),e?.name??''),parentId=ss(form,sl('Parent folder','상위 폴더','Thư mục cha'),[['',sl('Root','최상위','Gốc')],...rows.filter(x=>x.id!==e?.id).map(x=>[x.id,x.name])],e?.parentId??''),position=si(form,sl('Position','순서','Vị trí'),String(e?.position??0),'number'),msg=result(form),save=sb(saveText(),async()=>{save.disabled=true;try{await call(e?'PATCH':'POST',url+(e?'/'+e.id:''),{active:true,expectedRevision:e?.revision??0,name:name.value,parentId:parentId.value||null,position:Number(position.value)});await load();refreshCurrent('mail')}catch{msg.textContent=errText();save.disabled=false}});form.append(save)};for(const e of rows){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.name),sb(sl('Edit','편집','Sửa'),()=>edit(e)),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('PATCH',url+'/'+e.id,{active:false,expectedRevision:e.revision});await load();refreshCurrent('mail')}catch{note(row,errText())}}));body.append(row)}body.append(sb(sl('Add folder','폴더 추가','Thêm thư mục'),()=>edit(null)))}catch{note(out,errText())}}await load()}
 async function autoShareSettings(parent,path,seq,p){const out=managerPanel(parent,sl('Auto-share','자동 공유','Chia sẻ tự động')),url=path+'/auto-share';try{const [r,targets]=await Promise.all([call('GET',url),call('GET','/mail/chat-targets')]);if(!activeSetting(seq,p)||!out.isConnected)return;for(const e of r.rules.filter(x=>x.enabled)){const row=settingsNode('div',undefined,'ds-row');row.append(settingsNode('span',e.sender+' → '+(targets.targets.find(x=>x.id===e.roomId)?.name??'—')),sb(sl('Disable','비활성화','Tắt'),async()=>{try{await call('POST',url+'/'+e.id+'/disable',{expectedRevision:e.revision});void autoShareSettings(parent,path,seq,p)}catch{note(row,errText())}}));out.append(row)}if(!targets.targets.length)return;const sender=si(out,sl('Sender','발신자','Người gửi'),'','email'),target=ss(out,sl('Chat','채팅방','Cuộc trò chuyện'),targets.targets.map(x=>[x.id,x.name]),targets.targets[0].id),confirm=si(out,sl('I agree to share future matching emails with this chat','향후 일치하는 메일을 이 채팅방에 공유하는 데 동의합니다','Đồng ý chia sẻ email phù hợp trong tương lai'),false,'checkbox'),msg=result(out),save=sb(saveText(),async()=>{if(!confirm.checked)return;save.disabled=true;try{const x=targets.targets.find(x=>x.id===target.value);await call('POST',url,{sender:sender.value,roomId:x.id,membershipEpoch:x.membershipEpoch,confirmFutureShare:true});void autoShareSettings(parent,path,seq,p)}catch{msg.textContent=errText();save.disabled=false}});save.disabled=true;confirm.onchange=()=>{save.disabled=!confirm.checked};out.append(save)}catch{note(out,errText())}}
 function markSettingTab(key){settingTab=key;const names=settingNames();for(const [id,p] of Object.entries(settingsPanels)){p.hidden=false;settingsTabs[id].setAttribute('aria-selected',String(id===key));settingsTabs[id].tabIndex=id===key?0:-1;settingsTabs[id].querySelector('span').textContent=names[id]}}
 function scrollSetting(key){settingsFrame.select(key,{scroll:true})}
 async function loadSettingSection(key){const p=settingsPanels[key],seq=++settingsSerial;p.dataset.dsRequest=String(seq);try{await (key==='calendar'?calendarSettings(p,seq):mailSettings(p,seq))}catch{if(activeSetting(seq,p))p.textContent=errText()}}
 function showSettingTab(key){if(!settingsPanels?.[key])key='general';settingsFrame.select(key);if(!settingsDialog.open)return;scrollSetting(key);if(key==='calendar'||key==='mail')void loadSettingSection(key).then(()=>{if(settingsDialog.open&&settingTab===key)scrollSetting(key)})}
 function installSettingsShell(){const d=document.getElementById('settings-dialog');if(!d||d.dataset.centralSettings)return;settingsDialog=d;d.dataset.centralSettings='true';const original=d.querySelector('.dialog-body'),children=[...original.children];const shell=settingsNode('div',undefined,'ds-shell'),nav=settingsNode('nav',undefined,'ds-nav'),content=settingsNode('div',undefined,'ds-content');nav.setAttribute('role','tablist');nav.setAttribute('aria-orientation','vertical');settingsPanels={};settingsTabs={};for(const [key,label] of Object.entries(settingNames())){const b=sb(label,()=>showSettingTab(key)),p=settingsNode('section',undefined,'ds-panel');const icons={account:'member',general:'settings',privacy:'read',efficiency:'filter',notifications:'bell',shortcuts:'select',calendar:'calendar',mail:'mail',meetings:'group',tasks:'check',diagnostics:'info',internal:'settings'};b.replaceChildren(icon(icons[key]),settingsNode('span',label));b.id='ds-tab-'+key;b.setAttribute('role','tab');b.setAttribute('aria-controls','ds-panel-'+key);p.id='ds-panel-'+key;p.setAttribute('role','tabpanel');p.setAttribute('aria-labelledby',b.id);p.append(settingsNode('h2',label));p.hidden=false;nav.append(b);content.append(p);settingsPanels[key]=p;settingsTabs[key]=b}shell.append(nav,content);original.replaceWith(shell);
  settingsFrame=window.diceBindSettingsFrame({dialog:d,nav,content,panels:settingsPanels,tabs:settingsTabs,mark:markSettingTab,onActivate:showSettingTab});
  const move=(key,id)=>{const el=original.querySelector('#'+id),row=el?.closest('.settings-row');if(row)settingsPanels[key].append(row)};for(const id of ['ui-theme','ui-language','ui-alignment','translation-target','translation-auto'])move('general',id);const tr=original.querySelector('#translation-status');if(tr)settingsPanels.general.append(tr);for(const id of ['ui-entry-position','ui-feed-mode'])move('efficiency',id);move('shortcuts','ui-send-key');move('notifications','mobile-inbox');const starred=original.querySelector('[data-i18n="View all starred contacts"]');if(starred){const row=starred.closest('.settings-row');if(row)settingsPanels.notifications.append(row)};
  const commonCopy=[];
  const subheading=(key,id,label)=>{const row=document.getElementById(id)?.closest('.settings-row');if(!row)return;const h=settingsNode('h3',label(),'ds-heading');row.before(h);commonCopy.push([h,label])};
  subheading('general','ui-language',()=>sl('Language','언어','Ngôn ngữ'));
  subheading('general','ui-alignment',()=>sl('Message alignment','메시지 정렬','Căn chỉnh tin nhắn'));
  subheading('general','translation-target',()=>sl('Auto-translation','자동 번역','Dịch tự động'));
  subheading('efficiency','ui-entry-position',()=>sl('When opening a chat','채팅을 열 때','Khi mở cuộc trò chuyện'));
  subheading('shortcuts','ui-send-key',()=>sl('Send message','메시지 보내기','Gửi tin nhắn'));
  const link=(key,id,label)=>{const b=sb(label(),()=>{d.close();document.getElementById(id)?.click()});settingsPanels[key].append(b);commonCopy.push([b,label])};const copyNote=(key,label)=>{const n=settingsNode('p',label(),'ds-note');settingsPanels[key].append(n);commonCopy.push([n,label])};link('account','my-profile-open',()=>sl('Edit my profile','내 프로필 편집','Sửa hồ sơ'));copyNote('account',()=>sl('Existing DICE account and password authentication.','기존 DICE 계정 및 비밀번호 인증을 사용합니다.','Sử dụng tài khoản và mật khẩu DICE hiện có.'));copyNote('privacy',()=>sl('Privacy and access are enforced by the existing account and organization policies. Additional personal privacy options are not yet available.','기존 계정·조직 권한 정책이 적용됩니다. 추가 개인 정보 보호 설정은 아직 미지원입니다.','Áp dụng chính sách quyền truy cập hiện có; tùy chọn riêng tư bổ sung chưa hỗ trợ.'));link('notifications','inbox-open',()=>sl('Open notifications','알림함 열기','Mở thông báo'));const notifyLabel=()=>settingNames().mail+' · '+sl('Notification preferences','알림 환경설정','Tùy chọn thông báo');const notifyLink=sb(notifyLabel(),()=>showSettingTab('mail'));settingsPanels.notifications.append(notifyLink);commonCopy.push([notifyLink,notifyLabel]);copyNote('shortcuts',()=>sl('Additional shortcut customization is not yet available.','추가 단축키 편집은 아직 미지원입니다.','Chưa hỗ trợ tùy chỉnh phím tắt khác.'));if(document.documentElement.dataset.meetings==='true'||document.getElementById('mtg-home-settings')){
   const meetingLink=sb(sl('Meeting settings','회의 설정','Cài đặt cuộc họp'),()=>{d.close();document.dispatchEvent(new CustomEvent('dice-open-meeting-settings'))});
   settingsPanels.meetings.append(meetingLink);commonCopy.push([meetingLink,()=>sl('Meeting settings','회의 설정','Cài đặt cuộc họp')]);
   copyNote('meetings',()=>sl('Manage call sound, meeting reminders and audio/video devices in Meeting settings. Automatic recording and other reference options are not available here.','회의 설정에서 통화음, 회의 알림 및 오디오·비디오 장치를 관리합니다. 자동 녹화 등 나머지 원본 옵션은 현재 미지원입니다.','Quản lý âm thanh cuộc gọi, nhắc họp và thiết bị âm thanh/video. Tự động ghi và các tùy chọn khác chưa hỗ trợ.'));
  }else copyNote('meetings',unready);
  copyNote('tasks',()=>sl('Task reminder and badge preferences are not available in this web beta.','업무 알림 및 배지 설정은 현재 웹 베타에서 미지원입니다.','Tùy chọn nhắc việc và huy hiệu chưa hỗ trợ trong bản beta web.'));
  for(const x of children)if(x.isConnected===false&&x.classList.contains('note')&&x.dataset.i18n?.includes('Preferences'))settingsPanels.general.append(x);
  // Reference Appearance section: a real system/light/dark selector backed by the existing preference controller.
  const themeSelect=document.getElementById('ui-theme'),themeRow=themeSelect?.closest('.settings-row');if(themeRow){const appearance=settingsNode('section',undefined,'ds-appearance'),appearanceTitle=settingsNode('h3',sl('Appearance','화면 표시','Giao diện'),'ds-heading');commonCopy.push([appearanceTitle,()=>sl('Appearance','화면 표시','Giao diện')]);const follow=settingsNode('label',undefined,'ds-theme-system'),followBox=settingsNode('input');followBox.type='checkbox';const followText=settingsNode('span',sl('Follows system','시스템 설정 따르기','Theo hệ thống'));commonCopy.push([followText,()=>sl('Follows system','시스템 설정 따르기','Theo hệ thống')]);follow.append(followBox,followText);const cards=settingsNode('div',undefined,'ds-theme-cards'),radios={};let lastExplicit='light';const syncTheme=()=>{const v=themeSelect.value;if(v==='light'||v==='dark')lastExplicit=v;followBox.checked=v==='system';for(const [k,r] of Object.entries(radios)){r.checked=v===k||(v==='system'&&document.documentElement.dataset.theme===k);r.disabled=false}};const changeTheme=v=>{themeSelect.value=v;themeSelect.dispatchEvent(new Event('change',{bubbles:true}));syncTheme()};for(const [k,name] of [['light',()=>sl('Light','라이트','Sáng')],['dark',()=>sl('Dark','다크','Tối')]]){const l=settingsNode('label',undefined,'ds-theme-card'),preview=settingsNode('div',undefined,'ds-theme-preview'),r=settingsNode('input'),caption=settingsNode('span',name());preview.dataset.previewTheme=k;r.type='radio';r.name='ds-theme-preview';r.value=k;radios[k]=r;const navPreview=settingsNode('div',undefined,'ds-theme-preview-nav'),listPreview=settingsNode('div',undefined,'ds-theme-preview-list'),chatPreview=settingsNode('div',undefined,'ds-theme-preview-chat');for(let i=0;i<4;i++)navPreview.append(settingsNode('i'));for(let i=0;i<4;i++){const row=settingsNode('div');row.append(settingsNode('i'),settingsNode('b'));listPreview.append(row)}for(let i=0;i<3;i++)chatPreview.append(settingsNode('b'));preview.append(navPreview,listPreview,chatPreview);const bottom=settingsNode('div',undefined,'ds-theme-caption');bottom.append(r,caption);l.append(preview,bottom);cards.append(l);commonCopy.push([caption,name]);r.onchange=()=>{if(r.checked)changeTheme(k)}}followBox.onchange=()=>changeTheme(followBox.checked?'system':lastExplicit);themeSelect.addEventListener('change',syncTheme);const themeObserver=new MutationObserver(syncTheme);themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});themeRow.before(appearance);appearance.append(appearanceTitle,follow,cards);themeRow.hidden=true;themeRow.style.display='none';d.addEventListener('close',syncTheme);const openObserver=new MutationObserver(()=>{if(d.open)syncTheme()});openObserver.observe(d,{attributes:true,attributeFilter:['open']});syncTheme()}
  const healthStatus=settingsNode('p','','ds-note');healthStatus.setAttribute('role','status');
  const healthLabel=()=>sl('Check server connection','서버 연결 확인','Kiểm tra kết nối máy chủ');
  const healthButton=sb(healthLabel(),async()=>{healthButton.disabled=true;healthStatus.textContent=sl('Checking…','확인 중…','Đang kiểm tra…');try{const r=await fetch('/health',{cache:'no-store',signal:AbortSignal.timeout(5000)}),h=await r.json();if(!d.open)return;healthStatus.textContent=r.ok&&h.database===true?sl('Server and database connected','서버 및 DB 연결 정상','Máy chủ và cơ sở dữ liệu đã kết nối')+' · '+h.version:unready()}catch{if(d.open)healthStatus.textContent=errText()}finally{healthButton.disabled=false}});
  settingsPanels.diagnostics.append(healthButton,healthStatus);commonCopy.push([healthButton,healthLabel]);copyNote('internal',()=>sl('Internal and organization-wide controls are restricted to authorized administrators.','내부 및 조직 공통 제어는 승인된 관리자만 사용할 수 있습니다.','Các tùy chọn nội bộ và tổ chức dành cho quản trị viên được phép.'));
  const rail=document.querySelector('#app>.rail');const place=()=>{const x=innerWidth>680?Math.round(rail?.getBoundingClientRect().right??180):0;d.style.setProperty('--ds-left',x+'px')};const covered=()=>[...document.querySelectorAll('#app>#feed-column,#app>#feed-divider,#app>.sidebar,#app>#list-divider,#app>main.chat,#app>#phase2-main,#app>#tasks-main,#app>#tasks-sidebar')];const inertBefore=new Map();
  const observer=new MutationObserver(()=>{if(d.open){place();for(const el of covered()){if(!inertBefore.has(el))inertBefore.set(el,el.inert);el.inert=true}const target=settingTab;settingsFrame.select(target,{scroll:true,focus:true});void Promise.all([loadSettingSection('calendar'),loadSettingSection('mail')]).then(()=>{if(d.open&&settingTab===target)scrollSetting(target)})}else{for(const [el,v] of inertBefore)el.inert=v;inertBefore.clear();for(const key of ['calendar','mail']){delete settingsPanels[key].dataset.dsRequest;settingsPanels[key].replaceChildren(settingsNode('h2',settingNames()[key]))}}});
  window.addEventListener('resize',()=>{if(d.open)place()});document.addEventListener('dice-navigation-change',()=>{if(d.open)d.close()});d.addEventListener('keydown',e=>{if(e.key==='Escape'&&d.open){e.preventDefault();d.close()}});
observer.observe(d,{attributes:true,attributeFilter:['open']});document.addEventListener('dice-language-change',()=>{for(const [el,label] of commonCopy)el.textContent=label();for(const [key,label] of Object.entries(settingNames())){settingsTabs[key].querySelector('span').textContent=label;const h=settingsPanels[key].querySelector('h2');if(h)h.textContent=label}if(d.open){const target=settingTab;void Promise.all([loadSettingSection('calendar'),loadSettingSection('mail')]).then(()=>{if(d.open&&settingTab===target)scrollSetting(target)})}});
  window.diceOpenSettingsSection=key=>{if(!settingsPanels[key])key='general';settingsFrame.select(key);if(d.open)showSettingTab(key);else document.getElementById('settings-open')?.click()};showSettingTab('general');
 }
 appInfo.then(info=>{
  capabilities=info?.phase2??{};window.dicePhase2Capabilities=capabilities;localize();if(capabilities.calendar||capabilities.mail)installSettingsShell();
  for(const k of ['calendar','mail']){const b=document.getElementById('nav-'+k);b.classList.toggle('hidden',!capabilities[k]);b.onclick=()=>showNavigation(k)}
  document.addEventListener('dice-navigation-change',()=>{const view=document.getElementById('app').dataset.nav;void open(view)});
  document.addEventListener('dice-language-change',()=>{localize();const view=document.getElementById('app').dataset.nav;if(capabilities[view])void open(view)});
 });
})();
