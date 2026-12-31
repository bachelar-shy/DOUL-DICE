// Reference: NAV01/02/04/06 and B09. Account actions, creation and filters
// are separate entry points. Unsupported suite products are not represented.
function roomAvatarWithBadges(r){
 const wrap=document.createElement('span');wrap.className='avatar-wrap';wrap.append(makeAvatar(r.direct_user_id||r.id,r.name,'room-avatar'));
 if(r.unread)wrap.append(unreadBadge(r.unread));
 else if(r.marked_unread){const mark=textNode('span','room-marked','');mark.title=t('Mark as unread');wrap.append(mark)}
 if(r.flagged_at){const flag=document.createElement('span');flag.className='flagged-avatar-mark';flag.title=t('Flagged');flag.append(icon('flag'));wrap.append(flag)}
 return wrap
}
function renderMessengerBadge(){
 const el=$('nav-messages');el.querySelector('.nav-count')?.remove();
 const unread=rooms.reduce((n,r)=>n+(r.unread||Number(!!r.marked_unread)),0);
 if(unread){const badge=unreadBadge(unread);badge.classList.add('nav-count');el.append(badge)}
}
function updateFavoritesOverflow(){
 const grid=$('favorites'),button=$('favorites-more');
 const visible=!$('favorite-section').classList.contains('hidden');
 const expanded=grid.classList.contains('expanded');
 button.classList.toggle('hidden',!visible||(!expanded&&grid.scrollHeight<=grid.clientHeight+1));
 button.setAttribute('aria-expanded',String(expanded));
 button.setAttribute('aria-label',t(expanded?'Show fewer pinned chats':'Show more pinned chats'));
 button.title=button.getAttribute('aria-label');
}
function positionNavigationPopover(menu,anchor){
 const box=anchor.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
 menu.style.left=Math.max(4,Math.min(box.left,innerWidth-w-4))+'px';
 menu.style.top=Math.max(4,Math.min(box.bottom+5,innerHeight-h-4))+'px';
}
function closeNavigationPopovers(except=null){
 for(const [id,anchor] of [['profile-menu','rail-profile'],['create-menu','nav-create']]){
  if(id===except)continue;$(id).classList.add('hidden');$(anchor).setAttribute('aria-expanded','false');
 }
 if(except!=='feed-view-menu')hideFeedViewMenu()
}
function toggleNavigationPopover(id,anchor){
 const el=$(id),open=el.classList.contains('hidden');closeNavigationPopovers();
 if(open){el.classList.remove('hidden');$(anchor).setAttribute('aria-expanded','true');positionNavigationPopover(el,$(anchor));visibleMenuButtons(el)[0]?.focus({preventScroll:true})}
}
function hideFeedViewMenu(){$('feed-view-menu').classList.add('hidden')}
function showFeedViewMenu(){
 if(effectiveFeed()==='hidden'||!person||!$('profile-menu').classList.contains('hidden')||!$('create-menu').classList.contains('hidden'))return;
 const el=$('feed-view-menu');el.classList.remove('hidden');positionNavigationPopover(el,$('filter-toggle'))
}
let flaggedTimer=null,flaggedEpoch=0,flaggedInFlight=false,flaggedRerun=false;
function clearFlaggedView(){
 clearTimeout(flaggedTimer);flaggedTimer=null;flaggedEpoch++;flaggedRerun=false;$('flagged-list').replaceChildren();delete $('flagged-list').dataset.fingerprint
}
function queueFlaggedView(){
 if(!person||$('room-mode').value!=='flagged')return;
 if(flaggedInFlight){flaggedRerun=true;return}
 if(flaggedTimer!==null)return;
 flaggedTimer=setTimeout(()=>{flaggedTimer=null;refreshFlaggedView()},150)
}
async function refreshFlaggedView(){
 if(!person||$('room-mode').value!=='flagged')return;
 if(flaggedInFlight){flaggedRerun=true;return}
 const epoch=flaggedEpoch;flaggedInFlight=true;
 try{
  const d=await api('/api/important');
  if(epoch!==flaggedEpoch||$('room-mode').value!=='flagged')return;
  const q=$('room-filter').value.trim().toLocaleLowerCase(),byRoom=new Map(rooms.map(r=>[r.id,r]));
  const items=[
   ...(d.chats||[]).filter(r=>byRoom.has(r.id)).map(r=>({kind:'chat',r,at:r.flagged_at,when:r.last_message_at,title:r.name,preview:r.last_message_text||t('No messages yet')})),
   ...d.entries.filter(e=>byRoom.has(e.room_id)).map(e=>({kind:'message',r:byRoom.get(e.room_id),id:e.message_id,at:e.flagged_at,when:e.message.created_at,title:e.room_name,preview:e.message.sender_name+': '+e.message.text}))
  ].filter(x=>!q||x.title.toLocaleLowerCase().includes(q)||x.preview.toLocaleLowerCase().includes(q));
  const sort=$('flagged-sort').value,key=sort==='message'?'when':'at';
  items.sort((a,b)=>(Date.parse(b[key])||0)-(Date.parse(a[key])||0));
  const el=$('flagged-list'),fingerprint=JSON.stringify([uiLanguage(),items]);if(el.dataset.fingerprint===fingerprint)return;el.dataset.fingerprint=fingerprint;el.replaceChildren();
  if(!items.length)el.append(textNode('div','empty-list',t('No flagged items')));
  for(const x of items){
   const row=document.createElement('div');row.className='flagged-row';row.dataset.kind=x.kind;
   const button=document.createElement('button');button.type='button';button.className='flagged-open';
   const main=document.createElement('div');main.className='flagged-main';main.append(textNode('span','room-name',x.title),textNode('span','room-preview',x.preview.replace(/\s+/g,' ')),textNode('span','room-time',t(x.kind==='chat'?'Flagged chat':'Flagged message')+' · '+roomDate(x.at)));
   button.append(roomAvatarWithBadges(x.r),main);button.onclick=()=>{if(x.kind==='chat')choose(x.r);else jumpToMessage(x.r.id,x.id)};
   const remove=document.createElement('button');remove.type='button';remove.className='icon-button flagged-remove';iconButton(remove,'close',x.kind==='chat'?'Unflag chat':'Unflag message');remove.onclick=async()=>{try{if(x.kind==='chat')await setChatFlag(x.r.id,false);else{await api('/api/rooms/'+x.r.id+'/messages/'+x.id+'/flag','POST',{active:false});requestSync();queueFlaggedView()}}catch(e){notify(e.message)}};
   row.append(button,remove);el.append(row)
  }
 }catch(e){if(epoch===flaggedEpoch&&$('room-mode').value==='flagged')$('flagged-list').replaceChildren(textNode('div','empty-list',t(e.message)))}
 finally{flaggedInFlight=false;if(flaggedRerun){flaggedRerun=false;queueFlaggedView()}}
}
async function setChatFlag(r,active){try{await api('/api/rooms/'+r+'/chat-flag','POST',{active});await refreshRooms();queueFlaggedView();requestSync()}catch(e){notify(e.message)}}
const chatWindows=new Map();
let dedicatedChatId=null;
function openDedicatedChatWindow(roomId){
 if(dedicatedChatId||!token||!rooms.some(r=>r.id===roomId))return;
 for(const [id,entry] of chatWindows)if(entry.popup.closed)chatWindows.delete(id);
 const existing=chatWindows.get(roomId);
 if(existing){existing.popup.focus();return}
 saveDrafts();
 const url=new URL('/',location.origin);
 url.searchParams.set('chat-window',roomId);
 const popup=window.open(url.href,'_blank','popup,width=1000,height=680');
 if(!popup){notify('Allow pop-ups to open this chat');return}
 chatWindows.set(roomId,{popup,authorized:false});
}
function initDedicatedChatWindow(){
 const requested=new URLSearchParams(location.search).get('chat-window');
 if(requested&&/^[a-z0-9-]{1,100}$/.test(requested)){
  dedicatedChatId=requested;
  $('app').dataset.chatWindow='true';
  document.addEventListener('keydown',event=>{
   if((event.ctrlKey||event.metaKey)&&['g','k','arrowup','arrowdown'].includes(event.key.toLowerCase()))event.stopImmediatePropagation()
  },true);
  if(!window.opener)return;
  // A new popup can inherit the opener's tab storage; establish its own
  // session only through the existing authenticated popup handshake.
  clearSavedWebSession();
  const channel=new MessageChannel();
  const timeout=setTimeout(()=>{channel.port1.close();finishWebStartup(true)},8000);
  channel.port1.onmessage=async event=>{
   channel.port1.close();clearTimeout(timeout);
   const accessToken=event.data?.accessToken;
   if(loginBusy||person)return;if(!validAccessToken(accessToken)){finishWebStartup(true);return}
   window.opener=null;
   loginBusy=true;
   try{await activateSession(accessToken)}
   catch(error){token='';person=null;$('loginerr').textContent=t(error.message);finishWebStartup(true)}
   finally{loginBusy=false}
  };
  window.opener.postMessage({type:'dice.chat-window.request',roomId:requested},location.origin,[channel.port2]);
  return;
 }
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.data?.type!=='dice.chat-window.request'||event.ports.length!==1)return;
  const {roomId}=event.data,entry=chatWindows.get(roomId);
  if(!entry||entry.popup!==event.source||entry.authorized||!token||!rooms.some(r=>r.id===roomId))return;
  entry.authorized=true;
  event.ports[0].postMessage({accessToken:token});
 });
}
let dedicatedMailWindow=false;
const mailDraftWindows=new Map();
function openDedicatedMailDraftWindow(mailboxId,draftId=null){
 const valid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
 if(dedicatedMailWindow||!person||!token||!valid(mailboxId)||draftId!==null&&!valid(draftId))return false;
 for(const [id,v] of mailDraftWindows)if(v.popup.closed){v.port?.close();mailDraftWindows.delete(id)}
 const key=mailboxId+'/'+(draftId??'new'),prior=mailDraftWindows.get(key);
 if(prior){prior.popup.focus();return true}
 const url=new URL('/',location.origin);url.searchParams.set('mail-compose-window','1');
 const popup=window.open(url.href,'_blank','popup,width=778,height=700');
 if(!popup)return false;
 mailDraftWindows.set(key,{popup,mailboxId,draftId,actor:person.id,port:null});return true
}
function initDedicatedMailWindow(){
 if(new URLSearchParams(location.search).get('mail-compose-window')==='1'){
  dedicatedMailWindow=true;clearSavedWebSession();$('app').classList.add('hidden');$('login').classList.add('hidden');finishWebStartup();
  document.body.dataset.dedicatedMailWindow='true';
  const host=document.createElement('main');host.id='mail-dedicated-compose';host.textContent='Loading…';document.body.append(host);
  const fail=()=>{host.replaceChildren(document.createTextNode('Mail unavailable.'));token='';};
  if(!window.opener){fail();return}
  const channel=new MessageChannel();let mounted=null,interval=null,accepted=false;
  const timeout=setTimeout(()=>{channel.port1.close();fail()},8000);
  const cleanup=()=>{clearTimeout(timeout);clearInterval(interval);mounted?.dispose?.();channel.port1.close();token='';};
  window.addEventListener('pagehide',cleanup,{once:true});
  channel.port1.onmessage=async e=>{
   if(accepted)return;accepted=true;clearTimeout(timeout);
   try{
    const {accessToken,mailboxId,draftId,locale}=e.data??{},valid=id=>typeof id==='string'&&/^[a-f0-9-]{36}$/i.test(id);
    if(!validAccessToken(accessToken)||!valid(mailboxId)||draftId!==null&&!valid(draftId))throw Error('Unavailable');
    window.opener=null;await appInfo;token=accessToken;await api('/api/me');
    const link=document.createElement('link');link.rel='stylesheet';link.href=versionedStaticUiPath('/ui/phase2/mail/mail.css');document.head.append(link);
    const m=await import('/ui/phase2/mail/mail-ui.js');document.title='DICE Mail';
    mounted=m.mountMail(host,{api:(method,path,data,options={})=>api('/api/phase2/v1'+path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()}),locale:['ko','vi','en'].includes(locale)?locale:'en',onOpenSettings:()=>{},composeOnly:true,initialMailboxId:mailboxId,initialDraftId:draftId,onDraftSaved:()=>channel.port1.postMessage({type:'saved'}),onDraftClosed:()=>window.close()});
    interval=setInterval(()=>{if(!token){mounted?.dispose?.();fail();clearInterval(interval);return}void mounted?.refresh?.()},15000)
   }catch{cleanup();fail()}
  };
  window.opener.postMessage({type:'dice.mail-compose.request'},location.origin,[channel.port2]);return
 }
 window.addEventListener('message',event=>{
  if(event.origin!==location.origin||event.data?.type!=='dice.mail-compose.request'||event.ports.length!==1||!token||!person)return;
  const entry=[...mailDraftWindows.values()].find(v=>v.popup===event.source);
  if(!entry||entry.port||entry.actor!==person.id)return;
  const port=event.ports[0];entry.port=port;
  port.onmessage=e=>{if(entry.actor===person?.id&&e.data?.type==='saved')document.dispatchEvent(new Event('dice-mail-draft-saved'))};
  port.postMessage({accessToken:token,mailboxId:entry.mailboxId,draftId:entry.draftId,locale:uiLanguage()})
 })
}
let dedicatedCalendarWindow=false,calendarEditorEntry=null;
function openDedicatedCalendarWindow(){
 if(dedicatedCalendarWindow||!person||!token)return false;
 if(calendarEditorEntry?.popup&&!calendarEditorEntry.popup.closed){calendarEditorEntry.popup.focus();return true}
 calendarEditorEntry?.port?.close();
 const url=new URL('/',location.origin);url.searchParams.set('calendar-create-window','1');
 const popup=window.open(url.href,'_blank','popup,width=960,height=680');if(!popup)return false;
 calendarEditorEntry={popup,actor:person.id,port:null};return true
}
function initDedicatedCalendarWindow(){
 if(new URLSearchParams(location.search).get('calendar-create-window')==='1'){
  dedicatedCalendarWindow=true;clearSavedWebSession();$('app').classList.add('hidden');$('login').classList.add('hidden');finishWebStartup();
  document.body.dataset.dedicatedCalendarWindow='true';
  const host=document.createElement('main');host.id='calendar-dedicated-editor';host.textContent='Loading…';document.body.append(host);
  const fail=()=>{host.replaceChildren(document.createTextNode('Calendar unavailable.'));token='';};
  if(!window.opener){fail();return}
  const channel=new MessageChannel();let mounted=null,accepted=false,interval=null;
  const timeout=setTimeout(()=>{channel.port1.close();fail()},8000);
  const cleanup=()=>{clearTimeout(timeout);clearInterval(interval);mounted?.dispose?.();channel.port1.close();token='';};
  window.addEventListener('pagehide',cleanup,{once:true});
  channel.port1.onmessage=async e=>{
   if(accepted)return;accepted=true;clearTimeout(timeout);
   try{
    const {accessToken,actor,locale}=e.data??{};if(!validAccessToken(accessToken)||typeof actor!=='string'||!actor)throw Error('Unavailable');
    window.opener=null;await appInfo;token=accessToken;await api('/api/me');const profile=(await api('/api/me/profile')).profile;if(profile.id!==actor)throw Error('Unavailable');
    const link=document.createElement('link');link.rel='stylesheet';link.href=versionedStaticUiPath('/ui/phase2/calendar/calendar.css');document.head.append(link);
    const m=await import('/ui/phase2/calendar/calendar-ui.js');document.title='DICE Calendar';
    mounted=m.mountCalendar(host,{api:(method,path,data,options={})=>api('/api/phase2/v1'+path,method,data,method==='GET'?{}:{idempotencyKey:options.idempotencyKey??crypto.randomUUID()}),locale:['ko','vi','en'].includes(locale)?locale:'en',actorId:actor,loadDirectory:()=>api('/api/directory','GET'),onOpenSettings:()=>{},editorOnly:true,onEditorSaved:()=>channel.port1.postMessage({type:'saved'}),onEditorClosed:()=>window.close()});
    interval=setInterval(async()=>{try{if(!token)throw Error('Unavailable');await api('/api/me')}catch{mounted?.dispose?.();fail();clearInterval(interval)}},15000)
   }catch{cleanup();fail()}
  };
  window.opener.postMessage({type:'dice.calendar-create.request'},location.origin,[channel.port2]);return
 }
 window.addEventListener('message',event=>{
  const entry=calendarEditorEntry;if(event.origin!==location.origin||event.data?.type!=='dice.calendar-create.request'||event.ports.length!==1||!entry||entry.popup!==event.source||entry.port||!token||entry.actor!==person?.id)return;
  const port=event.ports[0];entry.port=port;port.onmessage=e=>{if(entry.actor===person?.id&&e.data?.type==='saved')document.dispatchEvent(new Event('dice-calendar-editor-saved'))};
  port.postMessage({accessToken:token,actor:person.id,locale:uiLanguage()})
 })
}
function initNavigationUI(){
 initDedicatedChatWindow();initDedicatedMailWindow();initDedicatedCalendarWindow();
 for(const [id,anchor] of [['profile-menu','rail-profile'],['create-menu','nav-create']]){
  $(anchor).setAttribute('aria-controls',id);
  $(id).addEventListener('keydown',e=>handleMenuKeyboard(e,$(id),()=>{closeNavigationPopovers();$(anchor).focus({preventScroll:true})}));
 }
 $('rail-profile').onclick=()=>toggleNavigationPopover('profile-menu','rail-profile');
 $('nav-create').onclick=()=>toggleNavigationPopover('create-menu','nav-create');
 for(const [id,kind] of [['create-direct','direct'],['create-group','group']])$(id).onclick=()=>{closeNavigationPopovers();$('chat-kind').value=kind;$('chat-name').value='';$('new-chat').click()};
 $('create-self').onclick=()=>{closeNavigationPopovers();$('self-chat').click()};
 for(const [id,mode] of [['feed-show-full','full'],['feed-show-icons','icons'],['feed-hide','hidden']])$(id).onclick=()=>{hideFeedViewMenu();hideFilterPopup();setWorkflowPreference('feed',mode)};
 $('profile-menu').addEventListener('click',e=>{if(e.target.closest('button'))closeNavigationPopovers()});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#profile-menu,#create-menu,#rail-profile,#nav-create,#feed-view-menu,#filter-toggle'))closeNavigationPopovers()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeNavigationPopovers()});
 window.addEventListener('resize',()=>{closeNavigationPopovers();updateFavoritesOverflow()});
 $('list-search-toggle').onclick=()=>{const show=$('list-tools').classList.toggle('search-open');$('list-search-toggle').setAttribute('aria-expanded',String(show));if(show)$('room-filter').focus();else{$('room-filter').value='';renderRooms()}};
 $('favorites-more').append(icon('chevron'));$('favorites-more').onclick=()=>{$('favorites').classList.toggle('expanded');updateFavoritesOverflow()};
 new ResizeObserver(updateFavoritesOverflow).observe($('favorites'));
 $('flagged-sort').onchange=queueFlaggedView;
}

