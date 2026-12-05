
const $=id=>document.getElementById(id);
let panelPrefs={nav:null,list:null};
const panelStorage='dice.dev.panel-widths';
try{
  const stored=JSON.parse(localStorage.getItem(panelStorage)||'{}');
  if(Number.isFinite(stored.nav))panelPrefs.nav=Math.max(116,Math.min(360,stored.nav));
  if(Number.isFinite(stored.list))panelPrefs.list=Math.max(210,Math.min(680,stored.list));
}catch{}
function applyPanels(){
 const shell=$('app');
 for(const [pane,name] of [['nav','--dice-nav-preference'],['list','--dice-list-preference']]){
  if(panelPrefs[pane]==null)shell.style.removeProperty(name);else shell.style.setProperty(name,panelPrefs[pane]+'px');
 }
 if(innerWidth>=681){
  const nav=document.querySelector('.rail').getBoundingClientRect().width;
  shell.style.setProperty('--dice-actual-nav',nav+'px');
  for(const [id,sel,min,max] of [['nav-divider','.rail',116,360],['list-divider','.sidebar',210,680]]){
   const e=$(id);e.setAttribute('aria-valuemin',String(min));e.setAttribute('aria-valuemax',String(max));e.setAttribute('aria-valuenow',String(Math.round(document.querySelector(sel).getBoundingClientRect().width)));
  }
 }
}
function changePanel(pane,width,save){
 const [lo,hi]=pane==='nav'?[116,360]:[210,680];
 panelPrefs[pane]=Math.round(Math.max(lo,Math.min(hi,width)));applyPanels();
 if(save){try{localStorage.setItem(panelStorage,JSON.stringify(panelPrefs))}catch{}}
}
for(const e of document.querySelectorAll('.pane-divider')){
 const pane=e.dataset.pane,selector=pane==='nav'?'.rail':'.sidebar';
 let drag=null;
 e.addEventListener('pointerdown',event=>{
  if(event.button!==0)return;
  drag={start:event.clientX,width:document.querySelector(selector).getBoundingClientRect().width,id:event.pointerId};
  e.setPointerCapture(event.pointerId);e.classList.add('dragging');event.preventDefault()
 });
 e.addEventListener('pointermove',event=>{if(drag&&drag.id===event.pointerId)changePanel(pane,drag.width+event.clientX-drag.start,false)});
 const finish=event=>{if(!drag||drag.id!==event.pointerId)return;changePanel(pane,panelPrefs[pane]??drag.width,true);drag=null;e.classList.remove('dragging')};
 e.addEventListener('pointerup',finish);e.addEventListener('pointercancel',finish);
 e.addEventListener('keydown',event=>{
  if(!['ArrowLeft','ArrowRight','Home'].includes(event.key))return;event.preventDefault();
  if(event.key==='Home'){panelPrefs[pane]=null;applyPanels();try{localStorage.setItem(panelStorage,JSON.stringify(panelPrefs))}catch{}}
  else changePanel(pane,document.querySelector(selector).getBoundingClientRect().width+(event.key==='ArrowRight'?12:-12),true)
 });
}
window.addEventListener('resize',applyPanels);
let token='',person,room='',cursor=0,eventCursor=0,generation=0,syncing=false,sending=false;
let rooms=[],reply=null,readers=[],lastRead=0,people=[],loginBusy=false,loginMode="fixture";
let queued={};const drafts=new Map();const rendered=new Map();
async function api(path,method='GET',data){
  const r=await fetch(path,{method,headers:{...(token?{Authorization:'Bearer '+token}:{}),...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{})});
  const j=await r.json();if(!r.ok){if(r.status===401&&person){token='';location.reload()}throw Error(j.error||'Request failed')}return j;
}
function saveQueue(){try{sessionStorage.setItem('dice.dev.queue.'+person.id,JSON.stringify(Object.fromEntries(Object.entries(queued).filter(([,p])=>!p.attachment&&!p.attachments?.length))))}catch{}}
function loadQueue(){try{queued=JSON.parse(sessionStorage.getItem('dice.dev.queue.'+person.id)||'{}')||{}}catch{queued={}}}
function setStatus(key){const el=$('status');el.dataset.i18n=key;el.textContent=t(key)}
function updateComposer(){
  const pending=queued[room];
  $('text').readOnly=!!pending||sending;
  if(pending){$('text').value=pending.text;$('pending').textContent=t('Not confirmed. Press Send to retry the same message.')}
  else if(!sending){$('pending').textContent=''}
  $('send').disabled=sending||!room;renderScheduled();
  $('reply-context').classList.toggle('hidden',!reply);
  if(reply)$('reply-label').textContent=t('Reply to {name}: {text}',{name:reply.sender_name,text:reply.text});
  $('draft-translate').disabled=!translationEnabled||!!pending||sending||!room;
  $('cancel-reply').disabled=!!pending||sending;showFileDraft();showFormat();$('mention-toggle').disabled=!!pending||sending||!room;growComposer();syncComposeToolState();if(draftTranslation){if(!pending&&!sending&&!$('text').value.trim())invalidateDraftTranslation();updateDraftTranslationAction();}
}
function setReply(m){if(queued[room]||sending||m.hidden||m.recalled)return;reply=m;updateComposer();$('text').focus()}
function showMessage(m){renderMessageUI(m)}
function refreshQuotes(m){
  for(const entry of rendered.values())if(entry.m.reply_to===m.id&&entry.quote){entry.m.reply_text=m.hidden||m.recalled?null:m.text;entry.quote.textContent=m.hidden||m.recalled?t('Unavailable'):(m.sender_name||t('Original message'))+': '+m.text}
}
function openEditor(id){
  const item=rendered.get(id);if(!item||item.m.forwarded||item.m.hidden||item.m.recalled||item.m.sender_id!==person.id||item.contents.querySelector('.message-editor'))return;
  const r=room,g=generation,revision=item.m.revision||0,original=item.m.text;
  const form=document.createElement('form');form.className='message-editor';
  const input=document.createElement('textarea');input.setAttribute('aria-label',t('Edit message'));input.maxLength=4000;input.value=original;
  const save=document.createElement('button');save.type='submit';save.textContent=t('Save edit');
  const cancel=document.createElement('button');cancel.type='button';cancel.textContent=t('Cancel edit');
  const error=document.createElement('div');error.className='edit-error';error.setAttribute('role','alert');
  let payload=null,locked=false;
  if(item.m.format?.length)form.append(textNode('div','note',t('Editing resets formatting')));
  form.append(input,save,cancel,error);item.bubble.classList.add('hidden');item.bubble.after(form);input.focus();
  function close(){form.remove();item.bubble.classList.remove('hidden')}
  cancel.onclick=()=>{if(!locked)close()};
  form.onsubmit=async e=>{
    e.preventDefault();if(locked||g!==generation||!input.value.trim())return;
    if(!payload||payload.text!==input.value)payload={edit_id:crypto.randomUUID(),expected_revision:revision,text:input.value};
    locked=true;save.disabled=true;cancel.disabled=true;input.readOnly=true;error.textContent='';
    try{
      const result=await api('/api/rooms/'+r+'/messages/'+id+'/edit','POST',payload);
      if(g!==generation)return;
      showMessage(result.message);close();
      if(!$('search-panel').classList.contains('hidden'))$('search-form').requestSubmit();
      sync();
    }catch(e){error.textContent=t(e.message);save.disabled=false;cancel.disabled=false;input.readOnly=false;}
    finally{locked=false}
  }
}
function renderReceipts(){renderReceiptsUI()}
function renderRooms(){renderRoomsUI()}
async function refreshRooms(){
 const data=await api('/api/rooms'),changed=JSON.stringify(rooms)!==JSON.stringify(data.rooms);
 if(!changed)return;rooms=data.rooms;
 if(room&&!rooms.some(r=>r.id===room)){
  const lost=room;generation++;room='';cursor=eventCursor=lastRead=0;readers=[];reply=null;entryPending=false;
  closeReactionProfile();closeFileInformation();closeComposerMenus();closeTextPreview();resetScheduled();clearActivity();releaseMedia();resetTranslations();closeSidePanel();clearSelection();hideMessageMenu();clearSocial();rendered.clear();$('timeline').replaceChildren();$('text').value='';$('roomname').textContent=t('Create a chat to start');
  if(synced.has(lost)){clearTimeout(synced.get(lost).timer);synced.delete(lost)}drafts.delete(lost);fileDrafts.delete(lost);formatDrafts.delete(lost);mentionDrafts.delete(lost);delete queued[lost];saveQueue();saveDrafts();
  for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close();
  $('global-results').replaceChildren();$('search-results').replaceChildren();$('forward-preview').replaceChildren();$('forwarded-body').replaceChildren();
  $('app').classList.add('rooms-open');updateComposer();
 }
 renderRooms();renderGroupBanner();const current=rooms.find(r=>r.id===room);
 if(current){$('roomname').textContent=current.name;if(sidePanel==='details')loadGroupInfo()}
}
function atEnd(){const el=$('timeline');return el.scrollHeight-el.scrollTop-el.clientHeight<35}
async function sync(){
  if(!room)return;if(syncing){syncRequested=true;return}syncing=true;const g=generation,r=room;
  try{
    await refreshRooms();if(g!==generation)return;
    let data;const follow=!entryPending&&atEnd();
    do{data=await api('/api/rooms/'+r+'/events?after='+eventCursor);if(g!==generation)return;for(const e of data.events){if(e.message){showMessage(e.message);cursor=Math.max(cursor,e.message.seq)}}eventCursor=data.next;}while(data.more);
    await refreshSocial(g,r);if(g!==generation)return;
    if(!positionInitialHistory()&&follow)$('timeline').scrollTop=$('timeline').scrollHeight;
    if(g!==generation)return;
    if(document.visibilityState==='visible'&&!$('app').classList.contains('rooms-open')&&atEnd()&&cursor>lastRead){
      const read=await api('/api/rooms/'+r+'/read','POST',{seq:cursor});if(g!==generation)return;lastRead=read.last_seq;
    }
    const state=await api('/api/rooms/'+r+'/read');if(g!==generation)return;const changed=JSON.stringify(readers)!==JSON.stringify(state.readers);readers=state.readers;if(mentionSession&&changed)renderMentionPicker();renderReceipts();if(changed){if(sidePanel==='search')renderSenderFilter();if(sidePanel==='details')loadGroupInfo();}
    await refreshLabels();await refreshRooms();if(g===generation){refreshScheduled();pullSyncedDraft(r);if($('inbox-dialog').open)refreshInbox(true)}if(sidePanel==='details'&&g===generation)loadGroupInfo();if(g===generation)setStatus('Connected · local test');
  }catch(e){if(g===generation)setStatus('Offline / retrying')}finally{syncing=false;if(syncRequested){syncRequested=false;queueMicrotask(requestSync)}}
}
function choose(r){
  if(sending)return;
  if(room===r.id&&!$('app').classList.contains('rooms-open')&&!$('message-list-panel').classList.contains('hidden'))return;
  saveDrafts();closeReactionProfile();closeFileInformation();closeComposerMenus();closeTextPreview();resetScheduled();clearActivity();releaseMedia();resetTranslations();saveRoomAnchor();clearSelection();hideMessageMenu();closeSidePanel();clearSocial();
  if(room&&!queued[room])drafts.set(room,{text:$('text').value,reply});
  room=r.id;generation++;cursor=0;eventCursor=0;lastRead=r.last_read||0;prepareRoomEntry(r);readers=[];reply=drafts.get(room)?.reply||null;rendered.clear();
  $('roomname').textContent=r.name;$('timeline').replaceChildren();updateEmptyTimeline();$('text').value=drafts.get(room)?.text||'';$('text').placeholder=t('Message {room}',{room:r.name});$('search-results').replaceChildren();$('search-query').value='';$('search-from').value='';$('search-to').value='';$('search-sender').value='';
  $('app').classList.remove('rooms-open');showNavigation('messages');renderRooms();renderGroupBanner();updateComposer();if(r.marked_unread)api('/api/rooms/'+r.id+'/marked-unread','POST',{active:false}).then(refreshRooms).catch(()=>{});enterSyncedWorkspace();sync()
}
async function login(id,password){
  if(loginBusy)return;loginBusy=true;
  try{
    $('loginerr').textContent='';
    const data=await api(loginMode==='pilot'?'/api/auth/login':'/api/dev/login','POST',loginMode==='pilot'?{user:id,password}:{user:id});
    token=data.token;person=data.user;const me=await api('/api/me');$('admin-open').classList.toggle('hidden',!me.capabilities.length);loadQueue();loadWorkflowPreferences();loadDrafts();translationEnabled=(await api('/api/translation/status')).enabled;loadTranslationPrefs();
    $('user').textContent=person.name+(loginMode==='fixture'?' · '+t('Test account'):'');
    renderProfile();
    await refreshLabels();await refreshRooms();
    $('login').classList.add('hidden');$('app').classList.remove('hidden');applyPanels();
    if(rooms.length)choose(rooms.find(r=>!r.archived)||rooms[0]);else{$('roomname').textContent=t('Create a chat to start');setStatus('Connected');$('app').classList.add('rooms-open');$('send').disabled=true;}
    startUpdates();startActivity();followInitialLink()
  }catch(e){$('loginerr').textContent=t(e.message)}finally{loginBusy=false;$('login-password').value=''}
}
document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>login(b.dataset.user));
$('pilot-login').onsubmit=e=>{e.preventDefault();login($('login-user').value,$('login-password').value)};
api('/api/info').then(info=>{loginMode=info.mode;$('fixture-note').classList.toggle('hidden',loginMode!=='fixture');$('fixture-login').classList.toggle('hidden',loginMode!=='fixture');$('pilot-login').classList.toggle('hidden',loginMode!=='pilot')}).catch(e=>{$('loginerr').textContent=t(e.message)});
$('logout').onclick=$('mobile-exit').onclick=async()=>{try{await api('/api/auth/logout','POST',{})}catch{}location.reload()};
$('back').onclick=()=>{saveRoomAnchor();clearSelection();closeSidePanel();hideMessageMenu();$('app').classList.add('rooms-open')};
$('room-filter').oninput=renderRooms;$('room-mode').onchange=renderRooms;
function renderPeople(){
  $('people-list').replaceChildren();const direct=$('chat-kind').value==='direct';$('chat-name').classList.toggle('hidden',direct);
  for(const p of people){const label=document.createElement('label');const input=document.createElement('input');input.type=direct?'radio':'checkbox';input.name='member';input.value=p.id;const t=document.createElement('span');t.textContent=p.name;label.append(input,t);$('people-list').append(label)}
}
$('new-chat').onclick=async()=>{
  $('new-chat-panel').classList.remove('hidden');$('chat-error').textContent='';if(!$('new-chat-dialog').open)$('new-chat-dialog').showModal();
  try{people=(await api('/api/people')).people;renderPeople()}catch(e){$('chat-error').textContent=t(e.message)}
};
function showNavigation(view){
  const isContacts=view==='contacts';$('app').dataset.nav=isContacts?'contacts':'messages';applyWorkflowPreferences();
  $('message-list-panel').classList.toggle('hidden',isContacts);
  $('contacts-panel').classList.toggle('hidden',!isContacts);
  if(isContacts){$('nav-messages').removeAttribute('aria-current');$('nav-contacts').setAttribute('aria-current','page')}
  else{$('nav-messages').setAttribute('aria-current','page');$('nav-contacts').removeAttribute('aria-current')}
}
function renderDirectory(){renderDirectoryUI()}
$('nav-messages').onclick=$('contacts-back').onclick=()=>{showNavigation('messages');selectRoomFilter('all');$('room-filter').focus()};
$('nav-contacts').onclick=async()=>{
  showNavigation('contacts');$('contacts-error').textContent='';$('contact-directory').replaceChildren();
  try{people=(await api('/api/people')).people;renderDirectory()}catch(e){$('contacts-error').textContent=t(e.message)}
};
$('contact-filter').oninput=renderDirectory;
$('chat-kind').onchange=renderPeople;
$('chat-cancel').onclick=closeNewChat;
$('new-chat-panel').onsubmit=async e=>{
  e.preventDefault();if(sending)return;
  try{const members=Array.from($('people-list').querySelectorAll('input:checked')).map(x=>x.value);
  const result=await api('/api/rooms','POST',{kind:$('chat-kind').value,name:$('chat-name').value,members});
  await refreshRooms();$('room-mode').value='all';$('room-filter').value='';closeNewChat();choose(result.room)}
  catch(e){$('chat-error').textContent=t(e.message)}
};
$('cancel-reply').onclick=()=>{reply=null;updateComposer()};
// Observed Lark desktop behavior: Enter sends, Shift+Enter inserts a line.
$('text').addEventListener('keydown',e=>{
  if(e.defaultPrevented||!shouldSendKey(e))return;
  e.preventDefault();
  if(room&&!sending)$('form').requestSubmit();
});
$('form').onsubmit=async e=>{
  e.preventDefault();if(!room||sending)return;
  if(!queued[room]){
   const r=room;
   sending=true;updateComposer();
   const deadline=Date.now()+1500;
   while(synced.get(r)?.busy&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,30));
   sending=false;updateComposer();
   if(r!==room)return;
   const files=fileDrafts.get(room)||[];const text=$('text').value.trim()?$('text').value:files.map(a=>a.filename).join(', ');if(!text.trim()||fileReading)return;const format=$('text').value.trim()?formatPayload():[];queued[room]={client_id:crypto.randomUUID(),...draftSendVersion(room),text,reply_to:reply?.id||null,mentions:mentionIds(text,room),mention_spans:mentionSpans(text,room),format,...(files.length===1?{attachment:files[0]}:files.length?{attachments:files}:{})};drafts.delete(room);saveQueue();saveDrafts()}
  const r=room,pending=queued[r];sending=true;updateComposer();$('pending').textContent=t('Sending…');
  try{const sent=await api('/api/rooms/'+r+'/messages','POST',pending);afterDraftSend(r,sent.draft);delete queued[r];drafts.delete(r);fileDrafts.delete(r);formatDrafts.delete(r);mentionDrafts.delete(r);saveQueue();reply=null;$('text').value='';$('pending').textContent='';sync()}
  catch(e){$('pending').textContent=t('Not confirmed. Press Send to retry the same message.')}
  finally{sending=false;updateComposer();saveDrafts()}
};

$('admin-open').onclick=()=>window.open('/admin','_blank','noopener');
