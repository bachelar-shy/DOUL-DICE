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
function clearMessageTranslation(item){translationTasks.delete(item.m.id);item.translationBox?.replaceChildren();item.translationBox?.classList.add('hidden');item.bubble.classList.remove('translation-original-hidden')}
function renderTranslation(item){
 const box=item.translationBox;if(!box)return;const result=translationTasks.get(item.m.id);
 if(!result||result.revision!==item.m.revision||result.target!==translationPref.target||item.m.hidden||item.m.recalled){item.bubble.classList.remove('translation-original-hidden');box.replaceChildren();box.classList.add('hidden');return}
 const fingerprint=JSON.stringify([result,uiLanguage()]);if(box.dataset.fingerprint===fingerprint&&!box.classList.contains('hidden'))return;box.dataset.fingerprint=fingerprint;box.classList.remove('hidden');box.replaceChildren();
 if(result.pending){box.append(textNode('small','note',t('Translating…')));return}
 if(result.error){box.append(textNode('small','note',t(result.error)));return}
 if(result.unchanged){item.bubble.classList.remove('translation-original-hidden');box.classList.add('hidden');return}
 const text=textNode('div','translated-text',result.text);
 const b=textNode('button','translation-toggle',t(result.original?'Hide original text':'Show original text'));b.type='button';b.onclick=()=>{result.original=!result.original;item.bubble.classList.toggle('translation-original-hidden',!result.original);renderTranslation(item)};
 item.bubble.classList.toggle('translation-original-hidden',!result.original);box.append(text,textNode('small','note',t('Translated locally')),b);
}
async function translateMessage(id,manual=true){
 const item=availableItem(id);if(!translationEnabled||!item||!room||!item.m.text.trim()||item.m.text.length>2000||item.m.forwarded?.kind==='combined')return;
 const epoch=translationEpoch,g=generation,r=room,target=translationPref.target,revision=item.m.revision;
 const prior=translationTasks.get(id);
 if(prior?.pending&&prior.revision===revision||(!manual&&prior?.revision===revision&&prior.target===target))return;
 translationTasks.set(id,{target,revision,pending:true});renderTranslation(item);
 try{
  const result=await api(messagePath(id,'translation',r),'POST',{target});
  if(epoch!==translationEpoch||g!==generation||!availableItem(id)||item.m.revision!==revision)return;
  translationTasks.set(id,{...result,revision,original:true});renderTranslation(item)
 }catch(e){
  if(epoch!==translationEpoch||g!==generation)return;
  translationTasks.set(id,{target,revision,error:e.message});renderTranslation(item)
 }
}
async function autoTranslateVisible(){
 if(!translationEnabled||!translationPref.auto||autoTranslating||!person||!room||document.visibilityState!=='visible'||$('app').classList.contains('rooms-open')||Date.now()<translationNext)return;
 const bounds=$('timeline').getBoundingClientRect();
 const item=[...rendered.values()].find(x=>{if(!availableItem(x.m.id)||x.m.sender_id===person.id||!x.m.text.trim()||x.m.text.length>2000||x.m.forwarded||translationTasks.has(x.m.id))return false;const b=x.block.getBoundingClientRect();return b.bottom>bounds.top&&b.top<bounds.bottom});
 if(!item)return;
 const epoch=translationEpoch;autoTranslating=true;try{await translateMessage(item.m.id,false)}finally{if(epoch===translationEpoch){autoTranslating=false;translationNext=Date.now()+1500}}
}
function initTranslationUI(){
 $('translation-target').onchange=()=>{translationPref.target=$('translation-target').value;saveTranslationPrefs();resetTranslations();for(const item of rendered.values()){item.bubble.classList.remove('translation-original-hidden');clearMessageTranslation(item)}};
 $('translation-auto').onchange=()=>{translationPref.auto=$('translation-auto').checked;saveTranslationPrefs();autoTranslateVisible()};
 $('draft-translate').onclick=async()=>{
  const text=$('text').value,g=generation;if(!translationEnabled||!room||sending||queued[room]||!text.trim()||text.length>2000)return;
  if(mentionIds(text,room).length){notify('Translate plain text without mentions');return}
  draftTranslation={g,text};$('draft-translation-source').textContent=text;$('draft-translation-result').textContent=t('Translating…');$('draft-translation-apply').disabled=true;$('draft-translation-dialog').showModal();
  try{const result=await api('/api/translation/draft','POST',{text,target:translationPref.target});if(g!==generation||draftTranslation?.text!==text||!$('draft-translation-dialog').open)return;draftTranslation.result=result.text;$('draft-translation-result').textContent=result.text;$('draft-translation-apply').disabled=false}
  catch(e){if(g===generation&&$('draft-translation-dialog').open)$('draft-translation-result').textContent=t(e.message)}
 };
 $('draft-translation-close').onclick=()=>$('draft-translation-dialog').close();
 $('draft-translation-dialog').addEventListener('close',()=>draftTranslation=null);
 $('draft-translation-apply').onclick=()=>{const d=draftTranslation;if(!d?.result||d.g!==generation||d.text!==$('text').value||d.result.length>4000){notify('Message changed; retry');return}$('text').value=d.result;formatDrafts.delete(room);mentionDrafts.delete(room);$('text').dispatchEvent(new Event('input',{bubbles:true}));$('draft-translation-dialog').close();$('text').focus()};
 setInterval(autoTranslateVisible,1800);
}
