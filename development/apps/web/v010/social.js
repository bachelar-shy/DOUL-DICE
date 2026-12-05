let socialView={hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]},socialFingerprint='',reactionTarget=null;
const chosenMentions=new Map();
const reactionEmojis=['👍','❤️','😂','😮','😢','🎉','🙏','✅'];
function messagePath(id,action,r=room){return '/api/rooms/'+r+'/messages/'+id+'/'+action}
function availableItem(id){const item=rendered.get(id);return item&&!item.m.hidden&&!item.m.recalled?item:null}
function clearSocial(){
 socialView={hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]};socialFingerprint='';hideReactionPicker();$('mention-picker').classList.add('hidden');updatePinUI();updateFlags()
}
function hideReactionPicker(){reactionTarget=null;$('reaction-picker').classList.add('hidden')}
async function changeReaction(id,emoji,active){
 const r=room,g=generation;if(!availableItem(id))return;
 try{await api(messagePath(id,'reaction',r),'POST',{emoji,active});if(g===generation)await refreshSocial(g,r)}
 catch(e){notify(e.message)}
}
function showReactionPicker(id,x,y){
 if(!availableItem(id))return;hideMessageMenu();reactionTarget=id;
 const picker=$('reaction-picker');picker.replaceChildren();
 for(const emoji of reactionEmojis){
  const active=socialView.reactions.some(a=>a.message_id===id&&a.emoji===emoji&&a.user_id===person.id);
  const b=textNode('button','',emoji);b.type='button';b.setAttribute('aria-label',emoji);b.setAttribute('aria-pressed',String(active));
  b.onclick=()=>{hideReactionPicker();changeReaction(id,emoji,!active)};picker.append(b)
 }
 picker.classList.remove('hidden');const rect=picker.getBoundingClientRect();
 picker.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';picker.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';
}
function wipeUnavailable(item,hidden,recalled){
 const m=item.m;m.hidden=hidden;m.recalled=recalled;
 m.text=hidden?'':'Message recalled';m.reply_text=null;m.reply_sender=null;m.attachment=null;m.mentions=[];
 item.bubble.textContent=hidden?'':t('Message recalled');unavailableActions(item);item.flagMarker?.classList.add('hidden');item.m.format=[];item.m.attachments=[];
 item.block.classList.toggle('hidden-message',hidden);item.block.classList.toggle('recalled',!hidden&&recalled);
 item.contents.querySelector('.message-editor')?.remove();item.bubble.classList.remove('hidden');
 if(item.quote)item.quote.replaceChildren();
 item.reactionBox?.replaceChildren();item.threadLink?.classList.add('hidden');item.mentionFlag?.classList.add('hidden');item.fileBox?.replaceChildren();
 if(reply?.id===m.id){reply=null;updateComposer()}
 for(const draft of drafts.values())if(draft.reply?.id===m.id)draft.reply=null;
 for(const child of rendered.values())if(child.m.reply_to===m.id){child.m.reply_text=null;child.m.reply_sender=null;if(child.quote)child.quote.textContent=t('Unavailable')}
 if(menuTarget===m.id)hideMessageMenu();if(reactionTarget===m.id)hideReactionPicker();
 if(readTarget===m.id&&$('read-dialog').open)$('read-dialog').close();
 if(threadRoot===m.id)closeSidePanel();threadDrafts.delete(m.id);threadPending.delete(m.id);
}
function decorateMessage(item){
 const m=item.m,hidden=m.hidden||socialView.hidden.includes(m.id),recalled=m.recalled||socialView.recalled.includes(m.id);
 if(hidden||recalled){wipeUnavailable(item,!!hidden,!!recalled);return}
 const groups=new Map();
 for(const r of socialView.reactions.filter(r=>r.message_id===m.id)){
  const list=groups.get(r.emoji)||[];list.push(r);groups.set(r.emoji,list)
 }
 const fingerprint=JSON.stringify([...groups]);
 if(item.reactionFingerprint!==fingerprint){
  item.reactionFingerprint=fingerprint;item.reactionBox.replaceChildren();
  for(const [emoji,list] of groups){
   const own=list.some(r=>r.user_id===person.id);const b=textNode('button','reaction-chip',emoji+' '+list.length);b.type='button';b.title=list.map(r=>r.name).join(', ');b.setAttribute('aria-pressed',String(own));b.onclick=()=>changeReaction(m.id,emoji,!own);item.reactionBox.append(b)
  }
 }
 const mentioned=socialView.mentions.some(a=>a.message_id===m.id&&a.user_id===person.id)&&m.sender_id!==person.id;
 item.mentionFlag.textContent=mentioned?t('Mentioned you'):'';item.mentionFlag.classList.toggle('hidden',!mentioned);
 const thread=socialView.threads.find(a=>a.root_id===m.id);const count=thread?.count??0;
 item.threadLink.classList.toggle('hidden',!count);
 if(count){item.threadLink.replaceChildren(icon('messages'),textNode('span','',t('{count} thread replies',{count})));if(thread.unread)item.threadLink.append(textNode('span','thread-unread',' · '+thread.unread+' '+t('Unread')))}
 renderFileCard(item);renderActionControls(item);renderFlag(item);
}
async function refreshSocial(g=generation,r=room){
 if(!r)return;
 const data=await api('/api/rooms/'+r+'/social');if(g!==generation||r!==room)return;
 const before=socialFingerprint;const oldHidden=socialView.hidden.join(','),oldRecall=socialView.recalled.join(',');
 socialView=data;socialFingerprint=JSON.stringify(data);
 for(const item of rendered.values())decorateMessage(item);updatePinUI();updateFlags();
 if(before&&(oldHidden!==data.hidden.join(',')||oldRecall!==data.recalled.join(','))){
  $('search-results').replaceChildren();roomSearchRequest++;
  if(sidePanel==='search'&&$('search-query').value.trim())roomSearch();
  if($('global-dialog').open)performGlobal(false)
 }
 if(sidePanel==='thread')await refreshThread();
}
function attachSocialControls(item){
 item.reactionBox=document.createElement('div');item.reactionBox.className='reactions';item.contents.append(item.reactionBox);
 item.mentionFlag=textNode('div','mention-flag hidden','');item.contents.append(item.mentionFlag);
 item.fileBox=document.createElement('div');item.contents.append(item.fileBox);
 item.threadLink=document.createElement('button');item.threadLink.className='thread-link hidden';item.threadLink.type='button';item.threadLink.onclick=()=>openThread(item.m.id);item.contents.append(item.threadLink);
}
let confirmAction=null;
function confirmMessageAction(id,action){
 const item=availableItem(id);if(!item)return;confirmAction={id,action,r:room,g:generation};
 $('confirm-title').textContent=t(action==='hide'?'Delete for me':'Recall message');
 $('confirm-copy').textContent=t(action==='hide'?'Only your chat history will hide this message. Other participants can still see it.':'Remove the content from everyone’s chat history and leave a recall notice.');
 $('confirm-ok').textContent=t(action==='hide'?'Delete for me':'Recall message');$('action-confirm').showModal()
}
function openMentionPicker(){
 if(!room||sending||queued[room])return;
 const el=$('mention-picker');if(!el.classList.contains('hidden')){el.classList.add('hidden');return}
 el.replaceChildren();
 const candidates=readers.filter(p=>p.user_id!==person.id);
 if(!candidates.length)el.append(textNode('p','note',t('No other members')));
 for(const p of candidates){
  const b=document.createElement('button');b.type='button';b.append(makeAvatar(p.user_id,p.name),textNode('span','',p.name));
  b.onclick=()=>{
   if(!room||sending||queued[room])return;
   const input=$('text'),label='@'+p.name+' ',a=input.selectionStart,z=input.selectionEnd;
   if(input.value.length-(z-a)+label.length>input.maxLength)return;
   input.setRangeText(label,a,z,'end');
   const map=chosenMentions.get(room)||new Map();map.set(p.user_id,p.name);chosenMentions.set(room,map);
   input.dispatchEvent(new Event('input',{bubbles:true}));el.classList.add('hidden');input.focus()
  };el.append(b)
 }
 el.classList.remove('hidden')
}
function mentionIds(text,r){return [...(chosenMentions.get(r)||new Map())].filter(([id,name])=>text.includes('@'+name)).map(([id])=>id).sort()}
function initSocialUI(){
 $('mention-toggle').onclick=openMentionPicker;
 $('confirm-cancel').onclick=()=>$('action-confirm').close();
 $('action-confirm').addEventListener('close',()=>{confirmAction=null});
 $('confirm-ok').onclick=async()=>{
  const data=confirmAction;if(!data)return;$('confirm-ok').disabled=true;
  try{await api(messagePath(data.id,data.action,data.r),'POST',{});$('action-confirm').close();if(data.g===generation){await refreshSocial(data.g,data.r);await refreshRooms()}}
  catch(e){notify(e.message)}finally{$('confirm-ok').disabled=false}
 };
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#reaction-picker,.reaction-trigger'))hideReactionPicker();if(!e.target.closest('#mention-picker,#mention-toggle'))$('mention-picker').classList.add('hidden')});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideReactionPicker();$('mention-picker').classList.add('hidden');updatePinUI();updateFlags()}});
}
