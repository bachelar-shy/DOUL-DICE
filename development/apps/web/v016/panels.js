let roomSearchRequest=0;
let sidePanel=null,globalScope='all',globalRequest=0,globalDebounce=null,globalRecent=[];
function closeSidePanel(){
 roomSearchRequest++;clearThread();clearGroupInfo();sidePanel=null;document.querySelector('.chat').classList.remove('panel-open');
 for(const [panel,button] of [['search-panel','search-toggle'],['details-panel','details-toggle'],['pins-panel','pins-toggle'],['flags-panel','flags-toggle']]){$(panel).classList.add('hidden');$(button).setAttribute('aria-expanded','false')}
}
function openSidePanel(name){
 if(!room)return;if(sidePanel===name){closeSidePanel();return}
 closeSidePanel();sidePanel=name;document.querySelector('.chat').classList.add('panel-open');
 $(name==='search'?'search-panel':'details-panel').classList.remove('hidden');
 $(name==='search'?'search-toggle':'details-toggle').setAttribute('aria-expanded','true');
 if(name==='search'){renderSenderFilter();$('search-query').focus()}else {renderDetailsPanel();loadGroupInfo()}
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
async function jumpToMessage(roomId,messageId){
 if(sending){notify('Sending…');return}
 const selected=rooms.find(r=>r.id===roomId);if(!selected){notify('Not a room member');return}
 if(room!==roomId){$('room-mode').value='all';$('room-filter').value='';choose(selected)}
 closeSidePanel();
 // History is fetched by the existing paginated event cursor. Never fabricate a result.
 for(let i=0;i<60;i++){
  if(room!==roomId)return;
  const item=availableItem(messageId);
  if(item&&!entryPending){item.block.scrollIntoView({block:'center'});item.block.classList.add('highlight');setTimeout(()=>item.block.classList.remove('highlight'),1600);return}
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 notify('Unavailable');
}
async function roomSearch(e){
 e?.preventDefault();const q=$('search-query').value.trim();if(!q||!room)return;
 const g=generation,r=room,request=++roomSearchRequest;const params=new URLSearchParams({q});
 for(const [key,id] of [['sender','search-sender'],['from','search-from'],['to','search-to']])if($(id).value)params.set(key,$(id).value);
 $('search-results').textContent=t('Searching…');
 try{
  const result=await api('/api/rooms/'+r+'/search?'+params);
  if(g!==generation||sidePanel!=='search'||request!==roomSearchRequest)return;
  $('search-results').replaceChildren();if(!result.messages.length)$('search-results').textContent=t('No results');
  for(const m of result.messages){
   const b=document.createElement('button');b.className='search-result';b.type='button';b.append(textNode('span','result-title',m.sender_name+': '+m.text));
   const when=textNode('span','result-sub',dateLabel(m.created_at)+' '+messageTime(m.created_at));b.append(when);
   b.onclick=()=>jumpToMessage(r,m.id);$('search-results').append(b)
  }
 }catch(e){if(g===generation&&request===roomSearchRequest)$('search-results').textContent=t(e.message)}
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
function openGlobal(){
 if(!person)return;
 if(!$('global-dialog').open){
  try{globalRecent=JSON.parse(sessionStorage.getItem('dice.ui.search-history.'+person.id)||'[]');if(!Array.isArray(globalRecent))globalRecent=[]}catch{globalRecent=[]}
  $('global-query').value='';$('global-error').textContent='';renderRecent();$('global-dialog').showModal();$('global-query').focus();
 }
}
function closeGlobal(){globalRequest++;clearTimeout(globalDebounce);if($('global-dialog').open)$('global-dialog').close()}
function resultButton(title,sub,action){
 const b=document.createElement('button');b.type='button';b.className='global-result';b.append(textNode('span','result-title',title));if(sub)b.append(textNode('span','result-sub',sub));b.onclick=action;return b
}
async function performGlobal(remember=false){
 const q=$('global-query').value.trim(),request=++globalRequest;const results=$('global-results');
 if(!q){renderRecent();return}
 $('global-error').textContent='';results.textContent=t('Searching…');
 try{
  const data=await api('/api/search?'+new URLSearchParams({q,scope:globalScope}));
  if(request!==globalRequest||!$('global-dialog').open)return;if(remember)rememberSearch(q);results.replaceChildren();
  const add=(label,entries,fn)=>{if(!entries.length)return;results.append(textNode('div','search-heading',t(label)));for(const entry of entries)results.append(fn(entry))};
  add('Chats',data.chats,r=>resultButton(r.name,r.last_message_text||'',()=>{if(sending)return;closeGlobal();$('room-mode').value='all';$('room-filter').value='';choose(r)}));
  add('People',data.people,p=>resultButton(p.name,t('Chat'),async()=>{if(sending)return;try{const result=await api('/api/rooms','POST',{kind:'direct',members:[p.id]});await refreshRooms();closeGlobal();$('room-mode').value='all';$('room-filter').value='';choose(result.room)}catch(e){$('global-error').textContent=t(e.message)}}));
  add('Messages',data.messages,m=>resultButton(m.sender_name+': '+m.text,m.room_name+' · '+dateLabel(m.created_at)+' '+messageTime(m.created_at),()=>{closeGlobal();jumpToMessage(m.room_id,m.id)}));
  if(!results.childElementCount)results.textContent=t('No results');
 }catch(e){if(request===globalRequest&&$('global-dialog').open)results.textContent=t(e.message)}
}
function initPanelsUI(){
 $('search-toggle').onclick=()=>openSidePanel('search');$('details-toggle').onclick=()=>openSidePanel('details');
 $('search-close').onclick=$('details-close').onclick=closeSidePanel;$('search-form').onsubmit=roomSearch;
 for(const [key,field] of [['pin','pinned'],['mute','muted']])$(key).onclick=()=>toggleRoomPreference(field);
 $('rail-search').onclick=$('mobile-global-search').onclick=openGlobal;
 $('global-close').onclick=closeGlobal;
 $('global-dialog').addEventListener('close',()=>{globalRequest++;clearTimeout(globalDebounce)});
 $('global-form').onsubmit=e=>{e.preventDefault();clearTimeout(globalDebounce);performGlobal(true)};
 $('global-query').oninput=()=>{clearTimeout(globalDebounce);globalDebounce=setTimeout(()=>performGlobal(false),250)};
 for(const b of $('global-scopes').querySelectorAll('button'))b.onclick=()=>{globalScope=b.dataset.scope;for(const x of $('global-scopes').querySelectorAll('button'))x.setAttribute('aria-pressed',String(x===b));clearTimeout(globalDebounce);performGlobal(false)};
 document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'&&person){e.preventDefault();openGlobal()}});
 for(const id of ['settings-open','mobile-settings'])$(id).onclick=()=>{$('ui-language').value=languageChoice;$('ui-theme').value=themeChoice;if(!$('settings-dialog').open)$('settings-dialog').showModal()};
 $('settings-close').onclick=()=>$('settings-dialog').close();
 for(const [id,key] of [['ui-language','language'],['login-language','language'],['ui-theme','theme'],['login-theme','theme']])$(id).onchange=e=>{setUiPreference(key,e.target.value);$('login-language').value=$('ui-language').value=languageChoice;$('login-theme').value=$('ui-theme').value=themeChoice};
}
