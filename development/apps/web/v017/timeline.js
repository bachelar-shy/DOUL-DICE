let menuTarget=null,readTarget=null,toastTimer=null;
function notify(key){const e=$('toast');e.textContent=t(key);e.classList.remove('hidden');clearTimeout(toastTimer);toastTimer=setTimeout(()=>e.classList.add('hidden'),2400)}
function messageTime(value){return new Date(value).toLocaleTimeString(uiLanguage(),{hour:'2-digit',minute:'2-digit'})}
function dayKey(value){return new Date(value).toDateString()}
function dateLabel(value){
 const d=new Date(value),n=new Date(),y=new Date(n);y.setDate(n.getDate()-1);
 return d.toDateString()===n.toDateString()?t('Today'):d.toDateString()===y.toDateString()?t('Yesterday'):d.toLocaleDateString(uiLanguage(),{year:'numeric',month:'long',day:'numeric'});
}
function updateEmptyTimeline(){
 if(rendered.size||$('timeline').querySelector('.timeline-welcome'))return;
 const item=document.createElement('div');item.className='timeline-welcome';
 item.append(textNode('strong','',t('Start a conversation')),textNode('span','',t('This is the beginning of your conversation.')));$('timeline').append(item);
}
function renderMessageUI(m){
 const existing=rendered.get(m.id);
 if(existing){
   if((existing.m.revision||0)>(m.revision||0))return;
   if(existing.m.revision!==m.revision)clearMessageTranslation(existing);
   existing.m=m;renderFormatted(existing.bubble,m.recalled?t('Message recalled'):m.text,m.recalled||m.hidden?[]:m.format||[],m.recalled||m.hidden?[]:m.mention_spans||[]);existing.edited.textContent=m.revision?t('Edited'):'';
   if(existing.quote)existing.quote.textContent=(m.reply_sender||t('Original message'))+': '+(m.reply_sender?(rendered.get(m.reply_to)?.m.text||m.reply_text||t('Unavailable')):t('Unavailable'));
   decorateMessage(existing);refreshQuotes(m);if(reply?.id===m.id){reply=m.hidden||m.recalled?null:m;updateComposer()}
   return;
 }
 $('timeline').querySelector('.timeline-welcome')?.remove();
 const previous=Array.from(rendered.values()).at(-1)?.m;
 const sameDay=previous&&dayKey(previous.created_at)===dayKey(m.created_at);
 if(!sameDay){const date=textNode('div','date-separator',dateLabel(m.created_at));date.dataset.date=m.created_at;$('timeline').append(date)}
 const grouped=sameDay&&previous.sender_id===m.sender_id&&!m.reply_to&&Date.parse(m.created_at)-Date.parse(previous.created_at)>=0&&Date.parse(m.created_at)-Date.parse(previous.created_at)<300000;
 const block=document.createElement('article');block.className='message'+(m.sender_id===person.id?' own':'')+(grouped?' grouped':'');block.dataset.messageId=m.id;block.tabIndex=0;
 const avatar=makeAvatar(m.sender_id,m.sender_name);
 const contents=document.createElement('div');contents.className='message-content';
 const meta=textNode('p','meta',m.sender_name+' · '+messageTime(m.created_at));contents.append(meta);
 let quote=null;
 if(m.reply_to){quote=textNode('div','reply-quote',(m.reply_sender||t('Original message'))+': '+(m.reply_sender?(rendered.get(m.reply_to)?.m.text||m.reply_text||t('Unavailable')):t('Unavailable')));contents.append(quote)}
 const surface=document.createElement('div');surface.className='message-surface';contents.append(surface);
 const bubble=textNode('div','bubble',m.text);bubble.title=new Date(m.created_at).toLocaleString(uiLanguage(),{dateStyle:'medium',timeStyle:'medium'});renderFormatted(bubble,m.text,m.format||[],m.mention_spans||[]);surface.append(bubble);
 const edited=textNode('div','edited-label',m.revision?t('Edited'):'');contents.append(edited);
 const actions=document.createElement('div');actions.className='msg-actions';
 const btn=document.createElement('button');btn.className='reply-button';btn.type='button';iconButton(btn,'reply','Reply');btn.onclick=()=>{hideMessageMenu();setReply(rendered.get(m.id).m)};actions.append(btn);
 const own=m.sender_id===person.id;
 const react=document.createElement('button');react.className='reaction-trigger';react.type='button';iconButton(react,'like','React');
 react.onclick=e=>{if(e.pointerType==='touch'||matchMedia('(pointer:coarse)').matches){const r=react.getBoundingClientRect();showReactionPicker(m.id,r.left,r.bottom+2);return}hideReactionPicker();const active=socialView.reactions.some(a=>a.message_id===m.id&&a.emoji==='👍'&&a.user_id===person.id);changeReaction(m.id,'👍',!active)};
 react.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')scheduleReactionPicker(m.id,react)});
 react.addEventListener('pointerleave',scheduleReactionClose);
 react.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();const r=react.getBoundingClientRect();showReactionPicker(m.id,r.left,r.bottom+2);$('reaction-picker').querySelector('button')?.focus()}});
 actions.prepend(react);
 const forward=document.createElement('button');forward.type='button';forward.className='hover-forward';iconButton(forward,'forward','Forward');forward.onclick=()=>{if(!sharingRestricted()&&availableItem(m.id)?.m.forwarded?.kind!=='combined')openForward([m.id])};actions.append(forward);
 const thread=document.createElement('button');thread.type='button';iconButton(thread,'thread','Reply in thread');thread.onclick=()=>openThread(m.id);actions.append(thread);
 const more=document.createElement('button');more.type='button';iconButton(more,'more','More actions');more.onclick=e=>{const r=e.currentTarget.getBoundingClientRect();showMessageMenu(m.id,r.right,r.bottom+2)};actions.append(more);
 // Anchor to the visible content or individual attachment, not the entire row.
 let actionAnchor=surface,leaveTimer=null;
 function positionActions(anchor=actionAnchor){
  if(!anchor.isConnected||!surface.contains(anchor)||!anchor.getClientRects().length)anchor=surface;
  if(anchor===surface&&itemVisibleBubble())anchor=bubble;
  function itemVisibleBubble(){return bubble.getClientRects().length&&!surface.classList.contains('has-translation')&&!surface.classList.contains('attachment-only')&&!surface.querySelector('.file-card')}
  actionAnchor=anchor;
  const rect=anchor.getBoundingClientRect(),base=surface.getBoundingClientRect(),viewport=$('timeline'),bounds=viewport.getBoundingClientRect(),size=actions.getBoundingClientRect();
  if(!base.width||!size.width)return;
  const left=own&&viewport.dataset.alignment==='split',gap=3;
  const min=bounds.left+2,max=bounds.left+viewport.clientWidth-size.width-2;
  let x=left?rect.left-size.width-gap:rect.right+gap,y=rect.top;
  const sideFits=x>=min&&x<=max;
  if(!sideFits){
   x=left?rect.left:rect.right-size.width;
   y=rect.top-size.height-gap;
   if(y<bounds.top+2)y=rect.top;
  }
  x=Math.max(min,Math.min(x,Math.max(min,max)));
  y=Math.max(bounds.top+2,Math.min(y,bounds.bottom-size.height-2));
  actions.dataset.side=sideFits?(left?'left':'right'):'corner';
  actions.style.setProperty('--action-x',Math.round(x-base.left)+'px');
  actions.style.setProperty('--action-y',Math.round(y-base.top)+'px');
 }
 surface.addEventListener('pointerover',e=>{
  if(e.pointerType==='touch'||selectionMode||!availableItem(m.id))return;
  clearTimeout(leaveTimer);block.classList.add('action-hover');
  if(!e.target.closest('.msg-actions')){
   const anchor=e.target.closest('.file-card,.image-thumb');
   positionActions(anchor&&surface.contains(anchor)?anchor:surface);
  }
 });
 surface.addEventListener('pointerout',e=>{
  if(e.relatedTarget&&surface.contains(e.relatedTarget))return;
  clearTimeout(leaveTimer);leaveTimer=setTimeout(()=>block.classList.remove('action-hover'),180);
 });
 block.addEventListener('focusin',()=>positionActions());
 block.refreshHoverPosition=()=>positionActions();
 const receipt=document.createElement('button');receipt.type='button';receipt.className='receipt';
 if(own){receipt.onclick=()=>showReadDetails(m.id);surface.append(receipt)}
 surface.append(actions);block.append(avatar,contents);
 let touchTimer=null,touchStart=null;
 function cancelTouch(){clearTimeout(touchTimer);touchTimer=null;touchStart=null}
 block.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||e.target.closest('button,input,textarea,.message-editor')||selectionMode||!availableItem(m.id))return;
  touchStart={x:e.clientX,y:e.clientY};touchTimer=setTimeout(()=>{const p=touchStart;cancelTouch();if(p&&availableItem(m.id))showMessageMenu(m.id,p.x,p.y)},500)
 });
 block.addEventListener('pointermove',e=>{if(touchStart&&Math.hypot(e.clientX-touchStart.x,e.clientY-touchStart.y)>9)cancelTouch()});
 for(const event of ['pointerup','pointercancel','pointerleave'])block.addEventListener(event,cancelTouch);
 block.addEventListener('contextmenu',e=>{if(selectionMode||e.target.closest('.message-editor'))return;e.preventDefault();showMessageMenu(m.id,e.clientX,e.clientY)});
 block.addEventListener('keydown',e=>{if(!selectionMode&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();const r=block.getBoundingClientRect();showMessageMenu(m.id,r.left+50,r.top+20)}});
 $('timeline').append(block);const item={m,block,receipt,bubble,surface,quote,edited,contents,meta};rendered.set(m.id,item);attachSocialControls(item);attachActionControls(item);item.flagMarker=textNode('div','flag-marker hidden','');item.contents.append(item.flagMarker);decorateMessage(item);refreshQuotes(m);
}
function renderReceiptsUI(){
 for(const {m,receipt} of rendered.values()){
  if(m.sender_id!==person.id||m.hidden||m.recalled)continue;
  const other=readers.filter(r=>r.user_id!==person.id&&r.last_seq>=m.seq);
  const label=other.length?t('Read by {names}',{names:other.map(r=>r.name).join(', ')}):t('Sent');
  receipt.replaceChildren(icon(other.length?'read':'clock'),textNode('span','sr-only',label));receipt.dataset.read=other.length?'true':'false';
  receipt.title=t('Read details');receipt.setAttribute('aria-label',t('Read details')+': '+label);
 }
 if(readTarget&&$('read-dialog').open)renderReadDetails(readTarget);
}
function hideMessageMenu(){if(menuTarget)rendered.get(menuTarget)?.block.classList.remove('menu-open');menuTarget=null;$('message-menu').classList.add('hidden')}
function showMessageMenu(id,x,y){
 hideMessageMenu();const item=availableItem(id);if(!item)return;menuTarget=id;
 const menu=$('message-menu');menu.replaceChildren();
 const actions=[['reply','Reply',()=>setReply(rendered.get(id).m)],['messages','Reply in thread',()=>openThread(id)],['smile','React',()=>showReactionPicker(id,x,y)]];
 if(item.m.sender_id===person.id){if(!item.m.forwarded)actions.push(['edit','Edit',()=>openEditor(id)]);actions.push(['read','Read details',()=>showReadDetails(id)])}
 if(!sharingRestricted()&&item.m.forwarded?.kind!=='combined')actions.push(['forward','Forward',()=>openForward([id])]);
 actions.push(['pin',isPinned(id)?'Unpin message':'Pin message',()=>toggleMessagePin(id,!isPinned(id))],['select','Multiselect',()=>startSelection(id)]);
 actions.push(['flag',isFlagged(id)?'Unflag message':'Flag message',()=>toggleFlag(id,!isFlagged(id))]);
 if(translationEnabled&&!item.surface.classList.contains('attachment-only')&&item.m.text.length<=2000&&item.m.forwarded?.kind!=='combined')actions.push(['messages','Translate',()=>translateMessage(id)]);
 if(!sharingRestricted())actions.push(['copy','Copy text',async()=>{try{if(sharingRestricted())return;await navigator.clipboard.writeText(rendered.get(id).m.text);notify('Copied')}catch(e){notify('Could not copy text')}}],['copy','Copy message link',()=>copyMessageLink(id)]);
 actions.push(['trash','Delete for me',()=>confirmMessageAction(id,'hide')]);
 if(item.m.sender_id===person.id)actions.push(['recall','Recall message',()=>confirmMessageAction(id,'recall')]);
 for(const [ico,label,fn] of actions){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');iconButton(b,ico,label,true);b.onclick=()=>{hideMessageMenu();fn()};menu.append(b)}
 item.block.classList.add('menu-open');item.block.refreshHoverPosition?.();menu.classList.remove('hidden');
 const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';menu.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';menu.querySelector('button')?.focus();
}
function renderReadDetails(id){
 const item=rendered.get(id);const body=$('read-body');body.replaceChildren();if(!item)return;
 for(const reader of readers.filter(r=>r.user_id!==person.id)){
  const row=document.createElement('div');row.className='member-row';
  const name=document.createElement('div');name.className='read-name';name.append(makeAvatar(reader.user_id,reader.name),textNode('span','',reader.name));
  const read=reader.last_seq>=item.m.seq;row.append(name,textNode('span','read-state'+(read?' read':''),t(read?'Read':'Not read')));body.append(row);
 }
}
function showReadDetails(id){const item=rendered.get(id);if(!item||item.m.sender_id!==person.id)return;readTarget=id;renderReadDetails(id);if(!$('read-dialog').open)$('read-dialog').showModal()}
function growComposer(){
 const el=$('text');if(el.closest('.composer').classList.contains('expanded')){el.style.removeProperty('height');return}
 el.style.height='30px';el.style.height=Math.min(150,Math.max(30,el.scrollHeight))+'px';
}
function initConversationUI(){
 const timeline=$('timeline');
 function refreshActionGeometry(){
  timeline.dataset.toolbarRoom=timeline.clientWidth>=440?'wide':'narrow';
  for(const el of timeline.querySelectorAll('.message.action-hover,.message.menu-open,.message.reaction-open,.message:focus-within'))el.refreshHoverPosition?.();
 }
 new ResizeObserver(refreshActionGeometry).observe(timeline);
 new MutationObserver(refreshActionGeometry).observe(timeline,{attributes:true,attributeFilter:['data-alignment']});
 timeline.addEventListener('scroll',refreshActionGeometry,{passive:true});

 $('read-close').onclick=()=>$('read-dialog').close();$('read-dialog').addEventListener('close',()=>readTarget=null);
 $('expand-compose').onclick=()=>{const composer=$('text').closest('.composer');const expanded=composer.classList.toggle('expanded');$('expand-compose').setAttribute('aria-pressed',String(expanded));iconButton($('expand-compose'),expanded?'collapse':'expand',expanded?'Collapse composer':'Expand composer');growComposer();$('text').focus()};
 $('text').addEventListener('input',growComposer);
 $('emoji-toggle').onclick=()=>{const p=$('emoji-popover');const open=p.classList.contains('hidden');p.classList.toggle('hidden',!open);$('emoji-toggle').setAttribute('aria-expanded',String(open))};
 const emojis=['😀','😃','😊','🙂','👍','👏','🙏','🎉','✅','❤️','🙌','🤝','💪','👀','💡','📌','📅','🔥','😅','😂','😎','😮','🤔','😢','😬','☕','🚀','⭐'];
 for(const emoji of emojis){const b=textNode('button','',emoji);b.type='button';b.setAttribute('aria-label',emoji);b.onclick=()=>{const input=$('text');if(input.readOnly||!room)return;
  const start=input.selectionStart,end=input.selectionEnd;
  if(input.value.length-(end-start)+emoji.length<=input.maxLength){input.setRangeText(emoji,start,end,'end');input.dispatchEvent(new Event('input',{bubbles:true}));}
  $('emoji-popover').classList.add('hidden');$('emoji-toggle').setAttribute('aria-expanded','false');input.focus()
 };$('emoji-grid').append(b)}
 document.addEventListener('pointerdown',e=>{
  if(!e.target.closest('#message-menu,.msg-actions'))hideMessageMenu();
  if(!e.target.closest('#emoji-popover,#emoji-toggle')){$('emoji-popover').classList.add('hidden');$('emoji-toggle').setAttribute('aria-expanded','false')}
 });
 document.addEventListener('keydown',e=>{if(e.key==='Escape'){hideMessageMenu();$('emoji-popover').classList.add('hidden');$('emoji-toggle').setAttribute('aria-expanded','false')}});
}
function relabelTimeline(){
 for(const item of rendered.values()){
  item.meta.textContent=item.m.sender_name+' · '+messageTime(item.m.created_at);item.bubble.title=new Date(item.m.created_at).toLocaleString(uiLanguage(),{dateStyle:'medium',timeStyle:'medium'});
  item.edited.textContent=item.m.revision?t('Edited'):'';decorateMessage(item);
 }
 for(const el of $('timeline').querySelectorAll('.date-separator'))el.textContent=dateLabel(el.dataset.date);
 if(!rendered.size){$('timeline').querySelector('.timeline-welcome')?.remove();updateEmptyTimeline()}
 renderReceiptsUI();
}
