let threadRoot=null,threadRequest=0,threadSending=false,threadAnchor=null,threadRenderKey=null,threadOpener=null,threadAuthorized=false,threadAbortController=null;
const threadDrafts=new Map(),threadPending=new Map(),localThreadOperations=new Map();
function syncThreadShareControl(pending,reset=false){
 const check=$('thread-share-to-chat'),label=$('thread-share-label');
 if(!check||!label)return;
 const group=typeof rooms!=='undefined'&&rooms.find(r=>r.id===room)?.kind==='group';
 const key=group?'Also send to the group':'Also send to the chat';
 label.dataset.i18n=key;label.textContent=t(key);
 const restricted=sharingRestricted();
 if(pending||reset||restricted)check.checked=!!pending?.also_send_to_chat;
 check.disabled=!!pending||threadSending||restricted;
}
function threadScope(){
 const epoch=typeof rooms!=='undefined'?rooms.find(item=>item.id===room)?.membership_epoch:null;
 if(!person?.id||!token||!room||!epoch)return null;
 return {actor:person.id,login:token,room,epoch,generation};
}
function sameThreadScope(scope){
 const now=threadScope();
 return !!scope&&!!now&&scope.actor===now.actor&&scope.login===now.login&&scope.room===now.room&&scope.epoch===now.epoch&&scope.generation===now.generation;
}
function threadRootRestricted(id=threadRoot){if(typeof socialIndex!=='function'||!id)return false;const index=socialIndex();return index.hidden.has(id)||index.recalled.has(id)}
function clearThread(){
 if(threadRoot&&!threadPending.has(threadRoot))threadDrafts.set(threadRoot,$('thread-text').value);
 threadAbortController?.abort();threadAbortController=null;threadRoot=null;threadAnchor=null;threadRenderKey=null;threadOpener=null;threadAuthorized=false;threadRequest++;$('thread-panel').classList.add('hidden');$('thread-root').replaceChildren();$('thread-messages').replaceChildren();
}
function invalidateThreadSourceFromSocial(){
 if(!threadRoot)return;
 const {hidden,recalled}=socialIndex();if(!hidden.has(threadRoot)&&!recalled.has(threadRoot))return;
 threadAbortController?.abort();threadAbortController=null;threadRequest++;threadAuthorized=false;threadAnchor=null;threadRenderKey=null;
 $('thread-root').replaceChildren();$('thread-messages').replaceChildren();$('thread-error').textContent=t('Message unavailable');
 if(threadPending.has(threadRoot))void queueOp('block','thread',threadRoot).then(()=>updateOutboxReview()).catch(()=>{});
}
function threadUnavailable(request,scope,id){
 if(request!==threadRequest||threadRoot!==id||sidePanel!=='thread'||!sameThreadScope(scope))return;
 threadAuthorized=false;threadRenderKey=null;$('thread-root').replaceChildren();$('thread-messages').replaceChildren();$('thread-error').textContent=t('Message unavailable');
}
async function authorizeThreadRoot(id,scope,request,signal){
 const params=new URLSearchParams({mode:'around',anchor_id:id,limit:'1',membership_epoch:scope.epoch});
 const data=await api('/api/rooms/'+scope.room+'/messages/window?'+params,'GET',undefined,{signal});
 if(request!==threadRequest||threadRoot!==id||sidePanel!=='thread'||!sameThreadScope(scope))return null;
 const m=data?.messages?.[0];
 if(data?.room_id!==scope.room||data.mode!=='around'||data.positioned_by!=='around'||data.membership_epoch!==scope.epoch||data.limit!==1||data.max_limit!==100||data.event_watermark!==null||data.event_cursor_eligible!==false||data.first_unread!==null||typeof data.has_older!=='boolean'||typeof data.has_newer!=='boolean'||!Array.isArray(data.messages)||data.bounds?.count!==1||data.bounds?.oldest_seq!==m?.seq||data.bounds?.newest_seq!==m?.seq||data.anchor?.id!==id||data.anchor?.seq!==m?.seq||data.messages.length!==1||!m||m.id!==id||m.room_id!==scope.room||!Number.isSafeInteger(m.seq)||typeof m.text!=='string'||typeof m.sender_name!=='string'||typeof m.created_at!=='string')throw Error('Invalid thread root response');
 threadAuthorized=true;
 return m;
}
function openThread(id,targetReply=null,opener=document.activeElement){
 const scope=threadScope();if(!scope)return;
 closeSidePanel();
 threadRoot=id;threadAnchor=targetReply;threadAuthorized=false;
 const item=availableItem(id);threadOpener=opener&&item?.block?.contains(opener)?opener:null;
 sidePanel='thread';document.querySelector('.chat').classList.add('panel-open');
 $('thread-panel').classList.remove('hidden');$('thread-messages').replaceChildren();$('thread-root').replaceChildren();$('thread-error').textContent='';
 const pending=threadPending.get(id);$('thread-text').value=pending?.text??threadDrafts.get(id)??'';$('thread-text').readOnly=!!pending;$('thread-send').disabled=!outboxReady||threadSending;syncThreadShareControl(pending,true);
 const request=++threadRequest;
 refreshThread().then(()=>resumeActiveQueue()).catch(()=>threadUnavailable(request,scope,id));
 if(!targetReply)$('thread-text').focus()
}
async function refreshThread(){
 if(!threadRoot||sidePanel!=='thread')return;
 if(threadRootRestricted()){invalidateThreadSourceFromSocial();return}
 const id=threadRoot,scope=threadScope(),request=++threadRequest;
 if(!scope)return;
 threadAbortController?.abort();const operation=new AbortController();threadAbortController=operation;
 try{
  const rootMessage=await authorizeThreadRoot(id,scope,request,operation.signal);if(!rootMessage)return;
  const data=await api(messagePath(id,'thread',scope.room),'GET',undefined,{signal:operation.signal});
  if(request!==threadRequest||threadRoot!==id||sidePanel!=='thread'||!threadAuthorized||!sameThreadScope(scope))return;
  if(!data||!Array.isArray(data.replies)||!Number.isSafeInteger(data.last_read)||data.last_read<0)throw Error('Invalid thread response');
  for(const reply of data.replies)if(typeof reply?.id!=='string'||typeof reply.text!=='string'||typeof reply.sender_name!=='string'||typeof reply.sender_id!=='string'||typeof reply.created_at!=='string'||!Number.isSafeInteger(reply.seq))throw Error('Invalid thread response');
  const freshRoot=await authorizeThreadRoot(id,scope,request,operation.signal);if(!freshRoot)return;
  if(request!==threadRequest||threadRoot!==id||sidePanel!=='thread'||!threadAuthorized||!sameThreadScope(scope))return;
  const root=$('thread-root'),rootText=document.createElement('div');renderFormatted(rootText,freshRoot.text,freshRoot.format||[],freshRoot.mention_spans||[]);root.replaceChildren(textNode('div','meta',freshRoot.sender_name+' · '+messageTime(freshRoot.created_at)),rootText);
  const pending=threadPending.get(id);
  if(pending&&!threadSending){
   const accepted=data.replies.find(reply=>reply.client_id===pending.client_id&&reply.sender_id===scope.actor);
   if(accepted)await reconcileConfirmedOperation('thread',id,accepted).catch(()=>{});
   if(request!==threadRequest||threadRoot!==id||sidePanel!=='thread'||!threadAuthorized||!sameThreadScope(scope))return;
  }
  const el=$('thread-messages');const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<25;const prior=el.scrollTop;
  const canShare=!sharingRestricted();syncThreadShareControl(threadPending.get(id));
  const renderKey=JSON.stringify([canShare,data.replies.map(reply=>[reply.id,reply.sender_name,reply.text])]);
  if(renderKey!==threadRenderKey){
   threadRenderKey=renderKey;el.replaceChildren();
   if(!data.replies.length)el.append(textNode('div','empty-list',t('No thread replies')));
   for(const reply of data.replies){
    const row=document.createElement('div');row.className='thread-message';row.dataset.threadReply=reply.id;row.tabIndex=-1;
    const body=document.createElement('div');body.className='thread-content';const bubble=document.createElement('div');bubble.className='bubble';renderFormatted(bubble,reply.text);body.append(textNode('div','meta',reply.sender_name+' · '+messageTime(reply.created_at)),bubble);row.append(makeAvatar(reply.sender_id,reply.sender_name),body);
    if(canShare){const copy=document.createElement('button');copy.type='button';copy.className='icon-button thread-copy-link';copy.title=t('Copy thread reply link');copy.setAttribute('aria-label',copy.title);copy.append(icon('copy'));copy.onclick=()=>copyMessageLink(id,reply.id);row.append(copy)}
    el.append(row);
   }
   el.scrollTop=atBottom?el.scrollHeight:prior;
  }
  if(threadAnchor){const row=[...el.children].find(child=>child.dataset.threadReply===threadAnchor);threadAnchor=null;if(!row){notify('Message unavailable');return}el.scrollTop+=row.getBoundingClientRect().top-el.getBoundingClientRect().top-(el.clientHeight-row.offsetHeight)/2;row.focus({preventScroll:true});row.classList.add('thread-link-target');setTimeout(()=>row.classList.remove('thread-link-target'),1600)}
  const last=data.replies.at(-1)?.seq??0;
  if(last>data.last_read&&document.visibilityState==='visible'&&el.scrollHeight-el.scrollTop-el.clientHeight<25&&request===threadRequest&&threadAuthorized&&sameThreadScope(scope)){
   try{await api(messagePath(id,'thread-read',scope.room),'POST',{seq:last},{signal:operation.signal})}catch(error){if([401,403,404,409].includes(error.status))threadUnavailable(request,scope,id);throw error}
  }
 }catch(error){if(request===threadRequest&&threadRoot===id&&sidePanel==='thread'&&sameThreadScope(scope)){if([401,403,404,409].includes(error?.status))threadUnavailable(request,scope,id);else $('thread-error').textContent=t('Thread unavailable')}throw error}
}
function dismissThread(){
 const item=availableItem(threadRoot),opener=threadOpener;closeSidePanel();
 const target=opener?.isConnected&&opener.getClientRects().length?opener:item?.block;
 if(target?.isConnected&&target.getClientRects().length)target.focus({preventScroll:true});
}
function initThreadUI(){
 $('thread-close').onclick=dismissThread;
 $('thread-panel').addEventListener('keydown',event=>{if(event.key!=='Escape'||event.defaultPrevented||event.isComposing||event.keyCode===229||sidePanel!=='thread'||document.querySelector('dialog[open]'))return;event.preventDefault();event.stopPropagation();dismissThread()});
 $('thread-form').onsubmit=async e=>{
  e.preventDefault();if(!outboxReady||!threadRoot||threadSending)return;
  if(threadRootRestricted()){invalidateThreadSourceFromSocial();return}
  const id=threadRoot,scope=threadScope();if(!scope)return;const request=++threadRequest;
  threadAbortController?.abort();const operation=new AbortController();threadAbortController=operation;
  if(!threadPending.has(id)){const text=$('thread-text').value;if(!text.trim())return;const share=!!$('thread-share-to-chat')?.checked;if(share&&sharingRestricted()){$('thread-error').textContent=t('Sharing is restricted');return}threadPending.set(id,{client_id:crypto.randomUUID(),text,...(share?{also_send_to_chat:true}:{})});localThreadOperations.set(id,threadPending.get(id).client_id)}
  const payload=threadPending.get(id);threadSending=true;$('thread-text').readOnly=true;$('thread-send').disabled=true;syncThreadShareControl(payload);
  try{
   await authorizeThreadRoot(id,scope,request,operation.signal);if(request!==threadRequest||threadRoot!==id||!threadAuthorized||!sameThreadScope(scope))return;
   await sendPending('thread',id,payload,messagePath(id,'thread',scope.room));
   if(request!==threadRequest||threadRoot!==id||!sameThreadScope(scope))return;
   threadPending.delete(id);threadDrafts.delete(id);const following=await nextPending('thread',id);if(following)threadPending.set(id,following);
   if(request===threadRequest&&threadRoot===id&&sidePanel==='thread'&&sameThreadScope(scope)){$('thread-text').value=following?.text||'';syncThreadShareControl(following,true);$('thread-error').textContent='';await refreshThread();await refreshSocial(scope.generation,scope.room)}
  }catch(error){
   const blocked=await blockedOperation('thread',id,payload);
   if(error.admissionRejected||blocked)threadPending.delete(id);
   if(blocked){threadDrafts.delete(id);if(request===threadRequest&&threadRoot===id)$('thread-text').value='';await updateOutboxReview()}
   if(request===threadRequest&&threadRoot===id&&sidePanel==='thread'&&sameThreadScope(scope)&&![401,403,404,409].includes(error?.status))$('thread-error').textContent=t(blocked?'Delivery blocked. Review the saved item in Outbox.':error.admissionRejected?error.message:'Thread send not confirmed. Send again to retry.');
  }finally{
   if(localThreadOperations.get(id)===payload.client_id&&!threadPending.has(id))localThreadOperations.delete(id);
   threadSending=false;if(threadRoot===id){$('thread-send').disabled=!outboxReady;$('thread-text').readOnly=!!threadPending.get(id);syncThreadShareControl(threadPending.get(id),!threadPending.has(id))}
  }
 };
 $('thread-text').addEventListener('keydown',e=>{if(shouldSendKey(e)){e.preventDefault();$('thread-form').requestSubmit()}})
}
