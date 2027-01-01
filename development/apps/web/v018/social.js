let socialView={hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]},socialFingerprint='',reactionTarget=null;
let socialIndexCache=null;
function buildSocialIndex(v){
 const idx={source:v,hidden:new Set(v.hidden||[]),recalled:new Set(v.recalled||[]),reactions:new Map(),mentions:new Map(),threads:new Map()};
 for(const r of v.reactions||[]){const l=idx.reactions.get(r.message_id);if(l)l.push(r);else idx.reactions.set(r.message_id,[r])}
 for(const a of v.mentions||[]){const l=idx.mentions.get(a.message_id);if(l)l.add(a.user_id);else idx.mentions.set(a.message_id,new Set([a.user_id]))}
 for(const th of v.threads||[])if(!idx.threads.has(th.root_id))idx.threads.set(th.root_id,th);
 return idx
}
function socialIndex(){if(!socialIndexCache||socialIndexCache.source!==socialView)socialIndexCache=buildSocialIndex(socialView);return socialIndexCache}
function reactionsFor(id){return socialIndex().reactions.get(id)||[]}
let reactionOpenTimer=null,reactionCloseTimer=null;
const reactionEmojis=["👍","❤️","😂","😮","😢","🎉","🙏","✅","😀","😁","😄","🤣","😊","😍","🥰","😎","🤔","😅","😐","😕","😡","😭","😴","🙄","🤝","👏","🙌","💪","✌️","👌","👀","🔥","💯","⭐","💡","📌","🚀","💙","💚","💛","❌","⚠️","🎯","📅","☕","🎂","🎁","🌟"];
function messagePath(id,action,r=room){return '/api/rooms/'+r+'/messages/'+id+'/'+action}
function availableItem(id){const item=rendered.get(id);return item&&!item.m.hidden&&!item.m.recalled?item:null}
function clearSocial(){
 socialView={hidden:[],recalled:[],reactions:[],mentions:[],threads:[],pins:[],flags:[]};socialFingerprint='';socialIndexCache=null;hideReactionPicker();closeMentionPicker();updatePinUI();updateFlags()
}
function hideReactionPicker(){clearTimeout(reactionOpenTimer);clearTimeout(reactionCloseTimer);if(reactionTarget)rendered.get(reactionTarget)?.block.classList.remove('reaction-open');reactionTarget=null;$('reaction-picker').classList.add('hidden')}
function scheduleReactionPicker(id,anchor){
 clearTimeout(reactionOpenTimer);clearTimeout(reactionCloseTimer);
 reactionOpenTimer=setTimeout(()=>{if(!anchor.isConnected||!availableItem(id)||!anchor.matches(':hover'))return;const r=anchor.getBoundingClientRect();showReactionPicker(id,r.left,r.bottom+2)},180)
}
function scheduleReactionClose(){clearTimeout(reactionOpenTimer);clearTimeout(reactionCloseTimer);reactionCloseTimer=setTimeout(()=>{if(!$('reaction-picker').matches(':hover')&&!rendered.get(reactionTarget)?.block.querySelector('.reaction-trigger:hover'))hideReactionPicker()},260)}
async function changeReaction(id,emoji,active){
 const r=room,g=generation;if(!availableItem(id))return;
 try{await api(messagePath(id,'reaction',r),'POST',{emoji,active});if(g===generation)await refreshSocial(g,r)}
 catch(e){notify(e.message)}
}
function showReactionPicker(id,x,y){
 if(!availableItem(id))return;hideMessageMenu();hideReactionPicker();reactionTarget=id;rendered.get(id)?.block.classList.add('reaction-open');
 const picker=$('reaction-picker');picker.replaceChildren();
 let recent=[];try{recent=JSON.parse(localStorage.getItem('dice.reactions.'+person.id)||'[]').filter(x=>reactionEmojis.includes(x)).slice(0,8)}catch{}
 const quick=document.createElement('div');quick.className='reaction-quick';const grid=document.createElement('div');grid.className='reaction-catalog';
 function addEmoji(container,emoji){const active=reactionsFor(id).some(a=>a.emoji===emoji&&a.user_id===person.id);const b=textNode('button','',emoji);b.type='button';b.setAttribute('aria-label',emoji);b.setAttribute('aria-pressed',String(active));
 b.onclick=()=>{try{localStorage.setItem('dice.reactions.'+person.id,JSON.stringify([emoji,...recent.filter(x=>x!==emoji)].slice(0,8)))}catch{}hideReactionPicker();changeReaction(id,emoji,!active)};container.append(b)}
 for(const emoji of [...new Set([...recent,...reactionEmojis.slice(0,8)])].slice(0,8))addEmoji(quick,emoji);
 const more=textNode('button','reaction-more','−');more.type='button';more.setAttribute('aria-expanded','true');more.setAttribute('aria-label',t('Show fewer reactions'));more.onclick=()=>{const collapsed=grid.classList.toggle('hidden');more.textContent=collapsed?'+':'−';more.setAttribute('aria-expanded',String(!collapsed));more.setAttribute('aria-label',t(collapsed?'More reactions':'Show fewer reactions'));const rect=picker.getBoundingClientRect();picker.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';picker.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px'};quick.append(more);
 for(const emoji of reactionEmojis.filter(e=>!Array.from(quick.querySelectorAll('button')).some(b=>b.textContent===e)))addEmoji(grid,emoji);
 picker.append(quick,grid);
 picker.classList.remove('hidden');const rect=picker.getBoundingClientRect();
 picker.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';picker.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';
}
function wipeUnavailable(item,hidden,recalled){
 item.contents.querySelector('.dice-native-mail-card')?.remove();
 const m=item.m;m.hidden=hidden;m.recalled=recalled;refreshQuoteDraftMarker(item);
 clearMessageTranslation(item);removeMessageMedia(m.id);closeTextPreview(m.id);closeFileInformation(m.id);closeReactionProfile(m.id);item.surface.classList.remove('attachment-only');
 m.text=hidden?'':'Message recalled';m.reply_text=null;m.reply_sender=null;m.attachment=null;m.mentions=[];
 item.bubble.textContent=hidden?'':t('Message recalled');unavailableActions(item);item.flagMarker?.classList.add('hidden');item.m.format=[];item.m.attachments=[];
 item.block.classList.toggle('hidden-message',hidden);item.block.classList.toggle('recalled',!hidden&&recalled);
 item.contents.querySelector('.message-editor')?.remove();item.bubble.classList.remove('hidden');
 if(item.quote)item.quote.replaceChildren();
 item.reactionBox?.replaceChildren();item.threadLink?.classList.add('hidden');item.mentionFlag?.classList.add('hidden');item.fileBox?.replaceChildren();
 if(reply?.id===m.id){
  if(typeof boundedEntryEnabled==='function'&&boundedEntryEnabled()){
   cancelReplyLookup();reply={id:m.id,seq:m.seq,quoteRange:reply.quoteRange,preexistingText:reply.preexistingText,pending:true};
   replyLookup={pending:reply,room,epoch:windowVisit?.identity?.epoch,generation,serial:++replyLookupSerial};
  }else reply=null;
  updateComposer()
 }
 for(const draft of drafts.values())if(draft.reply?.id===m.id)draft.reply=null;
 for(const child of renderedRepliesFor(m.id))if(rendered.get(child.m.id)===child&&child.m.reply_to===m.id){child.m.reply_text=null;child.m.reply_sender=null;if(child.quote)child.quote.textContent=t('Unavailable')}
 if(menuTarget===m.id)hideMessageMenu();if(reactionTarget===m.id)hideReactionPicker();
 if(readTarget===m.id&&$('read-dialog').open)$('read-dialog').close();
 if(recalled&&threadPending.has(m.id))queueOp('block','thread',m.id).catch(()=>notify('Could not preserve pending reply status'));
 if(threadRoot===m.id)closeSidePanel();threadDrafts.delete(m.id);threadPending.delete(m.id);
}
function decorateMessage(item){
 const m=item.m,ix=socialIndex(),hidden=m.hidden||ix.hidden.has(m.id),recalled=m.recalled||ix.recalled.has(m.id);
 if(hidden||recalled){wipeUnavailable(item,!!hidden,!!recalled);return}
 const groups=new Map();
 for(const r of ix.reactions.get(m.id)||[]){
  const list=groups.get(r.emoji)||[];list.push(r);groups.set(r.emoji,list)
 }
 const fingerprint=JSON.stringify([...groups]);
 if(item.reactionFingerprint!==fingerprint){
  item.reactionFingerprint=fingerprint;item.reactionBox.replaceChildren();
  for(const [emoji,list] of groups){
   const own=list.some(r=>r.user_id===person.id),names=list.map(r=>r.name),chip=document.createElement('div');
   chip.className='reaction-chip';chip.title=names.join(', ');chip.dataset.active=String(own);
   const emojiButton=textNode('button','reaction-emoji',emoji);emojiButton.type='button';emojiButton.setAttribute('aria-label',emoji);emojiButton.setAttribute('aria-pressed',String(own));emojiButton.onclick=()=>changeReaction(m.id,emoji,!own);
   const peopleBox=document.createElement('span');peopleBox.className='reaction-names';
   list.slice(0,3).forEach((entry,i)=>{if(i)peopleBox.append(document.createTextNode(', '));const name=textNode('button','reaction-person',entry.name);name.type='button';name.onclick=()=>openReactionProfile(m.id,entry.user_id,entry.name);peopleBox.append(name)});
   chip.append(emojiButton,peopleBox);
   if(names.length>3){const more=textNode('button','reaction-overflow','+'+(names.length-3));more.type='button';more.onclick=()=>openReactionMembers(m.id,emoji);chip.append(more)}
   item.reactionBox.append(chip);
  }
 }
 const mentioned=ix.mentions.get(m.id)?.has(person.id)&&m.sender_id!==person.id;
 item.mentionFlag.textContent=mentioned?t('Mentioned you'):'';item.mentionFlag.classList.toggle('hidden',!mentioned);
 const thread=ix.threads.get(m.id);const count=thread?.count??0;
 item.threadLink.classList.toggle('hidden',!count);
 if(count){item.threadLink.replaceChildren(icon('messages'),textNode('span','',t('{count} thread replies',{count})));if(thread.unread)item.threadLink.append(textNode('span','thread-unread',' · '+thread.unread+' '+t('Unread')))}
 renderFileCard(item);renderActionControls(item);renderFlag(item);renderTranslation(item);
}
async function refreshSocial(g=generation,r=room){
 if(!r||g!==generation||r!==room)return;
 // Local actions must use the same visibility barrier as update wakes.
 if(typeof windowVisit!=='undefined'&&windowVisit&&!windowVisit.unsupported)return sync();
 const data=await api('/api/rooms/'+r+'/social');if(g!==generation||r!==room)return;
 applySocialView(data);
 if(sidePanel==='thread')await refreshThread();
}
function applySocialView(data,publish){
 const before=socialFingerprint;const oldHidden=socialView.hidden.join(','),oldRecall=socialView.recalled.join(',');
 const visibilityChanged=oldHidden!==(data.hidden||[]).join(',')||oldRecall!==(data.recalled||[]).join(',');
 socialView=data;socialIndexCache=null;socialFingerprint=JSON.stringify(data);
 if(typeof mediaBounded!=='undefined'&&mediaBounded&&visibilityChanged)invalidateMediaScope();
 for(const id of new Set([...(data.hidden||[]),...(data.recalled||[])])){closeTextPreview(id);closeFileInformation(id)}
 if(typeof invalidateThreadSourceFromSocial==='function')invalidateThreadSourceFromSocial();
 if(publish)publish();
 else for(const item of rendered.values())decorateMessage(item);
 updatePinUI();updateFlags();
 if(before&&(oldHidden!==data.hidden.join(',')||oldRecall!==data.recalled.join(','))){
  $('search-results').replaceChildren();roomSearchRequest++;
  if(sidePanel==='search'&&$('search-query').value.trim())roomSearch();
  if($('global-dialog').open)performGlobal(false)
 }
}
function attachSocialControls(item){
 item.translationBox=textNode('div','translation-box hidden','');item.bubble.after(item.translationBox);
 item.reactionBox=document.createElement('div');item.reactionBox.className='reactions';item.contents.append(item.reactionBox);
 item.mentionFlag=textNode('div','mention-flag hidden','');item.contents.append(item.mentionFlag);
 item.fileBox=document.createElement('div');item.fileBox.className='file-messages';item.surface.insertBefore(item.fileBox,item.surface.querySelector('.msg-actions'));
 item.threadLink=document.createElement('button');item.threadLink.className='thread-link hidden';item.threadLink.type='button';item.threadLink.onclick=()=>openThread(item.m.id);item.contents.append(item.threadLink);
}
let confirmAction=null;
function confirmMessageAction(id,action){
 const item=availableItem(id);if(!item)return;confirmAction={id,action,r:room,g:generation};
 $('confirm-title').textContent=t(action==='hide'?'Delete for me':'Recall message');
 $('confirm-copy').textContent=t(action==='hide'?'Only your chat history will hide this message. Other participants can still see it.':'Remove the content from everyone’s chat history and leave a recall notice.');
 $('confirm-ok').textContent=t(action==='hide'?'Delete for me':'Recall message');$('action-confirm').showModal()
}
function initSocialUI(){
 $('reaction-picker').addEventListener('pointerenter',()=>clearTimeout(reactionCloseTimer));
 $('reaction-picker').addEventListener('pointerleave',scheduleReactionClose);
 $('reaction-members-close').onclick=()=>$('reaction-members-dialog').close();

 $('mention-toggle').onclick=openMentionPicker;
 $('confirm-cancel').onclick=()=>$('action-confirm').close();
 $('action-confirm').addEventListener('close',()=>{confirmAction=null});
 $('confirm-ok').onclick=async()=>{
  const data=confirmAction;if(!data)return;$('confirm-ok').disabled=true;
  try{await api(messagePath(data.id,data.action,data.r),'POST',{});$('action-confirm').close();if(data.g===generation){await refreshSocial(data.g,data.r);await refreshRooms()}}
  catch(e){notify(e.message)}finally{$('confirm-ok').disabled=false}
 };
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#reaction-picker,.reaction-trigger'))hideReactionPicker();if(!e.target.closest('#mention-picker,#mention-toggle,#text'))closeMentionPicker()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideReactionPicker();closeMentionPicker();updatePinUI();updateFlags()}});
}


