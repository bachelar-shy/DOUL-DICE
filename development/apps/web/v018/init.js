// Initialization follows the core bindings and the separately authored UI modules.
for(const el of document.querySelectorAll('[data-ui-inline-icon]'))el.replaceChildren(icon(el.dataset.uiInlineIcon));
for(const el of document.querySelectorAll('[data-ui-icon]'))iconButton(el,el.dataset.uiIcon,el.dataset.uiLabel,el.dataset.uiText==='true');
const shortcut=textNode('kbd','',/Mac|iPhone|iPad/.test(navigator.platform)?'⌘ K':'Ctrl K');shortcut.setAttribute('aria-hidden','true');$('rail-search').append(shortcut);
$('login-language').value=$('ui-language').value=languageChoice;
$('login-theme').value=$('ui-theme').value=themeChoice;
initShellUI();initConversationUI();initPanelsUI();initSocialUI();initMentionUI();initThreadUI();initFileUI();initWorkflow();initMessageActions();initFormatUI();initWorkspaceUI();initGroupUI();initUpdatesUI();initMediaUI();initTranslationUI();initDraftUI();initScheduleUI();initSyncedWorkspace();initActivityUI();initTextPreviewUI();initFileInformation();initReactionProfiles();initComposerMenus();initNavigationUI();initProfileEditor();updateStaticLabels();
document.addEventListener('dice-language-change',()=>{
 if(!person)return;
 renderRooms();renderProfile();relabelTimeline();updateComposer();updatePinUI();updateSelectionUI();updateFlags();
 if(room)$('text').placeholder=t('Message {room}',{room:rooms.find(r=>r.id===room)?.name??''});
 if(!$('contacts-panel').classList.contains('hidden'))renderDirectory();
 if(sidePanel==='search')renderSenderFilter();else if(sidePanel==='details')renderDetailsPanel();
 if($('global-dialog').open)performGlobal(false);
});
