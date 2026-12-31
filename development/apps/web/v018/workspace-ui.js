let personalLabels=[],roomMenuId=null,roomMenuAnchor=null,labelsRoom=null;
function labelMode(id){return 'label-'+id}
function labelFilter(mode){return personalLabels.find(x=>labelMode(x.id)===mode)}
function labelName(mode){return labelFilter(mode)?.name||t(filterLabels[mode]||'Chats')}
function applyLabels(list){
 if(JSON.stringify(personalLabels)===JSON.stringify(list))return;
 personalLabels=list;const el=$('room-mode');
 for(const opt of Array.from(el.options))if(opt.value.startsWith('label-')&&!labelFilter(opt.value))opt.remove();
 for(const l of list){let opt=Array.from(el.options).find(o=>o.value===labelMode(l.id));if(!opt){opt=new Option(l.name,labelMode(l.id));el.append(opt)}else opt.textContent=l.name}
 if(!el.value)el.value='all';if(person){renderRooms();if($('labels-dialog').open)renderLabelEditor()}
}
async function refreshLabels(){const d=await api('/api/labels');applyLabels(d.labels)}
function hideRoomMenu(restoreFocus=false){
 const id=roomMenuId,anchor=roomMenuAnchor;$('room-context-menu').classList.add('hidden');delete $('room-context-menu').dataset.mobileSwipe;roomMenuId=null;roomMenuAnchor=null;
 if(restoreFocus){const fallback=Array.from(document.querySelectorAll('[data-room],[data-favorite]')).find(b=>(b.dataset.room===id||b.dataset.favorite===id)&&b.getClientRects().length);const target=anchor?.isConnected&&anchor.getClientRects().length?anchor:fallback;target?.focus({preventScroll:true})}
}
function showRoomMenu(r,x,y,anchor=null){
 hideRoomMenu();roomMenuId=r.id;roomMenuAnchor=anchor;const menu=$('room-context-menu');menu.replaceChildren();
 const current=()=>rooms.find(x=>x.id===r.id);
 const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');iconButton(b,'messages',r.marked_unread?'Clear unread mark':'Mark as unread',true);b.dataset.roomAction='unread';
 b.onclick=async()=>{const c=current();hideRoomMenu();if(!c)return;try{await api('/api/rooms/'+r.id+'/marked-unread','POST',{active:!c.marked_unread});await refreshRooms()}catch(e){notify(e.message)}};menu.append(b);
 if(extendedProfiles&&!dedicatedChatId){
  const openWindow=document.createElement('button');
  openWindow.type='button';openWindow.setAttribute('role','menuitem');
  iconButton(openWindow,'messages','Open in new window',true);
  openWindow.dataset.roomAction='window';openWindow.onclick=()=>{hideRoomMenu();openDedicatedChatWindow(r.id)};
  menu.append(openWindow)
 }
 for(const [field,on,off,symbol] of [['pinned','Pin to top','Unpin from top','pin'],['muted','Mute notifications','Unmute notifications','mute']]){
  const button=document.createElement('button');button.type='button';button.setAttribute('role','menuitem');iconButton(button,symbol,r[field]?off:on,true);button.dataset.roomAction=field;
  button.onclick=async()=>{hideRoomMenu();const c=current();if(!c)return;try{await api('/api/rooms/'+r.id+'/preferences','POST',{pinned:field==='pinned'?!c.pinned:!!c.pinned,muted:field==='muted'?!c.muted:!!c.muted});await refreshRooms();requestSync()}catch(e){notify(e.message)}};
  menu.append(button)
 }
 const flag=document.createElement('button');flag.type='button';flag.setAttribute('role','menuitem');iconButton(flag,'flag',r.flagged_at?'Unflag chat':'Flag chat',true);flag.dataset.roomAction='flag';flag.onclick=async()=>{const c=current();hideRoomMenu();if(c)await setChatFlag(r.id,!c.flagged_at)};menu.append(flag);
 const labels=document.createElement('button');labels.type='button';labels.setAttribute('role','menuitem');labels.dataset.roomAction='labels';iconButton(labels,'flag','Manage labels',true);labels.onclick=()=>{hideRoomMenu();openLabelEditor(r.id)};menu.append(labels);const archive=document.createElement('button');archive.type='button';archive.setAttribute('role','menuitem');iconButton(archive,'messages',r.archived?'Unarchive chat':'Archive chat',true);archive.dataset.roomAction='archive';archive.onclick=()=>{const c=current();hideRoomMenu();if(c)setArchive(c,!c.archived)};menu.append(archive);
 menu.classList.remove('hidden');const bnd=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(x,innerWidth-bnd.width-4))+'px';menu.style.top=Math.max(4,Math.min(y,innerHeight-bnd.height-4))+'px';b.focus()
}
function refreshOpenRoomMenu(r){
 const menu=$('room-context-menu');if(roomMenuId!==r.id||menu.classList.contains('hidden'))return;
 const action=document.activeElement?.closest?.('[data-room-action]')?.dataset.roomAction,left=parseFloat(menu.style.left)||4,top=parseFloat(menu.style.top)||4,anchor=roomMenuAnchor;
 showRoomMenu(r,left,top,anchor);
 if(action)menu.querySelector('[data-room-action="'+action+'"]')?.focus({preventScroll:true});
}
function attachRoomMenu(b,r){
 const previousKey=b.__diceRoomMenuKey;b.__diceRoomData=r;b.__diceRoomMenuKey=JSON.stringify([!!r.marked_unread,!!r.pinned,!!r.muted,!!r.flagged_at,!!r.archived,!!extendedProfiles,!!dedicatedChatId]);
 if(previousKey&&previousKey!==b.__diceRoomMenuKey&&roomMenuId===r.id)refreshOpenRoomMenu(r);
 if(b.dataset.roomMenuAttached==='true')return;b.dataset.roomMenuAttached='true';
 b.addEventListener('contextmenu',e=>{e.preventDefault();showRoomMenu(b.__diceRoomData,e.clientX,e.clientY,b)});
 b.addEventListener('keydown',e=>{if(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10'){e.preventDefault();const box=b.getBoundingClientRect();showRoomMenu(b.__diceRoomData,box.left+12,box.bottom,b)}})
}
function openLabelEditor(r=room){
 labelsRoom=r;hideRoomMenu();$('labels-error').textContent='';$('label-name').value='';renderLabelEditor();$('labels-dialog').showModal();
 refreshLabels().catch(e=>{$('labels-error').textContent=t(e.message)})
}
async function mutateLabel(data){try{applyLabels((await api('/api/labels','POST',data)).labels);renderLabelEditor();$('labels-error').textContent=''}catch(e){$('labels-error').textContent=t(e.message)}}
function renderLabelEditor(){
 const el=$('labels-list');el.replaceChildren();
 $('labels-context').textContent=labelsRoom?(t('Assign current chat')+': '+(rooms.find(x=>x.id===labelsRoom)?.name||'')):'';
 for(const l of personalLabels){
  const row=document.createElement('div');row.className='label-row';const label=document.createElement('label'),check=document.createElement('input');check.type='checkbox';check.checked=l.rooms.includes(labelsRoom);check.disabled=!labelsRoom;check.onchange=()=>mutateLabel({action:'assign',id:l.id,room:labelsRoom,active:check.checked});label.append(check,textNode('span','',l.name+' ('+l.rooms.length+')'));
  const del=textNode('button','',t('Delete label'));del.type='button';del.onclick=()=>{if(confirm(t('Delete label')+' — '+l.name+'?'))mutateLabel({action:'delete',id:l.id})};
  row.append(label,del);el.append(row)
 }
}
function isFlagged(id){return (socialView.flags||[]).some(x=>x.message_id===id)}
async function toggleFlag(id,active){const r=room,g=generation,listed=(socialView.flags||[]).some(x=>x.message_id===id);if(!availableItem(id)&&!(active===false&&boundedEntryEnabled()&&windowVisit&&listed&&!socialIndex().hidden.has(id)&&!socialIndex().recalled.has(id)))return;try{await api(messagePath(id,'flag',r),'POST',{active});if(g===generation)await refreshSocial(g,r)}catch(e){notify(e.message)}}
function renderFlag(item){
 if(!item.flagMarker)return;item.flagMarker.classList.toggle('hidden',!isFlagged(item.m.id));if(isFlagged(item.m.id))item.flagMarker.replaceChildren(icon('flag'),textNode('span','',t('Important messages')))
}
function updateFlags(){
 $('flags-toggle').classList.toggle('has-pins',(socialView.flags||[]).length>0);if(sidePanel!=='flags')return;
 const el=$('flags-list'),flags=socialView.flags||[];
 const index=socialIndex();const fingerprint=JSON.stringify([uiLanguage(),flags,flags.map(x=>[availableItem(x.message_id)?.m.revision??-1,index.hidden.has(x.message_id),index.recalled.has(x.message_id)]),boundedEntryEnabled()&&!!windowVisit]);if(el.dataset.fingerprint===fingerprint)return;el.dataset.fingerprint=fingerprint;el.replaceChildren();
 if(!flags.length)el.append(textNode('div','empty-list',t('No important messages')));
 for(const f of flags){const item=availableItem(f.message_id);if(!item&&(!boundedEntryEnabled()||!windowVisit||index.hidden.has(f.message_id)||index.recalled.has(f.message_id)))continue;const row=document.createElement('div');row.className='pin-entry';const content=document.createElement('button');content.type='button';content.className='pin-content';if(item)content.append(textNode('span','note',item.m.sender_name+' · '+dateLabel(item.m.created_at)),textNode('span','pin-text',item.m.text));else{content.classList.add('pin-nonresident');content.append(textNode('span','pin-text',t('Message is outside the loaded window')))}content.onclick=()=>jumpToMessage(room,f.message_id);
  const remove=document.createElement('button');remove.type='button';iconButton(remove,'close','Unflag message');remove.onclick=()=>toggleFlag(f.message_id,false);row.append(content,remove);el.append(row)
 }
}
function openFlags(){if(!room)return;if(sidePanel==='flags'){closeSidePanel();return}closeSidePanel();sidePanel='flags';document.querySelector('.chat').classList.add('panel-open');$('flags-panel').classList.remove('hidden');$('flags-toggle').setAttribute('aria-expanded','true');$('flags-list').dataset.fingerprint='';updateFlags()}
function initWorkspaceUI(){
 $('self-chat').onclick=async()=>{if(sending)return;try{const result=await api('/api/self-chat','POST',{});await refreshRooms();selectRoomFilter('all');$('room-filter').value='';choose(result.room)}catch(e){notify(e.message)}};
 $('labels-open').onclick=$('labels-mobile').onclick=()=>openLabelEditor();$('labels-close').onclick=()=>$('labels-dialog').close();
 $('label-create-form').onsubmit=async e=>{e.preventDefault();await mutateLabel({action:'create',name:$('label-name').value});$('label-name').value=''};
 $('flags-toggle').onclick=openFlags;$('flags-close').onclick=closeSidePanel;
 $('room-context-menu').addEventListener('keydown',e=>handleMenuKeyboard(e,$('room-context-menu'),()=>hideRoomMenu(true)));
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#room-context-menu'))hideRoomMenu()});document.addEventListener('keydown',e=>{if(e.key==='Escape')hideRoomMenu()})
}
