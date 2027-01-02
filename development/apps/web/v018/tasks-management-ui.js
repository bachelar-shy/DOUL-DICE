// Native management actions preserve the existing Task engine's permissions,
// revisions, reasons, and two-stage deletion; no direct mutation in the UI.
let taskArchivePage=1,taskDeletedPage=1,taskActivePage=1,taskManagementSubmit=null;
let taskKindFilter='all',taskSort='due',taskCompact=false;
const taskReasonValues=['\uc5c5\ubb34\ub7c9 \ucd08\uacfc','\uae34\uae09 \uc5c5\ubb34 \uc6b0\uc120','\uc790\ub8cc\u00b7\ud68c\uc2e0 \ub300\uae30','\uc0c1\uae09\uc790 \uac80\ud1a0 \ub300\uae30','\uc5c5\ubb34 \ubcc0\uacbd','\uae30\ud0c0'];
const taskReasonLabels=['Workload exceeded','Urgent work first','Awaiting materials or reply','Awaiting review','Scope changed','Other reason'];
// Personal, browser-local display preference. Never mutate task status or
// send the order through the shared saved-filter or lifecycle endpoints.
let loadedTaskOrder=null,taskOrderSaving=false;
const taskOrderText=(en,ko,vi)=>({ko,vi}[uiLanguage()]??en);
function taskOrderAvailable(){
 return nativeTasksEnabled&&person?.id&&taskFilter==='all'&&document.documentElement.dataset.diceMobile!=='true'
}
function taskOrderKey(view=taskPresentation){return 'dice.tasks.order.v1:'+view+':'+person.id}
function readTaskOrder(){
 try{
  const ids=JSON.parse(localStorage.getItem(taskOrderKey())||'[]');
  if(Array.isArray(ids)&&ids.length<=800&&new Set(ids).size===ids.length&&ids.every(id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)))return ids
 }catch{}
 return []
}
function chooseTaskSort(value){
 taskSort=value;
 if(taskOrderAvailable()){
  try{localStorage.setItem(taskOrderKey('enabled'),String(value==='custom'))}catch{}
 }
 refreshTaskQuery()
}
function restoreTaskSort(){
 if(taskOrderAvailable()){
  try{if(localStorage.getItem(taskOrderKey('enabled'))==='true')taskSort='custom'}catch{}
 }
}
function customTaskRow(row,rendering=false){
 if(!row||!taskOrderAvailable()||taskSort!=='custom'||!taskView?.native||taskView.me.id!==person.id||
    !Array.isArray(taskView.active_page?.custom_order)||loadedTaskOrder?.key!==taskOrderKey()||
    taskKindFilter!=='all'||$('tasks-search').value.trim()||(!rendering&&(taskBusy||taskOrderSaving||taskEditing())))return false;
 const assignment=taskView.assignments?.[row.id];
 return row.user===person.id&&!!row.revision&&!row.deleted_at&&!row.project_archived&&!row.source_restricted&&!row.summary_only&&
  ['active','hold'].includes(row.status)&&(row.requester_check||!['cancelled','declined'].includes(assignment?.state))
}
function reorderTask(row,target,after){
 if(!customTaskRow(row)||!customTaskRow(target)||row.id===target.id)return;
 const rows=taskRows();
 if(!rows.includes(row)||!rows.includes(target))return;
 const board=taskPresentation==='board';
 if(board&&taskBoardColumn(row)!==taskBoardColumn(target))return;
 if(Number.isInteger(loadedTaskOrder.revision)){
  void saveSyncedTaskOrder(row,target,after);
  return;
 }
 // Reorder only movable slots. A board move never shifts another column.
 const ids=rows.filter(r=>customTaskRow(r,true)&&(!board||taskBoardColumn(r)===taskBoardColumn(row))).map(r=>r.id);
 const slots=new Set(ids),all=taskView.active_page.custom_order;
 if(all.filter(id=>slots.has(id)).join()!==ids.join()||JSON.stringify(readTaskOrder())!==loadedTaskOrder.saved){
  void loadTaskView();return
 }
 ids.splice(ids.indexOf(row.id),1);
 ids.splice(ids.indexOf(target.id)+(after?1:0),0,row.id);
 let i=0;
 const order=all.map(id=>slots.has(id)?ids[i++]:id);
 if(order.every((id,j)=>all[j]===id))return;
 try{localStorage.setItem(taskOrderKey(),JSON.stringify(order))}
 catch{taskError(Error(taskOrderText('Could not save in this browser.','이 브라우저에 저장할 수 없습니다.','Không thể lưu trên trình duyệt này.')));return}
 loadedTaskOrder.saved=JSON.stringify(order);
 taskView.active_page.custom_order=order;
 const positions=new Map(order.map((id,j)=>[id,j]));
 taskView.tasks.sort((a,b)=>positions.get(a.id)-positions.get(b.id));
 // A pending pre-move response must not repaint the previous order.
 taskEpoch++;$('tasks-error').textContent='';renderTaskView();
 [...$('tasks-list').querySelectorAll('.task-row')].find(el=>el.dataset.taskId===row.id)?.focus({preventScroll:true})
}
async function saveSyncedTaskOrder(row,target,after){
 const {key,revision}=loadedTaskOrder,actor=person.id,presentation=taskPresentation;
 taskOrderSaving=true;
 try{
  await api('/api/tasks/personal-order','POST',{id:row.id,target:target.id,after,presentation,revision});
  if(person?.id!==actor||loadedTaskOrder?.key!==key)return;
  await loadTaskView();
  if(person?.id===actor&&loadedTaskOrder?.key===key)
   [...$('tasks-list').querySelectorAll('.task-row')].find(el=>el.dataset.taskId===row.id)?.focus({preventScroll:true});
 }catch(error){
  if(person?.id!==actor||loadedTaskOrder?.key!==key)return;
  if(error.status===409)await loadTaskView();
  if(person?.id===actor&&loadedTaskOrder?.key===key)taskError(error);
 }finally{taskOrderSaving=false}
}
function taskViewQuery(){const q=new URLSearchParams({archive:'1',deleted:'1',period:'all',page:String(taskArchivePage),deleted_page:String(taskDeletedPage),active_page:String(taskActivePage)});if(nativeTasksEnabled){q.set('scope',taskFilter);q.set('q',$('tasks-search').value.trim());q.set('kind',taskKindFilter);q.set('sort',taskSort);if(taskFilter==='calendar'){q.set('month',taskCalendarMonth);q.set('date',taskCalendarDate)}if(typeof room==='string'&&room)q.set('source_room',room);if(taskFilter==='linked'&&taskSelected)q.set('linked_id',taskSelected)}return q.toString()}
function taskField(label,{name,type='text',value='',required=false,maxLength,options,disabled=false,min,max}={}){
 const wrap=document.createElement('label');wrap.className='form-field';wrap.append(textNode('span','',t(label)));
 const el=document.createElement(options?'select':type==='textarea'?'textarea':'input');if(!options&&type!=='textarea')el.type=type;if(['date','datetime-local'].includes(type))el.lang=uiLanguage();
 if(options)for(const [v,l] of options){const o=textNode('option','',t(l));o.value=v;el.append(o)}
 el.name=name;el.required=required;el.disabled=disabled;if(maxLength)el.maxLength=maxLength;if(min!==undefined)el.min=min;if(max!==undefined)el.max=max;
 if(type==='checkbox')el.checked=!!value;else el.value=value??'';wrap.append(el);return wrap;
}
function taskLocal(value){if(typeof value!=='string')return '';if(taskView?.native&&/(Z|[+-]\d\d:\d\d)$/.test(value))return new Date(+new Date(value)+7*3600000).toISOString().slice(0,16);return value.slice(0,16)}
function taskEditData(row){return {id:row.id,expected_revision:row.revision}}
function taskDialog(title,fields,submit,{label='Save',note}={}){
 const dialog=$('task-manage-dialog');if(dialog.open||taskBusy)return;
 $('task-manage-title').textContent=t(title);$('task-manage-fields').replaceChildren(...(note?[textNode('p','note',t(note))]:[]),...fields);
 $('task-manage-error').textContent='';$('task-manage-submit').textContent=t(label);$('task-manage-submit').classList.toggle('task-danger-confirm',['Delete task','Delete subtask'].includes(label));
 taskManagementSubmit=submit;dialog.showModal();$('task-manage-fields').querySelector('input:not([disabled]),select:not([disabled]),textarea:not([disabled])')?.focus();
}
function taskFormData(){const result={};for(const el of $('task-manage-form').querySelectorAll('[name]')){result[el.name]=el.type==='checkbox'?el.checked:el.value}return result}
function taskDialogError(e){$('task-manage-error').textContent=t(e?.message||'Task service unavailable')}
// The native task contract supports category changes within the same project only.
function taskMoveCategories(row){
 if(!row||!taskView||row.user!==taskView.me.id||!row.revision||row.status==='done'||row.deleted_at||row.project_archived||row.source_restricted||row.summary_only||row.requester_check||row.reply_count||taskView.assignments?.[row.id])return [];
 return (taskView.categories||[]).filter(c=>!taskView.native||(c.project_id??null)===(row.project_id??null));
}
async function openTaskEdit(row){
 let description=row.description??'';
 if(taskView.native){try{const data=await api('/api/tasks/detail?id='+encodeURIComponent(row.id));if(taskSelected!==row.id||data.task?.source_restricted)return;description=data.task?.description??''}catch(e){taskError(e);return}}
 const phone=document.documentElement.dataset.diceMobile==='true';
 const linked=!!taskView.assignments?.[row.id],cats=(phone&&taskView.native?taskMoveCategories(row):(taskView.categories||[])).map(c=>[c.id,c.name]);
 if(!cats.some(([id])=>id===row.category))cats.unshift([row.category,row.category_name]);
 const fields=[taskField('Task title',{name:'title',value:row.title,required:true,maxLength:300})];if(taskView.native)fields.push(taskField('Description',{name:'description',type:'textarea',value:description,maxLength:10000}));fields.push(taskField('Project / category',{name:'category',value:row.category,options:cats,disabled:linked||!!row.reply_count||phone&&(!!row.requester_check||cats.length<2)}));
 if(row.task_type==='followup'&&!linked)fields.push(taskField('Counterparty',{name:'actor',value:row.actor,maxLength:100}),taskField('Requested deadline',{name:'requested_due',type:'datetime-local',value:taskLocal(row.requested_due)}),taskField('Committed deadline',{name:'promise_due',type:'datetime-local',value:taskLocal(row.promise_due)}));
 taskDialog('Edit task',fields,async values=>{if(linked){delete values.actor;delete values.requested_due;delete values.promise_due}await taskMutate('edit_task',{...taskEditData(row),...values})});
}
function openTaskLifecycle(row,action){
 const fields=[],title=({extend:'Change deadline',hold:'Hold task',recheck:'Recheck task',done:'Complete task'})[action];
 if(action==='extend'||action==='recheck')fields.push(taskField('Deadline (Vietnam time)',{name:'custom',type:'datetime-local',required:true}));
 if(action==='recheck')fields.push(taskField('Result',{name:'outcome',value:'waiting',options:[['waiting','Waiting'],['delayed','Delayed']]}));
 if(action==='extend'||action==='hold'||(action==='done'&&row.task_type!=='followup'))fields.push(taskField('Reason',{name:'reason',value:taskReasonValues[0],options:taskReasonValues.map((v,i)=>[v,taskReasonLabels[i]])}));
 fields.push(taskField('Note',{name:'note',type:'textarea',maxLength:500}));
 taskDialog(title,fields,async values=>{if(values.reason===taskReasonValues[5]&&!values.note?.trim())throw Error('Reason');const d={...taskEditData(row),...values};if(values.custom)d.preset='custom';await taskMutate(action,d)},{note:row.title});
}
function openTaskDelete(row){
 taskDialog('Confirm task deletion',[taskField('Delete reason',{name:'note',type:'textarea',required:true,maxLength:500})],async ({note})=>{
  if(!note.trim())throw Error('Delete reason');
  const prepared=await taskMutate('delete_prepare',taskEditData(row));
  await taskMutate('delete_task',{...taskEditData(row),confirmation:prepared.delete_confirmation,note});taskSelected=null;renderTaskView();
 },{label:'Delete task',note:'Confirm deletion of this task?'});
}
function openTaskSubDelete(row,sub){taskDialog('Delete subtask',[],async()=>{await taskMutate('subtask_delete',{...taskEditData(row),subtask_id:sub.id})},{label:'Delete subtask',note:sub.title})}
function openTaskClassify(row){
 const next=row.task_type==='followup'?'action':'followup';const fields=[];
 if(next==='followup')fields.push(taskField('Counterparty',{name:'actor',maxLength:100}),taskField('Requested deadline',{name:'requested_due',type:'datetime-local'}),taskField('Committed deadline',{name:'promise_due',type:'datetime-local'}));
 taskDialog('Change type',fields,async d=>{await taskMutate('classify',{...taskEditData(row),task_type:next,...d})},{note:next==='followup'?'Follow-up task':'Action task'});
}
function openTaskHistory(row){
 const button=$('task-manage-submit');
 taskDialog('Task history',[],async()=>{}, {label:'Close'});
 // A fresh, authorized detail read rather than the list's filtered event slice.
 void api('/api/tasks/detail?id='+encodeURIComponent(row.id)).then(data=>{
  if(!$('task-manage-dialog').open||$('task-manage-title').textContent!==t('Task history'))return;
  const list=$('task-manage-fields');list.replaceChildren();if(data.history_integrity)list.append(textNode('p','note',t(data.history_integrity.complete?'Task history verified':'Task history incomplete')+' ('+data.history_integrity.checked_events+')'));for(const event of data.events||[]){const line=document.createElement('div');line.className='task-history-line';line.append(textNode('strong','',t('Task event '+event.kind)),textNode('span','note',taskDate(event.at||event.created||event.time)),textNode('span','note',[event.title,event.reason||event.details?.reason,event.old&&event.new?taskDate(event.old)+' -> '+taskDate(event.new):''].filter(Boolean).join(' / ')));list.append(line)}
  if(!list.childNodes.length)list.append(textNode('p','note',t('No history')));
 }).catch(taskDialogError);
}
function renderTaskManagement(row,detail){
 if(row.user!==taskView.me.id||!row.revision)return;
 const box=document.createElement('section');box.className='task-management';
 const actions=document.createElement('div');actions.className='task-controls';
 actions.append(taskButton('Task history',()=>openTaskHistory(row)));
 if(row.project_archived){box.append(actions);detail.append(box);return}
 if(row.deleted_at){const dl=document.createElement('dl');dl.append(textNode('dt','',t('Deletion date')),textNode('dd','',taskDate(row.deleted_at)),textNode('dt','',t('Delete reason')),textNode('dd','',row.delete_reason||''));box.append(dl,actions);detail.append(box);return}
 const linked=!!taskView.assignments?.[row.id];
 if(row.status!=='done'&&!(!row.requester_check&&['cancelled','declined'].includes(taskView.assignments?.[row.id]?.state))){
  actions.append(taskButton('Edit task',()=>openTaskEdit(row)),taskButton(row.status==='hold'?'Resume task':'Hold task',()=>row.status==='hold'?taskChange('resume',taskEditData(row)):openTaskLifecycle(row,'hold')));
  if(row.task_type==='followup')actions.append(taskButton('Recheck task',()=>openTaskLifecycle(row,'recheck')));
  else if(!linked)actions.append(taskButton('Change deadline',()=>openTaskLifecycle(row,'extend')));
  if(!linked)actions.append(taskButton('Change type',()=>openTaskClassify(row)));
  if(!linked&&!row.assigned_by&&(!taskView.native||!row.source_linked))actions.append(taskButton('Create recurring tasks',()=>openTaskRecurrence(row)));
  if(!taskView.native||(!linked&&!row.source_linked))actions.append(taskButton('Save template',()=>taskDialog('Save template',[taskField('Template name',{name:'name',required:true,maxLength:60})],async ({name})=>{await taskMutate('template_save',{task_id:row.id,name})})));
  const fields=document.createElement('div');fields.className='task-inline-fields';
  const priority=taskField('Priority',{name:'priority',value:row.task_priority||'normal',options:[['high','High'],['normal','Normal'],['low','Low']]});priority.querySelector('select').onchange=e=>taskChange('priority_set',{...taskEditData(row),priority:e.target.value});
  const plan=taskField('Planned date',{name:'planned_on',type:'date',value:row.planned_on||''});plan.querySelector('input').onchange=e=>taskChange('plan_set',{...taskEditData(row),planned_on:e.target.value||null});
  fields.append(priority,plan);box.append(fields);
 }
 if(!linked)actions.append(taskButton('Delete task',()=>openTaskDelete(row),'subtle-button task-danger'));
 box.append(actions);detail.append(box);
}
function renderTaskPaging(){
 let pager=$('tasks-pager');if(!pager){pager=document.createElement('div');pager.id='tasks-pager';$('tasks-list-pane').append(pager)}
 pager.replaceChildren();
 const data=taskFilter==='completed'?taskView.archive:taskFilter==='deleted'?taskView.deleted_history:taskView.native?taskView.active_page:null;if(!data||data.pages<=1)return;
 const move=delta=>{if(taskBusy)return;if(taskFilter==='completed')taskArchivePage=Math.max(1,data.page+delta);else if(taskFilter==='deleted')taskDeletedPage=Math.max(1,data.page+delta);else taskActivePage=Math.max(1,data.page+delta);taskSelected=null;void loadTaskView()};
 const prev=taskButton('Previous page',()=>move(-1)),next=taskButton('Next page',()=>move(1));prev.disabled=data.page<=1;next.disabled=data.page>=data.pages;pager.append(prev,textNode('span','note',data.page+' / '+data.pages),next);if(taskView.native&&!taskView.server_filtered)pager.append(textNode('span','note',t('Filters apply to this page')))
}
function renderTaskProjects(projects){
 const favorites=new Set(taskView.favorite_projects||[]);
 for(const p of [...(taskView.project_categories||[])].sort((a,b)=>Number(favorites.has(b.id))-Number(favorites.has(a.id)))){
  const line=document.createElement('div');line.className='task-project-row';taskFilterButton(p.name,'project:'+p.id,line);
  const fav=taskButton(favorites.has(p.id)?'Unfavorite project':'Favorite project',()=>taskChange('favorite_project',{id:p.id,favorite:!favorites.has(p.id)}),'');iconButton(fav,'star',favorites.has(p.id)?'Unfavorite project':'Favorite project');fav.setAttribute('aria-pressed',String(favorites.has(p.id)));line.append(fav);projects.append(line)
 }
}
function renderTaskSavedControls(filters){
 const templates=taskView.task_templates||[];
 if(templates.length)filters.append(textNode('h3','task-section-title',t('Templates')));
 for(const template of templates){const row=document.createElement('div');row.className='task-project-row';row.append(taskButton(template.name,async()=>{await openTaskCreate();if(!$('tasks-create-dialog').open)return;$('tasks-title').value=template.title;$('tasks-category').value=template.category;$('tasks-kind').value=template.task_type;$('tasks-kind').onchange()},''));const remove=taskButton('Remove template',()=>taskDialog('Remove template',[],async()=>{await taskMutate('template_remove',{id:template.id})},{note:template.name,label:'Remove template'}),'');iconButton(remove,'trash','Remove template');row.firstElementChild.dataset.taskBrowseNav='true';row.append(remove);filters.append(row)}
 const saved=taskView.saved_filters||[];
 if(saved.length)filters.append(textNode('h3','task-section-title',t('Saved filters')));
 for(const f of saved){const row=document.createElement('div');row.className='task-project-row';
 row.append(taskButton(f.name,()=>{taskFilter=f.mode;taskSelected=null;taskKindFilter=f.kind;taskSort=f.sort;taskCompact=f.compact;$('tasks-search').value=f.query;refreshTaskQuery()},''));
 row.firstElementChild.dataset.taskBrowseNav='true';const del=taskButton('Remove filter',()=>taskDialog('Remove filter',[],async()=>{await taskMutate('filter_remove',{id:f.id})},{note:f.name,label:'Remove filter'}),'');iconButton(del,'trash','Remove filter');row.append(del);filters.append(row)}
 const rules=taskView.recurrence_rules||[];
 if(rules.length)filters.append(textNode('h3','task-section-title',t('Recurring tasks')));
 for(const rule of rules){const line=document.createElement('div');line.className='task-rule-row';line.append(textNode('strong','',rule.title||t('Recurring tasks')),textNode('span','note',t(({active:'Active',paused:'On hold',stopped:'Completed tasks',complete:'Completed tasks'})[rule.state]||rule.state)));
 const controls=document.createElement('div');controls.className='task-rule-controls';
 if(rule.state==='active')controls.append(taskButton('Hold task',()=>taskChange('recurrence_rule_state',{id:rule.id,state:'paused',...(taskView.native?{expected_revision:rule.revision}:{})})));
 if(rule.state==='paused'&&rule.accessible)controls.append(taskButton('Resume task',()=>taskChange('recurrence_rule_state',{id:rule.id,state:'active',...(taskView.native?{expected_revision:rule.revision}:{})})));
 if(['active','paused'].includes(rule.state))controls.append(taskButton('Stop recurrence',()=>taskDialog('Stop recurrence',[],async()=>{await taskMutate('recurrence_rule_state',{id:rule.id,state:'stopped',...(taskView.native?{expected_revision:rule.revision}:{})})},{label:'Stop recurrence',note:rule.title})));
 line.append(controls);filters.append(line)}
}
if($('task-manage-dialog')){
 for(const id of ['task-manage-close','task-manage-cancel'])$(id).onclick=()=>{if(!taskBusy)$('task-manage-dialog').close()};
 $('task-manage-dialog').addEventListener('cancel',e=>{if(taskBusy)e.preventDefault()});
 $('task-manage-form').onsubmit=async e=>{e.preventDefault();if(taskBusy||!taskManagementSubmit)return;const button=$('task-manage-submit');button.disabled=true;try{await taskManagementSubmit(taskFormData());$('task-manage-dialog').close()}catch(err){taskDialogError(err)}finally{button.disabled=false}};
}
let taskCalendarMonth='',taskCalendarDate='';
function applyTaskListPreferences(rows){
 if(taskKindFilter!=='all')rows=rows.filter(x=>x.task_type===taskKindFilter);
 if(taskFilter==='calendar'&&taskCalendarDate)rows=rows.filter(x=>(x.planned_on||String(x.due).slice(0,10))===taskCalendarDate);
 const rank={overdue:0,soon:1,active:2,hold:3,done:4,late_done:4},priority={high:0,normal:1,low:2};
 return rows.sort((a,b)=>taskSort==='title'?String(a.title).localeCompare(String(b.title),uiLanguage()):taskSort==='priority'?((priority[a.task_priority]??1)-(priority[b.task_priority]??1))||String(a.due).localeCompare(String(b.due)):taskSort==='urgency'?((rank[a.display_status]??5)-(rank[b.display_status]??5))||String(a.due).localeCompare(String(b.due)):String(a.due).localeCompare(String(b.due)));
}
function renderTaskListTools(){
 let tools=$('tasks-list-tools');if(!tools){tools=document.createElement('div');tools.id='tasks-list-tools';$('tasks-search').after(tools)}
 tools.replaceChildren();
 const kind=taskField('Task type',{name:'task-kind-filter',value:taskKindFilter,options:[['all','All task types'],['action','Action task'],['followup','Follow-up task']]});
 kind.querySelector('select').onchange=e=>{taskKindFilter=e.target.value;taskSelected=null;refreshTaskQuery()};
 const options=[['due','Due date'],['urgency','Urgency'],['priority','Priority'],['title','Title']];
 if(taskOrderAvailable())options.push(['custom',taskOrderText('Custom','사용자 지정','Tùy chỉnh')]);
 const sort=taskField('Sort by',{name:'task-sort',value:taskSort,options});
 sort.querySelector('select').onchange=e=>chooseTaskSort(e.target.value);
 const compact=taskField('Compact',{name:'task-compact',type:'checkbox',value:taskCompact});compact.querySelector('input').onchange=e=>{taskCompact=e.target.checked;renderTaskView()};
 tools.append(kind,sort,compact);
 const labels=({ko:{list:'목록',board:'보드'},vi:{list:'Danh sách',board:'Bảng'},en:{list:'List',board:'Board'}})[uiLanguage()]??{list:'List',board:'Board'};
 const views=document.createElement('div');views.className='task-view-switch';views.setAttribute('role','group');views.setAttribute('aria-label',uiLanguage()==='ko'?'보기 방식':uiLanguage()==='vi'?'Kiểu xem':'Task view');
 for(const key of ['list','board']){
  const b=textNode('button','subtle-button',labels[key]);b.type='button';
  b.setAttribute('aria-pressed',String((taskFilter==='calendar'?'list':taskPresentation)===key));
  b.disabled=taskFilter==='calendar';
  b.onclick=async()=>{
   if(key===taskPresentation)return;
   taskPresentation=key;
   if(taskSort==='custom')await loadTaskView();else renderTaskView();
   $('tasks-list-tools').querySelector('.task-view-switch button[aria-pressed=true]')?.focus({preventScroll:true})
  };
  views.append(b)
 }
 tools.append(views);
 if(taskSort==='custom'){
  const hint=taskView.active_page?.custom_order===null
   ?taskOrderText('Custom ordering supports up to 800 active tasks.','사용자 지정 순서는 진행 중인 업무 800개까지 지원합니다.','Thứ tự tùy chỉnh hỗ trợ tối đa 800 công việc đang mở.')
   :taskKindFilter!=='all'||$('tasks-search').value.trim()
    ?taskOrderText('Clear filters to reorder.','순서를 바꾸려면 필터를 지우세요.','Xóa bộ lọc để sắp xếp lại.')
    :taskOrderText('Drag or use Alt + ↑/↓. List and board orders are saved separately in this browser.','드래그 또는 Alt + ↑/↓로 이동하세요. 목록과 보드 순서는 이 브라우저에 따로 저장됩니다.','Kéo hoặc dùng Alt + ↑/↓. Thứ tự danh sách và bảng được lưu riêng trong trình duyệt này.');
  tools.append(textNode('span','note',hint))
 }else if(['all','today','upcoming','calendar'].includes(taskFilter))tools.append(taskButton('Save filter',()=>taskDialog('Save filter',[taskField('Filter name',{name:'name',required:true,maxLength:60})],async ({name})=>{await taskMutate('filter_save',{name,mode:taskFilter,kind:taskKindFilter,sort:taskSort,compact:taskCompact,query:$('tasks-search').value.trim().slice(0,100)})})));
}
function renderTaskCalendar(rows){
 let calendar=$('tasks-calendar');if(!calendar){calendar=document.createElement('section');calendar.id='tasks-calendar';$('tasks-list-tools').after(calendar)}calendar.replaceChildren();calendar.classList.toggle('hidden',taskFilter!=='calendar');if(taskFilter!=='calendar')return;
 if(!taskCalendarMonth)taskCalendarMonth=String(taskView.now).slice(0,7);
 const [year,month]=taskCalendarMonth.split('-').map(Number),first=new Date(Date.UTC(year,month-1,1)),days=new Date(Date.UTC(year,month,0)).getUTCDate();
 const header=document.createElement('div');header.className='task-calendar-head';
 const step=delta=>{const d=new Date(Date.UTC(year,month-1+delta,1));taskCalendarMonth=d.toISOString().slice(0,7);taskCalendarDate='';refreshTaskQuery()};
 const previous=taskButton('Previous page',()=>step(-1),'');iconButton(previous,'back','Previous page');
 const next=taskButton('Next page',()=>step(1),'');iconButton(next,'back','Next page');next.classList.add('task-next-icon');
 header.append(previous,textNode('strong','',new Intl.DateTimeFormat(uiLanguage(),{year:'numeric',month:'long',timeZone:'UTC'}).format(first)),next);
 const grid=document.createElement('div');grid.className='task-calendar-grid';
 const weekStart=(first.getUTCDay()+6)%7;for(let i=0;i<7;i++)grid.append(textNode('span','note',new Intl.DateTimeFormat(uiLanguage(),{weekday:'short',timeZone:'UTC'}).format(new Date(Date.UTC(2026,0,5+i)))));
 for(let i=0;i<weekStart;i++)grid.append(document.createElement('span'));
 // Counts refer to all matching active tasks, not the selected day.
 const counts=taskView.server_filtered?{...taskView.calendar_counts}:{};const search=$('tasks-search').value.trim().toLocaleLowerCase();
 if(!taskView.server_filtered)for(const row of taskView.tasks||[]){if(row.user!==taskView.me.id||(taskKindFilter!=='all'&&row.task_type!==taskKindFilter)||(search&&![row.title,row.category_name,row.user_name].join(' ').toLocaleLowerCase().includes(search)))continue;const day=row.planned_on||String(row.due).slice(0,10);counts[day]=(counts[day]||0)+1}
 for(let day=1;day<=days;day++){const key=taskCalendarMonth+'-'+String(day).padStart(2,'0');const b=taskButton(String(day),()=>{taskCalendarDate=taskCalendarDate===key?'':key;taskSelected=null;refreshTaskQuery()},'');b.setAttribute('aria-pressed',String(taskCalendarDate===key));b.setAttribute('aria-label',key+' ('+(counts[key]||0)+')');if(counts[key])b.append(textNode('small','task-day-count',String(counts[key])));grid.append(b)}
 calendar.append(header,grid);if(taskCalendarDate)calendar.append(taskButton('Clear date',()=>{taskCalendarDate='';refreshTaskQuery()}));
}
function openTaskRecurrence(row){
 const fields=[taskField('Recurrence mode',{name:'mode',value:'batch',options:taskView.native&&row.visibility!=='private'?[['batch','Create recurring tasks']]:[['batch','Create recurring tasks'],['rule','Recurring rule']]}),taskField('First deadline',{name:'first_due',type:'datetime-local',required:true}),taskField('Frequency',{name:'frequency',value:'weekly',options:[['daily','Daily'],['weekly','Weekly'],['monthly','Monthly']]}),taskField('Occurrences',{name:'count',type:'number',value:'3',min:2,max:12,required:true}),taskField('Last deadline',{name:'last_due',type:'datetime-local'})];
 const preview=document.createElement('div');preview.id='task-recurrence-preview';preview.setAttribute('aria-live','polite');
 let confirmed=null,request=crypto.randomUUID();
 const previewData=values=>({source_id:row.id,expected_revision:row.revision,first_due:values.first_due,frequency:values.frequency,...(values.mode==='rule'?{last_due:values.last_due}:{count:Number(values.count)}),mode:values.mode});
 const phone=document.documentElement.dataset.diceMobile==='true';
 let previewSequence=0;
 const previewButton=taskButton('Preview dates',async()=>{
  if(taskBusy||!$('task-manage-form').reportValidity())return;
  const sequence=++previewSequence,payload=previewData(taskFormData());previewButton.disabled=true;if(phone)confirmed=null;
  try{const data=await api('/api/tasks/recurrence-preview','POST',payload);
   if(phone&&(sequence!==previewSequence||!preview.isConnected||!$('task-manage-dialog').open||JSON.stringify(payload)!==JSON.stringify(previewData(taskFormData()))))return;
   confirmed={payload,dates:data.preview_dates};preview.replaceChildren(...data.preview_dates.map(x=>textNode('div','note',x.replace('T',' '))));$('task-manage-error').textContent=''
  }catch(e){if(!phone||sequence===previewSequence&&preview.isConnected&&$('task-manage-dialog').open){confirmed=null;taskDialogError(e)}}finally{previewButton.disabled=false}
 });
 taskDialog('Recurring tasks',[...fields,previewButton,preview],async values=>{
  const payload=previewData(values);if(!confirmed||JSON.stringify(payload)!==JSON.stringify(confirmed.payload))throw Error('Review dates before creating');
  const {mode,...data}=payload;
  if(mode==='rule')await taskMutate('recurrence_rule_save',{...data,rule_id:request,preview_dates:confirmed.dates});
  else await taskMutate('recurrence_create',{...data,series_request_id:request,preview_dates:confirmed.dates});
 });
 const mode=$('task-manage-form').elements.namedItem('mode'),count=$('task-manage-form').elements.namedItem('count'),last=$('task-manage-form').elements.namedItem('last_due');
 const toggle=()=>{const rule=mode.value==='rule';count.required=!rule;count.closest('label').classList.toggle('hidden',rule);last.required=rule;last.closest('label').classList.toggle('hidden',!rule);confirmed=null;preview.replaceChildren()};
 mode.onchange=toggle;toggle();
 for(const f of $('task-manage-fields').querySelectorAll('input,select'))f.addEventListener('input',()=>{previewSequence++;confirmed=null;preview.replaceChildren()});
}
