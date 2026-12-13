// Room-local explicit mention selection. Typed queries do not create recipient IDs.
let mentionSession=null,mentionIndex=0,mentionComposing=false;
const mentionDrafts=new Map();
function foldMention(s){return String(s).normalize('NFD').replace(/\p{M}/gu,'').replace(/[đĐ]/g,'d').toLocaleLowerCase()}
function reconcileMentions(){
 if(!room)return;const el=$('text'),next=el.value,d=mentionDrafts.get(room);
 if(!d){mentionDrafts.set(room,{text:next,spans:[]});return}
 if(next===d.text)return;
 let a=0,b=0;while(a<d.text.length&&a<next.length&&d.text[a]===next[a])a++;
 while(b<d.text.length-a&&b<next.length-a&&d.text[d.text.length-1-b]===next[next.length-1-b])b++;
 const end=d.text.length-b,delta=next.length-d.text.length;
 const spans=d.spans.flatMap(s=>s.end<=a?[s]:s.start>=end?[{...s,start:s.start+delta,end:s.end+delta}]:[]).filter(s=>next.slice(s.start,s.end)===s.label);
 mentionDrafts.set(room,{text:next,spans});
}
function closeMentionPicker(){mentionSession=null;$('mention-picker').classList.add('hidden');$('mention-toggle').setAttribute('aria-expanded','false');$('text').removeAttribute('aria-activedescendant')}
function currentMentionQuery(){
 const el=$('text');if(!room||sending||queued[room]||mentionComposing||el.selectionStart!==el.selectionEnd)return null;
 const end=el.selectionStart,before=el.value.slice(0,end);
 const match=/(?:^|[\s(\[{])@([^@\n\r]{0,80})$/u.exec(before);
 if(!match)return null;const start=end-match[1].length-1;
 if((mentionDrafts.get(room)?.spans||[]).some(s=>s.start===start&&s.end<=end))return null;
 return {room,g:generation,start,end,query:match[1],typed:true}
}
function updateMentionPicker(){
 reconcileMentions();const s=currentMentionQuery();
 if(!s){closeMentionPicker();return}
 if(!mentionSession||mentionSession.start!==s.start||mentionSession.query!==s.query||mentionSession.g!==s.g)mentionIndex=0;
 mentionSession=s;renderMentionPicker()
}
function renderMentionPicker(){
 const s=mentionSession;if(!s||s.g!==generation||s.room!==room){closeMentionPicker();return}
 const list=$('mention-options'),empty=$('mention-empty');
 const q=foldMention(s.query).trim(),candidates=readers.filter(p=>p.user_id!==person.id&&(!q||foldMention(p.name).includes(q)||foldMention(p.user_id).includes(q))).slice(0,60);
 s.candidates=candidates;mentionIndex=Math.min(mentionIndex,Math.max(0,candidates.length-1));
 list.replaceChildren();
 list.hidden=!candidates.length;
 empty.hidden=!!candidates.length;
 empty.textContent=candidates.length?'':t('No matching members');
 for(const [i,p] of candidates.entries()){
  const b=document.createElement('button');b.type='button';b.id='mention-option-'+i;b.className='mention-option'+(i===mentionIndex?' active':'');
  b.tabIndex=-1;b.setAttribute('role','option');
  b.setAttribute('aria-label',p.name);b.setAttribute('aria-selected',String(i===mentionIndex));
  const label=document.createElement('span');label.append(textNode('strong','',p.name),textNode('small','note',p.user_id));
  b.append(makeAvatar(p.user_id,p.name),label);b.onmousedown=e=>e.preventDefault();b.onclick=()=>insertMention(p);list.append(b)
 }
 $('mention-picker').classList.remove('hidden');$('mention-toggle').setAttribute('aria-expanded','true');
 if(candidates.length){$('text').setAttribute('aria-activedescendant','mention-option-'+mentionIndex);list.children[mentionIndex]?.scrollIntoView({block:'nearest'})}else $('text').removeAttribute('aria-activedescendant')
}
function insertMention(p){
 const s=mentionSession,el=$('text');if(!s||s.room!==room||s.g!==generation||sending||queued[room]||!readers.some(r=>r.user_id===p.user_id))return;
 reconcileMentions();const label='@'+p.name;
 if(el.value.length-(s.end-s.start)+label.length+1>el.maxLength)return;
 el.setRangeText(label+' ',s.start,s.end,'end');reconcileMentions();
 const d=mentionDrafts.get(room);d.spans.push({user_id:p.user_id,start:s.start,end:s.start+label.length,label});d.spans.sort((a,b)=>a.start-b.start);
 closeMentionPicker();el.dispatchEvent(new Event('input',{bubbles:true}));el.focus()
}
function openMentionPicker(){
 if(!room||sending||queued[room])return;
 if(mentionSession){closeMentionPicker();return}
 reconcileMentions();const el=$('text');
 mentionSession={room,g:generation,start:el.selectionStart,end:el.selectionEnd,query:'',typed:false};mentionIndex=0;el.focus();renderMentionPicker()
}
function mentionSpans(text,r){
 if(r===room)reconcileMentions();
 return (mentionDrafts.get(r)?.spans||[]).filter(s=>text.slice(s.start,s.end)===s.label).map(({user_id,start,end,label})=>({user_id,start,end,label}))
}
function mentionIds(text,r){return [...new Set(mentionSpans(text,r).map(s=>s.user_id))].sort()}
function initMentionUI(){
 const el=$('text');
 el.addEventListener('compositionstart',()=>{mentionComposing=true;closeMentionPicker()});
 el.addEventListener('compositionend',()=>{mentionComposing=false;updateMentionPicker()});
 el.addEventListener('input',()=>{if(!mentionComposing)updateMentionPicker()});
 // Capture before the existing Enter-to-send listener.
 el.addEventListener('keydown',e=>{
  if(!mentionSession||mentionComposing||e.isComposing||e.keyCode===229)return;
  const list=mentionSession.candidates||[];
  if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();closeMentionPicker();return}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();e.stopImmediatePropagation();if(list.length){mentionIndex=(mentionIndex+(e.key==='ArrowDown'?1:-1)+list.length)%list.length;renderMentionPicker()}return}
  if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&!e.altKey&&list.length){e.preventDefault();e.stopImmediatePropagation();insertMention(list[mentionIndex]);return}
  if(e.key==='Enter'&&!list.length){e.preventDefault();e.stopImmediatePropagation();closeMentionPicker()}
 },true);
 el.addEventListener('click',()=>{if(mentionSession?.typed)updateMentionPicker()});
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#mention-picker,#mention-toggle,#text'))closeMentionPicker()});
}
