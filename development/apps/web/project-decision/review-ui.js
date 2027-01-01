// Host supplies authenticated API and optional native Task draft opener.
// No model scores from the browser, no automatic source/Task/Calendar writes.
const copy={
 en:{title:'Project review',select:'Select projects',save:'Save review',unassigned:'Unassigned',defer:'Defer',risk:'Risk review',partial:'Review signals only, not a complete risk register.',source:'Source',model:'Model',draft:'Open native Task draft',error:'Unavailable or changed. Refresh and review.',no:'No signals',confirm:'Confirm selected project for draft review',rank:'Evidence rank, not a calibrated probability',manual:'Manual choice'},
 ko:{title:'프로젝트 검토',select:'프로젝트 선택',save:'검토 저장',unassigned:'미지정',defer:'보류',risk:'위험 검토',partial:'검토 후보이며 전체 위험 원장은 아닙니다.',source:'원본',model:'모델',draft:'기존 업무 초안 열기',error:'접근할 수 없거나 변경되었습니다. 다시 확인하세요.',no:'검토 신호 없음',confirm:'업무 초안 검토 프로젝트 확인',rank:'근거 순위이며 보정된 확률이 아닙니다.',manual:'직접 선택'},
 vi:{title:'Xem xét dự án',select:'Chọn dự án',save:'Lưu xem xét',unassigned:'Chưa gán',defer:'Hoãn',risk:'Xem xét rủi ro',partial:'Chỉ là tín hiệu xem xét, không phải sổ rủi ro đầy đủ.',source:'Nguồn',model:'Mô hình',draft:'Mở bản nháp công việc',error:'Không thể truy cập hoặc đã thay đổi. Xem xét lại.',no:'Không có tín hiệu',confirm:'Xác nhận dự án cho bản nháp',rank:'Điểm bằng chứng, không phải xác suất đã hiệu chỉnh.',manual:'Chọn thủ công'}
};
const reviewCopy={"en":{"heading":"Work judgment evidence","notice":"Advisory states only. Confirm each obligation, counterparty and deadline against the source. No automatic changes.","criteria":["New work","Own action","Follow-up","Multiple obligations","Existing task change","Explicit urgency","Missing information","Information only"],"states":{"likely":"Likely","unlikely":"Unlikely","uncertain":"Uncertain","unavailable":"Unavailable"},"suggestions":{"new_action_review":"Review own action","new_followup_review":"Review follow-up","multiple_obligations_review":"Review each possible obligation separately; count not confirmed","clarify_responsibility":"Clarify responsibility","existing_task_change_review":"Confirm existing task identity before changing it","schedule_or_risk_review":"Review schedule or risk","clarify_evidence":"Clarify uncertain or missing evidence"}},"ko":{"heading":"\uc5c5\ubb34 \ud310\ub2e8 \uadfc\uac70","notice":"\uac80\ud1a0 \ud6c4\ubcf4\uc785\ub2c8\ub2e4. \uc6d0\ubcf8\uc5d0\uc11c \uc5c5\ubb34\ubcc4 \ucc45\uc784\uc790\u00b7\uc0c1\ub300\ubc29\u00b7\uae30\ud55c\uc744 \ud655\uc778\ud558\uc138\uc694. \uc790\ub3d9 \ubcc0\uacbd\ud558\uc9c0 \uc54a\uc2b5\ub2c8\ub2e4.","criteria":["\uc2e0\uaddc \uc5c5\ubb34","\ubcf8\uc778 \uc2e4\ud589","\ud6c4\uc18d \ud655\uc778","\ubcf5\ud569 \uc5c5\ubb34","\uae30\uc874 \uc5c5\ubb34 \ubcc0\uacbd","\uba85\uc2dc\uc801 \uae34\uae09\uc131","\uc815\ubcf4 \ubd80\uc871","\uc815\ubcf4 \uc804\ub2ec\ub9cc"],"states":{"likely":"\uac00\ub2a5\uc131 \ub192\uc74c","unlikely":"\uac00\ub2a5\uc131 \ub0ae\uc74c","uncertain":"\ubd88\ud655\uc2e4","unavailable":"\ud310\ub2e8 \ubd88\uac00"},"suggestions":{"new_action_review":"\ubcf8\uc778 \uc2e4\ud589 \uac80\ud1a0","new_followup_review":"\ud6c4\uc18d \ud655\uc778 \uac80\ud1a0","multiple_obligations_review":"\uc5c5\ubb34 \ud6c4\ubcf4\ub97c \uac01\uac01 \ud655\uc778\ud558\uc138\uc694. \uc815\ud655\ud55c \uac1c\uc218\ub294 \ubbf8\ud655\uc815\uc785\ub2c8\ub2e4.","clarify_responsibility":"\ucc45\uc784\uc790 \ud655\uc778","existing_task_change_review":"\uae30\uc874 \uc5c5\ubb34 \uc2dd\ubcc4 \ud6c4 \ubcc0\uacbd \uac80\ud1a0","schedule_or_risk_review":"\uc77c\uc815\u00b7\uc704\ud5d8 \uac80\ud1a0","clarify_evidence":"\ubd88\ud655\uc2e4\ud558\uac70\ub098 \ubd80\uc871\ud55c \uadfc\uac70 \ud655\uc778"}},"vi":{"heading":"B\u1eb1ng ch\u1ee9ng \u0111\u00e1nh gi\u00e1 c\u00f4ng vi\u1ec7c","notice":"Ch\u1ec9 l\u00e0 \u0111\u1ec1 xu\u1ea5t xem x\u00e9t. X\u00e1c nh\u1eadn t\u1eebng ngh\u0129a v\u1ee5, ng\u01b0\u1eddi ph\u1ee5 tr\u00e1ch v\u00e0 h\u1ea1n t\u1eeb ngu\u1ed3n. Kh\u00f4ng t\u1ef1 \u0111\u1ed9ng thay \u0111\u1ed5i.","criteria":["C\u00f4ng vi\u1ec7c m\u1edbi","T\u1ef1 th\u1ef1c hi\u1ec7n","Theo d\u00f5i","Nhi\u1ec1u ngh\u0129a v\u1ee5","Thay \u0111\u1ed5i c\u00f4ng vi\u1ec7c hi\u1ec7n c\u00f3","Kh\u1ea9n c\u1ea5p r\u00f5 r\u00e0ng","Thi\u1ebfu th\u00f4ng tin","Ch\u1ec9 th\u00f4ng tin"],"states":{"likely":"C\u00f3 kh\u1ea3 n\u0103ng","unlikely":"\u00cdt kh\u1ea3 n\u0103ng","uncertain":"Ch\u01b0a ch\u1eafc ch\u1eafn","unavailable":"Kh\u00f4ng x\u00e1c \u0111\u1ecbnh"},"suggestions":{"new_action_review":"Xem x\u00e9t vi\u1ec7c t\u1ef1 th\u1ef1c hi\u1ec7n","new_followup_review":"Xem x\u00e9t theo d\u00f5i","multiple_obligations_review":"X\u00e1c nh\u1eadn ri\u00eang t\u1eebng ngh\u0129a v\u1ee5; ch\u01b0a x\u00e1c \u0111\u1ecbnh s\u1ed1 l\u01b0\u1ee3ng","clarify_responsibility":"L\u00e0m r\u00f5 tr\u00e1ch nhi\u1ec7m","existing_task_change_review":"X\u00e1c nh\u1eadn c\u00f4ng vi\u1ec7c hi\u1ec7n c\u00f3 tr\u01b0\u1edbc khi thay \u0111\u1ed5i","schedule_or_risk_review":"Xem x\u00e9t l\u1ecbch ho\u1eb7c r\u1ee7i ro","clarify_evidence":"L\u00e0m r\u00f5 b\u1eb1ng ch\u1ee9ng ch\u01b0a ch\u1eafc ch\u1eafn ho\u1eb7c c\u00f2n thi\u1ebfu"}}};
const judgmentIds=['new_work','own_action','followup','multiple_obligations','existing_task_change','explicit_urgency','missing_information','information_only'];
const node=(tag,text)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;return n};
const button=(text,action)=>{const b=node('button',text);b.type='button';b.onclick=action;return b};
export function mountProjectDecisionReview(root,{api,decisionId,advisoryId=null,locale='en',projectNames={},projectChoices=[],onOpenTaskDraft,taskCategories=[],enableConfirmedTask=false,onTaskCreated=()=>{},enableExecutionContext=false,loadExecutionContextRefs=null}){
 if(typeof api!=='function')throw TypeError('Authenticated API required');
 if(typeof enableExecutionContext!=='boolean'||enableExecutionContext&&typeof loadExecutionContextRefs!=='function')throw TypeError('Explicit internal execution context capability and metadata loader required');
 root.classList.add('dice-project-decision-module');
 const t=copy[locale]??copy.en,w=reviewCopy[locale]??reviewCopy.en;let disposed=false,generation=0;
 const cx=locale==='ko'?{title:'프로젝트 실행 메타데이터',notice:'내부 검토 전용입니다. 원본 내용, 외부 평가, 내보내기 또는 변경은 제공하지 않습니다.',empty:'현재 계획 항목, 이슈 또는 최신 개정이 없습니다.',denied:'접근할 수 없거나 사용할 수 없습니다.'}:locale==='vi'?{title:'Siêu dữ liệu thực hiện dự án',notice:'Chỉ dùng để xem xét nội bộ. Không hiển thị nội dung nguồn, đánh giá bên ngoài, xuất dữ liệu hoặc thay đổi.',empty:'Không có hạng mục kế hoạch, vấn đề hoặc phiên bản mới nhất.',denied:'Không thể truy cập hoặc không khả dụng.'}:{title:'Project execution metadata',notice:'Internal review only. Source text, external assessment, export and mutation are unavailable.',empty:'No current plan nodes, issues or latest revisions.',denied:'Unavailable or access denied.'};
 function renderWorkEvidence(panel,risk){
  const review=risk.work_review;if(!review)return;
  const section=node('section');section.className='dp-evidence';section.setAttribute('aria-label',w.heading);
  section.append(node('h3',w.heading),node('p',w.notice));
  const dl=node('dl');
  judgmentIds.forEach((id,i)=>{dl.append(node('dt',w.criteria[i]),node('dd',w.states[review.answers?.[id]?.state]??w.states.unavailable))});
  section.append(dl);
  for(const item of review.suggestions??[]){const label=w.suggestions[item.kind];if(label)section.append(node('p',label))}
  panel.append(section)
 }
 const sameEvidence=(a,b)=>a.project_decision_revision===b.project_decision_revision&&a.project_revision===b.project_revision&&a.source_hash===b.source_hash&&a.project_id===b.project_id;
 async function freshRisk(risk){const latest=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');if(!sameEvidence(latest,risk)||latest.requires_review!==true||latest.may_mutate!==false)throw Error('Stale evidence');return latest}
 const taskCopy=locale==='ko'?{create:'검토 업무 등록',title:'업무 제목',category:'업무 분류',kind:'업무 유형',action:'실행',followup:'후속 확인',due:'기한(시간대 포함)',counterparty:'상대방',review:'기존 업무 후보를 확인했으며 새 업무 등록에 동의합니다.',confirm:'등록 확정',created:'업무 등록 완료',cancel:'취소'}:locale==='vi'?{create:'Tạo công việc đã xem xét',title:'Tiêu đề công việc',category:'Danh mục',kind:'Loại công việc',action:'Thực hiện',followup:'Theo dõi',due:'Hạn (kèm múi giờ)',counterparty:'Đối tác',review:'Đã xem xét công việc hiện có và đồng ý tạo công việc mới.',confirm:'Xác nhận tạo',created:'Đã tạo công việc',cancel:'Hủy'}:{create:'Create reviewed task',title:'Task title',category:'Task category',kind:'Task type',action:'Action',followup:'Follow-up',due:'Deadline (with time zone)',counterparty:'Counterparty',review:'I reviewed existing work candidates and confirm creation of a new task.',confirm:'Confirm task creation',created:'Task created',cancel:'Cancel'};
 function openTaskForm(risk,panel,err,obligation=null){
  const eligible=taskCategories.filter(c=>c.project_id===risk.project_id);if(!eligible.length){err.textContent=t.error;return}
  const d=node('dialog'),form=node('form'),heading=node('h3',taskCopy.create);form.append(heading);
  function field(label,input){const l=node('label');input.setAttribute('aria-label',label);l.append(node('span',label),input);form.append(l,node('br'));return input}
  function select(label,values){const x=node('select');for(const [id,name] of values){const o=node('option',name);o.value=id;x.append(o)}return field(label,x)}
  if(obligation)form.append(node('p',obligation.excerpt));
  const title=field(taskCopy.title,node('input'));title.required=true;title.maxLength=300;
  const category=select(taskCopy.category,eligible.map(x=>[x.id,x.name])),kind=select(taskCopy.kind,[['action',taskCopy.action],['followup',taskCopy.followup]]);
  if(obligation){kind.value=obligation.disposition;kind.disabled=true}
  const due=field(taskCopy.due,node('input'));due.required=true;due.placeholder='2026-12-07T15:00:00+07:00';
  const counterparty=field(taskCopy.counterparty,node('input'));counterparty.maxLength=100;
  const acknowledge=node('input');acknowledge.type='checkbox';field(taskCopy.review,acknowledge);
  const error=node('p');error.setAttribute('role','alert');const cancel=button(taskCopy.cancel,()=>d.close()),save=node('button',taskCopy.confirm);save.type='submit';save.disabled=true;
  acknowledge.onchange=()=>{save.disabled=!acknowledge.checked};form.append(error,cancel,save);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  let operation=crypto.randomUUID(),submitted=false,payload=null;
  form.onsubmit=async e=>{e.preventDefault();if(!acknowledge.checked||save.disabled)return;
   if(!submitted){payload={title:title.value,category:category.value,task_type:kind.value,due:due.value,actor:counterparty.value,decisionRevision:risk.project_decision_revision,confirm:true,acknowledgeExisting:true,...(obligation?{obligation:{id:obligation.id,revision:obligation.revision}}:{})};submitted=true;for(const x of [title,category,kind,due,counterparty,acknowledge])x.disabled=true}
   save.disabled=true;cancel.disabled=true;
   try{const result=await api('POST','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/confirmed-task',payload,{idempotencyKey:operation});d.close();panel.append(node('p',taskCopy.created));await onTaskCreated(result.created_task_id);if(obligation&&!disposed)await refresh()}
   catch{error.textContent=t.error;save.disabled=false;cancel.disabled=false}
  };
 }
 const obligationCopy=locale==='ko'?{open:'원본 구절별 업무 검토',source:'원본 근거 (구절 선택)',selection:'선택 구절',type:'검토 구분',save:'검토 기록 저장',newItem:'새 검토 항목',edit:'수정',notice:'원본 구절을 직접 선택해 검토 구분을 기록합니다. 업무 개수나 책임자·기한을 자동 확정하지 않습니다.',action:'실행',followup:'후속 확인',existing_task:'기존 업무 대조',clarify:'추가 확인',information:'정보',deferred:'보류',confirm:'선택 구절과 검토 구분을 확인했습니다.',close:'종료'}:locale==='vi'?{open:'Xem xét từng đoạn nguồn',source:'Bằng chứng nguồn (chọn đoạn)',selection:'Đoạn đã chọn',type:'Loại xem xét',save:'Lưu xem xét',newItem:'Mục mới',edit:'Sửa',notice:'Chọn đoạn nguồn và ghi loại xem xét. Không tự xác định số công việc, người phụ trách hay hạn.',action:'Thực hiện',followup:'Theo dõi',existing_task:'Đối chiếu công việc',clarify:'Làm rõ',information:'Thông tin',deferred:'Hoãn',confirm:'Đã xác nhận đoạn và loại xem xét.',close:'Thoát'}:{open:'Review individual source passages',source:'Original evidence (select passage)',selection:'Selected passage',type:'Review disposition',save:'Save review item',newItem:'New review item',edit:'Edit',notice:'Select each passage and record its review disposition. No automatic task count, responsibility, deadline or operational action.',action:'Action',followup:'Follow-up',existing_task:'Check existing work',clarify:'Clarify',information:'Information',deferred:'Deferred',confirm:'I confirm the selected passage and disposition.',close:'Exit'};
 async function openObligations(){
  const o=obligationCopy,seq=generation,d=node('dialog'),form=node('form'),err=node('p');err.setAttribute('role','alert');d.dataset.obligationReview='true';d.className='dp-review-dialog';form.append(node('h3',o.open),node('p',o.notice));
  const field=(label,el)=>{const l=node('label');el.setAttribute('aria-label',label);l.className=el.type==='checkbox'?'dp-check':'dp-field';l.append(node('span',label),el);form.append(l);return el};
  const source=field(o.source,node('textarea'));source.readOnly=true;source.rows=7;source.cols=55;
  const selected=node('p');selected.className='dp-selected-passage';selected.setAttribute('aria-label',o.selection);form.append(selected);
  const type=field(o.type,node('select'));for(const v of ['action','followup','existing_task','clarify','information','deferred']){const option=node('option',o[v]);option.value=v;type.append(option)}
  const confirm=node('input');confirm.type='checkbox';field(o.confirm,confirm);
  const list=node('section'),save=button(o.save,()=>void persist()),reset=button(o.newItem,()=>resetItem()),close=button(o.close,()=>d.close());
  save.disabled=true;list.className='dp-reviewed-list';const actions=node('div');actions.className='dp-actions';actions.append(reset,close,save);form.append(err,actions,list);d.append(form);root.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal();
  let current=null,packet=null,pending=false,operation=crypto.randomUUID(),submitted=null,start=0,end=0;
  const valid=()=>!disposed&&seq===generation&&d.open;
  const display=()=>{if(submitted&&(submitted.start!==start||submitted.end!==end)){submitted=null;operation=crypto.randomUUID()}selected.textContent=source.value.slice(start,end);confirm.checked=false;save.disabled=true};
  // Selection is read only; do not edit or duplicate the source in a journal.
  source.addEventListener('select',()=>{if(pending||source.selectionStart===start&&source.selectionEnd===end)return;start=source.selectionStart;end=source.selectionEnd;display()});
  type.onchange=()=>{if(submitted&&submitted.disposition!==type.value){submitted=null;operation=crypto.randomUUID()}confirm.checked=false;save.disabled=true};confirm.onchange=()=>{save.disabled=!confirm.checked||end<=start||end-start>1000};
  function resetItem(){if(pending)return;current=null;operation=crypto.randomUUID();submitted=null;start=end=0;source.setSelectionRange(0,0);display();save.disabled=true}
  function render(data){packet=data;source.value=data.source_text;list.replaceChildren();for(const item of data.items){const row=node('p');row.append(node('strong',o[item.disposition]+': '),node('span',item.excerpt),button(o.edit,()=>{if(pending)return;current=item;operation=crypto.randomUUID();submitted=null;start=item.start;end=item.end;source.setSelectionRange(start,end);type.value=item.disposition;display();save.disabled=true}));if(item.task_handoff){
   row.querySelector('button').disabled=true;
   row.append(node('span',taskCopy.created))
  }else if(enableConfirmedTask&&data.task_handoff_available&&['action','followup'].includes(item.disposition)){
   row.append(button(taskCopy.create,async()=>{if(pending)return;try{
    const latest=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/obligations');
    if(!valid())return;
    const selected=latest.items.find(x=>x.id===item.id);if(!selected||selected.revision!==item.revision||selected.task_handoff||selected.disposition!==item.disposition)throw Error('Changed');
    const risk=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');
    if(!valid())return;if(risk.source_hash!==latest.source_hash||risk.project_decision_revision!==latest.decision_revision||risk.project_revision!==latest.project_revision)throw Error('Changed');
    d.close();openTaskForm(risk,root,root.querySelector('p[role=alert]'),selected)
   }catch{if(valid())err.textContent=t.error}}))
  }list.append(row)}resetItem()}
  async function persist(){
   if(pending||!valid()||!packet||!confirm.checked||end<=start||end-start>1000)return;
   if(!submitted)submitted={obligationId:current?.id??crypto.randomUUID(),expectedRevision:current?.revision??0,start,end,disposition:type.value,sourceHash:packet.source_hash,decisionRevision:packet.decision_revision,projectRevision:packet.project_revision,confirm:true};
   pending=true;save.disabled=true;close.disabled=reset.disabled=true;source.disabled=type.disabled=confirm.disabled=true;
   try{const result=await api('POST','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/obligations',submitted,{idempotencyKey:operation});if(valid()){err.textContent='';pending=false;render(result)}}
   catch{if(valid()){err.textContent=t.error;save.disabled=false}}
   finally{pending=false;if(valid()){close.disabled=reset.disabled=false;source.disabled=type.disabled=confirm.disabled=false}}
  }
  d.addEventListener('cancel',e=>{if(pending)e.preventDefault()});form.onsubmit=e=>e.preventDefault();
  try{const data=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/obligations');if(valid())render(data)}catch{if(valid())err.textContent=t.error}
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

   if(enableExecutionContext){
    const contextPanel=node('section');contextPanel.className='dp-evidence';contextPanel.append(node('h3',cx.title),node('p',cx.notice));
    const selected=latest?.selected_projects??[];
    for(const reviewed of selected){
      const group=node('section');group.append(node('h4',name(reviewed.project_id)));contextPanel.append(group);
     try{
      const refs=await loadExecutionContextRefs(reviewed.project_id);if(disposed||seq!==generation)return;
      if(!Array.isArray(refs)||refs.length>100)throw Error('Invalid metadata references');
      for(const ref of refs){
       if(!ref||!['plan_node','issue','deliverable_revision'].includes(ref.kind)||typeof ref.object_id!=='string'||!Number.isSafeInteger(ref.revision)||ref.revision<1)continue;
       try{
        const q=new URLSearchParams({decision_revision:String(decision.revision),project_id:reviewed.project_id,kind:ref.kind,object_id:ref.object_id,revision:String(ref.revision),purpose:'internal_review'});
        const metadata=await api('GET','/project-decisions/'+encodeURIComponent(decisionId)+'/internal-execution-context?'+q);
        if(disposed||seq!==generation)return;
        if(metadata?.module!=='execution'||metadata.project_id!==reviewed.project_id||metadata.kind!==ref.kind||metadata.object_id!==ref.object_id||metadata.revision!==ref.revision||metadata.purpose!=='internal_review'||metadata.external_export_authorized!==false||metadata.mutation_authorized!==false||Object.hasOwn(metadata,'text'))throw Error('Invalid metadata response');
        group.append(node('p',metadata.kind+' · '+metadata.title+' · '+metadata.state+' · v'+metadata.revision));
       }catch{group.append(node('p',cx.denied))}
      }
      if(!refs.length)group.append(node('p',cx.empty));
     }catch{group.append(node('p',cx.denied))}
    }
    root.append(contextPanel)
   }

   const err=node('p');err.setAttribute('role','alert');
   let busy=false;
   async function review(outcome){if(busy||outcome==='selected'&&!chosen.size)return;busy=true;for(const x of controls)x.disabled=true;try{await api('POST','/project-decisions/'+encodeURIComponent(decisionId)+'/review',{expected_revision:decision.revision,outcome,selected_projects:outcome==='selected'?[...chosen].map(([project_id,project_revision])=>({project_id,project_revision})):[]});await refresh()}catch{err.textContent=t.error;busy=false;for(const x of controls)x.disabled=false}}
   const controls=[button(t.save,()=>review('selected')),button(t.unassigned,()=>review('unassigned')),button(t.defer,()=>review('deferred'))];root.append(choices,...controls,err);
   if(advisoryId){
    root.append(button(obligationCopy.open,()=>void openObligations()));
    try{
     const risk=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');if(disposed||seq!==generation)return;
     const panel=node('section');panel.append(node('h3',t.risk),node('p',t.partial),node('p',t.model+': '+risk.model_version+' · '+risk.as_of));
     for(const s of risk.signals)panel.append(node('p',s.kind+(s.due_at?' · '+s.due_at:'')+(s.task_id?' · '+s.task_id:'')));
     if(!risk.signals.length)panel.append(node('p',t.no));
     renderWorkEvidence(panel,risk);
     if(typeof onOpenTaskDraft==='function'&&risk.requires_review===true&&risk.may_mutate===false){
      const open=button(t.draft,async()=>{open.disabled=true;try{const latestRisk=await api('GET','/project-work-advisories/'+encodeURIComponent(advisoryId)+'/risk-review');if(disposed||seq!==generation)return;if(latestRisk.project_decision_revision!==risk.project_decision_revision||latestRisk.project_revision!==risk.project_revision||latestRisk.source_hash!==risk.source_hash||latestRisk.project_id!==risk.project_id)throw Error('Stale evidence');await onOpenTaskDraft({decisionId,decisionRevision:latestRisk.project_decision_revision,projectId:latestRisk.project_id,projectRevision:latestRisk.project_revision,source:latestRisk.source,advisoryId,confirmInNativeWorkflow:true})}catch{err.textContent=t.error}finally{open.disabled=false}});panel.append(open)
     }
     if(enableConfirmedTask&&risk.requires_review===true&&risk.may_mutate===false){const create=button(taskCopy.create,async()=>{create.disabled=true;try{const latest=await freshRisk(risk);if(disposed||seq!==generation)return;openTaskForm(latest,panel,err)}catch{if(!disposed&&seq===generation)await refresh()}finally{create.disabled=false}});panel.append(create)}
     root.append(panel)
    }catch{if(!disposed&&seq===generation)root.append(node('p',t.error))}
   }
  }catch{if(!disposed&&seq===generation)root.append(node('p',t.error))}
 }
 void refresh();return {refresh,revalidate:refresh,dispose(){disposed=true;generation++;root.replaceChildren();root.classList.remove('dice-project-decision-module')}}
}
