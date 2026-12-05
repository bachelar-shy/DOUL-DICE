// Session-local persistence survives reload, never crosses browser profiles/accounts.
// Save only text and structured ranges, not attachments or copied message contents.
function draftStorageKey(){return 'dice.drafts.v012.'+person.id}
function loadDrafts(){
 try{const rows=JSON.parse(sessionStorage.getItem(draftStorageKey())||'[]');for(const [id,d] of rows){if(typeof id!=='string'||typeof d.text!=='string'||d.text.length>4000)continue;drafts.set(id,{text:d.text,reply:null});if(d.format&&Array.isArray(d.format.ranges))formatDrafts.set(id,d.format);if(d.mentions&&Array.isArray(d.mentions.spans))mentionDrafts.set(id,d.mentions)}}catch{}
}
function saveDrafts(){
 if(!person)return;
 try{
  if(room&&!queued[room]&&!sending){const text=$('text').value;drafts.set(room,{text,reply});}
  const allowed=new Set(rooms.map(r=>r.id));
  const rows=[...drafts].filter(([r,d])=>allowed.has(r)&&d.text.trim()&&!queued[r]).slice(-50).map(([r,d])=>[r,{text:d.text,format:formatDrafts.get(r),mentions:mentionDrafts.get(r)}]);
  sessionStorage.setItem(draftStorageKey(),JSON.stringify(rows));queueSyncedDraft()
 }catch{}
}
function parseMessageLink(){
 const q=new URLSearchParams(location.search),r=q.get('room'),m=q.get('message');
 return r&&m&&/^[a-z0-9-]{1,100}$/.test(r)&&/^[a-f0-9-]{36}$/.test(m)?{r,m}:null
}
async function followInitialLink(){
 const link=parseMessageLink();if(!link)return;
 if(!rooms.some(r=>r.id===link.r)){notify('Message unavailable');return}
 // Permission checked by server before opening target; no message body in URL.
 try{await api('/api/rooms/'+link.r+'/messages/'+link.m+'/link-check');await jumpToMessage(link.r,link.m)}catch(e){notify('Message unavailable')}
}
async function copyMessageLink(id){
 if(!availableItem(id)||sharingRestricted())return;
 try{await navigator.clipboard.writeText(location.origin+'/?'+new URLSearchParams({room,message:id}));notify('Copied')}catch{notify('Could not copy text')}
}
function initDraftUI(){
 $('text').addEventListener('input',saveDrafts);window.addEventListener('pagehide',saveDrafts);
}
