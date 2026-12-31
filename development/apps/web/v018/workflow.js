// Independent interaction rules informed by documented Messenger behavior.
const workflowModes=['all','unread','mentions','group','direct','flagged','pinned','muted','archived'];
const legacyWorkflowOrder=['all','unread','direct','group','pinned','muted','mentions','archived'];
const workflowIcons={all:'chat-circle',unread:'unread-chat',direct:'member',group:'group',flagged:'flag',pinned:'pin',muted:'mute',mentions:'mention',archived:'archive'};
const defaultWorkflow=()=>({alignment:'left',entry:'previous',send:'enter',feed:'full',feedWidth:166,order:[...workflowModes],disabled:[],labelsOpen:true});
let workflowPrefs=defaultWorkflow(),roomAnchors={},entryPending=false,entryReadSeq=0,filterEditDraft=null,hoverFilterTimer=null,anchorTimer=null;
let workflowSyncEnabled=false,workflowSyncBusy=false,workflowSyncVersion=-1,workflowPending={},legacyWorkflowImport=null;
let feedDragPreview=null;
function workflowKey(suffix){return 'dice.ui.workflow.'+person.id+'.'+suffix}
function loadWorkflowPreferences(){
 workflowPrefs=defaultWorkflow();roomAnchors={};workflowPending={};legacyWorkflowImport=null;workflowSyncVersion=-1;
 if(person){try{
  const local=localStorage.getItem(workflowKey('prefs'));
  const d=JSON.parse(local||'{}');
  for(const [k,values] of [['alignment',['left','split']],['entry',['previous','latest']],['send',['enter','modifier-enter']],['feed',['full','icons','hidden']]])if(values.includes(d[k]))workflowPrefs[k]=d[k];
  if(Number.isFinite(d.feedWidth))workflowPrefs.feedWidth=Math.round(Math.max(96,Math.min(240,d.feedWidth)));
  if(typeof d.labelsOpen==='boolean')workflowPrefs.labelsOpen=d.labelsOpen;
  if(Array.isArray(d.order)&&JSON.stringify(d.order)!==JSON.stringify(legacyWorkflowOrder))workflowPrefs.order=['all',...new Set(d.order.filter(x=>workflowModes.includes(x)&&x!=='all')),...workflowModes.filter(x=>x!=='all'&&!d.order.includes(x))];
  if(Array.isArray(d.disabled))workflowPrefs.disabled=[...new Set(d.disabled.filter(x=>x!=='all'&&workflowModes.includes(x)))];
  if(workflowSyncEnabled&&local)legacyWorkflowImport={feed:workflowPrefs.feed,filters:filterPreferences()};
  if(workflowSyncEnabled){
   const pending=JSON.parse(localStorage.getItem(workflowKey('pending-chat-list'))||'{}');
   if(['full','icons','hidden'].includes(pending?.feed))workflowPending.feed=pending.feed;
   const filter=pending?.filters;
   if(filter&&filter.order?.length===workflowModes.length&&filter.order[0]==='all'&&workflowModes.every(mode=>filter.order.includes(mode))&&Array.isArray(filter.disabled)&&
      new Set(filter.disabled).size===filter.disabled.length&&filter.disabled.every(mode=>mode!=='all'&&workflowModes.includes(mode)))workflowPending.filters=filter;
  }
  const a=JSON.parse(localStorage.getItem(workflowKey('anchors'))||'{}');if(a&&typeof a==='object'&&!Array.isArray(a))roomAnchors=a;
 }catch{}}
 applyWorkflowPreferences()
}
function filterPreferences(){return {order:[...workflowPrefs.order],disabled:[...workflowPrefs.disabled]}}
function persistWorkflowPending(){
 if(person)try{
  if(Object.keys(workflowPending).length)localStorage.setItem(workflowKey('pending-chat-list'),JSON.stringify(workflowPending));
  else localStorage.removeItem(workflowKey('pending-chat-list'));
 }catch{}
}
function saveWorkflowPreferences(syncKey){
 if(person)try{localStorage.setItem(workflowKey('prefs'),JSON.stringify(workflowPrefs))}catch{}
 if(!person||!workflowSyncEnabled||!syncKey)return;
 workflowPending[syncKey]=syncKey==='feed'?workflowPrefs.feed:filterPreferences();
 persistWorkflowPending();synchronizeWorkflowPreferences();
}
function applySyncedWorkflow(result){
 if(result.version<workflowSyncVersion)return;
 workflowSyncVersion=result.version;
 const before=JSON.stringify([workflowPrefs.feed,filterPreferences()]);
 const {feed,filters}={...result.preferences,...workflowPending};
 workflowPrefs.feed=feed;workflowPrefs.order=filters.order;workflowPrefs.disabled=filters.disabled;
 if(before===JSON.stringify([workflowPrefs.feed,filterPreferences()]))return;
 saveWorkflowPreferences();
 applyWorkflowPreferences();
 if(!$('app').classList.contains('hidden'))renderRooms();
}
async function synchronizeWorkflowPreferences(){
 if(!person||!workflowSyncEnabled||workflowSyncBusy)return;
 workflowSyncBusy=true;
 const session=token;
 try{
  let fetched=false;
  if(legacyWorkflowImport){
   const saved=await api('/api/me/chat-list','POST',{initialize:true,changes:legacyWorkflowImport});
   if(session!==token)return;
   legacyWorkflowImport=null;fetched=true;applySyncedWorkflow(saved);
  }
  while(Object.keys(workflowPending).length){
   const submitted={...workflowPending};
   const saved=await api('/api/me/chat-list','POST',{changes:submitted});
   if(session!==token)return;
   for(const [key,value] of Object.entries(submitted))if(workflowPending[key]===value)delete workflowPending[key];
   persistWorkflowPending();fetched=true;applySyncedWorkflow(saved);
  }
  if(!fetched){
   const current=await api('/api/me/chat-list');
   if(session===token)applySyncedWorkflow(current);
  }
 }catch{
  // Pending choices remain on this browser and retry on the next account wake-up.
 }finally{
  workflowSyncBusy=false;
 }
}
function activeFilters(){return [...workflowPrefs.order.filter(m=>!workflowPrefs.disabled.includes(m)),...personalLabels.map(x=>labelMode(x.id))]}
function effectiveFeed(){return innerWidth>=1000&&$('app').dataset.nav!=='contacts'?workflowPrefs.feed:'hidden'}
function applyWorkflowPreferences(){
 const app=$('app'),mode=feedDragPreview?.mode??workflowPrefs.feed,width=feedDragPreview?.width??workflowPrefs.feedWidth;app.dataset.feed=mode;app.style.setProperty('--dice-feed-preference',width+'px');
 $('timeline').dataset.alignment=workflowPrefs.alignment;
 $('ui-alignment').value=workflowPrefs.alignment;$('ui-entry-position').value=workflowPrefs.entry;$('ui-send-key').value=workflowPrefs.send;$('ui-feed-mode').value=workflowPrefs.feed;
 const wide=innerWidth>=1000&&app.dataset.nav!=='contacts';
 const shown=wide&&mode!=='hidden';
 $('filter-toggle').setAttribute('aria-expanded',String(shown||!$('filter-panel').classList.contains('hidden')));
 const anchor=$(shown?'feed-toggle-anchor':'list-toggle-anchor');if($('filter-toggle').parentElement!==anchor)anchor.append($('filter-toggle'));
 iconButton($('filter-toggle'),shown?'filter-collapse':'filter-expand',wide?(shown?'Hide filters':'Show filters'):'Chat filter');
 $('feed-divider').setAttribute('aria-valuemin','0');$('feed-divider').setAttribute('aria-valuemax','240');$('feed-divider').setAttribute('aria-valuenow',String(shown?(mode==='icons'?48:width):0));
 if(typeof applyPanels==='function'&&!app.classList.contains('hidden'))applyPanels();
}
function setWorkflowPreference(k,v){
 workflowPrefs[k]=v;saveWorkflowPreferences(k==='feed'?'feed':undefined);applyWorkflowPreferences();
 if(person){renderWorkflowFilters();if(k==='alignment')saveRoomAnchor()}
}
function hideFilterPopup(){
 clearTimeout(hoverFilterTimer);$('filter-panel').classList.add('hidden');applyWorkflowPreferences()
}
function showFilterPopup(){
 clearTimeout(hoverFilterTimer);$('filter-panel').classList.remove('hidden');renderWorkflowFilters();$('filter-toggle').setAttribute('aria-expanded','true')
}
function toggleFeed(){
 hideFeedViewMenu();
 if(innerWidth<1000||$('app').dataset.nav==='contacts'){
  if($('filter-panel').classList.contains('hidden'))showFilterPopup();else hideFilterPopup();
 }else{
  hideFilterPopup();setWorkflowPreference('feed',workflowPrefs.feed==='hidden'?'full':'hidden');
 }
}
function renderWorkflowFilters(){
 const selected=$('room-mode').value;
 if(!activeFilters().includes(selected)){$('room-mode').value='all';return renderRooms()}
 for(const id of ['feed-list','filter-panel']){
  const el=$(id),focused=document.activeElement?.dataset?.filter;
  const fragment=document.createDocumentFragment();
  function appendMode(mode){
   const b=document.createElement('button');b.type='button';b.className='feed-filter'+(labelFilter(mode)?' custom-label':'');b.dataset.filter=mode;b.setAttribute('aria-pressed',String(selected===mode));
   const matches=rooms.filter(r=>matchRoomFilter(r,mode));const unread=mode==='flagged'?0:matches.reduce((a,r)=>a+(r.unread||Number(!!r.marked_unread)),0);
   b.title=labelName(mode);b.setAttribute('aria-label',labelName(mode)+(unread?' ('+unread+')':''));
   b.classList.toggle('has-unread',unread>0);b.append(icon(labelFilter(mode)?'tag':workflowIcons[mode]||'flag'),textNode('span','feed-label',labelName(mode)));
   if(unread)b.append(textNode('span','feed-unread',unread>99?'99+':unread));
   b.onclick=()=>selectRoomFilter(mode);fragment.append(b)
  }
  for(const mode of workflowPrefs.order.filter(m=>!workflowPrefs.disabled.includes(m)))appendMode(mode);
  const section=document.createElement('div');section.className='feed-label-section';
  const toggle=document.createElement('button');toggle.type='button';toggle.className='label-section-toggle';toggle.setAttribute('aria-expanded',String(workflowPrefs.labelsOpen));toggle.append(icon('chevron'),textNode('span','',t('Labels')));toggle.onclick=()=>{workflowPrefs.labelsOpen=!workflowPrefs.labelsOpen;saveWorkflowPreferences();renderWorkflowFilters()};section.append(toggle);
  const manage=id==='feed-list'?$('labels-open'):document.createElement('button');
  if(id!=='feed-list'){manage.type='button';manage.className='icon-button';iconButton(manage,'plus','Manage labels');manage.onclick=()=>{hideFilterPopup();openLabelEditor()}}
  section.append(manage);fragment.append(section);
  if(workflowPrefs.labelsOpen||id==='feed-list'&&effectiveFeed()==='icons')for(const l of personalLabels)appendMode(labelMode(l.id));
  el.replaceChildren(fragment);
  if(focused&&document.activeElement===document.body&&el.offsetParent!==null)el.querySelector('[data-filter="'+focused+'"]')?.focus({preventScroll:true})
 }
}
function changeFilterIndex(step){
 const modes=activeFilters(),i=modes.indexOf($('room-mode').value);
 selectRoomFilter(modes[(Math.max(0,i)+step+modes.length)%modes.length])
}
function jumpUnread(step){
 const list=rooms.filter(r=>r.unread>0||r.marked_unread);if(!list.length||sending)return;
 const i=list.findIndex(r=>r.id===room),next=i<0?(step>0?0:list.length-1):(i+step+list.length)%list.length;
 if(list[next].id===room)return;
 $('room-filter').value='';selectRoomFilter('unread');choose(list[next])
}
function openFilterEditor(){
 filterEditDraft={order:[...workflowPrefs.order],disabled:[...workflowPrefs.disabled]};
 renderFilterEditor();if(!$('filter-edit-dialog').open)$('filter-edit-dialog').showModal()
}
function renderFilterEditor(){
 const list=$('filter-edit-list');list.replaceChildren();
 for(const [i,mode] of filterEditDraft.order.entries()){
  const row=document.createElement('div');row.className='filter-edit-row';row.dataset.mode=mode;
  const label=document.createElement('label'),input=document.createElement('input');input.type='checkbox';input.checked=!filterEditDraft.disabled.includes(mode);input.disabled=mode==='all';
  input.onchange=()=>{filterEditDraft.disabled=input.checked?filterEditDraft.disabled.filter(x=>x!==mode):[...filterEditDraft.disabled,mode]};
  label.append(input,icon(workflowIcons[mode]||'flag'),textNode('span','',labelName(mode)));row.append(label);
  for(const [step,txt] of [[-1,'Move up'],[1,'Move down']]){
   const b=textNode('button','filter-order',step<0?'↑':'↓');b.type='button';b.disabled=i===0||i+step<1||i+step>=filterEditDraft.order.length;b.setAttribute('aria-label',t(txt)+' '+labelName(mode));
   b.onclick=()=>{const a=filterEditDraft.order;[a[i],a[i+step]]=[a[i+step],a[i]];renderFilterEditor()};row.append(b);
  }
  row.draggable=mode!=='all';
  row.ondragstart=e=>{e.dataTransfer.setData('text/plain',mode);e.dataTransfer.effectAllowed='move'};
  row.ondragover=e=>{if(i>0)e.preventDefault()};
  row.ondrop=e=>{e.preventDefault();const from=filterEditDraft.order.indexOf(e.dataTransfer.getData('text/plain'));if(i>0&&from>0&&from!==i){const a=filterEditDraft.order;a.splice(i,0,a.splice(from,1)[0]);renderFilterEditor()}};
  list.append(row)
 }
}
function shouldSendKey(e){
 if(e.key!=='Enter'||e.shiftKey||e.altKey||e.isComposing||e.keyCode===229||!matchMedia('(pointer: fine)').matches)return false;
 return workflowPrefs.send==='modifier-enter'?(e.ctrlKey||e.metaKey):(!e.ctrlKey&&!e.metaKey);
}
function saveRoomAnchor(){
 if(dedicatedChatId||!person||!room||entryPending||$('app').classList.contains('rooms-open')||document.querySelector('.chat').offsetParent===null)return;
 const el=$('timeline'),top=el.getBoundingClientRect().top;
 const item=[...rendered.values()].find(x=>!x.m.hidden&&x.block.getBoundingClientRect().bottom>top+1);
 if(!item)return;
 roomAnchors[room]={id:item.m.id,offset:item.block.getBoundingClientRect().top-top,bottom:atEnd(),updated:Date.now()};
 const entries=Object.entries(roomAnchors).sort((a,b)=>(b[1]?.updated||0)-(a[1]?.updated||0)).slice(0,100);
 roomAnchors=Object.fromEntries(entries);
 try{localStorage.setItem(workflowKey('anchors'),JSON.stringify(roomAnchors))}catch{}
}
function prepareRoomEntry(r){entryPending=true;entryReadSeq=r.last_read||0;$('timeline').querySelector('.unread-marker')?.remove()}
function moveToAnchor(el,item,offset=8){el.scrollTop+=item.block.getBoundingClientRect().top-el.getBoundingClientRect().top-offset}
function positionInitialHistory(){
 if(!entryPending)return false;
 const el=$('timeline');entryPending=false;
 const unread=[...rendered.values()].find(x=>!x.m.hidden&&!x.m.recalled&&x.m.sender_id!==person.id&&x.m.seq>entryReadSeq);
 if(workflowPrefs.entry==='previous'&&unread){
  const marker=textNode('div','unread-marker',t('New messages'));marker.dataset.i18n='New messages';unread.block.before(marker);
  el.scrollTop+=marker.getBoundingClientRect().top-el.getBoundingClientRect().top-6;
 }else if(workflowPrefs.entry==='previous'&&roomAnchors[room]&&!roomAnchors[room].bottom){
  const a=roomAnchors[room],item=rendered.get(a.id);
  if(item&&!item.m.hidden&&Number.isFinite(a.offset))moveToAnchor(el,item,a.offset);else el.scrollTop=el.scrollHeight;
 }else el.scrollTop=el.scrollHeight;
 return true
}
function initWorkflow(){
 for(const [id,key] of [['ui-alignment','alignment'],['ui-entry-position','entry'],['ui-send-key','send'],['ui-feed-mode','feed']])$(id).onchange=e=>setWorkflowPreference(key,e.target.value);
 $('filter-toggle').onclick=toggleFeed;
 $('filter-toggle').addEventListener('pointerenter',()=>{if(innerWidth>=1000&&matchMedia('(pointer: fine)').matches){if(effectiveFeed()==='hidden')hoverFilterTimer=setTimeout(showFilterPopup,250);else hoverFilterTimer=setTimeout(showFeedViewMenu,450)}});
 for(const id of ['filter-toggle','filter-panel'])$(id).addEventListener('pointerleave',e=>{if(!e.relatedTarget?.closest?.('#filter-toggle,#filter-panel,#feed-view-menu')){clearTimeout(hoverFilterTimer);hoverFilterTimer=setTimeout(()=>{hideFilterPopup();hideFeedViewMenu()},250)}});
 $('filter-panel').addEventListener('pointerenter',()=>clearTimeout(hoverFilterTimer));
 $('feed-view-menu').addEventListener('pointerenter',()=>clearTimeout(hoverFilterTimer));$('feed-view-menu').addEventListener('pointerleave',e=>{if(!e.relatedTarget?.closest?.('#filter-toggle,#feed-view-menu'))hideFeedViewMenu()});
 $('feed-edit').onclick=openFilterEditor;$('filter-edit-close').onclick=()=>$('filter-edit-dialog').close();
 $('filter-reset').onclick=()=>{filterEditDraft={order:[...workflowModes],disabled:[]};renderFilterEditor()};
 $('filter-edit-save').onclick=()=>{workflowPrefs.order=filterEditDraft.order;workflowPrefs.disabled=filterEditDraft.disabled;saveWorkflowPreferences('filters');$('filter-edit-dialog').close();if(!activeFilters().includes($('room-mode').value))$('room-mode').value='all';renderRooms()};
 $('filter-edit-dialog').addEventListener('close',()=>{filterEditDraft=null});
 const divider=$('feed-divider');let drag=null;
 divider.addEventListener('pointerdown',e=>{
  if(e.button!==0||drag)return;
  drag={x:e.clientX,width:$('feed-column').getBoundingClientRect().width,id:e.pointerId,moved:false};
  divider.setPointerCapture(e.pointerId);divider.classList.add('dragging');e.preventDefault()
 });
 divider.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!drag.moved&&Math.abs(e.clientX-drag.x)<3)return;
  drag.moved=true;drag.target=drag.width+e.clientX-drag.x;
  feedDragPreview={mode:'full',width:Math.max(96,Math.min(240,drag.target))};applyWorkflowPreferences()
 });
 const finish=(e,commit)=>{
  if(!drag||e.pointerId!==drag.id)return;
  const completed=drag;drag=null;feedDragPreview=null;divider.classList.remove('dragging');
  if(commit&&completed.moved){
   const width=completed.target;workflowPrefs.feed=width<28?'hidden':width<84?'icons':'full';
   if(workflowPrefs.feed==='full')workflowPrefs.feedWidth=Math.round(Math.max(96,Math.min(240,width)));
   saveWorkflowPreferences('feed')
  }
  applyWorkflowPreferences();
  if(workflowPrefs.feed==='hidden')$('filter-toggle').focus();
 };
 divider.addEventListener('pointerup',e=>finish(e,true));
 divider.addEventListener('pointercancel',e=>finish(e,false));
 divider.addEventListener('lostpointercapture',e=>finish(e,false));
 divider.addEventListener('keydown',e=>{
  if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();
  if(e.key==='Home'){workflowPrefs.feedWidth=166;setWorkflowPreference('feed','full');return}
  if(workflowPrefs.feed==='icons'){
   setWorkflowPreference('feed',e.key==='ArrowLeft'?'hidden':'full');
   if(workflowPrefs.feed==='hidden')$('filter-toggle').focus();return
  }
  if(e.key==='ArrowLeft'&&workflowPrefs.feedWidth<=96){setWorkflowPreference('feed','icons');return}
  workflowPrefs.feedWidth=Math.max(96,Math.min(240,workflowPrefs.feedWidth+(e.key==='ArrowRight'?12:-12)));setWorkflowPreference('feed','full')
 });
 document.addEventListener('keydown',e=>{
  if(!person||e.defaultPrevented||e.isComposing||e.keyCode===229||!(e.metaKey||e.ctrlKey)||e.altKey||document.querySelector('dialog[open]'))return;
  if(!e.shiftKey&&e.key.toLowerCase()==='g'){e.preventDefault();showNavigation('messages');toggleFeed()}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();showNavigation('messages');const step=e.key==='ArrowDown'?1:-1;if(e.shiftKey)jumpUnread(step);else changeFilterIndex(step)
  }
 });
 const timeline=$('timeline');
 const noteTimelineInput=(e,scrollIntent=false,increment=true)=>{
  const visit=windowVisit;if(!visit)return;
  if(increment)visit.userMoveSerial++;
  if(!scrollIntent)return;
  visit.edgeInputPending=true;clearTimeout(visit.edgeInputTimer);
  visit.edgeInputTimer=setTimeout(()=>{if(visit===windowVisit)visit.edgeInputPending=false},350);
 };
 document.addEventListener('wheel',e=>{
  const bounds=timeline.getBoundingClientRect(),inside=e.target===timeline||timeline.contains(e.target);
  const over=e.clientX>=bounds.left&&e.clientX<=bounds.right&&e.clientY>=bounds.top&&e.clientY<=bounds.bottom;
  if(inside||over)noteTimelineInput(e,true);
 },{capture:true,passive:true});
 timeline.addEventListener('touchstart',e=>noteTimelineInput(e),{passive:true});
 timeline.addEventListener('touchmove',e=>noteTimelineInput(e,true),{passive:true});
 timeline.addEventListener('pointerdown',e=>{
  noteTimelineInput(e);
  const bounds=timeline.getBoundingClientRect();
  if(e.target===timeline&&e.clientX>=bounds.right-18)noteTimelineInput(e,true,false);
 },{passive:true});
 timeline.addEventListener('keydown',e=>noteTimelineInput(e,['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(e.key)),{passive:true});
 timeline.addEventListener('scroll',()=>{
  clearTimeout(anchorTimer);anchorTimer=setTimeout(saveRoomAnchor,180);
  const visit=windowVisit;
  if(visit?.positionPending&&visit.anchorIntent?.userMoveSerial!==visit.userMoveSerial)
   visit.anchorIntent=captureBoundedAnchorIntent(visit);
  if(!visit?.edgeInputPending)return;
  visit.edgeInputPending=false;clearTimeout(visit.edgeInputTimer);
  if(!visit.positionPending){
   const view=visit.controller?.view();
   if(view?.status==='ready'&&!view.hasNewer&&atEnd()){
    visit.tailFollowBlocked=false;visit.explicitTailMoveSerial=visit.userMoveSerial;
   }
   const edge=timeline.scrollTop<140?'before':timeline.scrollHeight-timeline.scrollTop-timeline.clientHeight<140?'after':null;
   if(edge)void boundedPosition(edge);
  }
 });
 window.addEventListener('pagehide',saveRoomAnchor);window.addEventListener('resize',()=>{hideFilterPopup();applyWorkflowPreferences()});
 applyWorkflowPreferences()
}
