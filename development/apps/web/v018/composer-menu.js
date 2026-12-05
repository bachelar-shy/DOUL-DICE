function closeComposerMenus(){
 for(const [panel,button] of [['compose-more-menu','compose-more'],['send-options-menu','send-options']]){
  $(panel).classList.add('hidden');$(button).setAttribute('aria-expanded','false')
 }
}
function toggleComposerMenu(panel,button){
 const open=$(panel).classList.contains('hidden');closeComposerMenus();
 $(panel).classList.toggle('hidden',!open);$(button).setAttribute('aria-expanded',String(open));
 if(panel==='send-options-menu'){
  $('send-with-enter').setAttribute('aria-checked',String(workflowPrefs.send==='enter'));
  $('send-with-modifier').setAttribute('aria-checked',String(workflowPrefs.send==='modifier-enter'))
 }
 if(open)$(panel).querySelector('button:not(:disabled)')?.focus()
}
function syncComposeToolState(){
 const active=!!room&&!sending&&!queued[room];
 $('compose-more').disabled=!active;
 $('compose-translate-menu').disabled=!translationEnabled||!active;
 $('attach-image').disabled=!active||fileReading;
 $('send-options').disabled=!active;
 $('send').classList.toggle('ready-to-send',!!queued[room]||!!$('text').value.trim()||pendingFiles().length>0);
 if(!active)closeComposerMenus();
}
function initComposerMenus(){
 for(const [panel,button] of [['compose-more-menu','compose-more'],['send-options-menu','send-options']]){
  $(button).setAttribute('aria-controls',panel);
  $(panel).addEventListener('keydown',e=>handleMenuKeyboard(e,$(panel),()=>{closeComposerMenus();$(button).focus({preventScroll:true})}));
 }
 $('compose-more').onclick=()=>toggleComposerMenu('compose-more-menu','compose-more');
 $('send-options').onclick=()=>toggleComposerMenu('send-options-menu','send-options');
 $('compose-translate-menu').onclick=()=>{closeComposerMenus();if(!draftTranslation)toggleDraftTranslation()};
 const fileAction=$('attach-toggle').onclick;
 $('attach-toggle').onclick=()=>{closeComposerMenus();$('file-input').removeAttribute('accept');fileAction()};
 $('attach-image').onclick=()=>{if(!room||sending||queued[room]||fileReading)return;closeComposerMenus();$('file-input').accept='image/*,video/*';$('file-input').click()};
 $('file-input').addEventListener('change',()=>$('file-input').removeAttribute('accept'));
 for(const [id,value] of [['send-with-enter','enter'],['send-with-modifier','modifier-enter']]){
  $(id).setAttribute('role','menuitemradio');$(id).onclick=()=>{setWorkflowPreference('send',value);closeComposerMenus();$('text').focus()}
 }
 const scheduleAction=$('schedule-open').onclick;$('schedule-open').onclick=()=>{closeComposerMenus();scheduleAction()};
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#compose-more,#compose-more-menu,#send-options,#send-options-menu'))closeComposerMenus()});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')closeComposerMenus()});
 $('text').addEventListener('input',syncComposeToolState);
}
