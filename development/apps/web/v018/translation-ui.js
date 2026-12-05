let translationEnabled=false,translationPref={target:'ko',auto:false},translationTasks=new Map(),autoTranslating=false,translationEpoch=0,translationNext=0,draftTranslation=null;
const translationKey=()=> 'dice.translation.'+person.id;
function loadTranslationPrefs(){
 translationPref={target:['ko','vi','en'].includes(uiLanguage())?uiLanguage():'en',auto:false};
 try{const p=JSON.parse(localStorage.getItem(translationKey())||'{}');if(['ko','vi','en'].includes(p.target))translationPref.target=p.target;translationPref.auto=p.auto===true}catch{}
 $('translation-target').value=translationPref.target;$('translation-auto').checked=translationPref.auto;
 $('draft-translate').disabled=!translationEnabled;$('translation-target').disabled=!translationEnabled;$('translation-auto').disabled=!translationEnabled;$('translation-status').textContent=t(translationEnabled?'Local translation preview':'Translation unavailable');
}
function saveTranslationPrefs(){try{localStorage.setItem(translationKey(),JSON.stringify(translationPref))}catch{}}
function resetTranslations(){translationEpoch++;translationTasks.clear();autoTranslating=false;closeDraftTranslation()}
function clearMessageTranslation(item){translationTasks.delete(item.m.id);item.translationBox?.replaceChildren();item.translationBox?.classList.add('hidden');item.bubble.classList.remove('translation-original-hidden');item.surface?.classList.remove('has-translation')}
const translationLanguages={ko:'Korean',vi:'Vietnamese',en:'English'};
function translationLanguageSelect(target){
 const select=document.createElement('select');select.className='translation-language';select.setAttribute('aria-label',t('Translate into'));
 for(const [value,label] of Object.entries(translationLanguages))select.append(new Option(t(label),value));
 select.value=target;return select
}
function renderTranslation(item){
 const box=item.translationBox;if(!box)return;const result=translationTasks.get(item.m.id),surface=item.surface;
 const valid=result&&result.revision===item.m.revision&&!item.m.hidden&&!item.m.recalled&&!(result.unchanged&&!result.manual);
 if(!valid){
  surface?.classList.remove('has-translation');item.bubble.classList.remove('translation-original-hidden');box.replaceChildren();box.classList.add('hidden');return
 }
 const fingerprint=JSON.stringify([result,uiLanguage()]);if(box.dataset.fingerprint===fingerprint&&!box.classList.contains('hidden'))return;
 surface?.classList.add('has-translation');box.dataset.fingerprint=fingerprint;box.classList.remove('hidden');box.replaceChildren();box.setAttribute('aria-live','polite');
 const success=!result.pending&&!result.error&&!result.unchanged;
 item.bubble.classList.toggle('translation-original-hidden',success&&!result.original);
 if(result.pending){box.append(textNode('div','translation-state',t('Translating…')));return}
 if(result.error)box.append(textNode('div','translation-state translation-error',t(result.error)));
 else if(result.unchanged)box.append(textNode('div','translation-state',t(result.source===result.target?'Already in the selected language':'Translation returned the original text')));
 else box.append(textNode('div','translated-text',result.text));
 const foot=document.createElement('div');foot.className='translation-foot';
 foot.append(textNode('small','note',t('Translation')+' · '+t(translationLanguages[result.target])));
 const more=document.createElement('button');more.type='button';more.className='translation-more';iconButton(more,'more','Translation options');more.setAttribute('aria-expanded','false');foot.append(more);box.append(foot);
 const menu=document.createElement('div');menu.className='translation-menu hidden';menu.setAttribute('role','menu');menu.setAttribute('aria-label',t('Translation options'));box.append(menu);
 function close(){menu.classList.add('hidden');more.setAttribute('aria-expanded','false')}
 function option(label,action){const b=textNode('button','translation-menu-item',t(label));b.type='button';b.setAttribute('role','menuitem');b.onclick=()=>{close();action()};menu.append(b);return b}
 if(success)option(result.original?'Hide original text':'Show original text',()=>{result.original=!result.original;renderTranslation(item)});
 const change=option('Switch languages',()=>{choices.classList.toggle('hidden');change.setAttribute('aria-expanded',String(!choices.classList.contains('hidden')));menu.classList.remove('hidden');more.setAttribute('aria-expanded','true')});change.setAttribute('aria-expanded','false');
 const choices=document.createElement('div');choices.className='translation-language-choices hidden';for(const [value,label] of Object.entries(translationLanguages)){
  const b=textNode('button','translation-menu-item',t(label)+(value===result.target?' ✓':''));b.type='button';b.setAttribute('role','menuitem');b.dataset.language=value;b.onclick=()=>{close();translateMessage(item.m.id,true,value)};choices.append(b)
 }
 menu.append(choices);
 option('Translate again',()=>translateMessage(item.m.id,true,result.target,true));
 more.onclick=()=>{const open=menu.classList.contains('hidden');document.querySelectorAll('.translation-menu:not(.hidden)').forEach(m=>{m.classList.add('hidden');m.parentElement.querySelector('.translation-more')?.setAttribute('aria-expanded','false')});menu.classList.toggle('hidden',!open);more.setAttribute('aria-expanded',String(open));if(open)menu.querySelector('button')?.focus()};
 menu.addEventListener('keydown',e=>handleMenuKeyboard(e,menu,()=>{close();more.focus({preventScroll:true})}))
}
async function translateMessage(id,manual=true,target=effectiveTranslation().target,retry=false){
 const item=availableItem(id);if(!translationEnabled||!item||!room||item.surface.classList.contains('attachment-only')||!item.m.text.trim()||item.m.text.length>2000||item.m.forwarded?.kind==='combined'||!Object.hasOwn(translationLanguages,target))return;
 const epoch=translationEpoch,g=generation,r=room,revision=item.m.revision;
 const prior=translationTasks.get(id);
 if(prior?.revision===revision&&prior.target===target){
  if(prior.pending){if(manual){prior.manual=true;renderTranslation(item)}return}
  if(!manual)return;
  if(!retry&&!prior.error){prior.manual=true;renderTranslation(item);return}
 }
 const task={target,revision,pending:true,manual};translationTasks.set(id,task);renderTranslation(item);
 function current(){return epoch===translationEpoch&&g===generation&&availableItem(id)===item&&item.m.revision===revision&&translationTasks.get(id)===task}
 try{
  const result=await api(messagePath(id,'translation',r),'POST',{target,retry});
  if(!current())return;
  if(result.target!==target||typeof result.text!=='string'||!result.text.trim())throw Error('Translation unavailable');
  translationTasks.set(id,{...result,revision,manual:task.manual,original:effectiveTranslation().display!=='translation'});renderTranslation(item)
 }catch(e){
  if(!current())return;
  translationTasks.set(id,{target,revision,manual:task.manual,error:e.message});renderTranslation(item)
 }
}
async function autoTranslateVisible(){
 if(!translationEnabled||!effectiveTranslation().auto||autoTranslating||!person||!room||document.visibilityState!=='visible'||$('app').classList.contains('rooms-open')||Date.now()<translationNext)return;
 const bounds=$('timeline').getBoundingClientRect();
 const item=[...rendered.values()].find(x=>{if(!availableItem(x.m.id)||x.surface.classList.contains('attachment-only')||x.m.sender_id===person.id||!x.m.text.trim()||x.m.text.length>2000||x.m.forwarded||translationTasks.has(x.m.id))return false;const b=x.block.getBoundingClientRect();return b.bottom>bounds.top&&b.top<bounds.bottom});
 if(!item)return;
 const epoch=translationEpoch;autoTranslating=true;try{await translateMessage(item.m.id,false)}finally{if(epoch===translationEpoch){autoTranslating=false;translationNext=Date.now()+1500}}
}
function initTranslationUI(){
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('.translation-menu,.translation-more'))document.querySelectorAll('.translation-menu:not(.hidden)').forEach(m=>{m.classList.add('hidden');m.parentElement.querySelector('.translation-more')?.setAttribute('aria-expanded','false')})});

 $('translation-target').onchange=()=>{translationPref.target=$('translation-target').value;saveTranslationPrefs();resetTranslations();for(const item of rendered.values()){item.bubble.classList.remove('translation-original-hidden');clearMessageTranslation(item)}};
 $('translation-auto').onchange=()=>{translationPref.auto=$('translation-auto').checked;saveTranslationPrefs();autoTranslateVisible()};
 $('draft-translate').onclick=()=>toggleDraftTranslation();
 $('draft-translation-target').onchange=()=>{saveDraftTranslationOptions();queueDraftTranslation(0)};
 $('draft-translation-mode').onchange=()=>{saveDraftTranslationOptions();updateDraftTranslationAction()};
 $('draft-translation-retry').onclick=()=>queueDraftTranslation(0);
 $('draft-translation-close').onclick=()=>closeDraftTranslation();
 $('draft-translation-apply').onclick=()=>applyDraftTranslation();
 $('text').addEventListener('compositionstart',()=>{draftTranslationComposing=true;invalidateDraftTranslation()});
 $('text').addEventListener('compositionend',()=>{draftTranslationComposing=false;queueDraftTranslation()});
 $('text').addEventListener('input',()=>{if(!draftTranslationComposing)queueDraftTranslation()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&draftTranslation&&!e.defaultPrevented&&e.target.closest('.composer')){e.preventDefault();closeDraftTranslation()}});
 setInterval(autoTranslateVisible,1800);
}


