// Explicit conflict resolution and debounced cross-device text/range synchronization.
// Attachments and reply context stay local and never get silently replaced.
const synced=new Map();
function snapshotDraft(r){
 const local=r===room?$('text').value:(drafts.get(r)?.text||'');
 const f=formatDrafts.get(r),m=mentionDrafts.get(r);
 const spans=m?.text===local?m.spans.filter(s=>local.slice(s.start,s.end)===s.label):[];
 return {text:local,format:f?.text===local?f.ranges:[],mention_spans:spans,mentions:[...new Set(spans.map(s=>s.user_id))].sort()}
}
function sameDraft(a,b){return a.text===b.text&&JSON.stringify(a.format||[])===JSON.stringify(b.format||[])&&JSON.stringify(a.mention_spans||[])===JSON.stringify(b.mention_spans||[])}
function syncState(r){if(!synced.has(r))synced.set(r,{base:null,busy:false,timer:null,conflict:null});return synced.get(r)}
function localContext(r){return !!queued[r]||(fileDrafts.get(r)||[]).length>0||(r===room?(sending||!!reply):!!drafts.get(r)?.reply)}
function showDraftState(r){
 if(r!==room)return;const s=syncState(r),el=$('draft-sync-state');el.replaceChildren();el.classList.toggle('hidden',!s.conflict&&!s.error);
 if(s.conflict){
  el.append(textNode('span','',t('Draft changed on another device')));
  const local=textNode('button','subtle-button',t('Keep this draft')),remote=textNode('button','subtle-button',t('Use saved draft'));local.type=remote.type='button';
  local.onclick=()=>{s.base=s.conflict;s.conflict=null;showDraftState(r);pushSyncedDraft(r)};
  remote.onclick=()=>{if(localContext(r)){notify('Remove attachment or reply before loading a saved draft');return}const value=s.conflict;s.conflict=null;adoptSyncedDraft(r,value);showDraftState(r)};
  el.append(local,remote)
 }else if(s.error)el.append(textNode('span','note',t(s.error)))
}
function adoptSyncedDraft(r,d){
 const s=syncState(r);s.base=d;s.error=null;s.conflict=null;
 drafts.set(r,{text:d.text,reply:null});formatDrafts.set(r,{text:d.text,ranges:d.format});mentionDrafts.set(r,{text:d.text,spans:d.mention_spans});
 if(r===room){$('text').value=d.text;closeMentionPicker();updateComposer();saveDrafts()}
}
async function pullSyncedDraft(r){
 if(!person||!r||!rooms.some(x=>x.id===r))return;const s=syncState(r);
 if(s.busy||s.conflict||localContext(r))return;s.busy=true;
 try{
  const d=(await api('/api/rooms/'+r+'/draft')).draft;
  if(!rooms.some(x=>x.id===r))return;
  const local=snapshotDraft(r);
  if(!s.base){
   if(sameDraft(local,d))s.base=d;
   else if(!local.text&&d.text&&!localContext(r))adoptSyncedDraft(r,d);
   else if(!d.text){s.base=d}
   else{s.conflict=d}
  }else if(d.version!==s.base.version){
   if(sameDraft(local,s.base)&&!localContext(r))adoptSyncedDraft(r,d);
   else if(sameDraft(local,d))s.base=d;
   else s.conflict=d
  }
  s.error=null
 }catch(e){s.error='Draft sync unavailable'}finally{s.busy=false;showDraftState(r);if(!s.conflict&&s.base&&!sameDraft(snapshotDraft(r),s.base)&&!localContext(r))queueSyncedDraft(r)}
}
function queueSyncedDraft(r=room){
 if(!person||!r||!rooms.some(x=>x.id===r)||localContext(r))return;
 const s=syncState(r);clearTimeout(s.timer);s.timer=setTimeout(()=>pushSyncedDraft(r),700)
}
async function pushSyncedDraft(r){
 if(!person||!rooms.some(x=>x.id===r))return;const s=syncState(r);clearTimeout(s.timer);s.timer=null;
 if(s.busy||s.conflict||localContext(r))return;
 if(!s.base){await pullSyncedDraft(r);return}
 const data=snapshotDraft(r);if(sameDraft(data,s.base))return;s.busy=true;
 try{
  const result=await api('/api/rooms/'+r+'/draft','POST',{...data,version:s.base.version});
  if(result.conflict)s.conflict=result.draft;else s.base=result.draft;s.error=null
 }catch(e){s.error='Draft sync unavailable'}finally{s.busy=false;showDraftState(r)}
 if(!s.error&&!s.conflict&&s.base&&!sameDraft(snapshotDraft(r),s.base)&&!localContext(r))queueSyncedDraft(r)
}
function draftSendVersion(r){const s=synced.get(r);return s?.base&&!s.busy&&!s.conflict?{draft_version:s.base.version,draft_text:s.base.text}:{}}
async function clearSyncedDraftForSend(r,text){
 const s=synced.get(r);if(!s?.base||s.conflict||s.busy)return;
 clearTimeout(s.timer);
 try{const result=await api('/api/rooms/'+r+'/draft','POST',{version:s.base.version,text:'',format:[],mentions:[],mention_spans:[]});if(!result.conflict)s.base=result.draft;else s.conflict=result.draft}catch{}
}
function afterDraftSend(r,remote){const s=syncState(r);clearTimeout(s.timer);s.timer=null;s.base=remote||null;s.conflict=remote?.text?remote:null;s.error=null;showDraftState(r)}
function enterSyncedWorkspace(){
 if(!room)return;showDraftState(room);pullSyncedDraft(room);loadRoomTranslation(room);refreshScheduled()
}
async function openImportantWorkspace(){
 const dlg=$('important-all-dialog'),el=$('important-all-list');el.replaceChildren(textNode('p','note',t('Loading…')));if(!dlg.open)dlg.showModal();
 try{const d=await api('/api/important');if(!dlg.open)return;el.replaceChildren();
  if(!d.entries.length)el.append(textNode('p','note',t('No important messages')));
  const order=$('important-sort').value;const entries=[...d.entries].sort((a,b)=>order==='message'?(Date.parse(b.message.created_at)-Date.parse(a.message.created_at)):(Date.parse(b.flagged_at)-Date.parse(a.flagged_at)));
  for(const e of entries){const row=document.createElement('div');row.className='workspace-entry';const button=textNode('button','workspace-entry-link','');button.type='button';button.append(textNode('small','note',e.room_name+' · '+e.message.sender_name+' · '+roomDate(e.message.created_at)),textNode('span','workspace-excerpt',e.message.text));button.onclick=()=>{dlg.close();jumpToMessage(e.room_id,e.message_id)};const remove=textNode('button','subtle-button',t('Unflag message'));remove.onclick=async()=>{try{await api('/api/rooms/'+e.room_id+'/messages/'+e.message_id+'/flag','POST',{active:false});openImportantWorkspace();requestSync()}catch(err){notify(err.message)}};row.append(button,remove);el.append(row)}
 }catch(e){el.replaceChildren(textNode('p','note',t(e.message)))}
}
async function setArchive(r,active){try{await api('/api/rooms/'+r.id+'/archive','POST',{active});await refreshRooms();if(active)selectRoomFilter('archived');else selectRoomFilter('all')}catch(e){notify(e.message)}}
function initSyncedWorkspace(){
 $('mobile-important').onclick=()=>{$('settings-dialog').close();openImportantWorkspace()};
 $('mobile-archive').onclick=()=>{$('settings-dialog').close();$('back').click();showNavigation('messages');selectRoomFilter('archived')};

 $('important-sort').onchange=openImportantWorkspace; $('important-all-open').onclick=openImportantWorkspace;$('important-all-close').onclick=()=>$('important-all-dialog').close();
 $('archive-open').onclick=()=>{showNavigation('messages');selectRoomFilter('archived')};
 $('text').addEventListener('input',()=>queueSyncedDraft());
 window.addEventListener('online',()=>{if(room)pullSyncedDraft(room)});
}
