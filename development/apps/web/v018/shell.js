// Shared keyboard behavior for compact menus. Skip hidden/disabled actions.
function visibleMenuButtons(menu){
 return Array.from(menu.querySelectorAll('button:not(:disabled)')).filter(b=>b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden');
}
function handleMenuKeyboard(e,menu,close){
 if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return;
 const key=e.key;
 if(key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
 if(!['ArrowDown','ArrowUp','Home','End'].includes(key))return;
 const buttons=visibleMenuButtons(menu);if(!buttons.length)return;
 const index=buttons.indexOf(document.activeElement);
 const next=key==='Home'?0:key==='End'?buttons.length-1:key==='ArrowDown'?(index+1)%buttons.length:index<0?buttons.length-1:(index-1+buttons.length)%buttons.length;
 e.preventDefault();e.stopPropagation();buttons[next].focus();
}
const filterLabels={all:'Chats',unread:'Unread',mentions:'Mentions',group:'Groups',direct:'DMs',flagged:'Flagged',pinned:'Pinned',muted:'Muted',archived:'Archived chats'};
function matchRoomFilter(r,mode){return mode==='flagged'?!!r.flagged_at:mode==='archived'?!!r.archived:!r.archived&&(mode==='all'||mode==='unread'&&(r.unread>0||r.marked_unread)||!!labelFilter(mode)?.rooms.includes(r.id)||mode==='pinned'&&!!r.pinned||mode==='muted'&&!!r.muted||mode==='mentions'&&r.mentions>0||['direct','group'].includes(mode)&&r.kind===mode)}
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
function reconcileRoomItems(container,items){
 const existing=new Map(Array.from(container.children).map(node=>[node.dataset.roomItem,node]));
 const wanted=new Set(items.map(item=>item.key)),focused=document.activeElement?.closest?.('[data-room-item]');
 const focusedKey=focused&&container.contains(focused)?focused.dataset.roomItem:null,scrollTop=container.scrollTop;
 for(const [key,node] of existing)if(!wanted.has(key))node.remove();
 items.forEach((item,index)=>{
  let node=existing.get(item.key);
  if(!node){node=item.create();node.dataset.roomItem=item.key}
  if(node.dataset.renderKey!==item.renderKey){item.update(node);node.dataset.renderKey=item.renderKey}
  item.bind(node);
  const at=container.children[index];if(at!==node)container.insertBefore(node,at||null);
 });
 container.scrollTop=scrollTop;
 if(focusedKey){const target=Array.from(container.children).find(node=>node.dataset.roomItem===focusedKey);if(target?.isConnected&&document.activeElement!==target)target.focus({preventScroll:true})}
}
function selectRoomFilter(mode){
 if(!Object.hasOwn(filterLabels,mode)&&!labelFilter(mode))return;
 if(labelFilter(mode)&&!workflowPrefs.labelsOpen){workflowPrefs.labelsOpen=true;saveWorkflowPreferences()}
 $('room-mode').value=mode;
 hideFilterPopup();
 renderRooms();
}
function renderFilterMenu(){renderWorkflowFilters()}
function renderRoomsUI(){
 const q=$('room-filter').value.trim().toLocaleLowerCase(),mode=$('room-mode').value;
 const list=$('rooms'),favorites=$('favorites'),current=rooms.find(r=>r.id===room),flagged=mode==='flagged';
 list.classList.toggle('hidden',flagged);$('flagged-panel').classList.toggle('hidden',!flagged);
 renderMessengerBadge();if(flagged)queueFlaggedView();else clearFlaggedView();
 $('list-title').textContent=mode==='all'?t('Chats'):labelName(mode);
 if(labelFilter(mode))delete $('list-title').dataset.i18n;else $('list-title').dataset.i18n=mode==='all'?'Chats':filterLabels[mode]||'Chats';
 const filtered=rooms.filter(r=>matchRoomFilter(r,mode)&&(!q||r.name.toLocaleLowerCase().includes(q)));
 const rows=filtered.map(r=>{
  const date=roomDate(r.last_message_at),preview=r.last_message_at?(r.last_message_sender?r.last_message_sender+': ':'')+(r.last_message_recalled?t('Message recalled'):r.last_message_text.replace(/\s+/g,' ')):t('No messages yet');
  const active=room===r.id,unread=!!(r.unread||r.marked_unread),ariaDescription=r.unread?String(r.unread)+' '+t('Unread'):t('Unread');
  const renderKey=JSON.stringify([r.id,r.name,date,preview,r.unread,!!r.marked_unread,!!r.flagged_at,r.direct_user_id,!!r.muted,!!r.pinned,!!r.archived,!!r.has_draft,r.mentions,active,ariaDescription,t('Draft'),t('Flagged'),t('Mark as unread')]);
  return {key:'room:'+r.id,renderKey,create:()=>document.createElement('button'),update:b=>{
   b.type='button';b.className='room'+(active?' active':'')+(unread?' unread':'');b.dataset.room=r.id;if(active)b.setAttribute('aria-current','true');else b.removeAttribute('aria-current');
   if(unread)b.setAttribute('aria-description',ariaDescription);else b.removeAttribute('aria-description');
   const avatar=roomAvatarWithBadges(r),main=document.createElement('div');main.className='room-main';
   const top=document.createElement('div');top.className='room-top';top.append(textNode('span','room-name',r.name),textNode('span','room-time',date));
   const bottom=document.createElement('div');bottom.className='room-bottom';if(r.muted)bottom.append(icon('mute'));else if(r.pinned)bottom.append(icon('pin'));
   bottom.append(textNode('span','room-preview',preview));if(r.has_draft)bottom.append(textNode('span','draft-tag',t('Draft')));if(r.mentions)bottom.append(textNode('span','room-mention','@'+r.mentions));
   main.append(top,bottom);b.replaceChildren(avatar,main)
  },bind:b=>{b.onclick=()=>choose(r);attachRoomMenu(b,r)}}
 });
 if(!rows.length){const label=t('No chats match this filter');rows.push({key:'empty-list',renderKey:label,create:()=>textNode('div','empty-list',label),update:node=>{node.className='empty-list';node.textContent=label},bind:()=>{}})}
 if(roomMenuId&&!rooms.some(r=>r.id===roomMenuId))hideRoomMenu();
 reconcileRoomItems(list,rows);
 const pinned=rooms.filter(r=>r.pinned&&!r.archived);
 $('favorite-section').classList.toggle('hidden',!pinned.length||mode!=='all'||!!q);
 reconcileRoomItems(favorites,pinned.map(r=>{const label=t('Pinned chat {name}',{name:r.name}),key=JSON.stringify([r.id,r.name,r.unread,!!r.marked_unread,!!r.flagged_at,r.direct_user_id,label,t('Flagged'),t('Mark as unread')]);return {key:'favorite:'+r.id,renderKey:key,create:()=>document.createElement('button'),update:b=>{
  b.type='button';b.className='favorite';b.setAttribute('aria-label',label);b.title=r.name;b.dataset.favorite=r.id;
  b.replaceChildren(roomAvatarWithBadges(r),textNode('span','fav-name',r.name));
 },bind:b=>{b.onclick=()=>choose(r);attachRoomMenu(b,r)}}}));
 updateFavoritesOverflow();
 for(const [key,field] of [['pin','pinned'],['mute','muted']]){const b=$(key);b.disabled=!current;b.setAttribute('aria-pressed',String(!!current?.[field]));}
 $('filter-toggle').setAttribute('aria-pressed',String(mode!=='all'));
 renderWorkflowFilters();
 if(current){
  paintAvatar($('header-avatar'),current.direct_user_id||current.id,current.name);
  $('member-count').replaceChildren(icon('group'),document.createTextNode(String(current.member_count??'')));
 }
}
function renderLegacyDirectory(){
 const q=$('contact-filter').value.trim().toLocaleLowerCase();
 $('contact-directory').replaceChildren();
 for(const p of people){
  if(q&&!p.name.toLocaleLowerCase().includes(q)&&!p.id.toLocaleLowerCase().includes(q))continue;
  const b=document.createElement('button');b.className='contact-entry';b.type='button';b.setAttribute('aria-label',t('Chat with {name}',{name:p.name}));
  b.append(makeAvatar(p.id,p.name,'room-avatar'),textNode('span','',p.name),textNode('span','',t('Chat')));
  b.onclick=()=>chatWithContact(p,b);$('contact-directory').append(b);
 }
}
const organizationDirectory={mounted:false,section:'organization',selected:null,departments:[],people:[],request:null,ready:false,starredContactIds:[],starredContactsAvailable:false,starredContactWriteEpoch:0};
function directoryButton(label,cls=''){
 const button=textNode('button',cls,label);button.type='button';return button;
}
function mountOrganizationDirectory(){
 if(organizationDirectory.mounted)return;
 organizationDirectory.mounted=true;
 $('app').dataset.organizationDirectory='true';
 const panel=$('contacts-panel'),heading=panel.querySelector('.sidebar-head'),search=$('contact-filter');
 const sidebar=document.createElement('div');sidebar.className='directory-sidebar';
 const tools=document.createElement('nav');tools.id='directory-navigation';tools.setAttribute('aria-label',t('Contacts'));
 sidebar.append(heading,search,tools);
 const body=document.createElement('section');body.className='directory-workspace';
 body.setAttribute('aria-labelledby','directory-title');
 const header=document.createElement('header');header.className='directory-header';
 const crumb=document.createElement('nav');crumb.id='directory-breadcrumb';crumb.setAttribute('aria-label',t('Departments'));
 const title=textNode('h1','','');title.id='directory-title';title.tabIndex=-1;
 header.append(crumb,title);
 body.append(header,$('contacts-error'),$('contact-directory'));
 panel.append(sidebar,body);
}
function directoryParentTrail(departments,current){
 const visited=new Set(),trail=[];
 while(current&&!visited.has(current.id)){
  visited.add(current.id);trail.unshift(current);current=departments.get(current.parent_id);
 }
 return trail;
}
function chooseContactDepartment(id,returnFrom=null){
 organizationDirectory.section='organization';organizationDirectory.selected=id;
 $('contact-filter').value='';renderDirectoryUI();$('contact-directory').scrollTop=0;
 const returned=returnFrom&&Array.from($('contact-directory').querySelectorAll('button[data-department]')).find(button=>button.dataset.department===returnFrom);
 (returned||$('directory-title')).focus({preventScroll:true});
}
function refreshOpenOrganizationContacts(data){
 const d=organizationDirectory;
 if(!d.mounted)return;
 const {departments,people,starred_contact_ids:starred=d.starredContactIds}=data;
 const previous=[d.departments,d.people,d.starredContactIds];
 d.departments=departments;d.people=people;d.starredContactIds=starred;
 if(d.ready&&JSON.stringify([departments,people,starred])===JSON.stringify(previous))return;
 d.ready=true;
 const dialog=document.querySelector('.directory-profile-dialog[open]');
 if(dialog){
  const id=dialog.dataset.contactId;
  const current=people.find(p=>p.id===id);
  const department=departments.find(dept=>dept.id===current?.department_id);
  if(!current||directoryProfileSnapshot(current,department)!==dialog.dataset.contactSnapshot)dialog.close();
  else dialog.querySelector('[data-star-contact]')?.setAttribute('aria-pressed',String(starred.includes(id)));
 }
 if(typeof rememberProfileAvatars==='function')rememberProfileAvatars(people);
 if($('app').dataset.nav!=='contacts')return;
 const anchor=document.activeElement?.dataset.directoryTarget,scroll=$('contact-directory').scrollTop;
 renderDirectoryUI();$('contact-directory').scrollTop=scroll;
 if(anchor){
  const target=Array.from($('contacts-panel').querySelectorAll('[data-directory-target]')).find(button=>button.dataset.directoryTarget===anchor);
  (target||$('directory-title')).focus({preventScroll:true});
 }
}
async function loadOrganizationContacts(){
 mountOrganizationDirectory();
 if(organizationDirectory.request)return organizationDirectory.request;
 $('contacts-error').textContent='';
 organizationDirectory.request=requestProfileDirectory()
  .catch(e=>{$('contacts-error').textContent=t(e.message)}).finally(()=>{
   organizationDirectory.request=null;
   $('contact-directory').setAttribute('aria-busy','false');
   if(!organizationDirectory.ready&&$('app').dataset.nav==='contacts')renderDirectoryUI();
  });
 if(!organizationDirectory.ready)renderDirectoryUI();
 else $('contact-directory').setAttribute('aria-busy','true');
 return organizationDirectory.request;
}
async function chatWithContact(contact,button){
 if(sending||button.disabled)return;
 const actor=person;
 button.disabled=true;$('contacts-error').textContent='';
 try{
  const result=await api('/api/rooms','POST',{kind:'direct',members:[contact.id]});
  if(person!==actor)return;
  await refreshRooms();
  if(person===actor&&$('app').dataset.nav==='contacts'){
   $('room-mode').value='all';$('room-filter').value='';choose(result.room);
  }
 }catch(e){
  if(person===actor){
   $('contacts-error').textContent=t(e.message);
   if([403,404].includes(e.status))void refreshProfileDirectory();
  }
 }finally{button.disabled=false}
}
// A read-only quick preview uses the same authorized directory DTO as Details.
// It lives in the row so a directory refresh or navigation cannot leave a stale card.
function attachDirectoryPreview(row,anchor,contact,department){
 const tip=document.createElement('div');tip.className='directory-quick-profile';tip.id='directory-preview-'+crypto.randomUUID();tip.hidden=true;tip.setAttribute('role','tooltip');
 const heading=document.createElement('div');heading.className='directory-quick-profile-head';heading.append(makeAvatar(contact.id,contact.name),textNode('strong','',contact.name));tip.append(heading);
 const meta=[contact.job_title,department?.name].filter(Boolean);if(meta.length)tip.append(textNode('p','directory-meta',meta.join(' · ')));
 if(contact.bio)tip.append(textNode('p','directory-quick-bio',contact.bio));
 row.append(tip);let timer;
 const hide=()=>{clearTimeout(timer);tip.hidden=true;anchor.removeAttribute('aria-describedby')};
 const show=()=>{if(!anchor.isConnected||$('app').dataset.nav!=='contacts'||document.querySelector('dialog[open]'))return;
  tip.hidden=false;const b=anchor.getBoundingClientRect(),size=tip.getBoundingClientRect(),gap=6;
  tip.style.left=Math.max(8,Math.min(b.left+16,innerWidth-size.width-8))+'px';tip.style.top=Math.max(8,Math.min(b.bottom+gap+size.height<=innerHeight-8?b.bottom+gap:b.top-gap-size.height,innerHeight-size.height-8))+'px';
  anchor.setAttribute('aria-describedby',tip.id)
 };
 anchor.addEventListener('pointerenter',e=>{if(e.pointerType==='touch')return;clearTimeout(timer);timer=setTimeout(show,250)});
 anchor.addEventListener('pointerleave',hide);anchor.addEventListener('focus',show);anchor.addEventListener('blur',hide);anchor.addEventListener('click',hide,{capture:true});
 anchor.addEventListener('keydown',e=>{if(e.key==='Escape'&&!tip.hidden){e.preventDefault();e.stopPropagation();hide()}});
}
function directoryProfileSnapshot(contact,department){
 return JSON.stringify([contact.name,contact.job_title,contact.bio,contact.department_id,department?.name,contact.avatar_updated_at]);
}
function openDirectoryProfile(contact,department,origin){
 const dialog=document.createElement('dialog');dialog.className='directory-profile-dialog';dialog.setAttribute('aria-labelledby','directory-profile-title');
 dialog.dataset.contactId=contact.id;
 dialog.dataset.contactSnapshot=directoryProfileSnapshot(contact,department);
 const title=textNode('h2','',contact.name);title.id='directory-profile-title';
 const head=document.createElement('header');head.className='directory-profile-head';
 head.append(makeAvatar(contact.id,contact.name),title);
 const body=document.createElement('div');body.className='directory-profile-body';
 const meta=[contact.job_title,department?.name].filter(Boolean);head.classList.add('directory-profile-identity');
 if(meta.length)body.append(textNode('p','directory-meta',meta.join(' · ')));
 if(contact.bio)body.append(textNode('p','directory-bio',contact.bio));
 const footer=document.createElement('div');footer.className='directory-profile-actions';
 const close=directoryButton(t('Close'),'subtle-button');close.onclick=()=>dialog.close();
 const message=directoryButton(t('Chat'),'primary');message.onclick=()=>{if(!dialog.open)return;dialog.close();chatWithContact(contact,origin)};
 if(organizationDirectory.starredContactsAvailable){
  const star=directoryButton(t('Star contact'),'subtle-button');star.dataset.starContact=contact.id;star.prepend(icon('star'));
  star.setAttribute('aria-pressed',String(organizationDirectory.starredContactIds.includes(contact.id)));
  const error=textNode('p','note','');error.setAttribute('role','alert');error.hidden=true;body.append(error);
  star.onclick=async()=>{
   if(!dialog.open||star.disabled)return;
   error.hidden=true;star.disabled=true;
   const d=organizationDirectory,actor=person;
   try{
    const {starred_contact_ids}=await api('/api/me/starred-contacts','POST',{user_id:contact.id,starred:!d.starredContactIds.includes(contact.id)});
    if(person!==actor)return;
    d.starredContactWriteEpoch++;
    refreshOpenOrganizationContacts({departments:d.departments,people:d.people,starred_contact_ids});
   }catch(e){
    if(person===actor&&dialog.open){
     error.textContent=t(e.message);error.hidden=false;
     if([403,404].includes(e.status))void refreshProfileDirectory();
    }
   }
   finally{star.disabled=false}
  };
  footer.append(star);
 }
 if(document.documentElement.dataset.meetings==='true'&&contact.id!==person?.id){for(const [mode,label] of [['audio','Audio call'],['video','Video call']]){const b=directoryButton(t(label),'subtle-button');b.onclick=()=>{if(!dialog.open)return;dialog.close();document.dispatchEvent(new CustomEvent('dice-contact-call',{detail:{user_id:contact.id,mode}}))};footer.append(b)}}
 footer.append(close,message);dialog.append(head,body,footer);
 dialog.addEventListener('close',()=>{
  dialog.remove();
  if($('app').dataset.nav!=='contacts')return;
  const replacement=Array.from($('contact-directory').querySelectorAll('[data-directory-target]'))
   .find(button=>button.dataset.directoryTarget===origin.dataset.directoryTarget);
  (origin?.isConnected?origin:replacement||$('directory-title')).focus({preventScroll:true});
 },{once:true});
 document.body.append(dialog);dialog.showModal();close.focus();
}
function renderDirectoryUI(){
 if(!organizationDirectory.mounted)return renderLegacyDirectory();
 const d=organizationDirectory,byId=new Map(d.departments.map(dept=>[dept.id,dept]));
 const current=byId.get(d.selected);
 const fold=value=>String(value??'').normalize('NFC').toLocaleLowerCase('und');
 const q=fold($('contact-filter').value.trim()),allMembers=d.section==='members',starred=d.section==='starred';
 const flat=allMembers||starred;
 const tabs=$('directory-navigation');tabs.replaceChildren();
 const sections=[['organization','Organization','group'],['members','All members','member'],['groups','My Groups','group']];
 if(d.starredContactsAvailable)sections.push(['starred','Starred Contacts','star']);
 for(const [view,label,symbol] of sections){
  const button=directoryButton('','directory-tab');button.dataset.directoryTarget='tab:'+view;button.append(icon(symbol),textNode('span','',t(label)));
  if(view===d.section)button.setAttribute('aria-current','page');
  button.onclick=()=>{
   selectDirectorySection(view);
  };
  tabs.append(button);
 }
 const crumb=$('directory-breadcrumb');crumb.replaceChildren();
 const title=$('directory-title');
 title.textContent=q?t('Search results'):d.section==='groups'?t('My Groups'):starred?t('Starred Contacts'):allMembers?t('All members'):current?.name||t('Organization');
 if(!q&&!flat&&current){
  const trail=[{id:null,name:t('Organization')},...directoryParentTrail(byId,current)];
  for(const [i,parent] of trail.slice(0,-1).entries()){
   const button=directoryButton(parent.name,'directory-crumb');button.dataset.directoryTarget='breadcrumb:'+(parent.id||'root');
   button.setAttribute('aria-label',t('Back to {name}',{name:parent.name}));
   const next=trail[i+1];
   button.onclick=()=>chooseContactDepartment(parent.id,next.id);
   crumb.append(button,icon('chevron'));
  }
 }
 const container=$('contact-directory');
 container.onscroll=()=>{for(const tip of container.querySelectorAll('.directory-quick-profile:not([hidden])')){tip.hidden=true;const anchor=tip.parentElement?.querySelector('.directory-person-detail');anchor?.removeAttribute('aria-describedby')}};container.replaceChildren();
 container.setAttribute('aria-busy',String(!!d.request));
 if(!d.ready){
  if(d.request)container.append(textNode('p','note directory-empty',t('Loading contacts…')));
  return;
 }
 // My Groups is a separate native Contacts view. Reuse the existing
 // authorized room list; do not discover or query unjoined rooms.
 if(d.section==='groups'){
  const groups=rooms.filter(r=>r.kind==='group'&&(!q||fold(r.name).includes(q)));
  if(!groups.length)container.append(textNode('p','note directory-empty',t('No groups found')));
  for(const g of groups){
   const row=directoryButton('','directory-department');row.dataset.directoryTarget='group:'+g.id;
   row.append(icon('group'),textNode('span','directory-person-name',g.name),icon('chevron'));
   row.setAttribute('aria-label',t('Open {name}',{name:g.name}));
   row.onclick=async()=>{try{await refreshRooms();const current=rooms.find(r=>r.id===g.id&&r.kind==='group');if(!current){renderDirectoryUI();return}choose(current)}catch(e){$('contacts-error').textContent=t(e.message)}};
   container.append(row)
  }
  return
 }
 const parentId=current?.id??null;
 const departments=flat?[]:d.departments.filter(p=>q?fold(p.name).includes(q):p.parent_id===parentId);
 const contacts=starred?d.people.filter(p=>d.starredContactIds.includes(p.id)):d.people;
 const memberships=p=>[p.department_id,...(p.secondary_department_ids||[])].filter(Boolean);
 const members=contacts.filter(p=>q?[p.name,p.id,p.job_title,...memberships(p).map(id=>byId.get(id)?.name)].some(value=>fold(value).includes(q)):flat||(parentId===null?!memberships(p).length:memberships(p).includes(parentId)));
 function group(title){
  const section=document.createElement('section');section.className='directory-section';
  section.append(textNode('h2','directory-section-label',t(title)));container.append(section);return section;
 }
 if(departments.length){
  const section=group('Departments');
  for(const dept of departments){
   const name=textNode('span','directory-person-name',dept.name);
   const button=directoryButton('','directory-department');button.dataset.department=dept.id;button.dataset.directoryTarget='department:'+dept.id;
   button.append(icon('group'),name,icon('chevron'));
   button.setAttribute('aria-label',t('Open {name}',{name:dept.name}));
   button.onclick=()=>chooseContactDepartment(dept.id);
   section.append(button);
  }
 }
 if(members.length){
  const section=group('Members');
  for(const p of members){
   const row=document.createElement('div');row.className='directory-person';
   const detail=directoryButton('','directory-person-detail');detail.dataset.directoryTarget='profile:'+p.id;
   detail.setAttribute('aria-label',t('Open {name}',{name:p.name}));
   const department=byId.get(p.department_id),meta=[p.job_title,q||flat?department?.name:null].filter(Boolean);
   const identity=document.createElement('span');identity.className='directory-person-identity';
   identity.append(textNode('strong','directory-person-name',p.name));
   if(meta.length)identity.append(textNode('span','directory-meta',meta.join(' · ')));
   detail.append(makeAvatar(p.id,p.name),identity);
   detail.onclick=()=>openDirectoryProfile(p,department,detail);
   const chat=directoryButton(t('Chat'),'directory-chat subtle-button');chat.dataset.directoryTarget='chat:'+p.id;
   chat.setAttribute('aria-label',t('Chat with {name}',{name:p.name}));chat.onclick=()=>chatWithContact(p,chat);
   row.append(detail,chat);attachDirectoryPreview(row,detail,p,department);section.append(row);
  }
 }
 if(!departments.length&&!members.length){
  const empty=q||allMembers?'No contacts found':starred?'No starred contacts':'No departments or members';
  container.append(textNode('p','note directory-empty',t(empty)));
 }
}
function selectDirectorySection(view){
 organizationDirectory.section=view;organizationDirectory.selected=null;
 $('contact-filter').value='';renderDirectoryUI();$('contact-directory').scrollTop=0;
 $('directory-title').focus({preventScroll:true});
}
function initStarredContactsSettings(){
 const settings=$('settings-dialog'),workspace=$('mobile-inbox').closest('.settings-row').previousElementSibling;
 const heading=settings.querySelector('.dialog-head h2');heading.id='settings-title';settings.setAttribute('aria-labelledby',heading.id);
 const section=textNode('div','settings-section hidden',t('Notifications'));section.dataset.i18n='Notifications';
 const row=document.createElement('div');row.className='settings-row hidden';
 const button=directoryButton(t('View all starred contacts'),'subtle-button');
 button.dataset.i18n='View all starred contacts';row.append(button);
 workspace.before(section,row);
 settings.addEventListener('toggle',()=>{
  const hidden=!organizationDirectory.starredContactsAvailable;
  section.classList.toggle('hidden',hidden);row.classList.toggle('hidden',hidden);
 });
 button.onclick=()=>{
  settings.close();showNavigation('contacts');mountOrganizationDirectory();
  selectDirectorySection('starred');loadOrganizationContacts();
 };
}
function renderProfile(){const e=$('rail-profile');if(!person)return;e.replaceChildren(makeAvatar(person.id,person.name));e.title=person.name;e.setAttribute('aria-label',t('Current account')+' — '+person.name);$('profile-menu-identity').replaceChildren(makeAvatar(person.id,person.name),textNode('span','profile-name',person.name));}
function initShellUI(){
 initStarredContactsSettings();
 $('new-chat-close').onclick=()=>closeNewChat();
 $('new-chat-dialog').addEventListener('cancel',()=>{$('chat-error').textContent=''});
 document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#filter-panel,#filter-toggle')){hideFilterPopup()}
 });
}
function closeNewChat(){if($('new-chat-dialog').open)$('new-chat-dialog').close();$('chat-error').textContent=''}
