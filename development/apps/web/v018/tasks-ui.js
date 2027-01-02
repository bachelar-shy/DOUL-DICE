// DICE-native Tasks; pilot API and legacy isolated fixture are mutually exclusive.
let taskQueryTimer=null,nativeDraftEnabled=false,nativeTasksEnabled=false,tasksPreviewEnabled=false,taskView=null,taskSelected=null,taskFilter='all',taskSource=[],taskProposal=null,taskDraftId=null,taskBusy=false,taskEpoch=0,taskDeferred=false,taskSyncTimer=null,taskPresentation='list';
const taskLabel=s=>t(({active:'Active',overdue:'Overdue',hold:'On hold',done:'Completed tasks',late_done:'Completed tasks',soon:'Due soon'})[s]||s);
const taskAssignmentLabel=state=>t(({pending:'Pending acceptance',accepted:'Accepted',proposed:'Deadline proposed',cancelled:'Cancelled task request',declined:'Declined task request'})[state]||state);
const taskDate=value=>value?new Intl.DateTimeFormat(uiLanguage(),{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(value)):'—';
const taskButton=(label,handler,cls='subtle-button')=>{const b=textNode('button',cls,t(label));b.type='button';b.onclick=handler;return b};
function setTaskBusy(value){taskBusy=value;const panel=$('tasks-main');panel.setAttribute('aria-busy',String(value));for(const el of panel.querySelectorAll('button,input,select,textarea')){if(value){el.dataset.taskPreviouslyDisabled=String(el.disabled);el.disabled=true}else if('taskPreviouslyDisabled'in el.dataset){el.disabled=el.dataset.taskPreviouslyDisabled==='true';delete el.dataset.taskPreviouslyDisabled}}for(const el of $('tasks-sidebar').querySelectorAll('button'))el.disabled=value;}
function taskChange(action,data){void taskMutate(action,data).catch(()=>{})}
function taskError(e,id='tasks-error',retryRead=false){
 const target=$(id),message=t(e?.message||'Task service unavailable'),canRetry=retryRead&&![401,403,404].includes(e?.status);
 // Keep the existing retry control stable during repeated background read failures.
 if(canRetry&&target.firstChild?.nodeValue===message&&target.querySelector?.('#tasks-load-retry'))return;
 target.textContent=message;
 // Only retry a read. Never re-submit a create, delete or assignment on error.
 if(canRetry){
  const retry=taskButton('Retry',()=>{retry.disabled=true;void loadTaskView().finally(()=>{if(retry.isConnected)retry.disabled=false})},'subtle-button task-load-retry');
  retry.id='tasks-load-retry';target.append(retry)
 }
}
function taskRows(){
 if(!taskView)return [];
 if(taskView.server_filtered){
  if(taskFilter==='linked')return taskView.source_cards?.[taskSelected]?[taskView.source_cards[taskSelected]]:[];
  return taskFilter==='completed'?taskView.archive?.rows||[]:taskFilter==='deleted'?taskView.deleted_history?.rows||[]:taskView.tasks||[]
 }
 const mine=taskView.me.id,search=$('tasks-search').value.trim().toLocaleLowerCase(),nowDate=String(taskView.now).slice(0,10);
 let rows=taskFilter==='linked'?(taskView.source_cards?.[taskSelected]?[taskView.source_cards[taskSelected]]:[]):taskFilter==='deleted'?(taskView.deleted_history?.rows||[]).filter(x=>x.user===mine):taskFilter==='completed'?(taskView.archive?.rows||[]).filter(x=>x.user===mine||(taskView.native&&x.linked_action_id)):taskFilter.startsWith('project:')?(taskView.project_tasks||[]).filter(x=>x.category===taskFilter.slice(8)):(taskView.tasks||[]).filter(x=>x.user===mine);
 if(taskView.native&&taskFilter==='assigned-by')rows=(taskView.tasks||[]).filter(x=>x.linked_action_id);
 if(taskFilter==='assigned-to')rows=rows.filter(x=>x.assigned_by&&(!taskView.native||x.user===mine));
 if(taskFilter==='assigned-by')rows=rows.filter(x=>x.linked_action_id);
 if(taskFilter==='today')rows=rows.filter(x=>String(x.due).slice(0,10)<=nowDate||x.planned_on===nowDate);
 if(taskFilter==='upcoming')rows=rows.filter(x=>String(x.due).slice(0,10)>nowDate);
 return applyTaskListPreferences(rows.filter(x=>!search||[x.title,x.category_name,x.user_name].join(' ').toLocaleLowerCase().includes(search)));
}
function taskFilterButton(label,key,container){const b=taskButton(label,()=>{if(taskBusy)return;taskFilter=key;if(key==='all')restoreTaskSort();taskSelected=null;refreshTaskQuery()},'');b.setAttribute('aria-pressed',String(taskFilter===key));b.dataset.taskBrowseNav='true';container.append(b)}
function refreshTaskQuery({debounce=false}={}){
 if(!nativeTasksEnabled){renderTaskView();return}
 taskActivePage=taskArchivePage=taskDeletedPage=1;clearTimeout(taskQueryTimer);
 if(debounce)taskQueryTimer=setTimeout(()=>void loadTaskView(),250);else void loadTaskView()
}
function taskBoardColumn(row){return row.status==='done'?'done':row.status==='hold'?'hold':row.display_status==='overdue'?'overdue':'active'}
function taskBoardMoveAction(row,target,rendering=false){
 if(!row||!taskView||(!rendering&&(taskBusy||taskEditing()))||row.user!==taskView.me.id||!row.revision||row.deleted_at||row.project_archived||row.source_restricted||row.summary_only||target===taskBoardColumn(row))return null;
 const assignment=taskView.assignments?.[row.id];
 if(!row.requester_check&&['cancelled','declined'].includes(assignment?.state))return null;
 const canComplete=row.requester_check||!assignment||row.status==='done'||(assignment.assignee===taskView.me.id?assignment.state==='accepted':assignment.action_status==='done');
 if(target==='hold'&&row.status!=='done')return 'hold';
 if(target==='done'&&canComplete&&row.status!=='done')return 'done';
 if(target==='active'&&row.status==='done'&&canComplete)return 'reopen';
 if(target==='active'&&row.status==='hold')return 'resume';
 if(target==='active'&&row.display_status==='overdue'&&!assignment&&row.task_type!=='followup')return 'extend';
 return null
}
function moveTaskBoard(row,target){
 const action=taskBoardMoveAction(row,target);if(!action)return;
 if(['hold','done','extend'].includes(action)){openTaskLifecycle(row,action);return}
 const label=action==='resume'?'Resume task':'Reopen task';taskDialog(label,[],async()=>{await taskMutate(action,taskEditData(row))},{label,note:row.title})
}
// Share the exact lifecycle decision between PC detail and phone row controls.
function taskCompletionAllowed(row){
 if(!row||!taskView||row.user!==taskView.me.id||!row.revision||row.deleted_at||row.project_archived||row.source_restricted||row.summary_only)return false;
 const a=taskView.assignments?.[row.id];
 return !!(row.requester_check||!a||row.status==='done'||(a.assignee===taskView.me.id?a.state==='accepted':a.action_status==='done'));
}
function completeOrReopenTask(row){
 if(taskBusy||!taskCompletionAllowed(row))return;
 if(row.status==='done')taskChange('reopen',{id:row.id,expected_revision:row.revision});
 else if(row.display_status==='overdue'||row.task_type==='followup')openTaskLifecycle(row,'done');
 else taskChange('done',{id:row.id,expected_revision:row.revision})
}
function renderTaskView({revealSelected=false}={}){
 if(!taskView)return;
 const filters=$('tasks-filters');filters.replaceChildren();for(const [key,label] of [['all','My tasks'],['assigned-to','Assigned to me'],['assigned-by','Assigned by me'],['today','Today'],['upcoming','Upcoming'],['calendar','Calendar'],['completed','Completed tasks'],['deleted','Deleted tasks']])taskFilterButton(label,key,filters);
 const projects=$('tasks-projects'),projectTitle=textNode('h3','task-project-heading',t('Projects'));if(nativeTasksEnabled&&window.dicePhase2Capabilities?.projects&&window.diceOpenProjectRegistration){const b=document.createElement('button');b.type='button';b.className='task-project-add';const label=window.diceProjectRegistrationLabel();b.setAttribute('aria-label',label);b.title=label;b.append(icon('plus-circle'));b.onclick=window.diceOpenProjectRegistration;projectTitle.append(b)}projects.replaceChildren(projectTitle);renderTaskProjects(projects);renderTaskSavedControls(filters);
 const list=$('tasks-list'),focusedTask=document.activeElement?.closest('.task-row')?.dataset.taskId;
 const scrollTop=list.scrollTop,scrollLeft=list.scrollLeft,wasBoard=list.dataset.presentation==='board';
 list.replaceChildren();renderTaskListTools();const rows=taskRows();renderTaskCalendar(rows);const board=taskPresentation==='board'&&taskFilter!=='calendar',groups=new Map();
 list.dataset.presentation=board?'board':'list';
 let draggedTask=null,marked=null;
 const clearMark=()=>{if(marked)delete marked.dataset.taskInsert;marked=null};
 const clearDrag=()=>{clearMark();draggedTask=null;for(const {section} of groups.values())delete section.dataset.dropAllowed};
 const currentTask=()=>draggedTask&&taskRows().find(r=>r.id===draggedTask.id&&r.revision===draggedTask.revision);
 if(board){for(const [key,label] of [['overdue','Overdue'],['active','Active'],['hold','On hold'],['done','Completed tasks']]){const section=document.createElement('section');section.className='task-board-column';section.dataset.status=key;const heading=textNode('h3','task-board-heading',t(label));section.append(heading);groups.set(key,{section,heading,count:0,label});list.append(section);
 section.addEventListener('dragover',e=>{if(taskBoardMoveAction(currentTask(),key)){e.preventDefault();e.dataTransfer.dropEffect='move';section.dataset.dropAllowed='true'}});
 section.addEventListener('dragleave',e=>{if(!section.contains(e.relatedTarget))delete section.dataset.dropAllowed});
 section.addEventListener('drop',e=>{const row=currentTask(),action=taskBoardMoveAction(row,key);clearDrag();if(!action)return;e.preventDefault();moveTaskBoard(row,key)})}}
 if(!board&&!rows.length)list.append(textNode('p','note',t('No tasks')));
 for(const row of rows){const b=document.createElement('button');b.type='button';b.className='task-row'+(taskCompact?' task-compact':'');b.dataset.taskId=row.id;b.setAttribute('aria-pressed',String(taskSelected===row.id));const content=document.createElement('div');content.append(textNode('strong','',row.source_restricted?t(row.title):row.title),textNode('span','note',`${row.category_name} · ${row.user_name}`),textNode('span',row.display_status==='overdue'?'task-overdue note':'note',taskDate(row.due)+' · '+taskLabel(row.display_status)));if(!row.source_restricted&&!row.summary_only&&row.user===taskView.me.id&&row.subtasks?.length){const done=row.subtasks.filter(s=>s.done).length,total=row.subtasks.length,p=textNode('span','task-subtask-progress',done+'/'+total+' '+t('Subtasks')),meter=document.createElement('progress');meter.max=total;meter.value=done;meter.setAttribute('aria-label',t('Subtasks')+' '+done+'/'+total);p.prepend(meter);content.append(p)}
 b.append(icon(row.status==='done'?'select':'clock'),content);b.onclick=()=>{if(document.documentElement.dataset.diceMobile==='true'){clearTimeout(taskQueryTimer);taskQueryTimer=null;taskEpoch++}taskSelected=row.id;renderTaskView({revealSelected:true})};
 const targets=board?['active','hold','done'].filter(k=>taskBoardMoveAction(row,k,true)):[];
 const canOrder=customTaskRow(row,true);
 if(targets.length||canOrder){
  b.draggable=true;
  b.addEventListener('dragstart',e=>{
   if(!customTaskRow(row)&&!targets.some(k=>taskBoardMoveAction(row,k))){e.preventDefault();return}
   draggedTask={id:row.id,revision:row.revision};e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain',row.id)
  });
  b.addEventListener('dragend',clearDrag)
 }
 if(canOrder){
  const grip=textNode('span','task-order-grip','⋮⋮');
  grip.setAttribute('aria-hidden','true');b.append(grip);
  const receive=e=>{
   const from=currentTask();
   // Let a cross-column event bubble to the existing lifecycle handler.
   if(!customTaskRow(from)||!customTaskRow(row)||from.id===row.id||board&&taskBoardColumn(from)!==taskBoardColumn(row))return;
   e.preventDefault();e.stopPropagation();
   const rect=b.getBoundingClientRect(),after=e.clientY>=rect.top+rect.height/2;
   if(e.type==='drop'){clearDrag();reorderTask(from,row,after);return}
   e.dataTransfer.dropEffect='move';clearMark();marked=b;b.dataset.taskInsert=after?'after':'before'
  };
  b.addEventListener('dragover',receive);b.addEventListener('drop',receive);
  b.addEventListener('dragleave',e=>{if(!b.contains(e.relatedTarget))clearMark()});
  b.setAttribute('aria-keyshortcuts','Alt+ArrowUp Alt+ArrowDown');
  b.addEventListener('keydown',e=>{
   if(!e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||e.isComposing||!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();
   const peers=rows.filter(r=>customTaskRow(r,true)&&(!board||taskBoardColumn(r)===taskBoardColumn(row)));
   const down=e.key==='ArrowDown';
   reorderTask(row,peers[peers.indexOf(row)+(down?1:-1)],down)
  })
 }
 if(board){const g=groups.get(taskBoardColumn(row));g.section.append(b);g.count++}else if(document.documentElement.dataset.diceMobile==='true'){
  const frame=document.createElement('div');frame.className='mobile-task-row-frame';
  const done=document.createElement('button');done.type='button';done.className='mobile-task-check';done.dataset.taskId=row.id;done.setAttribute('aria-label',t(row.status==='done'?'Reopen task':'Complete task')+': '+row.title);done.disabled=!taskCompletionAllowed(row);
  done.setAttribute('aria-pressed',String(row.status==='done'));done.append(icon(row.status==='done'?'select':'clock'));done.onclick=()=>completeOrReopenTask(row);
  frame.append(done,b);list.append(frame)
 }else list.append(b)}
 if(board)for(const g of groups.values()){g.heading.textContent=t(g.label)+' ('+g.count+')';if(!g.count)g.section.append(textNode('p','note',t('No tasks')))}
 list.scrollTop=scrollTop;if(board&&wasBoard)list.scrollLeft=scrollLeft;
 if(focusedTask)[...list.querySelectorAll('.task-row')].find(b=>b.dataset.taskId===focusedTask)?.focus({preventScroll:true});
 const selected=rows.find(x=>x.id===taskSelected);renderTaskDetail(selected);renderTaskPaging();renderTaskSourceCards();
 if(!board&&(revealSelected||wasBoard)&&document.documentElement.dataset.diceMobile!=='true'&&matchMedia('(min-width:901px)').matches)
  list.querySelector('.task-row[aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});
}
function renderTaskDetail(row){
 const detail=$('tasks-detail');detail.replaceChildren();if(!row){detail.append(textNode('p','note',t('Select a task')));return}
 detail.append(textNode('h2','',row.source_restricted?t(row.title):row.title));
 if(row.source_restricted){detail.append(textNode('p','note',t('Source access unavailable')));return}
 if(row.summary_only){detail.append(textNode('p','note',row.user_name),textNode('p','note',taskDate(row.due)),textNode('p','note',t('Project summary only')));return}
 const dl=document.createElement('dl');const add=(key,val)=>dl.append(textNode('dt','',t(key)),textNode('dd','',val||'—'));add('Owner',row.user_name);add('Project / category',row.category_name);add('Task type',t(row.task_type==='followup'?'Follow-up task':'Action task'));add('Deadline (Vietnam time)',taskDate(row.due));if(row.assigned_by_name)add('Assigned by',row.assigned_by_name);if(row.task_type==='followup'){add('Counterparty',row.actor);add('Requested deadline',taskDate(row.requested_due));add('Committed deadline',taskDate(row.promise_due))}detail.append(dl);
 const controls=document.createElement('div');controls.className='task-controls';const own=row.user===taskView.me.id&&row.revision;
 if(taskView.native&&own){const description=document.createElement('section');description.className='task-description';description.append(textNode('h3','',t('Description')));const body=textNode('p','',t('Loading'));description.append(body);detail.append(description);void api('/api/tasks/detail?id='+encodeURIComponent(row.id)).then(data=>{if(!description.isConnected||taskSelected!==row.id||data.task?.source_restricted)return;body.textContent=data.task?.description||'—'}).catch(()=>{if(description.isConnected)body.textContent='—'})}
 const assignment=taskView.assignments?.[row.id];
 if(taskCompletionAllowed(row))controls.append(taskButton(row.status==='done'?'Reopen task':'Complete task',()=>completeOrReopenTask(row),'primary'));
 const sources=taskView.source_sets?.[row.id]||[];for(const [i,source] of sources.entries()){const changed=taskView.native&&source.revision!==source.current_revision;
 const btn=taskButton(changed?'View current message':'View original message',async()=>{showNavigation('messages');await jumpToMessage(source.roomId,source.messageId,{focusTarget:true})});
 if(changed){btn.title=t('Source message has changed');controls.append(textNode('span','note',t('Source message has changed')))}
 if(sources.length>1)btn.textContent+=' '+(i+1);controls.append(btn)}detail.append(controls);
 if(taskView.native&&sources.length){const refs=document.createElement('section');detail.append(refs);
  void api('/api/tasks/detail?id='+encodeURIComponent(row.id)).then(data=>{if(!refs.isConnected||taskSelected!==row.id||data.task?.source_restricted)return;const files=data.source_files||[];if(!files.length)return;refs.append(textNode('h3','',t('Source file versions')));for(const f of files){const link=taskButton(f.filename,async()=>{showNavigation('messages');await jumpToMessage(f.roomId,f.messageId,{focusTarget:true})},'subtle-button');link.title=t('Observed attachment version')+' / SHA-256 '+f.sha256;refs.append(link,textNode('span','note',' '+f.sha256.slice(0,12)))}}).catch(()=>{});
 }
 renderTaskAssignment(row,detail);renderTaskManagement(row,detail);if(row.project_archived){detail.append(textNode('p','note',t('Archived project: read only')));return}
 if(own&&!row.deleted_at){detail.append(textNode('h3','',t('Subtasks')));for(const sub of row.subtasks||[]){const entry=document.createElement('div');entry.className='task-subtask';const label=document.createElement('label'),c=document.createElement('input');c.type='checkbox';c.checked=!!sub.done;c.disabled=row.status==='done';c.onchange=()=>void updateTaskSubtask(row,sub,c);label.append(c,textNode('span','',sub.title));entry.append(label);
 if(row.status!=='done'){const remove=taskButton('Delete subtask',()=>openTaskSubDelete(row,sub));remove.setAttribute('aria-label',t('Delete subtask')+': '+sub.title);entry.append(remove)}detail.append(entry)}if(row.status!=='done'){const form=document.createElement('form'),input=document.createElement('input'),submit=textNode('button','subtle-button',t('Add subtask'));input.required=true;input.maxLength=300;input.placeholder=t('Add subtask');input.setAttribute('aria-label',t('Add subtask'));submit.type='submit';form.append(input,submit);form.onsubmit=e=>{e.preventDefault();taskChange('subtask_add',{id:row.id,title:input.value,expected_revision:row.revision})};detail.append(form)}}
 if(!row.deleted_at&&(own||row.status!=='done'||(taskView.native&&assignment?.requester===taskView.me.id))){detail.append(textNode('h3','',t('Task replies')));const replies=document.createElement('div');detail.append(replies);const current=row.id;void api('/api/tasks/replies?id='+encodeURIComponent(current)).then(data=>{if(taskSelected!==current)return;for(const reply of data.rows||data.replies||[]){replies.append(textNode('p','note',reply.author_name+' · '+reply.text))}}).catch(()=>{});const form=document.createElement('form'),input=document.createElement('input'),submit=textNode('button','subtle-button',t('Add reply'));input.required=true;input.maxLength=1500;input.placeholder=t('Add reply');input.setAttribute('aria-label',t('Add reply'));submit.type='submit';form.append(input,submit);form.onsubmit=e=>{e.preventDefault();taskChange('reply_add',{id:row.id,text:input.value,request_id:crypto.randomUUID()})};detail.append(form)}
}
async function updateTaskSubtask(row,sub,input){
 const checked=input.checked,actor=person?.id;
 try{await taskMutate('subtask_check',{id:row.id,subtask_id:sub.id,checked,expected_revision:row.revision})}
 catch(error){
  input.checked=!!sub.done;
  if(error.status===409&&person?.id===actor&&taskSelected===row.id){
   await loadTaskView();
   if(person?.id===actor&&taskSelected===row.id)taskError(error);
  }
 }
}
function taskRefreshDeferred(){taskDeferred=true;const button=$('tasks-refresh');if(button){button.dataset.taskPending='true';button.title=t('Task updates available')}}
function taskRefreshClear(){taskDeferred=false;const button=$('tasks-refresh');if(button){delete button.dataset.taskPending;button.title=t('Refresh')}}
function taskEditing(){return !!document.querySelector('dialog[open]')||!!document.activeElement?.closest('#tasks-detail form,#tasks-detail textarea,#tasks-detail input:not([type=checkbox])')||[...$('tasks-detail').querySelectorAll('form input[type=text],form input:not([type]),form textarea')].some(el=>el.value.trim())}
async function loadTaskView({background=false}={}){
 if(background&&(taskBusy||taskEditing())){taskRefreshDeferred();return}
 const epoch=++taskEpoch;
 try{
  if(taskSort==='custom'&&!taskOrderAvailable())taskSort='due';
  const order=taskSort==='custom'?readTaskOrder():null;
  const preference=order?{key:taskOrderKey(),saved:JSON.stringify(order)}:null;
  const path='/api/tasks/view?'+taskViewQuery();
  let data;
  if(order){
   data=await api(path+'&order_view='+taskPresentation);
   if(epoch!==taskEpoch)return;
   const revision=data.active_page?.order_revision;
   if(Number.isInteger(revision))preference.revision=revision;
   else if(order.length)data=await api(path,'POST',{order});
  }else data=await api(path);
  if(epoch!==taskEpoch)return;
  if(background&&(taskBusy||taskEditing())){taskRefreshDeferred();return}
  window.diceObserveTaskReminder?.(data);
  if(background&&taskView?.task_revision===data.task_revision&&loadedTaskOrder?.key===preference?.key&&loadedTaskOrder?.saved===preference?.saved&&loadedTaskOrder?.revision===preference?.revision){taskRefreshClear();return}
  loadedTaskOrder=preference;taskView=data;window.diceRefreshTaskBadge?.();taskRefreshClear();$('tasks-error').textContent='';
  if(background&&$('app').dataset.nav!=='tasks')renderTaskSourceCards();else renderTaskView();
 }catch(e){if(epoch===taskEpoch){if(background&&!nativeTasksEnabled){taskRefreshDeferred();return}taskView=null;window.diceRefreshTaskBadge?.();taskError(e,'tasks-error',true);$('tasks-list').replaceChildren();$('tasks-detail').replaceChildren();if(nativeTasksEnabled){$('tasks-filters').replaceChildren();$('tasks-projects').replaceChildren();if(e.status===403&&$('tasks-create-dialog').open)$('tasks-create-dialog').close()}renderTaskSourceCards()}}
}
function queueTaskSync(){if(!tasksPreviewEnabled||!person)return;clearTimeout(taskSyncTimer);taskSyncTimer=setTimeout(()=>void loadTaskView({background:true}),180)}
async function taskMutate(action,data,source){if(taskBusy)throw Error('Task operation in progress');setTaskBusy(true);try{const result=await api('/api/tasks/action','POST',{action,data,...(source?.length?{sources:source}:{})});if(result.created_task_id){taskSelected=result.requester_check_id||result.created_task_id;if(nativeTasksEnabled&&['create','assignment_reassign'].includes(action)){taskFilter=result.requester_check_id?'assigned-by':'all';taskKindFilter='all';$('tasks-search').value='';taskActivePage=1}}await loadTaskView();return result}catch(e){taskError(e);throw e}finally{setTaskBusy(false)}}
async function openTaskCreate(source=null,{projectId=null}={}){if(!tasksPreviewEnabled||!person||taskBusy||$('tasks-create-dialog').open)return;try{await loadTaskView();if(!taskView)return;const eligibleCategories=(taskView.categories||[]).filter(c=>!projectId||c.project_id===projectId);if(projectId&&!eligibleCategories.length)throw Error('Task service unavailable');const entries=source?(Array.isArray(source)?source:[source]):[];taskSource=entries.map(x=>({roomId:x.roomId,messageId:x.messageId,...(nativeTasksEnabled?{revision:x.revision??0}:{})}));taskDraftId=crypto.randomUUID();$('tasks-create-form').reset();$('tasks-description-field').classList.toggle('hidden',!nativeTasksEnabled);$('task-ai-results').replaceChildren();$('task-ai-panel').classList.toggle('hidden',!nativeTasksEnabled||!nativeDraftEnabled||!!entries.length);$('tasks-source-note').classList.toggle('hidden',!taskSource.length);$('tasks-title').value=entries.map(x=>String(x.title||'')).join(' / ').slice(0,300);$('tasks-assignee').replaceChildren(...[{id:'',name:t('No assignee')},...(taskView.assignment_candidates||[])].map(c=>{const o=textNode('option','',c.name);o.value=c.id;return o}));$('tasks-category').replaceChildren(...eligibleCategories.map(c=>{const o=textNode('option','',c.name);o.value=c.id;return o}));$('tasks-kind').onchange();$('tasks-preset').onchange();$('tasks-create-error').textContent='';$('tasks-create-dialog').showModal();$('tasks-title').focus()}catch(e){taskError(e)}}
function renderTaskSourceCards(single=null){if(!tasksPreviewEnabled)return;for(const item of single?[single]:rendered.values()){const existing=item.block.querySelectorAll('.task-source-card');for(const el of existing)el.remove();if(!taskView||!availableItem(item.m.id))continue;for(const [id,links] of Object.entries(taskView.source_sets||{})){if(!links.some(link=>link.roomId===room&&link.messageId===item.m.id))continue;const task=taskView.source_cards?.[id];if(!task)continue;const b=document.createElement('button');b.type='button';b.className='task-source-card';b.append(textNode('strong','',task.title),textNode('span','note',(taskView.assignments?.[id]?t('Task request')+' \u00b7 '+taskAssignmentLabel(taskView.assignments[id].state)+' \u00b7 ':t('Tasks')+' \u00b7 ')+taskLabel(task.display_status)));b.onclick=()=>{taskFilter='linked';taskKindFilter='all';taskSelected=id;$('tasks-search').value='';showNavigation('tasks');if(nativeTasksEnabled)void loadTaskView();else renderTaskView()};item.contents.append(b)}}}
function renderTaskAssignment(row,detail){
 const a=taskView.assignments?.[row.id];if(!a)return;
 const box=document.createElement('section');box.className='task-assignment';box.append(textNode('h3','',t('Task request')+' \u00b7 '+taskAssignmentLabel(a.state)));
 const dl=document.createElement('dl');const add=(k,v)=>dl.append(textNode('dt','',t(k)),textNode('dd','',v||'\u2014'));
 add('Assigned by',a.requester_name);add('Owner',a.assignee_name);add('Requested deadline',taskDate(a.requested_due));add('Committed deadline',taskDate(a.committed_due));add('Assigned task status',taskLabel(a.action_status));if(a.state==='proposed'){add('Proposed deadline',taskDate(a.proposed_due));add('Reason',a.proposal_note)}box.append(dl);
 const controls=document.createElement('div');controls.className='task-controls';const d={assignment_id:a.id,assignment_revision:a.revision};
 if(!row.project_archived&&a.action_status!=='done'&&!['cancelled','declined'].includes(a.state)){
  if(nativeTasksEnabled&&a.requester===taskView.me.id){
   const targets=(taskView.assignment_candidates||[]).filter(x=>x.id!==a.assignee);
   if(targets.length)controls.append(taskButton('Reassign task',()=>{const requestId=crypto.randomUUID();taskDialog('Reassign task',[
    taskField('Owner',{name:'assignee',options:targets.map(x=>[x.id,x.name]),required:true,value:targets[0].id}),
    taskField('Requested deadline',{name:'requested_due',type:'datetime-local',required:true,value:taskLocal(a.requested_due)}),
    taskField('Check deadline',{name:'check_due',type:'datetime-local',required:true,value:row.requester_check?taskLocal(row.due):''}),
    taskField('Reason',{name:'note',type:'textarea',required:true,maxLength:500})
   ],v=>taskMutate('assignment_reassign',{...d,...v,request_id:requestId}),{label:'Reassign task',note:'Previous execution and tracking history will be preserved.'})}));
  }
  if(nativeTasksEnabled&&a.requester===taskView.me.id)controls.append(taskButton('Cancel task request',()=>taskDialog('Cancel task request',[taskField('Reason',{name:'note',type:'textarea',required:true,maxLength:500})],v=>taskMutate('assignment_cancel',{...d,note:v.note}))));
  if(nativeTasksEnabled&&a.assignee===taskView.me.id&&a.state==='pending')controls.append(taskButton('Decline task request',()=>taskDialog('Decline task request',[taskField('Reason',{name:'note',type:'textarea',required:true,maxLength:500})],v=>taskMutate('assignment_decline',{...d,note:v.note}))));

  if(a.assignee===taskView.me.id&&a.state==='pending')controls.append(taskButton('Accept task',()=>taskChange('assignment_accept',d),'primary'));
  if(a.assignee===taskView.me.id&&['pending','accepted'].includes(a.state))controls.append(taskButton('Propose deadline',()=>{taskProposal=a;$('task-proposal-form').reset();$('task-proposal-error').textContent='';$('task-proposal-dialog').showModal()}));
  if(a.requester===taskView.me.id&&a.state==='proposed')controls.append(taskButton('Approve deadline',()=>taskChange('assignment_decide',{...d,approve:true}),'primary'),taskButton('Reject proposal',()=>taskChange('assignment_decide',{...d,approve:false})));
 }
 box.append(controls);detail.append(box);
}
async function initializeNativeTasks(){
 const info=await appInfo;if(!info?.tasks_native_api)return;
 const access=await api('/api/tasks/access').catch(()=>null);
 nativeDraftEnabled=!!info.tasks_native_drafts;
 nativeTasksEnabled=!!access?.available&&!!access.native&&!document.querySelector('#app').hasAttribute('data-chat-window');
 tasksPreviewEnabled=nativeTasksEnabled;taskView=null;taskSelected=null;loadedTaskOrder=null;taskSort='due';restoreTaskSort();
 $('nav-tasks').classList.toggle('hidden',!nativeTasksEnabled);window.diceRefreshTaskBadge?.();$('selection-task')?.classList.toggle('hidden',!nativeTasksEnabled);
}
// Called only from the existing trusted DICE shell/webview UI. No task is sent
// without the normal explicit create dialog submission.
window.diceQuickAddTask=()=>{if(!person||!nativeTasksEnabled||taskBusy||document.querySelector('dialog[open]'))return false;void openTaskCreate();return true};
document.addEventListener('keydown',e=>{
 if(e.isComposing||e.repeat||e.defaultPrevented||!e.ctrlKey||e.altKey||e.metaKey||e.shiftKey||e.code!=='Space')return;
 if(window.diceQuickAddTask())e.preventDefault()
});
async function analyzeTaskNote(){
 const text=$('task-ai-text').value.trim(),draftId=taskDraftId,out=$('task-ai-results'),button=$('task-ai-analyze');
 if(!nativeTasksEnabled||!nativeDraftEnabled||taskSource.length||!text||button.disabled)return;
 button.disabled=true;out.replaceChildren(textNode('p','note',t('Analyzing draft')));
 try{
  const result=await api('/api/tasks/analyze','POST',{text,language:uiLanguage()});
  if(draftId!==taskDraftId||!$('tasks-create-dialog').open)return;
  out.replaceChildren(textNode('p','note',t('Review all proposed fields before creating')));
  for(const draft of result.drafts){
   const select=taskButton(draft.title,()=>{
    $('tasks-title').value=draft.title;
    $('tasks-category').value=draft.category||'';
    $('tasks-kind').value=draft.task_type==='unsure'?'':draft.task_type;$('tasks-kind').onchange();
    $('tasks-actor').value=draft.actor||'';$('tasks-requested').value=draft.requested_due||'';$('tasks-promise').value=draft.promise_due||'';
    $('tasks-preset').value='custom';$('tasks-preset').onchange();$('tasks-custom').value=draft.due||'';
    $('tasks-title').focus()
   },'subtle-button');out.append(select);if(draft.possible_duplicates?.length)out.append(textNode('p','note',t('Possible existing task')+' ('+draft.possible_duplicates.length+')'))
  }
  if(result.duplicate_review_limited)out.append(textNode('p','note',t('Duplicate review limited')));
  if(!result.drafts.length)out.append(textNode('p','note',t('No new task proposal')));
  if(result.other_operations)out.append(textNode('p','note',t('Existing task changes require manual review')));
 }catch(e){if(draftId===taskDraftId)out.replaceChildren(textNode('p','note',t(e.message)))}finally{button.disabled=false}
}
if($('nav-tasks')){
 appInfo.then(info=>{if(info?.oidc_preview){$('oidc-preview-login')?.classList.remove('hidden');$('oidc-preview-login').onclick=()=>location.assign('/auth/oidc-preview/start');if(new URLSearchParams(location.search).get('oidc_preview')==='1'){history.replaceState(null,'',location.pathname);void api('/api/auth/oidc-preview/session','POST',{}).then(data=>activateSession(data.token,data.user)).catch(e=>{token='';person=null;$('loginerr').textContent=t(e.message);finishWebStartup(true)})}}tasksPreviewEnabled=!!info?.tasks_preview&&!document.querySelector('#app').hasAttribute('data-chat-window');$('nav-tasks').classList.toggle('hidden',!tasksPreviewEnabled);$('selection-task')?.classList.toggle('hidden',!tasksPreviewEnabled)});
 $('task-ai-analyze').onclick=()=>void analyzeTaskNote();
 $('nav-tasks').onclick=()=>{showNavigation('tasks');void loadTaskView()};$('tasks-back').onclick=()=>showNavigation('messages');$('tasks-refresh').onclick=()=>void loadTaskView();$('tasks-search').maxLength=100;$('tasks-search').oninput=()=>refreshTaskQuery({debounce:true});$('tasks-new').onclick=()=>void openTaskCreate();
 $('tasks-kind').onchange=()=>{const follow=$('tasks-kind').value==='followup';$('tasks-follow-fields').classList.toggle('hidden',!follow);$('tasks-assignment-field').classList.toggle('hidden',!follow||!(taskView?.assignment_candidates||[]).length);$('tasks-requested').required=follow&&!!$('tasks-assignee').value;if(nativeTasksEnabled){const assigned=follow&&!!$('tasks-assignee').value;$('tasks-promise').disabled=assigned;if(assigned)$('tasks-promise').value=''}};$('tasks-assignee').onchange=$('tasks-kind').onchange;$('tasks-preset').onchange=()=>{$('tasks-custom').classList.toggle('hidden',$('tasks-preset').value!=='custom');$('tasks-custom').required=$('tasks-preset').value==='custom'};
 for(const id of ['tasks-create-close','tasks-create-cancel'])$(id).onclick=()=>{$('tasks-create-dialog').close()};
 $('tasks-create-form').onsubmit=async e=>{e.preventDefault();if(taskBusy)return;$('tasks-submit').disabled=true;const d={title:$('tasks-title').value,category:$('tasks-category').value,task_type:$('tasks-kind').value,preset:$('tasks-preset').value,create_request_id:taskDraftId,...(nativeTasksEnabled?{description:$('tasks-description').value}:{})};if(d.preset==='custom')d.custom=$('tasks-custom').value;if(d.task_type==='followup')Object.assign(d,{actor:$('tasks-actor').value,requested_due:$('tasks-requested').value||null,promise_due:$('tasks-promise').value||null,...($('tasks-assignee').value?{assign_employee:$('tasks-assignee').value}:{})});try{await taskMutate('create',d,taskSource);$('tasks-create-dialog').close();taskFilter=d.assign_employee&&nativeTasksEnabled?'assigned-by':'all';showNavigation('tasks');renderTaskView()}catch(err){taskError(err,'tasks-create-error')}finally{$('tasks-submit').disabled=false}};
 $('selection-task').onclick=()=>{const list=orderedSelection();if(!sharingRestricted()&&list.length&&list.length<=10)void openTaskCreate(list.map(x=>({roomId:room,messageId:x.m.id,title:x.m.text,revision:x.m.revision??0})));};
 for(const id of ['task-proposal-close','task-proposal-cancel'])$(id).onclick=()=>$('task-proposal-dialog').close();
 $('task-proposal-form').onsubmit=async e=>{e.preventDefault();if(taskBusy||!taskProposal)return;try{await taskMutate('assignment_propose',{assignment_id:taskProposal.id,assignment_revision:taskProposal.revision,due:$('task-proposal-due').value,note:$('task-proposal-note').value});$('task-proposal-dialog').close()}catch(err){taskError(err,'task-proposal-error')}};
 document.addEventListener('dice-language-change',()=>{if(taskView)renderTaskView()});document.addEventListener('dice-navigation-change',()=>{if($('app').dataset.nav==='messages'&&tasksPreviewEnabled)void loadTaskView()});
 document.addEventListener('dice-updates-revision',queueTaskSync);
 document.addEventListener('focusout',()=>{if(taskDeferred)queueTaskSync()});
 document.addEventListener('close',()=>{if(taskDeferred)queueTaskSync()},true);
 window.addEventListener('online',queueTaskSync);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')queueTaskSync()});
 // Reconcile time-based display states and recover from a missed invalidation.
 setInterval(()=>{if(document.visibilityState==='visible')queueTaskSync()},30000);
}
