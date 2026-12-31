// Session-local persistence survives reload, never crosses browser profiles/accounts.
// Save only text and structured ranges, not attachments or copied message contents.
const quoteDrafts=new Map();
function draftStorageKey(){return 'dice.drafts.v012.'+person.id}
function quoteDraftStorageKey(){return 'dice.quote-drafts.v022.'+person.id}
function validDraftQuote(range){
 return range&&[range.start,range.end,range.revision].every(Number.isSafeInteger)&&range.start>=0&&range.end>range.start&&range.end<=4000&&range.revision>=0;
}
function storedDraftReply(value){
 if(!value||typeof value.id!=='string'||!/^[a-f0-9-]{36}$/.test(value.id))return null;
 if(value.quoteRange&&!validDraftQuote(value.quoteRange))return null;
 return {id:value.id,quoteRange:value.quoteRange||null,pending:true};
}
function sameDraftQuote(a,b){
 return a?.start===b?.start&&a?.end===b?.end&&a?.revision===b?.revision;
}
// Keep existing partial quote keys readable and independent of ordinary replies.
function replyDraftKey(id,range){return range?id:'full:'+id}
function refreshQuoteDraftMarker(item){
 if(!item?.quoteDraftMarker)return;
 const keys=[item.m.id,replyDraftKey(item.m.id,null)];
 for(const key of keys){
  const saved=quoteDrafts.get(key);
  if(saved&&(item.m.hidden||item.m.recalled||(saved.range?.revision??saved.revision)!==(item.m.revision||0)))quoteDrafts.delete(key);
 }
 item.quoteDraftMarker.classList.toggle('hidden',!keys.some(key=>quoteDrafts.has(key)));
}
function stashQuoteDraft(){
 const text=$('text').value;
 if(!reply||reply.pending||!text.trim()||(fileDrafts.get(room)||[]).length)return false;
 if(!reply.quoteRange&&text===reply.preexistingText)return false;
 const key=replyDraftKey(reply.id,reply.quoteRange);
 // A busy composer may have prevented restoration. Never replace that saved draft.
 if(!reply.quoteRange&&quoteDrafts.has(key))return false;
 quoteDrafts.set(key,{room,range:reply.quoteRange??null,revision:reply.revision||0,text,format:formatDrafts.get(room),mentions:mentionDrafts.get(room)});
 refreshQuoteDraftMarker(rendered.get(reply.id));
 $('text').value='';formatDrafts.delete(room);mentionDrafts.delete(room);closeMentionPicker();
 return true;
}
function restoreQuoteDraft(id,range){
 const key=replyDraftKey(id,range),saved=quoteDrafts.get(key);
 if(!saved||saved.room!==room||!sameDraftQuote(saved.range,range)||$('text').value||(fileDrafts.get(room)||[]).length)return;
 $('text').value=saved.text;
 if(saved.format?.text===saved.text)formatDrafts.set(room,saved.format);
 if(saved.mentions?.text===saved.text)mentionDrafts.set(room,saved.mentions);
 quoteDrafts.delete(key);refreshQuoteDraftMarker(rendered.get(id));
}
function loadDrafts(){
 try{
  const rows=JSON.parse(sessionStorage.getItem(draftStorageKey())||'[]');
  for(const [id,d] of rows){
   if(typeof id!=='string'||typeof d?.text!=='string'||d.text.length>4000)continue;
   drafts.set(id,{text:d.text,reply:storedDraftReply(d.reply)});
   if(d.format&&Array.isArray(d.format.ranges))formatDrafts.set(id,d.format);
   if(d.mentions&&Array.isArray(d.mentions.spans))mentionDrafts.set(id,d.mentions);
  }
 }catch{}
 try{
  const rows=JSON.parse(sessionStorage.getItem(quoteDraftStorageKey())||'[]');
  for(const [id,d] of rows.slice(-50)){
   if(typeof id!=='string'||typeof d?.room!=='string'||typeof d.text!=='string'||!d.text.trim()||d.text.length>4000)continue;
   const valid=id.startsWith('full:')?d.range===null&&Number.isSafeInteger(d.revision)&&d.revision>=0:validDraftQuote(d.range);
   if(valid)quoteDrafts.set(id,d);
  }
 }catch{}
}
function saveDrafts(){
 if(!person)return;
 try{
  if(room&&!queued[room]&&!sending){const text=$('text').value;drafts.set(room,{text,reply});}
  const allowed=new Set(rooms.map(r=>r.id));
  const rows=[...drafts].filter(([r,d])=>allowed.has(r)&&(d.text.trim()||d.reply)&&!queued[r]).slice(-50).map(([r,d])=>[r,{
   text:d.text,reply:d.reply&&(d.reply.id?{id:d.reply.id,quoteRange:d.reply.quoteRange}:null),format:formatDrafts.get(r),mentions:mentionDrafts.get(r)
  }]);
  const quotes=[...quoteDrafts].filter(([,d])=>allowed.has(d.room)).slice(-50);
  sessionStorage.setItem(draftStorageKey(),JSON.stringify(rows));
  sessionStorage.setItem(quoteDraftStorageKey(),JSON.stringify(quotes));queueSyncedDraft()
 }catch{}
}
function parseMessageLink(search=location.search){
 const query=new URLSearchParams(search);
 const roomId=query.get('room'),messageId=query.get('message'),threadReply=query.get('thread');
 const messageIdPattern=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
 if(!roomId||!/^[a-z0-9-]{1,100}$/.test(roomId)||!messageIdPattern.test(messageId||''))return null;
 if(threadReply!==null&&!messageIdPattern.test(threadReply))return null;
 return {roomId,messageId,threadReply}
}
async function followInitialLink(link=parseMessageLink()){
 if(!link)return;
 const {roomId,messageId,threadReply}=link;
 if(!rooms.some(r=>r.id===roomId)){notify('Message unavailable');return}
 const suffix=threadReply?'?'+new URLSearchParams({thread:threadReply}):'';
 try{
  await api('/api/rooms/'+roomId+'/messages/'+messageId+'/link-check'+suffix);
  const found=await jumpToMessage(roomId,messageId);
  if(found&&threadReply&&room===roomId)openThread(messageId,threadReply);
 }catch{notify('Message unavailable')}
}
async function copyMessageLink(id,threadReply=null){
 if(!availableItem(id)||sharingRestricted())return;
 const link=new URL('/',location.origin);
 link.search=new URLSearchParams({room,message:id});
 if(threadReply)link.searchParams.set('thread',threadReply);
 try{await navigator.clipboard.writeText(link.href);notify('Copied')}catch{notify('Could not copy text')}
}
function initDraftUI(){
 $('text').addEventListener('input',saveDrafts);window.addEventListener('pagehide',saveDrafts);
}
