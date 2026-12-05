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
function initNavigationUI(){
 initDedicatedChatWindow();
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
