let threadRoot=null,threadRequest=0,threadSending=false;
const threadDrafts=new Map(),threadPending=new Map();
function clearThread(){
 if(threadRoot&&!threadPending.has(threadRoot))threadDrafts.set(threadRoot,$('thread-text').value);
 threadRoot=null;threadRequest++;$('thread-panel').classList.add('hidden');
}
function openThread(id){
 if(!availableItem(id))return;
 closeSidePanel();threadRoot=id;sidePanel='thread';document.querySelector('.chat').classList.add('panel-open');
 $('thread-panel').classList.remove('hidden');$('thread-messages').replaceChildren();$('thread-error').textContent='';
 const pending=threadPending.get(id);$('thread-text').value=pending?.text??threadDrafts.get(id)??'';$('thread-text').readOnly=!!pending;$('thread-send').disabled=threadSending;
 refreshThread().catch(e=>{$('thread-error').textContent=t(e.message)});$('thread-text').focus()
}
async function refreshThread(){
 if(!threadRoot||sidePanel!=='thread')return;
 const id=threadRoot,r=room,request=++threadRequest,g=generation;
 const item=availableItem(id);if(!item){closeSidePanel();return}
 const root=$('thread-root');root.replaceChildren(textNode('div','meta',item.m.sender_name+' · '+messageTime(item.m.created_at)),textNode('div','',item.m.text));
 const data=await api(messagePath(id,'thread',r));if(request!==threadRequest||g!==generation||threadRoot!==id)return;
 const el=$('thread-messages');const atBottom=el.scrollHeight-el.scrollTop-el.clientHeight<25;const prior=el.scrollTop;
 el.replaceChildren();
 if(!data.replies.length)el.append(textNode('div','empty-list',t('No thread replies')));
 for(const m of data.replies){const row=document.createElement('div');row.className='thread-message';const body=document.createElement('div');body.className='thread-content';body.append(textNode('div','meta',m.sender_name+' · '+messageTime(m.created_at)),textNode('div','bubble',m.text));row.append(makeAvatar(m.sender_id,m.sender_name),body);el.append(row)}
 if(atBottom)el.scrollTop=el.scrollHeight;else el.scrollTop=prior;
 const last=data.replies.at(-1)?.seq??0;
 if(last>data.last_read&&document.visibilityState==='visible'&&el.scrollHeight-el.scrollTop-el.clientHeight<25)await api(messagePath(id,'thread-read',r),'POST',{seq:last});
}
function initThreadUI(){
 $('thread-close').onclick=closeSidePanel;
 $('thread-form').onsubmit=async e=>{
  e.preventDefault();if(!threadRoot||threadSending||!availableItem(threadRoot))return;
  const id=threadRoot,r=room,g=generation;
  if(!threadPending.has(id)){const text=$('thread-text').value;if(!text.trim())return;threadPending.set(id,{client_id:crypto.randomUUID(),text})}
  const payload=threadPending.get(id);threadSending=true;$('thread-text').readOnly=true;$('thread-send').disabled=true;
  try{await api(messagePath(id,'thread',r),'POST',payload);threadPending.delete(id);threadDrafts.delete(id);if(g===generation&&threadRoot===id){$('thread-text').value='';$('thread-error').textContent='';await refreshThread();await refreshSocial(g,r)}}
  catch(e){if(g===generation&&threadRoot===id)$('thread-error').textContent=t('Thread send not confirmed. Send again to retry.')}
  finally{threadSending=false;$('thread-send').disabled=false;$('thread-text').readOnly=!!threadPending.get(threadRoot)}
 };
 $('thread-text').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.isComposing&&e.keyCode!==229&&matchMedia('(pointer: fine)').matches){e.preventDefault();$('thread-form').requestSubmit()}})
}