let reactionProfileMessage=null;
function closeReactionProfile(id=null){if(id&&id!==reactionProfileMessage)return;reactionProfileMessage=null;if($('reaction-profile-dialog').open)$('reaction-profile-dialog').close();$('reaction-profile-body').replaceChildren()}
function openReactionProfile(id,userId,name){
 if(!availableItem(id)||!reactionsFor(id).some(r=>r.user_id===userId))return;
 reactionProfileMessage=id;const body=$('reaction-profile-body');body.replaceChildren(makeAvatar(userId,name),textNode('strong','',name));
 // Only show identity already returned to this room member. No additional private data.
 if(!$('reaction-profile-dialog').open)$('reaction-profile-dialog').showModal()
}
function openReactionMembers(id,emoji){
 if(!availableItem(id))return;
 const dlg=$('reaction-members-dialog'),body=$('reaction-members-list');body.replaceChildren();
 for(const entry of reactionsFor(id).filter(x=>x.emoji===emoji)){
  const b=document.createElement('button');b.type='button';b.className='member-row reaction-member';
  b.append(makeAvatar(entry.user_id,entry.name),textNode('span','',entry.name));b.onclick=()=>{dlg.close();openReactionProfile(id,entry.user_id,entry.name)};body.append(b)
 }
 if(!dlg.open)dlg.showModal();
}
function initReactionProfiles(){$('reaction-profile-close').onclick=()=>closeReactionProfile();$('reaction-profile-dialog').addEventListener('close',()=>{reactionProfileMessage=null;$('reaction-profile-body').replaceChildren()})}
