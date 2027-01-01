// Activated only by the authenticated PostgreSQL host capability flag.
// Reuse the existing session and API; never keep a second bearer token.
(()=>{
 let capabilities={},mounted=null,mountedView=null,mountedActor=null,mountedToken=null,projectsSession=null,tokenRequired=false,version=0,mailModule=null;
 const currentSession=()=>{
  const actorId=typeof person?.id==='string'&&person.id?person.id:null;
  if(typeof token==='undefined')return {actorId,sessionToken:null,valid:Boolean(actorId&&!tokenRequired)};
  tokenRequired=true;
  const sessionToken=typeof token==='string'&&token.length>0?token:null;
  return {actorId,sessionToken,valid:Boolean(actorId&&sessionToken)};
 };
 const sessionMatches=(saved,cur)=>Boolean(saved&&cur.valid&&saved.actorId===cur.actorId&&saved.sessionToken===cur.sessionToken);
 const clearProjectsSession=()=>{projectsSession=null};
 if(typeof window!=='undefined')window.addEventListener?.('storage',e=>{if(e?.key==='dice.auth.logout.v1')clearProjectsSession()});
 const root=()=>document.getElementById('phase2-workspace');
 const call=(method,path,data,options={})=>api('/api/phase2/v1'+path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()});
 window.diceOpenProjectDecisionReview=async({root:target,decisionId,locale=uiLanguage(),projectNames={},projectChoices=[]}={})=>{
  if(!target||!capabilities.decisionExecutionContext||typeof decisionId!=='string'||!decisionId)throw Error('Decision review unavailable');
  style('project-decision/review.css');
  const mod=await import(versionedStaticUiPath('/ui/phase2/project-decision/review-ui.js'));
  const loadExecutionContextRefs=async projectId=>{
   const base='/api/projects/'+encodeURIComponent(projectId)+'/execution/';
   async function all(section){const rows=[];let after=null;for(let page=0;page<3;page++){const q=new URLSearchParams({limit:'50'});if(after)q.set('after',after);const result=await api(base+section+'?'+q,'GET');if(!Array.isArray(result.items)||result.items.length>50)throw Error('Invalid project metadata');rows.push(...result.items);after=result.next_cursor;if(!after)break}return rows}
   const [nodes,issues,deliverables]=await Promise.all([all('plan-nodes'),all('issues'),all('deliverables')]);
   return [...nodes.map(x=>({kind:'plan_node',object_id:x.id,revision:x.revision})),...issues.map(x=>({kind:'issue',object_id:x.id,revision:x.revision})),...deliverables.filter(x=>x.current_revision?.id&&Number.isSafeInteger(x.current_revision.revision_no)).map(x=>({kind:'deliverable_revision',object_id:x.current_revision.id,revision:x.current_revision.revision_no}))].slice(0,100)
  };
  return mod.mountProjectDecisionReview(target,{api:call,decisionId,locale,projectNames,projectChoices,enableExecutionContext:true,loadExecutionContextRefs});
 };
 function style(path){const href=versionedStaticUiPath('/ui/phase2/'+path);if(document.querySelector('link[href="'+href+'"]'))return;const l=document.createElement('link');l.rel='stylesheet';l.href=href;document.head.append(l)}
 function localize(){const labels=uiLanguage()==='ko'?['일정','메일','프로젝트']:uiLanguage()==='vi'?['Lịch','Thư','Dự án']:['Calendar','Mail','Projects'];for(const [i,k] of ['calendar','mail','projects'].entries()){const b=document.getElementById('nav-'+k);b.replaceChildren(icon(k),textNode('span','rail-nav-text',labels[i]));b.setAttribute('aria-label',labels[i]);b.title=labels[i]}}
 const loadProjects=()=>api('/api/projects','GET');
 const registrationLabels=()=>({
 en:{add:'Add project',title:'Project registration requests',code:'Project code',name:'Project name',reason:'Request reason',send:'Submit registration request',close:'Close',history:'My requests',empty:'No project registration requests',pending:'Pending review',approved:'Approved',rejected:'Rejected',submitted:'Request submitted',loading:'Loading…',previous:'Previous',next:'Next',error:'Unable to complete the request. Check the entered details or an existing pending request and retry.',hint:'A project is created only after an organization administrator approves the request.'},
 ko:{add:'프로젝트 추가',title:'프로젝트 등록 요청 내역',code:'프로젝트 코드',name:'프로젝트명',reason:'요청 사유',send:'등록 요청',close:'닫기',history:'내 요청 내역',empty:'프로젝트 등록 요청이 없습니다.',pending:'검토 대기',approved:'승인',rejected:'반려',submitted:'등록 요청이 접수되었습니다.',loading:'조회 중…',previous:'이전',next:'다음',error:'요청을 처리할 수 없습니다. 입력 내용과 기존 요청을 확인해 주세요.',hint:'조직 관리자가 승인한 후 프로젝트가 등록됩니다.'},
 vi:{add:'Thêm dự án',title:'Yêu cầu đăng ký dự án',code:'Mã dự án',name:'Tên dự án',reason:'Lý do yêu cầu',send:'Gửi yêu cầu',close:'Đóng',history:'Yêu cầu của tôi',empty:'Chưa có yêu cầu đăng ký dự án.',pending:'Chờ xem xét',approved:'Đã phê duyệt',rejected:'Đã từ chối',submitted:'Đã gửi yêu cầu.',loading:'Đang tải…',previous:'Trước',next:'Tiếp',error:'Không thể xử lý yêu cầu. Hãy kiểm tra thông tin hoặc yêu cầu đang chờ.',hint:'Dự án chỉ được tạo sau khi quản trị viên tổ chức phê duyệt.'}
 }[uiLanguage()]??{});
 let registrationDialog=null,registrationOpening=false;
 window.diceProjectRegistrationLabel=()=>registrationLabels().add;
 window.diceOpenProjectRegistration=async()=>{
  if(!person||!capabilities.projects||registrationOpening||registrationDialog?.open)return;
  const actor=person.id,seq=version,l=registrationLabels();registrationOpening=true;
  try{
   const initial=await api('/api/projects/registration','GET');if(!person||person.id!==actor||seq!==version)return;
   if(initial.can_create){location.assign('/admin?page=taskprojects');return}
   const n=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e};
   const d=n('dialog',null,'dice-registration-dialog'),h=n('div',null,'dialog-head'),title=n('h2',l.title),close=n('button',l.close,'subtle-button');close.type='button';close.onclick=()=>d.close();h.append(title,close);d.setAttribute('aria-label',l.title);
   const content=n('div',null,'dice-registration-body'),form=n('form'),status=n('p','','error'),history=n('div',null,'dice-registration-history'),pages=n('div',null,'dice-registration-pages');status.setAttribute('role','status');
   const field=(label,max,textarea=false)=>{const wrap=n('label',null,'form-field'),x=n(textarea?'textarea':'input');x.maxLength=max;x.required=true;x.setAttribute('aria-label',label);if(textarea)x.rows=3;wrap.append(n('span',label),x);form.append(wrap);return x};
   form.append(n('p',l.hint,'note'));const code=field(l.code,80),name=field(l.name,150),reason=field(l.reason,500),submit=n('button',l.send,'primary');submit.type='submit';form.append(status,submit);
   content.append(n('h3',l.history),history,pages,n('h3',l.send),form);d.append(h,content);document.body.append(d);registrationDialog=d;
   const valid=()=>registrationDialog===d&&d.open&&person?.id===actor;let serial=0,operation=crypto.randomUUID(),busy=false;
   const button=(label,fn)=>{const b=n('button',label,'subtle-button');b.type='button';b.onclick=fn;return b};
   function display(data,offset){if(!valid())return;history.replaceChildren();pages.replaceChildren();if(!data.requests.length)history.append(n('p',l.empty,'note'));for(const r of data.requests){const row=n('article',null,'dice-registration-record'),head=n('div',null,'dice-registration-record-head');head.append(n('strong',r.code+' · '+r.name),n('span',l[r.status]??r.status,'dice-registration-state'));row.append(head,n('small',new Date(r.created_at).toLocaleString()),n('p',r.reason));if(r.review_note)row.append(n('p',r.review_note,'note'));history.append(row)}if(offset>0)pages.append(button(l.previous,()=>void load(Math.max(0,offset-50))));if(data.next_offset!==null)pages.append(button(l.next,()=>void load(data.next_offset)))}
   async function load(offset=0){const req=++serial;try{const data=await api('/api/projects/registration?offset='+offset,'GET');if(valid()&&serial===req){if(data.can_create){d.close();location.assign('/admin?page=taskprojects');return}display(data,offset)}}catch{if(valid()&&serial===req)status.textContent=l.error}}
   form.addEventListener('input',()=>{if(!busy)operation=crypto.randomUUID()});
   form.onsubmit=async e=>{e.preventDefault();if(busy||!valid())return;busy=true;submit.disabled=true;for(const x of [code,name,reason])x.disabled=true;status.textContent=l.loading;try{await api('/api/projects/registration','POST',{id:operation,code:code.value,name:name.value,reason:reason.value});if(!valid())return;form.reset();operation=crypto.randomUUID();status.textContent=l.submitted;await load()}catch{if(valid())status.textContent=l.error}finally{busy=false;submit.disabled=false;for(const x of [code,name,reason])x.disabled=false}};
   d.addEventListener('close',()=>{serial++;if(registrationDialog===d)registrationDialog=null;d.remove()});d.showModal();display(initial,0)
  }catch{notify(registrationLabels().error)}finally{registrationOpening=false}
 };
 document.addEventListener('dice-navigation-change',()=>{if(registrationDialog?.open)registrationDialog.close()});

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
  const seq=++version;
  const cur=currentSession();
  if(!cur.valid)clearProjectsSession();
  else{
   if(projectsSession&&!sessionMatches(projectsSession,cur))clearProjectsSession();
   if(mountedView==='projects'&&mountedActor===cur.actorId&&mountedToken===cur.sessionToken){
    if(mounted?.isAccessRevoked?.())clearProjectsSession();
    else{
     const snap=mounted?.snapshotState?.();
     if(snap&&snap.actorId===cur.actorId)projectsSession={actorId:cur.actorId,sessionToken:cur.sessionToken,state:snap};
    }
   }
  }
  mounted?.dispose?.();mounted=null;mountedView=null;mountedActor=null;mountedToken=null;root().replaceChildren();
  if(!capabilities[view]||!person)return;
  const actor=cur.actorId??person.id;
  try{
   if(view==='calendar'){style('calendar/calendar.css');const m=await import('/ui/phase2/calendar/calendar-ui.js');if(seq!==version||!person||person.id!==actor)return;
    mounted=m.mountCalendar(root(),{api:call,locale:uiLanguage(),viewOptions:viewOptions().calendar,actorId:actor,loadDirectory:()=>api('/api/directory','GET'),onOpenSettings:()=>window.diceOpenSettingsSection?.('calendar'),...(document.documentElement.dataset.diceMobile!=='true'?{onOpenEditorWindow:()=>openDedicatedCalendarWindow()}:{}),...(capabilities.project_links?{loadProjects}:{}),...((capabilities.calendar_related||capabilities.mail_calendar_handoff)?{loadLinkedRecords:linkedRecords,onOpenLinkedRecord:openLinkedRecord,manageRelatedRecords:!!capabilities.calendar_related}:{}),...(capabilities.task_milestones?{loadTaskMilestones:q=>call('GET','/calendar/task-milestones?'+new URLSearchParams(q)),onOpenTask:async id=>{showNavigation('tasks');await loadTaskView();if(taskRows().some(r=>r.id===id)){taskSelected=id;renderTaskView()}}}:{})});mountedView='calendar';mountedActor=actor;mountedToken=cur.sessionToken;
   }else if(view==='projects'){style('project-execution/workspace.css');const m=await import('/ui/phase2/project-execution/workspace.js');const afterImport=currentSession();if(seq!==version||!person||person.id!==actor)return;
    const localDate=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const initialProject=window.diceInitialProject??null;window.diceInitialProject=null;
    if(initialProject||!afterImport.valid)clearProjectsSession();
    const initialState=!initialProject&&sessionMatches(projectsSession,afterImport)?projectsSession.state:null;
    mounted=m.mountExecutionWorkspace(root(),{initialProject,initialState,api:(method,path,data,options={})=>api(path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()}),actorId:actor,locale:uiLanguage(),localDate,enableManagement:capabilities.projectManagement,enableMaster:capabilities.projectMaster,enableIntake:capabilities.projectIntake,enableFinanceDrafts:capabilities.projectFinance,enableFinanceReports:capabilities.projectFinance,enableWorkforce:capabilities.projectWorkforce,enableMeetingLinks:capabilities.projectMeetingLinks,onAddProject:window.diceOpenProjectRegistration,addProjectLabel:registrationLabels().add,guidedWorkspace:true,onCreateTask:projectId=>void openTaskCreate(null,{projectId}),onViewTasks:async projectId=>{showNavigation('tasks');await loadTaskView();const category=(taskView?.categories||[]).find(c=>c.project_id===projectId);if(!category){notify(txt().error);return}taskFilter='project:'+category.id;taskSelected=null;taskActivePage=1;$('tasks-search').value='';await loadTaskView()}});mountedView='projects';mountedActor=afterImport.valid?afterImport.actorId:null;mountedToken=afterImport.valid?afterImport.sessionToken:null;
   }else if(view==='mail'){style('mail/mail.css');const m=mailModule??=await import('/ui/phase2/mail/mail-ui.js');let targets=[];
    if(capabilities.chat_targets)targets=(await call('GET','/mail/chat-targets')).targets;
    if(seq!==version||!person||person.id!==actor)return;
    const initialMessageId=window.diceOpenMailMessage??null;window.diceOpenMailMessage=null;mounted=m.mountMail(root(),{api:call,locale:uiLanguage(),viewOptions:viewOptions().mail,onOpenSettings:()=>window.diceOpenSettingsSection?.('mail'),...(document.documentElement.dataset.diceMobile!=='true'?{onOpenDraftWindow:(mailbox,id)=>openDedicatedMailDraftWindow(mailbox,id)}:{}),initialMessageId,eligibleChatTargets:targets,...(capabilities.project_links?{loadProjects}:{}),...(capabilities.mail_task_handoff?{onCreateProjectTask:ref=>void handoff(ref,'task')}:{}),...(capabilities.mail_calendar_handoff?{onCreateProjectEvent:ref=>void handoff(ref,'event')}:{}),onShare:capabilities.chat_targets?async message=>{try{const fresh=(await call('GET','/mail/chat-targets')).targets;if(seq===version&&root().isConnected)m.openMailSharePicker(root(),{message,api:call,targets:fresh,locale:uiLanguage()})}catch{notify('Unavailable')}}:null});mountedView='mail';mountedActor=actor;mountedToken=cur.sessionToken;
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
 const cardChecks=new WeakMap();
 async function refreshCard(item,{force=false}={}){
  const host=item.contents.querySelector('.dice-native-mail-card');
  if(!host||!typed(item))return;
  if(!visible(host)){mailModule?.clearChatMailCard(host,uiLanguage());host.dataset.checked='0';return}
  if(!force&&Date.now()-Number(host.dataset.checked||0)<2000)return;
  const pending=cardChecks.get(host);
  if(pending){
   if(!force)return pending;
   await pending;
   if(!host.isConnected||!typed(item))return;
   // A later stream update can arrive while the earlier card request is in flight.
   // Revalidate after it completes so a pre-revocation response cannot be final.
   return refreshCard(item,{force:!cardChecks.has(host)});
  }
  const check=(async()=>{
   try{
    style('mail/mail.css');const module=mailModule??=await import('/ui/phase2/mail/mail-ui.js');
    if(!host.isConnected||!typed(item)||!mailCardsOnline)return;
    await module.mountChatMailCard(host,{...cardOptions(item,host),revalidate:true});
    if(host.isConnected&&typed(item)&&mailCardsOnline){host.dataset.checked=String(Date.now());item.bubble.classList.add('hidden')}
   }catch{if(host.isConnected)moduleUnavailable(host)}
  })();
  cardChecks.set(host,check);
  try{await check}finally{if(cardChecks.get(host)===check)cardChecks.delete(host)}
 }
 function moduleUnavailable(host){if(mailModule)mailModule.clearChatMailCard(host,uiLanguage());else host.textContent=t('Unavailable');host.dataset.checked='0'}
 window.diceRenderMailCard=item=>{
  const {contents,bubble}=item;
  let host=contents.querySelector('.dice-native-mail-card');
  if(!typed(item)){host?.remove();return}
  if(!host){host=document.createElement('div');host.className='dice-native-mail-card';host.textContent=t('Loading…');contents.append(host)}
  bubble.classList.add('hidden');void refreshCard(item);
 };
 let refreshing=false,mailCardsOnline=true,forceQueued=false,scrollFrame=0;
 window.diceRefreshMailCards=async ({offline=false,force=true}={})=>{
  if(!capabilities.mail)return;
  const entries=[...rendered.values()].filter(typed);
  if(offline||force)mailCardsOnline=!offline;
  if(!mailCardsOnline&&!offline)return;
  if(offline){forceQueued=false;for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}return}
  if(refreshing){forceQueued||=force;return}
  refreshing=true;
  try{
   const active=[];
   for(const item of entries){const host=item.contents.querySelector('.dice-native-mail-card');if(!host)continue;
    if(visible(host))active.push(item);else if(host.dataset.checked!=='0')moduleUnavailable(host)}
   // No unbounded fan-out: at most four requests in flight.
   active.sort((a,b)=>Number(!!b.contents.querySelector('.dice-native-mail-card dialog[open]'))-
    Number(!!a.contents.querySelector('.dice-native-mail-card dialog[open]')));
   for(let i=0;mailCardsOnline&&i<Math.min(active.length,48);i+=4)await Promise.all(active.slice(i,i+4).map(item=>refreshCard(item,{force})));
   for(const item of active.slice(48)){const host=item.contents.querySelector('.dice-native-mail-card');if(host)moduleUnavailable(host)}
  }finally{
   refreshing=false;
   if(forceQueued&&mailCardsOnline){forceQueued=false;void window.diceRefreshMailCards({force:true})}
  }
 };
 document.getElementById('timeline').addEventListener('scroll',()=>{if(scrollFrame)return;scrollFrame=requestAnimationFrame(()=>{scrollFrame=0;void window.diceRefreshMailCards({force:false})})},{passive:true});

 // Shared settings entry, based on the retained Lark settings-section inventory.
 // Keep existing elements (and their listeners) intact. No second auth or DB.
 const {settingsNode,settingNames,unready,activeSetting}=window.diceSettingsUi;
 const stateKey=()=>person?'dice.web.module-ui.v1:'+person.id:null;
 function viewOptions(){try{const key=stateKey(),x=key?JSON.parse(localStorage.getItem(key)||'{}'):{};return {calendar:x.calendar??{},mail:x.mail??{}}}catch{return {calendar:{},mail:{}}}}
 function saveLocalOptions(module,value,actorKey=stateKey()){if(!actorKey||actorKey!==stateKey())throw Error('Login required');const old=viewOptions();localStorage.setItem(actorKey,JSON.stringify({...old,[module]:value}));}
 function refreshCurrent(module,preferences){if(document.getElementById('app').dataset.nav===module){if(preferences&&typeof mounted?.applyPreferences==='function')mounted.applyPreferences(preferences);else void mounted?.refresh?.()}}
 async function calendarSettings(p,seq){
  p.replaceChildren(settingsNode('h2',settingNames().calendar));if(!capabilities.calendar){p.append(settingsNode('p',unready(),'ds-note'));return}
  const key=stateKey(),m=await import('/ui/phase2/calendar/calendar-ui.js'),isActive=()=>key!==null&&stateKey()===key&&activeSetting(seq,p);if(!isActive())return;
  await m.mountCalendarSettings(p,{api:call,locale:uiLanguage(),initialOptions:viewOptions().calendar,isActive,onSaved:value=>{if(isActive()){refreshCurrent('calendar',value)}}});
 }
 async function mailSettings(p,seq){
  p.replaceChildren(settingsNode('h2',settingNames().mail));if(!capabilities.mail){p.append(settingsNode('p',unready(),'ds-note'));return}
  const key=stateKey(),m=await import('/ui/phase2/mail/mail-ui.js'),isActive=()=>key!==null&&stateKey()===key&&activeSetting(seq,p);if(!isActive())return;
  await m.mountMailSettings(p,{api:call,locale:uiLanguage(),initialOptions:viewOptions().mail,isActive,persistOptions:value=>{if(!isActive())throw Error('Settings closed');saveLocalOptions('mail',value,key)},onSaved:value=>{if(isActive())refreshCurrent('mail',value)},onRefresh:()=>{if(isActive())refreshCurrent('mail')}});
 }
 window.diceRegisterSettingsSection('calendar',calendarSettings);
 window.diceRegisterSettingsSection('mail',mailSettings);
 appInfo.then(info=>{
  capabilities={...(info?.phase2??{}),projects:info?.project_execution===true,decisionExecutionContext:info?.phase2?.decision_execution_context===true,projectFinance:info?.project_execution_capabilities?.finance_records===true,projectWorkforce:info?.project_execution_capabilities?.workforce_declarations===true,projectManagement:info?.project_execution_capabilities?.management===true,projectMaster:info?.project_execution_capabilities?.master_data===true,projectIntake:info?.project_execution_capabilities?.intake===true,projectMeetingLinks:info?.project_execution_capabilities?.meeting_links===true};window.dicePhase2Capabilities=capabilities;localize();
  for(const k of ['calendar','mail','projects']){const b=document.getElementById('nav-'+k);b.classList.toggle('hidden',!capabilities[k]);b.onclick=()=>showNavigation(k)}
  document.addEventListener('dice-navigation-change',()=>{const view=document.getElementById('app').dataset.nav;void open(view)});
  document.addEventListener('dice-language-change',()=>{localize();const view=document.getElementById('app').dataset.nav;if(capabilities[view])void open(view)});
 });
 document.addEventListener('dice-calendar-editor-saved',()=>{if($('app').dataset.nav==='calendar')void mounted?.refresh?.()});
 document.addEventListener('dice-mail-draft-saved',()=>{if($('app').dataset.nav==='mail')void mounted?.refresh?.()});
})();
