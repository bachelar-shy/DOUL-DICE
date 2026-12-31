let textPreviewRequest=0,textPreviewMessage=null;
function previewVisit(){return boundedEntryEnabled()&&windowVisit?windowVisit:null}
function previewCurrent(id,visit,g,n){
 if(n!==textPreviewRequest||g!==generation||!$('text-preview-dialog').open||textPreviewMessage!==id)return false;
 if(visit){const now=windowIdentity();if(visit!==windowVisit||!now||['actorId','sessionId','roomId','epoch','generation'].some(k=>now[k]!==visit.identity[k])||room!==visit.identity.roomId||g!==visit.identity.generation)return false}
 return !socialIndex().hidden.has(id)&&!socialIndex().recalled.has(id)
}
function validPreviewAround(data,id,visit){
 const row=Array.isArray(data?.messages)&&data.messages.length===1?data.messages[0]:null,seq=row?.seq,bounds=data?.bounds;
 return data?.room_id===visit.identity.roomId&&data?.mode==='around'&&data?.limit===1&&data?.membership_epoch===visit.identity.epoch&&
  data?.event_cursor_eligible===false&&data?.event_watermark===null&&data?.anchor?.id===id&&Number.isSafeInteger(data.anchor.seq)&&
  row?.id===id&&row.room_id===visit.identity.roomId&&Number.isSafeInteger(seq)&&seq>0&&data.anchor.seq===seq&&row.hidden===false&&row.recalled===false&&
  bounds?.count===1&&bounds.oldest_seq===seq&&bounds.newest_seq===seq
}
async function previewSourceAuthorized(id,visit,g,n){
 if(!previewCurrent(id,visit,g,n))return false;
 if(availableItem(id))return true;
 if(!visit)return false;
 const q=new URLSearchParams({mode:'around',limit:'1',anchor_id:id,membership_epoch:visit.identity.epoch});
 let data;try{data=await api('/api/rooms/'+visit.identity.roomId+'/messages/window?'+q)}catch{return false}
 if(!previewCurrent(id,visit,g,n)||!validPreviewAround(data,id,visit)||socialIndex().hidden.has(id)||socialIndex().recalled.has(id))return false;
 return 'fresh'
}
async function previewSourceCurrent(id,visit,g,n){
 const checked=await previewSourceAuthorized(id,visit,g,n);if(!checked||!previewCurrent(id,visit,g,n))return false;
 return checked==='fresh'||!!availableItem(id)||await previewSourceAuthorized(id,visit,g,n)
}
async function openTextPreview(id,part){
 if(!availableItem(id))return;const r=room,g=generation,visit=previewVisit(),n=++textPreviewRequest;
 textPreviewMessage=id;$('text-preview-title').textContent=t('Preview');$('text-preview-body').textContent=t('Loading…');$('text-preview-dialog').showModal();
 try{const d=await api(messagePath(id,'text-preview',r)+'?part='+part);if(n!==textPreviewRequest)return;if(!await previewSourceCurrent(id,visit,g,n)){if(n===textPreviewRequest)closeTextPreview(id);return}if(n!==textPreviewRequest)return;$('text-preview-title').textContent=d.filename;$('text-preview-body').textContent=d.text}
 catch(e){if(previewCurrent(id,visit,g,n))$('text-preview-body').textContent=t(e.message)}
}
function closeTextPreview(id=null){if(id&&textPreviewMessage!==id)return;textPreviewRequest++;textPreviewMessage=null;if($('text-preview-dialog').open)$('text-preview-dialog').close();$('text-preview-body').textContent=''}
function initTextPreviewUI(){$('text-preview-close').onclick=()=>closeTextPreview();$('text-preview-dialog').addEventListener('close',()=>{if($('text-preview-dialog').open)return;textPreviewRequest++;textPreviewMessage=null;$('text-preview-body').textContent=''})}
