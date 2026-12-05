const filterLabels={all:'All chats',unread:'Unread',direct:'Direct',group:'Groups',pinned:'Pinned',muted:'Muted',mentions:'Mentions'};
function matchRoomFilter(r,mode){return mode==='all'||mode==='unread'&&r.unread>0||mode==='pinned'&&!!r.pinned||mode==='muted'&&!!r.muted||mode==='mentions'&&r.mentions>0||['direct','group'].includes(mode)&&r.kind===mode}
function roomDate(value){
 if(!value)return '';
 const d=new Date(value),now=new Date();
 if(Number.isNaN(d.getTime()))return '';
 if(d.toDateString()===now.toDateString())return d.toLocaleTimeString(uiLanguage(),{hour:'2-digit',minute:'2-digit'});
 const yesterday=new Date(now);yesterday.setDate(now.getDate()-1);
 if(d.toDateString()===yesterday.toDateString())return t('Yesterday');
 return d.toLocaleDateString(uiLanguage(),{month:'numeric',day:'numeric'});
}
function unreadBadge(n){const c=textNode('span','count',n>99?'99+':n);c.setAttribute('aria-hidden','true');return c}
function selectRoomFilter(mode){
 if(!Object.hasOwn(filterLabels,mode))return;
 $('room-mode').value=mode;
 $('filter-panel').classList.add('hidden');$('filter-toggle').setAttribute('aria-expanded','false');
 renderRooms();
}
function renderFilterMenu(){
 const el=$('filter-panel'),selected=$('room-mode').value;el.replaceChildren();
 for(const [mode,label] of Object.entries(filterLabels)){
   const b=document.createElement('button');b.type='button';b.dataset.filter=mode;b.setAttribute('aria-pressed',String(selected===mode));
   b.append(textNode('span','',t(label)),textNode('span','filter-count',rooms.filter(r=>matchRoomFilter(r,mode)).length));
   b.onclick=()=>selectRoomFilter(mode);el.append(b);
 }
}
function renderRoomsUI(){
 const q=$('room-filter').value.trim().toLocaleLowerCase(),mode=$('room-mode').value;
 const list=$('rooms'),favorites=$('favorites'),current=rooms.find(r=>r.id===room);
 $('list-title').textContent=t(mode==='all'?'Chats':filterLabels[mode]||'Chats');
 $('list-title').dataset.i18n=mode==='all'?'Chats':filterLabels[mode]||'Chats';
 const filtered=rooms.filter(r=>matchRoomFilter(r,mode)&&(!q||r.name.toLocaleLowerCase().includes(q)));
 list.replaceChildren();
 for(const r of filtered){
  const b=document.createElement('button');b.type='button';b.className='room'+(room===r.id?' active':'')+(r.unread?' unread':'');b.dataset.room=r.id;b.setAttribute('aria-label',r.name);
  const avatar=makeAvatar(r.id,r.name,'room-avatar');
  const main=document.createElement('div');main.className='room-main';
  const top=document.createElement('div');top.className='room-top';top.append(textNode('span','room-name',r.name),textNode('span','room-time',roomDate(r.last_message_at)));
  const bottom=document.createElement('div');bottom.className='room-bottom';
  if(r.muted)bottom.append(icon('mute'));else if(r.pinned)bottom.append(icon('pin'));
  const prefix=r.last_message_sender?r.last_message_sender+': ':'';
  bottom.append(textNode('span','room-preview',r.last_message_at?prefix+(r.last_message_recalled?t('Message recalled'):r.last_message_text.replace(/\s+/g,' ')):t('No messages yet')));
  if(r.mentions)bottom.append(textNode('span','room-mention','@'+r.mentions));if(r.unread)bottom.append(unreadBadge(r.unread));main.append(top,bottom);b.append(avatar,main);b.onclick=()=>choose(r);list.append(b);
 }
 if(!filtered.length)list.append(textNode('div','empty-list',t('No chats match this filter')));
 const pinned=rooms.filter(r=>r.pinned);
 favorites.replaceChildren();favorites.classList.toggle('hidden',!pinned.length||mode!=='all'||!!q);
 for(const r of pinned){
   const b=document.createElement('button');b.type='button';b.className='favorite';b.setAttribute('aria-label',t('Pinned chat {name}',{name:r.name}));b.title=r.name;
   b.append(makeAvatar(r.id,r.name,'room-avatar'),textNode('span','fav-name',r.name));if(r.unread)b.append(unreadBadge(r.unread));b.onclick=()=>choose(r);favorites.append(b);
 }
 for(const [key,field] of [['pin','pinned'],['mute','muted']]){const b=$(key);b.disabled=!current;b.setAttribute('aria-pressed',String(!!current?.[field]));}
 $('filter-toggle').setAttribute('aria-pressed',String(mode!=='all'));
 if(!$('filter-panel').classList.contains('hidden'))renderFilterMenu();
 if(current){
  paintAvatar($('header-avatar'),current.id,current.name);
  $('member-count').replaceChildren(icon('group'),document.createTextNode(String(current.member_count??'')));
 }
}
function renderDirectoryUI(){
 const q=$('contact-filter').value.trim().toLocaleLowerCase();$('contact-directory').replaceChildren();
 for(const p of people){
  if(q&&!p.name.toLocaleLowerCase().includes(q)&&!p.id.toLocaleLowerCase().includes(q))continue;
  const b=document.createElement('button');b.className='contact-entry';b.type='button';b.setAttribute('aria-label',t('Chat with {name}',{name:p.name}));
  b.append(makeAvatar(p.id,p.name,'room-avatar'),textNode('span','',p.name),textNode('span','',t('Chat')));
  b.onclick=async()=>{if(sending)return;b.disabled=true;
   try{const result=await api('/api/rooms','POST',{kind:'direct',members:[p.id]});await refreshRooms();$('room-mode').value='all';$('room-filter').value='';choose(result.room)}
   catch(e){$('contacts-error').textContent=t(e.message);b.disabled=false}
  };$('contact-directory').append(b);
 }
}
function renderProfile(){const e=$('rail-profile');if(!person)return;e.replaceChildren(makeAvatar(person.id,person.name),textNode('span','profile-name',person.name));}
function initShellUI(){
 $('filter-toggle').onclick=()=>{
  const opening=$('filter-panel').classList.contains('hidden');$('filter-panel').classList.toggle('hidden',!opening);
  $('filter-toggle').setAttribute('aria-expanded',String(opening));if(opening)renderFilterMenu();
 };
 for(const [id,mode] of [['nav-unread','unread'],['nav-pinned','pinned']])$(id).onclick=()=>{showNavigation('messages');selectRoomFilter(mode)};
 $('new-chat-close').onclick=()=>closeNewChat();
 $('new-chat-dialog').addEventListener('cancel',()=>{$('chat-error').textContent=''});
 document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#filter-panel,#filter-toggle')){$('filter-panel').classList.add('hidden');$('filter-toggle').setAttribute('aria-expanded','false')}
 });
}
function closeNewChat(){if($('new-chat-dialog').open)$('new-chat-dialog').close();$('chat-error').textContent=''}
