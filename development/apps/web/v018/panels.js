let roomSearchRequest=0;
let sidePanel=null,globalScope='all',globalRequest=0,globalDebounce=null,globalRecent=[];
function closeSidePanel(){
 roomSearchRequest++;clearThread();clearGroupInfo();sidePanel=null;document.querySelector('.chat').classList.remove('panel-open');
 for(const [panel,button] of [['search-panel','search-toggle'],['details-panel','details-toggle'],['pins-panel','pins-toggle'],['flags-panel','flags-toggle']]){$(panel).classList.add('hidden');$(button).setAttribute('aria-expanded','false')}
}
function dismissRoomSidePanel(){
 const trigger=sidePanel==='search'?'search-toggle':sidePanel==='details'?'details-toggle':null;
 closeSidePanel();
 if(trigger&&$(trigger).getClientRects().length)$(trigger).focus({preventScroll:true});
}
function openSidePanel(name){
 if(!room)return;if(sidePanel===name){dismissRoomSidePanel();return}
 closeSidePanel();sidePanel=name;document.querySelector('.chat').classList.add('panel-open');
 $(name==='search'?'search-panel':'details-panel').classList.remove('hidden');
 $(name==='search'?'search-toggle':'details-toggle').setAttribute('aria-expanded','true');
 if(name==='search'){renderSenderFilter();$('search-query').focus({preventScroll:true})}else {renderDetailsPanel();loadGroupInfo();$('details-close').focus({preventScroll:true})}
}
function renderSenderFilter(){
 const el=$('search-sender'),selected=el.value;el.replaceChildren(new Option(t('All senders'),''));
 for(const r of readers)el.append(new Option(r.name,r.user_id));if(Array.from(el.options).some(o=>o.value===selected))el.value=selected;
}
async function toggleRoomPreference(field){
 const selected=rooms.find(r=>r.id===room);if(!selected)return;
 const r=room;
 try{const body={pinned:!!selected.pinned,muted:!!selected.muted};body[field]=!body[field];await api('/api/rooms/'+r+'/preferences','POST',body);await refreshRooms();if(sidePanel==='details'&&room===r)renderDetailsPanel()}
 catch(e){setStatus(e.message);if(sidePanel==='details')$('detail-error').textContent=t(e.message)}
}
function renderDetailsPanel(){
 if(sidePanel!=='details')return;
 const selected=rooms.find(r=>r.id===room);if(!selected)return;
 const body=$('details-body');body.replaceChildren();$('detail-error').textContent='';
 const top=document.createElement('div');top.className='detail-room';const summary=document.createElement('div');summary.append(textNode('strong','',selected.name),textNode('p','note',t(selected.kind==='direct'?'Direct chat':'Group chat')));top.append(makeAvatar(selected.id,selected.name,'room-avatar'),summary);body.append(top);
 const opts=document.createElement('div');opts.className='detail-options';
 for(const [field,label] of [['pinned','Pin'],['muted','Mute']]){
  const row=document.createElement('div');row.className='detail-option';row.append(textNode('span','',t(label)));
  const b=document.createElement('button');b.type='button';b.setAttribute('aria-pressed',String(!!selected[field]));b.setAttribute('aria-label',t(label));b.append(icon(selected[field]?'check':'plus'));b.onclick=()=>toggleRoomPreference(field);row.append(b);opts.append(row);
 }
 body.append(opts,textNode('h3','',t('Members')+' ('+(selected.member_count??readers.length)+')'));
 const list=document.createElement('div');list.className='detail-members';
 for(const p of readers){const row=document.createElement('div');row.className='member-row';row.append(makeAvatar(p.user_id,p.name),textNode('span','',p.name+(p.user_id===person.id?' ('+t('You')+')':'')));list.append(row)}
 body.append(list);appendGroupManagement(body);appendRoomTranslation(body);
}
async function jumpToMessage(roomId,messageId,{focusTarget=false}={}){
 if(sending){notify('Sending…');return}
 const selected=rooms.find(r=>r.id===roomId);if(!selected){notify('Not a room member');return}
 if(boundedEntryEnabled()){
  closeSidePanel();const focusBeforeJump=document.activeElement;
  const positioned=await positionMessageInWindow(roomId,messageId);
  if(!positioned){notify('Unavailable');return false}
  const item=rendered.get(messageId);
  if(focusTarget&&item&&document.activeElement===focusBeforeJump)item.block.focus({preventScroll:true});
  return true;
 }
 if(room!==roomId){if($('room-mode').value!=='flagged')$('room-mode').value='all';$('room-filter').value='';choose(selected)}
 closeSidePanel();
 const focusBeforeJump=document.activeElement;
 // History is fetched by the existing paginated event cursor. Never fabricate a result.
 for(let i=0;i<60;i++){
  if(room!==roomId)return false;
  const item=availableItem(messageId);
  if(item&&!entryPending){
   item.block.scrollIntoView({block:'center'});
   if(focusTarget&&document.activeElement===focusBeforeJump)item.block.focus({preventScroll:true});
   item.block.classList.add('highlight');
   setTimeout(()=>item.block.classList.remove('highlight'),1600);
   return true;
  }
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 notify('Unavailable');return false;
}
function appendSearchMore(list,before,isCurrent,fetchPage,appendPage){
 if(before===null||before===undefined)return;
 const more=textNode('button','subtle-button search-more',t('Load more'));
 more.type='button';more.dataset.i18n='Load more';
 let error;
 more.onclick=async e=>{
  if(!isCurrent())return;
  const keyboard=e.detail===0;
  more.disabled=true;
  error?.remove();
  try{
   const page=await fetchPage(before);
   if(!isCurrent())return;
   const previous=more.previousElementSibling;
   more.remove();
   const first=appendPage(page);
   appendSearchMore(list,page.next_before,isCurrent,fetchPage,appendPage);
   if(keyboard&&document.activeElement===document.body)(first||previous)?.focus();
  }catch(e){
   if(!isCurrent())return;
   error=textNode('div','note',t(e.message));
   error.setAttribute('role','status');more.before(error);more.disabled=false;
   if(keyboard&&document.activeElement===document.body)more.focus();
  }
 };
 list.append(more);
}
async function roomSearch(e){
 e?.preventDefault();const q=$('search-query').value.trim();if(!q||!room)return;
 const g=generation,r=room,request=++roomSearchRequest;
 const params=new URLSearchParams({q}),results=$('search-results');
 for(const [key,id] of [['sender','search-sender'],['from','search-from'],['to','search-to']])if($(id).value)params.set(key,$(id).value);
 const isCurrent=()=>g===generation&&sidePanel==='search'&&request===roomSearchRequest;
 const fetchPage=before=>{
  const page=new URLSearchParams(params);if(before!==undefined)page.set('before',before);
  return api('/api/rooms/'+r+'/search?'+page);
 };
 const appendPage=page=>{
  const buttons=page.messages.map(m=>{
   const b=document.createElement('button');b.className='search-result';b.type='button';b.append(textNode('span','result-title',m.sender_name+': '+m.text));
   b.append(textNode('span','result-sub',dateLabel(m.created_at)+' '+messageTime(m.created_at)));
   b.onclick=()=>jumpToMessage(r,m.id,{focusTarget:true});return b;
  });
  results.append(...buttons);return buttons[0];
 };
 results.textContent=t('Searching…');
 try{
  const result=await fetchPage();
  if(!isCurrent())return;
  results.replaceChildren();
  if(!result.messages.length)results.textContent=t('No results');
  appendPage(result);
  appendSearchMore(results,result.next_before,isCurrent,fetchPage,appendPage);
 }catch(e){if(isCurrent())results.textContent=t(e.message)}
}
function rememberSearch(q){
 globalRecent=[q,...globalRecent.filter(x=>x!==q)].slice(0,6);
 try{sessionStorage.setItem('dice.ui.search-history.'+person.id,JSON.stringify(globalRecent))}catch{}
}
function renderRecent(){
 const results=$('global-results');results.replaceChildren();
 if(globalRecent.length){
  const title=document.createElement('div');title.className='search-heading';title.append(document.createTextNode(t('Recent searches')+'  '));
  const clear=textNode('button','',t('Clear history'));clear.type='button';clear.onclick=()=>{globalRecent=[];try{sessionStorage.removeItem('dice.ui.search-history.'+person.id)}catch{}renderRecent()};title.append(clear);results.append(title);
  for(const q of globalRecent){const b=textNode('button','global-result',q);b.type='button';b.onclick=()=>{$('global-query').value=q;performGlobal(true)};results.append(b)}
 }else results.append(textNode('div','empty-list',t('Type a search term')));
}
// Desktop search window uses the same authenticated API and an origin/source
// checked MessageChannel; the ordinary browser retains its accessible dialog.
let nativeSearchEntry=null,nativeSearchMode=false,nativeSearchPort=null;
function finishNativeSearch(restore=true){
 const entry=nativeSearchEntry;if(!entry)return;
 nativeSearchEntry=null;clearInterval(entry.timer);entry.port?.close();
 if(restore&&entry.focus?.isConnected){
  entry.focus.focus();
  if(typeof entry.start==='number'&&typeof entry.focus.setSelectionRange==='function')entry.focus.setSelectionRange(entry.start,entry.end);
 }
}
function openNativeSearch(){
 if(!window.__diceNativeShell||nativeSearchMode||!person||!token)return false;
 if(nativeSearchEntry&&!nativeSearchEntry.popup.closed){nativeSearchEntry.popup.focus();return true}
 if(nativeSearchEntry)finishNativeSearch(false);
 const focus=document.activeElement,url=new URL('/',location.origin);
 url.searchParams.set('search-window','1');
 const popup=window.open(url.href,'_blank','popup,width=920,height=600');
 if(!popup)return false;
 nativeSearchEntry={popup,focus,start:focus?.selectionStart,end:focus?.selectionEnd,port:null,account:person.id};
 nativeSearchEntry.timer=setInterval(()=>{if(nativeSearchEntry?.popup.closed)finishNativeSearch()},150);
 return true;
}
function nativeSearchSelection(kind,id,messageId=null){
 if(!nativeSearchMode||!nativeSearchPort)return false;
 nativeSearchPort.postMessage({type:'selection',kind,id,messageId});
 window.close();return true;
}
function initNativeSearch(){
 if(!window.__diceNativeShell)return;
 if(new URLSearchParams(location.search).get('search-window')==='1'){
  nativeSearchMode=true;document.body.dataset.nativeSearchWindow='true';
  $('login').classList.add('hidden');$('app').classList.add('hidden');finishWebStartup();
  if(!window.opener){window.close();return}
  const channel=new MessageChannel(),timer=setTimeout(()=>{channel.port1.close();window.close()},8000);
  channel.port1.onmessage=async e=>{
   if(nativeSearchPort||typeof e.data?.accessToken!=='string'||!e.data?.user?.id)return;
   clearTimeout(timer);
   try{
    await appInfo;token=e.data.accessToken;await api('/api/me');
    person=e.data.user;nativeSearchPort=channel.port1;window.opener=null;
    openGlobal();
   }catch{channel.port1.close();window.close()}
  };
  window.opener.postMessage({type:'dice.native-search.request'},location.origin,[channel.port2]);
  window.addEventListener('pagehide',()=>{nativeSearchPort?.postMessage({type:'closed'});nativeSearchPort?.close()});
  return;
 }
 window.addEventListener('message',event=>{
  const entry=nativeSearchEntry;
  if(!entry||entry.port||event.origin!==location.origin||event.source!==entry.popup||event.data?.type!=='dice.native-search.request'||event.ports.length!==1||!token||person?.id!==entry.account)return;
  const port=event.ports[0];entry.port=port;
  port.onmessage=async e=>{
   if(nativeSearchEntry!==entry||person?.id!==entry.account)return;
   if(e.data?.type==='closed'){finishNativeSearch();return}
   if(e.data?.type!=='selection')return;
   const {kind,id,messageId}=e.data;
   if(typeof id!=='string'||!/^[a-z0-9_-]{1,100}$/.test(id)||sending)return;
   finishNativeSearch(false);
   try{
    if(kind==='person'){const result=await api('/api/rooms','POST',{kind:'direct',members:[id]});await refreshRooms();choose(result.room)}
    else if(kind==='chat'){await refreshRooms();const r=rooms.find(x=>x.id===id);if(r)choose(r)}
    else if(kind==='message'&&typeof messageId==='string'&&/^[a-f0-9-]{36}$/.test(messageId)){await refreshRooms();if(rooms.some(r=>r.id===id))jumpToMessage(id,messageId)}
   }catch(err){notify(err.message)}
  };
  port.postMessage({accessToken:token,user:{id:person.id,name:person.name}});
 });
}
function openGlobal(){
 if(!person)return;
 if(openNativeSearch())return;
 if(!$('global-dialog').open){
  try{globalRecent=JSON.parse(sessionStorage.getItem('dice.ui.search-history.'+person.id)||'[]');if(!Array.isArray(globalRecent))globalRecent=[]}catch{globalRecent=[]}
  $('global-query').value='';$('global-error').textContent='';renderRecent();$('global-dialog').showModal();$('global-query').focus();
 }
}
function closeGlobal(){globalRequest++;clearTimeout(globalDebounce);if(nativeSearchMode){window.close();return}if($('global-dialog').open)$('global-dialog').close()}
function resultButton(title,sub,action){
 const b=document.createElement('button');b.type='button';b.className='global-result';b.append(textNode('span','result-title',title));if(sub)b.append(textNode('span','result-sub',sub));b.onclick=action;return b
}
async function performGlobal(remember=false){
 const q=$('global-query').value.trim(),request=++globalRequest;const results=$('global-results');
 if(!q){renderRecent();return}
 const isCurrent=()=>request===globalRequest&&$('global-dialog').open;
 const params=new URLSearchParams({q,scope:globalScope});
 const fetchPage=before=>{
  const page=new URLSearchParams(params);if(before!==undefined)page.set('before',before);
  return api('/api/search?'+page);
 };
 const appendMessages=page=>{
  const buttons=page.messages.map(m=>resultButton(m.sender_name+': '+m.text,m.room_name+' · '+dateLabel(m.created_at)+' '+messageTime(m.created_at),()=>{if(nativeSearchSelection('message',m.room_id,m.id))return;closeGlobal();jumpToMessage(m.room_id,m.id,{focusTarget:true})}));
  results.append(...buttons);return buttons[0];
 };
 $('global-error').textContent='';results.textContent=t('Searching…');
 try{
  const data=await fetchPage();
  if(!isCurrent())return;if(remember)rememberSearch(q);results.replaceChildren();
  const add=(label,entries,fn)=>{if(!entries.length)return;results.append(textNode('div','search-heading',t(label)));for(const entry of entries)results.append(fn(entry))};
  add('Chats',data.chats,r=>resultButton(r.name,r.last_message_text||'',()=>{if(nativeSearchSelection('chat',r.id))return;if(sending)return;closeGlobal();$('room-mode').value='all';$('room-filter').value='';choose(r)}));
  add('People',data.people,p=>resultButton(p.name,t('Chat'),async()=>{if(nativeSearchSelection('person',p.id))return;if(sending)return;try{const result=await api('/api/rooms','POST',{kind:'direct',members:[p.id]});await refreshRooms();closeGlobal();$('room-mode').value='all';$('room-filter').value='';choose(result.room)}catch(e){$('global-error').textContent=t(e.message)}}));
  if(data.messages.length){results.append(textNode('div','search-heading',t('Messages')));appendMessages(data);}
  appendSearchMore(results,data.next_before,isCurrent,fetchPage,appendMessages);
  if(!results.childElementCount)results.textContent=t('No results');
 }catch(e){if(isCurrent())results.textContent=t(e.message)}
}
function initPanelsUI(){
 $('search-toggle').onclick=()=>openSidePanel('search');$('details-toggle').onclick=()=>openSidePanel('details');
 $('search-close').onclick=$('details-close').onclick=dismissRoomSidePanel;
 for(const [name,trigger] of [['search','search-toggle'],['details','details-toggle']]){
  const panel=$(name+'-panel');
  const title=panel.querySelector('h2');
  title.id=name+'-panel-title';
  panel.setAttribute('aria-labelledby',title.id);
  $(trigger).setAttribute('aria-controls',panel.id);
  panel.addEventListener('keydown',event=>{
   if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||sidePanel!==name||document.querySelector('dialog[open]'))return;
   event.preventDefault();
   event.stopPropagation();
   dismissRoomSidePanel();
  });
 }
 $('search-form').onsubmit=roomSearch;
 for(const [key,field] of [['pin','pinned'],['mute','muted']])$(key).onclick=()=>toggleRoomPreference(field);
 $('rail-search').onclick=$('mobile-global-search').onclick=openGlobal;
 $('global-close').onclick=closeGlobal;
 $('global-dialog').addEventListener('close',()=>{globalRequest++;clearTimeout(globalDebounce);if(nativeSearchMode)window.close()});
 initNativeSearch();
 $('global-form').onsubmit=e=>{e.preventDefault();clearTimeout(globalDebounce);performGlobal(true)};
 $('global-query').oninput=()=>{globalRequest++;clearTimeout(globalDebounce);globalDebounce=setTimeout(()=>performGlobal(false),250)};
 for(const b of $('global-scopes').querySelectorAll('button'))b.onclick=()=>{globalScope=b.dataset.scope;for(const x of $('global-scopes').querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));clearTimeout(globalDebounce);performGlobal(false)};
 // Provisional Mac shortcut parity: retain normal web accessibility navigation.
 document.addEventListener('keydown',e=>{
  if(!person||e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey||e.shiftKey||document.querySelector('dialog[open]'))return;
  const key=e.key.toLowerCase();
  if((key==='k'&&(e.metaKey||e.ctrlKey))||(key==='f'&&e.metaKey&&!e.ctrlKey)){e.preventDefault();openGlobal()}
 });
 const settings=$('settings-dialog');
 let settingsOrigin=null;
 for(const [id,origin] of [['settings-open','rail-profile'],['mobile-settings','mobile-settings']])$(id).onclick=()=>{
  $('ui-language').value=languageChoice;
  $('ui-theme').value=themeChoice;
  if(settings.open)return;
  settingsOrigin=$(origin);
  if(settings.dataset.centralSettings==='true'&&innerWidth>680)settings.show();else settings.showModal();
 };
 $('settings-close').onclick=()=>settings.close();
 settings.addEventListener('close',()=>{
  const origin=settingsOrigin;
  settingsOrigin=null;
  if(!origin||settings.open)return;
  const active=document.activeElement;
  if(active!==document.body&&!settings.contains(active)&&active.getClientRects().length)return;
  const target=[origin,$('rail-profile'),$('mobile-settings')].find(el=>el?.getClientRects().length);
  target?.focus({preventScroll:true});
 });
 for(const [id,key] of [['ui-language','language'],['login-language','language'],['ui-theme','theme'],['login-theme','theme']])$(id).onchange=e=>{setUiPreference(key,e.target.value);$('login-language').value=$('ui-language').value=languageChoice;$('login-theme').value=$('ui-theme').value=themeChoice};
}
