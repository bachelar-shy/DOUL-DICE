let selectionMode=false,selectedMessages=new Set(),selectionAnchor=null,forwardDraft=null,forwardPayload=null,forwardBusy=false,viewerId=null,bulkBusy=false,projectLinkDialog=null;
function managedProjectChoices(catalog){
 return catalog?.contract_version===1&&Array.isArray(catalog?.projects)?catalog.projects.filter(p=>p&&typeof p.id==='string'&&p.id&&typeof p.name==='string'&&p.name.trim()&&p.role==='manager'&&!p.archived_at):[]
}
function canOfferProjectMessageLink(message,actorId){return !!actorId&&!!message&&message.sender_id===actorId&&!message.hidden&&!message.recalled&&!message.typed_card_kind&&message.forwarded?.kind!=='combined'}
function projectMessageLinkPayload({actorId,message,project,existing,reason}){
 const revision=Number(message?.revision??0),cleanReason=typeof reason==='string'?reason.trim():'';
 if(!actorId||!message||message.sender_id!==actorId||message.hidden||message.recalled||!message.id||!message.room_id||!Number.isSafeInteger(revision)||revision<0)throw Error('Source message unavailable');
 if(!project||!project.id||typeof project.name!=='string'||!project.name.trim()||project.role!=='manager'||project.archived_at)throw Error('Project link unavailable');
 if(!cleanReason||cleanReason.length>500||cleanReason.includes('\0'))throw Error('Enter a reason of 1 to 500 characters');
 if(!existing||!Object.hasOwn(existing,'link'))throw Error('Project link could not be verified');
 const current=existing.link;
 if(current!==null&&(!current||typeof current!=='object'||typeof current.id!=='string'||typeof current.active!=='boolean'||!Number.isSafeInteger(current.revision)||current.revision<1||!(current.source_revision===null||Number.isSafeInteger(current.source_revision)&&current.source_revision>=0)||(current.active&&current.source_revision===null)))throw Error('Project link could not be verified');
 const expected=current===null?0:current.revision;
 if(current?.active===true&&Number(current.source_revision)===revision)return null;
 return {kind:'message',room_id:message.room_id,message_id:message.id,source_revision:revision,active:true,expected_revision:expected,reason:cleanReason}
}
function projectMessageLinkCurrent(id,snapshot){
 const item=availableItem(id);return !!item&&!sharingRestricted()&&person?.id===snapshot.actorId&&room===snapshot.roomId&&generation===snapshot.generation&&item.m.sender_id===snapshot.actorId&&Number(item.m.revision??0)===snapshot.revision
}
async function openProjectMessageLink(id){
 if(projectLinkDialog?.open)return;
 const item=availableItem(id);if(!item||sharingRestricted()||!canOfferProjectMessageLink(item.m,person?.id)||!room)return;
 const snapshot={actorId:person.id,roomId:room,generation,messageId:id,revision:Number(item.m.revision??0)};
 if(!Number.isSafeInteger(snapshot.revision)||snapshot.revision<0)return;
 let catalog;try{catalog=await api('/api/projects')}catch{notify(t('Could not load managed projects'));return}
 if(projectLinkDialog?.open||!projectMessageLinkCurrent(id,snapshot))return;
 const projects=managedProjectChoices(catalog),dlg=document.createElement('dialog');dlg.className='project-message-link-dialog';dlg.setAttribute('aria-labelledby','project-message-link-title');projectLinkDialog=dlg;
 const form=document.createElement('form');form.className='project-message-link-form';form.method='dialog';
 const title=textNode('h2','',t('Link this message to a project'));title.id='project-message-link-title';const projectLabel=textNode('label','',t('Project'));
 const projectSelect=document.createElement('select');projectSelect.required=true;projectSelect.setAttribute('aria-label',t('Project'));projectSelect.append(new Option(t('Choose a project'),''));
 for(const p of projects)projectSelect.append(new Option((p.code?p.code+' · ':'')+p.name,p.id));
 projectLabel.append(projectSelect);
 const reasonLabel=textNode('label','',t('Reason for linking')),reason=document.createElement('textarea');reason.required=true;reason.maxLength=500;reason.rows=3;reason.setAttribute('aria-label',t('Reason for linking'));reasonLabel.append(reason);
 const note=textNode('p','project-message-link-note',t(projects.length?'Only active projects you manage are listed.':'No active projects you manage are available.'));note.setAttribute('role','status');
 const error=textNode('p','project-message-link-error','');error.setAttribute('role','alert');
 const cancel=document.createElement('button');cancel.type='button';cancel.textContent=t('Cancel');
 const submit=document.createElement('button');submit.type='submit';submit.textContent=t('Link message');submit.disabled=!projects.length;
 const buttons=document.createElement('div');buttons.className='project-message-link-buttons';buttons.append(cancel,submit);
 form.append(title,projectLabel,reasonLabel,note,error,buttons);dlg.append(form);
 let writePending=false;const close=()=>{if(writePending)return;if(projectLinkDialog===dlg)projectLinkDialog=null;if(dlg.open)dlg.close();dlg.remove()};
 cancel.onclick=close;dlg.addEventListener('cancel',e=>{e.preventDefault();close()});dlg.addEventListener('close',()=>{if(projectLinkDialog===dlg)projectLinkDialog=null;dlg.remove()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(submit.disabled||!projectSelect.value||!reason.value.trim())return;
  const project=projects.find(p=>p.id===projectSelect.value);if(!project||!projectMessageLinkCurrent(id,snapshot)){error.textContent=t('Message or access changed. Refresh and try again.');return}
  const query=new URLSearchParams({kind:'message',room_id:snapshot.roomId,message_id:snapshot.messageId}),base='/api/projects/'+encodeURIComponent(project.id)+'/messenger-link',message={...availableItem(id).m,id:snapshot.messageId,room_id:snapshot.roomId};
  submit.disabled=true;projectSelect.disabled=true;reason.disabled=true;cancel.disabled=true;error.textContent='';note.textContent=t('Checking current project link…');
  let posted=false;
  try{
   const existing=await api(base+'?'+query);if(!dlg.open||projectLinkDialog!==dlg)return;if(!projectMessageLinkCurrent(id,snapshot))throw Error('Message or access changed. Refresh and try again.');
   const payload=projectMessageLinkPayload({actorId:snapshot.actorId,message,project,existing,reason:reason.value});
   if(payload===null){note.textContent=t('This message is already linked to this project.');submit.disabled=false;projectSelect.disabled=false;reason.disabled=false;cancel.disabled=false;return}
   posted=true;writePending=true;let postError=null;try{await api(base,'POST',payload)}catch(err){postError=err}
   const current=await api(base+'?'+query).catch(()=>null),saved=current?.link;
   if(saved?.active!==true||saved.source_revision!==snapshot.revision||!Number.isSafeInteger(saved.revision)||saved.revision<=payload.expected_revision)throw postError??Error('Project link could not be confirmed. Reopen this action to check current state.');
   writePending=false;note.textContent=t('Message linked to project.');submit.textContent=t('Linked');cancel.disabled=false;cancel.focus();
  }catch(err){
   writePending=false;if(!dlg.open||projectLinkDialog!==dlg)return;error.textContent=t(err?.status===403||err?.status===404||err?.status===409?'Message or access changed. Refresh and try again.':'Could not confirm the project link. Reopen this action to check current state.');
   // Once a POST was attempted, this dialog never retries it. A fresh open
   // first reads the current relation and uses its server revision.
   submit.disabled=posted||!projects.length;projectSelect.disabled=posted;reason.disabled=posted;cancel.disabled=false;
  }
 });
 document.body.append(dlg);dlg.showModal();projectSelect.focus()
}
function isPinned(id){return (socialView.pins||[]).some(p=>p.message_id===id)}
function updatePinUI(){
 reconcileForwardSources();
 const pins=socialView.pins||[];
 $('pins-toggle').classList.toggle('has-pins',pins.length>0);
 if(sidePanel!=='pins')return;
 const el=$('pins-list');
 const index=socialIndex();
 const fingerprint=JSON.stringify([uiLanguage(),pins,pins.map(p=>[availableItem(p.message_id)?.m.revision??-1,index.hidden.has(p.message_id),index.recalled.has(p.message_id)]),boundedEntryEnabled()&&!!windowVisit]);
 if(el.dataset.fingerprint===fingerprint)return;el.dataset.fingerprint=fingerprint;el.replaceChildren();
 if(!pins.length)el.append(textNode('div','empty-list',t('No pinned messages')));
 for(const p of pins){
  const item=availableItem(p.message_id);
  if(!item&&(!boundedEntryEnabled()||!windowVisit||index.hidden.has(p.message_id)||index.recalled.has(p.message_id)))continue;
  const row=document.createElement('div');row.className='pin-entry';
  const content=document.createElement('button');content.type='button';content.className='pin-content';
  if(item)content.append(textNode('span','note',item.m.sender_name+' · '+dateLabel(item.m.created_at)),textNode('span','pin-text',item.m.text),textNode('span','note',t('Pinned by {name}',{name:p.pinned_by})));
  else{content.classList.add('pin-nonresident');content.append(textNode('span','pin-text',t('Message is outside the loaded window')),textNode('span','note',t('Pinned by {name}',{name:p.pinned_by})));}
  content.onclick=()=>jumpToMessage(room,p.message_id);
  const unpin=document.createElement('button');unpin.type='button';unpin.className='icon-button';iconButton(unpin,'close','Unpin message');unpin.onclick=()=>toggleMessagePin(p.message_id,false);
  row.append(content,unpin);el.append(row);
 }
}
async function toggleMessagePin(id,active){
 const r=room,g=generation,listed=(socialView.pins||[]).some(p=>p.message_id===id);if(!availableItem(id)&&!(active===false&&boundedEntryEnabled()&&windowVisit&&listed&&!socialIndex().hidden.has(id)&&!socialIndex().recalled.has(id)))return;
 try{await api(messagePath(id,'pin',r),'POST',{active});if(g===generation)await refreshSocial(g,r)}catch(e){notify(e.message)}
}
function openPins(){
 if(!room)return;if(sidePanel==='pins'){closeSidePanel();return}
 closeSidePanel();sidePanel='pins';document.querySelector('.chat').classList.add('panel-open');$('pins-panel').classList.remove('hidden');$('pins-toggle').setAttribute('aria-expanded','true');$('pins-list').dataset.fingerprint='';updatePinUI();
}
function orderedSelection(){return [...selectedMessages].map(availableItem).filter(Boolean).sort((a,b)=>a.m.seq-b.m.seq)}
function updateSelectionUI(){
 for(const id of [...selectedMessages])if(!availableItem(id))selectedMessages.delete(id);
 $('timeline').classList.toggle('selecting',selectionMode);document.querySelector('.composer').classList.toggle('selecting',selectionMode);$('selection-bar').classList.toggle('hidden',!selectionMode);
 $('selection-count').textContent=t('{count} selected',{count:selectedMessages.size});
 $('selection-forward').disabled=sharingRestricted()||!selectedMessages.size;if($('selection-task'))$('selection-task').disabled=sharingRestricted()||!selectedMessages.size||selectedMessages.size>10;$('selection-delete').disabled=!selectedMessages.size;
 for(const [id,item] of rendered){if(!item.selectBox)continue;item.selectBox.checked=selectedMessages.has(id);item.selectBox.disabled=!availableItem(id);item.block.classList.toggle('selected-message',selectionMode&&selectedMessages.has(id))}
}
function clearSelection(){selectionMode=false;selectedMessages.clear();selectionAnchor=null;updateSelectionUI();growComposer()}
function selectMessage(id,shift=false,checked=!selectedMessages.has(id)){
 if(!availableItem(id))return;
 if(shift&&selectionAnchor){
  const list=[...rendered.values()].filter(x=>availableItem(x.m.id)).map(x=>x.m.id);
  const a=list.indexOf(selectionAnchor),b=list.indexOf(id);
  if(a>=0&&b>=0){
   const proposed=new Set(selectedMessages);for(const x of list.slice(Math.min(a,b),Math.max(a,b)+1))checked?proposed.add(x):proposed.delete(x);
   if(proposed.size>20){notify('Select 1 to 20 distinct messages');updateSelectionUI();return}
   selectedMessages=proposed;updateSelectionUI();return
  }
 }
 if(checked&&selectedMessages.size>=20){notify('Select 1 to 20 distinct messages');updateSelectionUI();return}
 if(checked)selectedMessages.add(id);else selectedMessages.delete(id);selectionAnchor=id;updateSelectionUI()
}
function startSelection(id){
 if(sending||queued[room]||!availableItem(id))return;selectionMode=true;selectMessage(id,false,true);hideMessageMenu();
}
function attachActionControls(item){
 const checkbox=document.createElement('input');checkbox.className='message-select';checkbox.type='checkbox';checkbox.setAttribute('aria-label',t('Select message'));checkbox.onclick=e=>{e.stopPropagation();selectMessage(item.m.id,e.shiftKey,checkbox.checked)};item.block.prepend(checkbox);item.selectBox=checkbox;
 item.pinFlag=textNode('div','pinned-marker hidden','');item.contents.append(item.pinFlag);
 item.forwardTag=textNode('div','forwarded-tag hidden','');item.bubble.before(item.forwardTag);
}
function fillForwardRows(el,items){
 el.replaceChildren();
 for(const x of items){const row=document.createElement('div');row.className='forward-preview-row';const body=document.createElement('div');renderFormatted(body,x.text);row.append(textNode('div','note',x.sender_name+' · '+new Date(x.created_at).toLocaleString(uiLanguage())),body);if(x.filename)row.append(textNode('div','note',x.filename));el.append(row)}
}
function showCombined(id){
 const item=availableItem(id);if(!item||item.m.forwarded?.kind!=='combined')return;
 viewerId=id;fillForwardRows($('forwarded-body'),item.m.forwarded.items);$('forwarded-dialog').showModal()
}
function renderActionControls(item){
 if(!item.pinFlag)return;
 const p=(socialView.pins||[]).find(p=>p.message_id===item.m.id);
 item.pinFlag.classList.toggle('hidden',!p);if(p)item.pinFlag.replaceChildren(icon('pin'),textNode('span','',t('Pinned by {name}',{name:p.pinned_by})));
 const f=item.m.forwarded;
 if(f?.kind==='individual'){
  item.forwardTag.classList.remove('hidden');item.forwardTag.replaceChildren(icon('forward'),textNode('span','',t('Forwarded from {name}',{name:f.items[0].sender_name})));
 }else item.forwardTag.classList.add('hidden');
 if(f?.kind==='combined'&&!item.bubble.querySelector('.forward-card')){
  const b=document.createElement('button');b.type='button';b.className='forward-card';b.append(textNode('strong','forward-card-title',t('Combined message')),textNode('span','note',f.items.slice(0,3).map(x=>x.sender_name+': '+x.text.slice(0,80)).join(' · ')),textNode('span','note',t('View {count} messages',{count:f.items.length})));b.onclick=()=>showCombined(item.m.id);item.bubble.replaceChildren(b)
 }
 item.selectBox.checked=selectedMessages.has(item.m.id);item.selectBox.setAttribute('aria-label',t('Select message'));item.block.classList.toggle('selected-message',selectionMode&&item.selectBox.checked)
}
function unavailableActions(item){
 item.pinFlag?.classList.add('hidden');item.forwardTag?.classList.add('hidden');item.m.forwarded=null;
 if(item.selectBox){item.selectBox.disabled=true;item.selectBox.checked=false}
 if(selectedMessages.delete(item.m.id))updateSelectionUI();
 if(viewerId===item.m.id){$('forwarded-body').replaceChildren();if($('forwarded-dialog').open)$('forwarded-dialog').close();}
 if(forwardDraft?.ids.includes(item.m.id)&&$('forward-dialog').open){$('forward-preview').replaceChildren();forwardDraft.verified?.delete(item.m.id);forwardDraft.validationState=boundedEntryEnabled()?'unknown':'unavailable';$('forward-error').textContent=boundedEntryEnabled()?t('Checking message access…'):t('Message unavailable');if(!forwardPayload){$('forward-send').disabled=true;if(boundedEntryEnabled())void validateForwardDraft()}}
}
function clearForwardProtected(message){
 if(!forwardDraft||!$('forward-dialog').open)return;
 forwardDraft.validationAbort?.abort();forwardDraft.validationNonce=(forwardDraft.validationNonce||0)+1;forwardDraft.validationState='stale';
 $('forward-preview').replaceChildren();forwardDraft.verified?.clear();$('forward-send').disabled=true;
 if(!forwardPayload)$('forward-error').textContent=t(message);
}
function forwardContextCurrent(draft=forwardDraft,requireDestination=false){
 return !!draft&&!!person&&!!token&&draft.actor===person.id&&draft.session===loginSerial&&draft.room===room&&draft.g===generation&&draft.epoch===rooms.find(x=>x.id===draft.room)?.membership_epoch&&!sharingRestricted()&&(!requireDestination||draft.dest.size>0)&&draft.dest.size<=5&&[...draft.dest].every(id=>rooms.some(x=>x.id===id));
}
function invalidateForwardContext(){
 if(!forwardDraft)return;
 clearForwardProtected('Forward draft expired. Reopen it to continue.');forwardPayload=null;
 $('forward-error').textContent=t('Forward draft expired. Reopen it to continue.');
 $('forward-comment').readOnly=false;$('forward-mode').disabled=false;$('forward-room-search').readOnly=false;renderForwardRooms();
}
function reconcileForwardSources(){
 if(!forwardDraft||!$('forward-dialog').open)return;
 if(!forwardContextCurrent()){invalidateForwardContext();return}
 const index=socialIndex();
 if(forwardDraft.ids.some(id=>index.hidden.has(id)||index.recalled.has(id))){clearForwardProtected('Message unavailable');return}
}
function renderForwardRooms(){
 if(!forwardDraft)return;const q=$('forward-room-search').value.trim().toLocaleLowerCase(),el=$('forward-rooms');el.replaceChildren();
 for(const r of rooms.filter(r=>r.name.toLocaleLowerCase().includes(q))){
  const row=document.createElement('label');row.className='forward-room';const input=document.createElement('input');input.type='checkbox';input.value=r.id;input.checked=forwardDraft.dest.has(r.id);input.disabled=!!forwardPayload;
  input.onchange=()=>{if(input.checked&&forwardDraft.dest.size>=5){input.checked=false;notify('Select 1 to 5 distinct chats');return}input.checked?forwardDraft.dest.add(r.id):forwardDraft.dest.delete(r.id);updateForwardSend()};
  row.append(input,makeAvatar(r.id,r.name,'room-avatar'),textNode('span','',r.name));el.append(row)
 }
}
function updateForwardSend(){
 reconcileForwardSources();
 const inScope=forwardContextCurrent(forwardDraft,true),valid=inScope&&forwardDraft.ids.every(id=>availableItem(id)||forwardDraft.verified?.get(id)?.revision===forwardDraft.revisions[forwardDraft.ids.indexOf(id)]);$('forward-send').disabled=forwardBusy||!inScope||(!forwardPayload&&!valid);
}
async function validateForwardDraft(){
 const draft=forwardDraft;if(!draft||forwardBusy||forwardPayload||!boundedEntryEnabled()||draft.validationState==='pending')return false;
 const actor=person?.id,r=draft.room,g=draft.g,epoch=rooms.find(x=>x.id===r)?.membership_epoch;
 if(r!==room||g!==generation||!actor||!epoch||sharingRestricted()||!draft.dest.size||draft.dest.size>5||[...draft.dest].some(id=>!rooms.some(x=>x.id===id)))return false;
 const nonce=(draft.validationNonce||0)+1,session=loginSerial;draft.validationNonce=nonce;draft.validationState='pending';const controller=new AbortController();draft.validationAbort?.abort();draft.validationAbort=controller;
 draft.verified=new Map();$('forward-preview').replaceChildren();$('forward-send').disabled=true;$('forward-error').textContent=t('Checking message access…');
 try{
  const responses=await Promise.all(draft.ids.map(id=>api('/api/rooms/'+r+'/messages/window?'+new URLSearchParams({mode:'around',anchor_id:id,limit:1,membership_epoch:epoch}),'GET',undefined,{signal:controller.signal})));
  const identity=boundedEntryEnabled()?windowIdentity():null,index=socialIndex();
  if(draft!==forwardDraft||nonce!==draft.validationNonce||controller.signal.aborted||r!==room||g!==generation||actor!==person?.id||session!==loginSerial||epoch!==rooms.find(x=>x.id===r)?.membership_epoch||sharingRestricted()||draft.ids.some(id=>index.hidden.has(id)||index.recalled.has(id))||identity?.actorId!==actor||identity?.sessionId!==String(session)||identity?.roomId!==r||identity?.epoch!==epoch||identity?.generation!==g){draft.validationState='stale';return false}
  const items=[];let changed=false;
  for(let i=0;i<draft.ids.length;i++){
   const response=responses[i],message=response?.messages?.find(x=>x.id===draft.ids[i]);
   if(response?.room_id!==r||response.membership_epoch!==epoch||response.mode!=='around'||!message||message.hidden||message.recalled){draft.verified.clear();draft.validationState='unavailable';$('forward-error').textContent=t('Message unavailable');return false}
   if(message.revision!==draft.revisions[i]){changed=true;continue}
   draft.verified.set(draft.ids[i],{revision:message.revision,identity:[actor,r,epoch,g],message});items.push({...message,filename:message.attachment?.filename});
  }
  if(changed){draft.verified.clear();draft.validationState='changed';$('forward-preview').replaceChildren();$('forward-error').textContent=t('Message changed; review the preview again');$('forward-send').disabled=true;return false}
  if(draft.ids.some(id=>socialIndex().hidden.has(id)||socialIndex().recalled.has(id))||sharingRestricted()||identity.actorId!==person?.id||identity.sessionId!==String(loginSerial)||identity.roomId!==room||identity.epoch!==rooms.find(x=>x.id===room)?.membership_epoch||identity.generation!==generation){draft.verified.clear();draft.validationState='unavailable';$('forward-preview').replaceChildren();$('forward-error').textContent=t('Message unavailable');return false}
  fillForwardRows($('forward-preview'),items);draft.validationState='verified';$('forward-error').textContent='';updateForwardSend();return true;
 }catch(e){
  draft.validationState='failed';
  if(draft===forwardDraft&&nonce===draft.validationNonce&&!controller.signal.aborted){draft.verified.clear();$('forward-preview').replaceChildren();$('forward-error').textContent=e.status===403||e.status===404||e.status===409?t('Message unavailable'):t('Could not verify message access. Try again.');}
  return false;
 }
}
function openForward(ids){
 if(forwardBusy||!room||$('forward-dialog').open||sharingRestricted())return;
 const items=ids.map(availableItem).filter(Boolean).sort((a,b)=>a.m.seq-b.m.seq);
 if(!items.length||items.length!==ids.length)return;
 if(items.some(x=>x.m.forwarded?.kind==='combined')){notify('Forwarding combined cards again is not supported');return}
  forwardDraft={room,g:generation,actor:person?.id,session:loginSerial,epoch:rooms.find(x=>x.id===room)?.membership_epoch,ids:items.map(x=>x.m.id),revisions:items.map(x=>x.m.revision||0),dest:new Set(),verified:new Map(),validationState:'verified'};
 forwardPayload=null;
 $('forward-room-search').value='';$('forward-comment').value='';$('forward-mode').value='individual';
 $('forward-mode').disabled=items.length===1||items.some(x=>x.m.attachment);$('forward-comment').readOnly=false;$('forward-room-search').readOnly=false;
 $('forward-error').textContent='';$('forward-send').disabled=true;
 fillForwardRows($('forward-preview'),items.map(x=>({...x.m,filename:x.m.attachment?.filename})));
 renderForwardRooms();$('forward-dialog').showModal();$('forward-room-search').focus()
}
function closeForward(){
 if(forwardBusy)return;
 // An unconfirmed operation can only be retried using the same immutable request.
 // Explicit cancellation ends that retry; a warning prevents silent duplication.
 if(forwardPayload&&!window.confirm(t('Forward not confirmed. Cancel retry?')))return;
 $('forward-dialog').close()
}
function initMessageActions(){
 $('pins-toggle').onclick=openPins;$('pins-close').onclick=closeSidePanel;
 $('selection-cancel').onclick=clearSelection;$('selection-forward').onclick=()=>openForward(orderedSelection().map(x=>x.m.id));
 $('selection-delete').onclick=()=>{if(selectedMessages.size){$('selection-error').textContent='';$('bulk-delete-dialog').showModal()}};
 $('bulk-delete-cancel').onclick=()=>{if(!bulkBusy)$('bulk-delete-dialog').close()};
 $('bulk-delete-dialog').addEventListener('cancel',e=>{if(bulkBusy)e.preventDefault()});
 $('bulk-delete-confirm').onclick=async()=>{
  if(bulkBusy||!selectedMessages.size)return;const ids=orderedSelection().map(x=>x.m.id),r=room,g=generation;bulkBusy=true;$('bulk-delete-confirm').disabled=true;
  try{await api('/api/rooms/'+r+'/bulk-hide','POST',{ids});$('bulk-delete-dialog').close();clearSelection();if(g===generation){await refreshSocial(g,r);await refreshRooms()}}
  catch(e){$('selection-error').textContent=t(e.message)}finally{bulkBusy=false;$('bulk-delete-confirm').disabled=false}
 };
 $('forward-room-search').oninput=renderForwardRooms;
 $('forward-close').onclick=$('forward-cancel').onclick=closeForward;
 $('forward-dialog').addEventListener('cancel',e=>{e.preventDefault();closeForward()});
 $('forward-dialog').addEventListener('close',()=>{forwardDraft=null;forwardPayload=null;});
 $('forwarded-close').onclick=()=>$('forwarded-dialog').close();$('forwarded-dialog').addEventListener('close',()=>viewerId=null);
 $('forward-form').onsubmit=async e=>{
  e.preventDefault();if(!forwardDraft||forwardBusy||!forwardDraft.dest.size)return;
  if(!forwardContextCurrent(forwardDraft,true)){invalidateForwardContext();return}
  if(!forwardPayload){
   if(boundedEntryEnabled()){
    const needsCheck=forwardDraft.ids.some((id,i)=>{const item=availableItem(id),verified=forwardDraft.verified.get(id);return item?item.m.revision!==forwardDraft.revisions[i]:verified?.revision!==forwardDraft.revisions[i]||JSON.stringify(verified?.identity)!==JSON.stringify([person.id,room,forwardDraft.epoch,generation])});
    if(forwardDraft.validationState==='changed'||forwardDraft.validationState==='unavailable'||forwardDraft.validationState==='stale')return;
    if(needsCheck||forwardDraft.validationState==='unknown'||forwardDraft.validationState==='failed'){ $('forward-preview').replaceChildren();if(!await validateForwardDraft())return}
    if(forwardDraft.ids.some((id,i)=>{const item=availableItem(id),verified=forwardDraft.verified.get(id);return item?item.m.revision!==forwardDraft.revisions[i]:verified?.revision!==forwardDraft.revisions[i]})){$('forward-error').textContent=t('Message changed; review the preview again');return}
   }else if(forwardDraft.ids.some((id,i)=>!availableItem(id)||availableItem(id).m.revision!==forwardDraft.revisions[i])){$('forward-error').textContent=t('Message changed; review the preview again');return}
   forwardPayload={operation_id:crypto.randomUUID(),ids:forwardDraft.ids,revisions:forwardDraft.revisions,destinations:[...forwardDraft.dest],kind:$('forward-mode').value,comment:$('forward-comment').value};
  }
  forwardBusy=true;$('forward-send').disabled=true;$('forward-mode').disabled=true;$('forward-comment').readOnly=true;$('forward-room-search').readOnly=true;renderForwardRooms();$('forward-error').textContent='';
  try{const result=await api('/api/rooms/'+forwardDraft.room+'/forward','POST',forwardPayload);
   forwardPayload=null;$('forward-dialog').close();clearSelection();notify('Forwarded');await refreshRooms();sync();
  }catch(e){if(boundedEntryEnabled()&&e.status===409){$('forward-preview').replaceChildren();forwardDraft.verified.clear()}$('forward-error').textContent=t(e.message)}
  finally{forwardBusy=false;updateForwardSend()}
 };
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&selectionMode&&!document.querySelector('dialog[open]'))clearSelection()});
}
