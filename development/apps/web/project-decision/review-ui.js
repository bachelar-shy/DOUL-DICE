// Host supplies authenticated API and optional native Task draft opener.
// No model scores from the browser, no automatic source/Task/Calendar writes.
const copy={
 en:{title:'Project review',select:'Select projects',save:'Save review',unassigned:'Unassigned',defer:'Defer',risk:'Risk review',partial:'Review signals only, not a complete risk register.',source:'Source',model:'Model',draft:'Open native Task draft',error:'Unavailable or changed. Refresh and review.',no:'No signals',confirm:'Confirm selected project for draft review',rank:'Evidence rank, not a calibrated probability',manual:'Manual choice'},
 ko:{title:'프로젝트 검토',select:'프로젝트 선택',save:'검토 저장',unassigned:'미지정',defer:'보류',risk:'위험 검토',partial:'검토 후보이며 전체 위험 원장은 아닙니다.',source:'원본',model:'모델',draft:'기존 업무 초안 열기',error:'접근할 수 없거나 변경되었습니다. 다시 확인하세요.',no:'검토 신호 없음',confirm:'업무 초안 검토 프로젝트 확인',rank:'근거 순위이며 보정된 확률이 아닙니다.',manual:'직접 선택'},
 vi:{title:'Xem xét dự án',select:'Chọn dự án',save:'Lưu xem xét',unassigned:'Chưa gán',defer:'Hoãn',risk:'Xem xét rủi ro',partial:'Chỉ là tín hiệu xem xét, không phải sổ rủi ro đầy đủ.',source:'Nguồn',model:'Mô hình',draft:'Mở bản nháp công việc',error:'Không thể truy cập hoặc đã thay đổi. Xem xét lại.',no:'Không có tín hiệu',confirm:'Xác nhận dự án cho bản nháp',rank:'Điểm bằng chứng, không phải xác suất đã hiệu chỉnh.',manual:'Chọn thủ công'}
};
const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const button=(text,action)=>{const b=node('button',text);b.type='button';b.onclick=action;return b};
export function mountProjectDecisionReview(root,{api,decisionId,advisoryId=null,locale='en',projectNames={},projectChoices=[],onOpenTaskDraft,taskCategories=[],enableConfirmedTask=false,onTaskCreated=()=>{}}){
 if(typeof api!=='function')throw TypeError('Authenticated API required');
 const t=copy[locale]??copy.en;let disposed=false,generation=0;
 const taskCopy=locale==='ko'?{create:'검토 업무 등록',title:'업무 제목',category:'업무 분류',kind:'업무 유형',action:'실행',followup:'후속 확인',due:'기한(시간대 포함)',counterparty:'상대방',review:'기존 업무 후보를 확인했으며 새 업무 등록에 동의합니다.',confirm:'등록 확정',created:'업무 등록 완료',cancel:'취소'}:locale==='vi'?{create:'Tạo công việc đã xem xét',title:'Tiêu đề công việc',category:'Danh mục',kind:'Loại công việc',action:'Thực hiện',followup:'Theo dõi',due:'Hạn (kèm múi giờ)',counterparty:'Đối tác',review:'Đã xem xét công việc hiện có và đồng ý tạo công việc mới.',confirm:'Xác nhận tạo',created:'Đã tạo công việc',cancel:'Hủy'}:{create:'Create reviewed task',title:'Task title',category:'Task category',kind:'Task type',action:'Action',followup:'Follow-up',due:'Deadline (with time zone)',counterparty:'Counterparty',review:'I reviewed existing work candidates and confirm creation of a new task.',confirm:'Confirm task creation',created:'Task created',cancel:'Cancel'};
 function openTaskForm(risk,panel,err){
  const eligible=taskCategories.filter(c=>c.project_id===risk.project_id);if(!eligible.length){err.textContent=t.error;return}
  const d=node('dialog'),form=node('form'),heading=node('h3',taskCopy.create);form.append(heading);
  function field(label,input){const l=node('label');input.setAttribute('aria-label',label);l.append(node('span',label),input);form.append(l,node('br'));return input}
  function select(label,values){const x=node('select');for(const [id,name] of values){const o=node('option',name);o.value=id;x.append(o)}return field(label,x)}
  const title=field(taskCopy.title,node('input'));title.required=true;title.maxLength=300;
  const category=select(taskCopy.category,eligible.map(x=>[x.id,x.name])),kind=select(taskCopy.kind,[['action',taskCopy.action],['followup',taskCopy.followup]]);
  const due=field(taskCopy.due,node('input'));due.required=true;due.placeholder='2026-12-07T15:00:00+07:00';
  const counterparty=field(taskCopy.counterparty,node('input'));counterparty.maxLength=100;
  const acknowledge=node('input');acknowledge.type='checkbox';field(taskCopy.review,acknowledge);
  const error=node('p');error.setAttribute('role','alert');const cancel=button(taskCopy.cancel,()=>d.close()),save=node('button',taskCopy.confirm);save.type='submit';save.disabled=true;
  acknowledge.onchange=()=>{save.disabled=!acknowledge.checked};form.append(error,cancel,save);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  let operation=crypto.randomUUID(),submitted=false,payload=null;
  form.onsubmit=async e=>{e.preventDefault();if(!acknowledge.checked||save.disabled)return;
   if(!submitted){payload={title:title.value,category:category.value,task_type:kind.value,due:due.value,actor:counterparty.value,decisionRevision:risk.project_decision_revision,confirm:true,acknowledgeExisting:true};submitted=true;for(const x of [title,category,kind,due,counterparty,acknowledge])x.disabled=true}
   save.disabled=true;cancel.disabled=true;
   try{const result=await api('POST','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/confirmed-task',payload,{idempotencyKey:operation});d.close();panel.append(node('p',taskCopy.created));await onTaskCreated(result.created_task_id)}
   catch{error.textContent=t.error;save.disabled=false;cancel.disabled=false}
  };
 }
 function name(id){return projectNames[id]??projectChoices.find(x=>x.project_id===id)?.name??id}
 async function refresh(){
  const seq=++generation;root.replaceChildren(node('h2',t.title));
  try{
   const decision=await api('GET','/project-decisions/'+encodeURIComponent(decisionId));if(disposed||seq!==generation)return;
   root.append(node('p',t.source+': '+decision.source.module+' · '+decision.source.object_id+' · v'+decision.source.revision),node('p',decision.assessment),node('p',t.rank));
   const choices=node('fieldset');choices.append(node('legend',t.select));const chosen=new Map(),latest=decision.review_history.at(-1);
   const options=new Map(decision.candidates.map(c=>[c.project_id,c]));
   for(const p of projectChoices){if(p&&typeof p.project_id==='string'&&Number.isSafeInteger(p.project_revision)&&p.project_revision>0&&!options.has(p.project_id))options.set(p.project_id,{project_id:p.project_id,current_project_revision:p.project_revision,score:null,evidence:[]})}
   for(const c of options.values()){const label=node('label'),cb=node('input');cb.type='checkbox';cb.checked=!!latest?.selected_projects?.some(p=>p.project_id===c.project_id);const version=c.current_project_revision;if(cb.checked)chosen.set(c.project_id,version);cb.onchange=()=>{if(cb.checked)chosen.set(c.project_id,version);else chosen.delete(c.project_id)};label.append(cb,node('span',name(c.project_id)+' · '+(c.score==null?t.manual:c.score+' / 100')));choices.append(label);if(c.evidence?.length)choices.append(node('small',' · '+[...new Set(c.evidence.map(e=>e.kind))].join(', ')));choices.append(node('br'))}

   const err=node('p');err.setAttribute('role','alert');
   let busy=false;
   async function review(outcome){if(busy||outcome==='selected'&&!chosen.size)return;busy=true;for(const x of controls)x.disabled=true;try{await api('POST','/project-decisions/'+encodeURIComponent(decisionId)+'/review',{expected_revision:decision.revision,outcome,selected_projects:outcome==='selected'?[...chosen].map(([project_id,project_revision])=>({project_id,project_revision})):[]});await refresh()}catch{err.textContent=t.error;busy=false;for(const x of controls)x.disabled=false}}
   const controls=[button(t.save,()=>review('selected')),button(t.unassigned,()=>review('unassigned')),button(t.defer,()=>review('deferred'))];root.append(choices,...controls,err);
   if(advisoryId){
    try{
     const risk=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');if(disposed||seq!==generation)return;
     const panel=node('section');panel.append(node('h3',t.risk),node('p',t.partial),node('p',t.model+': '+risk.model_version+' · '+risk.as_of));
     for(const s of risk.signals)panel.append(node('p',s.kind+(s.due_at?' · '+s.due_at:'')+(s.task_id?' · '+s.task_id:'')));
     if(!risk.signals.length)panel.append(node('p',t.no));
     if(typeof onOpenTaskDraft==='function'&&risk.requires_review===true&&risk.may_mutate===false){
      const open=button(t.draft,async()=>{open.disabled=true;try{const latestRisk=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');if(disposed||seq!==generation)return;if(latestRisk.project_decision_revision!==risk.project_decision_revision||latestRisk.project_revision!==risk.project_revision||latestRisk.source_hash!==risk.source_hash||latestRisk.project_id!==risk.project_id)throw Error('Stale evidence');await onOpenTaskDraft({decisionId,decisionRevision:latestRisk.project_decision_revision,projectId:latestRisk.project_id,projectRevision:latestRisk.project_revision,source:latestRisk.source,advisoryId,confirmInNativeWorkflow:true})}catch{err.textContent=t.error}finally{open.disabled=false}});panel.append(open)
     }
     if(enableConfirmedTask&&risk.requires_review===true&&risk.may_mutate===false)panel.append(button(taskCopy.create,()=>openTaskForm(risk,panel,err)));
     root.append(panel)
    }catch{if(!disposed&&seq===generation)root.append(node('p',t.error))}
   }
  }catch{if(!disposed&&seq===generation)root.append(node('p',t.error))}
 }
 void refresh();return {refresh,dispose(){disposed=true;generation++;root.replaceChildren()}}
}