// Account/browser scoped, separate from incoming-message translation preferences.
// No automatic send; every result is tied to exact input text and target.
let draftTranslationTimer=null,draftTranslationComposing=false,draftTranslationInFlight=false;
function draftTranslationOptions(){
 try{const p=JSON.parse(localStorage.getItem('dice.compose-translation.'+person.id+'.'+room)||'{}');return {target:Object.hasOwn(translationLanguages,p.target)?p.target:effectiveTranslation().target,mode:p.mode==='both'?'both':'translation'}}catch{return {target:effectiveTranslation().target,mode:'translation'}}
}
function saveDraftTranslationOptions(){if(!person||!room)return;try{localStorage.setItem('dice.compose-translation.'+person.id+'.'+room,JSON.stringify({target:$('draft-translation-target').value,mode:$('draft-translation-mode').value}))}catch{}}
function updateDraftTranslationAction(){
 const b=$('draft-translation-apply');b.textContent=t($('draft-translation-mode').value==='both'?'Insert':'Replace');
 const d=draftTranslation,source=$('text').value;
 b.disabled=!d?.result||d.resultSource!==source||d.resultTarget!==$('draft-translation-target').value||d.unchanged||sending||!!queued[room]||($('draft-translation-mode').value==='both'?source.length+2+d.result.length:d.result.length)>4000;
}
function invalidateDraftTranslation(){
 clearTimeout(draftTranslationTimer);draftTranslationTimer=null;
 if(!draftTranslation)return;draftTranslation.version++;draftTranslation.result=null;draftTranslation.resultSource=null;
 $('draft-translation-result').textContent='';$('draft-translation-state').textContent='';updateDraftTranslationAction();
}
function closeDraftTranslation(){
 clearTimeout(draftTranslationTimer);draftTranslationTimer=null;draftTranslation=null;draftTranslationComposing=false;
 $('draft-translation-dialog').classList.add('hidden');$('draft-translate').setAttribute('aria-pressed','false');
 $('draft-translation-result').textContent='';$('draft-translation-state').textContent='';$('draft-translation-apply').disabled=true;
}
function toggleDraftTranslation(){
 if(draftTranslation){closeDraftTranslation();return}
 if(!translationEnabled||!room||sending||queued[room])return;
 const options=draftTranslationOptions();draftTranslation={r:room,g:generation,version:0,result:null,unchanged:false};
 $('draft-translation-target').value=options.target;$('draft-translation-mode').value=options.mode;
 $('draft-translation-dialog').classList.remove('hidden');$('draft-translate').setAttribute('aria-pressed','true');
 queueDraftTranslation(0);$('text').focus();
}
function queueDraftTranslation(delay=1400){
 const d=draftTranslation;if(!d||d.r!==room||d.g!==generation||draftTranslationComposing)return;
 invalidateDraftTranslation();
 const source=$('text').value;
 if(!source.trim()){$('draft-translation-state').textContent=t('Write a message');return}
 if(source.length>2000){$('draft-translation-state').textContent=t('Translation supports up to 2000 characters');return}
 if(mentionIds(source,room).length){$('draft-translation-state').textContent=t('Translate plain text without mentions');return}
 if(sending||queued[room])return;
 $('draft-translation-state').textContent=t('Translating…');
 const version=d.version,target=$('draft-translation-target').value;
 draftTranslationTimer=setTimeout(()=>requestInlineTranslation(d,source,target,version),delay)
}
async function requestInlineTranslation(d,source,target,version){
 const valid=()=>draftTranslation===d&&d.r===room&&d.g===generation&&d.version===version&&source===$('text').value&&target===$('draft-translation-target').value;
 if(!valid())return;
 if(draftTranslationInFlight){draftTranslationTimer=setTimeout(()=>requestInlineTranslation(d,source,target,version),400);return}
 draftTranslationInFlight=true;
 try{
  const result=await api('/api/translation/draft','POST',{text:source,target});
  if(!valid())return;
  if(typeof result.text!=='string'||!result.text.trim()||result.target!==target)throw Error('Translation unavailable');
  d.result=result.text;d.resultSource=source;d.resultTarget=target;d.unchanged=!!result.unchanged;
  $('draft-translation-result').textContent=result.text;
  $('draft-translation-state').textContent=t(result.unchanged?(result.source===result.target?'Already in the selected language':'Translation returned the original text'):'');
 }catch(e){if(valid())$('draft-translation-state').textContent=t(e.message)}
 finally{draftTranslationInFlight=false;if(valid())updateDraftTranslationAction()}
}
function applyDraftTranslation(){
 const d=draftTranslation;updateDraftTranslationAction();if(!d||$('draft-translation-apply').disabled)return;
 const insert=$('draft-translation-mode').value==='both';const old=$('text').value,next=insert?old+'\n\n'+d.result:d.result;
 if(next.length>4000||d.resultSource!==old||d.r!==room||d.g!==generation)return;
 // Replacing requires clearing source ranges. Inserting preserves original ranges,
 // and the appended translation is unformatted plain text.
 if(!insert){formatDrafts.delete(room);mentionDrafts.delete(room)}
 closeDraftTranslation();$('text').value=next;$('text').dispatchEvent(new Event('input',{bubbles:true}));$('text').focus();
}
