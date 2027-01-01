
const $=id=>document.getElementById(id);
let panelPrefs={nav:null,list:null};
let workplaceReturnRoomsOpen=false;
const panelStorage='dice.dev.panel-widths';
try{
  const stored=JSON.parse(localStorage.getItem(panelStorage)||'{}');
  if(stored.expanded>80&&stored.expanded<=360&&Number.isFinite(stored.expanded))panelPrefs.expanded=stored.expanded;
  if(Number.isFinite(stored.nav))panelPrefs.nav=Math.max(48,Math.min(360,stored.nav));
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
  const compact=nav<=80;
  if(shell.dataset.railCompact!==String(compact))shell.dataset.railCompact=String(compact);
  const search=$('rail-search');if(compact)search.setAttribute('aria-label',t('Search'));else search.removeAttribute('aria-label');
  for(const [id,sel,min,max] of [['nav-divider','.rail',48,360],['list-divider','.sidebar',210,680]]){
   const e=$(id);e.setAttribute('aria-valuemin',String(min));e.setAttribute('aria-valuemax',String(max));e.setAttribute('aria-valuenow',String(Math.round(document.querySelector(sel).getBoundingClientRect().width)));
  }
 }
}
function changePanel(pane,width,save){
 const [lo,hi]=pane==='nav'?[48,360]:[210,680];
 panelPrefs[pane]=Math.round(Math.max(lo,Math.min(hi,width)));if(pane==='nav'&&save&&panelPrefs.nav<=72)panelPrefs.nav=48;applyPanels();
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
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;event.preventDefault();
  if(event.key==='Home'){panelPrefs[pane]=null;applyPanels();try{localStorage.setItem(panelStorage,JSON.stringify(panelPrefs))}catch{}}
  else if(event.key==='End')changePanel(pane,pane==='nav'?48:210,true);else {const width=document.querySelector(selector).getBoundingClientRect().width;changePanel(pane,pane==='nav'&&width<=72&&event.key==='ArrowRight'?84:width+(event.key==='ArrowRight'?12:-12),true)}
 });
}
window.addEventListener('resize',applyPanels);
let token='',person,room='',cursor=0,eventCursor=0,generation=0,syncing=false,sending=false;
let rooms=[],reply=null,readers=[],lastRead=0,people=[],loginBusy=false,loginMode="fixture";
let queued={},outboxReady=true;
const drafts=new Map(),rendered=new Map(),renderedReplies=new Map(),admittedOperations=new Set(),outboxErrors=new Map(),localRoomOperations=new Map();
let lastRenderedItem=null;
// Keep the existing bearer session only for this origin/tab. Never retain a
// password or extend the server's expiry; every restoration is reauthorized.
const webSessionKey='dice.web.session.v1';
// Import maps handle JS modules. Dynamic styles need the document's own
// immutable URL map; legacy pages deliberately retain the original path.
function versionedStaticUiPath(path){
 const node=document.getElementById('dice-ui-assets');
 if(!node)return path;
 const map=JSON.parse(node.textContent);
 const target=Object.hasOwn(map,path)?map[path]:null;
 if(typeof target!=='string'||!target.startsWith(path+'?sha256=')||!/^[0-9a-f]{64}$/.test(target.slice(path.length+8)))throw Error('Unknown versioned static asset');
 return target;
}
const initialSessionQuery=new URLSearchParams(location.search);
// The sign-in form is hidden in the initial HTML, including before scripts
// and API requests finish. Only reveal it if authentication cannot resume.
function finishWebStartup(showLogin=false){
 $('session-startup')?.classList.add('hidden');
 if(showLogin&&$('app').classList.contains('hidden')){$('login').hidden=false;$('login').classList.remove('hidden')}
}
const validAccessToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
function savedWebSession(){try{const value=sessionStorage.getItem(webSessionKey);return validAccessToken(value)?value:''}catch{return ''}}
function saveWebSession(value){if(loginMode==='pilot'&&validAccessToken(value))try{sessionStorage.setItem(webSessionKey,value)}catch{}}
function clearSavedWebSession(){try{sessionStorage.removeItem(webSessionKey)}catch{}}
const logoutSyncKey='dice.auth.logout.v1';
function clearAttendanceSession(){
 try{sessionStorage.removeItem('dice.attendance.handoff');sessionStorage.removeItem('dice.attendance.session.v1')}catch{}
}
function broadcastLogout(id){
 if(!id)return;
 try{localStorage.setItem(logoutSyncKey,JSON.stringify({id,at:Date.now(),n:Math.random().toString(36).slice(2)}))}catch{}
}
function invalidateWebSession(requestToken,{reload=true,broadcast=false}={}){
 if(!requestToken||requestToken!==token)return;
 const activeId=person?.id;
 generation++;endWindowSession();
 destroyAppShortcuts();
 clearSavedWebSession();clearAttendanceSession();clearRenderedState();$('timeline')?.replaceChildren();token='';
 if(broadcast&&activeId)broadcastLogout(activeId);
 if(reload&&person&&!$('app').classList.contains('hidden'))location.reload()
}
window.addEventListener('storage',event=>{
 if(event.key!==logoutSyncKey||!event.newValue||!token||!person?.id)return;
 try{const data=JSON.parse(event.newValue);if(data?.id===person.id)invalidateWebSession(token)}catch{}
});
async function api(path,method='GET',data,options={}){
  const requestToken=token;
  const r=await fetch(path,{method,...(options.signal?{signal:options.signal}:{}),headers:{...(requestToken?{Authorization:'Bearer '+requestToken}:{}),...(data?{'Content-Type':'application/json'}:{}),...(options.idempotencyKey?{'Idempotency-Key':options.idempotencyKey}:{})},...(data?{body:JSON.stringify(data)}:{})});
  if(r.status===401)invalidateWebSession(requestToken);
  const j=await r.json();if(!r.ok)throw Object.assign(Error(j.error||'Request failed'),{status:r.status});return j;
}
// Operation-keyed durable admission. The first active
// operation per target is shown on reload; subsequent operations follow.
function queueDB(){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('dice.research.outbox.v1',2);
  req.onupgradeneeded=()=>{
   const db=req.result,tx=req.transaction;
   const store=db.createObjectStore('operations',{keyPath:'order',autoIncrement:true});
   store.createIndex('operation',['account','kind','target','operation'],{unique:true});
   if(db.objectStoreNames.contains('pending')){
    const cursor=tx.objectStore('pending').openCursor();
    cursor.onsuccess=()=>{
     const c=cursor.result;
     if(c){const v=c.value;if(v.payload?.client_id)store.add({...v,operation:v.payload.client_id});else{tx.abort();return}c.continue()}
     else db.deleteObjectStore('pending');
    };
   }
  };
  req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
  req.onblocked=()=>reject(Error('Outbox migration blocked'));
 });
}
async function queueOp(action,kind,target,payload,targetRoom=null){
 const account=person?.id;if(!account)throw Error('No active account');
 const db=await queueDB();
 try{
  return await new Promise((resolve,reject)=>{
   const tx=db.transaction('operations',['load','inspect'].includes(action)?'readonly':'readwrite',{durability:'strict'}),store=tx.objectStore('operations');
   let result,reason;
   tx.oncomplete=()=>resolve(result);
   tx.onerror=e=>{reason=reason||e.target.error||tx.error};
   tx.onabort=()=>reject(reason||tx.error||Error('Queue transaction aborted'));
   const all=store.getAll();
   all.onsuccess=()=>{
    const rows=all.result.filter(x=>x.account===account);
    if(['load','inspect'].includes(action)){result=rows.filter(x=>action==='inspect'||!x.blocked);return}
    if(action==='import-legacy'){
     for(const entry of payload){
      const existing=rows.find(x=>x.kind==='room'&&x.target===entry.target&&x.operation===entry.payload.client_id);
      if(existing){if(JSON.stringify(existing.payload)!==JSON.stringify(entry.payload)){reason=Error('Legacy outbox conflict');tx.abort();return}}
      else store.add({account,kind:'room',target:entry.target,room:entry.target,operation:entry.payload.client_id,payload:entry.payload,blocked:true,reason:'legacy-membership-unknown'});
     }
     return;
    }
    const matching=rows.filter(x=>x.kind===kind&&x.target===target),old=matching.find(x=>x.operation===payload?.client_id);
    if(action==='put'){
     if(!payload?.client_id){reason=Error('Missing operation identifier');tx.abort();return}
     if(matching.some(x=>x.blocked&&x.reason==='target-unavailable'&&x.payload.membership_epoch===payload.membership_epoch)&&!old){reason=Error('Pending operation is blocked');tx.abort();return}
     if(old){
      if(old.blocked){reason=Error('Pending operation is blocked');tx.abort();return}
      if(JSON.stringify(old.payload)!==JSON.stringify(payload)){reason=Error('Pending operation payload conflict');tx.abort();return}
     }else store.add({account,kind,target,operation:payload.client_id,payload,...(targetRoom?{room:targetRoom}:{})});
    }else if(action==='block-room'){
     result=[];
     for(const row of rows){
      const matchesRoom=row.kind==='room'&&row.target===target;
      const matchesThread=row.kind==='thread'&&(row.room===target||payload.has(row.target));
      if(matchesRoom||matchesThread){
       if(!row.blocked)store.put({...row,blocked:true,reason:'target-unavailable'});
       if(matchesThread)result.push(row.target);
      }
     }
    }else if(action==='block'){
     for(const r of matching)if(!r.blocked)store.put({...r,blocked:true,reason:'target-unavailable'});
    }else if(action==='block-operation'&&old){store.put({...old,blocked:true,reason:'operation-rejected'})}
    else if(action==='discard-blocked'&&old&&old.blocked)store.delete(old.order);
    else if(action==='delete'&&old&&!old.blocked)store.delete(old.order);
   };
  });
 }finally{db.close()}
}
function saveQueue(){}
async function nextPending(kind,target){
 return (await queueOp('load')).find(x=>x.kind===kind&&x.target===target)?.payload;
}
async function importLegacyQueue(){
 const key='dice.dev.queue.'+person.id,raw=sessionStorage.getItem(key);
 if(raw===null)return;
 const old=JSON.parse(raw);
 if(!old||typeof old!=='object'||Array.isArray(old))throw Error('Legacy outbox invalid');
 const entries=Object.entries(old).map(([target,payload])=>{
  if(!/^[a-z0-9-]+$/.test(target)||!payload||typeof payload.client_id!=='string'||typeof payload.text!=='string')throw Error('Legacy outbox invalid');
  return {target,payload};
 });
 await queueOp('import-legacy',null,null,entries);
 // Only clear the previous store after the durable transaction commits.
 sessionStorage.removeItem(key);
}
async function loadQueue(targetRoom=null){
 await importLegacyQueue();
 queued={};threadPending.clear();
 for(const item of await queueOp('load')){
  if(!item.payload.membership_epoch){await queueOp('block-operation',item.kind,item.target,item.payload);continue}
  if(targetRoom&&!(item.kind==='room'&&item.target===targetRoom))continue;
  admittedOperations.add(item.operation);
  if(item.kind==='room'&&!queued[item.target])queued[item.target]=item.payload;
  if(item.kind==='thread'&&!threadPending.has(item.target))threadPending.set(item.target,item.payload);
 }
}
async function persistPending(kind,target,payload,targetRoom=null){
 try{
  await queueOp('put',kind,target,payload,targetRoom);
  admittedOperations.add(payload.client_id);
  void updateOutboxReview().catch(()=>{});
 }catch(error){
  if(error?.name==='QuotaExceededError'&&!admittedOperations.has(payload.client_id)){
   throw Object.assign(Error('Local outbox storage is full. Keep this draft and free up storage.'),{admissionRejected:true});
  }
  throw error;
 }
}
async function clearPending(kind,target,payload){
 await queueOp('delete',kind,target,payload);
 admittedOperations.delete(payload.client_id);
 void updateOutboxReview().catch(()=>{});
}
// An authorized server projection confirms a send even when another tab
// delivered it or the initial POST response was lost.
async function reconcileConfirmedOperation(kind,target,accepted){
 const main=kind==='room',current=()=>main?queued[target]:threadPending.get(target);
 const busy=()=>main?sending:threadSending;
 const operation=current(),account=person?.id,session=token;
 if(!operation||!account||busy()||accepted?.sender_id!==account||accepted.client_id!==operation.client_id)return;
 await clearPending(kind,target,operation);
 const following=await nextPending(kind,target);
 if(person?.id!==account||session!==token||busy()||current()?.client_id!==operation.client_id)return;
 if(main){
  delete queued[target];
  if(following)queued[target]=following;
  outboxErrors.delete(target);
  if(localRoomOperations.get(target)===operation.client_id){
   localRoomOperations.delete(target);
   drafts.delete(target);fileDrafts.delete(target);formatDrafts.delete(target);mentionDrafts.delete(target);
  }
  if(room===target){
   if($('text').value===operation.text){
    $('text').value=following?.text??drafts.get(target)?.text??'';
    reply=following?null:drafts.get(target)?.reply??null;
   }
   updateComposer();saveDrafts();
  }
  return;
 }
 threadPending.delete(target);
 if(following)threadPending.set(target,following);
 if(localThreadOperations.get(target)===operation.client_id){
  localThreadOperations.delete(target);threadDrafts.delete(target);
 }
 if(threadRoot===target){
  if($('thread-text').value===operation.text)$('thread-text').value=following?.text??threadDrafts.get(target)??'';
  $('thread-text').readOnly=!!following;syncThreadShareControl(following,true);
  $('thread-error').textContent='';
 }
}

