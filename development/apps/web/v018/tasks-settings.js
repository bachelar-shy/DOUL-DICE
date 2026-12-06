// Tasks owns this control and its badge. Common settings only mounts it.
(()=>{
 const choices=['hidden','overdue','due_today_or_overdue'];
 const copy=(en,ko,vi)=>({en,ko,vi}[uiLanguage()]??en);
 const label=()=>copy('Badge count','배지 수','Số trên huy hiệu');
 const names=()=>({hidden:copy('Hide','숨기기','Ẩn'),overdue:copy('Overdue tasks','기한 초과 업무','Công việc quá hạn'),due_today_or_overdue:copy('Tasks already overdue or due today','기한 초과 및 오늘까지의 업무','Công việc quá hạn hoặc đến hạn hôm nay')});
 const key=()=>person?'dice.tasks.badge.v1:'+person.id:null;
 const preference=()=>{try{const v=key()?localStorage.getItem(key()):null;return choices.includes(v)?v:'hidden'}catch{return 'hidden'}};
 let selected=null,owner=null,mode='hidden';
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
   note.textContent=copy('Counts only your active tasks in accessible, unarchived projects or personal categories. Deadlines use Vietnam time. Preference is saved in this browser. Daily reminders and default alerts are not yet supported.','접근 가능한 미보관 프로젝트와 개인 분류의 본인 진행 업무만 집계합니다. 기한은 베트남 시간 기준이며 설정은 이 브라우저에 저장됩니다. 일일 알림 및 기본 알림 시간은 아직 미지원입니다.','Chỉ đếm công việc đang thực hiện của bạn trong dự án được phép, chưa lưu trữ hoặc danh mục cá nhân. Hạn theo giờ Việt Nam. Tùy chọn lưu trong trình duyệt. Chưa hỗ trợ nhắc hằng ngày và giờ nhắc mặc định.');
   status.textContent='';render()
  };
  selected.addEventListener('change',()=>{
   const value=selected.value,k=key();if(!k||!nativeTasksEnabled||!choices.includes(value)){render();return}
   owner=k;mode=value;
   try{localStorage.setItem(k,value);status.textContent=ui.saved()}catch{status.textContent=copy('Could not save in this browser.','이 브라우저에 저장할 수 없습니다.','Không thể lưu trong trình duyệt.')}
   render();if(!taskView)void loadTaskView({background:true})
  });
  row.append(title,selected);panel.append(row,note,status);
  const refresh=()=>{syncPreference();selected.disabled=!nativeTasksEnabled;render()};
  document.addEventListener('dice-language-change',localize);
  document.getElementById('settings-dialog').addEventListener('close',refresh);
  new MutationObserver(()=>{if(document.getElementById('settings-dialog').open)refresh()}).observe(document.getElementById('settings-dialog'),{attributes:true,attributeFilter:['open']});
  localize();refresh()
 };
 document.addEventListener('dice-language-change',render)
})();
