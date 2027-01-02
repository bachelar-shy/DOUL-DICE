let menuTarget=null,menuAnchor=null,readTarget=null,readAnchor=null,readDetailsKey=null,toastTimer=null;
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
   updateRenderedItem(existing,m);renderFormatted(existing.bubble,m.recalled?t('Message recalled'):m.text,m.recalled||m.hidden?[]:m.format||[],m.recalled||m.hidden?[]:m.mention_spans||[]);existing.edited.textContent=m.revision?t('Edited'):'';
   if(existing.quote)existing.quote.textContent=replyQuoteLabel(m);
   decorateMessage(existing);refreshQuotes(m);refreshReplySource(m);refreshQuoteDraftMarker(existing);if(typeof renderTaskSourceCards==='function')renderTaskSourceCards(existing);window.diceRenderMailCard?.(existing);
   return;
 }
 const timeline=$('timeline'),welcome=timeline.firstElementChild;
 if(welcome?.classList.contains('timeline-welcome'))welcome.remove();
 const previous=lastRenderedMessage();
 const sameDay=previous&&dayKey(previous.created_at)===dayKey(m.created_at);
 if(!sameDay&&m.created_at){const date=textNode('div','date-separator',dateLabel(m.created_at));date.dataset.date=m.created_at;$('timeline').append(date)}
 const grouped=sameDay&&previous.sender_id===m.sender_id&&!m.reply_to&&Date.parse(m.created_at)-Date.parse(previous.created_at)>=0&&Date.parse(m.created_at)-Date.parse(previous.created_at)<300000;
 const block=document.createElement('article');block.className='message'+(m.sender_id===person.id?' own':'')+(grouped?' grouped':'');block.dataset.messageId=m.id;block.tabIndex=0;
 const avatar=makeAvatar(m.sender_id,m.sender_name);
 const contents=document.createElement('div');contents.className='message-content';
 // The bounded reducer strips author and timestamp from restricted placeholders.
 const meta=textNode('p','meta',m.created_at?m.sender_name+' · '+messageTime(m.created_at):'');contents.append(meta);
 let quote=null;
 if(m.reply_to){quote=textNode('div','reply-quote',replyQuoteLabel(m));contents.append(quote)}
 const surface=document.createElement('div');surface.className='message-surface';contents.append(surface);
 const bubble=textNode('div','bubble',m.text);if(m.created_at)bubble.title=new Date(m.created_at).toLocaleString(uiLanguage(),{dateStyle:'medium',timeStyle:'medium'});renderFormatted(bubble,m.text,m.format||[],m.mention_spans||[]);surface.append(bubble);
 const edited=textNode('div','edited-label',m.revision?t('Edited'):'');contents.append(edited);
 const actions=document.createElement('div');actions.className='msg-actions';actions.setAttribute('role','group');actions.setAttribute('aria-label',t('More actions'));
 const btn=document.createElement('button');btn.className='reply-button';btn.type='button';iconButton(btn,'reply','Reply');btn.onclick=()=>{hideMessageMenu();setReply(rendered.get(m.id).m)};actions.append(btn);
 const own=m.sender_id===person.id;
 const react=document.createElement('button');react.className='reaction-trigger';react.type='button';iconButton(react,'like','React');
 react.onclick=e=>{if(e.pointerType==='touch'||matchMedia('(pointer:coarse)').matches){const r=react.getBoundingClientRect();showReactionPicker(m.id,r.left,r.bottom+2);return}hideReactionPicker();const active=socialView.reactions.some(a=>a.message_id===m.id&&a.emoji==='👍'&&a.user_id===person.id);changeReaction(m.id,'👍',!active)};
 react.addEventListener('pointerenter',e=>{if(e.pointerType!=='touch')scheduleReactionPicker(m.id,react)});
 react.addEventListener('pointerleave',scheduleReactionClose);
 react.addEventListener('keydown',e=>{if(e.key==='ArrowDown'){e.preventDefault();const r=react.getBoundingClientRect();showReactionPicker(m.id,r.left,r.bottom+2);$('reaction-picker').querySelector('button')?.focus()}});
 actions.prepend(react);
 const forward=document.createElement('button');forward.type='button';forward.className='hover-forward';iconButton(forward,'forward','Forward');forward.onclick=()=>{if(!sharingRestricted()&&!availableItem(m.id)?.m.typed_card_kind&&availableItem(m.id)?.m.forwarded?.kind!=='combined')openForward([m.id])};actions.append(forward);
 const thread=document.createElement('button');thread.type='button';iconButton(thread,'thread','Reply in thread');thread.onclick=()=>openThread(m.id,null,thread);actions.append(thread);
 const more=document.createElement('button');more.type='button';iconButton(more,'more','More actions');more.onclick=e=>{const r=e.currentTarget.getBoundingClientRect();showMessageMenu(m.id,r.right,r.bottom+2,e.currentTarget)};actions.append(more);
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
 actions.addEventListener('keydown',e=>{
  const buttons=[...actions.querySelectorAll('button:not(:disabled)')].filter(b=>b.getClientRects().length),i=buttons.indexOf(document.activeElement);if(i<0||!buttons.length)return;
  const n=e.key==='ArrowRight'?(i+1)%buttons.length:e.key==='ArrowLeft'?(i+buttons.length-1)%buttons.length:e.key==='Home'?0:e.key==='End'?buttons.length-1:-1;
  if(n>=0){e.preventDefault();buttons[n].focus({preventScroll:true})}
 });
 block.refreshHoverPosition=()=>positionActions();
 const receipt=document.createElement('button');receipt.type='button';receipt.className='receipt';
 if(own){
  receipt.setAttribute('aria-haspopup','dialog');receipt.setAttribute('aria-controls','read-dialog');receipt.setAttribute('aria-expanded','false');
  receipt.onclick=()=>showReadDetails(m.id);surface.append(receipt)
 }
 const quoteDraftMarker=textNode('span','quote-draft-dot hidden','');quoteDraftMarker.setAttribute('role','img');quoteDraftMarker.setAttribute('aria-label',t('Draft'));
 surface.append(actions,quoteDraftMarker);block.append(avatar,contents);
 let touchTimer=null,touchStart=null;
 function cancelTouch(){clearTimeout(touchTimer);touchTimer=null;touchStart=null}
 block.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch'||e.target.closest('a,button,input,textarea,.message-editor')||selectionMode||!availableItem(m.id))return;
  touchStart={x:e.clientX,y:e.clientY};touchTimer=setTimeout(()=>{const p=touchStart;cancelTouch();if(p&&availableItem(m.id))showMessageMenu(m.id,p.x,p.y)},500)
 });
 block.addEventListener('pointermove',e=>{if(touchStart&&Math.hypot(e.clientX-touchStart.x,e.clientY-touchStart.y)>9)cancelTouch()});
 for(const event of ['pointerup','pointercancel','pointerleave'])block.addEventListener(event,cancelTouch);
 block.addEventListener('contextmenu',e=>{if(selectionMode||e.target.closest('.message-editor'))return;e.preventDefault();showMessageMenu(m.id,e.clientX,e.clientY)});
 block.addEventListener('keydown',e=>{if(!selectionMode&&(e.key==='ContextMenu'||e.shiftKey&&e.key==='F10')){e.preventDefault();const r=block.getBoundingClientRect();showMessageMenu(m.id,r.left+50,r.top+20)}});
 $('timeline').append(block);const item={m,block,receipt,bubble,surface,quote,edited,contents,meta,quoteDraftMarker};recordRenderedItem(item);attachSocialControls(item);attachActionControls(item);item.flagMarker=textNode('div','flag-marker hidden','');item.contents.append(item.flagMarker);decorateMessage(item);refreshQuotes(m);refreshReplySource(m);refreshQuoteDraftMarker(item);if(typeof renderTaskSourceCards==='function')renderTaskSourceCards(item);window.diceRenderMailCard?.(item);
}
// The live room endpoint returns each current member once. A changed membership
// intentionally changes the denominator for older messages on this client.
function readReceiptRecipients(){
 const recipients=new Map();
 for(const reader of readers){
  if(reader.user_id===person.id)continue;
  const previous=recipients.get(reader.user_id);
  if(!previous||reader.last_seq>previous.last_seq)recipients.set(reader.user_id,reader);
 }
 return [...recipients.values()];
}
function readReceiptIcon(state){
 const result=icon(state==='none'?'clock':'read');
 if(state==='partial')result.querySelector('path').setAttribute('d','M8.5 12h7');
 return result;
}
function renderReceiptsUI(){
 const recipients=readReceiptRecipients();
 const group=rooms.some(r=>r.id===room&&r.kind==='group');
 const number=new Intl.NumberFormat(uiLanguage());
 for(const {m,receipt} of rendered.values()){
  if(m.sender_id!==person.id||!availableItem(m.id))continue;
  const seen=recipients.filter(r=>r.last_seq>=m.seq);
  const count=seen.length,total=recipients.length;
  const state=count===0?'none':count===total?'all':'partial';
  const ratio=number.format(count)+'/'+number.format(total);
  const label=group&&total>1?t('Read')+' '+ratio:count?t('Read by {names}',{names:seen.map(r=>r.name).join(', ')}):t('Sent');
  const presentation=JSON.stringify([state,label,group,total,ratio]);
  if(receipt.dataset.presentation!==presentation){
   receipt.replaceChildren(readReceiptIcon(state));
   if(group&&total)receipt.append(textNode('span','receipt-count',ratio));
   receipt.classList.toggle('receipt-group',group&&total>0);
   receipt.dataset.state=state;
   receipt.dataset.read=String(count>0);
   receipt.dataset.presentation=presentation;
   receipt.title=t('Read details')+': '+label;receipt.setAttribute('aria-label',receipt.title);
  }
 }
 if(readTarget&&$('read-dialog').open)renderReadDetails(readTarget);
}
function hideMessageMenu(restoreFocus=false){
 const block=menuTarget&&rendered.get(menuTarget)?.block,anchor=menuAnchor;
 $('message-menu').classList.add('hidden');
 if(restoreFocus){const focus=anchor?.isConnected&&anchor.getClientRects().length?anchor:block;if(focus?.isConnected&&focus.getClientRects().length)focus.focus({preventScroll:true})}
 block?.classList.remove('menu-open');menuTarget=null;menuAnchor=null;
}
function selectedReplyRange(item){
 const selection=window.getSelection();
 if(!selection||selection.rangeCount!==1||selection.isCollapsed)return null;
 const range=selection.getRangeAt(0);
 if(!item.bubble.contains(range.startContainer)||!item.bubble.contains(range.endContainer))return null;
 const prefix=document.createRange();
 prefix.selectNodeContents(item.bubble);
 prefix.setEnd(range.startContainer,range.startOffset);
 const start=prefix.toString().length,text=range.toString(),end=start+text.length;
 if(!text.trim()||item.m.text.slice(start,end)!==text)return null;
 return {start,end,revision:item.m.revision||0};
}
function showMessageMenu(id,x,y,anchor=null){
 hideMessageMenu();const item=availableItem(id);if(!item)return;menuTarget=id;menuAnchor=anchor||item.block;
 const quoteRange=selectedReplyRange(item);
 const menu=$('message-menu');menu.replaceChildren();
 const actions=[['reply','Reply',()=>setReply(availableItem(id)?.m,quoteRange)],['messages','Reply in thread',()=>openThread(id)],['smile','React',()=>showReactionPicker(id,x,y)]];
 if(item.m.sender_id===person.id){if(!item.m.forwarded&&!item.m.typed_card_kind)actions.push(['edit','Edit',()=>openEditor(id)]);actions.push(['read','Read details',()=>showReadDetails(id)])}
 if(!sharingRestricted()&&canOfferProjectMessageLink(item.m,person?.id))actions.push(['link','Link to project',()=>void openProjectMessageLink(id)]);
 if(!sharingRestricted()&&!item.m.typed_card_kind&&item.m.forwarded?.kind!=='combined')actions.push(['forward','Forward',()=>openForward([id])]);
 actions.push(['pin',isPinned(id)?'Unpin message':'Pin message',()=>toggleMessagePin(id,!isPinned(id))],['select','Multiselect',()=>startSelection(id)]);
 actions.push(['flag',isFlagged(id)?'Unflag message':'Flag message',()=>toggleFlag(id,!isFlagged(id))]);
 if(translationEnabled&&!item.m.typed_card_kind&&!item.surface.classList.contains('attachment-only')&&item.m.text.length<=2000&&item.m.forwarded?.kind!=='combined')actions.push(['messages','Translate',()=>translateMessage(id)]);
 if(!sharingRestricted())actions.push(['copy','Copy text',async()=>{try{if(sharingRestricted())return;await navigator.clipboard.writeText(rendered.get(id).m.text);notify('Copied')}catch(e){notify('Could not copy text')}}],['copy','Copy message link',()=>copyMessageLink(id)]);
 if(typeof tasksPreviewEnabled!=='undefined'&&tasksPreviewEnabled&&!sharingRestricted()&&!item.m.typed_card_kind&&item.m.forwarded?.kind!=='combined')actions.push(['select','Create task from message',()=>openTaskCreate({roomId:room,messageId:id,title:item.m.text,revision:item.m.revision??0})]);
 actions.push(['trash','Delete for me',()=>confirmMessageAction(id,'hide')]);
 if(item.m.sender_id===person.id)actions.push(['recall','Recall message',()=>confirmMessageAction(id,'recall')]);
 for(const [ico,label,fn] of actions){const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');iconButton(b,ico,label,true);b.onclick=()=>{hideMessageMenu(true);fn()};menu.append(b)}
 item.block.classList.add('menu-open');item.block.refreshHoverPosition?.();menu.classList.remove('hidden');
 const rect=menu.getBoundingClientRect();menu.style.left=Math.max(4,Math.min(x,innerWidth-rect.width-4))+'px';menu.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';menu.querySelector('button')?.focus();
 // Ask the server for a current moderator grant rather than trusting a
 // cached role. Recheck the active room/menu before rendering the action.
 if(item.m.sender_id!==person.id){
  const r=room,marker=Symbol();menu.recallMarker=marker;
  void (async()=>{try{
   const p=await api('/api/rooms/'+encodeURIComponent(r)+'/messages/'+encodeURIComponent(id)+'/recall-permission');
   if(!p.allowed||!p.moderator||room!==r||menuTarget!==id||menu.recallMarker!==marker||menu.classList.contains('hidden'))return;
   const b=document.createElement('button');b.type='button';b.setAttribute('role','menuitem');iconButton(b,'recall','Recall as moderator',true);b.onclick=()=>{hideMessageMenu(true);confirmMessageAction(id,'recall')};menu.append(b);
   const rect=menu.getBoundingClientRect();menu.style.top=Math.max(4,Math.min(y,innerHeight-rect.height-4))+'px';
  }catch{}})()
 }
}
function renderReadDetails(id){
 const item=availableItem(id),dialog=$('read-dialog');
 if(!item||item.m.sender_id!==person.id){if(dialog.open)dialog.close();return}
 const recipients=readReceiptRecipients();
 const key=JSON.stringify([id,uiLanguage(),recipients]);
 if(key===readDetailsKey)return;
 readDetailsKey=key;
 const body=$('read-body'),scroll=body.scrollTop,format=new Intl.NumberFormat(uiLanguage());
 const seen=[],unseen=[];
 for(const reader of recipients)(reader.last_seq>=item.m.seq?seen:unseen).push(reader);
 function section(label,list,read){
  const el=document.createElement('section');
  el.className='receipt-people';
  el.dataset.read=String(read);
  const title=textNode('h3','receipt-heading',t(label)+' · '+format.format(list.length));
  title.id=read?'receipt-read-heading':'receipt-unread-heading';
  el.setAttribute('aria-labelledby',title.id);
  el.append(title);
  if(!list.length){const dash=textNode('p','receipt-empty','—');dash.setAttribute('aria-hidden','true');el.append(dash);return el}
  const people=document.createElement('ul');
  for(const reader of list){
   const row=document.createElement('li');row.className='member-row';
   const name=document.createElement('div');name.className='read-name';name.append(makeAvatar(reader.user_id,reader.name),textNode('span','',reader.name));
   row.append(name,textNode('span','sr-only read-state'+(read?' read':''),t(label)));
   people.append(row);
  }
  el.append(people);return el;
 }
 body.replaceChildren(section('Read',seen,true),section('Not read',unseen,false));
 body.scrollTop=scroll;
 if(dialog.open)positionReadDetails();
}
function positionReadDetails(){
 const dialog=$('read-dialog');if(!dialog.open)return;
 if(!readAnchor?.isConnected||!readAnchor.getClientRects().length){dialog.close();return}
 const anchor=readAnchor.getBoundingClientRect(),panel=dialog.getBoundingClientRect(),gap=8,padding=8;
 if(anchor.bottom<0||anchor.right<0||anchor.top>innerHeight||anchor.left>innerWidth){dialog.close();return}
 const maxLeft=Math.max(padding,innerWidth-panel.width-padding),maxTop=Math.max(padding,innerHeight-panel.height-padding);
 let left=anchor.right-panel.width;
 if(left<padding)left=anchor.left;
 const below=anchor.bottom+gap,above=anchor.top-panel.height-gap;
 const top=below<=maxTop?below:above>=padding?above:Math.min(below,maxTop);
 dialog.style.left=Math.max(padding,Math.min(left,maxLeft))+'px';
 dialog.style.top=Math.max(padding,Math.min(top,maxTop))+'px';
}
function showReadDetails(id){
 const item=availableItem(id),dialog=$('read-dialog');
 if(!item||item.m.sender_id!==person.id||dialog.open)return;
 readTarget=id;readAnchor=item.receipt;
 readAnchor.setAttribute('aria-expanded','true');
 renderReadDetails(id);dialog.showModal();positionReadDetails();$('read-close').focus({preventScroll:true});
}
function growComposer(){
 const el=$('text');if(el.closest('.composer').classList.contains('expanded')){el.style.removeProperty('height');return}
 el.style.height='30px';el.style.height=Math.min(150,Math.max(30,el.scrollHeight))+'px';
}
function initConversationUI(){
 const timeline=$('timeline');
 $('message-menu').addEventListener('keydown',e=>handleMenuKeyboard(e,$('message-menu'),()=>hideMessageMenu(true)));
 function refreshActionGeometry(){
  timeline.dataset.toolbarRoom=timeline.clientWidth>=440?'wide':'narrow';
  for(const el of timeline.querySelectorAll('.message.action-hover,.message.menu-open,.message.reaction-open,.message:focus-within'))el.refreshHoverPosition?.();
 }
 new ResizeObserver(refreshActionGeometry).observe(timeline);
 new MutationObserver(refreshActionGeometry).observe(timeline,{attributes:true,attributeFilter:['data-alignment']});
 timeline.addEventListener('scroll',()=>{refreshActionGeometry();positionReadDetails()},{passive:true});
 window.addEventListener('resize',positionReadDetails);

 const readDialog=$('read-dialog');
 const readHeading=readDialog.querySelector('h2');readHeading.id='receipt-dialog-heading';
 readDialog.setAttribute('aria-labelledby',readHeading.id);
 $('read-close').onclick=()=>readDialog.close();
 readDialog.addEventListener('click',e=>{
  if(e.target!==readDialog)return;
  const rect=readDialog.getBoundingClientRect();
  if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)readDialog.close();
 });
 readDialog.addEventListener('close',()=>{
  const anchor=readAnchor;readTarget=null;readAnchor=null;readDetailsKey=null;
  $('read-body').replaceChildren();
  if(anchor?.isConnected)anchor.setAttribute('aria-expanded','false');
  const focus=anchor?.getClientRects().length?anchor:$('text');
  if(focus.getClientRects().length)focus.focus({preventScroll:true});
 });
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
