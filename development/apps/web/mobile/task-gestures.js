// Touch and multiselect adapters. All mutations go through the existing
// PC task contract, revision checks, ownership, and audited API.
(()=>{
const M=window.DiceMobile,app=document.getElementById('app'),list=document.getElementById('tasks-list');
if(!M||!list)return;
const labels={en:{select:'Select tasks',selected:'selected',cancel:'Cancel selection',priority:'Change priority',confirm:'Apply priority to selected tasks?',choose:'Choose priority',apply:'Apply',result:'Updated',pending:'Not updated — refresh and review',settings:'Swipe settings',left:'Swipe left',right:'Swipe right',schedule:'Schedule',none:'None',save:'Save',unavailable:'This task cannot be changed with this action.',hint:'Swipe left to schedule. Swipe right or touch and hold to select tasks.'},ko:{select:'업무 선택',selected:'개 선택',cancel:'선택 취소',priority:'우선순위 변경',confirm:'선택한 업무의 우선순위를 변경할까요?',choose:'우선순위 선택',apply:'적용',result:'변경 완료',pending:'미반영 — 새로고침 후 확인하세요',settings:'스와이프 설정',left:'왼쪽 스와이프',right:'오른쪽 스와이프',schedule:'기한 설정',none:'없음',save:'저장',unavailable:'이 작업으로 변경할 수 없는 업무입니다.',hint:'왼쪽으로 밀어 기한을 설정하고, 오른쪽으로 밀거나 길게 눌러 업무를 선택하세요.'},vi:{select:'Chọn công việc',selected:'đã chọn',cancel:'Bỏ chọn',priority:'Đổi ưu tiên',confirm:'Đổi mức ưu tiên cho các công việc đã chọn?',choose:'Chọn ưu tiên',apply:'Áp dụng',result:'Đã cập nhật',pending:'Chưa cập nhật — tải lại và kiểm tra',settings:'Cài đặt vuốt',left:'Vuốt trái',right:'Vuốt phải',schedule:'Đặt hạn',none:'Không',save:'Lưu',unavailable:'Không thể thay đổi công việc bằng thao tác này.',hint:'Vuốt trái để đặt hạn. Vuốt phải hoặc nhấn giữ để chọn công việc.'}};
const l=k=>(labels[M.lang()]||labels.en)[k];
const selected=new Map();let selecting=false,busy=false,gesture=null,suppress=null,actorId='',scope='';
const bar=M.node('section','mobile-task-selection');bar.id='mobile-task-selection';bar.hidden=true;
const status=M.node('p','mobile-task-selection-status');status.id='mobile-task-selection-status';status.setAttribute('role','status');status.hidden=true;
list.before(bar,status);
function current(id){return taskRows().find(x=>x.id===id)}
function editable(row){return !!(row&&taskView&&row.user===taskView.me.id&&row.revision&&!row.deleted_at&&!row.project_archived&&!row.source_restricted&&!row.summary_only&&row.status!=='done'&&(row.requester_check||!['cancelled','declined'].includes(taskView.assignments?.[row.id]?.state)))}
function notifyUnavailable(){status.textContent=l('unavailable');status.hidden=false}
function prefKey(){return 'dice.mobile.task.swipe.v1.'+M.actor()}
function preferences(){let p={};try{p=JSON.parse(localStorage.getItem(prefKey())||'{}')||{}}catch{}const allowed=['schedule','select','none'];return {left:allowed.includes(p.left)?p.left:'schedule',right:allowed.includes(p.right)?p.right:'select'}}
function clearSelection(){selected.clear();selecting=false;paint()}
function paint(){
 const who=M.actor(),nextScope=typeof taskFilter==='string'?taskFilter:'';
 if(actorId!==who||scope!==nextScope){selected.clear();selecting=false;actorId=who;scope=nextScope}
 for(const b of list.querySelectorAll('.task-row')){
  const id=b.dataset.taskId,row=current(id);if(selecting){b.dataset.mobileSelectable=String(editable(row));b.dataset.mobileSelected=String(selected.has(id));b.setAttribute('aria-pressed',String(selected.has(id)))}else{delete b.dataset.mobileSelectable;delete b.dataset.mobileSelected;b.setAttribute('aria-pressed',String(taskSelected===id))}
 }
 bar.hidden=!selecting;
 if(!selecting){bar.replaceChildren();return}
 const count=M.node('strong','',String(selected.size)+' '+l('selected'));
 const priority=M.button(l('priority'),openPriority,'subtle-button');priority.disabled=busy||taskBusy||!selected.size;
 const cancel=M.button(l('cancel'),clearSelection,'subtle-button');cancel.disabled=busy||taskBusy;
 bar.replaceChildren(count,priority,cancel);
}
function toggle(id){
 if(busy||taskBusy)return;const row=current(id);
 if(!editable(row)){notifyUnavailable();return}
 status.hidden=true;selecting=true;
 if(selected.has(id))selected.delete(id);else selected.set(id,row.revision);
 paint()
}
function schedule(id){
 if(busy||taskBusy)return;const row=current(id);
 if(!editable(row)||row.task_type!=='followup'&&taskView.assignments?.[id]){notifyUnavailable();return}
 if(row.task_type==='followup')openTaskLifecycle(row,'recheck');else openTaskLifecycle(row,'extend')
}
function clearGesture(){if(gesture?.timer)clearTimeout(gesture.timer);gesture=null}
function suppressClick(id){suppress={id,until:performance.now()+900}}
function handleAction(id,action){if(action==='select')toggle(id);else if(action==='schedule')schedule(id)}
list.addEventListener('pointerdown',e=>{
 if(e.pointerType!=='touch'||e.button!==0||busy||taskBusy)return;
 const el=e.target.closest('.task-row[data-task-id]');if(!el)return;clearGesture();
 const g={id:el.dataset.taskId,el,x:e.clientX,y:e.clientY,pointer:e.pointerId,horizontal:false,fired:false,timer:null};
 g.timer=setTimeout(()=>{if(gesture!==g||!el.isConnected)return;g.fired=true;suppressClick(g.id);toggle(g.id)},550);gesture=g;
});
list.addEventListener('pointermove',e=>{
 const g=gesture;if(!g||g.pointer!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(Math.abs(dy)>24&&Math.abs(dy)>Math.abs(dx)){clearGesture();return}
 if(Math.abs(dx)>16){clearTimeout(g.timer);g.timer=null;g.horizontal=true}
});
list.addEventListener('pointerup',e=>{
 const g=gesture;if(!g||g.pointer!==e.pointerId)return;const dx=e.clientX-g.x,dy=e.clientY-g.y;clearGesture();
 if(g.fired){suppressClick(g.id);return}
 if(g.horizontal){suppressClick(g.id);if(Math.abs(dx)>=64&&Math.abs(dy)<40)handleAction(g.id,preferences()[dx<0?'left':'right']);e.preventDefault()}
});
list.addEventListener('pointercancel',clearGesture);
list.addEventListener('contextmenu',e=>{const el=e.target.closest('.task-row[data-task-id]');if(!el)return;e.preventDefault();if(gesture?.fired||suppress?.id===el.dataset.taskId&&performance.now()<suppress.until)return;clearGesture();suppressClick(el.dataset.taskId);toggle(el.dataset.taskId)});
document.addEventListener('click',e=>{
 const b=e.target.closest('#tasks-list .task-row[data-task-id]');if(!b)return;
 if(suppress?.id===b.dataset.taskId&&performance.now()<suppress.until){e.preventDefault();e.stopImmediatePropagation();suppress=null;return}
 if(selecting){e.preventDefault();e.stopImmediatePropagation();toggle(b.dataset.taskId)}
},true);
function openPriority(){
 if(!selecting||!selected.size||busy||taskBusy)return;
 const snapshot=[...selected];
 M.sheet(l('priority'),(body,d)=>{
  const p=M.node('p','',l('confirm')+' ('+snapshot.length+')');
  const label=M.node('label','',l('choose'));const choices=document.createElement('select');choices.setAttribute('aria-label',l('choose'));
  for(const [v,name] of [['high','High'],['normal','Normal'],['low','Low']])choices.append(new Option(t(name),v));choices.value='normal';
  const apply=M.button(l('apply'),async()=>{
   if(busy||taskBusy)return;d.close();busy=true;paint();let done=0;let pending=snapshot.length;
   try{
    for(const [id,revision] of snapshot){const row=current(id);if(!editable(row)||row.revision!==revision)break;
     try{await taskMutate('priority_set',{id,expected_revision:revision,priority:choices.value});done++;pending--;selected.delete(id)}catch{break}}
   }finally{busy=false;clearSelection();status.textContent=l('result')+': '+done+' / '+snapshot.length+(pending?' · '+l('pending')+': '+pending:'');status.hidden=false}
  },'primary');body.append(p,label,choices,M.button(M.L('cancel'),()=>d.close()),apply)
 })
}
const settings=M.button(l('settings'),()=>{
 const draft=preferences();
 // Keep one modal at a time; save only explicit preference changes.
 const browse=document.getElementById('mobile-task-browse');if(browse?.open)browse.close();
 M.sheet(l('settings'),(body,d)=>{
  const controls={};
  for(const side of ['left','right']){const wrap=M.node('label','mobile-task-swipe-field',l(side));const select=document.createElement('select');select.setAttribute('aria-label',l(side));
   for(const key of ['schedule','select','none'])select.append(new Option(l(key),key));select.value=draft[side];wrap.append(select);body.append(wrap);controls[side]=select}
  body.append(M.button(M.L('cancel'),()=>d.close()),M.button(l('save'),()=>{if(M.actor())localStorage.setItem(prefKey(),JSON.stringify({left:controls.left.value,right:controls.right.value}));d.close()},'primary'))
 })
},'subtle-button');settings.id='mobile-task-swipe-settings';
const browse=document.getElementById('mobile-task-browse');browse?.querySelector('.mob-sheet-head')?.after(settings);
const enter=M.button(l('select'),()=>{if(!busy&&!taskBusy){selecting=true;paint()}},'subtle-button');enter.id='mobile-task-select-mode';settings.after(enter);
enter.addEventListener('click',()=>{if(browse?.open)browse.close()});
const originalRender=renderTaskView;renderTaskView=function(){originalRender();paint()};
document.addEventListener('dice-navigation-change',()=>{clearGesture();if(app.dataset.nav!=='tasks'){if(!busy)clearSelection();status.hidden=true}else{settings.textContent=l('settings');enter.textContent=l('select');paint()}});
window.DiceMobileTaskGestures={back(){if(!selecting)return false;if(!busy)clearSelection();return true}};
paint();
})();