async function sendPending(kind,target,payload,path){
 const account=person?.id,sessionToken=token;
 if(!account||!navigator.locks)throw Error('Durable send unavailable');
 const targetRoom=kind==='room'?target:path.match(/^\/api\/rooms\/([a-z0-9-]+)\/messages\//)?.[1];
 if(!targetRoom)throw Error('Invalid target');
 // Bind to the last observed membership when this operation is first admitted.
 // Legacy durable records lacking an epoch must not silently acquire a new one.
 const known=(await queueOp('inspect')).find(x=>x.kind===kind&&x.target===target&&x.operation===payload.client_id);
 if(known&&!known.payload.membership_epoch){
  await queueOp('block-operation',kind,target,payload);throw Error('Membership unknown; review pending message');
 }
 if(!payload.membership_epoch){
  const observed=rooms.find(x=>x.id===targetRoom)?.membership_epoch;
  if(!observed)throw Error('Membership unknown; review pending message');
  payload.membership_epoch=observed;
 }
 await persistPending(kind,target,payload,targetRoom);
 return navigator.locks.request('dice.research.send:'+JSON.stringify([account,kind,target]),{mode:'exclusive'},async()=>{
  if(person?.id!==account||token!==sessionToken)throw Error('Session changed');
  let result;
  // Only drain the durable prefix through the explicitly requested operation.
  for(let attempt=0;attempt<64;attempt++){
   if(person?.id!==account||token!==sessionToken)throw Error('Session changed');
   const rows=await queueOp('inspect'),matching=rows.filter(x=>x.kind===kind&&x.target===target);
   if(matching.some(x=>x.blocked&&x.operation===payload.client_id))throw Error('Pending operation is blocked');
   const requested=matching.find(x=>x.operation===payload.client_id);
   const head=requested?matching.find(x=>!x.blocked):null;
   const operation=head?.payload||payload;
   // No new POST until room access and thread availability are rechecked.
   const membership=await api('/api/rooms');
   if(!membership.rooms.some(x=>x.id===targetRoom)){
    await queueOp('block',kind,target);throw Error('Pending operation is blocked');
   }
   if(!operation.membership_epoch||membership.rooms.find(x=>x.id===targetRoom)?.membership_epoch!==operation.membership_epoch){
    await queueOp('block-operation',kind,target,operation);throw Error('Membership changed; review pending message');
   }
   if(kind==='thread'){
    try{await api(path)}catch(e){
     if([403,404,409].includes(e.status)){await queueOp('block',kind,target);throw Error('Pending operation is blocked')}
     throw e;
    }
   }
   if(person?.id!==account||token!==sessionToken)throw Error('Session changed');
   const check=await queueOp('inspect');
   if(check.some(x=>x.kind===kind&&x.target===target&&x.operation===operation.client_id&&x.blocked))throw Error('Pending operation is blocked');
   try{result=await api(path,'POST',operation)}
   catch(e){
    if(e.message==='Membership changed; review pending message')await queueOp('block-operation',kind,target,operation);
    else if(e.status===403||e.status===404)await queueOp('block',kind,target);
    else if(e.status===409&&kind==='thread')await queueOp('block',kind,target);
    throw e;
   }
   if(person?.id!==account||token!==sessionToken)throw Error('Session changed');
   await clearPending(kind,target,operation);
   if(operation.client_id===payload.client_id)return result;
  }
  throw Error('Queue drain limit reached');
 });
}
let autoRetryEnabled=false,autoRetryRunning=false;
async function resumeActiveQueue(){
 if(!autoRetryEnabled||!outboxReady||autoRetryRunning||!person||!room||!navigator.onLine)return;
 const account=person.id,session=token,r=room,root=threadRoot,epoch=rooms.find(item=>item.id===room)?.membership_epoch,visitGeneration=generation;
 autoRetryRunning=true;
 try{
  for(let n=0;n<8;n++){
   if(person?.id!==account||token!==session||room!==r||generation!==visitGeneration||rooms.find(item=>item.id===r)?.membership_epoch!==epoch||!navigator.onLine)break;
   const pending=queued[r];
   if(pending&&!sending){
    const durable=(await queueOp('load')).some(x=>x.kind==='room'&&x.target===r&&x.operation===pending.client_id);
    if(!durable)break;
    await $('form').onsubmit({preventDefault(){}});
    if(queued[r]?.client_id===pending.client_id)break;
    continue;
   }
   if(root&&root===threadRoot&&!threadSending&&threadPending.has(root)){
    const p=threadPending.get(root);
    const durable=(await queueOp('load')).some(x=>x.kind==='thread'&&x.target===root&&x.room===r&&x.operation===p.client_id&&x.payload?.membership_epoch===epoch);
    if(person?.id!==account||token!==session||room!==r||generation!==visitGeneration||threadRoot!==root||rooms.find(item=>item.id===r)?.membership_epoch!==epoch||!durable)break;
    await $('thread-form').onsubmit({preventDefault(){}});
    if(threadPending.get(root)?.client_id===p.client_id)break;
    continue;
   }
   break;
  }
 }finally{autoRetryRunning=false}
}
// Recover admitted work from inactive rooms without navigating or sending unsent drafts.
let inactiveRetryRunning=false;
async function resumeInactiveQueues(){
 if(!autoRetryEnabled||!outboxReady||inactiveRetryRunning||!person||dedicatedChatId||!navigator.onLine)return;
 const account=person.id,session=token,failed=new Set();
 const current=()=>person?.id===account&&token===session&&navigator.onLine;
 inactiveRetryRunning=true;
 try{
  // Bounded work per wake; each failed target waits for the next network/user wake.
  for(let n=0;n<12&&current();n++){
   const rows=await queueOp('load');
   if(!current())break;
   const row=rows.find(x=>!failed.has(JSON.stringify([x.kind,x.target]))&&(x.kind==='room'?x.target!==room:x.target!==threadRoot)&&x.payload.membership_epoch&&(x.kind==='room'||x.room));
   if(!row)break;
   const targetRoom=row.kind==='room'?row.target:row.room,key=JSON.stringify([row.kind,row.target]);
   const path='/api/rooms/'+targetRoom+'/messages'+(row.kind==='thread'?'/'+row.target+'/thread':'');
   let sent=null;
   try{sent=await sendPending(row.kind,row.target,row.payload,path)}
   catch{failed.add(key)}
   if(!current())break;
   const blocked=await blockedOperation(row.kind,row.target,row.payload);
   if(!current())break;
   if(!sent&&!blocked)continue;
   const next=await nextPending(row.kind,row.target);
   if(!current())break;
   if(row.kind==='room'&&queued[targetRoom]?.client_id===row.operation&&!(room===targetRoom&&sending)){
    delete queued[targetRoom];
    if(next)queued[targetRoom]=next;
    // Text equality is not ownership: another tab may have saved an identical
    // draft with a different reply or attachment. Clear only this tab's own admission.
    if(localRoomOperations.get(targetRoom)===row.operation){
     localRoomOperations.delete(targetRoom);
     drafts.delete(targetRoom);fileDrafts.delete(targetRoom);formatDrafts.delete(targetRoom);mentionDrafts.delete(targetRoom);
     if(sent)afterDraftSend(targetRoom,sent.draft);
    }
    if(blocked)outboxErrors.set(targetRoom,'Delivery blocked. Review the saved item in Outbox.');
    if(room===targetRoom){
     if($('text').value===row.payload.text){$('text').value=drafts.get(targetRoom)?.text||'';reply=drafts.get(targetRoom)?.reply||null}
     updateComposer();saveDrafts();
    }
   }
   if(row.kind==='thread'&&threadPending.get(row.target)?.client_id===row.operation&&!(threadRoot===row.target&&threadSending)){
    threadPending.delete(row.target);if(next)threadPending.set(row.target,next);
    if(localThreadOperations.get(row.target)===row.operation){localThreadOperations.delete(row.target);threadDrafts.delete(row.target)}
    if(threadRoot===row.target){
     if($('thread-text').value===row.payload.text)$('thread-text').value=next?.text||threadDrafts.get(row.target)||'';
     $('thread-text').readOnly=!!next;syncThreadShareControl(next,true);
     $('thread-error').textContent=blocked?t('Delivery blocked. Review the saved item in Outbox.'):'';
    }
   }
   if(sent)requestSync();
  }
 }finally{inactiveRetryRunning=false;void updateOutboxReview().catch(()=>{})}
}
async function resumeDurableQueues(){
 await Promise.all([resumeActiveQueue(),resumeInactiveQueues()]);
}
window.addEventListener('online',()=>{void resumeDurableQueues().catch(()=>{})});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void resumeDurableQueues().catch(()=>{})});
async function blockedOperation(kind,target,payload){
 try{return (await queueOp('inspect')).some(x=>x.kind===kind&&x.target===target&&x.operation===payload.client_id&&x.blocked)}
 catch{return false}
}
let outboxViewGeneration=0;
async function updateOutboxReview(){
 if(!person)return;
 const account=person.id,request=++outboxViewGeneration,records=await queueOp('inspect');
 if(person?.id!==account||request!==outboxViewGeneration)return;
 const button=$('outbox-open'),blocked=records.filter(x=>x.blocked).length;
 button.classList.toggle('hidden',!records.length);
 button.textContent=t('Outbox')+' ('+records.length+')';
 button.title=t('Blocked outbox items')+': '+blocked;
 if(!$('outbox-dialog').open)return;
 const list=$('outbox-list');list.replaceChildren();
 if(!records.length){list.append(textNode('div','note',t('Outbox is empty')));return}
 for(const row of records){
  const entry=document.createElement('article');entry.className='outbox-entry';entry.dataset.operation=row.operation;
  const name=rooms.find(r=>r.id===(row.room||row.target))?.name||t('Unavailable chat');
  entry.append(textNode('div','outbox-title',name+' · '+t(row.kind==='thread'?'Thread':'Message')),
   textNode('div','note',t(row.blocked?'Blocked - review required':'Pending confirmation')),
   textNode('div','outbox-text',row.payload.text||''));
  const files=row.payload.attachments||(row.payload.attachment?[row.payload.attachment]:[]);
  for(const file of files){
   const line=document.createElement('div');line.className='outbox-file';
   line.append(textNode('span','',file.filename||t('Attachment')));
   if(row.blocked&&typeof file.data==='string'){
    const save=document.createElement('button');save.type='button';save.textContent=t('Save attachment');
    save.onclick=()=>{
     if(person?.id!==account)return;
     try{
      const bytes=Uint8Array.from(atob(file.data),x=>x.charCodeAt(0)),url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
      const a=document.createElement('a');a.href=url;a.download=String(file.filename||'attachment').replace(/[\\/]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
     }catch{notify('Attachment unavailable')}
    };
    line.append(save)
   }
   entry.append(line);
  }
  if(row.blocked){
   const remove=document.createElement('button');remove.type='button';remove.textContent=t('Discard blocked item');
   remove.onclick=async()=>{
    if(person?.id!==account||!confirm(t('Discard this locally saved item? This cannot be undone.')))return;
    await queueOp('discard-blocked',row.kind,row.target,row.payload);
    await updateOutboxReview()
   };
   entry.append(remove);
  }
  list.append(entry);
 }
}
$('outbox-open').onclick=async()=>{
 if(!person)return;
 $('outbox-dialog').showModal();
 try{await updateOutboxReview()}catch{$('outbox-list').replaceChildren(textNode('div','note',t('Local outbox unavailable. Reload before sending.')))}
};
$('outbox-close').onclick=()=>$('outbox-dialog').close();
function setStatus(key){const el=$('status');el.dataset.i18n=key;el.textContent=t(key)}
function updateComposer(){
  const pending=queued[room];
  $('text').readOnly=!!pending||sending;
  if(pending){$('text').value=pending.text;$('pending').textContent=t('Not confirmed. Press Send to retry the same message.')}
  else if(!sending){$('pending').textContent=!outboxReady?t('Local outbox unavailable. Reload before sending.'):t(outboxErrors.get(room)||'')}
  $('send').disabled=!outboxReady||sending||!room||!!reply?.pending||!!windowVisit?.failed;renderScheduled();
  $('reply-context').classList.toggle('hidden',!reply||!!reply.pending&&!windowVisit);
  if(windowVisit&&(!reply||reply.pending))$('reply-label').textContent=reply?t('Message unavailable'):'';
  if(reply&&!reply.pending)$('reply-label').textContent=t('Reply to {name}: {text}',{name:reply.sender_name,text:reply.quoteRange?reply.text.slice(reply.quoteRange.start,reply.quoteRange.end):reply.text});
  $('draft-translate').disabled=!translationEnabled||!!pending||sending||!room;
  $('cancel-reply').disabled=!!pending||sending;showFileDraft();showFormat();$('mention-toggle').disabled=!!pending||sending||!room;growComposer();syncComposeToolState();if(draftTranslation){if(!pending&&!sending&&!$('text').value.trim())invalidateDraftTranslation();updateDraftTranslationAction();}
}
function setReply(m,quoteRange=null){
  if(queued[room]||sending||!m||m.hidden||m.recalled)return;
  if(quoteRange&&quoteRange.revision!==(m.revision||0)){notify('Message unavailable');return}
  const same=reply?.id===m.id&&sameDraftQuote(reply.quoteRange,quoteRange);
  if(reply&&!same)stashQuoteDraft();
  // Cancelling an untouched, pre-existing room draft must leave it in the composer.
  const preexistingText=same?reply.preexistingText:$('text').value;
  reply={...m,quoteRange,preexistingText};cancelReplyLookup();restoreQuoteDraft(m.id,quoteRange);
  updateComposer();saveDrafts();$('text').focus();
}
function refreshReplySource(m){
  if(reply?.id!==m.id)return;
  const {quoteRange,preexistingText}=reply;
  if(m.hidden||m.recalled||(quoteRange&&quoteRange.revision!==(m.revision||0))){
    if(boundedEntryEnabled())reply={id:m.id,seq:m.seq,quoteRange,preexistingText,pending:true};else reply=null;
    cancelReplyLookup();
    if(boundedEntryEnabled())replyLookup={pending:reply,room,epoch:windowVisit?.identity?.epoch,generation,serial:++replyLookupSerial};
  }else reply={...m,quoteRange,preexistingText};
  updateComposer();
}
let replyLookupSerial=0,replyLookup=null;
function cancelReplyLookup(){replyLookupSerial++;replyLookup?.controller?.abort();replyLookup=null}
function resolvePendingReply(){
  if(!boundedEntryEnabled()||!windowVisit||!reply?.pending||!reply.id)return;
  const pending=reply,identity=windowIdentity();
  if(!identity)return;
  if(replyLookup?.pending===pending&&replyLookup.room===room&&replyLookup.epoch===identity?.epoch&&replyLookup.generation===generation)return;
  const request={pending,room,epoch:identity.epoch,generation,serial:++replyLookupSerial,controller:new AbortController()};replyLookup=request;
  const path='/api/rooms/'+encodeURIComponent(room)+'/messages/window?mode=around&limit=1&anchor_id='+encodeURIComponent(pending.id)+'&membership_epoch='+encodeURIComponent(identity.epoch);
  api(path,'GET',undefined,{signal:request.controller.signal}).then(data=>{
    if(replyLookup!==request||reply!==pending||room!==request.room||generation!==request.generation||windowVisit?.identity?.epoch!==request.epoch||windowIdentity()?.actorId!==identity.actorId||windowIdentity()?.sessionId!==identity.sessionId)return;
    const m=data?.messages?.length===1?data.messages[0]:null,social=socialIndex();
    if(data?.room_id!==room||data?.membership_epoch!==request.epoch||data?.mode!=='around'||data?.limit!==1||data?.anchor?.id!==pending.id||!Number.isSafeInteger(data?.anchor?.seq)||data.anchor.seq<1||data?.event_cursor_eligible!==false||data?.event_watermark!==null||data?.bounds?.count!==1||data.bounds.oldest_seq!==data.anchor.seq||data.bounds.newest_seq!==data.anchor.seq||!Array.isArray(data?.messages)||data.messages.length!==1||m?.room_id!==room||m.id!==pending.id||m.seq!==data.anchor.seq||m.hidden!==false||m.recalled!==false||social.hidden.has(pending.id)||social.recalled.has(pending.id)||(pending.quoteRange&&pending.quoteRange.revision!==(m.revision||0)))return;
    reply={...m,quoteRange:pending.quoteRange,preexistingText:pending.preexistingText};replyLookup=null;updateComposer();saveDrafts();
  }).catch(()=>{});
}
function replyQuoteLabel(m){
  return m.reply_sender&&typeof m.reply_text==='string'?m.reply_sender+': '+m.reply_text:t('Unavailable');
}
function indexRenderedReply(item,previousReplyTo=null){
  if(previousReplyTo&&previousReplyTo!==item.m.reply_to){
    const prevSet=renderedReplies.get(previousReplyTo);
    if(prevSet){prevSet.delete(item);if(!prevSet.size)renderedReplies.delete(previousReplyTo)}
  }
  const target=item.m.reply_to;
  if(!target)return;
  let set=renderedReplies.get(target);
  if(!set){set=new Set();renderedReplies.set(target,set)}
  set.add(item);
}
function recordRenderedItem(item){
  const prev=rendered.get(item.m.id);
  if(prev&&prev!==item&&prev.m.reply_to){
    const prevSet=renderedReplies.get(prev.m.reply_to);
    if(prevSet){prevSet.delete(prev);if(!prevSet.size)renderedReplies.delete(prev.m.reply_to)}
  }
  rendered.set(item.m.id,item);
  if(!prev||lastRenderedItem===prev)lastRenderedItem=item;
  indexRenderedReply(item);
}
function updateRenderedItem(item,m){
  const prevReplyTo=item.m.reply_to;
  item.m=m;
  indexRenderedReply(item,prevReplyTo);
}
function clearRenderedState(){
  rendered.clear();
  renderedReplies.clear();
  lastRenderedItem=null;
}
function rebuildBoundedResidentIndexes(messages){
 const ordered=[];
 for(const message of messages){const item=rendered.get(message.id);if(item){item.m=message;ordered.push([message.id,item])}}
 rendered.clear();renderedReplies.clear();
 for(const [id,item] of ordered){rendered.set(id,item);indexRenderedReply(item)}
 lastRenderedItem=ordered.at(-1)?.[1]??null;
}
function lastRenderedMessage(){
  if(!rendered.size){lastRenderedItem=null;renderedReplies.clear();return undefined}
  if(lastRenderedItem&&rendered.get(lastRenderedItem.m.id)===lastRenderedItem)return lastRenderedItem.m;
  lastRenderedItem=null;
  for(const entry of rendered.values())lastRenderedItem=entry;
  return lastRenderedItem?.m;
}
function renderedRepliesFor(id){
  return renderedReplies.get(id)||[];
}
function showMessage(m){renderMessageUI(m)}
function refreshQuotes(m){
  // The bounded reducer already projects complete and partial quotes. Never
  // repopulate an unavailable quote from another row in the rendered map.
  if(windowVisit&&!windowVisit.unsupported)return;
  const entries=renderedReplies.get(m.id);
  if(!entries)return;
  for(const entry of entries){
    if(rendered.get(entry.m.id)!==entry||entry.m.reply_to!==m.id||!entry.quote||entry.m.hidden||entry.m.recalled)continue;
    const range=entry.m.reply_range;
    const validPartial=range&&range.revision===(m.revision||0);
    const available=!m.hidden&&!m.recalled&&(!entry.m.reply_partial||validPartial);
    entry.m.reply_text=available?(validPartial?m.text.slice(range.start,range.end):m.text):null;
    entry.m.reply_sender=available?m.sender_name:null;
    entry.quote.textContent=replyQuoteLabel(entry.m);
  }
}
function openEditor(id){
  const item=rendered.get(id);if(!item||item.m.forwarded||item.m.typed_card_kind||item.m.hidden||item.m.recalled||item.m.sender_id!==person.id||item.contents.querySelector('.message-editor'))return;
  const r=room,g=generation,revision=item.m.revision||0,original=item.m.text;
  const editVisit=windowVisit,directRender=!editVisit||editVisit.unsupported;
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
      if(g!==generation||editVisit!==windowVisit)return;
      if(directRender)showMessage(result.message);
      close();
      if(!$('search-panel').classList.contains('hidden'))$('search-form').requestSubmit();
      sync();
    }catch(e){error.textContent=t(e.message);save.disabled=false;cancel.disabled=false;input.readOnly=false;}
    finally{locked=false}
  }
}
function renderReceipts(){renderReceiptsUI()}
function renderRooms(){renderRoomsUI()}
async function refreshRooms(){
 const session=token,g=generation;
 const data=await api('/api/rooms');
 if(session!==token||boundedEntryEnabled()&&g!==generation)return;
 const changed=JSON.stringify(rooms)!==JSON.stringify(data.rooms);
 if(!changed)return;
 const visible=new Set(data.rooms.map(item=>item.id));
 // Treat rejoin as loss of the old epoch, including its pending operations.
 if(windowVisit&&data.rooms.find(item=>item.id===room)?.membership_epoch!==windowVisit.identity.epoch)visible.delete(room);
 const revoked=rooms.filter(item=>!visible.has(item.id));
 rooms=data.rooms;
 // Retire the active visit before even the first revoked room's outbox await.
 // Keep its root IDs for blocking durable thread operations.
 const lostRoom=windowVisit&&!visible.has(room)?room:null;
 const lostRoots=lostRoom?new Set(rendered.keys()):null;
 if(lostRoom){generation++;clearWindowDisplay();closeWindowVisit()}
 const cleanupGeneration=generation;
 if(rooms.find(item=>item.id===room)?.restrict_sharing)closePdfPreviewForRestriction();
 for(const item of revoked){
  forgetTranslationRoom(item.id);
  const roots=item.id===lostRoom?lostRoots:new Set(item.id===room?rendered.keys():[]);
  if(outboxReady){
   try{for(const root of await queueOp('block-room','room',item.id,roots))roots.add(root)}
   catch{outboxReady=false}
  }
  for(const root of roots){threadPending.delete(root);threadDrafts.delete(root)}
  delete queued[item.id];outboxErrors.delete(item.id);void updateOutboxReview().catch(()=>{});
 }
 if(session!==token||boundedEntryEnabled()&&cleanupGeneration!==generation)return;
 if(room&&!visible.has(room)){
  const lost=room;if(!lostRoom)generation++;room='';cursor=eventCursor=lastRead=0;readers=[];reply=null;entryPending=false;
  closeReactionProfile();closeFileInformation();closeComposerMenus();closeTextPreview();resetScheduled();clearActivity();releaseMedia();resetTranslations();closeSidePanel();clearSelection();hideMessageMenu();clearSocial();clearRenderedState();$('timeline').replaceChildren();$('text').value='';$('roomname').textContent=t(dedicatedChatId?'Message unavailable':'Create a chat to start');
  if(synced.has(lost)){clearTimeout(synced.get(lost).timer);synced.delete(lost)}drafts.delete(lost);fileDrafts.delete(lost);formatDrafts.delete(lost);mentionDrafts.delete(lost);saveQueue();saveDrafts();
  for(const dlg of document.querySelectorAll('dialog[open]'))dlg.close();
  $('global-results').replaceChildren();$('search-results').replaceChildren();$('forward-preview').replaceChildren();$('forwarded-body').replaceChildren();
  $('app').classList.toggle('rooms-open',!dedicatedChatId);
  if(dedicatedChatId)document.title=t('Message unavailable')+' · DICE';
  updateComposer();
 }
 renderRooms();renderGroupBanner();if($('app').dataset.nav==='contacts'&&organizationDirectory.mounted&&organizationDirectory.section==='groups')renderDirectoryUI();const current=rooms.find(r=>r.id===room);
 if(current){$('roomname').textContent=current.name;if(sidePanel==='details')loadGroupInfo()}
}
function atEnd(){const el=$('timeline');return el.scrollHeight-el.scrollTop-el.clientHeight<35}
// The fixture-only research switch cannot enable this in password pilot mode.
// Only /api/info from the reviewed dedicated test runtime advertises the pilot
// capability; ordinary pilots remain off. Authentication and ACLs stay intact.
const testBoundedEntry=window.__diceTestBoundedEntry===true;
let serverBoundedEntry=false;
function applyBoundedMessageCapability(info){
 serverBoundedEntry=info?.mode==='pilot'&&info?.backend==='postgres-password-pilot'&&info?.message_window_test===true;
}
let loginSerial=0,windowVisit=null,windowSessionClosing=false,positionIntentSerial=0,activePositionIntent=null;
const BOUNDED_UNDERFLOW_BUDGET=3;
function boundedEntryEnabled(){return (testBoundedEntry&&loginMode==='fixture')||(serverBoundedEntry&&loginMode==='pilot')}
function windowIdentity(){
 if(!token||!person||!room)return null;
 return {actorId:person.id,sessionId:String(loginSerial),roomId:room,generation,
  epoch:rooms.find(item=>item.id===room)?.membership_epoch};
}
function endWindowSession(){
 if(!boundedEntryEnabled())return;
 cancelReplyLookup();
 windowSessionClosing=true;
 // closeWindowVisit restores visibility. Remove protected content first.
 if(windowVisit){clearWindowDisplay();closeWindowVisit()}
}
function closeWindowVisit(){
 if(!windowVisit)return;
 windowVisit.positionSerial++;windowVisit.positionPending=false;
 clearTimeout(windowVisit.edgeInputTimer);windowVisit.anchorIntent=null;
 clearTimeout(windowVisit.highlightTimer);windowVisit.highlightSerial++;
 windowVisit.controller?.close();
 clearTimeout(windowVisit.retry);
 windowVisit=null;syncing=false;syncRequested=false;
 $('timeline').style.removeProperty('visibility');
}
function clearWindowDisplay(){
 cursor=eventCursor=0;entryPending=true;
 windowVisit.failed=true;
 if(reply)reply={id:reply.id,seq:reply.seq,quoteRange:reply.quoteRange,preexistingText:reply.preexistingText,pending:true};
 cancelReplyLookup();
 $('reply-label').textContent='';updateComposer();
 closeReactionProfile();closeFileInformation();closeTextPreview();
 hideMessageMenu();closeSidePanel();releaseMedia();resetTranslations();clearSelection();
 clearRenderedState();clearSocial();$('timeline').replaceChildren();
}
function startWindowVisit(r){
 windowVisit={identity:windowIdentity(),mode:workflowPrefs.entry==='previous'?'first_unread':'latest',
  marked:!!r.marked_unread,controller:null,unsupported:false,turn:0,positionSerial:0,positionPending:false,
  userMoveSerial:0,edgeInputPending:false,underflowAutoPages:0,anchorIntent:null,
  tailFollowBlocked:false,explicitTailMoveSerial:0,syncPromise:null,highlightTimer:null,highlightSerial:0,
  savedAnchorAttempted:false,
  jumpPending:activePositionIntent?.roomId===r.id&&activePositionIntent?.actorId===person?.id&&
   activePositionIntent?.sessionId===String(loginSerial)};
}
function discardSavedRoomAnchor(r){delete roomAnchors[r];try{localStorage.setItem(workflowKey('anchors'),JSON.stringify(roomAnchors))}catch{}}
function restrictWindowReplies(){
 // Social is room-wide. A reply can outlive its source in the resident window.
 const {hidden,recalled}=socialIndex();
 const restricted=source=>source?.id&&(hidden.has(source.id)||recalled.has(source.id));
 let changed=false;
 for(const draft of drafts.values()){
  if(restricted(draft.reply)){draft.reply=null;changed=true}
 }
 if(restricted(reply)){
  // An unbound pending reply keeps the typed text and requires explicit cancel.
  reply={pending:true};cancelReplyLookup();changed=true;updateComposer();
 }
 if(changed)saveDrafts();
}
async function boundedHistory(visit,turn,direction=null,anchorId=null){
 const {identity,mode}=visit;
 if(!visit.controller){
  const {createMessageWindowController}=await import('/ui/v018/message-window-controller.js');
  if(visit!==windowVisit)return null;
  // Keep decoration metadata only for this turn. The reducer owns all bodies,
  // visibility checks, gap tracking and the event cursor.
  async function request(path,method,data,options){
   const snapshot=path.includes('/messages/window?');
   let result;
   if(path.endsWith('/social'))visit.socialPending=true;
   try{result=await api(path,method,data,options)}
   catch(error){
    if(snapshot&&mode==='first_unread'&&error.status===501&&
       error.message==='first_unread window requires unified room read storage')visit.unsupported=true;
    throw error;
   }
   if(options.signal.aborted||visit!==windowVisit)throw Error('Expired room visit');
   if(snapshot)visit.unread=result.first_unread?.last_read;
   if(path.endsWith('/social')){
    if(!['reactions','mentions','threads','pins','flags'].every(key=>Array.isArray(result[key])))throw Error('Invalid social response');
    visit.social=result;
   }
   return result;
  }
  visit.controller=createMessageWindowController({enabled:true,identity,currentIdentity:windowIdentity,api:request,pageSize:80});
 }
 const controller=visit.controller;
 visit.social=null;
 const status=controller.view().status;
  const ready=await (direction==='before'?controller.before():direction==='after'?controller.after():
   direction==='around'?controller.around(anchorId):direction==='latest'?controller.open('latest'):
   direction==='sync'?controller.sync():status==='idle'||status==='resnapshot'?controller.open(mode):controller.sync());
 if(visit!==windowVisit||visit.turn!==turn)return null;
 visit.socialPending=false;
 if(visit.unsupported)return null;
 if(!ready){
  if(controller.view().status==='catching_up'){
   visit.retry=setTimeout(()=>{if(visit===windowVisit)sync()},0);
   return null;
  }
  const error=Error('Window unavailable');error.status=controller.failureStatus?.()??undefined;throw error;
 }
 // Neither events nor social echoes an epoch. Recheck membership after both.
 // A wake during this turn withholds even a successful but now stale result.
 await refreshRooms();
 if(visit!==windowVisit||visit.turn!==turn||syncRequested)return null;
 const view=controller.view();
 if(view.status!=='ready'||!visit.social)throw Error('Window unavailable');
 if(view.hasNewer)visit.tailFollowBlocked=true;
 const current=rooms.find(item=>item.id===room);
 lastRead=Math.max(lastRead,current.last_read,visit.unread??0);
 if(entryPending)entryReadSeq=lastRead;
 const ids=new Set(view.messages.map(m=>m.id));
 const evicted=[...rendered.keys()].filter(id=>!ids.has(id));
 if(evicted.length){
  for(const id of evicted){const item=rendered.get(id);if(item){evictMessageMedia(id);item.block.remove();rendered.delete(id)}}
  clearSelection();
 }
 applySocialView(visit.social,()=>{
  restrictWindowReplies();
  for(const message of view.messages){
   const item=rendered.get(message.id),old=item?.m;
   // A social-only wake must not replace selected text or an open editor.
   if(old&&old.revision===message.revision&&old.hidden===message.hidden&&old.recalled===message.recalled&&
      old.text===message.text&&old.reply_text===message.reply_text&&old.reply_sender===message.reply_sender){
    updateRenderedItem(item,message);
    decorateMessage(item);
   }else showMessage(message);
  }
  rebuildBoundedResidentIndexes(view.messages);
  orderBoundedTimeline(view.messages);
  applyBoundedAnchorIntent(visit);
  updateEmptyTimeline();
 });
 if(reply?.pending&&!rendered.has(reply.id))resolvePendingReply();
 visit.social=null;
 if(visit.failed){visit.failed=false;updateComposer()}
 eventCursor=view.eventCursor;
 cursor=view.hasNewer?0:view.messages.at(-1)?.seq??0;
 $('timeline').style.removeProperty('visibility');
 return view;
}
function boundedItemVisible(item){
 if(!item?.block?.isConnected)return false;
 const rect=item.block.getBoundingClientRect(),style=getComputedStyle(item.block);
 return rect.width>0&&rect.height>0&&style.display!=='none';
}
function hasVisibleBoundedResident(){return [...rendered.values()].some(boundedItemVisible)}
function boundedViewportActive(){
 const el=$('timeline'),app=$('app');
 return app.dataset.nav==='messages'&&!app.classList.contains('rooms-open')&&
  !$('message-list-panel').classList.contains('hidden')&&el.clientWidth>0&&el.clientHeight>0&&
  getComputedStyle(el).display!=='none';
}
function boundedTimelineScrollable(){const el=$('timeline');return el.clientHeight>0&&el.scrollHeight>el.clientHeight+1}
function needsBoundedUnderflow(view){return !!view?.hasOlder&&(!hasVisibleBoundedResident()||!boundedTimelineScrollable())}
function viewVisibleBoundedRows(){
 const bounds=$('timeline').getBoundingClientRect();
 return [...rendered.values()].filter(x=>{const rect=x.block.getBoundingClientRect();return boundedItemVisible(x)&&rect.bottom>bounds.top+0.5&&rect.top<bounds.bottom-0.5})
  .sort((a,b)=>a.block.getBoundingClientRect().top-b.block.getBoundingClientRect().top);
}
function captureBoundedAnchorIntent(visit){
 const top=$('timeline').getBoundingClientRect().top;
 const candidates=viewVisibleBoundedRows().map(item=>({id:item.m.id,offset:item.block.getBoundingClientRect().top-top}));
 return candidates.length?{candidates,userMoveSerial:visit.userMoveSerial}:null;
}
function applyBoundedAnchorIntent(visit){
 const intent=visit?.anchorIntent;if(!intent)return;
 if(visit!==windowVisit||visit.userMoveSerial!==intent.userMoveSerial){visit.anchorIntent=null;return}
 const el=$('timeline'),top=el.getBoundingClientRect().top;
 for(const candidate of intent.candidates){
  const item=rendered.get(candidate.id);if(!boundedItemVisible(item))continue;
  const delta=item.block.getBoundingClientRect().top-top-candidate.offset;
  if(Math.abs(delta)>2)el.scrollTop+=delta;
  visit.anchorIntent=null;return;
 }
 // A successful publication can retire every captured candidate. Do not
 // carry a dead scroll target into a later unrelated update.
 visit.anchorIntent=null;
}
function orderBoundedTimeline(messages){
 const el=$('timeline'),items=messages.map(m=>rendered.get(m.id)).filter(Boolean);
 const unread=el.querySelector('.unread-marker'),unreadId=unread?.nextElementSibling?.dataset.messageId;unread?.remove();
 el.querySelectorAll('.bounded-continuation').forEach(node=>node.remove());
 el.querySelectorAll('.date-separator').forEach(node=>node.remove());
 let previous=null,cursor=el.firstElementChild;
 for(const item of items){
  const m=item.m,sameDay=previous&&m.created_at&&previous.m.created_at&&dayKey(m.created_at)===dayKey(previous.m.created_at);
  if(m.created_at&&!sameDay){const date=textNode('div','date-separator',dateLabel(m.created_at));date.dataset.date=m.created_at;el.insertBefore(date,cursor);cursor=date.nextElementSibling}
  const grouped=!!(sameDay&&previous.m.sender_id===m.sender_id&&!m.reply_to&&Date.parse(m.created_at)-Date.parse(previous.m.created_at)>=0&&Date.parse(m.created_at)-Date.parse(previous.m.created_at)<300000);
  item.block.classList.toggle('grouped',grouped);
  if(item.block!==cursor)el.insertBefore(item.block,cursor);
  cursor=item.block.nextElementSibling;previous=item;
 }
 const unreadItem=rendered.get(unreadId);if(unread&&unreadItem)el.insertBefore(unread,unreadItem.block);
 const view=windowVisit?.controller?.view();
 if(view?.status==='ready'&&view.hasNewer){
  const more=textNode('button','bounded-continuation',t('Load newer messages'));more.type='button';
  more.onclick=()=>void boundedPosition('after');el.append(more);
  const latest=textNode('button','bounded-continuation',t('Jump to latest messages'));latest.type='button';
  latest.onclick=()=>void jumpToLatestMessages();el.append(latest);
 }
 if(view?.status==='ready'&&view.hasOlder&&boundedViewportActive()&&needsBoundedUnderflow(view)&&windowVisit.underflowAutoPages>=BOUNDED_UNDERFLOW_BUDGET){
  const more=textNode('button','bounded-continuation',t('Load older messages'));more.type='button';
  more.onclick=()=>void boundedPosition('before',{continueUnderflow:true});el.append(more);
 }
}
function reservePositionIntent(roomId,kind,targetId=null){
 const intent={globalSerial:++positionIntentSerial,actorId:person?.id,sessionId:String(loginSerial),roomId,kind,targetId,visit:null};
 activePositionIntent=intent;
 return intent;
}
function claimPositionIntent(visit,intent){
 if(activePositionIntent!==intent||intent.actorId!==person?.id||intent.sessionId!==String(loginSerial)||intent.roomId!==room)return false;
 intent.visit=visit;intent.identity=visit.identity;intent.turn=++visit.turn;intent.serial=++visit.positionSerial;intent.userMoveSerial=visit.userMoveSerial;
 visit.positionPending=true;visit.socialPending=false;syncing=true;clearTimeout(visit.retry);
 visit.jumpPending=true;visit.tailFollowBlocked=true;
 clearTimeout(visit.highlightTimer);visit.highlightSerial++;$('timeline').querySelectorAll('.message.highlight').forEach(node=>node.classList.remove('highlight'));
 visit.anchorIntent=captureBoundedAnchorIntent(visit);
 return true;
}
function positionIntentOwned(intent){
 const visit=intent?.visit,current=windowIdentity();
 return !!visit&&activePositionIntent===intent&&visit===windowVisit&&visit.turn===intent.turn&&visit.positionSerial===intent.serial&&
  intent.globalSerial===positionIntentSerial&&intent.actorId===person?.id&&intent.sessionId===String(loginSerial)&&
  intent.roomId===room&&
  current?.actorId===intent.identity.actorId&&
  current?.sessionId===intent.identity.sessionId&&current?.roomId===intent.identity.roomId&&
  current?.epoch===intent.identity.epoch&&current?.generation===intent.identity.generation;
}
function positionIntentCurrent(intent){return positionIntentOwned(intent)&&intent.visit.userMoveSerial===intent.userMoveSerial}
function finishPositionIntent(intent){
 if(positionIntentOwned(intent)){
  intent.visit.positionPending=false;intent.visit.jumpPending=false;syncing=false;activePositionIntent=null;
  if(syncRequested){syncRequested=false;queueMicrotask(requestSync)}
 }
}
async function positionMessageInWindow(roomId,messageId){
 if(typeof roomId!=='string'||typeof messageId!=='string'||!/^[a-f0-9-]{36}$/i.test(messageId)||sending)return false;
 messageId=messageId.toLowerCase();
 const selected=rooms.find(item=>item.id===roomId);if(!selected)return false;
 const intent=reservePositionIntent(roomId,'message',messageId);
 if(room!==roomId||$('app').dataset.nav!=='messages'||$('app').classList.contains('rooms-open'))choose(selected,intent);
 const visit=windowVisit;if(!visit||visit.identity.roomId!==roomId){if(activePositionIntent===intent)activePositionIntent=null;return false}
 if(intent.visit!==visit&&!claimPositionIntent(visit,intent)){if(activePositionIntent===intent)activePositionIntent=null;return false}
 try{
  const entry=visit.syncPromise;if(entry)await entry;
  if(!positionIntentCurrent(intent)||visit.controller?.view().status==='closed')return false;
  // Coalesced wakes before the current intent's fresh history/social pass
  // are covered by that pass. A newer wake during the pass still withholds it.
  syncRequested=false;
  const status=visit.controller?.view().status;
  let view=await boundedHistory(visit,intent.turn,status==='idle'||status==='resnapshot'||!status?null:'sync');
  if(!positionIntentCurrent(intent)||!view)return false;
  if(!view.messages.some(item=>item.id===messageId))view=await boundedHistory(visit,intent.turn,'around',messageId);
  if(!positionIntentCurrent(intent)||!view)return false;
  const item=rendered.get(messageId);
  if(!item||item.m.hidden||item.m.recalled)return false;
  if($('app').dataset.nav!=='messages'||!boundedViewportActive()||visit.userMoveSerial!==intent.userMoveSerial)return false;
  item.block.scrollIntoView({block:'center'});
  entryPending=false;item.block.classList.add('highlight');
  const highlightSerial=++visit.highlightSerial;
  visit.highlightTimer=setTimeout(()=>{if(visit===windowVisit&&visit.highlightSerial===highlightSerial&&rendered.get(messageId)?.block===item.block)item.block.classList.remove('highlight')},1600);
  return true;
 }catch{if(positionIntentOwned(intent))clearWindowDisplay();return false}
 finally{finishPositionIntent(intent)}
}
async function jumpToLatestMessages(){
 const visit=windowVisit;if(!visit||!boundedViewportActive())return false;
 const intent=reservePositionIntent(room,'latest');
 if(!claimPositionIntent(visit,intent))return false;
 try{
  const entry=visit.syncPromise;if(entry)await entry;
  if(!positionIntentCurrent(intent))return false;
  syncRequested=false;
  const view=await boundedHistory(visit,intent.turn,'latest');
  if(!positionIntentCurrent(intent)||!view||$('app').dataset.nav!=='messages'||!boundedViewportActive())return false;
  $('timeline').scrollTop=$('timeline').scrollHeight;visit.tailFollowBlocked=false;
  const target=boundedReadSequence(visit,view,true);
  if(target){const result=await api('/api/rooms/'+room+'/read','POST',{seq:target});if(!positionIntentCurrent(intent))return false;lastRead=result.last_seq;await refreshRooms()}
  return positionIntentCurrent(intent);
 }catch{if(positionIntentOwned(intent))clearWindowDisplay();return false}
 finally{finishPositionIntent(intent)}
}
async function boundedPosition(direction,{continueUnderflow=false}={}){
 const visit=windowVisit;if(!visit||visit.positionPending||!['before','after'].includes(direction))return;
 if(!boundedViewportActive())return;
 const view=visit.controller?.view();if(view?.status!=='ready'||!(direction==='before'?view.hasOlder:view.hasNewer))return;
 if(view.hasNewer)visit.tailFollowBlocked=true;
 visit.anchorIntent=captureBoundedAnchorIntent(visit);
 if(continueUnderflow)visit.underflowAutoPages=0;
 const serial=++visit.positionSerial,turn=++visit.turn;
 visit.positionPending=true;visit.socialPending=false;clearTimeout(visit.retry);syncing=true;
 try{
  let next;
  if(continueUnderflow){
   visit.underflowAutoPages=1;next=await boundedHistory(visit,turn,'before');
   while(next&&visit===windowVisit&&visit.turn===turn&&visit.positionSerial===serial&&boundedViewportActive()&&needsBoundedUnderflow(next)&&visit.underflowAutoPages<BOUNDED_UNDERFLOW_BUDGET){
    visit.underflowAutoPages++;next=await boundedHistory(visit,turn,'before');
   }
  }else next=await boundedHistory(visit,turn,direction);
  if(visit!==windowVisit||visit.turn!==turn||visit.positionSerial!==serial||!next)return;
  if(next&&!needsBoundedUnderflow(next))visit.underflowAutoPages=0;
 }catch{if(visit===windowVisit&&visit.positionSerial===serial)clearWindowDisplay()}
 finally{
  if(visit===windowVisit&&visit.turn===turn&&visit.positionSerial===serial){visit.positionPending=false;syncing=false;if(syncRequested){syncRequested=false;queueMicrotask(requestSync)}}
 }
}
function boundedReadSequence(visit,view,allowTailRead){
 const el=$('timeline'),app=$('app');
 if(visit!==windowVisit||!allowTailRead||syncRequested||entryPending||!document.hasFocus()||
    document.visibilityState!=='visible'||app.dataset.nav!=='messages'||app.classList.contains('rooms-open')||
    document.querySelector('dialog[open]')||!($('mtg-center')?.hidden??true)||
    !el.clientHeight||!el.clientWidth||getComputedStyle(el).visibility!=='visible'||!atEnd())return null;
 const tail=view?view.messages.at(-1):lastRenderedMessage();
 if(!tail||tail.hidden||tail.seq!==cursor)return null;
 const rect=rendered.get(tail.id)?.block.getBoundingClientRect(),bounds=el.getBoundingClientRect();
 if(!rect||rect.width<=0||rect.height<=0||rect.bottom<=Math.max(0,bounds.top)||rect.top>=Math.min(innerHeight,bounds.bottom))return null;
 const seq=view?visit.controller.readTarget({publication:view.publication,visible:true,positioned:true,atEnd:true,lastRead}):
  cursor>lastRead?cursor:null;
 if(visit.marked&&!view?.hasNewer){
  visit.marked=false;
  void api('/api/rooms/'+room+'/marked-unread','POST',{active:false}).catch(()=>{});
 }
 return seq;
}
async function syncTurn(){
  if(!room||!token)return;
  const visit=windowVisit;
  if(boundedEntryEnabled()&&!visit)return;
  if(visit&&!visit.unsupported)$('timeline').style.visibility='hidden';
  // A delayed visibility response cannot hold up a newer update. The controller
  // aborts that request on sync. Coalesce other wakes to avoid duplicate opens.
  if(syncing&&!visit?.socialPending){syncRequested=true;return}
  if(visit?.positionPending){
    visit.positionSerial++;visit.positionPending=false;
    if(activePositionIntent?.visit===visit){activePositionIntent=null;visit.jumpPending=false}
  }
  const turn=visit?++visit.turn:0;
  if(visit){visit.socialPending=false;clearTimeout(visit.retry)}
  syncing=true;const g=generation,r=room;
  try{
    await refreshRooms();if(g!==generation||visit!==windowVisit)return;
    const initialEntry=entryPending,movementSerial=visit?.userMoveSerial??0,priorView=visit?.controller?.view();
    const follow=!entryPending&&!visit?.jumpPending&&atEnd()&&(!visit||!visit.tailFollowBlocked&&priorView?.status==='ready'&&
      !priorView.hasNewer&&cursor>0&&priorView.messages.at(-1)?.seq===cursor);
    let view;
    if(visit&&!visit.unsupported){
      // Earlier wakes are covered by the event drain and subsequent social fetch.
      syncRequested=false;
      view=await boundedHistory(visit,turn);
      if(visit!==windowVisit||!view&&!visit.unsupported)return;
      if(view){
       if(!needsBoundedUnderflow(view))visit.underflowAutoPages=0;
       while(visit===windowVisit&&visit.turn===turn&&!syncRequested&&boundedViewportActive()&&needsBoundedUnderflow(view)&&visit.underflowAutoPages<BOUNDED_UNDERFLOW_BUDGET){
        visit.underflowAutoPages++;view=await boundedHistory(visit,turn,'before');
        if(visit!==windowVisit||visit.turn!==turn||!view)return;
       }
       const saved=initialEntry&&!visit.jumpPending&&!visit.savedAnchorAttempted&&workflowPrefs.entry==='previous'?roomAnchors[room]:null;
       const unread=view.messages.some(m=>!m.hidden&&!m.recalled&&m.sender_id!==person.id&&m.seq>entryReadSeq);
       if(saved&&!saved.bottom&&!unread&&typeof saved.id==='string'&&!rendered.has(saved.id)&&visit.userMoveSerial===movementSerial){
        const intent={identity:visit.identity,turn,serial:++visit.positionSerial,userMoveSerial:movementSerial};
        visit.positionPending=true;visit.savedAnchorAttempted=true;
        try{
         let around,recovered=false;
         try{around=await boundedHistory(visit,turn,'around',saved.id)}
         catch(error){
          if(![403,404,409].includes(error.status))throw error;
          await refreshRooms();
          if(visit!==windowVisit||visit.turn!==intent.turn||visit.positionSerial!==intent.serial)return;
          const current=rooms.find(item=>item.id===room);
          if(!current||current.membership_epoch!==intent.identity.epoch)throw error;
          discardSavedRoomAnchor(room);visit.controller?.close();visit.controller=null;visit.social=null;
          around=await boundedHistory(visit,turn);recovered=true;
         }
         if(visit!==windowVisit||visit.turn!==intent.turn||visit.positionSerial!==intent.serial||visit.userMoveSerial!==intent.userMoveSerial||!around)return;
         // After an authoritative rejection, around now holds a fresh normal
         // entry snapshot; it cannot and must not contain the rejected anchor.
         if(!recovered){
          const anchor=around.messages.find(item=>item.id===saved.id);
          if(!anchor)throw Error('Saved anchor projection unavailable');
          if(anchor.hidden||anchor.recalled){
           discardSavedRoomAnchor(room);visit.controller?.close();visit.controller=null;visit.social=null;
           around=await boundedHistory(visit,turn);
           if(visit!==windowVisit||visit.turn!==intent.turn||visit.positionSerial!==intent.serial||visit.userMoveSerial!==intent.userMoveSerial||!around)return;
          }
         }
         view=around;
        }finally{if(visit===windowVisit&&visit.turn===intent.turn&&visit.positionSerial===intent.serial)visit.positionPending=false}
       }
      }
    }
    if(!visit||visit.unsupported){
      if(visit)$('timeline').style.removeProperty('visibility');
      let data;
      do{data=await api('/api/rooms/'+r+'/events?after='+eventCursor);if(g!==generation)return;for(const e of data.events){if(e.message){showMessage(e.message);cursor=Math.max(cursor,e.message.seq)}}eventCursor=data.next;}while(data.more);
    }
    if(queued[r]&&!sending){
     const accepted=[...rendered.values()].find(x=>x.m.client_id===queued[r].client_id&&x.m.sender_id===person.id)?.m;
     if(accepted)await reconcileConfirmedOperation('room',r,accepted).catch(()=>{});
     if(g!==generation)return;
    }
    if(!view)await refreshSocial(g,r);
    else if(sidePanel==='thread')await refreshThread();
    if(g!==generation||visit!==windowVisit||view&&syncRequested)return;
    void window.diceRefreshMailCards?.({force:true});
    if(!view&&initialEntry&&reply?.pending&&!rendered.has(reply.id)){reply=null;updateComposer();saveDrafts()}
    if((!visit||$('app').dataset.nav==='messages'&&$('timeline').clientHeight)&&(!visit||!visit.jumpPending&&visit.userMoveSerial===movementSerial)){
      if(!positionInitialHistory()&&follow)$('timeline').scrollTop=$('timeline').scrollHeight;
    }
    if(g!==generation)return;
    const allowTailRead=!!visit&&(visit.unsupported||initialEntry&&!visit.jumpPending||follow||visit.explicitTailMoveSerial>movementSerial);
    const target=visit?boundedReadSequence(visit,view,allowTailRead):
      document.visibilityState==='visible'&&!$('app').classList.contains('rooms-open')&&(document.documentElement.dataset.diceMobile!=='true'||($('app').dataset.nav==='messages'&&($('mtg-center')?.hidden??true)))&&atEnd()&&cursor>lastRead?cursor:null;
    if(target){
      const read=await api('/api/rooms/'+r+'/read','POST',{seq:target});if(g!==generation)return;lastRead=read.last_seq;
    }
    const state=await api('/api/rooms/'+r+'/read');if(g!==generation)return;const changed=JSON.stringify(readers)!==JSON.stringify(state.readers);readers=state.readers;if(mentionSession&&changed)renderMentionPicker();renderReceipts();if(changed){if(sidePanel==='search')renderSenderFilter();if(sidePanel==='details')loadGroupInfo();}
    await refreshLabels();
    if(g!==generation||visit!==windowVisit)return;
    // Bounded publication already refreshed the room list before rendering.
    if(!view||target)await refreshRooms();
    if(g!==generation||visit!==windowVisit)return;
    refreshScheduled();pullSyncedDraft(r);if($('inbox-dialog').open)refreshInbox(true);queueFlaggedView();
    if(sidePanel==='details')loadGroupInfo();
    setStatus('Connected · local test');
  }catch(e){
    if(g===generation&&visit===windowVisit&&(!visit||visit.turn===turn)){
      if(visit&&!visit.unsupported){
        clearWindowDisplay();
        if(e.status===403||visit.controller?.view().status==='closed')await refreshRooms().catch(()=>{});
      }
      if(g===generation){setStatus('Offline / retrying');void window.diceRefreshMailCards?.({offline:true})}
    }
  }finally{
    if(visit===windowVisit&&(!visit||visit.turn===turn)){
      syncing=false;
      if(syncRequested){syncRequested=false;queueMicrotask(requestSync)}
    }
  }
}
function sync(){
 const visit=windowVisit;
 const coalesced=syncing&&!visit?.socialPending,prior=visit?.syncPromise;
 const pending=syncTurn();
 if(coalesced&&prior)return prior;
 if(visit&&visit===windowVisit){
  visit.syncPromise=pending;
  void pending.finally(()=>{if(visit===windowVisit&&visit.syncPromise===pending)visit.syncPromise=null}).catch(()=>{});
 }
 return pending;
}
function choose(r,positionIntent=null){
  if(windowSessionClosing||sending||dedicatedChatId&&r.id!==dedicatedChatId)return;
  if(activePositionIntent&&activePositionIntent!==positionIntent)activePositionIntent=null;
  const delegatedPosition=!!positionIntent&&activePositionIntent===positionIntent;
  if(room===r.id&&!$('app').classList.contains('rooms-open')&&!$('message-list-panel').classList.contains('hidden'))return;
  saveDrafts();closeReactionProfile();closeFileInformation();closeComposerMenus();closeTextPreview();resetScheduled();clearActivity();releaseMedia();resetTranslations();saveRoomAnchor();clearSelection();hideMessageMenu();closeSidePanel();clearSocial();
  if(room&&!queued[room])drafts.set(room,{text:$('text').value,reply});
  closeWindowVisit();cancelReplyLookup();
  room=r.id;document.dispatchEvent(new Event('dice-room-changed'));generation++;cursor=0;eventCursor=0;lastRead=r.last_read||0;prepareRoomEntry(r);readers=[];reply=drafts.get(room)?.reply||null;clearRenderedState();
  if(boundedEntryEnabled()){
    startWindowVisit(r);
    if(delegatedPosition)claimPositionIntent(windowVisit,positionIntent);
    if(reply)reply={id:reply.id,seq:reply.seq,quoteRange:reply.quoteRange,preexistingText:reply.preexistingText,pending:true};
  }
  $('roomname').textContent=r.name;if(dedicatedChatId)document.title=r.name+' · DICE';$('timeline').replaceChildren();updateEmptyTimeline();$('text').value=drafts.get(room)?.text||'';$('text').placeholder=t('Message {room}',{room:r.name});$('search-results').replaceChildren();$('search-query').value='';$('search-from').value='';$('search-to').value='';$('search-sender').value='';
  $('app').classList.remove('rooms-open');showNavigation('messages');renderRooms();renderGroupBanner();updateComposer();if(!windowVisit&&r.marked_unread)api('/api/rooms/'+r.id+'/marked-unread','POST',{active:false}).then(refreshRooms).catch(()=>{});enterSyncedWorkspace();if(!delegatedPosition)sync();void resumeDurableQueues().catch(()=>{})
}
async function activateSession(accessToken,authenticatedUser=null){
  const info=await appInfo;
  if(!info||!validAccessToken(accessToken))throw Error('Login required');
  destroyAppShortcuts();
  closeWindowVisit();cancelReplyLookup();windowSessionClosing=false;loginSerial++;token=accessToken;
  const me=await api('/api/me');
  const profile=authenticatedUser??(await api('/api/me/profile')).profile;
  if(!profile?.id)throw Error('Message unavailable');
  person={id:profile.id,name:profile.name};
  if(savedWebSession()!==accessToken)clearAttendanceSession();
  saveWebSession(accessToken);
  if(typeof initializeNativeTasks==='function')await initializeNativeTasks();
  $('admin-open').classList.toggle('hidden',!me.capabilities.length);
  loadWorkflowPreferences();await synchronizeWorkflowPreferences();loadDrafts();
  const translationStatus=await api('/api/translation/status');translationEnabled=translationStatus.enabled;translationProvider=translationStatus.provider??'disabled';loadTranslationPrefs();
  $('user').textContent=person.name+(loginMode==='fixture'?' · '+t('Test account'):'');
  renderProfile();
  await refreshProfileDirectory();await refreshLabels();await refreshRooms();
  const target=dedicatedChatId?rooms.find(r=>r.id===dedicatedChatId):rooms.find(r=>!r.archived)||rooms[0];
  if(dedicatedChatId&&!target)throw Error('Message unavailable');
  try{await loadQueue(dedicatedChatId);outboxReady=true;await updateOutboxReview()}
  catch{outboxReady=false}
  $('login').classList.add('hidden');$('app').classList.remove('hidden');finishWebStartup();applyPanels();
  let openWorkplace=null;
  if($('nav-workplace')){
    const entry=$('nav-workplace');
    const canAttendance=me.workplace_attendance===true||info.workplace_attendance===true;
    const canLeave=me.workplace_leave===true;
    entry.classList.toggle('hidden',(!canAttendance&&!canLeave)||
      !!(dedicatedChatId||dedicatedMailWindow||dedicatedCalendarWindow));
    openWorkplace=async(initialView)=>{
      if(!person||!token)return;
      if($('app').dataset.nav!=='workplace')workplaceReturnRoomsOpen=$('app').classList.contains('rooms-open');
      const handoff={id:person.id,token,attendance:canAttendance,leave:canLeave,...(typeof initialView==='string'&&initialView?{initialView}:{})};
      if(window.diceAttendanceResume){showNavigation('workplace');void window.diceAttendanceResume(handoff);return}
      try{sessionStorage.setItem('dice.attendance.handoff',JSON.stringify(handoff))}catch{}
      showNavigation('workplace');
      try{await import('/workplace/app.js')}catch{try{sessionStorage.removeItem('dice.attendance.handoff')}catch{}$('workspace')?.removeAttribute('aria-busy');const message=$('message');if(message)message.textContent=t('Attendance is unavailable. Try again.')}
    };
    entry.onclick=()=>void openWorkplace();
    $('mobile-workplace').classList.toggle('hidden',entry.classList.contains('hidden'));
    $('mobile-workplace').onclick=()=>void openWorkplace();
    if($('workplace-back'))$('workplace-back').onclick=()=>showNavigation('messages');
    if($('workplace-signout'))$('workplace-signout').onclick=()=>$('logout')?.click();
  }
  if(accessToken===token&&!dedicatedChatId&&!dedicatedMailWindow&&!dedicatedCalendarWindow&&document.documentElement.dataset.diceMobile!=='true')initAppShortcuts(person.id);
  void window.diceFeedbackBoot?.({getToken:()=>token,getActor:()=>person?.id,info:window.diceFeedbackInfo,getModule:()=>{if($('settings-dialog')?.open)return 'settings';if($('mtg-center')&&!$('mtg-center').hidden)return 'meetings';return ({messages:'messenger',contacts:'contacts',tasks:'tasks',calendar:'calendar',mail:'mail',projects:'projects',workplace:'workplace'})[$('app').dataset.nav]||'messenger'}});
  if(target&&document.documentElement.dataset.diceMobile!=='true')choose(target);else{if(document.documentElement.dataset.diceMobile==='true')showNavigation('messages');$('roomname').textContent=t('Create a chat to start');setStatus('Connected');$('app').classList.add('rooms-open');$('send').disabled=true;}
  startUpdates();startActivity();if(!dedicatedChatId){
   const requested=initialSessionQuery.get('dice_project'),start=initialSessionQuery.get('project_start');
   const requestedNav=initialSessionQuery.get('nav'),requestedView=initialSessionQuery.get('view');
   if(requestedNav==='workplace'&&openWorkplace&&!$('nav-workplace').classList.contains('hidden')){
     initialSessionQuery.delete('nav');initialSessionQuery.delete('view');
     const clean=initialSessionQuery.toString();
     try{history.replaceState(null,'',location.pathname+(clean?'?'+clean:''))}catch{}
     void openWorkplace(requestedView||undefined);
   }else if(window.dicePhase2Capabilities?.projects===true&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(requested??'')){window.diceInitialProject={id:requested.toLowerCase(),start:start==='template'?'template':start==='contract_review'&&window.dicePhase2Capabilities?.projectIntake?'contract_review':'manual'};initialSessionQuery.delete('dice_project');initialSessionQuery.delete('project_start');showNavigation('projects')}
   else followInitialLink()
  }
}
async function login(id,password){
  if(loginBusy)return;loginBusy=true;
  try{
    $('loginerr').textContent='';
    const usePassword=typeof password==='string';
    const data=await api(usePassword?'/api/auth/login':'/api/dev/login','POST',usePassword?{user:id,password}:{user:id});
    await activateSession(data.token,data.user)
  }catch(e){if(e.status===401)clearSavedWebSession();token='';person=null;$('loginerr').textContent=t(e.message)}finally{loginBusy=false;$('login-password').value=''}
}
document.querySelectorAll('[data-user]').forEach(b=>b.onclick=()=>login(b.dataset.user));
$('pilot-login').onsubmit=e=>{e.preventDefault();login($('login-user').value,$('login-password').value)};
const appInfo=api('/api/info').then(info=>{window.diceFeedbackInfo={enabled:info.feedback===true,version:info.version};autoRetryEnabled=['0.0.23','0.0.24','0.0.25'].includes(info.version);loginMode=info.mode;applyBoundedMessageCapability(info);workflowSyncEnabled=!!info.chat_list_sync;extendedProfiles=!!info.profile_directory;$('my-profile-open').classList.toggle('hidden',!extendedProfiles);$('fixture-note').classList.toggle('hidden',loginMode!=='fixture');$('fixture-login').classList.toggle('hidden',loginMode!=='fixture');$('pilot-login').classList.toggle('hidden',!info.password_login);return info}).catch(e=>{$('loginerr').textContent=t(e.message)});
async function restoreWebSession(){
 const info=await appInfo;
 if(nativeSearchMode||dedicatedMailWindow||dedicatedCalendarWindow){finishWebStartup();return}
 if(initialSessionQuery.get('oidc_preview')==='1'&&info?.oidc_preview)return;
 if(info?.doul_sso){
  $('oidc-preview-login').classList.remove('hidden');$('oidc-preview-login').onclick=()=>location.assign('/auth/doul/start');
  if(initialSessionQuery.get('doul_sso')==='1'){
   history.replaceState(null,'',location.pathname);loginBusy=true;clearSavedWebSession();token='';
   try{const result=await api('/api/auth/doul/session','POST',{});await activateSession(result.token,result.user)}
   catch(e){token='';person=null;$('loginerr').textContent=t(e.message)}
   finally{loginBusy=false;finishWebStartup(!person)}return
  }
 }
 if(loginBusy||person||(dedicatedChatId&&window.opener))return;
 const stored=savedWebSession();
 if(!stored||info?.mode!=='pilot'||initialSessionQuery.get('search-window')==='1'){finishWebStartup(true);return}
 loginBusy=true;
 try{await activateSession(stored)}
 catch(e){if(e.status===401)clearSavedWebSession();token='';person=null;$('loginerr').textContent=t(e.message)}
 finally{loginBusy=false;finishWebStartup(!person)}
}
document.addEventListener('DOMContentLoaded',()=>void restoreWebSession(),{once:true});
$('logout').onclick=$('mobile-exit').onclick=async()=>{const activeId=person?.id;generation++;endWindowSession();destroyAppShortcuts();clearSavedWebSession();clearAttendanceSession();broadcastLogout(activeId);try{await api('/api/auth/logout','POST',{})}catch{}finally{destroyAppShortcuts();clearRenderedState();$('timeline')?.replaceChildren();token='';person=null;location.reload()}};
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
  const isTasks=view==='tasks'&&typeof tasksPreviewEnabled!=='undefined'&&tasksPreviewEnabled,isContacts=view==='contacts',isWorkplace=view==='workplace'&&$('nav-workplace')&&!$('nav-workplace').classList.contains('hidden'),isPhase2=['calendar','mail','projects'].includes(view)&&window.dicePhase2Capabilities?.[view]===true;
  const wasWorkplace=$('app').dataset.nav==='workplace';
  const returningToMessages=windowVisit?.controller&&$('app').dataset.nav!=='messages';
  $('app').dataset.nav=isWorkplace?'workplace':isPhase2?view:isTasks?'tasks':isContacts?'contacts':'messages';
  if(isWorkplace)$('app').classList.remove('rooms-open');else if(wasWorkplace&&!isContacts&&!isTasks&&!isPhase2&&workplaceReturnRoomsOpen&&(innerWidth<=680||document.documentElement.dataset.diceMobile==='true'))$('app').classList.add('rooms-open');
  applyWorkflowPreferences();
  $('message-list-panel').classList.toggle('hidden',isContacts||isTasks||isPhase2||isWorkplace);
  $('contacts-panel').classList.toggle('hidden',!isContacts);
  if($('tasks-sidebar'))$('tasks-sidebar').classList.toggle('hidden',!isTasks);
  if($('tasks-main'))$('tasks-main').classList.toggle('hidden',!isTasks);
  if($('phase2-main'))$('phase2-main').classList.toggle('hidden',!isPhase2);
  if($('workplace-main'))$('workplace-main').classList.toggle('hidden',!isWorkplace);
  const active='nav-'+$('app').dataset.nav;
  for(const id of ['nav-messages','nav-contacts','nav-tasks','nav-calendar','nav-mail','nav-projects','nav-workplace']){const el=$(id);if(!el)continue;if(id===active)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}
  document.dispatchEvent(new Event('dice-navigation-change'));
  if(returningToMessages&&$('app').dataset.nav==='messages')requestSync();
}
function renderDirectory(){renderDirectoryUI()}
$('nav-messages').onclick=$('contacts-back').onclick=()=>{showNavigation('messages');selectRoomFilter('all')};
$('nav-contacts').onclick=async()=>{
  showNavigation('contacts');
  if(extendedProfiles){await loadOrganizationContacts();return;}
  $('contacts-error').textContent='';$('contact-directory').replaceChildren();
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
$('cancel-reply').onclick=()=>{cancelReplyLookup();stashQuoteDraft();reply=null;updateComposer();saveDrafts()};
// Observed Lark desktop behavior: Enter sends, Shift+Enter inserts a line.
$('text').addEventListener('keydown',e=>{
  if(e.defaultPrevented||!shouldSendKey(e))return;
  e.preventDefault();
  if(room&&!sending)$('form').requestSubmit();
});
$('form').onsubmit=async e=>{
  e.preventDefault();if(!outboxReady||!room||sending||reply?.pending||windowVisit?.failed)return;
  outboxErrors.delete(room);
  if(!queued[room]){
   const r=room;
   sending=true;updateComposer();
   const deadline=Date.now()+1500;
   while(synced.get(r)?.busy&&Date.now()<deadline)await new Promise(resolve=>setTimeout(resolve,30));
   sending=false;updateComposer();
   if(r!==room||windowVisit&&reply?.pending)return;
   const files=fileDrafts.get(room)||[];const text=$('text').value.trim()?$('text').value:files.map(a=>a.filename).join(', ');if(!text.trim()||fileReading)return;const format=$('text').value.trim()?formatPayload():[];queued[room]={client_id:crypto.randomUUID(),...draftSendVersion(room),text,reply_to:reply?.id||null,...(reply?.quoteRange?{reply_range:reply.quoteRange}:{}),mentions:mentionIds(text,room),mention_spans:mentionSpans(text,room),format,...(files.length===1?{attachment:files[0]}:files.length?{attachments:files}:{})};localRoomOperations.set(room,queued[room].client_id);drafts.delete(room);saveQueue();saveDrafts()}
  const r=room,pending=queued[r];sending=true;updateComposer();$('pending').textContent=t('Sending…');
  try{const sent=await sendPending('room',r,pending,'/api/rooms/'+r+'/messages');if(localRoomOperations.get(r)===pending.client_id)localRoomOperations.delete(r);afterDraftSend(r,sent.draft);delete queued[r];drafts.delete(r);fileDrafts.delete(r);formatDrafts.delete(r);mentionDrafts.delete(r);saveQueue();reply=null;$('text').value='';$('pending').textContent='';const following=await nextPending('room',r);if(following)queued[r]=following;sync()}
  catch(e){
    if(e.admissionRejected){
      delete queued[r];
      outboxErrors.set(r,e.message);
    }else if(pending.reply_range&&['Quoted message has changed','Message unavailable'].includes(e.message)){
      await queueOp('block-operation','room',r,pending);delete queued[r];saveQueue();reply=null;
      if(pending.attachments||pending.attachment)fileDrafts.set(r,pending.attachments||[pending.attachment]);
      $('text').value=pending.text;
      formatDrafts.set(r,{text:pending.text,ranges:pending.format});
      mentionDrafts.set(r,{text:pending.text,spans:pending.mention_spans});
      notify('Message unavailable');sync();
    }else if(await blockedOperation('room',r,pending)){
      delete queued[r];drafts.delete(r);fileDrafts.delete(r);formatDrafts.delete(r);mentionDrafts.delete(r);
      if(room===r){reply=null;$('text').value=''}
      outboxErrors.set(r,'Delivery blocked. Review the saved item in Outbox.');
      await updateOutboxReview();
    }else $('pending').textContent=t('Not confirmed. Press Send to retry the same message.');
  }
  finally{if(!queued[r]&&localRoomOperations.get(r)===pending.client_id)localRoomOperations.delete(r);sending=false;updateComposer();saveDrafts()}
};

$('admin-open').onclick=()=>window.open('/admin','_blank','noopener');
