let translationEnabled=false,translationPref={target:'ko',auto:false},translationTasks=new Map(),autoTranslating=false,translationEpoch=0,translationNext=0,draftTranslation=null;
const translationKey=()=> 'dice.translation.'+person.id;
function loadTranslationPrefs(){
 translationPref={target:['ko','vi','en'].includes(uiLanguage())?uiLanguage():'en',auto:false};
 try{const p=JSON.parse(localStorage.getItem(translationKey())||'{}');if(['ko','vi','en'].includes(p.target))translationPref.target=p.target;translationPref.auto=p.auto===true}catch{}
 $('translation-target').value=translationPref.target;$('translation-auto').checked=translationPref.auto;
 $('draft-translate').disabled=!translationEnabled;$('translation-target').disabled=!translationEnabled;$('translation-auto').disabled=!translationEnabled;$('translation-status').textContent=t(translationEnabled?'Local translation preview':'Translation unavailable');
}
function saveTranslationPrefs(){try{localStorage.setItem(translationKey(),JSON.stringify(translationPref))}catch{}}
function resetTranslations(){translationEpoch++;translationTasks.clear();autoTranslating=false;draftTranslation=null;if($('draft-translation-dialog').open)$('draft-translation-dialog').close()}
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
 menu.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();more.focus()}})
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
 async function requestDraftTranslation(d,target){
  if(draftTranslation!==d||!Object.hasOwn(translationLanguages,target))return;
  const request={};d.request=request;d.result=null;
  $('draft-translation-target').disabled=true;$('draft-translation-retry').disabled=true;
  $('draft-translation-result').textContent=t('Translating…');$('draft-translation-state').textContent='';
  $('draft-translation-apply').disabled=true;
  try{
   const result=await api('/api/translation/draft','POST',{text:d.text,target});
   if(draftTranslation!==d||d.g!==generation||d.request!==request||!$('draft-translation-dialog').open)return;
   d.result=result.text;$('draft-translation-result').textContent=result.text;
   $('draft-translation-state').textContent=t(result.unchanged?(result.source===result.target?'Already in the selected language':'Translation returned the original text'):'Translated locally');
   $('draft-translation-apply').disabled=!!result.unchanged
  }catch(e){if(draftTranslation===d&&d.request===request&&$('draft-translation-dialog').open)$('draft-translation-result').textContent=t(e.message)}
  finally{if(draftTranslation===d&&d.request===request){$('draft-translation-target').disabled=false;$('draft-translation-retry').disabled=false}}
 }
 $('draft-translate').onclick=()=>{
  const text=$('text').value,g=generation;if(!translationEnabled||!room||sending||queued[room]||!text.trim()||text.length>2000)return;
  if(mentionIds(text,room).length){notify('Translate plain text without mentions');return}
  const d={g,text};draftTranslation=d;$('draft-translation-source').textContent=text;$('draft-translation-target').value=effectiveTranslation().target;
  $('draft-translation-dialog').showModal();requestDraftTranslation(d,effectiveTranslation().target)
 };
 $('draft-translation-target').onchange=()=>{if(draftTranslation)requestDraftTranslation(draftTranslation,$('draft-translation-target').value)};
 $('draft-translation-retry').onclick=()=>{if(draftTranslation)requestDraftTranslation(draftTranslation,$('draft-translation-target').value)};
 $('draft-translation-close').onclick=()=>$('draft-translation-dialog').close();
 $('draft-translation-dialog').addEventListener('close',()=>draftTranslation=null);
 $('draft-translation-apply').onclick=()=>{const d=draftTranslation;if(!d?.result||d.g!==generation||d.text!==$('text').value||d.result.length>4000){notify('Message changed; retry');return}$('text').value=d.result;formatDrafts.delete(room);mentionDrafts.delete(room);$('text').dispatchEvent(new Event('input',{bubbles:true}));$('draft-translation-dialog').close();$('text').focus()};
 setInterval(autoTranslateVisible,1800);
}
