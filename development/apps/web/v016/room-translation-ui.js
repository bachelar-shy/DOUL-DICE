let roomTranslation={mode:'inherit',target:'inherit',display:'inherit'},roomTranslationRoom='',roomTranslationRequest=0,roomTranslationEdit=null,roomTranslationSaving=false;
function effectiveTranslation(){const p=roomTranslationRoom===room?roomTranslation:{};return {target:p.target&&p.target!=='inherit'?p.target:translationPref.target,auto:p.mode==='on'||p.mode!=='off'&&translationPref.auto,display:p.display&&p.display!=='inherit'?p.display:'both'}}
async function loadRoomTranslation(r){
 const n=++roomTranslationRequest;roomTranslationEdit=null;roomTranslationRoom='';roomTranslation={mode:'inherit',target:'inherit',display:'inherit'};
 if(!r)return;
 try{const d=await api('/api/rooms/'+r+'/translation-preferences');if(n!==roomTranslationRequest||room!==r)return;roomTranslation=d;roomTranslationRoom=r;if(sidePanel==='details')renderDetailsPanel()}catch{}
}
function appendRoomTranslation(body){
 if(!translationEnabled||!room)return;
 const section=document.createElement('section');section.className='group-manage';section.append(textNode('h3','',t('Translation Assistant')));
 const r=room,p=roomTranslationEdit?.room===r?roomTranslationEdit.data:roomTranslationRoom===r?roomTranslation:{mode:'inherit',target:'inherit',display:'inherit'};
 function select(label,key,values){const l=document.createElement('label');l.className='room-translation-row';l.append(textNode('span','',t(label)));const s=document.createElement('select');s.setAttribute('aria-label',t(label));for(const [v,name] of values)s.append(new Option(t(name),v));s.value=p[key];s.disabled=roomTranslationSaving;s.onchange=()=>{if(room!==r)return;const prior=roomTranslationEdit?.room===r?roomTranslationEdit.data:{...p};roomTranslationEdit={room:r,data:{...prior,[key]:s.value}}};l.append(s);section.append(l);return s}
 const auto=select('Auto-translate incoming messages','mode',[['inherit','Use global setting'],['on','On'],['off','Off']]);
 const target=select('Translate into','target',[['inherit','Use global setting'],['ko','Korean'],['vi','Vietnamese'],['en','English']]);
 const display=select('Translation display','display',[['inherit','Use global setting'],['both','Original and translation'],['translation','Translation only']]);
 const save=textNode('button','subtle-button',t('Save'));save.type='button';save.disabled=roomTranslationSaving;
 save.onclick=async()=>{if(room!==r||roomTranslationSaving)return;const selected=roomTranslationEdit?.room===r?roomTranslationEdit.data:{mode:auto.value,target:target.value,display:display.value};roomTranslationSaving=true;save.disabled=true;
  try{const d=await api('/api/rooms/'+r+'/translation-preferences','POST',selected);if(r!==room)return;roomTranslationRequest++;roomTranslation=d;roomTranslationRoom=r;roomTranslationEdit=null;resetTranslations();for(const item of rendered.values())clearMessageTranslation(item);autoTranslateVisible()}
  catch(e){notify(e.message)}finally{roomTranslationSaving=false;if(room===r&&sidePanel==='details')renderDetailsPanel()}
 };section.append(save);body.append(section)
}
