// Tasks owns this control and its badge. Common settings only mounts it.
(()=>{
 const choices=['hidden','overdue','due_today_or_overdue'];
 const copy=(en,ko,vi)=>({en,ko,vi}[uiLanguage()]??en);
 const label=()=>copy('Badge count','배지 수','Số trên huy hiệu');
 const names=()=>({hidden:copy('Hide','숨기기','Ẩn'),overdue:copy('Overdue tasks','기한 초과 업무','Công việc quá hạn'),due_today_or_overdue:copy('Tasks already overdue or due today','기한 초과 및 오늘까지의 업무','Công việc quá hạn hoặc đến hạn hôm nay')});
 const key=()=>person?'dice.tasks.badge.v1:'+person.id:null;
 const preference=()=>{try{const v=key()?localStorage.getItem(key()):null;return choices.includes(v)?v:'hidden'}catch{return 'hidden'}};
 let selected=null,owner=null,mode='hidden',reminderToggle=null,reminderTime=null;
 const reminderKey=()=>person?'dice.tasks.daily.v1:'+person.id:null;
 const readReminder=()=>{try{const p=JSON.parse(localStorage.getItem(reminderKey())||'null');return {enabled:p?.enabled===true,time:/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(p?.time)?p.time:'09:00',seen:typeof p?.seen==='string'?p.seen:null}}catch{return {enabled:false,time:'09:00',seen:null}}};
 function renderReminder(){
  if(!reminderToggle)return;const p=readReminder();reminderToggle.checked=p.enabled;reminderTime.value=p.time;
  reminderToggle.disabled=!nativeTasksEnabled||!person;reminderTime.disabled=reminderToggle.disabled||!p.enabled;
 }
 window.diceObserveTaskReminder=data=>{
  if(!nativeTasksEnabled||!person||data?.me?.id!==person.id||document.visibilityState!=='visible'||document.querySelector('dialog[open]'))return;
  const p=readReminder(),now=String(data.now||''),day=now.slice(0,10),count=data.badge_counts?.due_today_or_overdue;
  if(!p.enabled||p.seen===day||data.badge_counts?.day!==day||!Number.isFinite(Date.parse(now))||Math.abs(Date.now()-Date.parse(now))>60000||now.slice(11,16)<p.time||!Number.isSafeInteger(count)||count<=0)return;
  try{localStorage.setItem(reminderKey(),JSON.stringify({...p,seen:day}))}catch{return}
  // Only a non-sensitive aggregate, never an external or lock-screen alert.
  notify(copy('Tasks due today or overdue: ','오늘까지 또는 기한 초과 업무: ','Công việc đến hạn hôm nay hoặc quá hạn: ')+count)
 };

 function syncPreference(){const k=key();if(owner!==k){owner=k;mode=preference()}if(selected)selected.value=mode}
 function render(){
  syncPreference();
  const button=document.getElementById('nav-tasks');if(!button)return;
  let badge=button.querySelector('.task-nav-badge');
  if(!badge){badge=document.createElement('span');badge.className='task-nav-badge hidden';badge.setAttribute('aria-hidden','true');button.append(badge)}
  let description=document.getElementById('task-nav-badge-description');
  if(!description){description=document.createElement('span');description.id='task-nav-badge-description';description.className='task-badge-accessible';button.after(description)}
  const n=nativeTasksEnabled&&person&&taskView?.me?.id===person.id?taskView.badge_counts?.[mode]:null;
  const visible=mode!=='hidden'&&Number.isSafeInteger(n)&&n>0;
  badge.classList.toggle('hidden',!visible);badge.textContent=visible?(n>99?'99+':String(n)):'';
  description.textContent=visible?names()[mode]+': '+n:'';
  if(visible)button.setAttribute('aria-describedby',description.id);else button.removeAttribute('aria-describedby')
 }
 window.diceRefreshTaskBadge=render;
 window.diceMountTaskSettings=(panel,ui)=>{
  const row=ui.settingsNode('label',undefined,'ds-row'),title=ui.settingsNode('span',label(),'ds-label');
  selected=document.createElement('select');selected.id='task-badge-mode';
  for(const v of choices){const o=document.createElement('option');o.value=v;selected.append(o)}
  const status=ui.settingsNode('p','','ds-result');status.setAttribute('role','status');
  const note=ui.settingsNode('p','','ds-note');
  const localize=()=>{
   title.textContent=label();selected.setAttribute('aria-label',label());
   const localized=names();for(const o of selected.options)o.textContent=localized[o.value];
   note.textContent=copy('Counts only your active tasks in accessible, unarchived projects or personal categories. Deadlines use Vietnam time. Preference is saved in this browser.','접근 가능한 미보관 프로젝트와 개인 분류의 본인 진행 업무만 집계합니다. 기한은 베트남 시간 기준이며 설정은 이 브라우저에 저장됩니다.','Chỉ đếm công việc đang thực hiện của bạn trong dự án được phép, chưa lưu trữ hoặc danh mục cá nhân. Hạn theo giờ Việt Nam. Tùy chọn lưu trong trình duyệt.');
   status.textContent='';render()
  };
  selected.addEventListener('change',()=>{
   const value=selected.value,k=key();if(!k||!nativeTasksEnabled||!choices.includes(value)){render();return}
   owner=k;mode=value;
   try{localStorage.setItem(k,value);status.textContent=ui.saved()}catch{status.textContent=copy('Could not save in this browser.','이 브라우저에 저장할 수 없습니다.','Không thể lưu trong trình duyệt.')}
   render();if(!taskView)void loadTaskView({background:true})
  });
  row.append(title,selected);panel.append(row,note,status);
  const reminderRow=ui.settingsNode('label',undefined,'ds-row'),reminderLabel=ui.settingsNode('span','','ds-label');reminderToggle=document.createElement('input');reminderToggle.id='task-daily-reminder';reminderToggle.type='checkbox';reminderRow.append(reminderLabel,reminderToggle);
  const timeRow=ui.settingsNode('label',undefined,'ds-row'),timeLabel=ui.settingsNode('span','','ds-label');reminderTime=document.createElement('input');reminderTime.id='task-daily-time';reminderTime.type='time';timeRow.append(timeLabel,reminderTime);
  const reminderNote=ui.settingsNode('p','','ds-note');panel.append(reminderRow,timeRow,reminderNote);
  const localizeReminder=()=>{reminderLabel.textContent=copy('Daily notification','일일 알림','Thông báo hằng ngày');timeLabel.textContent=copy('Reminder time (Vietnam)','알림 시간(베트남)','Giờ nhắc (Việt Nam)');reminderNote.textContent=copy('Shows a once-per-day summary of due/overdue own tasks while this web workspace is open and visible. No operating-system or offline notification. Default per-task alert time is not yet supported.','웹 업무공간이 열려 있고 표시 중일 때 하루 한 번 본인 기한 도래·초과 업무 수를 알립니다. OS·오프라인 알림은 지원하지 않습니다. 개별 업무 기본 알림 시간은 아직 미지원입니다.','Hiện tổng số công việc của bạn đến hạn hoặc quá hạn mỗi ngày một lần khi trang web đang mở và hiển thị. Không có thông báo hệ điều hành hoặc ngoại tuyến. Chưa hỗ trợ giờ nhắc mặc định cho từng công việc.');renderReminder()};
  const saveReminder=()=>{if(!person||!nativeTasksEnabled||!reminderTime.validity.valid||!reminderTime.value)return;const old=readReminder();try{localStorage.setItem(reminderKey(),JSON.stringify({...old,enabled:reminderToggle.checked,time:reminderTime.value}));status.textContent=ui.saved()}catch{status.textContent=copy('Could not save in this browser.','이 브라우저에 저장할 수 없습니다.','Không thể lưu trong trình duyệt.')}renderReminder()};
  reminderToggle.onchange=reminderTime.onchange=saveReminder;document.addEventListener('dice-language-change',localizeReminder);localizeReminder();
  const refresh=()=>{syncPreference();selected.disabled=!nativeTasksEnabled;render();renderReminder()};
  document.addEventListener('dice-language-change',localize);
  document.getElementById('settings-dialog').addEventListener('close',refresh);
  new MutationObserver(()=>{if(document.getElementById('settings-dialog').open)refresh()}).observe(document.getElementById('settings-dialog'),{attributes:true,attributeFilter:['open']});
  localize();refresh()
 };
 document.addEventListener('dice-language-change',render)
})();