// PC launcher only. A shortcut points to a permanent button, never a URL or content record.
let disposeAppShortcuts=null;
function destroyAppShortcuts(){
 disposeAppShortcuts?.();disposeAppShortcuts=null;
}
function initAppShortcuts(viewer){
 destroyAppShortcuts();
 const app=$('app'), rail=app.querySelector(':scope > .rail'), modules=rail.querySelector('.rail-menu');
 const desktop=matchMedia('(min-width:681px)');
 const listeners=new AbortController(),{signal}=listeners;
 const targets=['nav-messages','nav-contacts','nav-tasks','nav-calendar','nav-mail','nav-projects','mtg-open'];
 function available(id){
  if(!targets.includes(id))return false;
  const b=$(id);
  return b?.parentElement===modules&&!b.disabled&&!b.hidden&&!b.classList.contains('hidden')&&
   b.getClientRects().length>0&&getComputedStyle(b).visibility!=='hidden';
 }
 const active=()=>!signal.aborted&&desktop.matches&&person?.id===viewer&&getComputedStyle(rail).flexDirection==='column';
 const key='dice.app-shortcuts.v1.'+viewer;
 const valid=name=>typeof name==='string'&&name.trim()&&name.length<=40&&!/[:/\\\x00-\x1f]|www\.|[\w-]+\.[a-z]{2,}\b/i.test(name);
 let pins=[],closed=null,volatile=false;
 try{
  const data=JSON.parse(localStorage.getItem(key)||'{}');
  const seen=new Set();
  for(const row of [...(Array.isArray(data?.pins)?data.pins:[]),data?.closed]){
   if(!targets.includes(row?.id)||seen.has(row.id))continue;
   seen.add(row.id);
   const item={id:row.id,name:valid(row.name)?row.name:'',group:valid(row.group)?row.group:''};
   if(row===data.closed)closed=item;else pins.push(item);
  }
 }catch{}
 const box=textNode('div','app-shortcuts'), rows=document.createElement('div'), toggle=document.createElement('button');
 rail.append(box);
 const compact=()=>app.dataset.railCompact==='true';
 let renderedCompact,renderedLanguage;
 function updateToggle(){
  const collapsed=compact(),language=uiLanguage();
  if(collapsed===renderedCompact&&language===renderedLanguage)return;
  renderedCompact=collapsed;renderedLanguage=language;
  iconButton(toggle,collapsed?'filter-expand':'filter-collapse',collapsed?'Expand':'Collapse',true);
  toggle.setAttribute('aria-expanded',String(!collapsed));
 }
 function toggleRail(){
  if(!compact())panelPrefs.expanded=panelPrefs.nav;
  changePanel('nav',compact()?panelPrefs.expanded||180:48,true);
  updateToggle();toggle.focus();
 }
 toggle.type='button';toggle.onclick=toggleRail;
 const compactObserver=new MutationObserver(updateToggle);
 compactObserver.observe(app,{attributes:true,attributeFilter:['data-rail-compact']});
 function button(label,run){
  const b=textNode('button','',label);b.type='button';b.onclick=run;return b;
 }
 function label(id){return $(id).title||$(id).getAttribute('aria-label')||$(id).textContent.trim()}
 function launch(id){if(active()&&available(id))$(id).click()}
 const shortcut=id=>box.querySelector('[data-shortcut="'+id+'"]');
 function focusShortcut(id){
  if(active()&&available(id))(shortcut(id)||$(id)).focus({preventScroll:true});
 }
 const add=button('',()=>open(add));
 iconButton(add,'plus','Pin shortcut',true);add.setAttribute('aria-haspopup','menu');
 const storageNotice=textNode('small','',t('Shortcuts saved for this session only'));
 storageNotice.dataset.i18n='Shortcuts saved for this session only';
 box.append(rows,add,toggle,storageNotice);
 let availableIds;
 function render(){
  const focusedId=document.activeElement?.dataset.shortcut;
  rows.replaceChildren();
  availableIds=targets.filter(available);
  const visible=pins.filter(p=>availableIds.includes(p.id));
  for(const group of new Set(['',...visible.map(p=>p.group)])){
   if(group)rows.append(textNode('div','shortcut-group',group));
   for(const p of visible.filter(p=>p.group===group)){
    const name=p.name||label(p.id), b=button('',()=>launch(p.id));
    b.dataset.shortcut=p.id;b.title=group?group+' · '+name:name;
    b.setAttribute('aria-label',name);b.setAttribute('aria-haspopup','menu');
    b.append($(p.id).querySelector('svg')?.cloneNode(true)||icon('pin'),textNode('span','',name));
    rows.append(b);
   }
  }
  updateToggle();storageNotice.hidden=!volatile;
  if(focusedId)focusShortcut(focusedId);
 }
 function save(id){
  try{localStorage.setItem(key,JSON.stringify({pins,closed}))}catch{volatile=true}
  render();
  focusShortcut(id);
 }

 let menu,fly,anchor,dialog;
 function close(restore=true){
  menu?.remove();fly?.remove();menu=fly=null;
  if(restore)anchor?.focus({preventScroll:true});
  anchor=null;
 }
 function closeEditor(restore=false){
  const editor=dialog;
  if(!editor)return;
  dialog=null;
  if(editor.open)editor.close();
  editor.remove();
  if(restore)focusShortcut(editor.dataset.shortcutId);
 }
 function edit(id,title,value,commit){
  if(dialog)return;
  close();
  const editor=document.createElement('dialog');dialog=editor;
  editor.className='shortcut-editor';editor.dataset.shortcutId=id;
  const form=document.createElement('form'),input=document.createElement('input');
  const heading=textNode('label','',title);
  heading.id='shortcut-title';editor.setAttribute('aria-labelledby',heading.id);
  input.value=value;input.maxLength=40;input.required=true;input.autocomplete='off';input.autofocus=true;
  input.oninput=()=>input.setCustomValidity('');
  heading.append(input);
  const submit=textNode('button','primary',t('Save'));submit.type='submit';
  form.append(heading,button(t('Cancel'),()=>closeEditor(true)),submit);
  form.onsubmit=e=>{
   e.preventDefault();
   if(dialog!==editor||!editor.open)return;
   const name=input.value.trim();
   if(!valid(name)){input.setCustomValidity(t('Use a short name without links'));input.reportValidity();return}
   closeEditor();
   if(active()&&available(id))commit(name);
  };
  editor.oncancel=e=>{e.preventDefault();closeEditor(true)};
  editor.onclose=()=>{if(dialog===editor)closeEditor(true)};
  editor.append(form);document.body.append(editor);
  editor.showModal();input.select();
 }
 function popup(name){
  const el=textNode('div','shortcut-menu');el.setAttribute('role','menu');el.setAttribute('aria-label',name);
  el.onkeydown=e=>{
   if(e.key==='Tab'){close();return}
   handleMenuKeyboard(e,el,()=>close());
  };
  return el;
 }
 function item(parent,name,run,disabled=false){
  const b=button(name,run?()=>{close();run()}:null);
  b.setAttribute('role','menuitem');b.tabIndex=-1;b.disabled=disabled;parent.append(b);return b;
 }
 function position(el,x,y){
  document.body.append(el);
  el.style.left=Math.max(6,Math.min(x,innerWidth-el.offsetWidth-6))+'px';
  el.style.top=Math.max(6,Math.min(y,innerHeight-el.offsetHeight-6))+'px';
  el.querySelector('button:enabled')?.focus();
 }
 function groupMenu(p){
  const move=item(menu,t('Move to Group'));
  move.setAttribute('aria-haspopup','menu');move.setAttribute('aria-expanded','false');
  const hide=()=>{fly?.remove();fly=null;move.setAttribute('aria-expanded','false')};
  const show=()=>{
   hide();fly=popup(t('Move to Group'));move.setAttribute('aria-expanded','true');
   const assign=group=>{p.group=group;save(p.id)};
   for(const group of new Set(['',...pins.map(row=>row.group)])){
    item(fly,group||t('Ungrouped'),()=>assign(group),group===p.group);
   }
   const create=item(fly,t('New shortcut group'));
   create.onclick=()=>edit(p.id,create.textContent,'',assign);
   fly.addEventListener('keydown',e=>{
    if(['ArrowLeft','Escape'].includes(e.key)){e.preventDefault();e.stopPropagation();hide();move.focus()}
   },true);
   const r=move.getBoundingClientRect();
   position(fly,r.right+244<innerWidth?r.right:r.left-236,r.top);
  };
  move.onclick=show;
  move.onkeydown=e=>{if(e.key==='ArrowRight'){e.preventDefault();show()}};
  menu.onfocusin=e=>{if(e.target!==move)hide()};
 }
 function open(b,event){
  if(!active()||dialog)return;
  const p=pins.find(row=>row.id===b.dataset.shortcut);
  if(event&&!available(p?.id||b.id))return;
  event?.preventDefault();close(false);closeNavigationPopovers();
  anchor=b;menu=popup(b.title||t('Pin shortcut'));
  const pin=id=>{
   if(!available(id))return;
   pins.push({id,name:'',group:''});
   if(closed?.id===id)closed=null;
   save(id);
  };
  if(p){
   item(menu,t('Unpin'),()=>{pins=pins.filter(row=>row!==p);closed=p;save(p.id)});
   const rename=item(menu,t('Rename'));
   rename.onclick=()=>edit(p.id,t('Rename'),p.name||label(p.id),name=>{p.name=name;save(p.id)});
   groupMenu(p);
  }else{
   for(const id of targets.filter(available)){
    if((!event||id===b.id)&&!pins.some(row=>row.id===id))item(menu,event?t('Pin shortcut'):label(id),()=>pin(id));
   }
  }
  if(menu.childElementCount)menu.append(document.createElement('hr'));
  item(menu,t('Reopen Closed Tab'),()=>{
   if(!closed||!available(closed.id))return;
   const id=closed.id;pins.push(closed);closed=null;save(id);launch(id);
  },!closed||!available(closed.id));
  item(menu,t(compact()?'Expand':'Collapse'),toggleRail);
  const r=b.getBoundingClientRect();
  position(menu,event?.clientX||r.right,event?.clientY||r.top);
 }
 function context(e){
  const b=e.target.closest('.rail-menu > button,button[data-shortcut]');
  if(b)open(b,e);
 }
 rail.addEventListener('contextmenu',context,{signal});
 rail.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')context(e)},{signal});
 for(const type of ['pointerdown','focusin'])document.addEventListener(type,e=>{
  if(menu&&!menu.contains(e.target)&&!fly?.contains(e.target))close(false);
 },{signal});
 window.addEventListener('resize',()=>{close(false);if(!active())closeEditor()},{signal});
 desktop.addEventListener('change',render,{signal});
 document.addEventListener('dice-language-change',()=>{close();render()},{signal});
 document.addEventListener('dice-navigation-change',()=>{close(false);if(!active())closeEditor()},{signal});
 const moduleObserver=new MutationObserver(records=>{
  if(records.some(r=>r.target===modules&&r.type==='childList'||
    targets.includes(r.target.id)&&r.type==='attributes')){
   const next=targets.filter(available);
   if(next.length===availableIds.length&&next.every((id,i)=>id===availableIds[i]))return;
   close();render();
   if(dialog&&!available(dialog.dataset.shortcutId))closeEditor();
  }
 });
 moduleObserver.observe(modules,{childList:true,subtree:true,attributes:true,attributeFilter:['disabled','hidden','class']});
 disposeAppShortcuts=()=>{
  listeners.abort();compactObserver.disconnect();moduleObserver.disconnect();
  close(false);closeEditor();box.remove();
 };
 render();
}
