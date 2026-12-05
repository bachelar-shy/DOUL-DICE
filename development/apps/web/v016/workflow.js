// Independent interaction rules informed by documented Messenger behavior.
const workflowModes=['all','unread','direct','group','pinned','muted','mentions','archived'];
const workflowIcons={all:'messages',unread:'clock',direct:'member',group:'group',pinned:'pin',muted:'mute',mentions:'mention',archived:'messages'};
const defaultWorkflow=()=>({alignment:'left',entry:'previous',send:'enter',feed:'full',feedWidth:132,order:[...workflowModes],disabled:[]});
let workflowPrefs=defaultWorkflow(),roomAnchors={},entryPending=false,entryReadSeq=0,filterEditDraft=null,hoverFilterTimer=null,anchorTimer=null;
function workflowKey(suffix){return 'dice.ui.workflow.'+person.id+'.'+suffix}
function loadWorkflowPreferences(){
 workflowPrefs=defaultWorkflow();roomAnchors={};
 if(person){try{
  const d=JSON.parse(localStorage.getItem(workflowKey('prefs'))||'{}');
  for(const [k,values] of [['alignment',['left','split']],['entry',['previous','latest']],['send',['enter','modifier-enter']],['feed',['full','icons','hidden']]])if(values.includes(d[k]))workflowPrefs[k]=d[k];
  if(Number.isFinite(d.feedWidth))workflowPrefs.feedWidth=Math.round(Math.max(96,Math.min(240,d.feedWidth)));
  if(Array.isArray(d.order))workflowPrefs.order=['all',...new Set(d.order.filter(x=>workflowModes.includes(x)&&x!=='all')),...workflowModes.filter(x=>x!=='all'&&!d.order.includes(x))];
  if(Array.isArray(d.disabled))workflowPrefs.disabled=d.disabled.filter(x=>x!=='all'&&workflowModes.includes(x));
  const a=JSON.parse(localStorage.getItem(workflowKey('anchors'))||'{}');if(a&&typeof a==='object'&&!Array.isArray(a))roomAnchors=a;
 }catch{}}
 applyWorkflowPreferences()
}
function saveWorkflowPreferences(){if(person)try{localStorage.setItem(workflowKey('prefs'),JSON.stringify(workflowPrefs))}catch{}}
function activeFilters(){return [...workflowPrefs.order.filter(m=>!workflowPrefs.disabled.includes(m)),...personalLabels.map(x=>labelMode(x.id))]}
function effectiveFeed(){return innerWidth>=1000&&$('app').dataset.nav!=='contacts'?workflowPrefs.feed:'hidden'}
function applyWorkflowPreferences(){
 const app=$('app');app.dataset.feed=workflowPrefs.feed;app.style.setProperty('--dice-feed-preference',workflowPrefs.feedWidth+'px');
 $('timeline').dataset.alignment=workflowPrefs.alignment;
 $('ui-alignment').value=workflowPrefs.alignment;$('ui-entry-position').value=workflowPrefs.entry;$('ui-send-key').value=workflowPrefs.send;$('ui-feed-mode').value=workflowPrefs.feed;
 const wide=innerWidth>=1000&&app.dataset.nav!=='contacts';
 const shown=wide&&workflowPrefs.feed!=='hidden';
 $('filter-toggle').setAttribute('aria-expanded',String(shown||!$('filter-panel').classList.contains('hidden')));
 iconButton($('filter-toggle'),'filter',wide?(shown?'Hide filters':'Show filters'):'Chat filter');
 $('feed-divider').setAttribute('aria-valuemin','0');$('feed-divider').setAttribute('aria-valuemax','240');$('feed-divider').setAttribute('aria-valuenow',String(shown?(workflowPrefs.feed==='icons'?48:workflowPrefs.feedWidth):0));
 if(typeof applyPanels==='function'&&!app.classList.contains('hidden'))applyPanels();
}
function setWorkflowPreference(k,v){
 workflowPrefs[k]=v;saveWorkflowPreferences();applyWorkflowPreferences();
 if(person){renderWorkflowFilters();if(k==='alignment')saveRoomAnchor()}
}
function hideFilterPopup(){
 clearTimeout(hoverFilterTimer);$('filter-panel').classList.add('hidden');applyWorkflowPreferences()
}
function showFilterPopup(){
 clearTimeout(hoverFilterTimer);$('filter-panel').classList.remove('hidden');renderWorkflowFilters();$('filter-toggle').setAttribute('aria-expanded','true')
}
function toggleFeed(){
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
  for(const mode of activeFilters()){
   const b=document.createElement('button');b.type='button';b.className='feed-filter';b.dataset.filter=mode;b.setAttribute('aria-pressed',String(selected===mode));
   const matches=rooms.filter(r=>matchRoomFilter(r,mode));const unread=matches.reduce((a,r)=>a+(r.unread||Number(!!r.marked_unread)),0);
   b.title=labelName(mode);b.setAttribute('aria-label',labelName(mode)+(unread?' ('+unread+')':''));
   b.classList.toggle('has-unread',unread>0);b.append(icon(workflowIcons[mode]||'flag'),textNode('span','feed-label',labelName(mode)));
   if(unread)b.append(textNode('span','feed-unread',unread>99?'99+':unread));
   b.onclick=()=>selectRoomFilter(mode);fragment.append(b);
  }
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
 if(!person||!room||entryPending||$('app').classList.contains('rooms-open')||document.querySelector('.chat').offsetParent===null)return;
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
 $('filter-toggle').addEventListener('pointerenter',()=>{if(innerWidth>=1000&&effectiveFeed()==='hidden'&&matchMedia('(pointer: fine)').matches)hoverFilterTimer=setTimeout(showFilterPopup,250)});
 for(const id of ['filter-toggle','filter-panel'])$(id).addEventListener('pointerleave',e=>{if(!e.relatedTarget?.closest?.('#filter-toggle,#filter-panel')){clearTimeout(hoverFilterTimer);hoverFilterTimer=setTimeout(hideFilterPopup,250)}});
 $('filter-panel').addEventListener('pointerenter',()=>clearTimeout(hoverFilterTimer));
 $('feed-edit').onclick=openFilterEditor;$('filter-edit-close').onclick=()=>$('filter-edit-dialog').close();
 $('filter-reset').onclick=()=>{filterEditDraft={order:[...workflowModes],disabled:[]};renderFilterEditor()};
 $('filter-edit-save').onclick=()=>{workflowPrefs.order=filterEditDraft.order;workflowPrefs.disabled=filterEditDraft.disabled;saveWorkflowPreferences();$('filter-edit-dialog').close();if(!activeFilters().includes($('room-mode').value))$('room-mode').value='all';renderRooms()};
 $('filter-edit-dialog').addEventListener('close',()=>{filterEditDraft=null});
 const divider=$('feed-divider');let drag=null;
 divider.addEventListener('pointerdown',e=>{if(e.button!==0)return;drag={x:e.clientX,width:$('feed-column').getBoundingClientRect().width,id:e.pointerId};divider.setPointerCapture(e.pointerId);divider.classList.add('dragging');e.preventDefault()});
 divider.addEventListener('pointermove',e=>{if(drag&&e.pointerId===drag.id){drag.target=drag.width+e.clientX-drag.x;workflowPrefs.feed='full';workflowPrefs.feedWidth=Math.max(96,Math.min(240,drag.target));applyWorkflowPreferences()}});
 const finish=e=>{if(!drag||e.pointerId!==drag.id)return;const width=drag.target??drag.width;drag=null;divider.classList.remove('dragging');workflowPrefs.feed=width<28?'hidden':width<84?'icons':'full';workflowPrefs.feedWidth=Math.round(Math.max(96,Math.min(240,width)));saveWorkflowPreferences();applyWorkflowPreferences()};
 divider.addEventListener('pointerup',finish);divider.addEventListener('pointercancel',finish);
 divider.addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;e.preventDefault();if(e.key==='Home'){workflowPrefs.feedWidth=132;setWorkflowPreference('feed','full');return}if(e.key==='ArrowLeft'&&workflowPrefs.feedWidth<=96)setWorkflowPreference('feed',workflowPrefs.feed==='icons'?'hidden':'icons');else{workflowPrefs.feedWidth=Math.max(96,Math.min(240,workflowPrefs.feedWidth+(e.key==='ArrowRight'?12:-12)));setWorkflowPreference('feed','full')}});
 document.addEventListener('keydown',e=>{
  if(!person||e.defaultPrevented||e.isComposing||e.keyCode===229||!(e.metaKey||e.ctrlKey)||e.altKey||document.querySelector('dialog[open]'))return;
  if(!e.shiftKey&&e.key.toLowerCase()==='g'){e.preventDefault();showNavigation('messages');toggleFeed()}
  if(['ArrowUp','ArrowDown'].includes(e.key)){
   e.preventDefault();showNavigation('messages');const step=e.key==='ArrowDown'?1:-1;if(e.shiftKey)jumpUnread(step);else changeFilterIndex(step)
  }
 });
 $('timeline').addEventListener('scroll',()=>{clearTimeout(anchorTimer);anchorTimer=setTimeout(saveRoomAnchor,180)});
 window.addEventListener('pagehide',saveRoomAnchor);window.addEventListener('resize',()=>{hideFilterPopup();applyWorkflowPreferences()});
 applyWorkflowPreferences()
}
